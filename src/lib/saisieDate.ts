/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §SAISIE-DATE-LECTURE — Version 0.90.0 : ce que comprend le champ de date à la française
 * (src/components/SaisieDate.tsx, §SAISIE-DATE-CHAMP), sans rien d'autre que du calcul.
 *
 * Toutes les dates sont des chaînes « AAAA-MM-JJ » calculées en temps universel (comme §BOITE-DELAIS) :
 * aucun changement d'heure ne peut décaler un jour. On affiche toujours jj/mm/aaaa, quel que soit le
 * poste ; on comprend aussi ce qu'une personne écrit naturellement : « 18/12 », « vendredi »,
 * « dans 2 semaines », « fin janvier », « J-15 ».
 */
import { ajouterJours, enVacances, estWeekEnd, ferie, jourDeLaSemaine } from "./delais";
import type { Vacances } from "./moments";

export const MOIS_LONGS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
export const JOURS_LONGS = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];

const deux = (n: number) => String(n).padStart(2, "0");
const isoDe = (a: number, m: number, j: number) => `${a}-${deux(m)}-${deux(j)}`;
const sansAccents = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "");

/** « 2026-12-18 » existe-t-il vraiment (pas de 31 avril) ? */
export function isoValide(iso: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return false;
  const [a, mo, j] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const d = new Date(Date.UTC(a, mo - 1, j));
  return d.getUTCFullYear() === a && d.getUTCMonth() === mo - 1 && d.getUTCDate() === j;
}

/** « 2026-12-18 » → « 18/12/2026 » (vide si la date est vide ou invalide). */
export function formaterDate(iso: string): string {
  return isoValide(iso) ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : "";
}

/** « 2026-12-18 » → « vendredi 18 décembre 2026 ». */
export function dateEnToutesLettres(iso: string, avecAnnee = true): string {
  if (!isoValide(iso)) return "";
  const j = Number(iso.slice(8, 10));
  return `${JOURS_LONGS[jourDeLaSemaine(iso)]} ${j === 1 ? "1er" : j} ${MOIS_LONGS[Number(iso.slice(5, 7)) - 1]}${avecAnnee ? ` ${iso.slice(0, 4)}` : ""}`;
}

/** Le dernier jour d'un mois (1 à 12). */
const dernierJour = (a: number, m: number) => new Date(Date.UTC(a, m, 0)).getUTCDate();

/** Le jour ouvré le plus proche en remontant (ou en avançant), fériés et week-ends exclus. */
export function jourOuvre(iso: string, sens: -1 | 1 = -1, ferme?: (iso: string) => string | null): string {
  let d = iso;
  for (let i = 0; i < 40 && (estWeekEnd(d) || ferie(d) || ferme?.(d)); i++) d = ajouterJours(d, sens);
  return d;
}

/** Sans année : celle qui rend la date à venir (on tolère deux mois dans le passé, pour une date récente). */
function anneeProbable(m: number, j: number, aujourdhui: string): number {
  const a = Number(aujourdhui.slice(0, 4));
  const iso = isoDe(a, m, j);
  return iso >= ajouterJours(aujourdhui, -60) ? a : a + 1;
}

const NOMBRES: Record<string, number> = { un: 1, une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7, huit: 8, neuf: 9, dix: 10, onze: 11, douze: 12, quinze: 15, vingt: 20, trente: 30 };
const nombre = (s: string) => (/^\d+$/.test(s) ? Number(s) : NOMBRES[s]);

/** « déc », « decembre », « 12 » → 12 ; inconnu → 0. */
function moisDe(s: string): number {
  if (/^\d{1,2}$/.test(s)) return Number(s);
  const t = sansAccents(s).replace(/\.$/, "");
  if (t.length < 3) return 0;
  // « juin » et « juillet » commencent pareil : on exige 4 lettres pour eux.
  if (t.startsWith("jui")) return t.startsWith("juin") ? 6 : t.startsWith("juil") ? 7 : 0;
  const i = MOIS_LONGS.findIndex((x) => sansAccents(x).startsWith(t) || t.startsWith(sansAccents(x)));
  return i + 1;
}

function joursDe(s: string): number {
  const t = sansAccents(s).replace(/\.$/, "");
  if (t.length < 3) return -1;
  return JOURS_LONGS.findIndex((x) => x.startsWith(t) || t.startsWith(x));
}

const MOIS_RE = "(janv(?:ier)?|f[ée]v(?:rier)?|mars|avr(?:il)?|mai|juin|juil(?:let)?|ao[uû]t?|sept?(?:embre)?|oct(?:obre)?|nov(?:embre)?|d[ée]c(?:embre)?)\\.?";

/**
 * Ce que la personne a tapé → « AAAA-MM-JJ », ou null si l'on ne comprend pas. Chaîne vide → "".
 * `aujourdhui` est la date du jour (AAAA-MM-JJ, heure de Paris : voir jourLocalIso).
 */
