// Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
// Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
//
// §POSTE-PILOTAGE-EDITION — Lot D : modifier une pièce jointe dans Word ou Excel, puis renvoyer la
// version modifiée.
//
// La pièce est copiée dans un dossier de travail du logiciel, propre à l'agent
// (%LOCALAPPDATA%\fr.dsden28.pilotage-dpm\Pièces en cours\<numéro de la pièce>\), puis ouverte dans son
// application habituelle, comme par un double-clic. L'interface demande ensuite, toutes les quelques
// secondes, la date de dernière modification du fichier : quand elle change, elle propose de renvoyer
// la nouvelle version. Rien ne part tout seul (la synchronisation automatique est l'objet du lot E).
//
// Sécurité : le logiciel ne lit et n'efface que dans ce dossier de travail (chemins vérifiés après
// résolution, pour qu'un « ..\ » ne permette pas d'en sortir).

use crate::fichiers;
use serde::Serialize;
use std::path::{Path, PathBuf};
use std::time::UNIX_EPOCH;
use tauri::ipc::{Request, Response};
use tauri::{AppHandle, Manager};

/// Le dossier de travail des pièces en cours de modification.
fn dossier(app: &AppHandle) -> Result<PathBuf, String> {
    app.path()
        .app_local_data_dir()
        .map(|d| d.join("Pièces en cours"))
        .map_err(|e| format!("dossier de travail introuvable : {e}"))
}

/// Un chemin donné par l'interface, accepté seulement s'il est bien dans le dossier de travail.
fn dans_le_dossier(app: &AppHandle, chemin: &str) -> Result<PathBuf, String> {
    let base = dossier(app)?;
    let base = base.canonicalize().unwrap_or(base);
    let p = PathBuf::from(chemin).canonicalize().map_err(|_| "la copie de travail n'existe plus".to_string())?;
    if p.starts_with(&base) {
        Ok(p)
    } else {
        Err("chemin refusé : hors du dossier de travail du logiciel".into())
    }
}

/// La date de dernière modification, en millisecondes (0 si Windows ne la donne pas).
fn date(p: &Path) -> u64 {
    std::fs::metadata(p)
        .and_then(|m| m.modified())
        .ok()
        .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

#[derive(Serialize)]
pub struct Copie {
    chemin: String,
    date: u64,
}

/// Copie la pièce (octets bruts, nom en en-tête, numéro de la pièce dans « x-piece ») dans le dossier de
/// travail et l'ouvre. « x-remplacer: non » garde la copie déjà là (des modifications pas encore
/// renvoyées) : on se contente de la rouvrir.
#[tauri::command]
pub async fn piece_modifier(request: Request<'_>, app: AppHandle) -> Result<Copie, String> {
    let (nom, _, octets) = crate::fichier_recu(&request)?;
    let entete = |n: &str| request.headers().get(n).and_then(|v| v.to_str().ok()).unwrap_or("").to_string();
    let piece: u64 = entete("x-piece").parse().map_err(|_| "numéro de pièce manquant".to_string())?;
    let remplacer = entete("x-remplacer") != "non";
    let d = dossier(&app)?.join(piece.to_string());
    std::fs::create_dir_all(&d).map_err(|e| format!("dossier de travail inaccessible : {e}"))?;
    let chemin = d.join(fichiers::nom_sur(&nom));
    if remplacer || !chemin.exists() {
        // Si Word tient déjà le fichier ouvert, l'écriture échoue : on rouvre alors ce qui est là.
        if let Err(e) = std::fs::write(&chemin, &octets) {
            if !chemin.exists() {
                return Err(format!("la copie de travail n'a pas pu être écrite : {e}"));
            }
        }
    }
    fichiers::ouvrir(&chemin.display().to_string())?;
    Ok(Copie { date: date(&chemin), chemin: chemin.display().to_string() })
}

/// La date de dernière modification de la copie de travail ; None si elle a disparu.
#[tauri::command]
pub fn piece_date(chemin: String, app: AppHandle) -> Option<u64> {
    dans_le_dossier(&app, &chemin).ok().map(|p| date(&p))
}

/// Les octets de la copie de travail, pour les renvoyer dans le document.
#[tauri::command]
pub fn piece_lire(chemin: String, app: AppHandle) -> Result<Response, String> {
    let p = dans_le_dossier(&app, &chemin)?;
    let octets = std::fs::read(&p).map_err(|e| format!("la copie n'a pas pu être lue (est-elle encore en cours d'enregistrement ?) : {e}"))?;
    Ok(Response::new(octets))
}

/// Rouvre la copie de travail (déjà là) dans son application.
#[tauri::command]
pub fn piece_rouvrir(chemin: String, app: AppHandle) -> Result<(), String> {
    let p = dans_le_dossier(&app, &chemin)?;
    fichiers::ouvrir(&p.display().to_string())
}

/// Efface la copie de travail (et son dossier s'il est vide). Échoue si Word la tient encore ouverte.
#[tauri::command]
pub fn piece_oublier(chemin: String, app: AppHandle) -> Result<(), String> {
    let Ok(p) = dans_le_dossier(&app, &chemin) else { return Ok(()) };
    std::fs::remove_file(&p).map_err(|_| "la copie est encore ouverte (dans Word ou Excel ?) : fermez-la d'abord".to_string())?;
    if let Some(d) = p.parent() {
        let _ = std::fs::remove_dir(d);
    }
    Ok(())
}
