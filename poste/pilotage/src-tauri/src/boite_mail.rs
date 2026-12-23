// Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
// Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
//
// §POSTE-BOITE-MAIL-SESSION — La boîte mail : une connexion par compte, gardée ouverte et partagée par toutes
// les fenêtres du logiciel. Le chemin réseau et l'identification viennent de l'essai (courriel.rs).
//
// L'interface demande une opération à la fois (lister, lire, marquer, classer, chercher) ; les demandes sur un
// même compte attendent leur tour. Une connexion coupée se rouvre d'elle-même à la demande suivante.
//
// Trois règles tiennent ici, et non dans l'interface :
//  - lire un message ne le marque pas comme lu (BODY.PEEK) : c'est une opération à part, demandée ;
//  - rien n'est jamais supprimé pour de bon : « supprimer » est un déplacement vers la corbeille ;
//  - les numéros des messages ne valent que pour une génération du dossier (UIDVALIDITY) : si le serveur l'a
//    renouvelée, l'opération est refusée plutôt que de toucher un autre message.

use crate::envoi_mail;
use crate::courriel::{self, Arret, Canal};
use crate::reseau::Reseau;
use async_imap::error::Error as ErreurImap;
use async_imap::types::{Fetch, Flag, NameAttribute, UnsolicitedResponse};
use async_imap::Session;
use futures_util::TryStreamExt;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::collections::{BTreeSet, HashMap};
use std::fmt::Debug;
use std::sync::Arc;
use std::time::{Duration, Instant};
use tauri::Emitter;
use tokio::io::{AsyncRead, AsyncWrite};
use tokio::net::TcpStream;
use tokio_native_tls::TlsStream;

/// Au-delà de ce silence, je vérifie que la connexion vit encore avant de m'en servir.
const SILENCE: Duration = Duration::from_secs(20);
/// Un gros message avec ses pièces jointes, par un réseau lent.
const DELAI_MESSAGE: Duration = Duration::from_secs(180);
/// Combien de résultats rend une recherche, les plus récents d'abord.
const RESULTATS: usize = 150;

/// Un échec, avec un code que l'interface sait traduire : « refus », « secret », « reseau », « certificat »,
/// « generation », « serveur ».
#[derive(Debug)]
struct Echec {
    code: &'static str,
    message: String,
    /// La connexion est perdue ou dans un état inconnu : la prochaine demande en ouvrira une autre.
    coupee: bool,
}

impl Echec {
    fn new(code: &'static str, message: impl Into<String>) -> Self {
        Echec { code, message: message.into(), coupee: false }
    }
}

impl From<ErreurImap> for Echec {
    fn from(e: ErreurImap) -> Self {
        // « NO » et « BAD » sont des réponses : la connexion reste saine. Le reste ne se rattrape pas.
        let coupee = !matches!(e, ErreurImap::No(_) | ErreurImap::Bad(_) | ErreurImap::Validate(_));
        Echec { code: if coupee { "reseau" } else { "serveur" }, message: e.to_string(), coupee }
    }
}

impl From<Echec> for String {
    fn from(e: Echec) -> String {
        format!("[{}] {}", e.code, e.message)
    }
}

type Resultat<T> = Result<T, Echec>;

/// Une connexion identifiée.
struct Connexion<T: AsyncRead + AsyncWrite + Unpin + Debug + Send> {
    session: Session<T>,
    capacites: Vec<String>,
    /// Le dossier ouvert et sa génération.
    ouvert: Option<(String, u32)>,
    derniere: Instant,
}

#[derive(Deserialize, Debug, Clone, Copy, PartialEq)]
#[serde(rename_all = "kebab-case")]
pub enum Drapeau {
    Lu,
    Suivi,
    Repondu,
    Transfere,
}

impl Drapeau {
    fn imap(self) -> &'static str {
        match self {
            Drapeau::Lu => "\\Seen",
            Drapeau::Suivi => "\\Flagged",
            Drapeau::Repondu => "\\Answered",
            Drapeau::Transfere => "$Forwarded",
        }
    }
}

/// Ce que l'interface peut demander. Les noms de dossiers sont ceux du serveur (UTF-7 modifié).
#[derive(Deserialize, Debug)]
#[serde(tag = "quoi", rename_all = "kebab-case")]
pub enum Operation {
    Dossiers,
    /// Messages et non lus de quelques dossiers.
    Compteurs { dossiers: Vec<String> },
    /// Une page de la liste, des plus récents aux plus anciens ; les en-têtes déjà connus ne reviennent pas.
    Liste { dossier: String, decalage: u32, nombre: u32, connus: Vec<u32> },
    /// Tous les mots, dans l'objet, les personnes ou le texte ; `filtre` : « non-lus », « suivis » ou vide.
    Chercher { dossier: String, texte: String, filtre: String },
    Marquer { dossier: String, generation: u32, uids: Vec<u32>, drapeau: Drapeau, oui: bool },
    Deplacer { dossier: String, generation: u32, uids: Vec<u32>, vers: String },
    /// Annuler un déplacement : les messages, retrouvés par leur identifiant propre, reviennent à leur place.
    Ramener { dossier: String, vers: String, identifiants: Vec<String> },
    CreerDossier { nom: String },
    /// Un brouillon remplacé ou envoyé : effacé pour de bon, et seulement s'il est bien marqué « brouillon ».
    EffacerBrouillon { dossier: String, identifiant: String },
}

