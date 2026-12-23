// Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
// Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
//
// §POSTE-BOITE-MAIL — Premier lot de la boîte mail : l'essai de connexion, en lecture seule.
//
// Avant de construire une boîte mail dans l'outil, je vérifie que le logiciel atteint le serveur de courriel
// depuis le poste, malgré le proxy et l'antivirus. L'essai montre les derniers messages et ne modifie rien :
//  - la boîte de réception est ouverte par EXAMINE, le mode de consultation d'IMAP : le serveur lui-même
//    refuse alors tout changement ;
//  - les messages sont lus par BODY.PEEK, qui ne les marque pas comme lus ; et je relis leur état à la fin,
//    pour le prouver ;
//  - rien n'est envoyé : du serveur d'envoi, je vérifie seulement qu'il répond, sans m'y identifier.
//
// 0.103.0 : plusieurs comptes (la boîte de l'agent et les boîtes fonctionnelles du service), et la connexion
// partagée avec la vraie boîte mail (§POSTE-BOITE-MAIL-SESSION, boite_mail.rs), qui passe par `ouvrir`.
//
// Le mot de passe est dans le coffre de Windows (§POSTE-PILOTAGE-COFFRE), et l'interface ne peut pas le
// relire. Il est lié à son serveur : changer de serveur ou d'identifiant l'efface, pour qu'il ne parte jamais
// ailleurs que là où on l'a donné. Un refus l'efface aussi : un second clic ne peut pas, à force
// d'essais ratés, faire bloquer le compte.

use crate::boite_mail::Boites;
use crate::coffre;
use crate::reseau::Reseau;
use async_imap::error::Error as ErreurImap;
use futures_util::TryStreamExt;
use serde::{Deserialize, Serialize};
use std::fmt::Debug;
use std::future::Future;
use std::time::{Duration, Instant};
use tokio::io::{AsyncRead, AsyncReadExt, AsyncWrite, AsyncWriteExt};
use tokio::net::TcpStream;
use tokio_native_tls::TlsStream;

const PORT_IMAPS: u16 = 993;
const PORT_SMTPS: u16 = 465;
/// Combien de messages l'essai montre.
const DERNIERS: u32 = 20;
/// Le délai de chaque étape (la connexion directe, que le pare-feu laisse souvent sans réponse, en a un plus court).
pub const DELAI: Duration = Duration::from_secs(30);
const DELAI_DIRECT: Duration = Duration::from_secs(8);

/// §POSTE-BOITE-MAIL-COMPTES — Un compte de courriel, tel que l'interface le connaît : jamais le mot de passe,
/// seulement s'il est là. Le coffre garde une entrée par compte, son mot de passe à part, et la liste des comptes.
#[derive(Serialize, Deserialize, Clone, Default, Debug, PartialEq)]
#[serde(default)]
pub struct Compte {
    /// « c1 », « c2 »… ; vide à la création.
    pub id: String,
    /// Le nom que l'agent lui donne : « Ma boîte », « Carte scolaire »…
    pub nom: String,
    /// L'adresse d'expédition.
    pub adresse: String,
    /// Une teinte du DSFR (« blue-ecume »), pour le reconnaître d'un coup d'œil.
    pub couleur: String,
    pub hote: String,
    pub port: u16,
    pub identifiant: String,
    pub envoi_hote: String,
    pub envoi_port: u16,
    /// Calculé à la lecture, jamais cru à l'enregistrement.
    pub mot_de_passe: bool,
}

fn entree_compte(id: &str) -> String {
    format!("mail-compte-{id}")
}
fn entree_mot_de_passe(id: &str) -> String {
    format!("mail-mot-de-passe-{id}")
}

fn identifiants() -> Vec<String> {
    coffre::lire(coffre::MAIL_COMPTES).unwrap_or_default().split(',').filter(|i| !i.is_empty()).map(str::to_string).collect()
}

fn lire_compte(id: &str) -> Option<Compte> {
    let mut c: Compte = serde_json::from_str(&coffre::lire(&entree_compte(id))?).ok()?;
    c.id = id.to_string();
    c.mot_de_passe = mot_de_passe(id).is_some();
    Some(c)
}

pub fn mot_de_passe(id: &str) -> Option<String> {
    coffre::lire(&entree_mot_de_passe(id))
}

pub fn effacer_mot_de_passe(id: &str) -> Result<(), String> {
    coffre::effacer(&entree_mot_de_passe(id))
}

/// Un compte de la liste, ou une erreur claire (l'interface ne choisit que parmi eux).
pub fn compte(id: &str) -> Result<Compte, String> {
    identifiants().iter().find(|i| *i == id).and_then(|i| lire_compte(i)).ok_or_else(|| "compte de courriel inconnu".to_string())
}

