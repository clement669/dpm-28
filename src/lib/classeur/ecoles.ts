/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §CLASSEUR-ECOLES — Version 0.115.0 : les écoles de l'annuaire dans le tableur. Une liste d'établissements qui
 * répondent à des critères devient un tableau ; une colonne d'UAI se complète ; un tableau venu de l'annuaire se
 * remet à jour. Les valeurs sont écrites en clair : un classeur envoyé à l'extérieur reste lisible sans l'outil.
 *
 * Chaque colonne remplie ainsi garde le nom de la donnée qu'elle montre (`champ`), et le tableau ses critères
 * (`source`) : c'est ce qui permet de l'actualiser, même si ses colonnes ont été renommées ou déplacées.
 */
import { Categorie, Fiche, normaliser } from "../annuaire";
import { CHAMPS_ANNUAIRE, colonneParTitre, colonneUai, rapprocher, UAI } from "../annuaireOutils";
import { Constat, COLONNES_CONSTAT, NIVEAUX, territoireRural } from "../constat";
import type { CleConstat } from "../constat";
import type { Zones } from "../publipostage";
import { Classeur, estErreur, Feuille, TableauNomme, Valeur } from "./modele";
import { nomTableau, STYLE_DEFAUT } from "./objetTableau";
import { Contenu, Op } from "./operations";
import { aDesTitres, region, sansTotal, valeurDe } from "./parcourir";
import { cle, dansPlage, Plage } from "./refs";
import { corps } from "./tableaux";

/** Tout ce que l'outil sait des établissements, réuni une fois pour toutes. */
export interface Savoir {
  fiches: Fiche[];
  uai: Map<string, Fiche>;
  mairies: Map<string, Fiche>;
  constats: Map<string, Constat>;
  zones: Zones;
  /** La rentrée du constat d'effectifs, ou "" s'il n'y en a pas. */
  rentree: string;
}
export function reunir(fiches: Fiche[], constats: Constat[], zones: Zones): Savoir {
  const rentree = constats.reduce((a, c) => (c.rentree > a ? c.rentree : a), "");
  const mairies = new Map<string, Fiche>();
  for (const f of fiches) if (f.categorie === "mairie" && (!mairies.has(f.codeCommune) || f.nature === "Mairie")) mairies.set(f.codeCommune, f);
  return { fiches, uai: new Map(fiches.filter((f) => f.uai).map((f) => [f.uai.toUpperCase(), f])), mairies, constats: new Map(constats.filter((c) => c.rentree === rentree).map((c) => [c.uai.toUpperCase(), c])), zones, rentree };
}