impl Operation {
    /// Peut-on la refaire sans risque si la connexion a lâché en route ?
    fn repetable(&self) -> bool {
        !matches!(self, Operation::Deplacer { .. } | Operation::Ramener { .. } | Operation::CreerDossier { .. } | Operation::EffacerBrouillon { .. })
    }
}

#[derive(Serialize, Debug)]
struct Entree {
    uid: u32,
    lu: bool,
    suivi: bool,
    repondu: bool,
    transfere: bool,
    taille: u32,
    /// Arrivée au serveur, en secondes (secours si la date du message est illisible).
    recu: Option<i64>,
    /// Absent si l'interface les a déjà. Un caractère par octet.
    entetes: Option<String>,
}

const ENTETES: &[&str] = &["from", "to", "cc", "reply-to", "subject", "date", "message-id", "in-reply-to", "references", "content-type", "importance", "x-priority"];

fn suite(uids: &[u32]) -> String {
    uids.iter().map(u32::to_string).collect::<Vec<_>>().join(",")
}

fn entree(f: &Fetch) -> Option<Entree> {
    let a = |d: &Flag| f.flags().any(|x| x == *d);
    Some(Entree {
        uid: f.uid?,
        lu: a(&Flag::Seen),
        suivi: a(&Flag::Flagged),
        repondu: a(&Flag::Answered),
        transfere: f.flags().any(|x| matches!(x, Flag::Custom(c) if c.eq_ignore_ascii_case("$Forwarded"))),
        taille: f.size.unwrap_or(0),
        recu: f.internal_date().map(|d| d.timestamp()),
        entetes: f.header().map(|h| courriel::entetes_choisis(h, ENTETES)),
    })
}

/// Une chaîne entre guillemets pour une recherche IMAP.
fn entre_guillemets(s: &str) -> String {
    format!("\"{}\"", s.replace('\\', "\\\\").replace('"', "\\\""))
}

/// Les critères d'une recherche : chaque mot doit se trouver dans l'objet, chez une personne ou dans le texte.
fn criteres(texte: &str, filtre: &str) -> String {
    let mut c: Vec<String> = match filtre {
        "non-lus" => vec!["UNSEEN".into()],
        "suivis" => vec!["FLAGGED".into()],
        _ => vec![],
    };
    let propre: String = texte.chars().map(|x| if x.is_control() { ' ' } else { x }).collect();
    c.extend(propre.split_whitespace().take(8).map(|m| format!("TEXT {}", entre_guillemets(m))));
    if c.is_empty() { "ALL".into() } else { c.join(" ") }
}

impl<T: AsyncRead + AsyncWrite + Unpin + Debug + Send> Connexion<T> {
    async fn nouvelle(flux: T, identifiant: &str, mot_de_passe: &str) -> Result<Self, Arret> {
        let mut session = courriel::identifier(flux, identifiant, mot_de_passe).await?;
        let capacites = courriel::capacites(&mut session).await.map_err(|e| ("lecture", false, e.to_string()))?;
        Ok(Connexion { session, capacites, ouvert: None, derniere: Instant::now() })
    }

    fn sait(&self, quoi: &str) -> bool {
        self.capacites.iter().any(|c| c.eq_ignore_ascii_case(quoi))
    }

    /// Ouvre un dossier et rend (messages, génération).
    async fn ouvrir(&mut self, dossier: &str) -> Resultat<(u32, u32)> {
        self.ouvert = None;
        let b = self.session.select(dossier).await?;
        let generation = b.uid_validity.unwrap_or(0);
        self.ouvert = Some((dossier.to_string(), generation));
        Ok((b.exists, generation))
    }

    /// Le bon dossier, dans la bonne génération, avant de toucher à un message.
    async fn exiger(&mut self, dossier: &str, generation: u32) -> Resultat<()> {
        let actuelle = match &self.ouvert {
            Some((d, g)) if d == dossier => *g,
            _ => self.ouvrir(dossier).await?.1,
        };
        if actuelle != generation {
            self.ouvert = None;
            return Err(Echec::new("generation", "le serveur a renuméroté ce dossier"));
        }
        Ok(())
    }

