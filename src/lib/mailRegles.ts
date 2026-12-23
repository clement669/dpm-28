/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §MAIL-REGLES — Version 0.105.0 : les filtres de la boîte mail, et les réponses attendues. Un filtre se lit comme
 * une phrase : « si l'expéditeur contient…, ranger dans… ». Le premier qui convient l'emporte. Logique pure, testée
 * dans lot105.test.ts ; l'application se fait à la relève (§MAIL-FILTRER).
 */
import { nomDe, Personne, Resume } from "./mail";
import { balisesDe } from "./mailContexte";

export type ChampRegle = "de" | "a" | "objet";
export interface Condition {
  champ: ChampRegle;
  texte: string;
}
export interface Regle {
  id: string;
  compte: string;
  active: boolean;
  /** Toutes doivent convenir. */
  si: Condition[];
  /** Le dossier de la boîte (nom du serveur) ; vide : le message reste dans la réception. */
  vers: string;
  lu: boolean;
  suivi: boolean;
}

export const CHAMPS: Record<ChampRegle, string> = { de: "L'expéditeur", a: "Un destinataire", objet: "L'objet" };

/** Sans accents ni majuscules, mais avec la ponctuation : « [EILE] » n'est pas « eile ». */
const plat = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/\s+/g, " ").trim();
const personnes = (l: Personne[]) => plat(l.map((p) => `${p.nom} <${p.adresse}>`).join(" "));

export const complete = (r: Pick<Regle, "si" | "vers" | "lu" | "suivi">) => r.si.length > 0 && r.si.every((c) => plat(c.texte).length > 1) && Boolean(r.vers || r.lu || r.suivi);

export function correspond(r: Pick<Regle, "si">, m: Pick<Resume, "de" | "a" | "cc" | "objet">): boolean {
  return r.si.length > 0 && r.si.every(({ champ, texte }) => {
    const t = plat(texte);
    if (!t) return false;
    return (champ === "objet" ? plat(m.objet) : personnes(champ === "de" ? (m.de ? [m.de] : []) : [...m.a, ...m.cc])).includes(t);
  });
}

/** Chaque message va au premier filtre actif qui lui convient. */
export function trier(regles: Regle[], compte: string, messages: Resume[]): { regle: Regle; messages: Resume[] }[] {
  const actives = regles.filter((r) => r.active && r.compte === compte && complete(r));
  const sortie = new Map<string, { regle: Regle; messages: Resume[] }>();
  for (const m of messages) {
    const r = actives.find((x) => correspond(x, m));
    if (!r) continue;
    const g = sortie.get(r.id) ?? { regle: r, messages: [] };
    g.messages.push(m);
    sortie.set(r.id, g);
  }
  return [...sortie.values()];
}

/** Le filtre à proposer d'après un message : sa balise s'il en a une, sinon son expéditeur. */
export const conditionsPour = (m: Pick<Resume, "de" | "objet">): Condition[] => {
  const [balise] = balisesDe(m.objet);
  return balise ? [{ champ: "objet", texte: `[${balise}]` }] : [{ champ: "de", texte: m.de?.adresse ?? "" }];
};

/** « Si l'expéditeur contient « x » et l'objet contient « y » ». */
export const phraseRegle = (r: Pick<Regle, "si">) => `Si ${r.si.map((c) => `${CHAMPS[c.champ][0].toLowerCase()}${CHAMPS[c.champ].slice(1)} contient « ${c.texte.trim()} »`).join(" et ")}`;

// ------------------------------------------------------------------------------------------- Les réponses attendues

/** §MAIL-ATTENTES — Un message envoyé dont on attend la réponse. */
export interface Attente {
  /** Le Message-ID de ce qui est parti : une réponse le cite. */
  id: string;
  compte: string;
  a: Personne[];
  objet: string;
  references: string[];
  /** En millisecondes. */
  envoye: number;
  echeance: number;
  /** L'agent a été prévenu du retard. */
  dite: boolean;
}
const JOUR = 86_400_000;
/** L'échéance tombe un jour ouvré : le lundi qui suit, si elle tombe un week-end. */
export function echeanceDans(jours: number, depuis: number): number {
  const d = new Date(depuis + jours * JOUR);
  while (d.getDay() === 0 || d.getDay() === 6) d.setDate(d.getDate() + 1);
  return d.getTime();
}
/** Les attentes qui ont reçu une réponse : un message y renvoie, et ne vient pas de l'agent lui-même. */
export function repondues(l: Attente[], messages: Pick<Resume, "references" | "de">[], miennes: string[]): Set<string> {
  const moi = new Set(miennes.map((x) => x.toLowerCase()));
  const cites = new Set(messages.filter((m) => !moi.has(m.de?.adresse.toLowerCase() ?? "")).flatMap((m) => m.references));
  return new Set(l.filter((a) => cites.has(a.id)).map((a) => a.id));
}
export const jours = (ms: number) => Math.max(0, Math.round(ms / JOUR));
export const quiAttendu = (a: Pick<Attente, "a">) => (a.a.length > 1 ? `${nomDe(a.a[0])} et ${a.a.length - 1} autre${a.a.length > 2 ? "s" : ""}` : nomDe(a.a[0]));
