/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §FRAGILITE — Version 0.39.0 (lot 22) : les écoles fragiles, et la tolérance de leurs seuils.
 *
 * Une même moyenne d'élèves par classe ne pèse pas pareil partout : une école rurale éloignée, en
 * territoire éducatif rural ou au public défavorisé mérite plus de tolérance avant une fermeture
 * (et, si on le souhaite, une ouverture plus précoce). Chaque critère apporte une tolérance, en
 * élèves par classe, réglée par l'équipe ; les tolérances s'additionnent, jusqu'à un plafond.
 * Un critère à 0 reste affiché (l'école est repérée) sans changer ses seuils.
 *
 * Les critères viennent du constat importé (milieu U/R, rural éloigné, TER, IPS, éducation
 * prioritaire), qui fait foi ; à défaut, des données publiées (IPS des écoles, territoires
 * éducatifs ruraux, éducation prioritaire).
 *
 * L'éducation prioritaire a déjà ses propres seuils (REP, REP+, §SEUILS) : sa tolérance est donc à 0
 * par défaut, pour ne pas compter deux fois le même avantage.
 */
import type { Seuil } from "./seuils";

export type CritereFragilite = "repPlus" | "rep" | "ruralEloigne" | "rural" | "ter" | "ips";

export const CRITERES_FRAGILITE: { cle: CritereFragilite; libelle: string; court: string }[] = [
  { cle: "repPlus", libelle: "Éducation prioritaire renforcée (REP+)", court: "REP+" },
  { cle: "rep", libelle: "Éducation prioritaire (REP)", court: "REP" },
  { cle: "ruralEloigne", libelle: "Rural éloigné", court: "Rural éloigné" },
  { cle: "rural", libelle: "Rural", court: "Rural" },
  { cle: "ter", libelle: "Territoire éducatif rural (TER)", court: "TER" },
  { cle: "ips", libelle: "IPS faible", court: "IPS faible" },
];

export interface ReglagesFragilite {
  /** La tolérance de chaque critère, en élèves par classe (0 : repéré, sans effet sur les seuils). */
  tolerances: Record<CritereFragilite, number>;
  /** Sous cet IPS, l'école est dite « IPS faible ». */
  ipsFaible: number;
  /** La tolérance totale ne dépasse pas ce plafond. */
  plafond: number;
  /** La tolérance abaisse aussi le seuil d'ouverture (sinon : la fermeture seule). */
  ouvertures: boolean;
}

export const FRAGILITE_DEFAUT: ReglagesFragilite = {
  tolerances: { repPlus: 0, rep: 0, ruralEloigne: 1, rural: 0.5, ter: 1, ips: 1 },
  ipsFaible: 90,
  plafond: 2,
  ouvertures: true,
};

const borne = (v: unknown, min: number, max: number, defaut: number) => {
  const n = Number(String(v ?? "").replace(",", "."));
  return v !== null && v !== undefined && v !== "" && Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n * 10) / 10)) : defaut;
};

/** Des réglages relus (enregistrés ou saisis) ; une valeur illisible reprend sa valeur par défaut. */
export function lireFragilite(o: unknown): ReglagesFragilite {
  const x = (o && typeof o === "object" ? o : {}) as Partial<ReglagesFragilite>;
  const t = (x.tolerances ?? {}) as Partial<Record<CritereFragilite, unknown>>;
  return {
    tolerances: Object.fromEntries(CRITERES_FRAGILITE.map((c) => [c.cle, borne(t[c.cle], 0, 5, FRAGILITE_DEFAUT.tolerances[c.cle])])) as Record<CritereFragilite, number>,
    ipsFaible: borne(x.ipsFaible, 40, 160, FRAGILITE_DEFAUT.ipsFaible),
    plafond: borne(x.plafond, 0, 10, FRAGILITE_DEFAUT.plafond),
    ouvertures: typeof x.ouvertures === "boolean" ? x.ouvertures : FRAGILITE_DEFAUT.ouvertures,
  };
}

/** Ce qu'il faut d'une école pour la juger (une partie de EcoleCS). */
export interface EcoleFragile {
  ep: "" | "REP" | "REP+";
  rural: boolean;
  ruralEloigne: boolean;
  ter: boolean;
  ips: number | null;
}

export interface Fragilite {
  /** Les critères présents (pour un RPI : présents dans au moins une de ses écoles), dans l'ordre de la liste. */
  criteres: CritereFragilite[];
  /** La tolérance appliquée, en élèves par classe (plafonnée). */
  tolerance: number;
}

/** Les critères d'une école ou d'un groupe d'écoles (RPI), et la tolérance qui en découle. */
export function fragiliteDe(ecoles: EcoleFragile[], r: ReglagesFragilite): Fragilite {
  const present: Record<CritereFragilite, boolean> = {
    repPlus: ecoles.some((e) => e.ep === "REP+"),
    rep: ecoles.some((e) => e.ep === "REP"),
    ruralEloigne: ecoles.some((e) => e.ruralEloigne),
    // Une école rurale éloignée est rurale : le critère « rural » s'y ajoute.
    rural: ecoles.some((e) => e.rural || e.ruralEloigne),
    ter: ecoles.some((e) => e.ter),
    ips: ecoles.some((e) => e.ips !== null && e.ips < r.ipsFaible),
  };
  const criteres = CRITERES_FRAGILITE.map((c) => c.cle).filter((c) => present[c]);
  const somme = criteres.reduce((s, c) => s + r.tolerances[c], 0);
  return { criteres, tolerance: Math.round(Math.min(r.plafond, somme) * 10) / 10 };
}

/** Le seuil d'une école fragile : abaissé de la tolérance (l'ouverture seulement si on l'a choisi). */
export function seuilAssoupli(s: Seuil, f: Fragilite, r: ReglagesFragilite): Seuil {
  if (!f.tolerance) return s;
  const moins = (v: number | null, oui: boolean) => (v === null || !oui ? v : Math.round((v - f.tolerance) * 10) / 10);
  return { ouverture: moins(s.ouverture, r.ouvertures), fermeture: moins(s.fermeture, true) };
}

/** Les critères en mots courts : « Rural éloigné, TER » (« rural » est sous-entendu par « rural éloigné »). */
export const texteCriteres = (c: CritereFragilite[]) =>
  c
    .filter((k) => !(k === "rural" && c.includes("ruralEloigne")))
    .map((k) => CRITERES_FRAGILITE.find((x) => x.cle === k)!.court)
    .join(", ");