/** §CLASSEUR-ECOLES-CHAMPS — Une donnée qu'on peut écrire dans une colonne, ou dont on peut faire un critère. */
export interface ChampEcole {
  id: string;
  libelle: string;
  groupe: "Établissement" | "Effectifs" | "Contexte" | "Mairie";
  nombre?: true;
  valeur: (f: Fiche, s: Savoir) => string | number | null;
  /** Plusieurs valeurs possibles à la fois (les collèges d'une ville partagée) : le critère accepte l'une d'elles. */
  toutes?: (f: Fiche, s: Savoir) => string[];
}
const zonesDe = (z: Map<string, { libelle: string }[]>, f: Fiche) => (z.get(f.codeCommune) ?? []).map((x) => x.libelle);
const enZone = (id: string, libelle: string, propre: (f: Fiche) => string, zones: (s: Savoir) => Map<string, { libelle: string }[]>): ChampEcole => {
  // Une mairie n'a ni circonscription ni bassin à elle : ce sont ceux des écoles de sa commune.
  const toutes = (f: Fiche, s: Savoir) => (propre(f) ? [propre(f)] : zonesDe(zones(s), f));
  return { id, libelle, groupe: "Établissement", toutes, valeur: (f, s) => toutes(f, s).join(", ") };
};
const constat = (id: CleConstat, libelle: string, groupe: ChampEcole["groupe"] = "Effectifs"): ChampEcole => {
  const nombre = COLONNES_CONSTAT.find((c) => c.cle === id)!.nombre;
  return { id, libelle, groupe, ...(nombre ? { nombre: true as const } : {}), valeur: (f, s) => s.constats.get(f.uai)?.[id] ?? (nombre ? null : "") };
};
const mairie = (id: string, libelle: string, lire: (m: Fiche) => string): ChampEcole => ({ id, libelle, groupe: "Mairie", valeur: (f, s) => ((m) => (m ? lire(m) : ""))(s.mairies.get(f.codeCommune)) });
const REMPLACES: Record<string, ChampEcole> = {
  circonscription: enZone("circonscription", "Circonscription", (f) => f.circonscription, (s) => s.zones.circonscriptions),
  bassin: enZone("bassin", "Bassin", (f) => f.bassin, (s) => s.zones.bassins),
  educationPrioritaire: { id: "educationPrioritaire", libelle: "Éducation prioritaire", groupe: "Contexte", valeur: (f, s) => f.educationPrioritaire || s.constats.get(f.uai)?.educationPrioritaire || "" },
};
export const CHAMPS_ECOLE: ChampEcole[] = [
  ...CHAMPS_ANNUAIRE.filter((c) => c.id !== "educationPrioritaire").map((c): ChampEcole => REMPLACES[c.id] ?? { id: c.id, libelle: c.libelle, groupe: "Établissement", valeur: (f) => c.valeur(f) }),
  enZone("secteur", "Collège de secteur", () => "", (s) => s.zones.secteurs),
  constat("effTotal", "Élèves"),
  constat("clTotal", "Classes"),
  constat("moyEcole", "Élèves par classe"),
  ...NIVEAUX.map((n) => constat(n.cle, n.libelle)),
  constat("effMat", "Élèves en maternelle"),
  constat("clMat", "Classes maternelles"),
  constat("moyMat", "Élèves par classe maternelle"),
  constat("effElem", "Élèves en élémentaire"),
  constat("clElem", "Classes élémentaires"),
  constat("moyElem", "Élèves par classe élémentaire"),
  REMPLACES.educationPrioritaire,
  constat("ips", "IPS", "Contexte"),
  { id: "milieu", libelle: "Milieu", groupe: "Contexte", valeur: (f, s) => ({ U: "Urbain", R: "Rural" })[s.constats.get(f.uai)?.milieu ?? ""] ?? "" },
  constat("rpi", "RPI", "Contexte"),
  { id: "ter", libelle: "Territoire éducatif rural", groupe: "Contexte", valeur: (f, s) => ((t) => (t ? territoireRural(t) : ""))(s.constats.get(f.uai)?.ter ?? "") },
  mairie("maire", "Maire", (m) => m.responsable?.nom ?? ""),
  mairie("maireCivilite", "Civilité du maire", (m) => m.responsable?.civilite ?? ""),
  mairie("mairieTelephone", "Téléphone de la mairie", (m) => m.telephone),
  mairie("mairieCourriel", "Courriel de la mairie", (m) => m.courriel),
  mairie("mairieAdresse", "Adresse de la mairie", (m) => [...m.adresse, `${m.codePostal} ${m.commune}`.trim()].filter(Boolean).join(", ")),
];
const PAR_ID = new Map(CHAMPS_ECOLE.map((c) => [c.id, c]));
export const champEcole = (id: string | undefined) => (id === undefined ? undefined : PAR_ID.get(id));
/** Les données qui ont un sens pour ce genre d'établissement. */
export const champsPour = (categorie: Categorie): ChampEcole[] =>
  CHAMPS_ECOLE.filter((c) => (categorie === "ecole" ? true : categorie === "mairie" ? c.groupe === "Établissement" && !["uai", "statut"].includes(c.id) : c.groupe === "Établissement" || c.groupe === "Mairie"));