export function lireDate(texte: string, aujourdhui: string): string | null {
  const t = sansAccents(texte.toLowerCase()).replace(/[’']/g, "'").replace(/\s+/g, " ").trim();
  if (!t) return "";
  const valide = (a: number, m: number, j: number) => {
    const iso = isoDe(a, m, j);
    return isoValide(iso) ? iso : null;
  };
  const annee = (s: string | undefined, m: number, j: number) => (s ? (s.length === 2 ? 2000 + Number(s) : Number(s)) : anneeProbable(m, j, aujourdhui));

  // Mots du quotidien.
  if (/^(auj(ourd'?hui)?|ajd|ce jour)$/.test(t)) return aujourdhui;
  if (t === "demain") return ajouterJours(aujourdhui, 1);
  if (/^apres[- ]?demain$/.test(t)) return ajouterJours(aujourdhui, 2);
  if (t === "hier") return ajouterJours(aujourdhui, -1);
  if (/^avant[- ]?hier$/.test(t)) return ajouterJours(aujourdhui, -2);

  // J+3, J-15, +10, -2 (en jours).
  let m = /^(?:j ?)?([+-]) ?(\d{1,3})$/.exec(t);
  if (m && (t.startsWith("j") || t.startsWith("+") || t.startsWith("-"))) return ajouterJours(aujourdhui, (m[1] === "-" ? -1 : 1) * Number(m[2]));

  // « dans 2 semaines », « dans quinze jours », « dans un mois », « il y a 3 jours ».
  m = /^(dans|il y a) (\d{1,3}|\p{L}+) (j|jours?|sem(?:aines?)?|mois|ans?|annees?)$/u.exec(t);
  if (m) {
    const n = nombre(m[2]);
    if (n === undefined) return null;
    const s = m[1] === "dans" ? 1 : -1;
    if (m[3].startsWith("j")) return ajouterJours(aujourdhui, s * n);
    if (m[3].startsWith("sem")) return ajouterJours(aujourdhui, s * 7 * n);
    return ajouterMoisIso(aujourdhui, s * (m[3] === "mois" ? n : 12 * n));
  }

  // « fin du mois », « fin de semaine », « fin d'année ».
  if (/^fin (du |de )?mois$/.test(t)) {
    const [a, mo] = aujourdhui.split("-").map(Number);
    return jourOuvre(isoDe(a, mo, dernierJour(a, mo)));
  }
  if (/^fin (de (la )?)?semaine$/.test(t)) return ajouterJours(aujourdhui, (5 - jourDeLaSemaine(aujourdhui) + 7) % 7);
  if (/^fin (d'|de l')?annee$/.test(t)) return jourOuvre(`${aujourdhui.slice(0, 4)}-12-31`);

  // « début mars », « mi-avril », « fin janvier » (+ année facultative).
  m = new RegExp(`^(debut|mi|fin)[- ](?:de |d')?${MOIS_RE}(?: (\\d{4}))?$`).exec(t);
  if (m) {
    const mo = moisDe(m[2]);
    if (!mo) return null;
    const j = m[1] === "debut" ? 1 : m[1] === "mi" ? 15 : 28;
    const a = m[3] ? Number(m[3]) : anneeProbable(mo, j, aujourdhui);
    if (m[1] === "fin") return jourOuvre(isoDe(a, mo, dernierJour(a, mo)));
    return jourOuvre(isoDe(a, mo, j), 1);
  }

  // « vendredi », « ven. », « lundi prochain », « mardi en huit ».
  m = /^(\p{L}+)\.?(?: (prochain|en huit))?$/u.exec(t);
  if (m) {
    const jds = joursDe(m[1]);
    if (jds >= 0) {
      let ecart = (jds - jourDeLaSemaine(aujourdhui) + 7) % 7 || 7;
      if (m[2] === "en huit") ecart += 7;
      return ajouterJours(aujourdhui, ecart);
    }
  }

  // « 18 décembre », « vendredi 18 déc. 2026 », « 1er mars ».
  m = new RegExp(`^(?:\\p{L}+\\.? )?(1er|\\d{1,2}) ${MOIS_RE}(?: (\\d{4}|\\d{2}))?$`, "u").exec(t);
  if (m) {
    const j = m[1] === "1er" ? 1 : Number(m[1]);
    const mo = moisDe(m[2]);
    return mo ? valide(annee(m[3], mo, j), mo, j) : null;
  }

  // ISO : 2026-12-18.
  m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(t);
  if (m) return valide(Number(m[1]), Number(m[2]), Number(m[3]));

  // Chiffres : 18/12, 18/12/26, 18.12.2026, 18 12 2026, 18-12.
  m = /^(\d{1,2})[/.\s-](\d{1,2})(?:[/.\s-](\d{4}|\d{2}))?$/.exec(t);
  if (m) {
    const [j, mo] = [Number(m[1]), Number(m[2])];
    return valide(annee(m[3], mo, j), mo, j);
  }
  // Collés : 1812, 181226, 18122026.
  m = /^(\d{2})(\d{2})(\d{2}|\d{4})?$/.exec(t);
  if (m) {
    const [j, mo] = [Number(m[1]), Number(m[2])];
    return valide(annee(m[3], mo, j), mo, j);
  }
  // Un nombre seul : ce jour-là, ce mois-ci (ou le mois prochain s'il est passé).
  m = /^(\d{1,2})$/.exec(t);
  if (m) {
    const j = Number(m[1]);
    let [a, mo] = aujourdhui.split("-").map(Number);
    if (j < Number(aujourdhui.slice(8, 10))) [a, mo] = mo === 12 ? [a + 1, 1] : [a, mo + 1];
    return valide(a, mo, j);
  }
  return null;
}

/** Ce que l'outil sait d'un jour, pour le calendrier du champ. */
export interface ContexteJours {
  vacances: Vacances[];
  /** Fermeture du service ce jour-là (libellé), hors fériés. */
  fermeture?: (iso: string) => string | null;
  /** Absence de la personne concernée ce jour-là (texte, jamais le motif). */
  absence?: (iso: string) => string | null;
}

export interface InfosJour {
  weekEnd: boolean;
  ferie: string | null;
  fermeture: string | null;
  vacances: string | null;
  absence: string | null;
}

export function infosJour(iso: string, ctx: ContexteJours): InfosJour {
  const f = ferie(iso) ?? null;
  const v = enVacances(iso, ctx.vacances);
  return {
    weekEnd: estWeekEnd(iso),
    ferie: f,
    fermeture: f ? null : ctx.fermeture?.(iso) ?? null,
    vacances: v ? `Vacances ${v.nom}` : null,
    absence: ctx.absence?.(iso) ?? null,
  };
}

/** Une phrase sur le jour, pour le lecteur d'écran et le bas du calendrier (« Férié : Noël · Vacances de Noël »). */
export function phraseJour(i: InfosJour): string {
  return [i.ferie && `Férié : ${i.ferie}`, i.fermeture && `Service fermé : ${i.fermeture}`, i.vacances, i.absence].filter(Boolean).join(" · ");
}

/**
 * §SAISIE-DATE-REMARQUE — Un mot discret quand une date tombe mal : un week-end, un jour férié, une
 * fermeture du service (avec le jour ouvré d'avant en proposition), ou pendant les vacances scolaires
 * (simple information : les écoles sont fermées, le service non).
 */
export function remarqueJour(iso: string, ctx: ContexteJours): { texte: string; proposition?: string } | null {
  if (!isoValide(iso)) return null;
  const i = infosJour(iso, ctx);
  const ferme = (d: string) => ctx.fermeture?.(d) ?? null;
  const avant = () => jourOuvre(iso, -1, ferme);
  if (i.weekEnd) return { texte: `C'est un ${JOURS_LONGS[jourDeLaSemaine(iso)]}`, proposition: avant() };
  if (i.ferie) return { texte: `C'est un jour férié (${i.ferie})`, proposition: avant() };
  if (i.fermeture) return { texte: `Le service est fermé ce jour-là (${i.fermeture})`, proposition: avant() };
  if (i.absence) return { texte: i.absence };
  if (i.vacances) return { texte: `Pendant les ${i.vacances.replace(/^Vacances/, "vacances")} : les écoles sont fermées` };
  return null;
}

/** Les raccourcis du calendrier : aujourd'hui, dans une semaine, la veille ouvrée des prochaines vacances. */
export function raccourcisDate(aujourdhui: string, vacances: Vacances[]): { libelle: string; iso: string }[] {
  const r = [
    { libelle: "Aujourd'hui", iso: aujourdhui },
    { libelle: "Dans une semaine", iso: ajouterJours(aujourdhui, 7) },
  ];
  const prochaines = vacances.filter((v) => v.debut > ajouterJours(aujourdhui, 1)).sort((a, b) => a.debut.localeCompare(b.debut))[0];
  if (prochaines && prochaines.debut <= ajouterJours(aujourdhui, 120)) {
    r.push({ libelle: `Avant les vacances ${prochaines.nom}`, iso: jourOuvre(ajouterJours(prochaines.debut, -1)) });
  }
  return r;
}

/** Les 42 jours (6 semaines, du lundi au dimanche) qui montrent un mois. */
export function grilleDuMois(annee: number, mois: number): string[] {
  const premier = isoDe(annee, mois, 1);
  const debut = ajouterJours(premier, -((jourDeLaSemaine(premier) + 6) % 7));
  return Array.from({ length: 42 }, (_, i) => ajouterJours(debut, i));
}

/** Ajoute n mois en gardant le jour quand il existe (31 janvier + 1 mois → 28 février). */
export function ajouterMoisIso(iso: string, n: number): string {
  const [a, mo, j] = iso.split("-").map(Number);
  const total = mo - 1 + n;
  const a2 = a + Math.floor(total / 12);
  const m2 = ((total % 12) + 12) % 12 + 1;
  return isoDe(a2, m2, Math.min(j, dernierJour(a2, m2)));
}