/// Le compte unique de l'essai (0.102.0) devient le premier de la liste.
fn reprendre_ancien() -> Result<(), String> {
    let Some(hote) = coffre::lire(coffre::MAIL_HOTE) else { return Ok(()) };
    if coffre::lire(coffre::MAIL_COMPTES).is_none() {
        let port = |nom: &str, defaut: u16| coffre::lire(nom).and_then(|p| p.parse().ok()).unwrap_or(defaut);
        let identifiant = coffre::lire(coffre::MAIL_IDENTIFIANT).unwrap_or_default();
        let c = Compte {
            nom: "Ma boîte".into(),
            adresse: if identifiant.contains('@') { identifiant.clone() } else { String::new() },
            hote,
            port: port(coffre::MAIL_PORT, PORT_IMAPS),
            identifiant,
            envoi_hote: coffre::lire(coffre::MAIL_ENVOI_HOTE).unwrap_or_default(),
            envoi_port: port(coffre::MAIL_ENVOI_PORT, PORT_SMTPS),
            ..Default::default()
        };
        ranger("c1", &c)?;
        if let Some(m) = coffre::lire(coffre::MAIL_MOT_DE_PASSE) {
            coffre::ecrire(&entree_mot_de_passe("c1"), &m)?;
        }
        coffre::ecrire(coffre::MAIL_COMPTES, "c1")?;
    }
    for n in coffre::MAIL_ANCIEN {
        coffre::effacer(n)?;
    }
    Ok(())
}

fn ranger(id: &str, c: &Compte) -> Result<(), String> {
    coffre::ecrire(&entree_compte(id), &serde_json::to_string(c).map_err(|e| e.to_string())?)
}

fn comptes() -> Vec<Compte> {
    identifiants().iter().filter_map(|i| lire_compte(i)).collect()
}

#[tauri::command]
pub fn mail_comptes() -> Result<Vec<Compte>, String> {
    reprendre_ancien()?;
    Ok(comptes())
}

/// Un nom de serveur, et rien d'autre : ni adresse web, ni espace, ni retour à la ligne.
fn hote_valide(h: &str) -> Result<String, String> {
    let h = h.trim().to_ascii_lowercase();
    if h.len() > 253 || !h.contains('.') || !h.chars().all(|c| c.is_ascii_alphanumeric() || c == '.' || c == '-') {
        return Err(format!("nom de serveur illisible : {h}"));
    }
    Ok(h)
}

/// Un compte tel qu'on accepte de l'enregistrer.
fn valider(mut c: Compte) -> Result<Compte, String> {
    c.hote = hote_valide(&c.hote)?;
    c.envoi_hote = if c.envoi_hote.trim().is_empty() { String::new() } else { hote_valide(&c.envoi_hote)? };
    for t in [&mut c.identifiant, &mut c.nom, &mut c.adresse, &mut c.couleur] {
        *t = t.trim().chars().take(200).collect();
    }
    if c.identifiant.is_empty() || [&c.identifiant, &c.nom, &c.adresse, &c.couleur].iter().any(|t| t.chars().any(char::is_control)) {
        return Err("identifiant illisible".into());
    }
    if c.port == 0 || c.envoi_port == 0 {
        return Err("numéro de port illisible".into());
    }
    c.mot_de_passe = false;
    Ok(c)
}

/// Crée ou modifie un compte. Un mot de passe vide garde celui du coffre, si le serveur et l'identifiant n'ont
/// pas changé ; sinon l'ancien est effacé, pour ne jamais partir ailleurs que là où on l'a donné.
#[tauri::command]
pub fn mail_enregistrer(c: Compte, mot_de_passe: String, boites: tauri::State<'_, Boites>) -> Result<Compte, String> {
    let c = valider(c)?;
    boites.fermer(&c.id);
    if mot_de_passe.chars().any(char::is_control) {
        return Err("mot de passe illisible".into());
    }
    let mut ids = identifiants();
    let id = if c.id.is_empty() {
        let n = ids.iter().filter_map(|i| i.trim_start_matches('c').parse::<u32>().ok()).max().unwrap_or(0) + 1;
        format!("c{n}")
    } else {
        let avant = compte(&c.id)?;
        if avant.hote != c.hote || avant.port != c.port || avant.identifiant != c.identifiant || (!avant.envoi_hote.is_empty() && (avant.envoi_hote != c.envoi_hote || avant.envoi_port != c.envoi_port)) {
            effacer_mot_de_passe(&c.id)?;
        }
        c.id.clone()
    };
    ranger(&id, &c)?;
    if !mot_de_passe.is_empty() {
        coffre::ecrire(&entree_mot_de_passe(&id), &mot_de_passe)?;
    }
    if !ids.contains(&id) {
        ids.push(id.clone());
        coffre::ecrire(coffre::MAIL_COMPTES, &ids.join(","))?;
    }
    compte(&id)
}

