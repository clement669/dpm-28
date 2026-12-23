// Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
// Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
//
// §POSTE-BOITE-MAIL-ENVOI — Version 0.104.0 : envoyer un courriel par le serveur d'envoi (SMTP) du compte.
//
// L'interface compose le message entier (§MAIL-ECRIRE) ; ici, je le remets au serveur, puis j'en dépose une copie
// dans « Envoyés ». Quatre règles :
//  - jamais d'identification ni de message sur une connexion en clair : sur le port 587, le chiffrement (STARTTLS)
//    est exigé avant d'aller plus loin ;
//  - un seul essai. Si la connexion lâche une fois le message remis, je ne sais pas s'il est parti : je le dis
//    (« incertain ») au lieu de risquer un double envoi ;
//  - si un destinataire est refusé, rien ne part : l'agent corrige l'adresse, puis renvoie à tous ;
//  - la copie cachée (« Bcc ») est retirée du message envoyé, et gardée dans la copie de l'agent.

use crate::courriel::{self, Canal};
use std::fmt::Debug;
use std::time::Duration;
use tokio::io::{AsyncRead, AsyncWrite, AsyncWriteExt};

/// Le temps de remettre un message avec ses pièces jointes, par un réseau lent.
const DELAI_ENVOI: Duration = Duration::from_secs(300);

/// Un échec, avec un code que l'interface sait traduire : « reseau », « certificat », « refus », « destinataire »,
/// « taille », « serveur », « incertain ».
#[derive(Debug, PartialEq)]
pub struct Echec {
    pub code: &'static str,
    pub message: String,
}

impl Echec {
    fn new(code: &'static str, message: impl Into<String>) -> Self {
        Echec { code, message: message.into() }
    }
}
impl From<Echec> for String {
    fn from(e: Echec) -> String {
        format!("[{}] {}", e.code, e.message)
    }
}

/// Une adresse qu'on peut écrire dans une commande : ni espace, ni chevron, ni retour à la ligne.
pub fn adresse_valide(a: &str) -> bool {
    let Some((nom, domaine)) = a.rsplit_once('@') else { return false };
    a.len() <= 254 && !nom.is_empty() && domaine.contains('.') && a.is_ascii() && a.chars().all(|c| c.is_ascii_graphic() && !"<>()[],;:\\\"".contains(c))
}

/// Le message sans son en-tête « Bcc » (ni ses lignes de suite) ; le corps n'est pas touché.
pub fn sans_copie_cachee(message: &[u8]) -> Vec<u8> {
    let mut sortie = Vec::with_capacity(message.len());
    let mut reste = message;
    let mut dans_bcc = false;
    while !reste.is_empty() {
        let fin = reste.iter().position(|&o| o == b'\n').map_or(reste.len(), |i| i + 1);
        let (ligne, suite) = reste.split_at(fin);
        if ligne == b"\r\n" || ligne == b"\n" {
            break;
        }
        if !matches!(ligne[0], b' ' | b'\t') {
            dans_bcc = ligne.len() >= 4 && ligne[..4].eq_ignore_ascii_case(b"bcc:");
        }
        if !dans_bcc {
            sortie.extend_from_slice(ligne);
        }
        reste = suite;
    }
    sortie.extend_from_slice(reste);
    sortie
}

/// Le message tel qu'il voyage : une ligne qui commence par un point en prend un second, et un point seul le termine.
fn pour_le_voyage(message: &[u8]) -> Vec<u8> {
    let mut s = Vec::with_capacity(message.len() + 64);
    let mut debut = true;
    let mut avant = 0u8;
    for &o in message {
        if o == b'\n' && avant != b'\r' {
            s.push(b'\r');
        }
        if debut && o == b'.' {
            s.push(b'.');
        }
        s.push(o);
        debut = o == b'\n';
        avant = o;
    }
    if !s.ends_with(b"\r\n") {
        s.extend_from_slice(b"\r\n");
    }
    s.extend_from_slice(b".\r\n");
    s
}

fn base64(octets: &[u8]) -> String {
    const LETTRES: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut s = String::new();
    for t in octets.chunks(3) {
        let n = (u32::from(t[0]) << 16) | (u32::from(*t.get(1).unwrap_or(&0)) << 8) | u32::from(*t.get(2).unwrap_or(&0));
        for i in 0..4 {
            s.push(if i <= t.len() { LETTRES[(n >> (18 - 6 * i) & 63) as usize] as char } else { '=' });
        }
    }
    s
}

