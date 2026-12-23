// Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
// Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
//
// §POSTE-BUREAUTIQUE-COM — Version 0.99.0 : convertir un document par Word ou Excel, déjà installés
// sur le poste (Office), sans les afficher. Le logiciel leur parle directement par « COM »,
// l'interface que Windows prévoit pour piloter une application (celle des macros) : ni PowerShell
// ni script, qui avaient alarmé l'antivirus. Word ouvre le fichier en lecture seule, l'enregistre
// au format voulu, puis se ferme ; rien ne s'affiche et l'original n'est jamais modifié.
//
// Les noms (Documents, Open, SaveAs2…) sont ceux de l'aide des macros de Word et d'Excel.

use std::mem::ManuallyDrop;
use std::path::Path;
use windows::core::{BSTR, GUID, HSTRING, PCWSTR};
use windows::Win32::Foundation::{VARIANT_FALSE, VARIANT_TRUE};
use windows::Win32::System::Com::{
    CLSIDFromProgID, CoCreateInstance, CoInitializeEx, CoUninitialize, IDispatch, CLSCTX_LOCAL_SERVER, COINIT_APARTMENTTHREADED, DISPATCH_FLAGS, DISPATCH_METHOD,
    DISPATCH_PROPERTYGET, DISPATCH_PROPERTYPUT, DISPPARAMS, EXCEPINFO,
};
use windows::Win32::System::Ole::DISPID_PROPERTYPUT;
use windows::Win32::System::Variant::{VariantClear, VARIANT, VT_BOOL, VT_BSTR, VT_DISPATCH, VT_I4};

/// La langue des noms passés à Word (celle de l'utilisateur ; les noms des macros sont les mêmes partout).
const LANGUE: u32 = 0x0400;

enum Arg<'a> {
    Texte(&'a str),
    Entier(i32),
    Oui(bool),
}

fn variant(a: &Arg) -> VARIANT {
    let mut v = VARIANT::default();
    // Sûr : on remplit le type et la valeur qui va avec, comme l'attend Windows.
    unsafe {
        let x = &mut *v.Anonymous.Anonymous;
        match a {
            Arg::Texte(s) => {
                x.vt = VT_BSTR;
                x.Anonymous.bstrVal = ManuallyDrop::new(BSTR::from(*s));
            }
            Arg::Entier(n) => {
                x.vt = VT_I4;
                x.Anonymous.lVal = *n;
            }
            Arg::Oui(b) => {
                x.vt = VT_BOOL;
                x.Anonymous.boolVal = if *b { VARIANT_TRUE } else { VARIANT_FALSE };
            }
        }
    }
    v
}

/// Une valeur rendue par Word ou Excel, libérée d'elle-même.
struct Valeur(VARIANT);
impl Drop for Valeur {
    fn drop(&mut self) {
        unsafe {
            let _ = VariantClear(&mut self.0);
        }
    }
}
impl Valeur {
    /// L'objet qu'elle contient (un document, un classeur…).
    fn objet(&self, quoi: &str) -> Result<Objet, String> {
        unsafe {
            let x = &*self.0.Anonymous.Anonymous;
            if x.vt != VT_DISPATCH {
                return Err(format!("{quoi} : réponse inattendue"));
            }
            (*x.Anonymous.pdispVal).clone().map(Objet).ok_or_else(|| format!("{quoi} : rien n'a été rendu"))
        }
    }
}

struct Objet(IDispatch);
impl Objet {
    fn appeler(&self, nom: &str, genre: DISPATCH_FLAGS, args: &[Arg]) -> Result<Valeur, String> {
        let large: Vec<u16> = nom.encode_utf16().chain(Some(0)).collect();
        let noms = [PCWSTR(large.as_ptr())];
        let mut id = 0i32;
        unsafe { self.0.GetIDsOfNames(&GUID::zeroed(), noms.as_ptr(), 1, LANGUE, &mut id) }.map_err(|e| format!("{nom} : {}", e.message()))?;
        // Windows attend les arguments à l'envers (le dernier d'abord).
        let mut vs: Vec<VARIANT> = args.iter().rev().map(variant).collect();
        let mut nomme = DISPID_PROPERTYPUT;
        let ecriture = genre == DISPATCH_PROPERTYPUT;
        let params = DISPPARAMS {
            rgvarg: vs.as_mut_ptr(),
            rgdispidNamedArgs: if ecriture { &mut nomme } else { std::ptr::null_mut() },
            cArgs: vs.len() as u32,
            cNamedArgs: if ecriture { 1 } else { 0 },
        };
        let mut sortie = Valeur(VARIANT::default());
        let mut exception = EXCEPINFO::default();
        let r = unsafe { self.0.Invoke(id, &GUID::zeroed(), LANGUE, genre, &params, Some(&mut sortie.0), Some(&mut exception), None) };
        for v in vs.iter_mut() {
            unsafe {
                let _ = VariantClear(v);
            }
        }
        match r {
            Ok(()) => Ok(sortie),
            Err(e) => {
                // Le message de Word lui-même (« Ce fichier est protégé par mot de passe »…), s'il y en a un.
                let detail = exception.bstrDescription.to_string();
                Err(if detail.trim().is_empty() { format!("{nom} : {}", e.message()) } else { detail.trim().to_string() })
            }
        }
    }
    fn methode(&self, nom: &str, args: &[Arg]) -> Result<Valeur, String> {
        self.appeler(nom, DISPATCH_METHOD, args)
    }
    fn lire(&self, nom: &str) -> Result<Objet, String> {
        self.appeler(nom, DISPATCH_PROPERTYGET, &[])?.objet(nom)
    }
    fn ecrire(&self, nom: &str, a: Arg) -> Result<(), String> {
        self.appeler(nom, DISPATCH_PROPERTYPUT, &[a]).map(|_| ())
    }
}

