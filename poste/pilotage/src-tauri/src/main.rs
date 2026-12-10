// Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
// Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
//
// §POSTE-PILOTAGE-COEUR — Le cœur du logiciel : la fenêtre qui affiche l'outil, et les commandes que
// l'interface peut demander au programme.
//
// L'interface est celle du widget, construite en mode « poste » (npm run build:poste). Elle ne peut pas
// appeler Grist avec une clé, ni Albert : leurs serveurs refusent les appels venus d'une page web (CORS).
// Elle demande donc au programme de le faire pour elle, par les commandes ci-dessous. Les clés restent
// dans le programme (§POSTE-PILOTAGE-COFFRE) : aucune commande ne les rend à l'interface.

#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod coffre;
mod reseau;

// La découverte du proxy par Windows, écrite pour le diagnostic du poste et partagée telle quelle.
#[cfg(windows)]
#[allow(dead_code)]
#[path = "../../../diagnostic/src-tauri/src/reseau_windows.rs"]
mod reseau_windows;

use reseau::Reseau;
use serde::{Deserialize, Serialize};
use std::time::Instant;

/// L'adresse de l'API d'Albert (l'IA de l'État, DINUM).
const ALBERT: &str = "https://albert.api.etalab.gouv.fr";

/// Ce que l'interface sait des réglages : les adresses, et seulement la présence des clés.
#[derive(Serialize)]
struct Reglages {
    serveur: String,
    document: String,
    cle_grist: bool,
    cle_albert: bool,
}

fn reglages_actuels() -> Reglages {
    Reglages {
        serveur: coffre::lire(coffre::SERVEUR).unwrap_or_default(),
        document: coffre::lire(coffre::DOCUMENT).unwrap_or_default(),
        cle_grist: coffre::lire(coffre::CLE_GRIST).is_some(),
        cle_albert: coffre::lire(coffre::CLE_ALBERT).is_some(),
    }
}

/// §POSTE-PILOTAGE-REGLAGES — Les réglages du poste, tels que l'interface peut les lire.
#[tauri::command]
fn reglages() -> Reglages {
    reglages_actuels()
}

/// Ce que l'interface envoie : un champ absent ou vide ne change rien.
#[derive(Deserialize)]
struct NouveauxReglages {
    serveur: Option<String>,
    document: Option<String>,
    cle_grist: Option<String>,
    cle_albert: Option<String>,
}

fn rempli(v: &Option<String>) -> Option<&str> {
    v.as_deref().map(str::trim).filter(|v| !v.is_empty())
}

/// Le serveur doit être une adresse https sans chemin (« https://grist.numerique.gouv.fr ») : c'est vers
/// lui, et vers lui seul, que partira la clé Grist.
fn serveur_valide(s: &str) -> Result<String, String> {
    let u = reqwest::Url::parse(s).map_err(|_| format!("adresse du serveur illisible : {s}"))?;
    if u.scheme() != "https" || u.host_str().is_none() {
        return Err("le serveur Grist doit être une adresse en https://".into());
    }
    Ok(u.origin().ascii_serialization())
}

fn document_valide(d: &str) -> Result<String, String> {
    if d.len() > 64 || !d.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_') {
        return Err(format!("identifiant de document illisible : {d}"));
    }
    Ok(d.to_string())
}

#[tauri::command]
fn enregistrer_reglages(r: NouveauxReglages) -> Result<Reglages, String> {
    // Tout est vérifié avant d'écrire quoi que ce soit.
    let serveur = rempli(&r.serveur).map(serveur_valide).transpose()?;
    let document = rempli(&r.document).map(document_valide).transpose()?;
    if let Some(s) = serveur {
        coffre::ecrire(coffre::SERVEUR, &s)?;
    }
    if let Some(d) = document {
        coffre::ecrire(coffre::DOCUMENT, &d)?;
    }
    if let Some(c) = rempli(&r.cle_grist) {
        coffre::ecrire(coffre::CLE_GRIST, c)?;
    }
    if let Some(c) = rempli(&r.cle_albert) {
        coffre::ecrire(coffre::CLE_ALBERT, c)?;
    }
    Ok(reglages_actuels())
}

