/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §STATUT — Version 0.29.1 (lot 19) : le statut que chacun choisit, s'il le veut.
 *
 * Décision du cadrage (lot 19) : un statut choisi par chacun, jamais une présence automatique.
 * L'outil ne déduit rien de l'activité de quiconque (ni « en ligne », ni « vu à 14 h 03 ») : sans
 * statut choisi, rien ne s'affiche. Un statut a une fin, choisie en même temps (dans une heure, ce
 * soir, demain matin…) ; passé ce moment, il disparaît de lui-même, sans que personne n'ait à y
 * penser. Il est rangé dans la colonne Statut de la table Agents, en JSON :
 * { "etat": "reunion", "mot": "Commission jusqu'à midi", "jusqua": 1765000000 }.
 */

export type EtatStatut = "disponible" | "reunion" | "concentration" | "deplacement" | "teletravail" | "absence";

export interface DefStatut {
  id: EtatStatut;
  libelle: string;
  icone: string;
  /** Classe de couleur de la pastille (voir §STYLE-STATUT). */
  couleur: "vert" | "rouge" | "violet" | "orange" | "bleu" | "gris";
  /** Une suggestion de mot, pour aider à l'écrire. */
  exemple: string;
}

export const STATUTS: DefStatut[] = [
  { id: "disponible", libelle: "Disponible", icone: "fr-icon-checkbox-circle-line", couleur: "vert", exemple: "N'hésitez pas à m'appeler" },
  { id: "reunion", libelle: "En réunion", icone: "fr-icon-team-line", couleur: "rouge", exemple: "Commission jusqu'à midi" },
  { id: "concentration", libelle: "Concentration", icone: "fr-icon-headphone-line", couleur: "violet", exemple: "Je boucle la carte scolaire" },
  { id: "deplacement", libelle: "En déplacement", icone: "fr-icon-car-line", couleur: "orange", exemple: "Visite d'école à Lucé" },
  { id: "teletravail", libelle: "Télétravail", icone: "fr-icon-home-4-line", couleur: "bleu", exemple: "Joignable sur mon portable" },
  { id: "absence", libelle: "Absence", icone: "fr-icon-calendar-line", couleur: "gris", exemple: "De retour lundi" },
];

export interface Statut {
  etat: EtatStatut;
  mot: string;
  /** Fin du statut, en secondes ; 0 : jusqu'à ce que je le change. */
  jusqua: number;
}

/** Le statut en cours, ou null (rien choisi, illisible, ou échu). */
export function statutEnCours(brut: string | undefined, maintenant = Date.now() / 1000): (Statut & { def: DefStatut }) | null {
  if (!brut) return null;
  try {
    const s = JSON.parse(brut) as Statut;
    const def = STATUTS.find((x) => x.id === s.etat);
    if (!def || (s.jusqua && s.jusqua <= maintenant)) return null;
    return { etat: s.etat, mot: String(s.mot ?? "").slice(0, 80), jusqua: Number(s.jusqua) || 0, def };
  } catch {
    return null;
  }
}

/** « jusqu'à 14 h 30 », « jusqu'à demain 9 h », « jusqu'à lundi » : la fin, lisible. */
export function finLisible(jusqua: number, maintenant = new Date()): string {
  if (!jusqua) return "";
  const d = new Date(jusqua * 1000);
  const h = `${d.getHours()} h${d.getMinutes() ? ` ${String(d.getMinutes()).padStart(2, "0")}` : ""}`;
  const jour = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const ecart = Math.round((jour(d) - jour(maintenant)) / 86400000);
  if (ecart === 0) return `jusqu'à ${h}`;
  if (ecart === 1) return `jusqu'à demain ${h}`;
  if (ecart < 7) return `jusqu'à ${d.toLocaleDateString("fr-FR", { weekday: "long" })} ${h}`;
  return `jusqu'au ${d.toLocaleDateString("fr-FR", { day: "numeric", month: "long" })}`;
}

/** Le statut en une ligne : « En réunion jusqu'à 14 h · Commission ». */
export function statutLisible(s: Statut & { def: DefStatut }, maintenant = new Date()): string {
  return [s.def.libelle + (s.jusqua ? ` ${finLisible(s.jusqua, maintenant)}` : ""), s.mot].filter(Boolean).join(" · ");
}

/** Le prochain jour ouvré (lundi à vendredi) après d, à l'heure dite. */
function prochainOuvre(d: Date, heure: number): Date {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1, heure);
  while (x.getDay() === 0 || x.getDay() === 6) x.setDate(x.getDate() + 1);
  return x;
}

/** Les fins proposées, selon l'heure qu'il est et l'heure de sortie de la division (en minutes). */
export function finsProposees(maintenant: Date, sortie = 17 * 60): { libelle: string; jusqua: number }[] {
  const s = (d: Date) => Math.floor(d.getTime() / 1000);
  const dans = (min: number) => new Date(maintenant.getTime() + min * 60000);
  const r: { libelle: string; jusqua: number }[] = [
    { libelle: "30 minutes", jusqua: s(dans(30)) },
    { libelle: "1 heure", jusqua: s(dans(60)) },
    { libelle: "2 heures", jusqua: s(dans(120)) },
  ];
  const soir = new Date(maintenant.getFullYear(), maintenant.getMonth(), maintenant.getDate(), Math.floor(sortie / 60), sortie % 60);
  if (soir.getTime() - maintenant.getTime() > 2.5 * 3600000) r.push({ libelle: "Jusqu'à ce soir", jusqua: s(soir) });
  r.push({ libelle: "Jusqu'au prochain jour ouvré", jusqua: s(prochainOuvre(maintenant, 8)) });
  // Fin de semaine : vendredi soir (ou lundi matin, si c'est déjà vendredi soir ou le week-end).
  const vendredi = new Date(maintenant.getFullYear(), maintenant.getMonth(), maintenant.getDate() + ((5 - maintenant.getDay() + 7) % 7), Math.floor(sortie / 60), sortie % 60);
  if (vendredi.getTime() - maintenant.getTime() > 24 * 3600000) r.push({ libelle: "Jusqu'à la fin de la semaine", jusqua: s(vendredi) });
  r.push({ libelle: "Jusqu'à ce que je le change", jusqua: 0 });
  return r;
}
