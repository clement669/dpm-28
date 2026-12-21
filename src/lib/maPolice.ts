/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §ECRITS-MA-POLICE — 0.93.0 (souhait de Clément) : la police, la taille et l'interligne qu'un agent préfère,
 * retenus dans ses réglages. Ils habillent ses nouveaux documents ; un modèle de l'équipe qui a les siens les
 * garde (sinon un modèle officiel changerait d'allure selon qui s'en sert).
 *
 * Volontairement à part de l'éditeur (editeurProcedure.ts) : les réglages se lisent partout, l'éditeur ne se
 * charge qu'à l'ouverture de Rédiger.
 */

/** Les mêmes listes que l'éditeur (§ECRITS-REGLAGES) ; un test vérifie qu'elles restent d'accord. */
export const POLICES_DOCUMENT = ["Arial", "Marianne"] as const;
export const TAILLES_DOCUMENT = [8, 9, 10, 10.5, 11, 12, 14, 16, 18, 20, 24, 28];
export const INTERLIGNES_DOCUMENT = [1, 1.15, 1.5, 2];
/** Celle de l'outil, quand l'agent n'a rien choisi. */
export const POLICE_OUTIL: MaPolice = { police: "Arial", taille: 11, interligne: 1.15 };

export interface MaPolice {
  police: (typeof POLICES_DOCUMENT)[number];
  /** Points. */
  taille: number;
  interligne: number;
}

/** Lue prudemment dans les réglages (null : celle de l'outil). */
export function lireMaPolice(v: unknown): MaPolice | null {
  if (!v || typeof v !== "object") return null;
  const r = v as Record<string, unknown>;
  const nombre = (x: unknown, d: number, min: number, max: number) => (typeof x === "number" && x >= min && x <= max ? x : d);
  return {
    police: (POLICES_DOCUMENT as readonly string[]).includes(String(r.police)) ? (r.police as MaPolice["police"]) : POLICE_OUTIL.police,
    taille: nombre(r.taille, POLICE_OUTIL.taille, 6, 72),
    interligne: nombre(r.interligne, POLICE_OUTIL.interligne, 0.8, 3),
  };
}

/** Un document de départ habillé de ma police, sauf ce que son modèle fixe déjà. */
export function avecMaPolice<T extends { type?: string; attrs?: Record<string, unknown> }>(doc: T, ma: MaPolice | null): T {
  if (!ma) return doc;
  const a = doc.attrs ?? {};
  const fixe = (v: unknown) => v !== null && v !== undefined;
  return { ...doc, attrs: { ...a, police: fixe(a.police) ? a.police : ma.police, taille: fixe(a.taille) ? a.taille : ma.taille, interligne: fixe(a.interligne) ? a.interligne : ma.interligne } };
}

/** « Arial 11 pt », « Marianne 12 pt, interligne 1,5 » : pour le dire en clair. */
export function libelleMaPolice(r: MaPolice): string {
  const v = (n: number) => String(n).replace(".", ",");
  return `${r.police} ${v(r.taille)} pt${r.interligne !== POLICE_OUTIL.interligne ? `, interligne ${v(r.interligne)}` : ""}`;
}

/** Deux réglages identiques ? */
export const memePolice = (a: MaPolice, b: MaPolice) => a.police === b.police && a.taille === b.taille && a.interligne === b.interligne;
