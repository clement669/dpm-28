/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §CLASSEUR-HISTORIQUE — Version 0.112.0 : l'histoire d'un classeur, lue dans son journal. On la montre par moments
 * de travail (une personne, sans longue pause), on reconstruit le classeur tel qu'il était à l'un d'eux, et l'on
 * peut y revenir : ce retour est un geste comme un autre, qui s'annule et figure lui-même dans l'historique.
 */
import { Atelier, LigneClasseur } from "./atelier";
import { Cellule, Classeur, Dim } from "./modele";
import { Op, Reglages } from "./operations";
import { colonneDe, ligneDe, Plage } from "./refs";
import { touchees } from "./recaler";
import { ClasseurSerie, deserialiser, serialiserFeuille } from "./serie";

/** Une pause plus longue que cela ouvre un nouveau moment. */
export const PAUSE_S = 10 * 60;
export interface Moment {
  auteur: string;
  debut: number;
  fin: number;
  /** Les lignes du journal, dans l'ordre. */
  lignes: LigneClasseur[];
  /** Ce qui a été fait, en mots, sans redite, le plus récent d'abord. */
  quoi: string[];
}
/** Les moments de travail, du plus récent au plus ancien. */
export function momentsDuJournal(lignes: LigneClasseur[]): Moment[] {
  const r: Moment[] = [];
  for (const l of [...lignes].sort((a, b) => a.id - b.id)) {
    const d = r[r.length - 1];
    if (d && d.auteur === l.auteur && l.moment - d.fin <= PAUSE_S) {
      d.lignes.push(l);
      d.fin = Math.max(d.fin, l.moment);
    } else r.push({ auteur: l.auteur, debut: l.moment, fin: l.moment, lignes: [l], quoi: [] });
  }
  for (const x of r) x.quoi = [...new Set(x.lignes.flatMap((l) => l.quoi.split(" · ")).filter(Boolean).reverse())];
  return r.reverse();
}

export interface PhotoLue {
  cl: ClasseurSerie;
  marque: number;
  faites: { id: number; de: string; gestes: Op[] }[];
}
export interface ClasseurAlors {
  cl: Classeur;
  atelier: Atelier;
  /** Ce que les lignes `depuis`… `jusqua` ont changé, pour l'encadrer. */
  touche: { f: string; plage: Plage }[];
}
/** §CLASSEUR-HISTORIQUE-ALORS — Le classeur juste après la ligne `jusqua` du journal ; null s'il est trop ancien. */
export function classeurAlors(photos: PhotoLue[], lignes: LigneClasseur[], jusqua: number, depuis = jusqua): ClasseurAlors | null {
  const avant = photos.filter((p) => p.marque < depuis).sort((a, b) => b.marque - a.marque)[0] ?? photos.filter((p) => p.marque <= jusqua).sort((a, b) => b.marque - a.marque)[0];
  if (!avant) return null;
  const a = new Atelier(deserialiser(avant.cl), "historique", null, { marque: avant.marque, faites: avant.faites });
  let gestes: Op[] = [];
  a.surReception = (l) => {
    if (l.id >= depuis) gestes.push(...l.gestes);
  };
  a.integrer(lignes.filter((l) => l.id <= jusqua));
  // Une très grosse séance s'encadre par ses derniers gestes : au-delà, tout serait souligné.
  if (gestes.length > 400) gestes = gestes.slice(-400);
  return { cl: a.cl, atelier: a, touche: touchees(gestes).filter((x) => a.feuille(x.f)) };
}

const REGLAGES = ["fusions", "tableaux", "rabats", "graphiques", "vues", "valid", "mfc", "figer", "filtre", "onglet", "etat", "sansQuadrillage", "zoom", "impression", "hauteurDefaut", "largeurDefaut"] as const;
const pareil = (a: unknown, b: unknown) => a === b || JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
/** Une case telle qu'elle s'écrit, ses propriétés dans un ordre fixe pour pouvoir être comparée. */
const texteCase = (x: Cellule | undefined) => JSON.stringify(x ? [x.f ?? null, x.f === undefined ? (x.v ?? null) : null, x.r ?? null, x.lien ?? null, x.mat ?? null, x.note ?? null, x.s ? Object.entries(x.s).sort(([p], [q]) => (p < q ? -1 : 1)) : null] : null);

/**
 * §CLASSEUR-HISTORIQUE-REVENIR — Les gestes qui font de `cl` ce qu'était `alors`. Les mêmes feuilles ? Seules les
 * cases et les réglages qui diffèrent changent. Sinon, toutes les feuilles sont remplacées.
 */
export function revenirA(cl: Classeur, alors: Classeur): Op[] {
  const g: Op[] = [];
  const memes = cl.feuilles.length === alors.feuilles.length && cl.feuilles.every((f, i) => f.id === alors.feuilles[i].id && f.nom === alors.feuilles[i].nom);
  if (!memes) {
    const pont = `pont-${Date.now().toString(36)}`;
    g.push({ o: "feuPlus", id: pont, nom: "Retour", rang: cl.feuilles.length }, ...cl.feuilles.map((f): Op => ({ o: "feuMoins", f: f.id, nom: f.nom })));
    alors.feuilles.forEach((f, rang) => g.push({ o: "feuRemet", rang, feuille: serialiserFeuille(f) }));
    g.push({ o: "feuMoins", f: pont, nom: "Retour" }, { o: "noms", v: alors.noms });
    return g;
  }
  cl.feuilles.forEach((f, i) => {
    const b = alors.feuilles[i];
    const d: [number, number, Cellule | null][] = [];
    for (const k of new Set([...f.cel.keys(), ...b.cel.keys()])) if (texteCase(f.cel.get(k)) !== texteCase(b.cel.get(k))) d.push([ligneDe(k), colonneDe(k), b.cel.get(k) ?? null]);
    const v: Reglages = {};
    for (const k of REGLAGES) if (!pareil(f[k], b[k])) Object.assign(v, { [k]: b[k] ?? null });
    for (const axe of ["l", "c"] as const) {
      const [m, n] = axe === "l" ? [f.ligs, b.ligs] : [f.cols, b.cols];
      const x: [number, Dim | null][] = [];
      for (const j of new Set([...m.keys(), ...n.keys()])) if (!pareil(m.get(j), n.get(j))) x.push([j, n.get(j) ?? null]);
      if (x.length) g.push({ o: "dims", f: f.id, axe, d: x });
    }
    if (Object.keys(v).length) g.push({ o: "prop", f: f.id, v });
    if (d.length) g.push({ o: "pos", f: f.id, d });
  });
  if (!pareil(cl.noms, alors.noms)) g.push({ o: "noms", v: alors.noms });
  return g;
}
