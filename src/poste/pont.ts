/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §POSTE-PONT — Le pont entre l'interface et le programme du logiciel du poste (poste/pilotage).
 *
 * Dans le logiciel, Tauri place dans la page un objet « window.__TAURI__ » : sa fonction invoke() appelle
 * une commande du programme (écrite en Rust, §POSTE-PILOTAGE-COEUR) et rend sa réponse. Je passe par cet
 * objet plutôt que par la bibliothèque @tauri-apps/api : une dépendance de moins pour le widget.
 * Hors du logiciel (le widget dans Grist), __POSTE__ vaut false et rien de tout ceci n'est appelé.
 */
import type { ReponsePoste, Verification } from "../lib/poste";

/** Ce que l'interface sait des réglages du poste : les adresses, et la seule présence des clés. */
export interface ReglagesPoste {
  serveur: string;
  document: string;
  cle_grist: boolean;
  cle_albert: boolean;
}

interface Tauri {
  core: { invoke<T>(commande: string, arguments_?: Record<string, unknown>): Promise<T> };
}

/** Vrai dans le logiciel du poste, que la page soit construite pour lui ou non. */
export const dansLeLogiciel = () => Boolean((window as unknown as { __TAURI__?: Tauri }).__TAURI__);

async function invoquer<T>(commande: string, arguments_?: Record<string, unknown>): Promise<T> {
  const tauri = (window as unknown as { __TAURI__?: Tauri }).__TAURI__;
  if (!tauri) throw new Error("Cette fonction n'existe que dans le logiciel Pilotage DPM pour Windows.");
  try {
    return await tauri.core.invoke<T>(commande, arguments_);
  } catch (e) {
    // Le programme renvoie ses erreurs sous forme de texte : on en fait une vraie erreur.
    throw e instanceof Error ? e : new Error(String(e));
  }
}

export const lireReglages = () => invoquer<ReglagesPoste>("reglages");

/** Enregistre ce qui est rempli ; un champ vide ne change rien. */
export const enregistrerReglages = (r: { serveur?: string; document?: string; cle_grist?: string; cle_albert?: string }) =>
  invoquer<ReglagesPoste>("enregistrer_reglages", { r });

export const oublier = (quoi: "grist" | "albert" | "tout") => invoquer<ReglagesPoste>("oublier", { quoi });

export const verifier = (quoi: Verification) => invoquer<ReponsePoste>("verifier", { quoi });
