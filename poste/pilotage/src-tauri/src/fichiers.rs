// Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
// Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
//
// §POSTE-PILOTAGE-FICHIERS — Les fichiers et les liens : ce que le navigateur faisait de lui-même.
//
// Dans le widget, un lien s'ouvre dans un nouvel onglet et un fichier produit par l'outil (PDF, Excel…)
// part dans les Téléchargements. Dans le logiciel, il n'y a ni onglets ni barre de téléchargements :
// un lien s'ouvre dans le navigateur habituel de l'agent, un fichier est enregistré dans son dossier
// Téléchargements, et un document à « ouvrir » l'est dans son application habituelle (Acrobat, Word…).
// Pour ouvrir, je passe par ShellExecute, comme un double-clic dans l'Explorateur : aucun autre
// programme n'est lancé par le logiciel lui-même.

use std::collections::HashSet;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

/// Les fichiers que le logiciel a lui-même écrits : les seuls qu'il accepte d'ouvrir ensuite.
#[derive(Default)]
pub struct Fichiers {
    ecrits: Mutex<HashSet<PathBuf>>,
}

impl Fichiers {
    pub fn noter(&self, chemin: &Path) {
        self.ecrits.lock().unwrap().insert(chemin.to_path_buf());
    }
    pub fn connu(&self, chemin: &Path) -> bool {
        self.ecrits.lock().unwrap().contains(chemin)
    }
}

/// Un nom de fichier acceptable par Windows : sans les caractères interdits, ni trop long.
pub fn nom_sur(nom: &str) -> String {
    let propre: String = nom
        .chars()
        .map(|c| if c.is_control() || "\\/:*?\"<>|".contains(c) { ' ' } else { c })
        .collect::<String>()
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ");
    let propre = propre.trim_matches(|c| c == '.' || c == ' ').to_string();
    let propre: String = propre.chars().take(150).collect();
    // Passe qualité (0.14.21) : pas d'espace avant l'extension (« 2028 .pdf » → « 2028.pdf »).
    let propre = match propre.rfind('.') {
        Some(i) if i > 0 => format!("{}{}", propre[..i].trim_end(), &propre[i..]),
        _ => propre,
    };
    if propre.is_empty() {
        return "fichier".into();
    }
    // Les noms que Windows se réserve (CON, PRN, AUX, NUL, COM1…, LPT1…), avec ou sans extension.
    let base = propre.split('.').next().unwrap_or("").trim().to_ascii_uppercase();
    let reserve = ["CON", "PRN", "AUX", "NUL"].contains(&base.as_str())
        || ((base.starts_with("COM") || base.starts_with("LPT")) && base.len() == 4 && base.as_bytes()[3].is_ascii_digit());
    if reserve { format!("_{propre}") } else { propre }
}

/// Un chemin libre dans ce dossier : « Note.pdf », sinon « Note (2).pdf », « Note (3).pdf »…
pub fn chemin_libre(dossier: &Path, nom: &str) -> PathBuf {
    let nom = nom_sur(nom);
    let premier = dossier.join(&nom);
    if !premier.exists() {
        return premier;
    }
    let (base, ext) = match nom.rfind('.') {
        Some(i) if i > 0 => (&nom[..i], &nom[i..]),
        _ => (nom.as_str(), ""),
    };
    (2..10_000)
        .map(|n| dossier.join(format!("{base} ({n}){ext}")))
        .find(|c| !c.exists())
        .unwrap_or(premier)
}

/// Écrit des octets dans un nouveau fichier de ce dossier (créé au besoin) ; renvoie son chemin.
pub fn ecrire(dossier: &Path, nom: &str, octets: &[u8]) -> Result<PathBuf, String> {
    std::fs::create_dir_all(dossier).map_err(|e| format!("dossier {} inaccessible : {e}", dossier.display()))?;
    let chemin = chemin_libre(dossier, nom);
    std::fs::write(&chemin, octets).map_err(|e| format!("le fichier n'a pas pu être enregistré : {e}"))?;
    Ok(chemin)
}

/// Ouvre un fichier ou une adresse comme le ferait un double-clic (ShellExecute, verbe « open »).
pub fn ouvrir(cible: &str) -> Result<(), String> {
    #[cfg(windows)]
    {
        use windows_sys::Win32::UI::Shell::ShellExecuteW;
        use windows_sys::Win32::UI::WindowsAndMessaging::SW_SHOWNORMAL;
        let large = |s: &str| s.encode_utf16().chain(std::iter::once(0)).collect::<Vec<u16>>();
        let (verbe, fichier) = (large("open"), large(cible));
        let r = unsafe { ShellExecuteW(std::ptr::null_mut(), verbe.as_ptr(), fichier.as_ptr(), std::ptr::null(), std::ptr::null(), SW_SHOWNORMAL) };
        // Au-delà de 32 : réussi (convention de ShellExecute).
        if r as isize > 32 {
            Ok(())
        } else {
            Err(format!("Windows n'a pas pu ouvrir {cible} (code {}).", r as isize))
        }
    }
    #[cfg(not(windows))]
    {
        let _ = cible;
        Err("ouverture réservée à Windows".into())
    }
}

/// Les adresses qu'un lien peut ouvrir hors du logiciel : le web, un courriel, un appel.
pub fn lien_permis(url: &str) -> bool {
    let u = url.trim().to_ascii_lowercase();
    ["https://", "http://", "mailto:", "tel:"].iter().any(|d| u.starts_with(d))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn noms_surs() {
        assert_eq!(nom_sur("Carte scolaire : 2027/2028?.pdf"), "Carte scolaire 2027 2028.pdf");
        assert_eq!(nom_sur("CON.pdf"), "_CON.pdf");
        assert_eq!(nom_sur("com1"), "_com1");
        assert_eq!(nom_sur("Console.pdf"), "Console.pdf");
        assert_eq!(nom_sur("  ..  "), "fichier");
        assert_eq!(nom_sur("Note au DASEN.pdf"), "Note au DASEN.pdf");
    }

    #[test]
    fn chemins_libres() {
        let d = std::env::temp_dir().join(format!("pilotage-dpm-essai-{}", std::process::id()));
        let a = ecrire(&d, "Note.pdf", b"1").unwrap();
        let b = ecrire(&d, "Note.pdf", b"2").unwrap();
        assert_eq!(a.file_name().unwrap(), "Note.pdf");
        assert_eq!(b.file_name().unwrap(), "Note (2).pdf");
        let _ = std::fs::remove_dir_all(&d);
    }

    #[test]
    fn liens() {
        assert!(lien_permis("https://data.education.gouv.fr"));
        assert!(lien_permis("mailto:agent@exemple.fr"));
        assert!(!lien_permis("file:///C:/Windows/system32/calc.exe"));
        assert!(!lien_permis("javascript:alert(1)"));
    }
}
