// Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
// Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
//
// §POSTE-DIAGNOSTIC-COEUR — Le cœur du diagnostic : les appels réseau, faits par le logiciel lui-même.
//
// Une page web ne peut pas appeler Albert, ni Grist avec une clé : leurs serveurs refusent les appels
// venus d'une autre page (CORS). Un logiciel installé n'a pas cette limite. Je fais donc chaque appel
// de deux façons, pour savoir laquelle passe le réseau de la DSDEN :
// - « logiciel » : la bibliothèque HTTP du programme (reqwest), avec le TLS de Windows et le proxy
//   écrit dans les réglages Internet de Windows ;
// - « PowerShell » : la pile réseau de Windows elle-même (celle d'Edge et d'Excel), qui sait aussi
//   suivre un script de configuration automatique du proxy (.pac).
// Les clés ne sont jamais enregistrées : elles restent en mémoire le temps du test, et passent à
// PowerShell par une variable d'environnement (jamais sur la ligne de commande).

#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use serde::Serialize;
use std::time::{Duration, Instant};

#[derive(Serialize)]
struct Reponse {
    /// « logiciel » ou « powershell ».
    voie: String,
    /// Code HTTP (0 si aucune réponse).
    statut: u16,
    /// Début du corps de la réponse (2 000 caractères au plus).
    corps: String,
    /// Le message d'erreur réseau, s'il n'y a pas eu de réponse.
    erreur: String,
    duree_ms: u128,
}

fn tronquer(t: &str) -> String {
    t.chars().take(2000).collect()
}

/// §POSTE-DIAGNOSTIC-LOGICIEL — Un GET par la bibliothèque du programme.
#[tauri::command]
async fn appel_logiciel(url: String, cle: Option<String>) -> Reponse {
    let debut = Instant::now();
    let client = match reqwest::Client::builder()
        .timeout(Duration::from_secs(40))
        .user_agent("PilotageDPM-diagnostic/0.1")
        .build()
    {
        Ok(c) => c,
        Err(e) => {
            return Reponse { voie: "logiciel".into(), statut: 0, corps: String::new(), erreur: format!("{e}"), duree_ms: 0 }
        }
    };
    let mut req = client.get(&url).header("Accept", "application/json");
    if let Some(c) = cle.filter(|c| !c.trim().is_empty()) {
        req = req.bearer_auth(c.trim());
    }
    match req.send().await {
        Ok(r) => {
            let statut = r.status().as_u16();
            let corps = r.text().await.unwrap_or_default();
            Reponse { voie: "logiciel".into(), statut, corps: tronquer(&corps), erreur: String::new(), duree_ms: debut.elapsed().as_millis() }
        }
        Err(e) => {
            // La chaîne des causes dit souvent l'essentiel (proxy, certificat, nom introuvable).
            let mut m = format!("{e}");
            let mut s: Option<&dyn std::error::Error> = std::error::Error::source(&e);
            while let Some(c) = s {
                m.push_str(&format!(" ← {c}"));
                s = c.source();
            }
            Reponse { voie: "logiciel".into(), statut: 0, corps: String::new(), erreur: m, duree_ms: debut.elapsed().as_millis() }
        }
    }
}

/// Le script PowerShell : TLS 1.2, proxy du système avec les identifiants de la session Windows.
const SCRIPT_PS: &str = r#"
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
try { [System.Net.WebRequest]::DefaultWebProxy.Credentials = [System.Net.CredentialCache]::DefaultNetworkCredentials } catch { }
$h = @{ Accept = 'application/json' }
if ($env:DPM_CLE) { $h.Authorization = 'Bearer ' + $env:DPM_CLE }
try {
  $r = Invoke-WebRequest -Uri $env:DPM_URL -Headers $h -UseBasicParsing -TimeoutSec 40
  'STATUT:' + [int]$r.StatusCode
  $r.Content
} catch {
  $resp = $_.Exception.Response
  if ($resp) {
    'STATUT:' + [int]$resp.StatusCode
    try { (New-Object System.IO.StreamReader($resp.GetResponseStream())).ReadToEnd() } catch { }
  } else {
    'ERREUR:' + $_.Exception.Message
  }
}
"#;

/// §POSTE-DIAGNOSTIC-POWERSHELL — Le même GET par la pile réseau de Windows.
#[tauri::command]
async fn appel_powershell(url: String, cle: Option<String>) -> Reponse {
    let debut = Instant::now();
    let r = tauri::async_runtime::spawn_blocking(move || {
        let mut c = std::process::Command::new("powershell.exe");
        c.args(["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", SCRIPT_PS]);
        c.env("DPM_URL", &url);
        match cle.filter(|c| !c.trim().is_empty()) {
            Some(k) => c.env("DPM_CLE", k.trim()),
            None => c.env_remove("DPM_CLE"),
        };
        #[cfg(windows)]
        {
            use std::os::windows::process::CommandExt;
            c.creation_flags(0x0800_0000); // pas de fenêtre noire
        }
        c.output()
    })
    .await;
    let duree_ms = debut.elapsed().as_millis();
    let sortie = match r {
        Ok(Ok(o)) => o,
        Ok(Err(e)) => return Reponse { voie: "powershell".into(), statut: 0, corps: String::new(), erreur: format!("PowerShell n'a pas pu être lancé : {e}"), duree_ms },
        Err(e) => return Reponse { voie: "powershell".into(), statut: 0, corps: String::new(), erreur: format!("{e}"), duree_ms },
    };
    let texte = String::from_utf8_lossy(&sortie.stdout).trim_start_matches('\u{feff}').to_string();
    let mut lignes = texte.lines();
    let premiere = lignes.next().unwrap_or("").trim().to_string();
    let reste: String = lignes.collect::<Vec<_>>().join("\n");
    if let Some(s) = premiere.strip_prefix("STATUT:") {
        Reponse { voie: "powershell".into(), statut: s.trim().parse().unwrap_or(0), corps: tronquer(&reste), erreur: String::new(), duree_ms }
    } else {
        let err = premiere.strip_prefix("ERREUR:").map(|e| e.to_string()).unwrap_or_else(|| {
            let e = String::from_utf8_lossy(&sortie.stderr);
            if e.trim().is_empty() { "réponse de PowerShell illisible".into() } else { tronquer(e.trim()) }
        });
        Reponse { voie: "powershell".into(), statut: 0, corps: String::new(), erreur: err, duree_ms }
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
        .invoke_handler(tauri::generate_handler![appel_logiciel, appel_powershell, proxy_windows])
        .run(tauri::generate_context!())
        .expect("le diagnostic n'a pas pu démarrer");
}
