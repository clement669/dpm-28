// Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
// Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
//
// §POSTE-PILOTAGE-RESEAU — Le réseau : chaque appel passe par le proxy que Windows indique pour l'adresse.
//
// C'est la voie validée par le diagnostic du poste (version 0.2) : sur le réseau de la DSDEN, le proxy
// n'est connu que par détection automatique (WPAD), que la bibliothèque HTTP du programme (reqwest) ne
// sait pas faire seule. Je demande donc le proxy à Windows (WinHTTP, module partagé avec le diagnostic),
// puis je le donne à reqwest. La découverte prend parfois quelques secondes : je la retiens par serveur,
// et je l'oublie si un appel échoue faute de réseau (changement de réseau, poste emporté chez soi).

use std::collections::HashMap;
use std::sync::Mutex;
use std::time::Duration;

/// Le chemin vers un serveur : le proxy (« hôte:port ») ou aucun, et une phrase qui dit comment on l'a su.
#[derive(Clone)]
pub struct Chemin {
    pub proxy: Option<String>,
    pub explication: String,
}

#[derive(Default)]
pub struct Reseau {
    chemins: Mutex<HashMap<String, Chemin>>,
    clients: Mutex<HashMap<Option<String>, reqwest::Client>>,
}

/// Le serveur d'une adresse (« https://grist.numerique.gouv.fr »), clé de la mémoire des chemins.
fn serveur(url: &str) -> String {
    reqwest::Url::parse(url).map(|u| u.origin().ascii_serialization()).unwrap_or_else(|_| url.to_string())
}

fn decouvrir(url: String) -> Chemin {
    #[cfg(windows)]
    {
        let c = crate::reseau_windows::proxy_pour(&url);
        let explication = match &c.proxy {
            Some(p) => format!("par le proxy {p} ({})", c.origine),
            None => c.origine.clone(),
        };
        Chemin { proxy: c.proxy, explication }
    }
    #[cfg(not(windows))]
    {
        let _ = url;
        Chemin { proxy: None, explication: "proxy du système".into() }
    }
}

impl Reseau {
    /// Le chemin vers le serveur de cette adresse (découvert une fois, puis retenu).
    pub async fn chemin(&self, url: &str) -> Chemin {
        let cle = serveur(url);
        if let Some(c) = self.chemins.lock().unwrap().get(&cle) {
            return c.clone();
        }
        let u = url.to_string();
        let c = tauri::async_runtime::spawn_blocking(move || decouvrir(u))
            .await
            .unwrap_or(Chemin { proxy: None, explication: "proxy introuvable".into() });
        self.chemins.lock().unwrap().insert(cle, c.clone());
        c
    }

    /// Oublie le chemin vers ce serveur : le prochain appel le redemandera à Windows.
    pub fn oublier(&self, url: &str) {
        self.chemins.lock().unwrap().remove(&serveur(url));
    }

    /// Un client HTTP prêt pour cette adresse, avec la phrase qui décrit son chemin.
    pub async fn client(&self, url: &str) -> Result<(reqwest::Client, Chemin), String> {
        let chemin = self.chemin(url).await;
        if let Some(c) = self.clients.lock().unwrap().get(&chemin.proxy) {
            return Ok((c.clone(), chemin));
        }
        let mut b = reqwest::Client::builder()
            .connect_timeout(Duration::from_secs(20))
            .timeout(Duration::from_secs(120))
            .user_agent(concat!("PilotageDPM/", env!("CARGO_PKG_VERSION")));
        if let Some(p) = &chemin.proxy {
            let adresse = if p.contains("://") { p.clone() } else { format!("http://{p}") };
            b = b.proxy(reqwest::Proxy::all(&adresse).map_err(|e| format!("proxy illisible : {e}"))?);
        }
        let client = b.build().map_err(|e| format!("{e}"))?;
        self.clients.lock().unwrap().insert(chemin.proxy.clone(), client.clone());
        Ok((client, chemin))
    }
}

/// Le message d'une erreur réseau, avec la chaîne de ses causes (proxy, certificat, nom introuvable…).
pub fn message(e: &reqwest::Error) -> String {
    let mut m = format!("{e}");
    let mut s: Option<&dyn std::error::Error> = std::error::Error::source(e);
    while let Some(c) = s {
        m.push_str(&format!(" ← {c}"));
        s = c.source();
    }
    m
}
