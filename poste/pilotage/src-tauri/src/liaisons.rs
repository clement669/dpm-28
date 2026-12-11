// Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
// Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
//
// §POSTE-PILOTAGE-LIAISONS — Lot E : les fichiers du poste liés à une pièce jointe.
//
// L'agent choisit un fichier de son poste (boîte « Ouvrir » de Windows) ; l'interface le joint au dossier,
// puis, tant que le logiciel tourne, demande sa date de modification toutes les quelques secondes et
// renvoie chaque nouvel enregistrement (§POSTE-LIAISONS). Rien n'est surveillé par un mécanisme du
// système : une simple lecture de date, que l'antivirus voit comme n'importe quel programme qui regarde
// un fichier.
//
// Sécurité : le logiciel ne lit que les fichiers que l'agent a lui-même choisis dans cette boîte. Leur
// liste est gardée sur le poste (fichiers-lies.json, dans le dossier du logiciel) ; un fichier délié en
// sort. Le logiciel ne modifie ni n'efface jamais ces fichiers.

use serde::Serialize;
use std::collections::BTreeSet;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::time::UNIX_EPOCH;
use tauri::ipc::Response;
use tauri::{AppHandle, Manager, State};
use tauri_plugin_dialog::DialogExt;

/// Les fichiers choisis par l'agent, seuls lisibles.
#[derive(Default)]
pub struct Liaisons(Mutex<Option<BTreeSet<String>>>);

fn registre(app: &AppHandle) -> Result<PathBuf, String> {
    app.path().app_local_data_dir().map(|d| d.join("fichiers-lies.json")).map_err(|e| format!("dossier du logiciel introuvable : {e}"))
}

impl Liaisons {
    fn avec<T>(&self, app: &AppHandle, f: impl FnOnce(&mut BTreeSet<String>) -> T) -> Result<T, String> {
        let mut g = self.0.lock().unwrap();
        if g.is_none() {
            let lus = std::fs::read_to_string(registre(app)?).ok().and_then(|t| serde_json::from_str::<BTreeSet<String>>(&t).ok()).unwrap_or_default();
            *g = Some(lus);
        }
        Ok(f(g.as_mut().unwrap()))
    }
    fn enregistrer(&self, app: &AppHandle) -> Result<(), String> {
        let texte = self.avec(app, |l| serde_json::to_string(l).unwrap_or_default())?;
        let r = registre(app)?;
        if let Some(d) = r.parent() {
            let _ = std::fs::create_dir_all(d);
        }
        std::fs::write(r, texte).map_err(|e| format!("liste des fichiers liés non enregistrée : {e}"))
    }
    fn permis(&self, app: &AppHandle, chemin: &str) -> Result<PathBuf, String> {
        if self.avec(app, |l| l.contains(chemin))? {
            Ok(PathBuf::from(chemin))
        } else {
            Err("ce fichier n'a pas été lié depuis ce poste".into())
        }
    }
}

fn date(p: &Path) -> Option<u64> {
    std::fs::metadata(p).ok()?.modified().ok()?.duration_since(UNIX_EPOCH).ok().map(|d| d.as_millis() as u64)
}

#[derive(Serialize)]
pub struct Choisi {
    chemin: String,
    nom: String,
    date: u64,
}

/// La boîte « Ouvrir » de Windows ; le fichier choisi devient lisible par le logiciel. None : annulé.
#[tauri::command]
pub async fn lien_choisir(app: AppHandle, liaisons: State<'_, Liaisons>) -> Result<Option<Choisi>, String> {
    let Some(f) = app.dialog().file().set_title("Lier un fichier de ce poste au dossier").blocking_pick_file() else {
        return Ok(None);
    };
    let p = f.into_path().map_err(|e| format!("chemin illisible : {e}"))?;
    let chemin = p.display().to_string();
    liaisons.avec(&app, |l| l.insert(chemin.clone()))?;
    liaisons.enregistrer(&app)?;
    let nom = p.file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_else(|| "fichier".into());
    Ok(Some(Choisi { date: date(&p).unwrap_or(0), chemin, nom }))
}

/// La date de dernière modification d'un fichier lié ; None s'il a disparu (déplacé, renommé, effacé).
#[tauri::command]
pub fn lien_date(chemin: String, app: AppHandle, liaisons: State<'_, Liaisons>) -> Result<Option<u64>, String> {
    Ok(date(&liaisons.permis(&app, &chemin)?))
}

/// Le contenu d'un fichier lié. Échoue tant que Word le tient fermé à la lecture : on réessaiera.
#[tauri::command]
pub fn lien_lire(chemin: String, app: AppHandle, liaisons: State<'_, Liaisons>) -> Result<Response, String> {
    let p = liaisons.permis(&app, &chemin)?;
    std::fs::read(&p).map(Response::new).map_err(|e| format!("fichier momentanément illisible : {e}"))
}

/// Ouvre un fichier lié dans son application, comme un double-clic.
#[tauri::command]
pub fn lien_ouvrir(chemin: String, app: AppHandle, liaisons: State<'_, Liaisons>) -> Result<(), String> {
    let p = liaisons.permis(&app, &chemin)?;
    crate::fichiers::ouvrir(&p.display().to_string())
}

/// Délier : le fichier n'est plus lisible par le logiciel (il reste, bien sûr, sur le poste).
#[tauri::command]
pub fn lien_oublier(chemin: String, app: AppHandle, liaisons: State<'_, Liaisons>) -> Result<(), String> {
    liaisons.avec(&app, |l| l.remove(&chemin))?;
    liaisons.enregistrer(&app)
}
