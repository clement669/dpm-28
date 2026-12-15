/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §REPERES — Version 0.26.0 (lot 17a) : les repères.
 *
 * Un repère désigne un endroit précis de l'outil, comme un repère sur une carte : une fiche de
 * l'annuaire, une commune, une vue de la carte (centre, zoom, zones, catégories, sélection), un
 * point placé sur la carte, un dossier, une tâche, un jalon, un document ou une procédure. Il sait
 * ce qu'il désigne (sa cible), comment s'afficher (une pastille : icône, titre, détail) et comment
 * y ramener (un lien interne). On les range dans des listes (favoris, listes nommées, personnelles
 * ou partagées) et dans le contexte des dossiers ; demain, on les enverra dans le tchat.
 *
 * Les choses désignées vivent leur vie : une école ferme, un dossier est supprimé. Le repère garde
 * le titre et le détail de son dernier affichage ; il les montre quand sa cible a disparu (dans un
 * dossier clos, l'école fermée reste lisible), et les listes le taisent tout simplement
 * (§REPERES-RESOUDRE). Jamais de page « contenu introuvable ».
 *
 * Ce fichier ne contient que des règles (testées dans lot026.test.ts) ; les écritures sont dans
 * src/hooks/useReperes.ts, l'affichage dans src/components/Reperes.tsx.
 */
import type { Action } from "../donnees/actions";
import type { Couche } from "./carte";
import { nomOutil } from "./marque";

export type TypeRepere = "fiche" | "commune" | "carte" | "point" | "dossier" | "tache" | "jalon" | "ecrit" | "page";

/** La vue de la carte qu'un repère retient. */
export interface VueCarte {
  lat: number;
  lon: number;
  zoom: number;
  couche: Couche;
  /** Catégories d'établissements affichées ; vide : toutes. */
  categories: string[];
  /** Ce qui était choisi : une fiche, une commune, une zone. */
  selection?: { type: "fiche" | "commune" | "zone"; cle: string };
}

export interface Repere {
  type: TypeRepere;
  cible: Record<string, unknown>;
  /** Titre et détail tels qu'ils s'affichaient quand le repère a été posé (ou vu pour la dernière fois). */
  titre: string;
  detail: string;
}

/** Une ligne de la table Reperes. */
export interface LigneRepere extends Repere {
  id: number;
  cle: string;
  creePar: string;
  creeLe: number | null;
}

export interface Liste {
  id: number;
  nom: string;
  proprietaire: string;
  partagee: boolean;
  favoris: boolean;
  ordre: number;
  description: string;
  creeLe: number | null;
}

export interface Placement {
  id: number;
  repere: number;
  liste: number;
  dossier: number;
  tache: number;
  jalon: number;
  modele: number;
  note: string;
  ordre: number;
  ajoutePar: string;
  ajouteLe: number | null;
}

/** Où ranger un repère : une liste, ou le contexte d'un dossier (global), d'une tâche ou d'un jalon (local), ou d'un modèle. */
export type Destination = { liste: number } | { dossier: number; tache?: number; jalon?: number } | { modele: number };

const num = (v: unknown) => (typeof v === "number" ? v : Number(v));
const arrondi = (x: number, n: number) => Math.round(x * 10 ** n) / 10 ** n;

/**
 * §REPERES-CLE — Ce qui identifie la chose désignée : deux repères de même clé sont le même, une
 * école mise en favori et ajoutée au contexte d'un dossier ne fait qu'une ligne de Reperes.
 */
export function cleRepere(r: Pick<Repere, "type" | "cible">): string {
  const c = r.cible;
  switch (r.type) {
    case "fiche":
      return `fiche:${c.cle}`;
    case "commune":
      return `commune:${c.code}`;
    case "point":
      return `point:${arrondi(num(c.lat), 5)},${arrondi(num(c.lon), 5)}`;
    case "dossier":
      return `dossier:${c.id}`;
    case "tache":
      return `tache:${c.id}`;
    case "jalon":
      return `jalon:${c.id}`;
    case "ecrit":
      return `ecrit:${c.id}`;
    case "page":
      return `page:${c.adresse}`;
    case "carte": {
      const v = c as unknown as VueCarte;
      return `carte:${arrondi(v.lat, 4)},${arrondi(v.lon, 4)},${v.zoom}:${v.couche}:${[...(v.categories ?? [])].sort().join(",")}:${v.selection ? `${v.selection.type}/${v.selection.cle}` : ""}`;
    }
  }
}

/** §REPERES-VUE-CARTE — Une vue de la carte, dans l'adresse : « #/carte/vue/<JSON encodé> ». */
export function encoderVue(v: VueCarte): string {
  return encodeURIComponent(JSON.stringify({ ...v, lat: arrondi(v.lat, 5), lon: arrondi(v.lon, 5) }));
}

export function decoderVue(s: string): VueCarte | null {
  try {
    // Le routeur a déjà décodé l'adresse une fois ; un lien copié tel quel peut l'être encore.
    let o: Partial<VueCarte>;
    try {
      o = JSON.parse(s);
    } catch {
      o = JSON.parse(decodeURIComponent(s));
    }
    if (!Number.isFinite(o.lat) || !Number.isFinite(o.lon) || !Number.isFinite(o.zoom)) return null;
    const sel = o.selection && typeof o.selection.cle === "string" && ["fiche", "commune", "zone"].includes(o.selection.type) ? o.selection : undefined;
    return { lat: o.lat!, lon: o.lon!, zoom: o.zoom!, couche: (o.couche ?? "aucune") as Couche, categories: Array.isArray(o.categories) ? o.categories.map(String) : [], selection: sel };
  } catch {
    return null;
  }
}

/** Le lien interne qui ramène au repère. */
export function lienRepere(r: Pick<Repere, "type" | "cible">): string {
  const c = r.cible;
  switch (r.type) {
    case "fiche":
      return `#/annuaire/${encodeURIComponent(String(c.cle))}`;
    case "commune":
      return `#/carte/commune/${c.code}`;
    case "carte":
      return `#/carte/vue/${encoderVue(c as unknown as VueCarte)}`;
    case "point":
      return `#/carte/point/${arrondi(num(c.lat), 6)},${arrondi(num(c.lon), 6)}/${encodeURIComponent(String(c.nom ?? ""))}`;
    case "dossier":
      return `#/dossiers/${c.id}`;
    case "tache":
    case "jalon":
      return `#/dossiers/${c.dossier}`;
    case "ecrit":
      return `#/${c.nature === "Procédure" ? "procedures" : "documents"}/${c.id}`;
    case "page":
      return String(c.adresse || "#/");
  }
}

export const ICONES_REPERE: Record<TypeRepere, string> = {
  fiche: "fr-icon-building-line",
  commune: "fr-icon-map-pin-2-line",
  carte: "fr-icon-road-map-line",
  point: "fr-icon-map-pin-2-fill",
  dossier: "fr-icon-folder-2-line",
  tache: "fr-icon-checkbox-circle-line",
  jalon: "fr-icon-flag-line",
  ecrit: "fr-icon-file-text-line",
  page: "fr-icon-window-line",
};

export const NATURES_REPERE: Record<TypeRepere, string> = {
  fiche: "Fiche de l'annuaire",
  commune: "Commune",
  carte: "Vue de la carte",
  point: "Point sur la carte",
  dossier: "Dossier",
  tache: "Tâche",
  jalon: "Jalon",
  ecrit: "Écrit",
  page: "Page de l'outil",
};

/** Ce qu'il faut savoir de l'outil pour afficher un repère à jour. */
export interface ContexteRepere {
  /** Fiches de l'annuaire par clé ; null tant que l'annuaire n'est pas lu (rien n'est alors déclaré disparu). */
  fiches: Map<string, { nom: string; commune: string; uai: string; categorie: string }> | null;
  communes: Map<string, string>;
  dossiers: Map<number, { titre: string; avancement: string }>;
  taches: Map<number, { titre: string; dossier: number }>;
  jalons: Map<number, { titre: string; dossier: number }>;
  ecrits: Map<number, { titre: string; nature: string; retire: boolean }>;
  icones?: Record<string, string>;
}

export interface RepereAffiche {
  titre: string;
  detail: string;
  icone: string;
  lien: string;
  /** La cible n'existe plus (école fermée, dossier supprimé) : on montre ce qu'on en savait. */
  disparu: boolean;
}

/**
 * §REPERES-RESOUDRE — Le repère tel qu'il s'affiche aujourd'hui : titre et détail à jour quand la
 * cible existe encore, ceux qu'il avait gardés sinon (avec « disparu »).
 */
export function resoudre(r: Repere, ctx: ContexteRepere): RepereAffiche {
  const c = r.cible;
  const base = { titre: r.titre || NATURES_REPERE[r.type], detail: r.detail, icone: ICONES_REPERE[r.type], lien: lienRepere(r), disparu: false };
  switch (r.type) {
    case "fiche": {
      if (!ctx.fiches) return base;
      const f = ctx.fiches.get(String(c.cle));
      if (!f) return { ...base, disparu: true };
      return { ...base, titre: f.nom, detail: [f.commune, f.uai].filter(Boolean).join(" · "), icone: ctx.icones?.[f.categorie] ?? base.icone };
    }
    case "commune": {
      const n = ctx.communes.get(String(c.code));
      return n ? { ...base, titre: n } : base;
    }
    case "dossier": {
      const d = ctx.dossiers.get(num(c.id));
      return d ? { ...base, titre: d.titre, detail: d.avancement } : { ...base, disparu: true };
    }
    case "tache":
    case "jalon": {
      const t = (r.type === "tache" ? ctx.taches : ctx.jalons).get(num(c.id));
      if (!t) return { ...base, disparu: true };
      const d = ctx.dossiers.get(t.dossier);
      return { ...base, titre: t.titre, detail: d ? `${r.type === "tache" ? "Tâche" : "Jalon"} · ${d.titre}` : base.detail, lien: `#/dossiers/${t.dossier}` };
    }
    case "ecrit": {
      const e = ctx.ecrits.get(num(c.id));
      if (!e || e.retire) return { ...base, disparu: true };
      return { ...base, titre: e.titre || "Sans titre", detail: e.nature === "Procédure" ? "Procédure" : "Document", icone: e.nature === "Procédure" ? "fr-icon-book-2-line" : base.icone, lien: lienRepere({ type: "ecrit", cible: { ...c, nature: e.nature } }) };
    }
    case "page":
      // 0.28.3 : un événement du calendrier partagé depuis la messagerie garde son pictogramme.
      return String(c.adresse).startsWith("#/calendrier") ? { ...base, icone: "fr-icon-calendar-event-line" } : base;
    default:
      return base;
  }
}

/** Le texte « disparu », selon ce que désignait le repère. */
export function texteDisparu(type: TypeRepere): string {
  if (type === "fiche") return "Ne figure plus dans l'annuaire (établissement fermé ?)";
  if (type === "ecrit") return "Écrit retiré";
  return "Supprimé depuis";
}

/** L'ordre à donner à un élément ajouté en fin de liste. */
export const ordreSuivant = (placements: Placement[]) => Math.max(0, ...placements.map((p) => p.ordre)) + 1;

/** Les placements d'une destination, dans l'ordre. */
export function placementsDe(placements: Placement[], d: Destination): Placement[] {
  const ok = (p: Placement) =>
    "liste" in d
      ? p.liste === d.liste
      : "modele" in d
        ? p.modele === d.modele
        : p.dossier === d.dossier && p.tache === (d.tache ?? 0) && p.jalon === (d.jalon ?? 0) && !p.liste && !p.modele;
  return placements.filter(ok).sort((a, b) => a.ordre - b.ordre || a.id - b.id);
}

/** Les valeurs Grist d'une destination. */
export function valeursDestination(d: Destination): Record<string, number> {
  if ("liste" in d) return { Liste: d.liste };
  if ("modele" in d) return { Modele: d.modele };
  return { Dossier: d.dossier, Tache: d.tache ?? 0, Jalon: d.jalon ?? 0 };
}

/**
 * §REPERES-REORDONNER — Les actions qui déplacent un élément d'une liste à la position voulue
 * (glisser-déposer) : seuls les éléments dont le rang change sont réécrits.
 */
export function actionsReordonner(ordonnes: Placement[], id: number, versIndex: number): Action[] {
  const ids = ordonnes.map((p) => p.id).filter((x) => x !== id);
  ids.splice(Math.max(0, Math.min(versIndex, ids.length)), 0, id);
  const actions: Action[] = [];
  ids.forEach((pid, i) => {
    const p = ordonnes.find((x) => x.id === pid)!;
    if (p.ordre !== i + 1) actions.push(["UpdateRecord", "Placements", pid, { Ordre: i + 1 }]);
  });
  return actions;
}

/** Les listes qu'un agent voit : les siennes (favoris d'abord), puis celles que l'équipe partage. */
export function listesVisibles(listes: Liste[], email: string): { miennes: Liste[]; equipe: Liste[]; favoris: Liste | undefined } {
  const moi = email.toLowerCase();
  const miennes = listes.filter((l) => l.proprietaire.toLowerCase() === moi);
  const tri = (a: Liste, b: Liste) => a.ordre - b.ordre || a.nom.localeCompare(b.nom, "fr");
  return {
    favoris: miennes.find((l) => l.favoris),
    miennes: miennes.filter((l) => !l.favoris).sort(tri),
    equipe: listes.filter((l) => l.partagee && !l.favoris && l.proprietaire.toLowerCase() !== moi).sort(tri),
  };
}

/** Un agent peut-il modifier une liste ? La sienne toujours ; une liste partagée, tout le monde y ajoute et en retire. */
export const peutModifierListe = (l: Liste, email: string) => l.proprietaire.toLowerCase() === email.toLowerCase() || l.partagee;
/** Renommer, partager ou supprimer une liste : son auteur seulement (et l'administrateur). */
export const peutGererListe = (l: Liste, email: string, admin: boolean) => l.proprietaire.toLowerCase() === email.toLowerCase() || (admin && l.partagee);

/** §REPERES-FABRIQUES — Les repères des choses courantes. */
export const repereFiche = (f: { cle: string; nom: string; commune: string; uai: string }): Repere => ({ type: "fiche", cible: { cle: f.cle }, titre: f.nom, detail: [f.commune, f.uai].filter(Boolean).join(" · ") });
export const repereCommune = (code: string, nom: string): Repere => ({ type: "commune", cible: { code }, titre: nom, detail: `Commune · ${code}` });
export const reperePoint = (lat: number, lon: number, nom: string): Repere => ({ type: "point", cible: { lat, lon, nom }, titre: nom || "Point sur la carte", detail: `${lat.toFixed(5)}, ${lon.toFixed(5)}` });
export const repereDossier = (d: { id: number; titre: string; avancement?: string }): Repere => ({ type: "dossier", cible: { id: d.id }, titre: d.titre, detail: d.avancement ?? "" });
export const repereTache = (t: { id: number; titre: string; dossier: number }, titreDossier: string): Repere => ({ type: "tache", cible: { id: t.id, dossier: t.dossier }, titre: t.titre, detail: `Tâche · ${titreDossier}` });
export const repereJalon = (j: { id: number; titre: string; dossier: number }, titreDossier: string): Repere => ({ type: "jalon", cible: { id: j.id, dossier: j.dossier }, titre: j.titre, detail: `Jalon · ${titreDossier}` });
export const repereEcrit = (p: { id: number; titre: string; nature: string }): Repere => ({ type: "ecrit", cible: { id: p.id, nature: p.nature }, titre: p.titre || "Sans titre", detail: p.nature === "Procédure" ? "Procédure" : "Document" });
/** 0.28.0 : une page de l'outil, quand rien de plus précis n'est à l'écran (« où j'en suis », par défaut). */
export const reperePage = (adresse: string, titre: string): Repere => ({ type: "page", cible: { adresse }, titre: titre || nomOutil(), detail: "Page de l'outil" });
export const repereVue = (v: VueCarte, titre: string, detail: string): Repere => ({ type: "carte", cible: v as unknown as Record<string, unknown>, titre, detail });

/**
 * §CONTEXTE-REPRISE — Les actions qui reprennent un contexte dans un nouveau dossier (édition
 * suivante, dossier créé d'après un modèle) : les éléments globaux choisis, et le contexte local
 * des tâches et des jalons repris, rattaché à leur nouvelle tâche ou nouveau jalon (retrouvés par
 * leur intitulé). Rien n'est copié deux fois.
 */
export function actionsReprendreContexte(
  globaux: Placement[],
  locaux: Placement[],
  dossier: number,
  titresSource: { taches: Map<number, string>; jalons: Map<number, string> },
  nouveaux: { taches: Map<string, number>; jalons: Map<string, number> },
  quand: number,
): Action[] {
  const actions: Action[] = [];
  const vus = new Set<string>();
  const ajouter = (p: Placement, tache: number, jalon: number, ordre: number) => {
    const cle = `${p.repere}:${tache}:${jalon}`;
    if (vus.has(cle)) return;
    vus.add(cle);
    actions.push(["AddRecord", "Placements", null, { Repere: p.repere, Dossier: dossier, Tache: tache, Jalon: jalon, Note: p.note, Ordre: ordre, AjouteLe: quand }]);
  };
  globaux.forEach((p, i) => ajouter(p, 0, 0, i + 1));
  const cle = (t: string) => t.trim().toLowerCase();
  for (const p of locaux) {
    const tache = p.tache ? nouveaux.taches.get(cle(titresSource.taches.get(p.tache) ?? "")) ?? 0 : 0;
    const jalon = p.jalon ? nouveaux.jalons.get(cle(titresSource.jalons.get(p.jalon) ?? "")) ?? 0 : 0;
    if (tache || jalon) ajouter(p, tache, jalon, p.ordre);
  }
  return actions;
}

/** Les actions qui remplacent le contexte d'un modèle par le contexte global d'un dossier. */
export function actionsContexteModele(modele: number, actuels: Placement[], globaux: Placement[], quand: number): Action[] {
  return [
    ...actuels.map((p) => ["RemoveRecord", "Placements", p.id] as Action),
    ...globaux.map((p, i) => ["AddRecord", "Placements", null, { Repere: p.repere, Modele: modele, Note: p.note, Ordre: i + 1, AjouteLe: quand }] as Action),
  ];
}
