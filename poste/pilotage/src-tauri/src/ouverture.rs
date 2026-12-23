// Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
// Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
//
// §POSTE-PAR-DEFAUT — Lot 10 (0.107.0) : le logiciel peut ouvrir les PDF, les courriels (.eml), les
// rendez-vous (.ics) et les liens « mailto: ».
//
// 1. Se déclarer. Windows 10 et 11 ne laissent aucun logiciel se mettre lui-même « par défaut » : c'est
//    l'agent qui choisit, dans Paramètres › Applications › Applications par défaut. J'inscris donc
//    seulement le logiciel comme capable de les ouvrir, dans la partie du registre propre à la session
//    (HKCU, sans droits d'administrateur) : un « ProgID » par genre, la liste « Ouvrir avec » de chaque
//    extension, et la fiche « Capabilities » que lit la page des Paramètres. Rien n'est retiré à Edge ou
//    à Acrobat : l'agent garde la main, et la désinstallation efface ces clés (installer-hooks.nsh).
// 2. Recevoir. Windows lance alors « Pilotage DPM.exe "C:\…\note.pdf" » (ou « "mailto:…" ») ; si le
//    logiciel tourne déjà, le module « single-instance » lui passe ces arguments. Chaque fichier reçoit un
//    jeton : la page ne lit que les fichiers que Windows a confiés au logiciel, par leur jeton, jamais un
//    chemin de son choix.

use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use tauri::{ipc::Response, AppHandle, Emitter, Runtime, State};

/// Ce que le logiciel sait ouvrir : l'extension (ou le protocole), le ProgID, ce qu'en voit l'agent.
pub const GENRES: [(&str, &str, &str); 4] = [
    ("pdf", "PilotageDPM.pdf", "Document PDF"),
    ("eml", "PilotageDPM.eml", "Courriel enregistré"),
    ("ics", "PilotageDPM.ics", "Rendez-vous"),
    ("mailto", "PilotageDPM.mailto", "Lien de courriel"),
];
pub const NOM_INSCRIT: &str = "Pilotage DPM";
const CAPACITES: &str = r"Software\Pilotage DPM\Capabilities";
/// Au-delà, le fichier n'est pas lu (un PDF de 300 Mo n'a rien à faire dans la page).
const TAILLE_MAX: u64 = 200 * 1024 * 1024;

#[derive(Clone, serde::Serialize, Debug, PartialEq)]
pub struct Ouvert {
    pub jeton: String,
    /// « pdf », « eml », « ics » ou « mailto ».
    pub genre: String,
    pub nom: String,
    pub taille: u64,
    /// Pour « mailto » seulement : le lien entier, que la page découpe.
    pub adresse: String,
}

#[derive(Default)]
pub struct Ouverts {
    attente: Mutex<Vec<Ouvert>>,
    chemins: Mutex<HashMap<String, PathBuf>>,
    numero: Mutex<u64>,
}