    async fn faire(&mut self, op: &Operation) -> Resultat<Value> {
        match op {
            Operation::Dossiers => {
                let noms: Vec<_> = self.session.list(None, Some("*")).await?.try_collect().await?;
                let l: Vec<Value> = noms
                    .iter()
                    .map(|n| {
                        let role = n.attributes().iter().find_map(|a| match a {
                            NameAttribute::Sent => Some("envoyes"),
                            NameAttribute::Trash => Some("corbeille"),
                            NameAttribute::Drafts => Some("brouillons"),
                            NameAttribute::Junk => Some("indesirables"),
                            NameAttribute::Archive => Some("archives"),
                            NameAttribute::All | NameAttribute::Flagged => Some("virtuel"),
                            _ => None,
                        });
                        let ouvrable = !n.attributes().iter().any(|a| matches!(a, NameAttribute::NoSelect) || matches!(a, NameAttribute::Extension(x) if x.eq_ignore_ascii_case("\\NonExistent")));
                        json!({ "nom": n.name(), "separateur": n.delimiter().unwrap_or(""), "role": role.unwrap_or(""), "ouvrable": ouvrable })
                    })
                    .collect();
                Ok(json!(l))
            }
            Operation::Compteurs { dossiers } => {
                let mut l = Vec::new();
                for d in dossiers.iter().take(300) {
                    // Un dossier que le serveur refuse de compter n'arrête pas les autres.
                    match self.session.status(d, "(MESSAGES UNSEEN UIDNEXT)").await {
                        Ok(b) => l.push(json!({ "nom": d, "total": b.exists, "nonLus": b.unseen.unwrap_or(0), "suivant": b.uid_next.unwrap_or(0) })),
                        Err(e) => {
                            let e = Echec::from(e);
                            if e.coupee {
                                return Err(e);
                            }
                        }
                    }
                }
                Ok(json!(l))
            }
            Operation::Liste { dossier, decalage, nombre, connus } => {
                let (total, generation) = self.ouvrir(dossier).await?;
                let mut messages = Vec::new();
                let fin = total.saturating_sub(*decalage);
                let debut = fin.saturating_sub((*nombre).clamp(1, 200) - 1).max(1);
                if fin > 0 {
                    let etats: Vec<Fetch> = self.session.fetch(format!("{debut}:{fin}"), "(UID FLAGS RFC822.SIZE INTERNALDATE)").await?.try_collect().await?;
                    messages = self.completer(&etats, connus).await?;
                }
                Ok(json!({ "generation": generation, "total": total, "messages": messages, "fin": debut <= 1 }))
            }
            Operation::Chercher { dossier, texte, filtre } => {
                let (total, generation) = self.ouvrir(dossier).await?;
                let c = criteres(texte, filtre);
                let trouves = if c.is_ascii() {
                    self.session.uid_search(&c).await?
                } else {
                    match self.session.uid_search(format!("CHARSET UTF-8 {c}")).await {
                        // Un serveur qui n'accepte pas les accents : je cherche les autres mots.
                        Err(ErreurImap::Bad(_) | ErreurImap::No(_)) => {
                            let sans: Vec<&str> = texte.split_whitespace().filter(|m| m.is_ascii()).collect();
                            if sans.is_empty() {
                                return Err(Echec::new("accents", "le serveur ne sait pas chercher un mot accentué"));
                            }
                            self.session.uid_search(criteres(&sans.join(" "), filtre)).await?
                        }
                        r => r?,
                    }
                };
                let mut uids: Vec<u32> = trouves.into_iter().collect();
                uids.sort_unstable_by(|a, b| b.cmp(a));
                let nombre = uids.len();
                uids.truncate(RESULTATS);
                let mut messages = Vec::new();
                if !uids.is_empty() {
                    let etats: Vec<Fetch> = self.session.uid_fetch(suite(&uids), "(UID FLAGS RFC822.SIZE INTERNALDATE)").await?.try_collect().await?;
                    messages = self.completer(&etats, &[]).await?;
                }
                Ok(json!({ "generation": generation, "total": total, "messages": messages, "trouves": nombre }))
            }
            Operation::Marquer { dossier, generation, uids, drapeau, oui } => {
                self.exiger(dossier, *generation).await?;
                if !uids.is_empty() {
                    let signe = if *oui { '+' } else { '-' };
                    let _: Vec<Fetch> = self.session.uid_store(suite(uids), format!("{signe}FLAGS ({})", drapeau.imap())).await?.try_collect().await?;
                }
                Ok(Value::Null)
            }
            Operation::Deplacer { dossier, generation, uids, vers } => {
                self.exiger(dossier, *generation).await?;
                if uids.is_empty() || dossier == vers {
                    return Ok(Value::Null);
                }
                self.transferer(uids, vers).await?;
                Ok(Value::Null)
            }
            Operation::Ramener { dossier, vers, identifiants } => {
                self.ouvrir(dossier).await?;
                let mut uids = Vec::new();
                for i in identifiants.iter().take(200).filter(|i| i.is_ascii() && !i.chars().any(char::is_control)) {
                    // Le plus récent, si le dossier contenait déjà une copie du même message.
                    uids.extend(self.session.uid_search(format!("HEADER Message-ID {}", entre_guillemets(i))).await?.into_iter().max());
                }
                if !uids.is_empty() {
                    self.transferer(&uids, vers).await?;
                }
                Ok(json!(uids.len()))
            }
            Operation::EffacerBrouillon { dossier, identifiant } => {
                if identifiant.is_empty() || !identifiant.is_ascii() || identifiant.chars().any(char::is_control) || !self.sait("UIDPLUS") {
                    return Ok(json!(0));
                }
                self.ouvrir(dossier).await?;
                let uids: Vec<u32> = self.session.uid_search(format!("DRAFT HEADER Message-ID {}", entre_guillemets(identifiant))).await?.into_iter().collect();
                if !uids.is_empty() {
                    let s = suite(&uids);
                    let _: Vec<Fetch> = self.session.uid_store(&s, "+FLAGS.SILENT (\\Deleted)").await?.try_collect().await?;
                    let _: Vec<u32> = self.session.uid_expunge(&s).await?.try_collect().await?;
                }
                Ok(json!(uids.len()))
            }
            Operation::CreerDossier { nom } => {
                self.session.create(nom).await?;
                // Certains serveurs ne montrent que les dossiers « abonnés » dans les autres logiciels.
                let _ = self.session.subscribe(nom).await;
                Ok(Value::Null)
            }
        }
    }

