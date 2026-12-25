/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §CLASSEURS-RANGEMENT — Version 0.111.0 : lire et écrire les classeurs de « Calculer » dans Grist.
 *
 * Un classeur = une fiche (Classeurs), des photos de son contenu entier (PhotosClasseurs) et le journal des
 * gestes faits depuis (EtapesClasseurs). L'ouvrir, c'est lire la dernière photo puis rejouer la suite du
 * journal : même si la dernière photo manque, rien n'est perdu.
 */
import type { Action } from "../donnees/transport";
import { transport } from "../donnees/transport";
import { Atelier, LigneClasseur } from "../lib/classeur/atelier";
import { Classeur } from "../lib/classeur/modele";
import { deserialiser, serialiser } from "../lib/classeur/serie";
import { couper, deballer, emballer, FicheClasseur, PhotoClasseur, photosCompletes, photosDeTrop, versLigneClasseur } from "../lib/classeurs";

export const secondes = () => Math.floor(Date.now() / 1000);
/** Les tables arrivent avec « Mettre à jour le document » : sans elles, on le dit plutôt que d'échouer. */
export async function classeursPrets(): Promise<boolean> {
  const t = await transport.listerTables();
  return ["Classeurs", "PhotosClasseurs", "EtapesClasseurs", "PresencesClasseurs"].every((x) => t.includes(x));
}
const casesDe = (cl: Classeur) => cl.feuilles.reduce((n, f) => n + [...f.cel.values()].filter((c) => c.v !== undefined && c.v !== null).length, 0);
const resume = (cl: Classeur) => ({ Feuilles: cl.feuilles.map((f) => f.nom).join("\n"), Cases: casesDe(cl) });

function morceaux(classeur: number, photo: PhotoClasseur): Action {
  const m = couper(emballer(photo));
  const tous = (v: unknown) => m.map(() => v);
  return ["BulkAddRecord", "PhotosClasseurs", m.map(() => null), { Classeur: tous(classeur), Marque: tous(photo.marque), Morceau: m.map((_, i) => i + 1), Total: tous(m.length), Contenu: m, Moment: tous(secondes()) }];
}
const premier = (r: unknown) => Number(Array.isArray(r) ? r[0] : r) || 0;

export interface NouveauClasseur {
  titre: string;
  nature?: FicheClasseur["nature"];
  cl: Classeur;
  /** Le fichier d'origine, gardé à côté, et ce qui n'a pas pu en être repris. */
  origine?: File;
  /** Ou celui, déjà rangé, du classeur que l'on copie. */
  origineDe?: Pick<FicheClasseur, "origine" | "origineNom" | "reserves">;
  reserves?: string[];
}
/** §CLASSEURS-CREER — Range un classeur neuf ; rend son numéro. `signal` prévient les autres postes. */
export async function creerClasseur(n: NouveauClasseur, moi: string, ecrire: (a: Action[]) => Promise<unknown[]>): Promise<number> {
  const piece = n.origine ? await transport.envoyerFichier(n.origine) : (n.origineDe?.origine ?? 0);
  const quand = secondes();
  const fiche = {
    Titre: n.titre, Nature: n.nature ?? "Classeur", ...resume(n.cl), Marque: 0, CreeLe: quand, ModifieeLe: quand, ModifieePar: moi, Archivee: false,
    OrigineNom: n.origine?.name ?? n.origineDe?.origineNom ?? "", Reserves: (n.reserves ?? n.origineDe?.reserves ?? []).join("\n"), ...(piece ? { Origine: ["L", piece] } : {}),
  };
  // Archivée le temps que le contenu arrive : une coupure au milieu ne laisse pas de fiche vide dans la liste.
  const id = premier((await transport.appliquerDirect([["AddRecord", "Classeurs", null, { ...fiche, Archivee: true }]])).retValues[0]);
  if (!id) throw new Error("Grist n'a pas créé le classeur.");
  const photo = premier((await transport.appliquerDirect([morceaux(id, { cl: serialiser(n.cl), marque: 0, faites: [] })])).retValues[0]);
  await ecrire([["UpdateRecord", "Classeurs", id, { Archivee: false, Photo: photo }]]);
  return id;
}

