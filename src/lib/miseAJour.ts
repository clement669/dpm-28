/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §MISE-A-JOUR — Les mises à jour du widget.
 *
 * Une application installée, surtout sur iPhone, peut garder longtemps l'ancienne version en
 * mémoire. On compare donc la version chargée à celle publiée en ligne (fichier version.json, jamais
 * mis en cache), et l'on propose de recharger. Voir aussi le lanceur d'index.html, qui fait de même
 * dès l'ouverture.
 */
export interface VersionEnLigne {
  version: string;
  commit: string;
  date: string;
}

/** Une nouvelle version est-elle en ligne ? (Jamais en développement local.) */
export function estPlusRecente(enLigne: VersionEnLigne | null, commitCharge: string): boolean {
  if (!enLigne || !enLigne.commit || commitCharge === "local") return false;
  return enLigne.commit !== commitCharge;
}

export async function lireVersionEnLigne(): Promise<VersionEnLigne | null> {
  try {
    const r = await fetch(`./version.json?t=${Date.now()}`, { cache: "no-store" });
    if (!r.ok) return null;
    const v = await r.json();
    return typeof v?.commit === "string" ? (v as VersionEnLigne) : null;
  } catch {
    return null;
  }
}

/**
 * Recharge le widget en contournant le cache : on force d'abord le navigateur à reprendre la page
 * sur le serveur, puis on recharge. Les fichiers de code ont un nom qui change à chaque version :
 * la nouvelle page les fait donc télécharger.
 */
export async function rechargerWidget(): Promise<void> {
  try {
    await fetch(`./index.html?t=${Date.now()}`, { cache: "reload" });
    await fetch("./", { cache: "reload" });
  } catch {
    /* hors ligne : on recharge quand même */
  }
  window.location.reload();
}

/**
 * Recharge toute la page Grist (pas seulement le widget). Le widget est affiché dans un cadre :
 * il ne peut que demander à la page d'aller à une adresse connue (celle de l'application,
 * enregistrée par l'administrateur). Renvoie false si le navigateur refuse.
 */
export function rechargerPage(adresse: string | null): boolean {
  if (!adresse) return false;
  try {
    window.top!.location.href = adresse;
    return true;
  } catch {
    return false;
  }
}
