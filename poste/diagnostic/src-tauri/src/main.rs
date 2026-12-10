// Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
// Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
//
// §POSTE-DIAGNOSTIC-COEUR — Le cœur du diagnostic : les appels réseau, faits par le logiciel lui-même.
//
// Une page web ne peut pas appeler Albert, ni Grist avec une clé : leurs serveurs refusent les appels
// venus d'une autre page (CORS). Un logiciel installé n'a pas cette limite. Je fais donc chaque appel
// de deux façons, pour savoir laquelle passe le réseau de la DSDEN :
// - « logiciel » : la bibliothèque HTTP du programme (reqwest), avec le TLS de Windows et le proxy que
//   Windows indique pour cette adresse (détection automatique, script .pac ou proxy fixe) ;
// - « windows » : WinINet, la pile réseau d'Internet Explorer et d'Office, qui fait tout elle-même
//   (proxy et identification auprès de lui avec la session Windows).
// La version 0.1 passait aussi par PowerShell : c'est fait (PowerShell passe), et lancer PowerShell en
// cachette est justement ce qui inquiète les antivirus ; je l'ai donc retiré.
// Les clés ne sont jamais enregistrées : elles restent en mémoire le temps du test.

#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

#[cfg(windows)]
mod reseau_windows;

use serde::Serialize;
use std::time::{Duration, Instant};

/// Le corps d'une réponse est gardé jusqu'à cette taille : assez pour lire toute la liste des modèles
/// d'Albert ou des tables d'un document (la version 0.1 coupait à 2 000 caractères, ce qui rendait la
/// réponse d'Albert illisible).
const LIMITE: usize = 1_000_000;

#[derive(Serialize)]
struct Reponse {
    /// « logiciel » ou « windows ».
    voie: String,
    /// Code HTTP (0 si aucune réponse).
    statut: u16,
    /// Le corps de la réponse (LIMITE caractères au plus).
    corps: String,
    /// Le message d'erreur réseau, s'il n'y a pas eu de réponse.
    erreur: String,
    /// Le chemin pris : quel proxy, et comment on l'a trouvé.
    chemin: String,
    duree_ms: u128,
}

fn tronquer(t: &str) -> String {
    t.chars().take(LIMITE).collect()
}

/// §POSTE-DIAGNOSTIC-LOGICIEL — Un GET par la bibliothèque du programme, par le proxy que donne Windows.
#[tauri::command]
async fn appel_logiciel(url: String, cle: Option<String>) -> Reponse {
    let debut = Instant::now();
    // La découverte du proxy peut prendre quelques secondes (WPAD) : hors du fil principal.
    let u = url.clone();
    let (proxy, chemin) = tauri::async_runtime::spawn_blocking(move || {
        #[cfg(windows)]
        {
            let c = reseau_windows::proxy_pour(&u);
            let texte = match &c.proxy {
                Some(p) => format!("par le proxy {p} ({})", c.origine),
                None => c.origine.clone(),
            };
            (c.proxy, texte)
        }
        #[cfg(not(windows))]
        {
            let _ = u;
            (None::<String>, "proxy du système".to_string())
        }
    })
    .await
    .unwrap_or((None, "proxy introuvable".into()));
    let erreur = |m: String, chemin: String| Reponse { voie: "logiciel".into(), statut: 0, corps: String::new(), erreur: m, chemin, duree_ms: debut.elapsed().as_millis() };
    let mut b = reqwest::Client::builder().timeout(Duration::from_secs(40)).user_agent("PilotageDPM-diagnostic/0.2");
    if let Some(p) = &proxy {
        let adresse = if p.contains("://") { p.clone() } else { format!("http://{p}") };
        match reqwest::Proxy::all(&adresse) {
            Ok(px) => b = b.proxy(px),
            Err(e) => return erreur(format!("proxy illisible : {e}"), chemin),
        }
    }
    let client = match b.build() {
        Ok(c) => c,
        Err(e) => return erreur(format!("{e}"), chemin),
    };
    let mut req = client.get(&url).header("Accept", "application/json");
    if let Some(c) = cle.filter(|c| !c.trim().is_empty()) {
        req = req.bearer_auth(c.trim());
    }
    match req.send().await {
        Ok(r) => {
            let statut = r.status().as_u16();
            let corps = r.text().await.unwrap_or_default();
            Reponse { voie: "logiciel".into(), statut, corps: tronquer(&corps), erreur: String::new(), chemin, duree_ms: debut.elapsed().as_millis() }
        }
        Err(e) => {
            // La chaîne des causes dit souvent l'essentiel (proxy, certificat, nom introuvable).
            let mut m = format!("{e}");
            let mut s: Option<&dyn std::error::Error> = std::error::Error::source(&e);
            while let Some(c) = s {
                m.push_str(&format!(" ← {c}"));
                s = c.source();
            }
            erreur(m, chemin)
        }
    }
}