/** §CLASSEURS-LIRE — Le contenu d'un classeur : la dernière photo complète, et le journal écrit depuis. */
export async function lireClasseur(id: number, photo: number): Promise<{ photo: PhotoClasseur; cl: Classeur; suite: LigneClasseur[] }> {
  let photos = photosCompletes(await transport.lireDepuis("PhotosClasseurs", "Classeur", id, Math.max(0, photo - 1)));
  if (!photos.length && photo) photos = photosCompletes(await transport.lireDepuis("PhotosClasseurs", "Classeur", id, 0));
  const p = photos.reduce<(typeof photos)[number] | null>((a, b) => (!a || b.marque >= a.marque ? b : a), null);
  if (!p) throw new Error("Le contenu de ce classeur est introuvable dans le document.");
  const contenu = deballer<PhotoClasseur>(p.contenu);
  const suite = (await transport.lireDepuis("EtapesClasseurs", "Classeur", id, contenu.marque)).map(versLigneClasseur);
  return { photo: contenu, cl: deserialiser(contenu.cl), suite };
}
/** §CLASSEURS-HISTORIQUE — Toutes les photos gardées et tout le journal qui les suit (§CLASSEURS-MENAGE : un mois). */
export async function lireHistorique(id: number): Promise<{ photos: PhotoClasseur[]; lignes: LigneClasseur[] }> {
  const [p, l] = await Promise.all([transport.lireDepuis("PhotosClasseurs", "Classeur", id, 0), transport.lireDepuis("EtapesClasseurs", "Classeur", id, 0)]);
  const photos = photosCompletes(p).map((x) => deballer<PhotoClasseur>(x.contenu));
  const premiere = photos.length ? Math.min(...photos.map((x) => x.marque)) : 0;
  return { photos, lignes: l.map(versLigneClasseur).filter((x) => x.id > premiere) };
}
/** Le classeur tel qu'il est maintenant, avec de quoi le tenir à jour (§TABLEAU-LIE) : `rattraper` lit la suite du journal. */
export async function atelierActuel(f: Pick<FicheClasseur, "id" | "photo">): Promise<Atelier> {
  const { photo, cl, suite } = await lireClasseur(f.id, f.photo);
  const a = new Atelier(cl, "lecture", null, { marque: photo.marque, faites: photo.faites });
  a.integrer(suite);
  return a;
}
export async function rattraper(id: number, a: Atelier): Promise<boolean> {
  const suite = (await transport.lireDepuis("EtapesClasseurs", "Classeur", id, a.marque)).map(versLigneClasseur);
  if (suite.length) a.integrer(suite);
  return suite.length > 0;
}
/** Le classeur tel qu'il est maintenant, sans l'ouvrir (exporter depuis la liste, copier). */
export const contenuActuel = async (f: FicheClasseur): Promise<Classeur> => (await atelierActuel(f)).cl;

/**
 * §CLASSEURS-PHOTOGRAPHIER — Écrit une photo du classeur ouvert, puis fait le ménage des anciennes. `final` (on
 * quitte la page) prévient tous les postes, dont les listes ; sinon, seuls ceux qui ont ce classeur ouvert.
 */
export async function photographier(id: number, a: Atelier, auteur: string, ecrire: (x: Action[]) => Promise<unknown>): Promise<number> {
  const { marque, faites } = a.pourPhoto;
  const infos = resume(a.cl);
  const photo = premier((await transport.appliquerDirect([morceaux(id, { cl: serialiser(a.cl), marque, faites })])).retValues[0]);
  if (!photo) return 0;
  await ecrire([["UpdateRecord", "Classeurs", id, { ...infos, Marque: marque, Photo: photo, ModifieeLe: secondes(), ModifieePar: auteur }]]);
  return marque;
}
export async function menage(id: number): Promise<void> {
  const photos = photosCompletes(await transport.lireDepuis("PhotosClasseurs", "Classeur", id, 0));
  const { photos: vieilles, journalJusqua } = photosDeTrop(photos, secondes());
  const journal = vieilles.length ? (await transport.lireDepuis("EtapesClasseurs", "Classeur", id, 0)).filter((l) => l.id <= journalJusqua).map((l) => l.id) : [];
  const actions: Action[] = [];
  if (vieilles.length) actions.push(["BulkRemoveRecord", "PhotosClasseurs", vieilles]);
  if (journal.length) actions.push(["BulkRemoveRecord", "EtapesClasseurs", journal]);
  if (actions.length) await transport.appliquerDirect(actions);
}

export async function octetsOrigine(f: Pick<FicheClasseur, "origine">): Promise<Uint8Array | undefined> {
  if (!f.origine) return undefined;
  return new Uint8Array(await (await transport.lireFichier(f.origine)).arrayBuffer());
}
