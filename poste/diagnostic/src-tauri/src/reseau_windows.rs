// Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
// Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
//
// §POSTE-DIAGNOSTIC-WINDOWS — Ce que seul Windows sait faire : trouver le proxy, et appeler par WinINet.
//
// Le premier diagnostic (10 déc. 2026) l'a montré : sur un poste de la DSDEN, le proxy n'est écrit nulle
// part ; Windows le découvre tout seul (« Détection automatique des paramètres », protocole WPAD). La
// bibliothèque HTTP du programme (reqwest) ne sait pas faire cette découverte : elle tentait donc une
// connexion directe, que le pare-feu laisse sans réponse (erreur 10060). Je propose ici deux remèdes :
// - demander à Windows (WinHTTP) quel proxy utiliser pour une adresse donnée, puis le donner à reqwest ;
// - ou faire l'appel entièrement par WinINet, la pile réseau d'Internet Explorer et d'Office (celle
//   qu'utilise Excel), qui découvre le proxy et s'y identifie avec la session Windows.

use std::ffi::c_void;
use std::ptr::{null, null_mut};
use windows_sys::Win32::Foundation::{GetLastError, GlobalFree};
use windows_sys::Win32::Networking::WinHttp::*;
use windows_sys::Win32::Networking::WinInet::*;

/// Une chaîne Rust en chaîne Windows (UTF-16 terminée par un zéro).
fn large(s: &str) -> Vec<u16> {
    s.encode_utf16().chain(std::iter::once(0)).collect()
}

/// Lit une chaîne Windows rendue par WinHTTP, puis libère sa mémoire.
unsafe fn lire_et_liberer(p: *mut u16) -> String {
    if p.is_null() {
        return String::new();
    }
    unsafe {
        let mut n = 0;
        while *p.add(n) != 0 {
            n += 1;
        }
        let s = String::from_utf16_lossy(std::slice::from_raw_parts(p, n));
        GlobalFree(p as *mut c_void);
        s
    }
}

/// Le premier proxy d'une liste Windows (« a:8080;b:8080 », « https=a:8080;http=b:80 »…), ou rien
/// si la liste dit « DIRECT ».
fn premier_proxy(liste: &str) -> Option<String> {
    let entrees: Vec<&str> = liste.split(|c| c == ';' || c == ' ').map(str::trim).filter(|e| !e.is_empty()).collect();
    let choisie = entrees
        .iter()
        .find_map(|e| e.strip_prefix("https="))
        .or_else(|| entrees.iter().copied().find(|e| !e.contains('=')))?;
    if choisie.eq_ignore_ascii_case("DIRECT") {
        None
    } else {
        Some(choisie.to_string())
    }
}

fn message_winhttp(code: u32) -> &'static str {
    match code {
        12180 => "la détection automatique n'a trouvé aucun proxy",
        12167 => "le script de proxy (.pac) n'a pas pu être téléchargé",
        12166 => "le script de proxy (.pac) contient une erreur",
        12178 => "aucun proxy pour cette adresse",
        _ => "erreur de WinHTTP",
    }
}

/// Le chemin que prendra un appel : un proxy (« hôte:port »), ou aucun, et comment on l'a su.
pub struct Chemin {
    pub proxy: Option<String>,
    pub origine: String,
}

/// §POSTE-DIAGNOSTIC-WPAD — Demande à Windows le proxy à utiliser pour cette adresse, comme le fait Edge :
/// script .pac s'il y en a un, sinon détection automatique (WPAD), sinon proxy fixe, sinon direct.
pub fn proxy_pour(url: &str) -> Chemin {
    unsafe {
        let mut ie: WINHTTP_CURRENT_USER_IE_PROXY_CONFIG = std::mem::zeroed();
        let lu = WinHttpGetIEProxyConfigForCurrentUser(&mut ie) != 0;
        let auto = lu && ie.fAutoDetect != 0;
        let script = if lu { lire_et_liberer(ie.lpszAutoConfigUrl) } else { String::new() };
        let fixe = if lu { lire_et_liberer(ie.lpszProxy) } else { String::new() };
        let _ = if lu { lire_et_liberer(ie.lpszProxyBypass) } else { String::new() };

        let mut echec = String::new();
        if auto || !script.is_empty() {
            let session = WinHttpOpen(large("PilotageDPM-diagnostic/0.2").as_ptr(), WINHTTP_ACCESS_TYPE_NO_PROXY, null(), null(), 0);
            if !session.is_null() {
                let script_l = large(&script);
                let mut options: WINHTTP_AUTOPROXY_OPTIONS = std::mem::zeroed();
                if !script.is_empty() {
                    options.dwFlags = WINHTTP_AUTOPROXY_CONFIG_URL;
                    options.lpszAutoConfigUrl = script_l.as_ptr();
                } else {
                    options.dwFlags = WINHTTP_AUTOPROXY_AUTO_DETECT;
                    options.dwAutoDetectFlags = WINHTTP_AUTO_DETECT_TYPE_DHCP | WINHTTP_AUTO_DETECT_TYPE_DNS_A;
                }
                // Si le serveur du script demande qui l'on est, répondre avec la session Windows.
                options.fAutoLogonIfChallenged = 1;
                let mut info: WINHTTP_PROXY_INFO = std::mem::zeroed();
                let ok = WinHttpGetProxyForUrl(session, large(url).as_ptr(), &mut options, &mut info) != 0;
                let code = GetLastError();
                WinHttpCloseHandle(session);
                let origine = if script.is_empty() { "détection automatique (WPAD)" } else { "script de proxy (.pac)" };
                if ok {
                    let liste = lire_et_liberer(info.lpszProxy);
                    let _ = lire_et_liberer(info.lpszProxyBypass);
                    if info.dwAccessType == WINHTTP_ACCESS_TYPE_NAMED_PROXY {
                        if let Some(p) = premier_proxy(&liste) {
                            return Chemin { proxy: Some(p), origine: origine.to_string() };
                        }
                    }
                    return Chemin { proxy: None, origine: format!("{origine} : connexion directe") };
                }
                echec = format!("{origine} : {} ({code}) ; ", message_winhttp(code));
            }
        }
        if let Some(p) = premier_proxy(&fixe) {
            return Chemin { proxy: Some(p), origine: format!("{echec}proxy fixe des réglages Internet") };
        }
        Chemin { proxy: None, origine: format!("{echec}aucun proxy trouvé : connexion directe") }
    }
}

