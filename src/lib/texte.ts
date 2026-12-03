/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §TEXTE-OUTILS — Petits outils de texte : liens cliquables dans un message, libellé d'un jour (« hier », « lundi »…).
 */
/** Découpe un message en morceaux de texte et en liens cliquables (adresses http et https). */
export type Morceau = { texte: string } | { lien: string };

export function decouperLiens(message: string): Morceau[] {
  const morceaux: Morceau[] = [];
  const motif = /https?:\/\/[^\s<>"]+[^\s<>".,;:!?)\]']/g;
  let debut = 0;
  for (const m of message.matchAll(motif)) {
    if (m.index! > debut) morceaux.push({ texte: message.slice(debut, m.index) });
    morceaux.push({ lien: m[0] });
    debut = m.index! + m[0].length;
  }
  if (debut < message.length) morceaux.push({ texte: message.slice(debut) });
  return morceaux;
}

const JOURS = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];
const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];

/** Séparateur de jour dans une discussion : « Aujourd'hui », « Hier », « lundi 30 novembre ». */
export function libelleJour(secondes: number, maintenant = new Date()): string {
  const d = new Date(secondes * 1000);
  const debut = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const ecart = Math.round((debut(maintenant) - debut(d)) / 86400000);
  if (ecart === 0) return "Aujourd'hui";
  if (ecart === 1) return "Hier";
  const annee = d.getFullYear() !== maintenant.getFullYear() ? ` ${d.getFullYear()}` : "";
  return `${JOURS[d.getDay()]} ${d.getDate()} ${MOIS[d.getMonth()]}${annee}`;
}