type Reponse = (String, Vec<String>);

/// Une commande, et sa réponse. Une coupure ici est sans risque : le message n'est pas encore remis.
async fn dire<T: AsyncRead + AsyncWrite + Unpin>(s: &mut T, commande: &str) -> Result<Reponse, Echec> {
    let r = courriel::borner(courriel::DELAI, async {
        s.write_all(format!("{commande}\r\n").as_bytes()).await.map_err(|e| e.to_string())?;
        s.flush().await.map_err(|e| e.to_string())?;
        courriel::reponse_smtp(s).await
    });
    r.await.map_err(|e| Echec::new("reseau", e))
}

fn texte((code, lignes): &Reponse) -> String {
    format!("{code} {}", lignes.join(" "))
}

/// Salue le serveur ; rend ce qu'il sait faire, en majuscules.
async fn saluer<T: AsyncRead + AsyncWrite + Unpin>(s: &mut T) -> Result<Vec<String>, Echec> {
    let r = dire(s, "EHLO [127.0.0.1]").await?;
    if r.0 != "250" {
        return Err(Echec::new("serveur", texte(&r)));
    }
    Ok(r.1.iter().skip(1).map(|l| l.to_ascii_uppercase()).collect())
}

async fn accueil<T: AsyncRead + AsyncWrite + Unpin>(s: &mut T) -> Result<(), Echec> {
    let r = courriel::borner(courriel::DELAI, courriel::reponse_smtp(s)).await.map_err(|e| Echec::new("reseau", e))?;
    if r.0 != "220" {
        return Err(Echec::new("serveur", texte(&r)));
    }
    Ok(())
}

pub struct Depart<'a> {
    pub identifiant: &'a str,
    pub secret: &'a str,
    pub de: &'a str,
    pub vers: &'a [String],
    pub message: &'a [u8],
}

/// §POSTE-BOITE-MAIL-REMETTRE — L'échange, sur une connexion déjà chiffrée et saluée (`EHLO` compris).
async fn remettre<T: AsyncRead + AsyncWrite + Unpin>(s: &mut T, capacites: Vec<String>, d: &Depart<'_>) -> Result<(), Echec> {
    let message = sans_copie_cachee(d.message);
    let limite = capacites.iter().find_map(|c| c.strip_prefix("SIZE ")?.trim().parse::<usize>().ok()).unwrap_or(0);
    if limite > 0 && message.len() > limite {
        return Err(Echec::new("taille", format!("{limite}")));
    }
    // Certains serveurs acceptent sans identification depuis le réseau interne : ils n'annoncent alors pas AUTH.
    if let Some(auth) = capacites.iter().find(|c| c.starts_with("AUTH")) {
        let genres: Vec<&str> = auth.split([' ', '=']).collect();
        let r = if genres.contains(&"PLAIN") || !genres.contains(&"LOGIN") {
            dire(s, &format!("AUTH PLAIN {}", base64(format!("\0{}\0{}", d.identifiant, d.secret).as_bytes()))).await?
        } else {
            let r = dire(s, "AUTH LOGIN").await?;
            if r.0 == "334" {
                let r = dire(s, &base64(d.identifiant.as_bytes())).await?;
                if r.0 == "334" { dire(s, &base64(d.secret.as_bytes())).await? } else { r }
            } else {
                r
            }
        };
        if r.0 != "235" {
            // « 4xx » : une panne passagère, le mot de passe n'a pas été jugé.
            return Err(Echec::new(if r.0.starts_with('5') { "refus" } else { "serveur" }, texte(&r)));
        }
    }
    let taille = if limite > 0 { format!(" SIZE={}", message.len()) } else { String::new() };
    let r = dire(s, &format!("MAIL FROM:<{}>{taille}", d.de)).await?;
    if r.0 != "250" {
        return Err(Echec::new(if r.0 == "552" { "taille" } else { "serveur" }, texte(&r)));
    }
    let mut refuses = Vec::new();
    for v in d.vers {
        let r = dire(s, &format!("RCPT TO:<{v}>")).await?;
        if !["250", "251"].contains(&r.0.as_str()) {
            refuses.push(format!("{v} ({})", texte(&r)));
        }
    }
    if !refuses.is_empty() {
        let _ = dire(s, "QUIT").await;
        return Err(Echec::new("destinataire", refuses.join(" ; ")));
    }
    let r = dire(s, "DATA").await?;
    if r.0 != "354" {
        return Err(Echec::new("serveur", texte(&r)));
    }
    // À partir d'ici, une coupure laisse un doute : le serveur a pu prendre le message.
    let r = courriel::borner(DELAI_ENVOI, async {
        s.write_all(&pour_le_voyage(&message)).await.map_err(|e| e.to_string())?;
        s.flush().await.map_err(|e| e.to_string())?;
        courriel::reponse_smtp(s).await
    })
    .await
    .map_err(|e| Echec::new("incertain", e))?;
    if r.0 != "250" {
        return Err(Echec::new(if r.0 == "552" { "taille" } else { "serveur" }, texte(&r)));
    }
    // Le message est pris : ce qui suit ne compte plus.
    let _ = tokio::time::timeout(Duration::from_secs(3), dire(s, "QUIT")).await;
    Ok(())
}

