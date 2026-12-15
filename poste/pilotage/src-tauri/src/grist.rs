// Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
// Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
//
// §POSTE-PILOTAGE-GRIST — Grist par la clé API : l'équivalent, côté programme, de ce que fait le widget
// par les messages de Grist (lire une table, appliquer des actions, les pièces jointes, le téléchargement).
//
// L'interface ne donne qu'un chemin relatif au document (« tables/Dossiers/data », « apply », « sql »,
// « attachments/12/download »…). Le programme y ajoute le serveur et le document enregistrés, et la clé :
// la clé ne peut donc partir que vers ce document-là.

use crate::coffre;
use crate::reseau::{self, Reseau};

/// Les chemins que l'interface a le droit de demander, sous /api/docs/<document>/.
const DEBUTS_PERMIS: &[&str] = &["tables", "apply", "sql", "attachments", "download"];

/// Vérifie un chemin relatif au document : pas de retour en arrière, pas d'adresse complète.
pub fn chemin_permis(chemin: &str) -> Result<(), String> {
    let premier = chemin.split(['/', '?']).next().unwrap_or("");
    // Passe qualité (0.14.21) : « %2e%2e » vaut « .. » pour l'analyseur d'adresses (norme WHATWG), et « \ » vaut
    // « / » : sans ces deux refus, un chemin pouvait remonter hors du document malgré la vérification.
    let bas = chemin.to_ascii_lowercase();
    if chemin.contains("..") || bas.contains("%2e") || chemin.contains('\\') || chemin.contains("://") || chemin.starts_with('/') || !DEBUTS_PERMIS.contains(&premier) {
        return Err(format!("chemin refusé : {chemin}"));
    }
    Ok(())
}

/// L'adresse complète d'un chemin du document, et la clé ; ou ce qui manque dans les réglages.
pub fn adresse(chemin: &str) -> Result<(String, String), String> {
    chemin_permis(chemin)?;
    let serveur = coffre::lire(coffre::SERVEUR).ok_or("adresse du document manquante : ouvrez les réglages du poste")?;
    let document = coffre::lire(coffre::DOCUMENT).ok_or("adresse du document manquante : ouvrez les réglages du poste")?;
    let cle = coffre::lire(coffre::CLE_GRIST).ok_or("clé Grist manquante : ouvrez les réglages du poste")?;
    Ok((format!("{serveur}/api/docs/{document}/{chemin}"), cle))
}

/// Une requête vers Grist, déjà prête (méthode, corps), envoyée par le chemin de Windows.
/// Une erreur réseau commence par « Erreur réseau » : l'interface la reconnaît et garde alors les
/// modifications pour plus tard (§DONNEES-HORS-LIGNE), au lieu de les dire refusées.
pub async fn envoyer(reseau: &Reseau, url: &str, preparer: impl FnOnce(&reqwest::Client) -> reqwest::RequestBuilder) -> Result<reqwest::Response, String> {
    let (client, _) = reseau.client(url).await?;
    match preparer(&client).send().await {
        Ok(r) => Ok(r),
        Err(e) => {
            reseau.oublier(url);
            Err(format!("Erreur réseau : {}", reseau::message(&e)))
        }
    }
}

/// Le message d'un refus de Grist : son champ « error » s'il y en a un, sinon le code.
pub async fn refus(r: reqwest::Response) -> String {
    let statut = r.status().as_u16();
    let corps = r.text().await.unwrap_or_default();
    let detail = serde_json::from_str::<serde_json::Value>(&corps)
        .ok()
        .and_then(|v| v.get("error").and_then(|e| e.as_str()).map(String::from))
        .unwrap_or_else(|| corps.chars().take(300).collect());
    if detail.trim().is_empty() {
        format!("Grist a répondu {statut}.")
    } else {
        format!("Grist a répondu {statut} : {detail}")
    }
}

/// Le nom de fichier d'un en-tête Content-Disposition (forme « filename*=UTF-8''… » d'abord).
pub fn nom_du_fichier(entete: &str) -> Option<String> {
    for morceau in entete.split(';').map(str::trim) {
        if let Some(v) = morceau.strip_prefix("filename*=") {
            let v = v.splitn(3, '\'').nth(2).unwrap_or(v);
            if let Some(n) = decoder_pourcent(v) {
                return Some(n);
            }
        }
    }
    entete
        .split(';')
        .map(str::trim)
        .find_map(|m| m.strip_prefix("filename="))
        .map(|v| v.trim_matches('"').to_string())
        .and_then(|n| decoder_pourcent(&n).or(Some(n)))
}

fn decoder_pourcent(s: &str) -> Option<String> {
    let mut octets = Vec::with_capacity(s.len());
    let b = s.as_bytes();
    let mut i = 0;
    while i < b.len() {
        if b[i] == b'%' && i + 2 < b.len() {
            let h = std::str::from_utf8(&b[i + 1..i + 3]).ok()?;
            octets.push(u8::from_str_radix(h, 16).ok()?);
            i += 3;
        } else {
            octets.push(b[i]);
            i += 1;
        }
    }
    String::from_utf8(octets).ok()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn chemins() {
        assert!(chemin_permis("tables/Dossiers/data").is_ok());
        assert!(chemin_permis("attachments/3/download").is_ok());
        assert!(chemin_permis("download/xlsx").is_ok());
        assert!(chemin_permis("sql").is_ok());
        assert!(chemin_permis("../../orgs").is_err());
        assert!(chemin_permis("https://ailleurs.fr/x").is_err());
        assert!(chemin_permis("/tables").is_err());
        assert!(chemin_permis("remove").is_err());
        assert!(chemin_permis("tables/%2e%2e/%2E%2E/orgs").is_err());
        assert!(chemin_permis("tables\\..\\x").is_err());
        assert!(chemin_permis("tables/Dossiers/data?filter=%7B%7D").is_ok());
    }

    #[test]
    fn noms() {
        assert_eq!(nom_du_fichier("attachment; filename=\"Pilotage DPM.grist\"").as_deref(), Some("Pilotage DPM.grist"));
        assert_eq!(nom_du_fichier("attachment; filename=\"x\"; filename*=UTF-8''Note%20%C3%A9t%C3%A9.pdf").as_deref(), Some("Note été.pdf"));
        assert_eq!(nom_du_fichier("attachment; filename=\"Note%20au%20DASEN.pdf\"").as_deref(), Some("Note au DASEN.pdf"));
        assert_eq!(nom_du_fichier("inline").as_deref(), None);
    }
}