// ————— Critères
export type Comparaison = "est" | "contient" | "moins" | "plus" | "rempli" | "vide";
export interface Critere {
  champ: string;
  op: Comparaison;
  valeur: string;
}
export interface SourceEcoles {
  categorie: Categorie;
  criteres: Critere[];
}
export const COMPARAISONS: { id: Comparaison; libelle: string; pour: "nombre" | "texte" | "tous" }[] = [
  { id: "est", libelle: "est", pour: "tous" },
  { id: "contient", libelle: "contient", pour: "texte" },
  { id: "plus", libelle: "au moins", pour: "nombre" },
  { id: "moins", libelle: "au plus", pour: "nombre" },
  { id: "rempli", libelle: "est renseigné", pour: "tous" },
  { id: "vide", libelle: "n'est pas renseigné", pour: "tous" },
];
export const sansValeur = (op: Comparaison) => op === "rempli" || op === "vide";
const enNombre = (t: string) => (t.trim() ? Number(t.trim().replace(/\s/g, "").replace(",", ".")) : NaN);
/** Un critère à moitié rempli ne filtre pas encore. */
export const critereActif = (x: Critere) => Boolean(champEcole(x.champ)) && (sansValeur(x.op) || (champEcole(x.champ)!.nombre ? Number.isFinite(enNombre(x.valeur)) : Boolean(normaliser(x.valeur))));
export function repond(f: Fiche, x: Critere, s: Savoir): boolean {
  const c = champEcole(x.champ);
  if (!c || !critereActif(x)) return true;
  const v = c.valeur(f, s);
  if (x.op === "rempli" || x.op === "vide") return (v !== null && v !== "") === (x.op === "rempli");
  if (c.nombre) {
    // Une école sans effectif connu ne répond à aucun critère de nombre : ni « au plus 100 », ni « au moins ».
    if (typeof v !== "number") return false;
    const n = enNombre(x.valeur);
    return x.op === "plus" ? v >= n : x.op === "moins" ? v <= n : v === n;
  }
  // « Dreux ; Vernouillet » : l'une ou l'autre.
  const voulues = x.valeur.split(";").map(normaliser).filter(Boolean);
  const siennes = (c.toutes ? c.toutes(f, s) : [String(v ?? "")]).map(normaliser);
  return voulues.some((y) => siennes.some((z) => (x.op === "contient" ? z.includes(y) : z === y)));
}
export function choisirEcoles(s: Savoir, src: SourceEcoles): Fiche[] {
  return s.fiches
    .filter((f) => f.categorie === src.categorie && src.criteres.every((x) => repond(f, x, s)))
    .sort((a, b) => a.commune.localeCompare(b.commune, "fr") || a.nom.localeCompare(b.nom, "fr"));
}
/** Les valeurs que prend une donnée, pour les proposer. */
export function valeursPossibles(s: Savoir, categorie: Categorie, id: string): string[] {
  const c = champEcole(id);
  if (!c || c.nombre) return [];
  const r = new Set<string>();
  for (const f of s.fiches) if (f.categorie === categorie) for (const v of c.toutes ? c.toutes(f, s) : [String(c.valeur(f, s) ?? "")]) if (v) r.add(v);
  return [...r].sort((a, b) => a.localeCompare(b, "fr", { numeric: true }));
}
export const direSource = (src: SourceEcoles): string =>
  src.criteres.filter(critereActif).map((x) => `${champEcole(x.champ)!.libelle} ${COMPARAISONS.find((c) => c.id === x.op)!.libelle}${sansValeur(x.op) ? "" : ` ${x.valeur.trim()}`}`).join(", ");

// ————— Écrire
const contenu = (v: string | number | null): Contenu | null => (v === null || v === "" ? null : { v });
const ligne = (f: Fiche | undefined, champs: string[], s: Savoir) => champs.map((id) => (f ? (champEcole(id)?.valeur(f, s) ?? null) : null));
/** La donnée qui désigne l'établissement d'une ligne ; sans elle, le tableau ne s'actualise pas. */
export const cleDe = (categorie: Categorie) => (categorie === "mairie" ? "codeCommune" : "uai");

/** §CLASSEUR-ECOLES-INSERER — La liste, en tableau, à partir d'une case. `f` peut être une feuille qui vient d'être créée. */
export function insererEcoles(cl: Classeur, f: Pick<Feuille, "id" | "tableaux">, l: number, c: number, ecoles: Fiche[], champs: string[], src: SourceEcoles, s: Savoir): { gestes: Op[]; plage: Plage } {
  const noms = champs.map((id) => champEcole(id)!.libelle);
  const plage = { l1: l, c1: c, l2: l + Math.max(1, ecoles.length), c2: c + champs.length - 1 };
  const d: [number, number, Contenu | null][] = noms.map((n, i) => [l, c + i, { v: n }]);
  ecoles.forEach((e, i) => ligne(e, champs, s).forEach((v, j) => { const x = contenu(v); if (x) d.push([l + 1 + i, c + j, x]); }));
  const suivi = champs.includes(cleDe(src.categorie));
  const t: TableauNomme = {
    nom: nomTableau(cl, { ecole: "Écoles", college: "Collèges", lycee: "Lycées", autre: "Services", mairie: "Mairies" }[src.categorie]),
    plage, colonnes: noms.map((nom, i) => (suivi ? { nom, champ: champs[i] } : { nom })), titres: true, totaux: false, filtre: [], style: STYLE_DEFAUT, lignesAlternees: true,
    ...(suivi ? { source: { categorie: src.categorie, criteres: src.criteres.filter(critereActif) } } : {}),
  };
  return { gestes: [{ o: "cel", f: f.id, d }, { o: "prop", f: f.id, v: { tableaux: [...f.tableaux, t] } }], plage };
}