/// Atteint le serveur d'envoi du compte et lui remet le message.
pub async fn envoyer(hote: &str, port: u16, proxy: Option<String>, d: &Depart<'_>) -> Result<(), Echec> {
    if d.vers.is_empty() || !adresse_valide(d.de) {
        return Err(Echec::new("destinataire", "adresse manquante ou illisible"));
    }
    if let Some(a) = d.vers.iter().find(|a| !adresse_valide(a)) {
        return Err(Echec::new("destinataire", a.clone()));
    }
    let clair = port == 587 || port == 25;
    let (canal, tentatives) = courriel::atteindre(hote, port, !clair, proxy).await;
    let mut s = match canal {
        Some(Canal::Chiffre(mut s)) => {
            accueil(&mut s).await?;
            s
        }
        Some(Canal::Clair(mut s)) => {
            accueil(&mut s).await?;
            if !saluer(&mut s).await?.iter().any(|c| c == "STARTTLS") {
                return Err(Echec::new("certificat", "le serveur d'envoi ne propose pas de chiffrement"));
            }
            let r = dire(&mut s, "STARTTLS").await?;
            if r.0 != "220" {
                return Err(Echec::new("certificat", texte(&r)));
            }
            courriel::borner(courriel::DELAI, courriel::chiffrer(hote, s)).await.map_err(|e| Echec::new("certificat", e))?
        }
        None => {
            let code = if tentatives.iter().any(|t| t.echec == "certificat") { "certificat" } else { "reseau" };
            return Err(Echec::new(code, tentatives.iter().map(|t| format!("{} : {}", t.voie, t.erreur)).collect::<Vec<_>>().join(" ; ")));
        }
    };
    let capacites = saluer(&mut s).await?;
    remettre(&mut s, capacites, d).await
}

#[cfg(test)]
mod tests {
    use super::*;
    use tokio::io::{AsyncBufReadExt, BufReader};

    #[test]
    fn adresses() {
        assert!(adresse_valide("ce.0280001a@ac-exemple.fr"));
        for a in ["", "a", "a@b", "a b@c.fr", "a@c.fr>\r\nRCPT TO:<x@y.fr", "<a@c.fr>", "é@c.fr", "@c.fr"] {
            assert!(!adresse_valide(a), "{a}");
        }
    }

    #[test]
    fn la_copie_cachee_ne_part_pas() {
        let m = b"From: a@x.fr\r\nBcc: b@x.fr,\r\n c@x.fr\r\nSubject: S\r\n\r\nBcc: dans le texte\r\n";
        assert_eq!(sans_copie_cachee(m), b"From: a@x.fr\r\nSubject: S\r\n\r\nBcc: dans le texte\r\n");
        assert_eq!(sans_copie_cachee(b"To: a\r\n\r\nx"), b"To: a\r\n\r\nx");
    }

    #[test]
    fn les_points_en_debut_de_ligne() {
        assert_eq!(pour_le_voyage(b"a\r\n.b\r\n..c"), b"a\r\n..b\r\n...c\r\n.\r\n");
        assert_eq!(pour_le_voyage(b"a\nb\r\n"), b"a\r\nb\r\n.\r\n");
        assert_eq!(pour_le_voyage(b".\r\n"), b"..\r\n.\r\n");
    }

    #[test]
    fn en_base64() {
        for (a, b) in [("", ""), ("a", "YQ=="), ("ab", "YWI="), ("abc", "YWJj"), ("\0u\0p", "AHUAcA==")] {
            assert_eq!(base64(a.as_bytes()), b);
        }
    }

