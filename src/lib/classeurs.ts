/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §CLASSEURS-FICHE — Version 0.111.0 : la fiche d'un classeur de « Calculer » (table Classeurs), et la façon
 * d'emballer son contenu dans des cases de texte de Grist. Lecture et écriture : §CLASSEURS-RANGEMENT.
 */
import { strFromU8, strToU8, gunzipSync, gzipSync } from "fflate";
import { Presence, presencesActives } from "./procedures";
import type { LigneClasseur, LigneFaite, Vue } from "./classeur/atelier";
import type { Op } from "./classeur/operations";
import type { ClasseurSerie } from "./classeur/serie";

export interface FicheClasseur {
  id: number;
  nature: "Classeur" | "Modèle";
  titre: string;
  feuilles: string[];
  cases: number;
  marque: number;
  /** La première ligne de la dernière photo complète, dans PhotosClasseurs. */
  photo: number;
  /** Le fichier importé, gardé tel quel (numéro de pièce jointe), et son nom. */
  origine: number;
  origineNom: string;
  /** Ce que l'import n'a pas su reprendre, une ligne par point. */
  reserves: string[];
  creePar: string;
  creeLe: number;
  modifieePar: string;
  modifieeLe: number;
  archivee: boolean;
}

/** Un classeur photographié : son contenu, et de quoi y raccrocher les lignes du journal arrivées en retard. */
export interface PhotoClasseur {
  cl: ClasseurSerie;
  marque: number;
  faites: LigneFaite[];
}

const VERS_TEXTE = 0x8000;
/** §CLASSEURS-EMBALLAGE — Un objet en texte ; compressé (et marqué « gz: ») dès qu'il y gagne. */
export function emballer(o: unknown): string {
  const t = JSON.stringify(o);
  if (t.length < 1500) return t;
  const z = gzipSync(strToU8(t), { level: 6 });
  let s = "";
  for (let i = 0; i < z.length; i += VERS_TEXTE) s += String.fromCharCode(...z.subarray(i, i + VERS_TEXTE));
  return `gz:${btoa(s)}`;
}
export function deballer<T>(t: string): T {
  if (!t.startsWith("gz:")) return JSON.parse(t) as T;
  const b = atob(t.slice(3));
  const o = new Uint8Array(b.length);
  for (let i = 0; i < b.length; i++) o[i] = b.charCodeAt(i);
  return JSON.parse(strFromU8(gunzipSync(o))) as T;
}

/** Une case de Grist reste maniable jusque-là ; au-delà, la photo se coupe en morceaux. */
export const MORCEAU = 200_000;
export function couper(t: string, taille = MORCEAU): string[] {
  const r: string[] = [];
  for (let i = 0; i < t.length; i += taille) r.push(t.slice(i, i + taille));
  return r.length ? r : [""];
}

type Brute = Record<string, unknown> & { id: number };
const n = (v: unknown) => Number(v) || 0;
const t = (v: unknown) => (typeof v === "string" ? v : "");

/** §CLASSEURS-PHOTOS — Les photos complètes, de la plus ancienne à la plus récente ; une photo à trous est ignorée. */
export function photosCompletes(lignes: Brute[]): { marque: number; premiere: number; ids: number[]; contenu: string; auteur: string; moment: number }[] {
  const r: ReturnType<typeof photosCompletes> = [];
  const tri = [...lignes].sort((a, b) => a.id - b.id);
  for (let i = 0; i < tri.length; i++) {
    const total = n(tri[i].Total);
    if (n(tri[i].Morceau) !== 1 || !total) continue;
    const s = tri.slice(i, i + total);
    // Les morceaux partent dans un même envoi : leurs numéros se suivent toujours.
    if (s.length !== total || s.some((x, j) => n(x.Morceau) !== j + 1 || x.id !== tri[i].id + j || n(x.Marque) !== n(tri[i].Marque))) continue;
    r.push({ marque: n(tri[i].Marque), premiere: tri[i].id, ids: s.map((x) => x.id), contenu: s.map((x) => t(x.Contenu)).join(""), auteur: t(tri[i].Auteur), moment: n(tri[i].Moment) });
    i += total - 1;
  }
  return r;
}

/**
 * §CLASSEURS-MENAGE — Les photos à garder : les trois dernières, et la dernière de chaque jour pendant un mois.
 * Le journal d'avant la plus ancienne photo gardée ne sert plus à rien.
 */
export function photosDeTrop(photos: { ids: number[]; marque: number; moment: number }[], maintenant: number): { photos: number[]; journalJusqua: number } {
  const jours = new Set<number>();
  const gardees = new Set<number>();
  for (let i = photos.length - 1; i >= 0; i--) {
    const jour = Math.floor(photos[i].moment / 86400);
    const recente = maintenant - photos[i].moment < 31 * 86400;
    if (i >= photos.length - 3 || (recente && !jours.has(jour))) gardees.add(i);
    jours.add(jour);
  }
  const restantes = photos.filter((_, i) => gardees.has(i));
  return { photos: photos.flatMap((p, i) => (gardees.has(i) ? [] : p.ids)), journalJusqua: restantes.length ? Math.min(...restantes.map((p) => p.marque)) : 0 };
}

export function versLigneClasseur(l: Brute): LigneClasseur {
  let gestes: Op[] = [];
  try {
    gestes = deballer<Op[]>(t(l.Gestes));
  } catch {
    /* une ligne abîmée à la main ne doit pas empêcher d'ouvrir le classeur */
  }
  return { id: l.id, base: n(l.Base), gestes, client: t(l.Client), envoi: n(l.Envoi), auteur: t(l.Auteur), moment: n(l.Moment), quoi: t(l.Quoi) };
}

export interface PresenceClasseur extends Pick<Presence, "id" | "email" | "client" | "moment"> {
  classeur: number;
  vue: Vue | null;
}
export function versPresenceClasseur(l: Brute): PresenceClasseur {
  let vue: Vue | null = null;
  try {
    vue = JSON.parse(t(l.Selection)) as Vue;
  } catch {
    /* sans case choisie */
  }
  return { id: l.id, classeur: n(l.Classeur), email: t(l.Email), client: t(l.Client), moment: n(l.Moment), vue };
}
/** Les collègues présents sur un classeur en ce moment, une fois chacun ; `monClient` : l'onglet à ne pas compter. */
export function presentsSur(toutes: PresenceClasseur[], classeur: number, monClient: string, maintenant: number): PresenceClasseur[] {
  const ici = new Map(toutes.map((p) => [p.id, p]));
  return presencesActives(toutes.map((p) => ({ ...p, procedure: p.classeur, ancre: 0, tete: 0, version: 0 })), classeur, monClient, maintenant).map((p) => ici.get(p.id)!);
}