// ————— Compléter
export interface ACompleter {
  /** Les lignes de données, titres et total à part. */
  plage: Plage;
  titres: boolean;
  tableau?: string;
  /** La colonne des UAI, ou -1 si l'on se fie au nom et à la commune. */
  uai: number;
  fiches: (Fiche | undefined)[];
  parNom: number;
  inconnues: number;
}
const texteDe = (v: Valeur) => (v === null || estErreur(v) ? "" : String(v));
/** §CLASSEUR-ECOLES-COMPLETER — Les établissements qu'on reconnaît autour de cette case, ligne par ligne ; null s'il n'y en a aucun. */
export function reconnaitre(f: Feuille, l: number, c: number, s: Savoir): ACompleter | null {
  const t = f.tableaux.find((x) => dansPlage(x.plage, l, c));
  const r = t ? t.plage : sansTotal(f, region(f, l, c));
  const titres = t ? t.titres : aDesTitres(f, r);
  const plage = t ? corps(t) : { ...r, l1: r.l1 + (titres ? 1 : 0) };
  if (plage.l2 < plage.l1 || plage.l2 - plage.l1 > 5000 || plage.c2 - plage.c1 > 200) return null;
  const lu = (i: number, j: number) => texteDe(valeurDe(f, i, j)).trim();
  const lignes = Array.from({ length: plage.l2 - plage.l1 + 1 }, (_, i) => Array.from({ length: plage.c2 - plage.c1 + 1 }, (_, j) => lu(plage.l1 + i, plage.c1 + j)));
  // La colonne où l'on est, si elle porte des UAI ; sinon celle qui en a le plus.
  const ici = lignes.filter((x) => UAI.test(x[c - plage.c1] ?? "")).length;
  const u = ici && ici >= lignes.length / 3 ? c - plage.c1 : colonneUai(lignes, false);
  let nom = -1;
  let commune = -1;
  if (u < 0) {
    if (!titres) return null;
    const entetes = Array.from({ length: plage.c2 - plage.c1 + 1 }, (_, j) => lu(plage.l1 - 1, plage.c1 + j));
    commune = colonneParTitre(entetes, ["commune", "ville"]);
    nom = colonneParTitre(entetes, ["ecole", "etablissement", "nom", "college", "lycee"], [commune]);
    if (nom < 0) return null;
  }
  let parNom = 0;
  let inconnues = 0;
  const fiches = lignes.map((x) => {
    if (!x.some(Boolean)) return undefined;
    const y = rapprocher(s.fiches, s.uai, u >= 0 ? { uai: x[u] } : { nom: x[nom], commune: commune >= 0 ? x[commune] : "" });
    if (!y.fiche) return void inconnues++;
    if (y.mode === "nom") parNom++;
    return y.fiche;
  });
  return fiches.some(Boolean) ? { plage, titres, tableau: t?.nom, uai: u < 0 ? -1 : plage.c1 + u, fiches, parNom, inconnues } : null;
}
/** Écrit ces données dans les colonnes juste à droite, supposées libres. Dans un tableau, elles en font partie. */
export function completer(f: Feuille, a: ACompleter, champs: string[], s: Savoir): Op[] {
  const c = a.plage.c2 + 1;
  const d: [number, number, Contenu | null][] = [];
  const t = f.tableaux.find((x) => x.nom === a.tableau);
  const pris = new Set((t?.colonnes ?? []).map((x) => x.nom.toLocaleLowerCase("fr")));
  const noms = champs.map((id) => {
    const base = champEcole(id)!.libelle;
    let n = base;
    for (let i = 2; pris.has(n.toLocaleLowerCase("fr")); i++) n = `${base} ${i}`;
    pris.add(n.toLocaleLowerCase("fr"));
    return n;
  });
  if (a.titres) {
    const allure = t ? undefined : f.cel.get(cle(a.plage.l1 - 1, a.plage.c2))?.s;
    noms.forEach((n, j) => d.push([a.plage.l1 - 1, c + j, { v: n, ...(allure ? { s: allure } : {}) }]));
  }
  a.fiches.forEach((x, i) => ligne(x, champs, s).forEach((v, j) => { const y = contenu(v); if (y) d.push([a.plage.l1 + i, c + j, y]); }));
  const gestes: Op[] = [{ o: "cel", f: f.id, d }];
  if (t) {
    const suivi = a.uai >= 0;
    const colonnes = [...t.colonnes.map((x, i) => (suivi && t.plage.c1 + i === a.uai ? { ...x, champ: "uai" } : x)), ...noms.map((nom, j) => (suivi || t.colonnes.some((x) => x.champ === "uai") ? { nom, champ: champs[j] } : { nom }))];
    gestes.push({ o: "prop", f: f.id, v: { tableaux: f.tableaux.map((x) => (x === t ? { ...t, plage: { ...t.plage, c2: t.plage.c2 + champs.length }, colonnes } : x)) } });
  }
  return gestes;
}