/// Oublie un compte (son mot de passe compris) ; rend ceux qui restent.
#[tauri::command]
pub fn mail_oublier(id: String, boites: tauri::State<'_, Boites>) -> Result<Vec<Compte>, String> {
    boites.fermer(&id);
    oublier(id)
}

fn oublier(id: String) -> Result<Vec<Compte>, String> {
    let ids = identifiants();
    if ids.contains(&id) {
        effacer_mot_de_passe(&id)?;
        coffre::effacer(&entree_compte(&id))?;
        let reste: Vec<String> = ids.into_iter().filter(|i| *i != id).collect();
        if reste.is_empty() {
            coffre::effacer(coffre::MAIL_COMPTES)?;
        } else {
            coffre::ecrire(coffre::MAIL_COMPTES, &reste.join(","))?;
        }
    }
    Ok(comptes())
}

/// Tous les comptes, pour « tout oublier » dans les réglages du poste.
pub fn oublier_tout() -> Result<(), String> {
    reprendre_ancien()?;
    for id in identifiants() {
        oublier(id)?;
    }
    Ok(())
}

// ------------------------------------------------------------------------------------------- Le rapport

/// Une tentative de connexion, par un chemin (« direct » ou « proxy »).
#[derive(Serialize, Clone, Debug)]
pub struct Tentative {
    pub voie: &'static str,
    /// Le proxy pris (« hôte:port »), s'il y en a un.
    par: String,
    /// Où elle s'est arrêtée : « connexion » ou « certificat » ; vide si elle a réussi.
    pub echec: &'static str,
    pub erreur: String,
    duree_ms: u128,
}

#[derive(Serialize, Debug)]
pub struct Dossier {
    /// Tel que le serveur l'écrit (UTF-7 modifié) : l'interface le traduit.
    nom: String,
    separateur: String,
}

#[derive(Serialize, Debug)]
pub struct Message {
    uid: u32,
    lu: bool,
    /// Les lignes From, Subject et Date, un caractère par octet : l'interface les décode (§COURRIEL-LU).
    entetes: String,
}

#[derive(Serialize, Default, Debug)]
pub struct Lecture {
    capacites: Vec<String>,
    dossiers: Vec<Dossier>,
    total: u32,
    messages: Vec<Message>,
    /// Quota de la boîte, en kilo-octets : utilisé, permis.
    quota: Option<(u64, u64)>,
    /// Relus après l'essai, les messages sont-ils tous dans le même état (lus, non lus) ?
    inchange: bool,
}

#[derive(Serialize, Debug)]
pub struct Envoi {
    tentatives: Vec<Tentative>,
    repond: bool,
    capacites: Vec<String>,
    erreur: String,
}

#[derive(Serialize, Default, Debug)]
pub struct Essai {
    tentatives: Vec<Tentative>,
    /// L'étape où l'essai s'est arrêté : « reseau », « accueil », « identification », « lecture » ; vide s'il est allé au bout.
    arret: &'static str,
    /// Vrai seulement si le serveur a refusé l'identifiant ou le mot de passe (et non une coupure).
    refuse: bool,
    erreur: String,
    lecture: Option<Lecture>,
    envoi: Option<Envoi>,
    duree_ms: u128,
}

// ------------------------------------------------------------------------------------------- Le chemin

/// Borne une étape dans le temps ; le message dit laquelle a trop duré.
pub async fn borner<T>(d: Duration, f: impl Future<Output = Result<T, String>>) -> Result<T, String> {
    tokio::time::timeout(d, f).await.unwrap_or_else(|_| Err(format!("pas de réponse en {} secondes", d.as_secs())))
}

async fn direct(hote: &str, port: u16) -> Result<TcpStream, String> {
    TcpStream::connect((hote, port)).await.map_err(|e| e.to_string())
}

