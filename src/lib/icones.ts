/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §ECRITS-ICONES — Version 0.29.8 : les icônes qu'on insère dans un document ou une procédure.
 *
 * Le catalogue (public/icones/catalogue.json, fabriqué par outils/icones.mjs) réunit les icônes du
 * DSFR et celles de Remix Icon 4.5.0 qui n'y sont pas : environ 3 000. Il ne se charge qu'à la
 * première ouverture du choix des icônes (400 Ko compressés), puis le navigateur le garde.
 *
 * Une icône insérée garde son dessin dans le document lui-même : elle s'affiche partout (éditeur,
 * historique, impression, Word, PDF) sans le catalogue, et ne change pas si le DSFR redessine
 * un jour la sienne. Elle prend la couleur et la taille du texte qui l'entoure.
 */
import { normaliser } from "../donnees/valeurs";

export interface Icone {
  nom: string;
  /** 0 : DSFR ; 1 : Remix Icon. */
  jeu: number;
  famille: number;
  /** Mots-clés français. */
  mots: string;
  /** Le contenu de la balise svg (grille de 24 × 24). */
  dessin: string;
  /** Pour la recherche : nom et mots-clés, sans accents. */
  cle: string;
  /** Plein (« fill ») ou contour (« line »). */
  plein: boolean;
}

export interface Catalogue {
  familles: { id: string; libelle: string }[];
  jeux: string[];
  icones: Icone[];
}

let chargement: Promise<Catalogue> | null = null;

/** Le catalogue, chargé une fois. */
export function chargerCatalogue(): Promise<Catalogue> {
  chargement ??= (async () => {
    const racine = import.meta.env.DEV ? new URL("/", location.href).href : new URL("../", import.meta.url).href;
    const r = await fetch(new URL(`icones/catalogue.json?v=${typeof __VERSION__ === "string" ? __VERSION__ : "dev"}`, racine));
    if (!r.ok) throw new Error(`catalogue des icônes : ${r.status}`);
    const brut = (await r.json()) as { familles: [string, string][]; jeux: string[]; icones: [string, number, number, string, string][] };
    return {
      familles: brut.familles.map(([id, libelle]) => ({ id, libelle })),
      jeux: brut.jeux,
      icones: brut.icones.map(([nom, jeu, famille, mots, dessin]) => ({
        nom, jeu, famille, mots, dessin,
        cle: normaliser(`${nom.replace(/-/g, " ")} ${mots}`),
        plein: nom.endsWith("-fill"),
      })),
    };
  })();
  chargement.catch(() => (chargement = null));
  return chargement;
}

/** Les icônes qui répondent à tous les mots tapés (début de mot), les DSFR d'abord. */
export function chercherIcones(icones: Icone[], requete: string, filtre: { famille?: number; style?: "line" | "fill" | "" } = {}): Icone[] {
  const mots = normaliser(requete).split(" ").filter(Boolean);
  return icones.filter((i) => {
    if (filtre.famille !== undefined && filtre.famille >= 0 && i.famille !== filtre.famille) return false;
    if (filtre.style === "fill" && !i.plein) return false;
    if (filtre.style === "line" && i.plein) return false;
    return mots.every((m) => i.cle.includes(` ${m}`) || i.cle.startsWith(m));
  });
}

/** Le svg complet d'une icône, dans une couleur donnée (currentColor par défaut). */
export function svgIcone(dessin: string, couleur = "currentColor", taille?: number): string {
  const t = taille ? ` width="${taille}" height="${taille}"` : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"${t} fill="${couleur}">${dessin}</svg>`;
}

/** L'image CSS d'une icône (pour un masque : la couleur vient du texte). */
export function urlIcone(dessin: string): string {
  return `url("data:image/svg+xml,${encodeURIComponent(svgIcone(dessin, "#000"))}")`;
}

/** Un libellé lisible : le premier mot-clé français, sinon le nom sans « -line ». */
export function libelleIcone(nom: string, mots: string): string {
  const fr = mots.split(" ")[0];
  return fr || nom.replace(/-(line|fill)$/, "").replace(/^fr--/, "").replace(/-/g, " ");
}

/* Les dernières icônes choisies, sur ce poste (douze au plus). */
const CLE_RECENTES = "pilotage-dpm:icones-recentes";
export function iconesRecentes(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(CLE_RECENTES) ?? "[]");
    return Array.isArray(v) ? v.filter((x) => typeof x === "string").slice(0, 12) : [];
  } catch {
    return [];
  }
}
export function retenirIcone(nom: string) {
  try {
    localStorage.setItem(CLE_RECENTES, JSON.stringify([nom, ...iconesRecentes().filter((x) => x !== nom)].slice(0, 12)));
  } catch {
    /* stockage indisponible : tant pis */
  }
}

/**
 * L'icône dessinée en PNG (pour Word et le PDF), à la couleur voulue. Taille en pixels (carrée) :
 * 4 fois la taille affichée suffit pour une impression nette.
 */
export async function pngIcone(dessin: string, couleur: string, px = 128): Promise<Uint8Array> {
  const img = new Image();
  img.src = `data:image/svg+xml,${encodeURIComponent(svgIcone(dessin, couleur, px))}`;
  await img.decode();
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = px;
  canvas.getContext("2d")!.drawImage(img, 0, 0, px, px);
  const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, "image/png"));
  if (!blob) throw new Error("icône : dessin impossible");
  return new Uint8Array(await blob.arrayBuffer());
}
