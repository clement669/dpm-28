// Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
// Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
//
// §POSTE-PILOTAGE-FENETRES — Lot F : plusieurs fenêtres.
//
// La fenêtre « main » reste la principale : elle seule se range près de l'horloge, cherche les mises à
// jour, envoie les notifications de Windows et surveille les fichiers liés (l'interface le sait par
// l'étiquette de sa fenêtre, §POSTE-FENETRES). Les autres, « fenetre-1 », « fenetre-2 »…, montrent
// une page de l'outil (un dossier, un document…) à côté de la principale ; elles se ferment pour de bon.
// Leur taille et leur place sont retenues comme celles de la principale (module window-state).

use std::sync::atomic::{AtomicU32, Ordering};
use tauri::{AppHandle, Manager, Runtime, WebviewUrl, WebviewWindowBuilder};

static NUMERO: AtomicU32 = AtomicU32::new(1);

/// Une adresse de l'outil (« #/dossiers/12 ») : rien d'autre ne peut être ouvert ainsi.
fn adresse_valide(a: &str) -> bool {
    a.starts_with("#/") && a.len() < 300 && a.chars().all(|c| c.is_ascii_alphanumeric() || "#/-_=&?.%".contains(c))
}

/// Ouvre une page de l'outil dans une nouvelle fenêtre. Asynchrone : sous Windows, créer une fenêtre
/// depuis une commande synchrone bloque le programme (documentation de Tauri).
#[tauri::command]
pub async fn ouvrir_fenetre(app: AppHandle, adresse: String, titre: String) -> Result<(), String> {
    if !adresse_valide(&adresse) {
        return Err(format!("adresse refusée : {adresse}"));
    }
    // Une fenêtre déjà ouverte sur la même page reprend simplement la main.
    for f in app.webview_windows().values() {
        if f.label() != "main" {
            if let Ok(u) = f.url() {
                if u.fragment().map(|x| format!("#{x}")) == Some(adresse.clone()) {
                    let _ = f.unminimize();
                    let _ = f.set_focus();
                    return Ok(());
                }
            }
        }
    }
    let etiquette = format!("fenetre-{}", NUMERO.fetch_add(1, Ordering::Relaxed));
    // La page s'ouvre sur l'adresse voulue avant tout affichage (le texte est passé en JSON, donc échappé).
    let script = format!(
        "if (!location.hash || location.hash === '#/') history.replaceState(null, '', {});",
        serde_json::to_string(&adresse).map_err(|e| e.to_string())?
    );
    let titre = titre.trim();
    let titre = if titre.is_empty() { "Pilotage DPM".to_string() } else { format!("{} · Pilotage DPM", titre.chars().take(80).collect::<String>()) };
    WebviewWindowBuilder::new(&app, &etiquette, WebviewUrl::App("index.html".into()))
        .title(titre)
        .inner_size(1180.0, 820.0)
        .min_inner_size(800.0, 600.0)
        .disable_drag_drop_handler()
        .initialization_script(&script)
        .build()
        .map_err(|e| e.to_string())?;
    Ok(())
}

/// La principale fermée pour de bon (sans rangement près de l'horloge) : les autres fenêtres la suivent,
/// sans quoi le logiciel resterait ouvert sans sa fenêtre principale.
pub fn fermer_les_autres<R: Runtime>(app: &AppHandle<R>) {
    for (etiquette, f) in app.webview_windows() {
        if etiquette != "main" {
            let _ = f.close();
        }
    }
}

/// Seule la principale se range près de l'horloge ; les autres se ferment comme une fenêtre ordinaire.
pub fn est_principale<R: Runtime>(fenetre: &tauri::Window<R>) -> bool {
    fenetre.label() == "main"
}

#[cfg(test)]
mod tests {
    use super::adresse_valide;

    #[test]
    fn adresses() {
        assert!(adresse_valide("#/dossiers/12"));
        assert!(adresse_valide("#/documents/6"));
        assert!(!adresse_valide("https://exemple.fr"));
        assert!(!adresse_valide("#/x'); alert(1)//"));
        assert!(!adresse_valide("javascript:alert(1)"));
    }
}
