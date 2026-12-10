// Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
// Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
//
// §POSTE-PILOTAGE-MAJ — Les mises à jour du logiciel, depuis son interface.
//
// Chaque version est publiée par GitHub dans les « Releases » du dépôt (.github/workflows/poste-pilotage.yml) :
// l'installeur, sa signature, et un petit fichier latest.json qui dit quelle est la dernière version. Le
// logiciel lit ce fichier, compare avec sa propre version, télécharge l'installeur, vérifie sa signature
// avec la clé publique écrite dans tauri.conf.json (seul qui détient la clé privée peut publier une mise à
// jour acceptée), puis le lance en mode « passif » : une barre de progression, sans question, sans droits
// d'administrateur (installation dans le profil de l'agent), et le logiciel redémarre.
// Le téléchargement passe par le proxy que Windows indique (§POSTE-PILOTAGE-RESEAU), comme tout le reste.

use crate::reseau::Reseau;
use serde::Serialize;
use std::sync::Mutex;
use tauri::{AppHandle, Url};
use tauri_plugin_updater::{Update, UpdaterExt};

/// L'adresse où le logiciel lit la dernière version (la même que dans tauri.conf.json).
const DERNIERE: &str = "https://github.com/clement669/dpm-28/releases/latest/download/latest.json";

/// La mise à jour trouvée, gardée entre la vérification et l'installation.
#[derive(Default)]
pub struct EnAttente(pub Mutex<Option<Update>>);

#[derive(Serialize)]
pub struct Nouvelle {
    pub version: String,
    pub notes: String,
}

async fn proxy(reseau: &Reseau) -> Option<Url> {
    let p = reseau.chemin(DERNIERE).await.proxy?;
    Url::parse(&if p.contains("://") { p } else { format!("http://{p}") }).ok()
}

/// Y a-t-il une version plus récente que celle-ci ? Rend sa version et ses notes, ou rien.
pub async fn verifier(app: &AppHandle, reseau: &Reseau, attente: &EnAttente) -> Result<Option<Nouvelle>, String> {
    let mut b = app.updater_builder();
    if let Some(p) = proxy(reseau).await {
        b = b.proxy(p);
    }
    let maj = b
        .build()
        .map_err(|e| format!("{e}"))?
        .check()
        .await
        .map_err(|e| format!("Recherche de mise à jour impossible : {e}"))?;
    let reponse = maj.as_ref().map(|u| Nouvelle { version: u.version.clone(), notes: u.body.clone().unwrap_or_default() });
    *attente.0.lock().unwrap() = maj;
    Ok(reponse)
}

/// Télécharge et installe la mise à jour trouvée, puis redémarre le logiciel.
pub async fn installer(app: &AppHandle, attente: &EnAttente) -> Result<(), String> {
    let maj = attente.0.lock().unwrap().take().ok_or("aucune mise à jour en attente : vérifiez d'abord")?;
    maj.download_and_install(|_, _| {}, || {}).await.map_err(|e| format!("La mise à jour n'a pas pu s'installer : {e}"))?;
    // Sous Windows, l'installeur ferme déjà le logiciel ; ailleurs, on redémarre nous-mêmes.
    app.restart();
}
