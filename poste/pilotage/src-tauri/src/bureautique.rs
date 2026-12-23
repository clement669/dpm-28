// Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
// Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
//
// §POSTE-BUREAUTIQUE — Version 0.99.0 : « Convertir un document », côté logiciel. L'interface envoie
// le fichier (octets bruts, nom en en-tête « x-nom », format voulu dans « x-vers ») ; le logiciel le
// copie dans un dossier de travail à lui, demande la conversion à Word ou à Excel
// (§POSTE-BUREAUTIQUE-COM), rend les octets du résultat, puis efface le dossier.

use crate::fichiers;
use tauri::ipc::{Request, Response};
use tauri::{AppHandle, Manager};

/// Les formats qu'on peut demander.
const FORMATS: [&str; 4] = ["pdf", "docx", "odt", "rtf"];

#[tauri::command]
pub async fn convertir_bureautique(request: Request<'_>, app: AppHandle) -> Result<Response, String> {
    let (nom, _, octets) = crate::fichier_recu(&request)?;
    let vers = request.headers().get("x-vers").and_then(|v| v.to_str().ok()).unwrap_or("").to_lowercase();
    if !FORMATS.contains(&vers.as_str()) {
        return Err(format!("format de sortie inconnu : « {vers} »"));
    }
    let instant = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_nanos()).unwrap_or(0);
    let dossier = app
        .path()
        .app_local_data_dir()
        .map_err(|e| format!("dossier de travail introuvable : {e}"))?
        .join("Conversions")
        .join(instant.to_string());
    std::fs::create_dir_all(&dossier).map_err(|e| format!("dossier de travail inaccessible : {e}"))?;
    let entree = dossier.join(fichiers::nom_sur(&nom));
    let sortie = dossier.join(format!("converti.{vers}"));
    let resultat = (|| async {
        std::fs::write(&entree, &octets).map_err(|e| format!("le fichier n'a pas pu être copié : {e}"))?;
        let (e, s, v) = (entree.clone(), sortie.clone(), vers.clone());
        // Un fil à part : Word se pilote depuis un fil qui lui est réservé (« appartement » COM).
        let (envoi, reception) = std::sync::mpsc::channel();
        std::thread::spawn(move || {
            let _ = envoi.send(convertir(&e, &s, &v));
        });
        tauri::async_runtime::spawn_blocking(move || reception.recv().unwrap_or_else(|_| Err("la conversion s'est arrêtée".into())))
            .await
            .map_err(|_| "la conversion s'est arrêtée".to_string())??;
        std::fs::read(&sortie).map_err(|_| "Word n'a rien produit : le fichier est peut-être protégé ou abîmé".to_string())
    })()
    .await;
    let _ = std::fs::remove_dir_all(&dossier);
    resultat.map(Response::new)
}

#[cfg(windows)]
fn convertir(entree: &std::path::Path, sortie: &std::path::Path, vers: &str) -> Result<(), String> {
    crate::bureautique_com::convertir(entree, sortie, vers)
}

#[cfg(not(windows))]
fn convertir(_: &std::path::Path, _: &std::path::Path, _: &str) -> Result<(), String> {
    Err("la conversion par Word ou Excel n'existe que sous Windows".into())
}
