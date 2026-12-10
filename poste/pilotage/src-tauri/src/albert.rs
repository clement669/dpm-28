// Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
// Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
//
// §POSTE-PILOTAGE-ALBERT — Albert, l'IA de l'État (DINUM), appelé par le programme avec la clé du coffre.
//
// L'API d'Albert suit la forme d'OpenAI : /v1/models (les modèles proposés), /v1/chat/completions (une
// conversation, rendue d'un bloc). Le programme ne fait que porter les messages et rendre la réponse :
// la consigne donnée à Albert et la lecture de sa réponse sont dans l'interface (src/lib/albert.ts).

use crate::coffre;
use crate::grist;
use crate::reseau::Reseau;
use serde::{Deserialize, Serialize};
use std::time::Duration;

pub const ALBERT: &str = "https://albert.api.etalab.gouv.fr";

#[derive(Deserialize, Serialize)]
pub struct Message {
    pub role: String,
    pub content: String,
}

fn cle() -> Result<String, String> {
    coffre::lire(coffre::CLE_ALBERT).ok_or_else(|| "clé Albert manquante : ajoutez-la dans les réglages du poste".to_string())
}

fn refus_albert(statut: u16, corps: &str) -> String {
    match statut {
        401 | 403 => "Albert refuse la clé : vérifiez-la dans les réglages du poste.".into(),
        429 => "Albert reçoit trop de demandes en ce moment : réessayez dans une minute.".into(),
        413 => "Le document est trop long pour Albert.".into(),
        _ => format!("Albert a répondu {statut} : {}", corps.chars().take(300).collect::<String>()),
    }
}

/// Les modèles proposés par Albert, tels qu'il les décrit (identifiant, type…), en JSON.
pub async fn modeles(reseau: &Reseau) -> Result<String, String> {
    let (url, cle) = (format!("{ALBERT}/v1/models"), cle()?);
    let r = grist::envoyer(reseau, &url, |c| c.get(&url).bearer_auth(&cle)).await?;
    let statut = r.status().as_u16();
    let corps = r.text().await.map_err(|e| format!("Erreur réseau : {e}"))?;
    if statut != 200 {
        return Err(refus_albert(statut, &corps));
    }
    Ok(corps)
}

/// Une conversation : rend le texte de la réponse d'Albert.
pub async fn discuter(reseau: &Reseau, modele: &str, messages: Vec<Message>) -> Result<String, String> {
    let (url, cle) = (format!("{ALBERT}/v1/chat/completions"), cle()?);
    let corps = serde_json::json!({ "model": modele, "messages": messages, "temperature": 0.2, "stream": false });
    // Un long document peut demander plus d'une minute à Albert.
    let r = grist::envoyer(reseau, &url, |c| c.post(&url).bearer_auth(&cle).timeout(Duration::from_secs(300)).json(&corps)).await?;
    let statut = r.status().as_u16();
    let texte = r.text().await.map_err(|e| format!("Erreur réseau : {e}"))?;
    if statut != 200 {
        return Err(refus_albert(statut, &texte));
    }
    let v: serde_json::Value = serde_json::from_str(&texte).map_err(|_| "réponse d'Albert illisible".to_string())?;
    v["choices"][0]["message"]["content"]
        .as_str()
        .map(String::from)
        .ok_or_else(|| "Albert n'a rien répondu.".to_string())
}
