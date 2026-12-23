// Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
// Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
//
// §POSTE-PILOTAGE-COFFRE — Le coffre : les réglages du poste, rangés dans le Gestionnaire d'identification
// de Windows (Panneau de configuration > Gestionnaire d'identification > Informations d'identification
// Windows, entrées « Pilotage DPM »).
//
// Windows chiffre ce coffre avec la session de l'agent : une autre session du même poste n'y a pas accès,
// et aucun fichier en clair n'est écrit sur le disque. Les clés n'en sortent que pour partir vers Grist ou
// Albert, dans le programme lui-même : l'interface (la page web du logiciel) ne les voit jamais, elle sait
// seulement si elles sont là.

use keyring::Entry;

const SERVICE: &str = "Pilotage DPM";

/// Les noms des entrées du coffre.
pub const SERVEUR: &str = "serveur-grist";
pub const DOCUMENT: &str = "document-grist";
pub const CLE_GRIST: &str = "cle-grist";
pub const CLE_ALBERT: &str = "cle-albert";
// La boîte mail (§POSTE-BOITE-MAIL-COMPTES) : la liste des comptes ; chacun a ensuite ses deux entrées.
pub const MAIL_COMPTES: &str = "mail-comptes";
// Le compte unique de l'essai (0.102.0), repris puis effacé.
pub const MAIL_HOTE: &str = "mail-serveur";
pub const MAIL_PORT: &str = "mail-port";
pub const MAIL_IDENTIFIANT: &str = "mail-identifiant";
pub const MAIL_MOT_DE_PASSE: &str = "mail-mot-de-passe";
pub const MAIL_ENVOI_HOTE: &str = "mail-envoi-serveur";
pub const MAIL_ENVOI_PORT: &str = "mail-envoi-port";
pub const MAIL_ANCIEN: &[&str] = &[MAIL_MOT_DE_PASSE, MAIL_HOTE, MAIL_PORT, MAIL_IDENTIFIANT, MAIL_ENVOI_HOTE, MAIL_ENVOI_PORT];

fn entree(nom: &str) -> Result<Entry, String> {
    Entry::new(SERVICE, nom).map_err(|e| format!("coffre de Windows inaccessible : {e}"))
}

/// La valeur rangée sous ce nom, s'il y en a une.
pub fn lire(nom: &str) -> Option<String> {
    entree(nom).ok()?.get_password().ok().filter(|v| !v.is_empty())
}

pub fn ecrire(nom: &str, valeur: &str) -> Result<(), String> {
    entree(nom)?.set_password(valeur).map_err(|e| format!("le coffre de Windows a refusé l'enregistrement : {e}"))
}

/// Efface une entrée ; une entrée déjà absente n'est pas une erreur.
pub fn effacer(nom: &str) -> Result<(), String> {
    match entree(nom)?.delete_credential() {
        Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
        Err(e) => Err(format!("le coffre de Windows a refusé l'effacement : {e}")),
    }
}