// ————— Actualiser
export interface Actualisation {
  /** Les cases à réécrire. */
  d: [number, number, Contenu | null][];
  /** Des établissements qui répondent désormais aux critères, ou qu'on avait retirés du tableau. */
  neuves: Fiche[];
  /** Des lignes qui n'y répondent plus : elles restent, on le dit. */
  sorties: number;
}
/** §CLASSEUR-ECOLES-ACTUALISER — Ce qui a changé dans l'annuaire depuis que ce tableau a été rempli ; null s'il n'en vient pas. */
export function comparer(f: Feuille, t: TableauNomme, s: Savoir): Actualisation | null {
  const mairies = t.source?.categorie === "mairie";
  const k = t.colonnes.findIndex((x) => x.champ === cleDe(mairies ? "mairie" : "ecole"));
  if (k < 0 || t.colonnes.filter((x) => x.champ).length < 2) return null;
  const b = corps(t);
  const presentes = new Set<string>();
  const voulues = t.source ? choisirEcoles(s, t.source) : [];
  const cleFiche = (x: Fiche) => (mairies ? x.codeCommune : x.uai.toUpperCase());
  const attendues = new Set(voulues.map(cleFiche));
  const d: Actualisation["d"] = [];
  let sorties = 0;
  for (let l = b.l1; l <= b.l2; l++) {
    const id = texteDe(valeurDe(f, l, b.c1 + k)).trim().toUpperCase();
    if (!id) continue;
    presentes.add(id);
    if (t.source && !attendues.has(id)) sorties++;
    const x = (mairies ? s.mairies : s.uai).get(id);
    if (!x) continue;
    t.colonnes.forEach((y, i) => {
      const champ = i === k ? undefined : champEcole(y.champ);
      if (!champ) return;
      const v = champ.valeur(x, s);
      // Sans constat importé, on ne vide pas des effectifs déjà écrits.
      if (v === null && champ.nombre && !s.constats.size) return;
      const avant = valeurDe(f, l, b.c1 + i);
      if ((avant ?? "") !== (v ?? "")) d.push([l, b.c1 + i, contenu(v)]);
    });
  }
  return { d, neuves: voulues.filter((x) => { const id = cleFiche(x); return presentes.has(id) ? false : (presentes.add(id), true); }), sorties };
}
/** Les lignes des établissements nouveaux, à partir de la ligne `l` déjà ajoutée au tableau. */
export function ecrireNeuves(f: Feuille, t: TableauNomme, l: number, neuves: Fiche[], s: Savoir): Op[] {
  const d: [number, number, Contenu | null][] = [];
  neuves.forEach((x, i) => t.colonnes.forEach((y, j) => {
    const v = y.champ && contenu(champEcole(y.champ)?.valeur(x, s) ?? null);
    if (v) d.push([l + i, t.plage.c1 + j, v]);
  }));
  return [{ o: "cel", f: f.id, d }];
}