    /// Un faux serveur d'envoi : rend les commandes reçues et le message. `defaut` : la commande qu'il refuse.
    async fn faux_serveur(s: tokio::io::DuplexStream, defaut: &'static str) -> (Vec<String>, String) {
        let (r, mut w) = tokio::io::split(s);
        let mut r = BufReader::new(r);
        let (mut recues, mut message) = (Vec::new(), String::new());
        loop {
            let mut l = String::new();
            if r.read_line(&mut l).await.unwrap_or(0) == 0 {
                return (recues, message);
            }
            let l = l.trim_end().to_string();
            recues.push(l.clone());
            let refuse = !defaut.is_empty() && l.starts_with(defaut);
            let reponse = if refuse {
                "550 refus\r\n"
            } else if l.starts_with("AUTH PLAIN") {
                "235 ok\r\n"
            } else if l == "DATA" {
                w.write_all(b"354 allez-y\r\n").await.unwrap();
                loop {
                    let mut m = String::new();
                    if r.read_line(&mut m).await.unwrap_or(0) == 0 || m == ".\r\n" {
                        break;
                    }
                    message.push_str(&m);
                }
                if defaut == "coupure" {
                    return (recues, message);
                }
                "250 pris\r\n"
            } else {
                "250 ok\r\n"
            };
            w.write_all(reponse.as_bytes()).await.unwrap();
        }
    }

    async fn essai(defaut: &'static str, capacites: &[&str]) -> (Result<(), Echec>, Vec<String>, String) {
        let (mut a, b) = tokio::io::duplex(65_536);
        let serveur = tokio::spawn(faux_serveur(b, defaut));
        let vers = ["b@x.fr".to_string(), "c@x.fr".to_string()];
        let d = Depart { identifiant: "agent", secret: "secret", de: "a@x.fr", vers: &vers, message: b"To: b@x.fr\r\nBcc: c@x.fr\r\n\r\n.bonjour\r\n" };
        let r = remettre(&mut a, capacites.iter().map(|c| c.to_string()).collect(), &d).await;
        drop(a);
        let (recues, message) = serveur.await.unwrap();
        (r, recues, message)
    }

    #[tokio::test]
    async fn un_envoi_complet() {
        let (r, recues, message) = essai("", &["AUTH PLAIN LOGIN", "SIZE 1000"]).await;
        assert_eq!(r, Ok(()));
        assert_eq!(recues, ["AUTH PLAIN AGFnZW50AHNlY3JldA==", "MAIL FROM:<a@x.fr> SIZE=24", "RCPT TO:<b@x.fr>", "RCPT TO:<c@x.fr>", "DATA", "QUIT"]);
        assert_eq!(message, "To: b@x.fr\r\n\r\n..bonjour\r\n");
    }

    #[tokio::test]
    async fn rien_ne_part_a_moitie() {
        let (r, recues, _) = essai("RCPT TO:<c", &["AUTH PLAIN"]).await;
        assert_eq!(r.unwrap_err().code, "destinataire");
        assert!(!recues.contains(&"DATA".to_string()));
        let (r, recues, _) = essai("AUTH", &["AUTH PLAIN"]).await;
        assert_eq!(r.unwrap_err().code, "refus");
        assert_eq!(recues.len(), 1);
        let (r, recues, _) = essai("", &["AUTH PLAIN", "SIZE 10"]).await;
        assert_eq!(r.unwrap_err(), Echec::new("taille", "10"));
        assert!(recues.is_empty());
    }

    #[tokio::test]
    async fn une_coupure_apres_la_remise_se_dit() {
        let (r, _, _) = essai("coupure", &["AUTH PLAIN"]).await;
        assert_eq!(r.unwrap_err().code, "incertain");
    }

    /// À lancer à la main contre un vrai serveur d'essai : ESSAI_SMTP="hôte:port:identifiant:secret".
    #[tokio::test]
    #[ignore]
    async fn envoi_reel() {
        let v = std::env::var("ESSAI_SMTP").unwrap();
        let v: Vec<&str> = v.splitn(4, ':').collect();
        let vers = ["b@exemple.fr".to_string()];
        let d = Depart { identifiant: v[2], secret: v[3], de: "a@exemple.fr", vers: &vers, message: b"From: a@exemple.fr\r\nTo: b@exemple.fr\r\nBcc: c@exemple.fr\r\nSubject: Essai\r\n\r\n.un point\r\nfin\r\n" };
        envoyer(v[0], v[1].parse().unwrap(), std::env::var("ESSAI_PROXY").ok(), &d).await.unwrap();
    }
}
