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

mod albert;
mod boite_mail;
mod envoi_mail;
mod bureau;
mod bureautique;
#[cfg(windows)]
mod bureautique_com;
mod coffre;
mod courriel;
mod edition;
mod fenetres;
mod fichiers;
mod grist;
mod liaisons;
mod lien;
mod maj;
mod ouverture;
mod reseau;

// La découverte du proxy par Windows, écrite pour le diagnostic du poste et partagée telle quelle.
#[cfg(windows)]
#[allow(dead_code)]
#[path = "../../../diagnostic/src-tauri/src/reseau_windows.rs"]
mod reseau_windows;

use fichiers::Fichiers;
use reseau::Reseau;
use serde::{Deserialize, Serialize};
use std::path::PathBuf;
use std::time::Instant;
use tauri::ipc::{InvokeBody, Request, Response};
use tauri::{AppHandle, Manager, State};

use albert::ALBERT;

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
    // « Tout » comprend les comptes de la boîte mail (§POSTE-BOITE-MAIL-COMPTES).
    if quoi == "tout" {
        courriel::oublier_tout()?;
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
async fn verifier(quoi: String, reseau: State<'_, Reseau>) -> Result<Reponse, String> {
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

/// §POSTE-PILOTAGE-GRIST-APPEL — Un appel à l'API du document : « GET tables/Signal/data », « POST apply »
/// (corps JSON)… Rend le corps de la réponse (du JSON), ou le refus de Grist en erreur.
#[tauri::command]
async fn grist(methode: String, chemin: String, corps: Option<String>, reseau: State<'_, Reseau>) -> Result<String, String> {
    let (url, cle) = grist::adresse(&chemin)?;
    let methode = reqwest::Method::from_bytes(methode.to_ascii_uppercase().as_bytes()).map_err(|_| format!("méthode inconnue : {methode}"))?;
    let r = grist::envoyer(&reseau, &url, |c| {
        let mut req = c.request(methode, &url).bearer_auth(&cle).header("Accept", "application/json");
        if let Some(corps) = corps {
            req = req.header("Content-Type", "application/json").body(corps);
        }
        req
    })
    .await?;
    if !r.status().is_success() {
        return Err(grist::refus(r).await);
    }
    r.text().await.map_err(|e| format!("Erreur réseau : {e}"))
}

/// Les octets envoyés par l'interface (corps brut de l'appel), avec le nom et le type du fichier
/// passés en en-têtes (« x-nom », encodé comme dans une adresse, et « x-type »).
fn fichier_recu(request: &Request<'_>) -> Result<(String, String, Vec<u8>), String> {
    let entete = |n: &str| request.headers().get(n).and_then(|v| v.to_str().ok()).unwrap_or("").to_string();
    let nom = grist::nom_du_fichier(&format!("attachment; filename*=UTF-8''{}", entete("x-nom"))).unwrap_or_else(|| "fichier".into());
    let type_ = entete("x-type");
    match request.body() {
        InvokeBody::Raw(octets) => Ok((nom, type_, octets.clone())),
        _ => Err("fichier non reçu".into()),
    }
}

/// Lot 12 du widget, côté logiciel : envoie un fichier dans les pièces jointes du document ;
/// rend la réponse de Grist (la liste des numéros, en JSON).
#[tauri::command]
async fn grist_fichier_envoyer(request: Request<'_>, reseau: State<'_, Reseau>) -> Result<String, String> {
    let (nom, type_, octets) = fichier_recu(&request)?;
    let (url, cle) = grist::adresse("attachments")?;
    let mut partie = reqwest::multipart::Part::bytes(octets).file_name(nom);
    if !type_.is_empty() {
        partie = partie.mime_str(&type_).map_err(|e| format!("type de fichier illisible : {e}"))?;
    }
    let r = grist::envoyer(&reseau, &url, |c| {
        c.post(&url).bearer_auth(&cle).header("X-Requested-With", "XMLHttpRequest").multipart(reqwest::multipart::Form::new().part("upload", partie))
    })
    .await?;
    if !r.status().is_success() {
        return Err(grist::refus(r).await);
    }
    r.text().await.map_err(|e| format!("Erreur réseau : {e}"))
}

/// §POSTE-INSTALLEUR-VERS-GRIST — Lot H : l'installeur de cette version, pris sur GitHub (la publication
/// de la CI) et déposé dans les pièces jointes du document, pour que l'outil web le propose en
/// téléchargement direct. Rend la réponse de Grist (la liste des numéros, en JSON).
#[tauri::command]
async fn installeur_vers_grist(reseau: State<'_, Reseau>) -> Result<String, String> {
    let version = env!("CARGO_PKG_VERSION");
    let source = format!("https://github.com/clement669/dpm-28/releases/download/poste-v{version}/Pilotage-DPM_{version}_x64-setup.exe");
    let (client, _) = reseau.client(&source).await?;
    let r = client.get(&source).send().await.map_err(|e| format!("GitHub injoignable : {e}"))?;
    if !r.status().is_success() {
        return Err(format!("l'installeur {version} n'est pas (encore) publié sur GitHub ({})", r.status()));
    }
    let octets = r.bytes().await.map_err(|e| format!("Erreur réseau : {e}"))?.to_vec();
    if octets.len() < 1_000_000 || &octets[..2] != b"MZ" {
        return Err("le fichier reçu de GitHub n'est pas un installeur Windows".into());
    }
    let (url, cle) = grist::adresse("attachments")?;
    let partie = reqwest::multipart::Part::bytes(octets)
        .file_name("Pilotage-DPM-setup.exe")
        .mime_str("application/vnd.microsoft.portable-executable")
        .map_err(|e| format!("{e}"))?;
    let r = grist::envoyer(&reseau, &url, |c| {
        c.post(&url).bearer_auth(&cle).header("X-Requested-With", "XMLHttpRequest").multipart(reqwest::multipart::Form::new().part("upload", partie))
    })
    .await?;
    if !r.status().is_success() {
        return Err(grist::refus(r).await);
    }
    r.text().await.map_err(|e| format!("Erreur réseau : {e}"))
}

/// Lit une pièce jointe. Rend ses octets, précédés de son type et d'un saut de ligne
/// (« application/pdf\n%PDF-1.7… ») : l'interface en refait un Blob du bon type.
#[tauri::command]
async fn grist_fichier_lire(id: u64, reseau: State<'_, Reseau>) -> Result<Response, String> {
    let (url, cle) = grist::adresse(&format!("attachments/{id}/download"))?;
    let r = grist::envoyer(&reseau, &url, |c| c.get(&url).bearer_auth(&cle)).await?;
    if !r.status().is_success() {
        return Err(grist::refus(r).await);
    }
    let type_ = r.headers().get("content-type").and_then(|v| v.to_str().ok()).unwrap_or("application/octet-stream").replace('\n', "");
    let octets = r.bytes().await.map_err(|e| format!("Erreur réseau : {e}"))?;
    let mut sortie = Vec::with_capacity(type_.len() + 1 + octets.len());
    sortie.extend_from_slice(type_.as_bytes());
    sortie.push(b'\n');
    sortie.extend_from_slice(&octets);
    Ok(Response::new(sortie))
}

/// §POSTE-POLICE-SYSTEME — 0.14.10 : Arial, lue dans les polices de Windows, pour que le PDF de
/// Rédiger ait exactement la police de l'écran (sans elle, Liberation Sans, de mêmes largeurs mais
/// au dessin un peu différent). Seuls ces quatre fichiers peuvent être lus, rien d'autre du disque.
#[tauri::command]
fn police_systeme(style: String) -> Result<Response, String> {
    let nom = match style.as_str() {
        "r" => "arial.ttf",
        "b" => "arialbd.ttf",
        "i" => "ariali.ttf",
        "bi" => "arialbi.ttf",
        _ => return Err("style de police inconnu".into()),
    };
    let windows = std::env::var("WINDIR").unwrap_or_else(|_| "C:\\Windows".into());
    let chemin = PathBuf::from(windows).join("Fonts").join(nom);
    std::fs::read(&chemin).map(Response::new).map_err(|e| format!("{nom} : {e}"))
}

fn dossier_telechargements(app: &AppHandle) -> Result<PathBuf, String> {
    app.path().download_dir().map_err(|e| format!("dossier Téléchargements introuvable : {e}"))
}

/// Le téléchargement du document (« download » : le .grist ; « download/xlsx » : la copie Excel),
/// enregistré dans les Téléchargements ; rend le chemin du fichier.
#[tauri::command]
async fn grist_telecharger(chemin: String, app: AppHandle, reseau: State<'_, Reseau>, fichiers: State<'_, Fichiers>) -> Result<String, String> {
    if !chemin.starts_with("download") {
        return Err(format!("chemin refusé : {chemin}"));
    }
    let (url, cle) = grist::adresse(&chemin)?;
    let r = grist::envoyer(&reseau, &url, |c| c.get(&url).bearer_auth(&cle)).await?;
    if !r.status().is_success() {
        return Err(grist::refus(r).await);
    }
    let nom = r
        .headers()
        .get("content-disposition")
        .and_then(|v| v.to_str().ok())
        .and_then(grist::nom_du_fichier)
        .unwrap_or_else(|| if chemin.contains("xlsx") { "Pilotage DPM.xlsx".into() } else { "Pilotage DPM.grist".into() });
    let octets = r.bytes().await.map_err(|e| format!("Erreur réseau : {e}"))?;
    let cible = fichiers::ecrire(&dossier_telechargements(&app)?, &nom, &octets)?;
    fichiers.noter(&cible);
    Ok(cible.display().to_string())
}

/// Un fichier produit par l'outil (PDF, Excel, Word…), enregistré dans les Téléchargements ;
/// rend son chemin.
#[tauri::command]
async fn enregistrer_fichier(request: Request<'_>, app: AppHandle, fichiers: State<'_, Fichiers>) -> Result<String, String> {
    let (nom, _, octets) = fichier_recu(&request)?;
    let cible = fichiers::ecrire(&dossier_telechargements(&app)?, &nom, &octets)?;
    fichiers.noter(&cible);
    Ok(cible.display().to_string())
}

/// Un document à consulter (« Ouvrir le document ») : copié dans un dossier temporaire du logiciel,
/// puis ouvert dans l'application habituelle de l'agent.
#[tauri::command]
async fn ouvrir_fichier(request: Request<'_>, fichiers: State<'_, Fichiers>) -> Result<String, String> {
    let (nom, _, octets) = fichier_recu(&request)?;
    let cible = fichiers::ecrire(&std::env::temp_dir().join("Pilotage DPM"), &nom, &octets)?;
    fichiers.noter(&cible);
    fichiers::ouvrir(&cible.display().to_string())?;
    Ok(cible.display().to_string())
}

/// Rouvre un fichier que le logiciel vient d'écrire (bouton « Ouvrir » après un enregistrement).
#[tauri::command]
fn ouvrir_chemin(chemin: String, fichiers: State<'_, Fichiers>) -> Result<(), String> {
    let p = PathBuf::from(&chemin);
    if !fichiers.connu(&p) {
        return Err("ce fichier n'a pas été enregistré par le logiciel".into());
    }
    fichiers::ouvrir(&chemin)
}

/// Ouvre un lien dans le navigateur habituel (ou la messagerie, pour « mailto: »).
#[tauri::command]
fn ouvrir_lien(url: String) -> Result<(), String> {
    if !fichiers::lien_permis(&url) {
        return Err(format!("lien refusé : {url}"));
    }
    fichiers::ouvrir(url.trim())
}

/// Les modèles d'Albert (réponse de /v1/models, en JSON).
#[tauri::command]
async fn albert_modeles(reseau: State<'_, Reseau>) -> Result<String, String> {
    albert::modeles(&reseau).await
}

/// §POSTE-PILOTAGE-ALBERT-DISCUTER — Une demande à Albert : rend le texte de sa réponse.
#[tauri::command]
async fn albert_discuter(modele: String, messages: Vec<albert::Message>, reseau: State<'_, Reseau>) -> Result<String, String> {
    albert::discuter(&reseau, &modele, messages).await
}

/// La version du logiciel (celle de Cargo.toml et de tauri.conf.json).
#[tauri::command]
fn version_logiciel() -> &'static str {
    env!("CARGO_PKG_VERSION")
}

/// §POSTE-PILOTAGE-MAJ-COMMANDES — Chercher une mise à jour, puis l'installer.
#[tauri::command]
async fn maj_verifier(app: AppHandle, reseau: State<'_, Reseau>, attente: State<'_, maj::EnAttente>) -> Result<Option<maj::Nouvelle>, String> {
    maj::verifier(&app, &reseau, &attente).await
}

#[tauri::command]
async fn maj_installer(app: AppHandle, attente: State<'_, maj::EnAttente>) -> Result<(), String> {
    maj::installer(&app, &attente).await
}

fn main() {
    tauri::Builder::default()
        // Un second lancement (raccourci, démarrage de session) rouvre simplement la fenêtre déjà là.
        // Lot 10 (§POSTE-PAR-DEFAUT) : un PDF, un .eml, un .ics ou un lien mailto: ouvert depuis Windows arrive ici.
        .plugin(tauri_plugin_single_instance::init(|app, args, dossier| {
            ouverture::recevoir(app, &app.state::<ouverture::Ouverts>(), &args, std::path::Path::new(&dossier));
            bureau::montrer(app)
        }))
        .manage(ouverture::Ouverts::default())
        // Lot H (§POSTE-LIEN-PROFOND) : après « single-instance », qui lui passe les liens d'un second lancement.
        .plugin(tauri_plugin_deep_link::init())
        .manage(lien::EnAttente::default())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_dialog::init())
        .manage(liaisons::Liaisons::default())
        .plugin(tauri_plugin_autostart::init(tauri_plugin_autostart::MacosLauncher::LaunchAgent, Some(vec!["--fond"])))
        // La place et la taille de la fenêtre, d'une séance à l'autre (pas sa visibilité : la fenêtre rangée
        // près de l'horloge ne doit pas rester cachée au lancement suivant).
        .plugin(
            tauri_plugin_window_state::Builder::default()
                .with_state_flags(
                    tauri_plugin_window_state::StateFlags::SIZE
                        | tauri_plugin_window_state::StateFlags::POSITION
                        | tauri_plugin_window_state::StateFlags::MAXIMIZED,
                )
                .build(),
        )
        .manage(bureau::Fond::default())
        .setup(|app| {
            bureau::installer_icone(app.handle())?;
            // §POSTE-LIEN-PROFOND : le lien du lancement, puis ceux qui arrivent ensuite.
            {
                use tauri_plugin_deep_link::DeepLinkExt;
                // L'installeur inscrit déjà « pilotage-dpm:// » ; je le refais pour le compte de la session, au cas où.
                #[cfg(windows)]
                let _ = app.deep_link().register_all();
                let poignee = app.handle().clone();
                if let Ok(Some(urls)) = app.deep_link().get_current() {
                    lien::recevoir(&poignee, &app.state::<lien::EnAttente>(), &urls);
                }
                app.deep_link().on_open_url(move |e| {
                    lien::recevoir(&poignee, &poignee.state::<lien::EnAttente>(), &e.urls());
                });
            }
            // §POSTE-PAR-DEFAUT : se déclarer à Windows (en arrière-plan), puis ce qu'il a confié au lancement.
            std::thread::spawn(ouverture::inscrire);
            {
                let args: Vec<String> = std::env::args().collect();
                let ici = std::env::current_dir().unwrap_or_default();
                ouverture::recevoir(app.handle(), &app.state::<ouverture::Ouverts>(), &args, &ici);
            }
            // La fenêtre naît cachée (tauri.conf.json), le temps de reprendre sa taille et sa place ; on la
            // montre ensuite, sauf au lancement par l'ouverture de session : elle reste près de l'horloge.
            if !std::env::args().any(|a| a == "--fond") {
                if let Some(f) = app.get_webview_window("main") {
                    let _ = f.show();
                }
            }
            Ok(())
        })
        .on_window_event(bureau::surveiller_fermeture)
        .manage(Reseau::default())
        .manage(Fichiers::default())
        .manage(courriel::EnCours::default())
        .manage(boite_mail::Boites::default())
        .manage(maj::EnAttente::default())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .invoke_handler(tauri::generate_handler![
            bureautique::convertir_bureautique,
            ouverture::ouvert_en_attente,
            ouverture::ouvert_vu,
            ouverture::ouvert_lire,
            ouverture::ouvert_avec,
            ouverture::ouvert_dossier,
            ouverture::defaut_etat,
            ouverture::defaut_parametres,
            courriel::mail_comptes,
            courriel::mail_enregistrer,
            courriel::mail_oublier,
            courriel::mail_essayer,
            boite_mail::mail_operation,
            boite_mail::mail_message,
            boite_mail::mail_envoyer,
            boite_mail::mail_deposer,
            reglages,
            enregistrer_reglages,
            oublier,
            verifier,
            grist,
            grist_fichier_envoyer,
            grist_fichier_lire,
            grist_telecharger,
            police_systeme,
            enregistrer_fichier,
            ouvrir_fichier,
            ouvrir_chemin,
            ouvrir_lien,
            albert_modeles,
            albert_discuter,
            version_logiciel,
            installeur_vers_grist,
            lien::lien_en_attente,
            maj_verifier,
            maj_installer,
            fenetres::ouvrir_fenetre,
            bureau::regler_fond,
            bureau::regler_menu_maj,
            bureau::notifier,
            bureau::demarrage_auto,
            bureau::regler_demarrage_auto,
            edition::piece_modifier,
            edition::piece_date,
            edition::piece_lire,
            edition::piece_rouvrir,
            edition::piece_oublier,
            liaisons::lien_choisir,
            liaisons::lien_date,
            liaisons::lien_lire,
            liaisons::lien_ouvrir,
            liaisons::lien_oublier
        ])
        .run(tauri::generate_context!())
        .expect("Pilotage DPM n'a pas pu démarrer");
}