    /// Déplace des messages du dossier ouvert, sans jamais risquer d'en effacer un autre.
    async fn transferer(&mut self, uids: &[u32], vers: &str) -> Resultat<()> {
        let s = suite(uids);
        if self.sait("MOVE") {
            self.session.uid_mv(&s, vers).await?;
        } else if self.sait("UIDPLUS") {
            // La copie d'abord : si elle échoue, l'original n'a pas bougé. L'effacement ne vise que ces messages.
            self.session.uid_copy(&s, vers).await?;
            let _: Vec<Fetch> = self.session.uid_store(&s, "+FLAGS.SILENT (\\Deleted)").await?.try_collect().await?;
            let _: Vec<u32> = self.session.uid_expunge(&s).await?.try_collect().await?;
        } else {
            return Err(Echec::new("serveur", "ce serveur ne permet pas de déplacer un message sans risque"));
        }
        Ok(())
    }

    /// Les en-têtes des messages que l'interface ne connaît pas encore ; du plus récent au plus ancien.
    async fn completer(&mut self, etats: &[Fetch], connus: &[u32]) -> Resultat<Vec<Entree>> {
        let connus: BTreeSet<u32> = connus.iter().copied().collect();
        let mut l: Vec<Entree> = etats.iter().filter_map(entree).collect();
        let manquants: Vec<u32> = l.iter().map(|e| e.uid).filter(|u| !connus.contains(u)).collect();
        if !manquants.is_empty() {
            let lus: Vec<Fetch> = self.session.uid_fetch(suite(&manquants), "(UID BODY.PEEK[HEADER])").await?.try_collect().await?;
            let mut par_uid: HashMap<u32, String> = lus.iter().filter_map(|f| Some((f.uid?, courriel::entetes_choisis(f.header()?, ENTETES)))).collect();
            for e in &mut l {
                e.entetes = par_uid.remove(&e.uid);
            }
        }
        l.sort_by_key(|e| std::cmp::Reverse(e.uid));
        Ok(l)
    }

    async fn message(&mut self, dossier: &str, generation: u32, uid: u32) -> Resultat<Vec<u8>> {
        self.exiger(dossier, generation).await?;
        let l: Vec<Fetch> = self.session.uid_fetch(uid.to_string(), "(UID BODY.PEEK[])").await?.try_collect().await?;
        l.iter().find(|f| f.uid == Some(uid)).and_then(|f| f.body()).map(<[u8]>::to_vec).ok_or_else(|| Echec::new("absent", "ce message n'est plus dans ce dossier"))
    }

    /// Dépose un message dans un dossier : la copie d'un envoi, ou un brouillon.
    async fn deposer(&mut self, dossier: &str, drapeaux: &str, message: &[u8]) -> Resultat<()> {
        self.session.append(dossier, Some(drapeaux), None, message).await?;
        Ok(())
    }

    /// La connexion répond-elle encore ? Les annonces reçues entre-temps ne servent pas : je les vide.
    async fn vivante(&mut self) -> bool {
        while let Ok(r) = self.session.unsolicited_responses.try_recv() {
            // Le dossier ouvert a changé de contenu : la prochaine liste le rouvrira de toute façon.
            let _: UnsolicitedResponse = r;
        }
        self.derniere.elapsed() < SILENCE || matches!(tokio::time::timeout(Duration::from_secs(8), self.session.noop()).await, Ok(Ok(())))
    }
}

