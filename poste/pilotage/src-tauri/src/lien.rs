// Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
// Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
//
// §POSTE-LIEN-PROFOND — Lot H : « Ouvrir dans le logiciel », depuis le navigateur.
//
// L'installeur déclare à Windows les adresses « pilotage-dpm:// » (module officiel « deep-link ») : un clic
// sur un tel lien, dans le navigateur, ouvre le logiciel (ou rouvre celui qui tourne déjà, par le module
// « single-instance »). Le lien ne porte que deux choses, toutes deux vérifiées ici avant d'aller plus loin :
//
//   - page : une adresse de l'outil (« #/dossier/12 »), en caractères simples seulement ;
//   - doc : l'adresse du document Grist, seulement sur grist.numerique.gouv.fr. Elle n'est jamais enregistrée
//     d'office : la page des réglages la propose, et seulement tant qu'aucun document n'est réglé.
//
// Aucune clé ne passe jamais par un tel lien. Le lien arrivé avant que la page soit prête est gardé ici, et
// la page le demande en démarrant (lien_en_attente).

use std::sync::Mutex;
use tauri::{AppHandle, Emitter, Runtime, State, Url};

#[derive(Clone, serde::Serialize, Default, Debug, PartialEq)]
pub struct Lien {
    pub page: Option<String>,
    pub document: Option<String>,
}

#[derive(Default)]
pub struct EnAttente(pub Mutex<Option<Lien>>);

const SERVEUR_ADMIS: &str = "https://grist.numerique.gouv.fr/";

/// Lire un lien « pilotage-dpm://ouvrir?page=…&doc=… » ; ce qui ne convient pas est ignoré.
pub fn lire(url: &Url) -> Option<Lien> {
    if url.scheme() != "pilotage-dpm" {
        return None;
    }
    let mut lien = Lien::default();
    for (cle, valeur) in url.query_pairs() {
        match cle.as_ref() {
            "page" => {
                let ok = valeur.starts_with("#/")
                    && valeur.len() <= 300
                    && valeur.chars().all(|c| c.is_ascii_alphanumeric() || "#/-_.%=&?".contains(c));
                if ok {
                    lien.page = Some(valeur.into_owned());
                }
            }
            "doc" => {
                let ok = valeur.starts_with(SERVEUR_ADMIS)
                    && valeur.len() <= 300
                    && valeur.chars().all(|c| c.is_ascii_alphanumeric() || ":/-_.".contains(c));
                if ok {
                    lien.document = Some(valeur.into_owned());
                }
            }
            _ => {}
        }
    }
    if lien.page.is_none() && lien.document.is_none() {
        return None;
    }
    Some(lien)
}

/// Un lien est arrivé : je le garde pour la page (si elle n'est pas prête), je le lui envoie, et je montre la fenêtre.
pub fn recevoir<R: Runtime>(app: &AppHandle<R>, attente: &EnAttente, urls: &[Url]) {
    for url in urls {
        if let Some(lien) = lire(url) {
            if let Ok(mut a) = attente.0.lock() {
                *a = Some(lien.clone());
            }
            let _ = app.emit("lien-profond", lien);
        }
    }
    crate::bureau::montrer(app);
}

/// La page, prête, demande le lien arrivé avant elle (une seule fois).
#[tauri::command]
pub fn lien_en_attente(attente: State<'_, EnAttente>) -> Option<Lien> {
    attente.0.lock().ok().and_then(|mut a| a.take())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn lit_un_lien_sain() {
        let u = Url::parse("pilotage-dpm://ouvrir?page=%23%2Fdossier%2F12&doc=https%3A%2F%2Fgrist.numerique.gouv.fr%2Fapi%2Fdocs%2FabcDEF12345").unwrap();
        let l = lire(&u).unwrap();
        assert_eq!(l.page.as_deref(), Some("#/dossier/12"));
        assert_eq!(l.document.as_deref(), Some("https://grist.numerique.gouv.fr/api/docs/abcDEF12345"));
    }

    #[test]
    fn refuse_le_reste() {
        assert!(lire(&Url::parse("pilotage-dpm://ouvrir?doc=https%3A%2F%2Fexemple.fr%2Fdoc%2Fabcdefgh").unwrap()).is_none());
        assert!(lire(&Url::parse("pilotage-dpm://ouvrir?page=javascript%3Aalert(1)").unwrap()).is_none());
        assert!(lire(&Url::parse("https://ouvrir?page=%23%2F").unwrap()).is_none());
    }
}
