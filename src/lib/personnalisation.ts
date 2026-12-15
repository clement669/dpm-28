/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §PERSONNALISATION-REGLES — La personnalisation visuelle (lot 10) : avatar, thème, couleur
 * d'accent, tuiles de l'accueil, raccourcis. Tout est rangé dans les réglages de l'agent.
 *
 * La couleur d'accent ne touche que le décoratif (fonds, icônes des titres, avatar) : les boutons et
 * les liens restent bleu France, comme le demandent les modalités du DSFR, et comme le veut le bon
 * sens (principe 14 de la charte : chacun chez soi, mais l'action reste lisible).
 */
import { nomOutil } from "./marque";

/**
 * Couleurs illustratives du DSFR proposées pour l'avatar et l'accent. Le bleu France n'y figure
 * pas : il est réservé aux boutons et aux liens.
 */
export const TEINTES = [
  "blue-ecume", "blue-cumulus", "green-archipel", "green-menthe", "green-emeraude", "green-bourgeon", "green-tilleul-verveine",
  "yellow-tournesol", "yellow-moutarde", "orange-terre-battue", "pink-macaron", "pink-tuile", "purple-glycine", "brown-cafe-creme", "brown-caramel", "beige-gris-galet",
] as const;
export type Teinte = (typeof TEINTES)[number];

export const NOMS_TEINTES: Record<Teinte, string> = {
  "blue-ecume": "Écume", "blue-cumulus": "Cumulus", "green-archipel": "Archipel", "green-menthe": "Menthe",
  "green-emeraude": "Émeraude", "green-bourgeon": "Bourgeon", "green-tilleul-verveine": "Tilleul", "yellow-tournesol": "Tournesol",
  "yellow-moutarde": "Moutarde", "orange-terre-battue": "Terre battue", "pink-macaron": "Macaron", "pink-tuile": "Tuile",
  "purple-glycine": "Glycine", "brown-cafe-creme": "Café crème", "brown-caramel": "Caramel", "beige-gris-galet": "Galet",
};

export const estTeinte = (v: unknown): v is Teinte => typeof v === "string" && (TEINTES as readonly string[]).includes(v);

/** Emojis proposés pour l'avatar : professionnels, sans visage réaliste ni symbole sensible. */
export const EMOJIS = [
  "🦊", "🐻", "🐼", "🐨", "🦁", "🐯", "🐸", "🐙", "🦉", "🐝", "🦋", "🐢", "🐬", "🦔", "🐧", "🦄",
  "🌻", "🌵", "🌳", "🍀", "🌈", "⭐", "🌙", "☀️", "🔥", "⚡", "❄️", "🌊", "🍎", "🍋", "🥐", "☕",
  "📚", "✏️", "📐", "🧭", "🎯", "🎨", "🎵", "🚀", "🧩", "🏔️", "⛵", "🚲", "🎈", "💡",
] as const;

/** Icônes DSFR proposées pour l'avatar. */
export const ICONES = [
  "fr-icon-star-line", "fr-icon-heart-line", "fr-icon-flashlight-line", "fr-icon-compass-3-line", "fr-icon-leaf-line", "fr-icon-sun-line",
  "fr-icon-moon-line", "fr-icon-anchor-line", "fr-icon-lightbulb-line", "fr-icon-book-2-line", "fr-icon-pencil-line", "fr-icon-palette-line",
  "fr-icon-music-2-line", "fr-icon-camera-line", "fr-icon-cup-line", "fr-icon-plant-line", "fr-icon-earth-line", "fr-icon-bike-line",
  "fr-icon-trophy-line", "fr-icon-award-line", "fr-icon-shield-line", "fr-icon-gamepad-line", "fr-icon-seedling-line", "fr-icon-sparkling-2-line",
] as const;

export type TypeAvatar = "initiales" | "emoji" | "icone" | "photo";

export interface ReglageAvatar {
  type: TypeAvatar;
  teinte: Teinte;
  /** Emoji, classe d'icône, ou image (data:image/jpeg;base64,…). */
  valeur: string;
}

function hachage(cle: string): number {
  let somme = 0;
  for (const c of cle) somme = (Math.imul(somme, 31) + c.charCodeAt(0)) >>> 0;
  return somme;
}

/**
 * Avatar par défaut, tant que la personne n'a rien choisi : « tiré au hasard » une fois pour
 * toutes à partir de son adresse (il ne change donc jamais d'un jour à l'autre). Les teintes
 */
export function avatarParDefaut(email: string): ReglageAvatar {
  const h = hachage(email.trim().toLowerCase());
  const teinte = TEINTES[h % TEINTES.length];
  const tirage = (h >>> 8) % 4;
  if (tirage === 2) return { type: "emoji", teinte, valeur: EMOJIS[(h >>> 12) % EMOJIS.length] };
  if (tirage === 3) return { type: "icone", teinte, valeur: ICONES[(h >>> 12) % ICONES.length] };
  return { type: "initiales", teinte, valeur: "" };
}

const PHOTO = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;

export function lireAvatar(v: unknown): ReglageAvatar | null {
  const o = v && typeof v === "object" ? (v as Record<string, unknown>) : null;
  if (!o || !estTeinte(o.teinte)) return null;
  const valeur = typeof o.valeur === "string" ? o.valeur : "";
  if (o.type === "initiales") return { type: "initiales", teinte: o.teinte, valeur: "" };
  if (o.type === "emoji" && (EMOJIS as readonly string[]).includes(valeur)) return { type: "emoji", teinte: o.teinte, valeur };
  if (o.type === "icone" && (ICONES as readonly string[]).includes(valeur)) return { type: "icone", teinte: o.teinte, valeur };
  if (o.type === "photo" && PHOTO.test(valeur) && valeur.length < 60_000) return { type: "photo", teinte: o.teinte, valeur };
  return null;
}

export type Theme = "clair" | "sombre" | "systeme";
export const lireTheme = (v: unknown): Theme => (v === "sombre" || v === "systeme" ? v : "clair");

/** Thème effectif (« système » suit le réglage de l'ordinateur ou du téléphone). */
export function themeEffectif(t: Theme, sombreSysteme: boolean): "light" | "dark" {
  return t === "sombre" || (t === "systeme" && sombreSysteme) ? "dark" : "light";
}

/** Variables CSS de la couleur d'accent (décor seulement). */
export function variablesAccent(t: Teinte): Record<string, string> {
  return {
    "--accent-fond": `var(--background-contrast-${t})`,
    "--accent-texte": `var(--text-label-${t})`,
    "--accent-plein": `var(--border-plain-${t})`,
  };
}

// ---------------------------------------------------------------------------
// Tuiles de l'accueil

export interface ReglageTuiles {
  /** Ordre choisi (identifiants) ; les tuiles absentes de la liste suivent dans l'ordre d'origine. */
  ordre: string[];
  masquees: string[];
}

/** Ordonne et filtre les tuiles selon les réglages. */
export function ordonnerTuiles<T extends { id: string }>(tuiles: T[], r: ReglageTuiles): { visibles: T[]; masquees: T[] } {
  const rang = (id: string) => {
    const i = r.ordre.indexOf(id);
    return i < 0 ? r.ordre.length + tuiles.findIndex((t) => t.id === id) : i;
  };
  const triees = [...tuiles].sort((a, b) => rang(a.id) - rang(b.id));
  return { visibles: triees.filter((t) => !r.masquees.includes(t.id)), masquees: triees.filter((t) => r.masquees.includes(t.id)) };
}

/** Déplace une tuile d'un cran (‑1 : vers la gauche, +1 : vers la droite) parmi les visibles. */
export function deplacer(ids: string[], id: string, sens: -1 | 1): string[] {
  const i = ids.indexOf(id);
  const j = i + sens;
  if (i < 0 || j < 0 || j >= ids.length) return ids;
  const r = [...ids];
  [r[i], r[j]] = [r[j], r[i]];
  return r;
}

/** Place une tuile à la position d'une autre (glisser-déposer). */
export function placer(ids: string[], id: string, cible: string): string[] {
  if (id === cible) return ids;
  const r = ids.filter((x) => x !== id);
  r.splice(r.indexOf(cible) + (ids.indexOf(id) < ids.indexOf(cible) ? 1 : 0), 0, id);
  return r;
}

// ---------------------------------------------------------------------------
// Raccourcis

export interface Raccourci {
  titre: string;
  /** « #/dossiers/12 » (page de l'outil) ou « https://… » (site extérieur). */
  adresse: string;
}

export const MAX_RACCOURCIS = 12;

/** Adresse acceptée : page de l'outil ou site web (jamais de « javascript: » ni autre schéma). */
export function adresseValide(a: string): string | null {
  const t = a.trim();
  if (/^#\/[\w\-/]*$/.test(t)) return t;
  const avecSchema = /^[a-z]+:/i.test(t) ? t : `https://${t}`;
  try {
    const u = new URL(avecSchema);
    return (u.protocol === "https:" || u.protocol === "http:") && u.hostname.includes(".") ? u.href : null;
  } catch {
    return null;
  }
}

export function lireRaccourcis(v: unknown): Raccourci[] {
  if (!Array.isArray(v)) return [];
  return v
    .filter((x): x is Raccourci => Boolean(x) && typeof x.titre === "string" && typeof x.adresse === "string" && Boolean(adresseValide(x.adresse)))
    .slice(0, MAX_RACCOURCIS)
    .map((x) => ({ titre: x.titre.slice(0, 60), adresse: adresseValide(x.adresse)! }));
}

/** Nom de site lisible (« docs.numerique.gouv.fr »), sans icône distante. */
export function domaine(adresse: string): string {
  if (adresse.startsWith("#/")) return nomOutil();
  try {
    return new URL(adresse).hostname.replace(/^www\./, "");
  } catch {
    return adresse;
  }
}

// ---------------------------------------------------------------------------
// Météo des dossiers

export const METEOS = [
  { valeur: "Ensoleillé", emoji: "☀️", libelle: "Tout va bien" },
  { valeur: "Nuageux", emoji: "⛅", libelle: "Quelques nuages" },
  { valeur: "Orageux", emoji: "🌧️", libelle: "Ça se complique" },
] as const;

export const defMeteo = (v: string) => METEOS.find((m) => m.valeur === v);