type Flux = TlsStream<TcpStream>;
type Place = Arc<tokio::sync::Mutex<Option<Connexion<Flux>>>>;

/// Les connexions ouvertes, une par compte.
#[derive(Default)]
pub struct Boites(std::sync::Mutex<HashMap<String, Place>>);

impl Boites {
    fn place(&self, id: &str) -> Place {
        self.0.lock().unwrap_or_else(|e| e.into_inner()).entry(id.to_string()).or_default().clone()
    }

    /// Un compte modifié ou oublié : sa connexion ne doit plus servir.
    pub fn fermer(&self, id: &str) {
        self.0.lock().unwrap_or_else(|e| e.into_inner()).remove(id);
    }
}

async fn connecter(id: &str, reseau: &Reseau) -> Resultat<Connexion<Flux>> {
    let c = courriel::compte(id).map_err(|e| Echec::new("secret", e))?;
    let secret = courriel::mot_de_passe(id).ok_or_else(|| Echec::new("secret", "mot de passe manquant"))?;
    let proxy = reseau.chemin(&format!("https://{}:{}", c.hote, c.port)).await.proxy;
    let (canal, tentatives) = courriel::atteindre(&c.hote, c.port, true, proxy).await;
    // Jamais d'identification sur une connexion en clair.
    let Some(Canal::Chiffre(flux)) = canal else {
        let code = if tentatives.iter().any(|t| t.echec == "certificat") { "certificat" } else { "reseau" };
        return Err(Echec::new(code, tentatives.iter().map(|t| format!("{} : {}", t.voie, t.erreur)).collect::<Vec<_>>().join(" ; ")));
    };
    Connexion::nouvelle(flux, &c.identifiant, &secret).await.map_err(|(_, refuse, message)| {
        if refuse {
            // Comme pour l'essai : un refus efface le mot de passe, pour ne jamais faire bloquer le compte.
            let _ = courriel::effacer_mot_de_passe(id);
        }
        Echec::new(if refuse { "refus" } else { "reseau" }, message)
    })
}

/// Mène une demande sur la connexion du compte, ouverte au besoin ; `f` peut être appelée deux fois si `repetable`.
macro_rules! mener {
    ($boites:expr, $reseau:expr, $id:expr, $repetable:expr, $delai:expr, $c:ident => $corps:expr) => {{
        let place = $boites.place($id);
        let mut garde = place.lock().await;
        let mut essais = 0;
        loop {
            essais += 1;
            if let Some(c) = garde.as_mut() {
                if !c.vivante().await {
                    *garde = None;
                }
            }
            if garde.is_none() {
                *garde = Some(connecter($id, $reseau).await?);
            }
            let r = {
                let $c = garde.as_mut().unwrap();
                match tokio::time::timeout($delai, $corps).await {
                    Ok(r) => r,
                    Err(_) => Err(Echec { code: "reseau", message: "le serveur n'a pas répondu à temps".into(), coupee: true }),
                }
            };
            match r {
                Ok(v) => {
                    garde.as_mut().unwrap().derniere = Instant::now();
                    break Ok(v);
                }
                Err(e) => {
                    if e.coupee {
                        *garde = None;
                        if $repetable && essais < 2 {
                            continue;
                        }
                    }
                    break Err(e);
                }
            }
        }
    }};
}

/// Une opération sur un compte. Un changement (lu, suivi, classé) est annoncé à toutes les fenêtres.
#[tauri::command]
pub async fn mail_operation(app: tauri::AppHandle, fenetre: tauri::Window, compte: String, op: Operation, boites: tauri::State<'_, Boites>, reseau: tauri::State<'_, Reseau>) -> Result<Value, String> {
    let r: Resultat<Value> = async { mener!(boites, &reseau, &compte, op.repetable(), courriel::DELAI * 2, c => c.faire(&op)) }.await;
    let v = r?;
    let de = fenetre.label();
    match &op {
        Operation::Marquer { dossier, uids, drapeau, oui, .. } => {
            let d = match drapeau {
                Drapeau::Lu => "lu",
                Drapeau::Suivi => "suivi",
                Drapeau::Repondu => "repondu",
                Drapeau::Transfere => "transfere",
            };
            let _ = app.emit("mail-change", json!({ "de": de, "compte": compte, "dossier": dossier, "uids": uids, "drapeau": d, "oui": oui }));
        }
        Operation::Deplacer { dossier, uids, vers, .. } => {
            let _ = app.emit("mail-change", json!({ "de": de, "compte": compte, "dossier": dossier, "uids": uids, "vers": vers }));
        }
        Operation::Ramener { dossier, vers, .. } => {
            let _ = app.emit("mail-change", json!({ "de": de, "compte": compte, "dossier": dossier, "uids": [], "vers": vers }));
        }
        Operation::EffacerBrouillon { dossier, .. } => {
            let _ = app.emit("mail-change", json!({ "de": de, "compte": compte, "dossier": "", "uids": [], "vers": dossier }));
        }
        _ => {}
    }
    Ok(v)
}

