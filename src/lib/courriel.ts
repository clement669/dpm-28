/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §COURRIEL-PREPARER — Lot 13 : « Envoyer par courriel ».
 *
 * L'outil prépare l'objet et le texte, puis ouvre la messagerie de l'agent par un lien mailto: ;
 * rien ne part sans que la personne ait relu et cliqué elle-même sur « Envoyer ». Je n'ai pas voulu
 * d'un outil qui parle à la place des gens. Limite à connaître : au-delà d'environ 1 900 caractères,
 * certains navigateurs tronquent les liens mailto ; l'écran propose alors de copier le texte.
 */
import { Dossier, Evenement, Jalon, Tache } from "../donnees/modele";
import { Agent, nomAgent } from "./agents";
import { texteJour } from "./conges";
import { estClos } from "./referentiels";
import { nomOutil } from "./marque";

/** Au-delà, certaines messageries (Outlook notamment) coupent le message ou refusent de l'ouvrir. */
export const LONGUEUR_MAX_MAILTO = 1900;

export interface Courriel {
  objet: string;
  corps: string;
}

/** Lien mailto: (adresses lisibles, objet et texte encodés, retours à la ligne Windows). */
export function lienMailto(destinataires: string[], c: Courriel): string {
  const a = destinataires.map((x) => encodeURIComponent(x.trim()).replace(/%40/g, "@")).join(",");
  const corps = c.corps.replace(/\r?\n/g, "\r\n");
  return `mailto:${a}?subject=${encodeURIComponent(c.objet)}&body=${encodeURIComponent(corps)}`;
}

const ADRESSE = /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/;

/** « a@b.fr; c@d.fr » → adresses valides et morceaux non reconnus. */
export function lireAdresses(texte: string): { valides: string[]; invalides: string[] } {
  const morceaux = texte.split(/[\s,;]+/).map((x) => x.trim()).filter(Boolean);
  return { valides: morceaux.filter((x) => ADRESSE.test(x)), invalides: morceaux.filter((x) => !ADRESSE.test(x)) };
}

/** « mardi 9 décembre », avec l'année si ce n'est pas celle d'aujourd'hui. */
export function dateLongue(j: number, jour: number): string {
  const annee = new Date(j * 1000).getUTCFullYear();
  return `${texteJour(j)}${annee !== new Date(jour * 1000).getUTCFullYear() ? ` ${annee}` : ""}`;
}

const signature = (moi: Agent | undefined) => (nomAgent(moi) ? `\n\nCordialement,\n${nomAgent(moi)}` : "\n\nCordialement,");

/** Point d'étape d'un dossier : avancement, personnes, échéance, prochaines étapes. */
export function courrielDossier(
  d: Dossier,
  x: { agents: Agent[]; taches: Tache[]; jalons: Jalon[]; moi?: Agent; jour: number },
): Courriel {
  const nom = (id: number) => nomAgent(x.agents.find((a) => a.id === id));
  const appui = d.contributeurs.map(nom).filter(Boolean);
  const lignes = [`- Avancement : ${d.avancement || "non renseigné"}`];
  if (d.meteo && !estClos(d.avancement)) lignes.push(`- Météo : ${d.meteo.toLowerCase()}`);
  if (nom(d.responsable)) lignes.push(`- Responsable : ${nom(d.responsable)}${appui.length ? ` (en appui : ${appui.join(", ")})` : ""}`);
  if (d.echeance) lignes.push(`- Échéance : ${dateLongue(d.echeance, x.jour)}`);

  const taches = x.taches
    .filter((t) => t.dossier === d.id && !estClos(t.avancement))
    .sort((a, b) => (a.echeance ?? Infinity) - (b.echeance ?? Infinity) || a.ordre - b.ordre)
    .slice(0, 5)
    .map((t) => `- ${t.titre}${nom(t.responsable) ? ` (${nom(t.responsable)})` : ""}${t.echeance ? `, pour le ${dateLongue(t.echeance, x.jour)}` : ""}`);
  const jalons = x.jalons
    .filter((j) => j.dossier === d.id && j.date !== null && j.date >= x.jour)
    .sort((a, b) => a.date! - b.date!)
    .slice(0, 3)
    .map((j) => `- Jalon : ${j.titre}, le ${dateLongue(j.date!, x.jour)}`);
  const etapes = [...taches, ...jalons];

  const corps =
    `Bonjour,\n\nVoici où en est le dossier « ${d.titre} » :\n${lignes.join("\n")}` +
    (etapes.length ? `\n\nProchaines étapes :\n${etapes.join("\n")}` : "") +
    `\n\nLe dossier complet est dans l'outil ${nomOutil()} (Mes dossiers › ${d.titre}).` +
    signature(x.moi);
  return { objet: `Dossier « ${d.titre} »`, corps };
}

/** Invitation : quand, où, lien de visio, précisions. */
export function courrielEvenement(e: Evenement, quand: string, x: { moi?: Agent }): Courriel {
  const lignes = [`- Quand : ${quand}`];
  if (e.lieu) lignes.push(`- Où : ${e.lieu}`);
  if (e.lienVisio) lignes.push(`- Lien de la visio : ${e.lienVisio}`);
  const corps = `Bonjour,\n\n« ${e.titre} » :\n${lignes.join("\n")}` + (e.description ? `\n\n${e.description}` : "") + signature(x.moi);
  return { objet: `${e.titre} – ${quand}`, corps };
}
