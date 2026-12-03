/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §ARCHIVES-PRINCIPE — L'archivage des années passées (lot 9).
 *
 * Un dossier clos est « compressé » : lui, ses tâches, jalons, situations, messages, lectures et
 * son journal sont rangés en JSON sur une seule ligne de la table Archives, puis retirés des
 * tables de travail. Tout se fait en une seule opération Grist, tout ou rien. L'archive reste
 * consultable dans l'outil, et peut être restaurée à l'identique (les numéros de ligne changent,
 * les liens entre éléments sont recousus).
 *
 * VERSION_ARCHIVE numérote le format du JSON. Si vous le faites évoluer, augmentez-la, et
 * apprenez à lireArchive à relire les anciennes versions : une archive doit pouvoir être restaurée
 * dix ans plus tard.
 */
import { Dossier } from "../donnees/modele";
import { Action } from "../donnees/actions";
import { Ligne, texte } from "../lib/colonnes";
import { estClos } from "../lib/referentiels";
import { libelleAnneeScolaire } from "../lib/indicateurs";

export const VERSION_ARCHIVE = 1;

/** Contenu d'une archive : les lignes Grist telles quelles (valeurs brutes). */
export interface ContenuArchive {
  version: number;
  dossier: Ligne;
  taches: Ligne[];
  jalons: Ligne[];
  situations: Ligne[];
  messages: Ligne[];
  lectures: Ligne[];
  historique: Ligne[];
  /** Lot 12 (absents des archives plus anciennes). */
  liens?: Ligne[];
  pieces?: Ligne[];
}

export interface Tables {
  Dossiers: Ligne[];
  Taches: Ligne[];
  Jalons: Ligne[];
  Situations: Ligne[];
  Messages: Ligne[];
  Lectures: Ligne[];
  Historique: Ligne[];
  Liens?: Ligne[];
  PiecesJointes?: Ligne[];
}

const ref = (v: unknown) => (typeof v === "number" ? v : Number(v) || 0);

/** Fils de discussion d'un dossier (« Dossiers:12 », « Taches:5 », « Jalons:3 »). */
function filsDuDossier(id: number, taches: Ligne[], jalons: Ligne[]): Set<string> {
  return new Set([`Dossiers:${id}`, ...taches.map((t) => `Taches:${t.id}`), ...jalons.map((j) => `Jalons:${j.id}`)]);
}

export function contenuArchive(id: number, t: Tables): ContenuArchive | null {
  const dossier = t.Dossiers.find((d) => d.id === id);
  if (!dossier) return null;
  const taches = t.Taches.filter((x) => ref(x.Dossier) === id);
  const jalons = t.Jalons.filter((x) => ref(x.Dossier) === id);
  const situations = t.Situations.filter((x) => ref(x.Dossier) === id);
  const fils = filsDuDossier(id, taches, jalons);
  const idsT = new Set(taches.map((x) => x.id));
  const idsJ = new Set(jalons.map((x) => x.id));
  const idsS = new Set(situations.map((x) => x.id));
  const historique = t.Historique.filter((h) => {
    const table = texte(h.TableCible);
    const ligne = ref(h.Ligne);
    return ref(h.Dossier) === id || (table === "Dossiers" && ligne === id) || (table === "Taches" && idsT.has(ligne)) || (table === "Jalons" && idsJ.has(ligne)) || (table === "Situations" && idsS.has(ligne));
  });
  return {
    version: VERSION_ARCHIVE,
    dossier,
    taches,
    jalons,
    situations,
    messages: t.Messages.filter((m) => fils.has(texte(m.Fil)) || ref(m.Dossier) === id),
    lectures: t.Lectures.filter((l) => fils.has(texte(l.Fil))),
    historique,
    liens: (t.Liens ?? []).filter((x) => ref(x.Dossier) === id),
    pieces: (t.PiecesJointes ?? []).filter((x) => ref(x.Dossier) === id),
  };
}

const supprimer = (table: string, lignes: Ligne[]): Action[] => (lignes.length ? [["BulkRemoveRecord", table, lignes.map((l) => l.id)]] : []);

/**
 * §ARCHIVES-ARCHIVER — Les actions qui rangent un dossier dans Archives et le retirent des tables de travail.
 *
 * Actions d'archivage d'un dossier : la ligne d'archive, puis le retrait de tout son contenu.
 */
export function actionsArchivage(c: ContenuArchive, nomResponsable: string, quand: number, annee: string): Action[] {
  const d = c.dossier;
  return [
    ["AddRecord", "Archives", null, {
      DossierOrigine: d.id, Titre: texte(d.Titre), AnneeScolaire: annee, BureauPilote: texte(d.BureauPilote), Responsable: nomResponsable,
      Avancement: texte(d.Avancement), Donnees: JSON.stringify(c), ArchiveLe: quand,
    }],
    ...supprimer("Liens", c.liens ?? []),
    ...supprimer("PiecesJointes", c.pieces ?? []),
    ...supprimer("Lectures", c.lectures),
    ...supprimer("Messages", c.messages),
    ...supprimer("Historique", c.historique),
    ...supprimer("Situations", c.situations),
    ...supprimer("Jalons", c.jalons),
    ...supprimer("Taches", c.taches),
    ["RemoveRecord", "Dossiers", d.id],
  ];
}