/// Un message entier, tel que le serveur l'a reçu, sans le marquer comme lu.
#[tauri::command]
pub async fn mail_message(compte: String, dossier: String, generation: u32, uid: u32, boites: tauri::State<'_, Boites>, reseau: tauri::State<'_, Reseau>) -> Result<tauri::ipc::Response, String> {
    let r: Resultat<Vec<u8>> = async { mener!(boites, &reseau, &compte, true, DELAI_MESSAGE, c => c.message(&dossier, generation, uid)) }.await;
    Ok(tauri::ipc::Response::new(r?))
}

/// Un en-tête de la demande, encodé comme dans une adresse (« %C3%A9 ») par l'interface.
fn entete(request: &tauri::ipc::Request<'_>, nom: &str) -> String {
    let brut = request.headers().get(nom).and_then(|v| v.to_str().ok()).unwrap_or("").as_bytes().to_vec();
    let mut o = Vec::with_capacity(brut.len());
    let mut i = 0;
    while i < brut.len() {
        let hexa = (brut[i] == b'%').then(|| brut.get(i + 1..i + 3).and_then(|h| std::str::from_utf8(h).ok()).and_then(|h| u8::from_str_radix(h, 16).ok())).flatten();
        o.push(hexa.unwrap_or(brut[i]));
        i += if hexa.is_some() { 3 } else { 1 };
    }
    String::from_utf8_lossy(&o).into_owned()
}

fn corps_recu(request: &tauri::ipc::Request<'_>) -> Result<Vec<u8>, String> {
    match request.body() {
        tauri::ipc::InvokeBody::Raw(o) if !o.is_empty() => Ok(o.clone()),
        _ => Err("message non reçu".into()),
    }
}

/// §POSTE-BOITE-MAIL-ENVOYER — Envoie le message reçu (§POSTE-BOITE-MAIL-ENVOI), puis en garde la copie dans
/// « Envoyés ». Rend faux si le message est parti mais que la copie n'a pas pu être rangée.
#[tauri::command]
pub async fn mail_envoyer(app: tauri::AppHandle, fenetre: tauri::Window, request: tauri::ipc::Request<'_>, boites: tauri::State<'_, Boites>, reseau: tauri::State<'_, Reseau>) -> Result<bool, String> {
    let message = corps_recu(&request)?;
    let (compte, envoyes) = (entete(&request, "x-compte"), entete(&request, "x-dossier"));
    let vers: Vec<String> = entete(&request, "x-vers").split(',').map(|a| a.trim().to_string()).filter(|a| !a.is_empty()).collect();
    let c = courriel::compte(&compte)?;
    let secret = courriel::mot_de_passe(&compte).ok_or("[secret] mot de passe manquant")?;
    if c.envoi_hote.is_empty() {
        return Err("[serveur] ce compte n'a pas de serveur d'envoi".into());
    }
    let proxy = reseau.chemin(&format!("https://{}:{}", c.envoi_hote, c.envoi_port)).await.proxy;
    let depart = envoi_mail::Depart { identifiant: &c.identifiant, secret: &secret, de: &c.adresse, vers: &vers, message: &message };
    envoi_mail::envoyer(&c.envoi_hote, c.envoi_port, proxy, &depart).await?;
    // Parti : plus rien, ensuite, ne doit ressembler à un échec d'envoi.
    if envoyes.is_empty() {
        return Ok(false);
    }
    let copie: Resultat<()> = async { mener!(boites, &reseau, &compte, false, DELAI_MESSAGE, x => x.deposer(&envoyes, "(\\Seen)", &message)) }.await;
    let _ = app.emit("mail-change", json!({ "de": fenetre.label(), "compte": compte, "dossier": "", "uids": [], "vers": envoyes }));
    Ok(copie.is_ok())
}