/// §POSTE-DIAGNOSTIC-PILE-WINDOWS — Le même GET par WinINet (la pile réseau d'Office).
#[tauri::command]
async fn appel_windows(url: String, cle: Option<String>) -> Reponse {
    let debut = Instant::now();
    let r = tauri::async_runtime::spawn_blocking(move || {
        #[cfg(windows)]
        {
            let c = cle.as_deref().map(str::trim).filter(|c| !c.is_empty());
            reseau_windows::get_wininet(&url, c, LIMITE)
        }
        #[cfg(not(windows))]
        {
            let _ = (url, cle);
            Err::<(u16, String), String>("réservé à Windows".into())
        }
    })
    .await
    .unwrap_or_else(|e| Err(format!("{e}")));
    let duree_ms = debut.elapsed().as_millis();
    let chemin = "réglages Internet de Windows".to_string();
    match r {
        Ok((statut, corps)) => Reponse { voie: "windows".into(), statut, corps: tronquer(&corps), erreur: String::new(), chemin, duree_ms },
        Err(e) => Reponse { voie: "windows".into(), statut: 0, corps: String::new(), erreur: e, chemin, duree_ms },
    }
}

#[derive(Serialize, Default)]
struct Proxy {
    /// Proxy fixe activé dans les réglages Internet de Windows.
    active: bool,
    serveur: String,
    exceptions: String,
    /// Script de configuration automatique (.pac), s'il y en a un.
    script: String,
    /// Détection automatique des paramètres.
    detection: bool,
    /// Variables d'environnement HTTPS_PROXY / HTTP_PROXY (rares sous Windows).
    variables: String,
    systeme: String,
}

/// §POSTE-DIAGNOSTIC-PROXY — Ce que Windows dit du proxy (réglages Internet de la session).
#[tauri::command]
fn proxy_windows() -> Proxy {
    let mut p = Proxy::default();
    p.variables = ["HTTPS_PROXY", "https_proxy", "HTTP_PROXY", "http_proxy"]
        .iter()
        .filter_map(|v| std::env::var(v).ok().map(|x| format!("{v}={x}")))
        .collect::<Vec<_>>()
        .join(" ; ");
    #[cfg(windows)]
    {
        use winreg::enums::HKEY_CURRENT_USER;
        use winreg::RegKey;
        if let Ok(k) = RegKey::predef(HKEY_CURRENT_USER).open_subkey("Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings") {
            p.active = k.get_value::<u32, _>("ProxyEnable").unwrap_or(0) == 1;
            p.serveur = k.get_value::<String, _>("ProxyServer").unwrap_or_default();
            p.exceptions = k.get_value::<String, _>("ProxyOverride").unwrap_or_default();
            p.script = k.get_value::<String, _>("AutoConfigURL").unwrap_or_default();
        }
        if let Ok(k) = RegKey::predef(HKEY_CURRENT_USER).open_subkey("Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings\\Connections") {
            // Octet 8 de DefaultConnectionSettings : 0x08 = détection automatique cochée.
            if let Ok(v) = k.get_raw_value("DefaultConnectionSettings") {
                p.detection = v.bytes.get(8).map(|b| b & 0x08 != 0).unwrap_or(false);
            }
        }
        if let Ok(k) = winreg::RegKey::predef(winreg::enums::HKEY_LOCAL_MACHINE).open_subkey("SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion") {
            let nom = k.get_value::<String, _>("ProductName").unwrap_or_default();
            let build = k.get_value::<String, _>("CurrentBuild").unwrap_or_default();
            p.systeme = format!("{nom} (build {build})");
        }
    }
    p
}

fn main() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![appel_logiciel, appel_windows, proxy_windows])
        .run(tauri::generate_context!())
        .expect("le diagnostic n'a pas pu démarrer");
}