fn message_wininet(code: u32) -> String {
    let sens = match code {
        12002 => "délai dépassé",
        12007 => "nom du serveur introuvable",
        12029 => "connexion impossible",
        12030 => "connexion interrompue",
        12031 => "connexion réinitialisée",
        12037 | 12038 | 12044 | 12045 | 12057 | 12169 | 12175 => "problème de certificat ou de sécurité",
        12152 => "réponse invalide du serveur",
        12180 => "détection automatique du proxy en échec",
        _ => "erreur réseau",
    };
    format!("WinINet {code} : {sens}")
}

/// Ferme une poignée WinINet en fin de bloc, même en cas d'erreur.
struct Poignee(*mut c_void);
impl Drop for Poignee {
    fn drop(&mut self) {
        if !self.0.is_null() {
            unsafe { InternetCloseHandle(self.0) };
        }
    }
}

/// §POSTE-DIAGNOSTIC-WININET — Un GET par WinINet, avec les réglages Internet de la session (proxy
/// découvert, identification Windows auprès du proxy). Rend le code HTTP et le corps.
pub fn get_wininet(url: &str, cle: Option<&str>, limite: usize) -> Result<(u16, String), String> {
    let u = reqwest::Url::parse(url).map_err(|e| format!("adresse invalide : {e}"))?;
    let hote = u.host_str().ok_or("adresse sans serveur")?.to_string();
    let port = u.port_or_known_default().unwrap_or(443);
    let mut chemin = u.path().to_string();
    if let Some(q) = u.query() {
        chemin.push('?');
        chemin.push_str(q);
    }
    let mut entetes = String::from("Accept: application/json\r\n");
    if let Some(c) = cle {
        entetes.push_str(&format!("Authorization: Bearer {c}\r\n"));
    }
    unsafe {
        let racine = Poignee(InternetOpenW(large("PilotageDPM-diagnostic/0.2").as_ptr(), INTERNET_OPEN_TYPE_PRECONFIG, null(), null(), 0));
        if racine.0.is_null() {
            return Err(message_wininet(GetLastError()));
        }
        let delai: u32 = 40_000;
        for option in [INTERNET_OPTION_CONNECT_TIMEOUT, INTERNET_OPTION_SEND_TIMEOUT, INTERNET_OPTION_RECEIVE_TIMEOUT] {
            InternetSetOptionW(racine.0, option, &delai as *const u32 as *const c_void, 4);
        }
        let connexion = Poignee(InternetConnectW(racine.0, large(&hote).as_ptr(), port, null(), null(), INTERNET_SERVICE_HTTP, 0, 0));
        if connexion.0.is_null() {
            return Err(message_wininet(GetLastError()));
        }
        let drapeaux = INTERNET_FLAG_SECURE | INTERNET_FLAG_RELOAD | INTERNET_FLAG_NO_CACHE_WRITE | INTERNET_FLAG_NO_COOKIES | INTERNET_FLAG_NO_UI;
        let requete = Poignee(HttpOpenRequestW(connexion.0, large("GET").as_ptr(), large(&chemin).as_ptr(), null(), null(), null(), drapeaux, 0));
        if requete.0.is_null() {
            return Err(message_wininet(GetLastError()));
        }
        let entetes_l: Vec<u16> = entetes.encode_utf16().collect();
        if HttpSendRequestW(requete.0, entetes_l.as_ptr(), entetes_l.len() as u32, null(), 0) == 0 {
            return Err(message_wininet(GetLastError()));
        }
        let mut statut: u32 = 0;
        let mut taille: u32 = 4;
        HttpQueryInfoW(requete.0, HTTP_QUERY_STATUS_CODE | HTTP_QUERY_FLAG_NUMBER, &mut statut as *mut u32 as *mut c_void, &mut taille, null_mut());
        let mut corps: Vec<u8> = Vec::new();
        let mut tampon = [0u8; 8192];
        loop {
            let mut lus: u32 = 0;
            if InternetReadFile(requete.0, tampon.as_mut_ptr() as *mut c_void, tampon.len() as u32, &mut lus) == 0 {
                return Err(message_wininet(GetLastError()));
            }
            if lus == 0 || corps.len() >= limite {
                break;
            }
            corps.extend_from_slice(&tampon[..lus as usize]);
        }
        Ok((statut as u16, String::from_utf8_lossy(&corps).into_owned()))
    }
}

#[cfg(test)]
mod tests {
    // §TESTS-POSTE-PROXY — La lecture des listes de proxy de Windows.
    use super::premier_proxy;
    #[test]
    fn listes() {
        assert_eq!(premier_proxy("proxy.ac:3128"), Some("proxy.ac:3128".into()));
        assert_eq!(premier_proxy("a:8080; b:8080"), Some("a:8080".into()));
        assert_eq!(premier_proxy("http=a:80;https=b:443"), Some("b:443".into()));
        assert_eq!(premier_proxy("DIRECT"), None);
        assert_eq!(premier_proxy(""), None);
    }
}