/// Démarre Word ou Excel, sans fenêtre.
fn demarrer(programme: &str, nom: &str) -> Result<Objet, String> {
    let clsid = unsafe { CLSIDFromProgID(&HSTRING::from(programme)) }.map_err(|_| format!("{nom} n'est pas installé sur ce poste"))?;
    let d: IDispatch = unsafe { CoCreateInstance(&clsid, None, CLSCTX_LOCAL_SERVER) }.map_err(|e| format!("{nom} n'a pas pu être lancé : {}", e.message()))?;
    Ok(Objet(d))
}

/// Les formats d'enregistrement de Word (WdSaveFormat).
fn format_word(vers: &str) -> Option<i32> {
    match vers {
        "pdf" => Some(17),
        "docx" => Some(16),
        "odt" => Some(23),
        "rtf" => Some(6),
        _ => None,
    }
}

fn par_word(entree: &Path, sortie: &Path, vers: &str) -> Result<(), String> {
    let format = format_word(vers).ok_or("format de sortie inconnu")?;
    let word = demarrer("Word.Application", "Word")?;
    let _ = word.ecrire("Visible", Arg::Oui(false));
    // Aucune boîte de dialogue : une question bloquerait Word, invisible, indéfiniment.
    let _ = word.ecrire("DisplayAlerts", Arg::Entier(0));
    let r = (|| {
        let documents = word.lire("Documents")?;
        let e = entree.display().to_string();
        // Open(FileName, ConfirmConversions, ReadOnly, AddToRecentFiles) : en lecture seule, sans
        // question sur le format, et sans l'ajouter aux documents récents de l'agent.
        let doc = documents.methode("Open", &[Arg::Texte(&e), Arg::Oui(false), Arg::Oui(true), Arg::Oui(false)])?.objet("Open")?;
        let s = sortie.display().to_string();
        let r = doc.methode("SaveAs2", &[Arg::Texte(&s), Arg::Entier(format)]).map(|_| ());
        // Close(SaveChanges = wdDoNotSaveChanges)
        let _ = doc.methode("Close", &[Arg::Entier(0)]);
        r
    })();
    let _ = word.methode("Quit", &[Arg::Entier(0)]);
    r
}

fn par_excel(entree: &Path, sortie: &Path) -> Result<(), String> {
    let excel = demarrer("Excel.Application", "Excel")?;
    let _ = excel.ecrire("Visible", Arg::Oui(false));
    let _ = excel.ecrire("DisplayAlerts", Arg::Oui(false));
    let r = (|| {
        let classeurs = excel.lire("Workbooks")?;
        let e = entree.display().to_string();
        // Open(FileName, UpdateLinks = 0, ReadOnly = vrai) : sans mettre à jour les liens.
        let classeur = classeurs.methode("Open", &[Arg::Texte(&e), Arg::Entier(0), Arg::Oui(true)])?.objet("Open")?;
        let s = sortie.display().to_string();
        // ExportAsFixedFormat(Type = xlTypePDF, Filename)
        let r = classeur.methode("ExportAsFixedFormat", &[Arg::Entier(0), Arg::Texte(&s)]).map(|_| ());
        let _ = classeur.methode("Close", &[Arg::Oui(false)]);
        r
    })();
    let _ = excel.methode("Quit", &[]);
    r
}

/// Convertit `entree` en `sortie` (format `vers`) : un classeur par Excel, le reste par Word.
pub fn convertir(entree: &Path, sortie: &Path, vers: &str) -> Result<(), String> {
    let ext = entree.extension().and_then(|e| e.to_str()).unwrap_or("").to_lowercase();
    unsafe { CoInitializeEx(None, COINIT_APARTMENTTHREADED) }.ok().map_err(|e| format!("Windows refuse le pilotage de Word : {}", e.message()))?;
    let r = if matches!(ext.as_str(), "xlsx" | "xlsm" | "xls" | "ods" | "csv") {
        if vers == "pdf" {
            par_excel(entree, sortie)
        } else {
            Err("un classeur ne se convertit ici qu'en PDF".into())
        }
    } else {
        par_word(entree, sortie, vers)
    };
    unsafe { CoUninitialize() };
    r
}