/// Dépose un brouillon dans le dossier voulu.
#[tauri::command]
pub async fn mail_deposer(app: tauri::AppHandle, fenetre: tauri::Window, request: tauri::ipc::Request<'_>, boites: tauri::State<'_, Boites>, reseau: tauri::State<'_, Reseau>) -> Result<(), String> {
    let message = corps_recu(&request)?;
    let (compte, dossier) = (entete(&request, "x-compte"), entete(&request, "x-dossier"));
    let r: Resultat<()> = async { mener!(boites, &reseau, &compte, false, DELAI_MESSAGE, x => x.deposer(&dossier, "(\\Draft \\Seen)", &message)) }.await;
    r?;
    let _ = app.emit("mail-change", json!({ "de": fenetre.label(), "compte": compte, "dossier": "", "uids": [], "vers": dossier }));
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use tokio::io::{AsyncBufReadExt, AsyncWriteExt, BufReader};

    #[test]
    fn criteres_de_recherche() {
        assert_eq!(criteres("", ""), "ALL");
        assert_eq!(criteres("", "non-lus"), "UNSEEN");
        assert_eq!(criteres(" carte  scolaire\r\n", "suivis"), "FLAGGED TEXT \"carte\" TEXT \"scolaire\"");
        // Un guillemet ne peut pas sortir de sa chaîne.
        assert_eq!(criteres("a\"b\\", ""), "TEXT \"a\\\"b\\\\\"");
    }

    #[test]
    fn operations_lues() {
        let op: Operation = serde_json::from_value(json!({ "quoi": "marquer", "dossier": "INBOX", "generation": 3, "uids": [1], "drapeau": "lu", "oui": true })).unwrap();
        assert!(op.repetable());
        let op: Operation = serde_json::from_value(json!({ "quoi": "deplacer", "dossier": "INBOX", "generation": 3, "uids": [1], "vers": "A" })).unwrap();
        assert!(!op.repetable());
    }

    /// Un faux serveur à la demande : rend les commandes reçues.
    async fn faux_serveur(s: tokio::io::DuplexStream, capacites: &'static str) -> Vec<String> {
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
            recues.push(commande.to_string());
            let entete = "Subject: Bonjour\r\nX-Secret: non\r\n\r\n";
            let corps = if commande == "CAPABILITY" {
                format!("* CAPABILITY IMAP4rev1 {capacites}\r\n")
            } else if commande.starts_with("SELECT") {
                "* 2 EXISTS\r\n* OK [UIDVALIDITY 5] ok\r\n".to_string()
            } else if commande.contains("PEEK") {
                format!("* 2 FETCH (UID 9 BODY[HEADER] {{{}}}\r\n{entete})\r\n", entete.len())
            } else if commande.starts_with("FETCH") {
                "* 1 FETCH (UID 7 FLAGS (\\Seen $Forwarded) RFC822.SIZE 10 INTERNALDATE \"01-Dec-2026 10:00:00 +0100\")\r\n* 2 FETCH (UID 9 FLAGS (\\Flagged) RFC822.SIZE 20 INTERNALDATE \"02-Dec-2026 10:00:00 +0100\")\r\n".to_string()
            } else {
                String::new()
            };
            w.write_all(format!("{corps}{marque} OK fait\r\n").as_bytes()).await.unwrap();
        }
    }

    async fn ouvrir(capacites: &'static str) -> (Connexion<tokio::io::DuplexStream>, tokio::task::JoinHandle<Vec<String>>) {
        let (a, b) = tokio::io::duplex(65_536);
        let s = tokio::spawn(faux_serveur(b, capacites));
        (Connexion::nouvelle(a, "agent", "secret").await.unwrap(), s)
    }

    #[tokio::test]
    async fn liste_sans_redemander_les_connus() {
        let (mut c, s) = ouvrir("MOVE").await;
        let v = c.faire(&Operation::Liste { dossier: "INBOX".into(), decalage: 0, nombre: 50, connus: vec![7] }).await.unwrap();
        assert_eq!(v["generation"], 5);
        assert_eq!(v["fin"], true);
        assert_eq!((v["messages"][0]["uid"].as_u64(), v["messages"][0]["suivi"].as_bool()), (Some(9), Some(true)));
        assert_eq!(v["messages"][0]["entetes"], "Subject: Bonjour\r\n\r\n");
        assert_eq!((v["messages"][1]["lu"].as_bool(), v["messages"][1]["transfere"].as_bool()), (Some(true), Some(true)));
        assert!(v["messages"][1]["entetes"].is_null());
        drop(c);
        assert!(s.await.unwrap().iter().any(|l| l == "UID FETCH 9 (UID BODY.PEEK[HEADER])"));
    }

    #[tokio::test]
    async fn deplacer_selon_le_serveur() {
        let op = |generation| Operation::Deplacer { dossier: "INBOX".into(), generation, uids: vec![7, 9], vers: "Trash".into() };
        let (mut c, s) = ouvrir("MOVE UIDPLUS").await;
        c.faire(&op(5)).await.unwrap();
        // Une autre génération du dossier : ces numéros ne désignent plus les mêmes messages.
        assert_eq!(c.faire(&op(4)).await.unwrap_err().code, "generation");
        drop(c);
        let recues = s.await.unwrap();
        assert_eq!(recues.iter().filter(|l| l.contains("MOVE 7,9")).count(), 1);

        let (mut c, s) = ouvrir("UIDPLUS").await;
        c.faire(&op(5)).await.unwrap();
        drop(c);
        let recues = s.await.unwrap();
        assert!(recues.iter().any(|l| l == "UID EXPUNGE 7,9"));

        // Sans l'un ni l'autre, un effacement toucherait d'autres messages : je refuse.
        let (mut c, s) = ouvrir("IDLE").await;
        assert!(c.faire(&op(5)).await.is_err());
        drop(c);
        assert!(!s.await.unwrap().iter().any(|l| l.contains("EXPUNGE") || l.contains("COPY")));
    }

    /// Contre un vrai serveur de développement (jamais en CI) : ESSAI_IMAP="hote:port:identifiant:motdepasse".
    #[tokio::test]
    #[ignore]
    async fn session_reelle() {
        let v = std::env::var("ESSAI_IMAP").unwrap();
        let v: Vec<&str> = v.splitn(4, ':').collect();
        let (canal, _) = courriel::atteindre(v[0], v[1].parse().unwrap(), true, std::env::var("ESSAI_PROXY").ok()).await;
        let Some(Canal::Chiffre(flux)) = canal else { panic!("injoignable") };
        let mut c = Connexion::nouvelle(flux, v[2], v[3]).await.unwrap();
        println!("capacités : {:?}", c.capacites);
        let d = c.faire(&Operation::Dossiers).await.unwrap();
        println!("dossiers : {d}");
        let noms: Vec<String> = d.as_array().unwrap().iter().map(|x| x["nom"].as_str().unwrap().to_string()).collect();
        println!("compteurs : {}", c.faire(&Operation::Compteurs { dossiers: noms }).await.unwrap());
        let liste = |n| Operation::Liste { dossier: "INBOX".into(), decalage: 0, nombre: n, connus: vec![] };
        let l = c.faire(&liste(5)).await.unwrap();
        println!("liste : {l:#}");
        let (g, uid) = (l["generation"].as_u64().unwrap() as u32, l["messages"][0]["uid"].as_u64().unwrap() as u32);
        let lu = l["messages"][0]["lu"].as_bool().unwrap();
        println!("message : {} octets", c.message("INBOX", g, uid).await.unwrap().len());
        assert_eq!(c.faire(&liste(1)).await.unwrap()["messages"][0]["lu"], lu, "lire ne marque pas comme lu");
        for oui in [!lu, lu] {
            c.faire(&Operation::Marquer { dossier: "INBOX".into(), generation: g, uids: vec![uid], drapeau: Drapeau::Lu, oui }).await.unwrap();
            assert_eq!(c.faire(&liste(1)).await.unwrap()["messages"][0]["lu"], oui);
        }
        for t in ["réunion", "effectifs"] {
            let r = c.faire(&Operation::Chercher { dossier: "INBOX".into(), texte: t.into(), filtre: String::new() }).await.unwrap();
            println!("« {t} » : {}", r["trouves"]);
        }
        let _ = c.faire(&Operation::CreerDossier { nom: "Essai".into() }).await;
        c.faire(&Operation::Deplacer { dossier: "INBOX".into(), generation: g, uids: vec![uid], vers: "Essai".into() }).await.unwrap();
        assert_ne!(c.faire(&liste(1)).await.unwrap()["messages"][0]["uid"], uid);
        let e = c.faire(&Operation::Liste { dossier: "Essai".into(), decalage: 0, nombre: 5, connus: vec![] }).await.unwrap();
        println!("déplacé : {} dans Essai", e["total"]);
        // Annuler : le message, retrouvé par son identifiant propre, revient dans la réception.
        let avant = c.faire(&liste(1)).await.unwrap()["total"].as_u64().unwrap();
        let entetes = l["messages"][0]["entetes"].as_str().unwrap();
        let ligne = entetes.lines().find(|x| x.to_lowercase().starts_with("message-id:")).expect("message sans identifiant");
        let identifiant = ligne.split_once(':').unwrap().1.trim().to_string();
        let ramenes = c.faire(&Operation::Ramener { dossier: "Essai".into(), vers: "INBOX".into(), identifiants: vec![identifiant] }).await.unwrap();
        assert_eq!(ramenes, 1);
        assert_eq!(c.faire(&liste(1)).await.unwrap()["total"].as_u64().unwrap(), avant + 1);
        // Un brouillon déposé, puis effacé ; un message ordinaire du même dossier, lui, ne s'efface pas ainsi.
        c.deposer("Essai", "(\\Draft \\Seen)", b"Message-ID: <brouillon@banc.example>\r\nSubject: B\r\n\r\ntexte\r\n").await.unwrap();
        c.deposer("Essai", "(\\Seen)", b"Message-ID: <garde@banc.example>\r\nSubject: G\r\n\r\ntexte\r\n").await.unwrap();
        for (id, n) in [("<brouillon@banc.example>", 1), ("<garde@banc.example>", 0)] {
            assert_eq!(c.faire(&Operation::EffacerBrouillon { dossier: "Essai".into(), identifiant: id.into() }).await.unwrap(), n, "{id}");
        }
        assert!(c.vivante().await);
    }
}