/// §POSTE-BOITE-MAIL-TUNNEL — Demande au proxy un passage vers le serveur (CONNECT), comme un navigateur le fait pour
/// un site en https. Le proxy ne voit ensuite passer que du chiffré.
async fn par_proxy(proxy: &str, hote: &str, port: u16) -> Result<TcpStream, String> {
    let adresse = proxy.trim_start_matches("http://").trim_end_matches('/');
    let mut s = TcpStream::connect(adresse).await.map_err(|e| format!("proxy injoignable : {e}"))?;
    s.write_all(format!("CONNECT {hote}:{port} HTTP/1.1\r\nHost: {hote}:{port}\r\n\r\n").as_bytes()).await.map_err(|e| e.to_string())?;
    // Octet par octet jusqu'à la ligne vide : ce qui suit appartient déjà au serveur de courriel.
    let mut reponse = Vec::new();
    while !reponse.ends_with(b"\r\n\r\n") {
        if reponse.len() > 16_384 {
            return Err("réponse illisible du proxy".into());
        }
        reponse.push(s.read_u8().await.map_err(|e| format!("le proxy a coupé la connexion : {e}"))?);
    }
    let ligne = String::from_utf8_lossy(&reponse).lines().next().unwrap_or("").to_string();
    match ligne.split_whitespace().nth(1) {
        Some("200") => Ok(s),
        Some("407") => Err(format!("le proxy demande une identification ({ligne})")),
        _ => Err(format!("le proxy refuse ce passage ({ligne})")),
    }
}

/// Le chiffrement, par le TLS de Windows : le certificat du serveur doit être reconnu par le poste.
pub async fn chiffrer(hote: &str, s: TcpStream) -> Result<TlsStream<TcpStream>, String> {
    let c = native_tls::TlsConnector::new().map_err(|e| e.to_string())?;
    tokio_native_tls::TlsConnector::from(c).connect(hote, s).await.map_err(|e| {
        let mut m = e.to_string();
        let mut s = std::error::Error::source(&e);
        while let Some(c) = s {
            m.push_str(&format!(" ← {c}"));
            s = c.source();
        }
        m
    })
}

/// Le port 587 commence en clair (le chiffrement vient ensuite) ; les autres sont chiffrés d'emblée.
pub enum Canal {
    Chiffre(TlsStream<TcpStream>),
    Clair(TcpStream),
}

/// Atteint le serveur : en direct d'abord, puis par le proxy que Windows indique. Rend chaque tentative.
pub async fn atteindre(hote: &str, port: u16, chiffre: bool, proxy: Option<String>) -> (Option<Canal>, Vec<Tentative>) {
    let mut tentatives = Vec::new();
    for voie in ["direct", "proxy"] {
        let par = match (voie, &proxy) {
            ("proxy", Some(p)) => p.clone(),
            ("proxy", None) => break,
            _ => String::new(),
        };
        let debut = Instant::now();
        let tcp = if voie == "direct" { borner(DELAI_DIRECT, direct(hote, port)).await } else { borner(DELAI, par_proxy(&par, hote, port)).await };
        let mut t = Tentative { voie, par, echec: "", erreur: String::new(), duree_ms: 0 };
        let canal = match tcp {
            Err(e) => {
                t.echec = "connexion";
                t.erreur = e;
                None
            }
            Ok(s) if !chiffre => Some(Canal::Clair(s)),
            Ok(s) => match borner(DELAI, chiffrer(hote, s)).await {
                Ok(s) => Some(Canal::Chiffre(s)),
                Err(e) => {
                    t.echec = "certificat";
                    t.erreur = e;
                    None
                }
            },
        };
        t.duree_ms = debut.elapsed().as_millis();
        tentatives.push(t);
        if canal.is_some() {
            return (canal, tentatives);
        }
    }
    (None, tentatives)
}

// ------------------------------------------------------------------------------------------- La lecture

/// L'identification « PLAIN », pour un mot de passe accentué, que la commande LOGIN n'accepte pas.
struct Plain(Option<String>);
impl async_imap::Authenticator for Plain {
    type Response = String;
    fn process(&mut self, _: &[u8]) -> String {
        self.0.take().unwrap_or_default()
    }
}

/// Des en-têtes complets, je ne garde que ceux de la liste (avec leurs lignes de suite), un caractère par octet.
pub fn entetes_choisis(brut: &[u8], noms: &[&str]) -> String {
    let texte: String = brut.iter().map(|&o| o as char).collect();
    let mut sortie = String::new();
    let mut garder = false;
    for ligne in texte.split_inclusive('\n') {
        if !ligne.starts_with([' ', '\t']) {
            let nom = ligne.split(':').next().unwrap_or("").to_ascii_lowercase();
            garder = noms.contains(&nom.as_str());
        }
        if garder {
            sortie.push_str(ligne);
        }
    }
    sortie.push_str("\r\n");
    sortie
}

/// L'essai ne montre que l'expéditeur, l'objet et la date.
fn entetes_utiles(brut: &[u8]) -> String {
    entetes_choisis(brut, &["from", "subject", "date"])
}

fn lu(f: &async_imap::types::Fetch) -> bool {
    f.flags().any(|d| d == async_imap::types::Flag::Seen)
}