/// Efface une clé (« grist » ou « albert ») ou tous les réglages (« tout »).
#[tauri::command]
fn oublier(quoi: String) -> Result<Reglages, String> {
    let noms: &[&str] = match quoi.as_str() {
        "grist" => &[coffre::CLE_GRIST],
        "albert" => &[coffre::CLE_ALBERT],
        "tout" => &[coffre::SERVEUR, coffre::DOCUMENT, coffre::CLE_GRIST, coffre::CLE_ALBERT],
        _ => return Err(format!("rien à oublier sous le nom « {quoi} »")),
    };
    for n in noms {
        coffre::effacer(n)?;
    }
    Ok(reglages_actuels())
}

/// La réponse brute d'un appel : l'interface la lit et dit ce qu'elle signifie (src/poste/verifications.ts).
#[derive(Serialize)]
struct Reponse {
    /// Code HTTP (0 s'il n'y a pas eu de réponse).
    statut: u16,
    corps: String,
    /// L'erreur réseau, s'il n'y a pas eu de réponse ; ou ce qui manque pour appeler.
    erreur: String,
    /// Le chemin pris (quel proxy, et comment on l'a su).
    chemin: String,
    duree_ms: u128,
}

/// Un GET, par le chemin que donne Windows, avec la clé en en-tête si l'on en a une.
async fn get(reseau: &Reseau, url: &str, cle: Option<String>) -> Reponse {
    let debut = Instant::now();
    let fin = |statut, corps, erreur, chemin| Reponse { statut, corps, erreur, chemin, duree_ms: debut.elapsed().as_millis() };
    let (client, chemin) = match reseau.client(url).await {
        Ok(c) => c,
        Err(e) => return fin(0, String::new(), e, String::new()),
    };
    let mut req = client.get(url).header("Accept", "application/json");
    if let Some(c) = cle {
        req = req.bearer_auth(c);
    }
    match req.send().await {
        Ok(r) => {
            let statut = r.status().as_u16();
            fin(statut, r.text().await.unwrap_or_default(), String::new(), chemin.explication)
        }
        Err(e) => {
            reseau.oublier(url);
            fin(0, String::new(), reseau::message(&e), chemin.explication)
        }
    }
}

/// §POSTE-PILOTAGE-VERIFIER — Une vérification, faite avec les réglages enregistrés :
/// « profil » (la clé Grist est-elle reconnue ?), « document » (le document est-il lisible ?),
/// « albert » (Albert répond-il ?).
#[tauri::command]
async fn verifier(quoi: String, reseau: tauri::State<'_, Reseau>) -> Result<Reponse, String> {
    let manque = |m: &str| Reponse { statut: 0, corps: String::new(), erreur: m.into(), chemin: String::new(), duree_ms: 0 };
    let r = reglages_actuels();
    Ok(match quoi.as_str() {
        "profil" | "document" if r.serveur.is_empty() => manque("adresse du document manquante"),
        "profil" | "document" if !r.cle_grist => manque("clé Grist manquante"),
        "profil" => get(&reseau, &format!("{}/api/profile/user", r.serveur), coffre::lire(coffre::CLE_GRIST)).await,
        "document" if r.document.is_empty() => manque("adresse du document manquante"),
        "document" => get(&reseau, &format!("{}/api/docs/{}/tables", r.serveur, r.document), coffre::lire(coffre::CLE_GRIST)).await,
        "albert" if !r.cle_albert => manque("clé Albert manquante"),
        "albert" => get(&reseau, &format!("{ALBERT}/v1/models"), coffre::lire(coffre::CLE_ALBERT)).await,
        _ => return Err(format!("vérification inconnue : {quoi}")),
    })
}

fn main() {
    tauri::Builder::default()
        .manage(Reseau::default())
        .invoke_handler(tauri::generate_handler![reglages, enregistrer_reglages, oublier, verifier])
        .run(tauri::generate_context!())
        .expect("Pilotage DPM n'a pas pu démarrer");
}
