// Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
// Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
//
// §POSTE-PILOTAGE-BUREAU — Lot C : le logiciel à sa place dans Windows.
//
//   - une icône près de l'horloge (zone de notification) : un clic rouvre la fenêtre, le clic droit
//     propose « Ouvrir », « Rechercher une mise à jour » (puis « Mettre à jour vers … » quand une
//     version attend, §POSTE-MENU-MAJ) et « Quitter » ;
//   - fermer la fenêtre la range près de l'horloge, si l'agent le veut (réglage du poste, oui par défaut) :
//     le logiciel continue de surveiller le document et peut prévenir ;
//   - les notifications de Windows (le petit cadre en bas à droite de l'écran) ;
//   - le lancement à l'ouverture de la session, au choix, fenêtre rangée (argument « --fond »).
// La taille et la place de la fenêtre sont retenues par le module officiel « window-state » (main.rs).

use std::sync::atomic::{AtomicBool, Ordering};
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Emitter, Manager, Runtime, WindowEvent};
use tauri_plugin_autostart::ManagerExt;
use tauri_plugin_notification::NotificationExt;

/// Ce que l'interface a réglé : ranger la fenêtre à la fermeture, et prévenir la première fois.
pub struct Fond {
    pub actif: AtomicBool,
    pub prevenir: AtomicBool,
}

impl Default for Fond {
    fn default() -> Self {
        Fond { actif: AtomicBool::new(true), prevenir: AtomicBool::new(false) }
    }
}

/// Rouvre la fenêtre et lui donne la main.
pub fn montrer<R: Runtime>(app: &AppHandle<R>) {
    if let Some(f) = app.get_webview_window("main") {
        let _ = f.unminimize();
        let _ = f.show();
        let _ = f.set_focus();
    }
}

/// Le menu de l'icône ; avec une version en attente, « Mettre à jour vers … » s'y ajoute.
fn menu_icone<R: Runtime>(app: &AppHandle<R>, version: Option<&str>) -> tauri::Result<Menu<R>> {
    let ouvrir = MenuItem::with_id(app, "ouvrir", "Ouvrir Pilotage DPM", true, None::<&str>)?;
    let chercher = MenuItem::with_id(app, "maj-verifier", "Rechercher une mise à jour", true, None::<&str>)?;
    let quitter = MenuItem::with_id(app, "quitter", "Quitter Pilotage DPM", true, None::<&str>)?;
    let trait_ = PredefinedMenuItem::separator(app)?;
    let trait2 = PredefinedMenuItem::separator(app)?;
    match version {
        Some(v) => {
            let installer = MenuItem::with_id(app, "maj-installer", format!("Mettre à jour vers la version {v}"), true, None::<&str>)?;
            Menu::with_items(app, &[&ouvrir, &trait_, &installer, &chercher, &trait2, &quitter])
        }
        None => Menu::with_items(app, &[&ouvrir, &trait_, &chercher, &trait2, &quitter]),
    }
}

/// L'icône près de l'horloge, et son menu.
pub fn installer_icone<R: Runtime>(app: &AppHandle<R>) -> tauri::Result<()> {
    let menu = menu_icone(app, None)?;
    let mut icone = TrayIconBuilder::with_id("pilotage-dpm")
        .tooltip("Pilotage DPM")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, e| match e.id.as_ref() {
            "ouvrir" => montrer(app),
            "quitter" => app.exit(0),
            // 0.55.3 (§POSTE-MENU-MAJ) : l'interface fait la recherche ou l'installation (toast, écran
            // d'installation), comme depuis le bouton de l'en-tête.
            quoi @ ("maj-verifier" | "maj-installer") => {
                montrer(app);
                let _ = app.emit("poste-menu-maj", if quoi == "maj-verifier" { "verifier" } else { "installer" });
            }
            _ => {}
        })
        .on_tray_icon_event(|icone, e| {
            if let TrayIconEvent::Click { button: MouseButton::Left, button_state: MouseButtonState::Up, .. } = e {
                montrer(icone.app_handle());
            }
        });
    if let Some(i) = app.default_window_icon() {
        icone = icone.icon(i.clone());
    }
    icone.build(app)?;
    Ok(())
}

/// Fermer la fenêtre : la ranger près de l'horloge plutôt que quitter, si l'agent l'a choisi.
pub fn surveiller_fermeture<R: Runtime>(fenetre: &tauri::Window<R>, e: &WindowEvent) {
    if let WindowEvent::CloseRequested { api, .. } = e {
        // Lot F (§POSTE-PILOTAGE-FENETRES) : une fenêtre secondaire se ferme pour de bon.
        if !crate::fenetres::est_principale(fenetre) {
            return;
        }
        let app = fenetre.app_handle();
        let fond = app.state::<Fond>();
        if !fond.actif.load(Ordering::Relaxed) {
            crate::fenetres::fermer_les_autres(app);
            return;
        }
        api.prevent_close();
        let _ = fenetre.hide();
        // La première fois seulement (l'interface s'en souvient) : dire où est passé le logiciel.
        if fond.prevenir.swap(false, Ordering::Relaxed) {
            let _ = app
                .notification()
                .builder()
                .title("Pilotage DPM reste près de l'horloge")
                .body("Il continue de vous prévenir. Un clic sur son icône le rouvre ; clic droit, « Quitter », pour le fermer.")
                .show();
            let _ = app.emit("fond-prevenu", ());
        }
    }
}

/// Le réglage de la fermeture, envoyé par l'interface au démarrage et à chaque changement.
#[tauri::command]
pub fn regler_fond(actif: bool, prevenir: bool, fond: tauri::State<'_, Fond>) {
    fond.actif.store(actif, Ordering::Relaxed);
    fond.prevenir.store(prevenir, Ordering::Relaxed);
}

/// Une notification de Windows.
#[tauri::command]
pub fn notifier(app: AppHandle, titre: String, corps: String) -> Result<(), String> {
    app.notification().builder().title(titre).body(corps).show().map_err(|e| e.to_string())
}

/// Le lancement à l'ouverture de la session : où en est-il ?
#[tauri::command]
pub fn demarrage_auto(app: AppHandle) -> bool {
    app.autolaunch().is_enabled().unwrap_or(false)
}

/// Le lancement à l'ouverture de la session : l'activer ou le retirer.
#[tauri::command]
pub fn regler_demarrage_auto(app: AppHandle, actif: bool) -> Result<bool, String> {
    let a = app.autolaunch();
    if actif { a.enable() } else { a.disable() }.map_err(|e| e.to_string())?;
    Ok(a.is_enabled().unwrap_or(false))
}

/// §POSTE-MENU-MAJ — L'interface dit si une version attend : le menu de l'icône et son infobulle suivent.
#[tauri::command]
pub fn regler_menu_maj(app: AppHandle, version: Option<String>) -> Result<(), String> {
    let menu = menu_icone(&app, version.as_deref()).map_err(|e| e.to_string())?;
    if let Some(icone) = app.tray_by_id("pilotage-dpm") {
        icone.set_menu(Some(menu)).map_err(|e| e.to_string())?;
        let bulle = match &version {
            Some(v) => format!("Pilotage DPM · version {v} disponible"),
            None => "Pilotage DPM".to_string(),
        };
        icone.set_tooltip(Some(bulle)).map_err(|e| e.to_string())?;
    }
    Ok(())
}