/**
 * Dossiers archivables pour une année scolaire passée : clos (terminés ou abandonnés), dont la
 * clôture (ou, à défaut, l'échéance ou la création) tombe dans cette année.
 */
export function dossiersArchivables(dossiers: Dossier[], closLe: Map<string, number>, annee: string, anneeEnCours: string): Dossier[] {
  if (annee >= anneeEnCours) return [];
  return dossiers.filter((d) => {
    if (!estClos(d.avancement)) return false;
    const date = closLe.get(`Dossiers:${d.id}`) ?? d.echeance ?? d.creeLe;
    return date !== null && libelleAnneeScolaire(date) === annee;
  });
}

/** Valeurs d'une ligne à recréer : sans identifiant ni colonnes techniques. */
export function valeursARecreer(l: Ligne, remplacements: Record<string, unknown> = {}): Record<string, unknown> {
  const v: Record<string, unknown> = {};
  for (const [k, x] of Object.entries(l)) {
    if (k === "id" || k === "manualSort" || k.startsWith("gristHelper_")) continue;
    v[k] = x;
  }
  return { ...v, ...remplacements };
}

/** Réécrit une clé de fil avec les nouveaux numéros (« Taches:5 » → « Taches:41 »). */
export function nouveauFil(fil: string, ids: { Dossiers: Map<number, number>; Taches: Map<number, number>; Jalons: Map<number, number> }): string {
  const [type, n] = fil.split(":");
  const m = ids[type as "Dossiers"]?.get(Number(n));
  return m ? `${type}:${m}` : fil;
}

export type Appliquer = (actions: Action[]) => Promise<{ retValues: unknown[] }>;

/**
 * §ARCHIVES-RESTAURER — Recrée un dossier archivé et tout ce qui l'accompagne, en recousant les références.
 *
 * Restauration : recrée le dossier puis son contenu avec de nouveaux numéros (les références et
 * les fils de discussion suivent), puis retire la ligne d'archive. Renvoie le nouveau numéro.
 */
export async function restaurer(c: ContenuArchive, ligneArchive: number, appliquer: Appliquer): Promise<number> {
  const ajouter = async (table: string, lignes: Record<string, unknown>[]) =>
    lignes.length ? ((await appliquer(lignes.map((v) => ["AddRecord", table, null, v]))).retValues.map(Number)) : [];
  const ids = { Dossiers: new Map<number, number>(), Taches: new Map<number, number>(), Jalons: new Map<number, number>(), Situations: new Map<number, number>() };
  const [nouveau] = await ajouter("Dossiers", [valeursARecreer(c.dossier)]);
  ids.Dossiers.set(c.dossier.id, nouveau);
  (await ajouter("Taches", c.taches.map((t) => valeursARecreer(t, { Dossier: nouveau })))).forEach((n, i) => ids.Taches.set(c.taches[i].id, n));
  (await ajouter("Jalons", c.jalons.map((j) => valeursARecreer(j, { Dossier: nouveau })))).forEach((n, i) => ids.Jalons.set(c.jalons[i].id, n));
  (await ajouter("Situations", c.situations.map((s) => valeursARecreer(s, { Dossier: nouveau, Tache: ids.Taches.get(ref(s.Tache)) ?? 0 })))).forEach((n, i) => ids.Situations.set(c.situations[i].id, n));
  const reste: Action[] = [
    ...c.messages.map((m) => ["AddRecord", "Messages", null, valeursARecreer(m, { Dossier: nouveau, Fil: nouveauFil(texte(m.Fil), ids) })]),
    ...c.lectures.map((l) => ["AddRecord", "Lectures", null, valeursARecreer(l, { Fil: nouveauFil(texte(l.Fil), ids) })]),
    ...c.historique.map((h) => {
      const table = texte(h.TableCible) as keyof typeof ids;
      return ["AddRecord", "Historique", null, valeursARecreer(h, { Dossier: nouveau, Ligne: ids[table]?.get(ref(h.Ligne)) ?? ref(h.Ligne) })];
    }),
    ...(c.liens ?? []).map((l) => ["AddRecord", "Liens", null, valeursARecreer(l, { Dossier: nouveau, Tache: ids.Taches.get(ref(l.Tache)) ?? 0 })]),
    ...(c.pieces ?? []).map((p) => ["AddRecord", "PiecesJointes", null, valeursARecreer(p, { Dossier: nouveau, Tache: ids.Taches.get(ref(p.Tache)) ?? 0 })]),
    ["RemoveRecord", "Archives", ligneArchive],
  ];
  await appliquer(reste);
  return nouveau;
}

/** Lecture prudente du JSON d'une archive. */
export function lireArchive(json: string): ContenuArchive | null {
  try {
    const c = JSON.parse(json) as ContenuArchive;
    return c && c.dossier && Array.isArray(c.taches) ? c : null;
  } catch {
    return null;
  }
}