/// Un arrêt : l'étape, si le serveur a refusé le compte, et le message.
pub type Arret = (&'static str, bool, String);

/// §POSTE-BOITE-MAIL-IDENTIFIER — L'accueil du serveur, puis l'identification : une seule tentative, jamais deux.
pub async fn identifier<T: AsyncRead + AsyncWrite + Unpin + Debug + Send>(flux: T, identifiant: &str, mot_de_passe: &str) -> Result<async_imap::Session<T>, Arret> {
    let mut client = async_imap::Client::new(flux);
    borner(DELAI, async { client.read_response().await.map_err(|e| e.to_string())?.ok_or_else(|| "le serveur a fermé la connexion".to_string()) })
        .await
        .map_err(|e| ("accueil", false, e))?;
    let ascii = identifiant.is_ascii() && mot_de_passe.is_ascii();
    let identification = async {
        if ascii {
            client.login(identifiant, mot_de_passe).await
        } else {
            client.authenticate("PLAIN", Plain(Some(format!("\0{identifiant}\0{mot_de_passe}")))).await
        }
    };
    match tokio::time::timeout(DELAI, identification).await {
        Err(_) => Err(("identification", false, "pas de réponse à temps".into())),
        Ok(Err((e, _))) => {
            // « NO [UNAVAILABLE] » : le serveur est en panne, il n'a pas jugé le mot de passe.
            let texte = e.to_string();
            Err(("identification", matches!(e, ErreurImap::No(_)) && !texte.contains("UNAVAILABLE"), texte))
        }
        Ok(Ok(s)) => Ok(s),
    }
}

/// Ce que le serveur sait faire, en clair (« MOVE », « UIDPLUS », « QUOTA »…).
pub async fn capacites<T: AsyncRead + AsyncWrite + Unpin + Debug + Send>(session: &mut async_imap::Session<T>) -> Result<Vec<String>, ErreurImap> {
    let mut l: Vec<String> = session
        .capabilities()
        .await?
        .iter()
        .map(|c| match c {
            async_imap::types::Capability::Imap4rev1 => "IMAP4rev1".to_string(),
            async_imap::types::Capability::Auth(a) => format!("AUTH={a}"),
            async_imap::types::Capability::Atom(a) => a.clone(),
        })
        .collect();
    l.sort();
    Ok(l)
}

/// §POSTE-BOITE-MAIL-LECTURE — Tout l'échange avec le serveur, une fois la connexion ouverte. Aucune des commandes
/// envoyées ne peut modifier la boîte : CAPABILITY, LOGIN, LIST, EXAMINE, FETCH (PEEK), GETQUOTAROOT, LOGOUT.
async fn lire<T: AsyncRead + AsyncWrite + Unpin + Debug + Send>(flux: T, identifiant: &str, mot_de_passe: &str) -> Result<Lecture, Arret> {
    let mut session = identifier(flux, identifiant, mot_de_passe).await?;
    let mut l = Lecture::default();
    let suite = async {
        let dit = |e: ErreurImap| e.to_string();
        l.capacites = capacites(&mut session).await.map_err(dit)?;
        let noms: Vec<_> = session.list(None, Some("*")).await.map_err(dit)?.try_collect().await.map_err(dit)?;
        l.dossiers = noms.iter().map(|n| Dossier { nom: n.name().to_string(), separateur: n.delimiter().unwrap_or("").to_string() }).collect();

        let boite = session.examine("INBOX").await.map_err(dit)?;
        l.total = boite.exists;
        l.inchange = true;
        if boite.exists > 0 {
            let suite = format!("{}:{}", boite.exists.saturating_sub(DERNIERS - 1).max(1), boite.exists);
            // L'état d'abord, puis les en-têtes, puis l'état à nouveau : la preuve que rien n'a bougé.
            let avant: Vec<_> = session.fetch(&suite, "(UID FLAGS)").await.map_err(dit)?.try_collect().await.map_err(dit)?;
            let messages: Vec<_> = session.fetch(&suite, "(UID FLAGS BODY.PEEK[HEADER])").await.map_err(dit)?.try_collect().await.map_err(dit)?;
            let apres: Vec<_> = session.fetch(&suite, "(UID FLAGS)").await.map_err(dit)?.try_collect().await.map_err(dit)?;
            let etats = |v: &[async_imap::types::Fetch]| v.iter().filter_map(|f| f.uid.map(|u| (u, lu(f)))).collect::<std::collections::BTreeMap<_, _>>();
            l.inchange = etats(&avant) == etats(&apres);
            l.messages = messages
                .iter()
                .filter_map(|f| Some(Message { uid: f.uid?, lu: lu(f), entetes: entetes_utiles(f.header()?) }))
                .collect();
            l.messages.sort_by_key(|m| std::cmp::Reverse(m.uid));
        }
        if l.capacites.iter().any(|c| c.eq_ignore_ascii_case("QUOTA")) {
            // Un quota illisible n'est pas un échec de l'essai.
            if let Ok((_, quotas)) = session.get_quota_root("INBOX").await {
                l.quota = quotas.iter().flat_map(|q| &q.resources).find(|r| r.name == async_imap::types::QuotaResourceName::Storage).map(|r| (r.usage, r.limit));
            }
        }
        Ok(())
    };
    borner(DELAI * 2, suite).await.map_err(|e| ("lecture", false, e))?;
    let _ = tokio::time::timeout(Duration::from_secs(5), session.logout()).await;
    Ok(l)
}

// ------------------------------------------------------------------------------------------- Le serveur d'envoi

/// Une réponse SMTP : des lignes « 250-… », la dernière sans tiret (« 250 … »).
pub async fn reponse_smtp<T: AsyncRead + Unpin>(s: &mut T) -> Result<(String, Vec<String>), String> {
    let mut lignes = Vec::new();
    loop {
        let mut ligne = Vec::new();
        while !ligne.ends_with(b"\n") {
            if ligne.len() > 4096 || lignes.len() > 100 {
                return Err("réponse illisible du serveur d'envoi".into());
            }
            ligne.push(s.read_u8().await.map_err(|e| e.to_string())?);
        }
        let l = String::from_utf8_lossy(&ligne).trim_end().to_string();
        let fin = l.as_bytes().get(3) != Some(&b'-');
        let code = l.chars().take(3).collect::<String>();
        lignes.push(l.chars().skip(4).collect());
        if fin {
            return Ok((code, lignes));
        }
    }
}

/// Salue le serveur d'envoi, note ce qu'il sait faire, et repart : ni identification, ni message.
async fn saluer<T: AsyncRead + AsyncWrite + Unpin>(mut s: T) -> Result<Vec<String>, String> {
    let (code, l) = reponse_smtp(&mut s).await?;
    if code != "220" {
        return Err(format!("{code} {}", l.join(" ")));
    }
    s.write_all(b"EHLO [127.0.0.1]\r\n").await.map_err(|e| e.to_string())?;
    s.flush().await.map_err(|e| e.to_string())?;
    let (code, l) = reponse_smtp(&mut s).await?;
    if code != "250" {
        return Err(format!("{code} {}", l.join(" ")));
    }
    let _ = s.write_all(b"QUIT\r\n").await;
    let _ = s.flush().await;
    // La première ligne est le salut du serveur (son nom) : elle n'est pas une capacité.
    Ok(l.into_iter().skip(1).collect())
}

async fn essayer_envoi(hote: &str, port: u16, proxy: Option<String>) -> Envoi {
    let (canal, tentatives) = atteindre(hote, port, port != 587 && port != 25, proxy).await;
    let r = match canal {
        None => return Envoi { tentatives, repond: false, capacites: vec![], erreur: String::new() },
        Some(Canal::Chiffre(s)) => borner(DELAI, saluer(s)).await,
        Some(Canal::Clair(s)) => borner(DELAI, saluer(s)).await,
    };
    match r {
        Ok(capacites) => Envoi { tentatives, repond: true, capacites, erreur: String::new() },
        Err(erreur) => Envoi { tentatives, repond: false, capacites: vec![], erreur },
    }
}

async fn essayer(hote: &str, port: u16, identifiant: &str, mot_de_passe: &str, proxy: Option<String>) -> Essai {
    let (canal, tentatives) = atteindre(hote, port, true, proxy).await;
    let mut e = Essai { tentatives, ..Default::default() };
    match canal {
        Some(Canal::Chiffre(s)) => match lire(s, identifiant, mot_de_passe).await {
            Ok(l) => e.lecture = Some(l),
            Err((arret, refuse, erreur)) => {
                e.arret = arret;
                e.refuse = refuse;
                e.erreur = erreur;
            }
        },
        // Jamais d'identification sur une connexion en clair.
        _ => e.arret = "reseau",
    }
    e
}

/// Un essai à la fois : deux clics ou deux fenêtres ne doivent pas présenter deux fois le mot de passe.
#[derive(Default)]
pub struct EnCours(tokio::sync::Mutex<()>);

/// §POSTE-BOITE-MAIL-ESSAYER — L'essai, avec un compte enregistré.
#[tauri::command]
pub async fn mail_essayer(id: String, reseau: tauri::State<'_, Reseau>, en_cours: tauri::State<'_, EnCours>) -> Result<Essai, String> {
    let _verrou = en_cours.0.try_lock().map_err(|_| "un essai est déjà en cours".to_string())?;
    let debut = Instant::now();
    let c = compte(&id)?;
    let secret = mot_de_passe(&id).ok_or("mot de passe manquant")?;
    let proxy = reseau.chemin(&format!("https://{}:{}", c.hote, c.port)).await.proxy;
    let mut e = essayer(&c.hote, c.port, &c.identifiant, &secret, proxy).await;
    if e.refuse {
        effacer_mot_de_passe(&id)?;
    }
    if !c.envoi_hote.is_empty() {
        let proxy = reseau.chemin(&format!("https://{}:{}", c.envoi_hote, c.envoi_port)).await.proxy;
        e.envoi = Some(essayer_envoi(&c.envoi_hote, c.envoi_port, proxy).await);
    }
    e.duree_ms = debut.elapsed().as_millis();
    Ok(e)
}

#[cfg(test)]
mod tests {
    use super::*;
    use tokio::net::TcpListener;

    #[test]
    fn noms_de_serveur() {
        assert_eq!(hote_valide(" IMAPS.exemple.fr ").unwrap(), "imaps.exemple.fr");
        assert!(hote_valide("https://exemple.fr").is_err());
        assert!(hote_valide("exemple.fr\r\nHost: a").is_err());
        assert!(hote_valide("localhost").is_err());
    }

    #[test]
    fn un_compte_est_verifie() {
        let c = Compte { nom: " Ma boîte ".into(), hote: "IMAPS.exemple.fr".into(), port: 993, identifiant: " agent ".into(), envoi_port: 465, mot_de_passe: true, ..Default::default() };
        let v = valider(c.clone()).unwrap();
        assert_eq!((v.nom.as_str(), v.hote.as_str(), v.identifiant.as_str(), v.mot_de_passe), ("Ma boîte", "imaps.exemple.fr", "agent", false));
        assert!(valider(Compte { identifiant: "a\r\nb".into(), ..c.clone() }).is_err());
        assert!(valider(Compte { port: 0, ..c }).is_err());
    }

    #[test]
    fn seuls_les_entetes_utiles() {
        let e = entetes_utiles(b"Received: de A\r\n par B\r\nFrom: a@exemple.fr\r\nSubject: long\r\n objet\r\nTo: b@exemple.fr\r\nDate: hier\r\n\r\n");
        assert_eq!(e, "From: a@exemple.fr\r\nSubject: long\r\n objet\r\nDate: hier\r\n\r\n");
    }

    /// Un faux serveur : répond à chaque commande selon son nom, et rend toutes celles qu'il a reçues.
    async fn faux_serveur(s: tokio::io::DuplexStream, refuser: bool) -> Vec<String> {
        use tokio::io::{AsyncBufReadExt, BufReader};
        let (r, mut w) = tokio::io::split(s);
        let mut r = BufReader::new(r);
        w.write_all(b"* OK pret\r\n").await.unwrap();
        let mut recues = Vec::new();
        loop {
            let mut ligne = String::new();
            if r.read_line(&mut ligne).await.unwrap_or(0) == 0 {
                return recues;
            }
            let (marque, commande) = ligne.trim_end().split_once(' ').unwrap();
            let nom = commande.split(' ').next().unwrap().to_string();
            recues.push(commande.to_string());
            let entete = "From: \"Ecole\" <e@exemple.fr>\r\nSubject: Bonjour\r\n\r\n";
            let corps = match nom.as_str() {
                "LOGIN" if refuser => {
                    w.write_all(format!("{marque} NO [AUTHENTICATIONFAILED] refus\r\n").as_bytes()).await.unwrap();
                    continue;
                }
                "CAPABILITY" => "* CAPABILITY IMAP4rev1 IDLE MOVE\r\n".to_string(),
                "LIST" => "* LIST (\\HasNoChildren) \"/\" INBOX\r\n* LIST (\\HasNoChildren) \"/\" \"Envoy&AOk-s\"\r\n".to_string(),
                "EXAMINE" => "* FLAGS (\\Seen)\r\n* 2 EXISTS\r\n* 0 RECENT\r\n".to_string(),
                "FETCH" if commande.contains("PEEK") => format!(
                    "* 1 FETCH (UID 7 FLAGS (\\Seen) BODY[HEADER] {{{n}}}\r\n{entete})\r\n* 2 FETCH (UID 9 FLAGS () BODY[HEADER] {{{n}}}\r\n{entete})\r\n",
                    n = entete.len()
                ),
                "FETCH" => "* 1 FETCH (UID 7 FLAGS (\\Seen))\r\n* 2 FETCH (UID 9 FLAGS ())\r\n".to_string(),
                "LOGOUT" => "* BYE\r\n".to_string(),
                _ => String::new(),
            };
            w.write_all(format!("{corps}{marque} OK fait\r\n").as_bytes()).await.unwrap();
        }
    }

    #[tokio::test]
    async fn lecture_sans_rien_modifier() {
        let (a, b) = tokio::io::duplex(65_536);
        let serveur = tokio::spawn(faux_serveur(b, false));
        let l = lire(a, "agent", "secret").await.unwrap();
        assert_eq!(l.total, 2);
        assert_eq!(l.messages.iter().map(|m| (m.uid, m.lu)).collect::<Vec<_>>(), [(9, false), (7, true)]);
        assert!(l.messages[0].entetes.contains("Subject: Bonjour"));
        assert_eq!(l.dossiers.len(), 2);
        assert!(l.inchange);
        assert!(l.capacites.contains(&"IDLE".to_string()));
        // La garantie de l'essai : aucune commande capable de modifier la boîte n'est partie.
        let recues = serveur.await.unwrap();
        for c in &recues {
            assert!(["LOGIN", "CAPABILITY", "LIST", "EXAMINE", "FETCH", "LOGOUT"].contains(&c.split(' ').next().unwrap()), "{c}");
            assert!(!c.contains("BODY[") , "{c}");
        }
        assert_eq!(recues.iter().filter(|c| c.starts_with("LOGIN")).count(), 1);
    }

    #[tokio::test]
    async fn refus_une_seule_tentative() {
        let (a, b) = tokio::io::duplex(65_536);
        let serveur = tokio::spawn(faux_serveur(b, true));
        let (arret, refuse, _) = lire(a, "agent", "faux").await.unwrap_err();
        assert_eq!((arret, refuse), ("identification", true));
        assert_eq!(serveur.await.unwrap().len(), 1);
    }

    /// Un faux proxy qui donne la réponse voulue, puis les premiers mots du serveur.
    async fn faux_proxy(reponse: &'static str) -> String {
        let l = TcpListener::bind("127.0.0.1:0").await.unwrap();
        let adresse = l.local_addr().unwrap().to_string();
        tokio::spawn(async move {
            let (mut s, _) = l.accept().await.unwrap();
            let mut t = [0u8; 1024];
            let n = s.read(&mut t).await.unwrap();
            assert!(t[..n].starts_with(b"CONNECT imaps.exemple.fr:993 HTTP/1.1\r\n"));
            s.write_all(reponse.as_bytes()).await.unwrap();
        });
        adresse
    }

    #[tokio::test]
    async fn tunnel_par_le_proxy() {
        let p = faux_proxy("HTTP/1.1 200 Connection established\r\nVia: x\r\n\r\n* OK").await;
        let mut s = par_proxy(&p, "imaps.exemple.fr", 993).await.unwrap();
        let mut suite = [0u8; 4];
        s.read_exact(&mut suite).await.unwrap();
        assert_eq!(&suite, b"* OK");
        let p = faux_proxy("HTTP/1.1 403 Forbidden\r\n\r\n").await;
        assert!(par_proxy(&p, "imaps.exemple.fr", 993).await.unwrap_err().contains("403"));
        let p = faux_proxy("HTTP/1.1 407 Proxy Authentication Required\r\n\r\n").await;
        assert!(par_proxy(&p, "imaps.exemple.fr", 993).await.unwrap_err().contains("identification"));
    }

    #[tokio::test]
    async fn salut_au_serveur_d_envoi() {
        let (a, mut b) = tokio::io::duplex(4096);
        b.write_all(b"220 exemple.fr ESMTP\r\n250-exemple.fr\r\n250-SIZE 20971520\r\n250 AUTH PLAIN LOGIN\r\n").await.unwrap();
        assert_eq!(saluer(a).await.unwrap(), ["SIZE 20971520", "AUTH PLAIN LOGIN"]);
        let mut envoye = String::new();
        b.read_to_string(&mut envoye).await.unwrap();
        assert_eq!(envoye, "EHLO [127.0.0.1]\r\nQUIT\r\n");
    }

    /// Contre un vrai serveur de développement (jamais en CI) : ESSAI_IMAP="hote:port:identifiant:motdepasse",
    /// et ESSAI_PROXY="hote:port" au besoin ; cargo test essai_reel -- --ignored --nocapture
    #[tokio::test]
    #[ignore]
    async fn essai_reel() {
        let v = std::env::var("ESSAI_IMAP").unwrap();
        let v: Vec<&str> = v.splitn(4, ':').collect();
        println!("{:#?}", essayer(v[0], v[1].parse().unwrap(), v[2], v[3], std::env::var("ESSAI_PROXY").ok()).await);
    }
}