#[derive(Debug, PartialEq)]
pub enum Cible {
    Fichier(PathBuf, &'static str),
    Courriel(String),
}

/// Les arguments du lancement qui désignent quelque chose à ouvrir (le premier est le programme lui-même).
pub fn lire_arguments(args: &[String], dossier: &Path) -> Vec<Cible> {
    let mut r = Vec::new();
    for a in args.iter().skip(1) {
        let a = a.trim().trim_matches('"');
        if a.len() > 7 && a[..7].eq_ignore_ascii_case("mailto:") {
            if a.len() <= 4000 {
                r.push(Cible::Courriel(a.to_string()));
            }
            continue;
        }
        if a.starts_with('-') || a.contains("://") {
            continue;
        }
        let p = Path::new(a);
        let p = if p.is_absolute() { p.to_path_buf() } else { dossier.join(p) };
        let ext = p.extension().and_then(|e| e.to_str()).map(|e| e.to_ascii_lowercase()).unwrap_or_default();
        if let Some((g, _, _)) = GENRES.iter().find(|(g, _, _)| *g != "mailto" && *g == ext) {
            if p.is_file() {
                r.push(Cible::Fichier(p, g));
            }
        }
    }
    r
}

/// Windows a confié des fichiers ou un lien au logiciel : je les note, je préviens la page et je montre la fenêtre.
pub fn recevoir<R: Runtime>(app: &AppHandle<R>, ouverts: &Ouverts, args: &[String], dossier: &Path) {
    let cibles = lire_arguments(args, dossier);
    if cibles.is_empty() {
        return;
    }
    for c in cibles {
        let jeton = {
            let mut n = ouverts.numero.lock().unwrap();
            *n += 1;
            format!("o{}", *n)
        };
        let o = match c {
            Cible::Fichier(p, genre) => {
                let nom = p.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default();
                let taille = std::fs::metadata(&p).map(|m| m.len()).unwrap_or(0);
                ouverts.chemins.lock().unwrap().insert(jeton.clone(), p);
                Ouvert { jeton, genre: genre.into(), nom, taille, adresse: String::new() }
            }
            Cible::Courriel(adresse) => Ouvert { jeton, genre: "mailto".into(), nom: String::new(), taille: 0, adresse },
        };
        ouverts.attente.lock().unwrap().push(o.clone());
        let _ = app.emit("fichier-ouvert", o);
    }
    crate::bureau::montrer(app);
}

/// La page, prête, prend ce qui est arrivé avant elle (une seule fois).
#[tauri::command]
pub fn ouvert_en_attente(ouverts: State<'_, Ouverts>) -> Vec<Ouvert> {
    std::mem::take(&mut *ouverts.attente.lock().unwrap())
}

/// La page a traité un fichier arrivé pendant qu'elle tournait : il ne doit pas revenir au prochain démarrage.
#[tauri::command]
pub fn ouvert_vu(ouverts: State<'_, Ouverts>, jeton: String) {
    ouverts.attente.lock().unwrap().retain(|o| o.jeton != jeton);
}

fn chemin(ouverts: &Ouverts, jeton: &str) -> Result<PathBuf, String> {
    ouverts.chemins.lock().unwrap().get(jeton).cloned().ok_or_else(|| "Ce fichier n'est plus disponible : rouvrez-le depuis l'Explorateur.".into())
}

/// Les octets d'un fichier confié par Windows, par son jeton.
#[tauri::command]
pub fn ouvert_lire(ouverts: State<'_, Ouverts>, jeton: String) -> Result<Response, String> {
    let p = chemin(&ouverts, &jeton)?;
    let taille = std::fs::metadata(&p).map_err(|_| "Le fichier a été déplacé ou supprimé.".to_string())?.len();
    if taille > TAILLE_MAX {
        return Err("Ce fichier est trop lourd pour être affiché ici (plus de 200 Mo).".into());
    }
    std::fs::read(&p).map(Response::new).map_err(|e| format!("Le fichier n'a pas pu être lu : {e}"))
}

/// « Ouvrir avec une autre application » : la boîte « Ouvrir avec » de Windows (jamais le logiciel par défaut,
/// qui pourrait être celui-ci : on tournerait en rond).
#[tauri::command]
pub fn ouvert_avec(ouverts: State<'_, Ouverts>, jeton: String) -> Result<(), String> {
    let p = chemin(&ouverts, &jeton)?;
    executer("openas", &p.to_string_lossy())
}

/// « Afficher dans l'Explorateur » : le dossier du fichier, le fichier choisi.
#[tauri::command]
pub fn ouvert_dossier(ouverts: State<'_, Ouverts>, jeton: String) -> Result<(), String> {
    let p = chemin(&ouverts, &jeton)?;
    std::process::Command::new("explorer").arg(format!("/select,{}", p.display())).spawn().map(|_| ()).map_err(|e| e.to_string())
}

#[derive(serde::Serialize)]
pub struct EtatDefaut {
    pub genre: String,
    /// Le logiciel est inscrit pour ce genre (la fiche des Paramètres le propose).
    pub inscrit: bool,
    /// L'agent l'a choisi par défaut.
    pub choisi: bool,
}

/// Où en est chaque genre : inscrit, choisi par l'agent.
#[tauri::command]
pub fn defaut_etat() -> Vec<EtatDefaut> {
    GENRES
        .iter()
        .map(|(g, progid, _)| {
            let choix = if *g == "mailto" {
                lire(r"Software\Microsoft\Windows\Shell\Associations\UrlAssociations\mailto\UserChoice", "ProgId")
            } else {
                lire(&format!(r"Software\Microsoft\Windows\CurrentVersion\Explorer\FileExts\.{g}\UserChoice"), "ProgId")
            };
            let inscrit = lire(&format!(r"{CAPACITES}\{}", if *g == "mailto" { "URLAssociations" } else { "FileAssociations" }), &if *g == "mailto" { "mailto".to_string() } else { format!(".{g}") }).is_some();
            EtatDefaut { genre: g.to_string(), inscrit, choisi: choix.as_deref() == Some(*progid) }
        })
        .collect()
}

/// La page des Paramètres de Windows où l'agent choisit : celle du logiciel, si Windows la connaît.
#[tauri::command]
pub fn defaut_parametres() -> Result<(), String> {
    executer("open", "ms-settings:defaultapps?registeredAppUser=Pilotage%20DPM").or_else(|_| executer("open", "ms-settings:defaultapps"))
}

/// Inscrire le logiciel (au lancement, sans bloquer : quelques clés à écrire, réécrites si le logiciel a changé de place).
pub fn inscrire() {
    #[cfg(windows)]
    {
        let Ok(exe) = std::env::current_exe() else { return };
        let exe = exe.to_string_lossy().into_owned();
        let commande = format!("\"{exe}\" \"%1\"");
        let classes = r"Software\Classes";
        if lire(&format!(r"{classes}\PilotageDPM.pdf\shell\open\command"), "").as_deref() == Some(commande.as_str()) && lire("Software\\RegisteredApplications", NOM_INSCRIT).is_some() {
            return;
        }
        for (g, progid, nom) in GENRES {
            let base = format!(r"{classes}\{progid}");
            ecrire(&base, "", nom);
            ecrire(&format!(r"{base}\DefaultIcon"), "", &format!("\"{exe}\",0"));
            ecrire(&format!(r"{base}\shell\open\command"), "", &commande);
            ecrire(&format!(r"{base}\Application"), "ApplicationName", NOM_INSCRIT);
            if g == "mailto" {
                ecrire(&base, "URL Protocol", "");
                ecrire(&format!(r"{CAPACITES}\URLAssociations"), "mailto", progid);
            } else {
                ecrire(&format!(r"{classes}\.{g}\OpenWithProgids"), progid, "");
                ecrire(&format!(r"{CAPACITES}\FileAssociations"), &format!(".{g}"), progid);
            }
        }
        ecrire(CAPACITES, "ApplicationName", NOM_INSCRIT);
        ecrire(CAPACITES, "ApplicationDescription", "Le pilotage de la division : dossiers, boîte mail, calendrier, boîte à outils.");
        ecrire("Software\\RegisteredApplications", NOM_INSCRIT, CAPACITES);
        unsafe {
            use windows_sys::Win32::UI::Shell::{SHChangeNotify, SHCNE_ASSOCCHANGED, SHCNF_IDLIST};
            SHChangeNotify(SHCNE_ASSOCCHANGED as i32, SHCNF_IDLIST, std::ptr::null(), std::ptr::null());
        }
    }
}

#[cfg(windows)]
fn large(s: &str) -> Vec<u16> {
    s.encode_utf16().chain(std::iter::once(0)).collect()
}

#[cfg(windows)]
fn ecrire(cle: &str, nom: &str, valeur: &str) {
    use windows_sys::Win32::System::Registry::{RegCloseKey, RegCreateKeyExW, RegSetValueExW, HKEY, HKEY_CURRENT_USER, KEY_WRITE, REG_OPTION_NON_VOLATILE, REG_SZ};
    let (c, n, v) = (large(cle), large(nom), large(valeur));
    let mut h: HKEY = std::ptr::null_mut();
    unsafe {
        if RegCreateKeyExW(HKEY_CURRENT_USER, c.as_ptr(), 0, std::ptr::null(), REG_OPTION_NON_VOLATILE, KEY_WRITE, std::ptr::null(), &mut h, std::ptr::null_mut()) == 0 {
            RegSetValueExW(h, if nom.is_empty() { std::ptr::null() } else { n.as_ptr() }, 0, REG_SZ, v.as_ptr() as *const u8, (v.len() * 2) as u32);
            RegCloseKey(h);
        }
    }
}

fn lire(cle: &str, nom: &str) -> Option<String> {
    #[cfg(windows)]
    {
        use windows_sys::Win32::System::Registry::{RegGetValueW, HKEY_CURRENT_USER, RRF_RT_REG_SZ};
        let (c, n) = (large(cle), large(nom));
        let mut tampon = vec![0u16; 1024];
        let mut octets = (tampon.len() * 2) as u32;
        let r = unsafe { RegGetValueW(HKEY_CURRENT_USER, c.as_ptr(), if nom.is_empty() { std::ptr::null() } else { n.as_ptr() }, RRF_RT_REG_SZ, std::ptr::null_mut(), tampon.as_mut_ptr() as *mut _, &mut octets) };
        if r != 0 {
            return None;
        }
        let fin = tampon.iter().position(|&x| x == 0).unwrap_or(tampon.len());
        Some(String::from_utf16_lossy(&tampon[..fin]))
    }
    #[cfg(not(windows))]
    {
        let _ = (cle, nom);
        None
    }
}

fn executer(verbe: &str, cible: &str) -> Result<(), String> {
    #[cfg(windows)]
    {
        use windows_sys::Win32::UI::Shell::ShellExecuteW;
        use windows_sys::Win32::UI::WindowsAndMessaging::SW_SHOWNORMAL;
        let (v, f) = (large(verbe), large(cible));
        let r = unsafe { ShellExecuteW(std::ptr::null_mut(), v.as_ptr(), f.as_ptr(), std::ptr::null(), std::ptr::null(), SW_SHOWNORMAL) };
        if r as isize > 32 {
            Ok(())
        } else {
            Err(format!("Windows n'a pas pu ouvrir {cible} (code {}).", r as isize))
        }
    }
    #[cfg(not(windows))]
    {
        let _ = (verbe, cible);
        Err("réservé à Windows".into())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn arguments() {
        let d = std::env::temp_dir().join(format!("pilotage-dpm-ouvrir-{}", std::process::id()));
        std::fs::create_dir_all(&d).unwrap();
        std::fs::write(d.join("Note.PDF"), b"%PDF").unwrap();
        std::fs::write(d.join("rdv.ics"), b"BEGIN:VCALENDAR").unwrap();
        std::fs::write(d.join("photo.jpg"), b"x").unwrap();
        let args: Vec<String> = ["Pilotage DPM.exe", "--fond", "Note.PDF", "\"mailto:ecole@exemple.fr?subject=Bonjour\"", "photo.jpg", "absent.pdf", "pilotage-dpm://ouvrir?page=x"]
            .iter()
            .map(|s| s.to_string())
            .chain(std::iter::once(d.join("rdv.ics").to_string_lossy().into_owned()))
            .collect();
        let c = lire_arguments(&args, &d);
        assert_eq!(c.len(), 3);
        assert_eq!(c[0], Cible::Fichier(d.join("Note.PDF"), "pdf"));
        assert_eq!(c[1], Cible::Courriel("mailto:ecole@exemple.fr?subject=Bonjour".into()));
        assert_eq!(c[2], Cible::Fichier(d.join("rdv.ics"), "ics"));
        let _ = std::fs::remove_dir_all(&d);
    }
}
