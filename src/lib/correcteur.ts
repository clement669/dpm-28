/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §CORRECTEUR — Le correcteur : Grammalecte et les règles maison, réunis.
 *
 * Le travailleur (§CORRECTEUR-TRAVAILLEUR) n'est créé qu'au premier texte à relire : qui n'écrit
 * pas ne télécharge rien. Ses réponses sont gardées en mémoire, texte par texte : revenir sur un
 * champ déjà relu ne coûte rien. Les règles maison (§REDACTION), elles, tournent ici même, en un
 * instant.
 *
 * Ensuite viennent les réglages de chacun (niveau, remarques ignorées, règles écartées pour soi)
 * et les décisions de la division (règles écartées pour tous, dictionnaire commun) : voir
 * appliquerReglages et §CORRECTEUR-CONTEXTE (composants/correcteur).
 */
import { ContexteRedaction, Famille, relire, Remarque } from "./redaction";

export type { Famille, Remarque } from "./redaction";

/** Une remarque telle que le travailleur la renvoie. */
export interface RemarqueBrute {
  debut: number;
  fin: number;
  origine: string;
  regle: string;
  option: string;
  categorie: string;
  famille: string;
  message: string;
  suggestions: string[];
  url: string;
}

export type Niveau = "langue" | "complet";

export interface ReglagesCorrecteur {
  actif: boolean;
  /** « langue » : orthographe et grammaire seulement ; « complet » : aussi typographie et style de l'État. */
  niveau: Niveau;
  /** Remarques ignorées, par règle et texte souligné (« regle|extrait »). */
  ignores: string[];
  /** Règles que l'agent a écartées pour lui-même. */
  regles: string[];
  /** Logiciel pour Windows : Albert relit aussi, discrètement, les paragraphes achevés (§ALBERT-RELECTURE). */
  albert: boolean;
  /** Logiciel pour Windows : la suite proposée au fil de la saisie, Tab pour la prendre (§ALBERT-COMPLETION). */
  completion: boolean;
}

export const REGLAGES_CORRECTEUR_PAR_DEFAUT: ReglagesCorrecteur = { actif: true, niveau: "complet", ignores: [], regles: [], albert: true, completion: true };

const FAMILLES: Famille[] = ["orthographe", "grammaire", "typographie", "style", "redaction"];

export const LIBELLES_FAMILLES: Record<Famille, string> = {
  orthographe: "Orthographe",
  grammaire: "Grammaire",
  typographie: "Typographie",
  style: "Style",
  redaction: "Rédaction administrative",
};

/** Les trois manières de souligner : une faute, un détail typographique, une question de style. */
export function aspect(f: Famille): "faute" | "typo" | "style" {
  if (f === "orthographe" || f === "grammaire") return "faute";
  if (f === "typographie") return "typo";
  return "style";
}

export const cleIgnore = (r: Pick<Remarque, "regle" | "extrait">) => `${r.regle}|${r.extrait}`;

// ————————————————————————————————————————————————————————————— Fusion

const recouvre = (a: { debut: number; fin: number }, b: { debut: number; fin: number }) => a.debut < b.fin && b.debut < a.fin;

/** Grammalecte et les règles maison, sans doublon : au même endroit, la règle maison (sourcée) l'emporte. */
export function fusionner(texte: string, brutes: RemarqueBrute[], maison: Remarque[]): Remarque[] {
  const res: Remarque[] = [...maison];
  for (const b of brutes) {
    const famille = (FAMILLES.includes(b.famille as Famille) ? b.famille : "grammaire") as Famille;
    if (maison.some((m) => recouvre(m, b) && (famille === "typographie" || m.famille === famille))) continue;
    if (res.some((r) => r.origine === "grammalecte" && r.debut === b.debut && r.fin === b.fin && r.regle === b.regle)) continue;
    const orthographe = famille === "orthographe";
    res.push({
      debut: b.debut,
      fin: b.fin,
      famille,
      regle: b.regle,
      titre: b.categorie || LIBELLES_FAMILLES[famille],
      message: b.message,
      suggestions: b.suggestions ?? [],
      origine: "grammalecte",
      explication: orthographe
        ? "Ce mot ne figure pas dans le dictionnaire de Grammalecte, qui compte plusieurs centaines de milliers de formes. S'il s'agit d'un nom propre ou d'un mot du métier, ajoutez-le au dictionnaire : il ne sera plus signalé."
        : `Grammalecte, le correcteur grammatical libre, applique ici une règle de la catégorie « ${b.categorie || LIBELLES_FAMILLES[famille]} ». Ses règles suivent la grammaire et la typographie de référence du français.`,
      source: b.url
        ? { libelle: "Explication détaillée (lien proposé par Grammalecte)", url: b.url }
        : { libelle: "Grammalecte, correcteur libre de la langue française (Olivier R., licence GPL v3)", url: "https://grammalecte.net" },
      extrait: texte.slice(b.debut, b.fin),
    });
  }
  return res.sort((a, b) => a.debut - b.debut || a.fin - b.fin);
}

/** Les décisions de chacun et de la division. */
export function appliquerReglages(remarques: Remarque[], r: ReglagesCorrecteur, ecarteesDivision: ReadonlySet<string>): Remarque[] {
  if (!r.actif) return [];
  const ignores = new Set(r.ignores);
  const regles = new Set(r.regles);
  return remarques.filter(
    (x) =>
      !ignores.has(cleIgnore(x)) &&
      !regles.has(x.regle) &&
      !ecarteesDivision.has(x.regle) &&
      (r.niveau === "complet" || x.famille === "orthographe" || x.famille === "grammaire"),
  );
}

// ————————————————————————————————————————————————————————————— Texte d'un éditeur

export type Morceau = { texte: string } | { champ: string; exemple: string };

export interface TexteEditeur {
  texte: string;
  /** Position (ProseMirror) du caractère n° i du texte. */
  versPosition(i: number): number;
  /** Vrai si la plage touche un champ de fusion (jamais souligné). */
  dansChamp(debut: number, fin: number): boolean;
}

/**
 * §CORRECTEUR-EDITEUR — Le texte d'un éditeur riche, paragraphe par paragraphe, avec ses positions.
 * Un champ (« Formule d'appel ») est remplacé par son exemple (« Madame la Directrice ») : la
 * grammaire autour reste juste, et rien n'est jamais souligné dans le champ lui-même.
 */
export function texteDepuisBlocs(blocs: { debut: number; morceaux: Morceau[] }[]): TexteEditeur {
  let texte = "";
  const positions: number[] = [];
  const champs: boolean[] = [];
  blocs.forEach((b, n) => {
    if (n > 0) {
      positions.push(positions.length ? positions[positions.length - 1] + 1 : b.debut);
      champs.push(false);
      texte += "\n";
    }
    let pos = b.debut;
    for (const m of b.morceaux) {
      if ("champ" in m) {
        const ex = (m.exemple || m.champ).replace(/\n/g, " ");
        for (let i = 0; i < ex.length; i++) {
          positions.push(pos);
          champs.push(true);
        }
        texte += ex;
        pos += 1;
      } else {
        for (let i = 0; i < m.texte.length; i++) {
          positions.push(pos + i);
          champs.push(false);
        }
        texte += m.texte;
        pos += m.texte.length;
      }
    }
  });
  const fin = positions.length ? positions[positions.length - 1] + 1 : (blocs[0]?.debut ?? 1);
  return {
    texte,
    versPosition: (i) => (i < positions.length ? positions[i] : fin),
    dansChamp: (d, f) => champs.slice(d, f).some(Boolean),
  };
}

// ————————————————————————————————————————————————————————————— Le travailleur

export type EtatCorrecteur = "repos" | "chargement" | "pret" | "indisponible";

let travailleur: Worker | null = null;
let etat: EtatCorrecteur = "repos";
const abonnes = new Set<() => void>();
const attentes = new Map<number, { ok: (r: RemarqueBrute[]) => void; ko: (e: Error) => void }>();
const memoire = new Map<string, RemarqueBrute[]>();
let suivant = 0;
let motsEnvoyes = "";
let motsEnAttente: string[] | null = null;

function changerEtat(e: EtatCorrecteur) {
  etat = e;
  abonnes.forEach((f) => f());
}

export function etatCorrecteur(): EtatCorrecteur {
  return etat;
}

export function surEtatCorrecteur(f: () => void): () => void {
  abonnes.add(f);
  return () => abonnes.delete(f);
}

/** Le dossier du correcteur : à la racine du site (public/correcteur), en développement comme une fois publié. */
function adresseTravailleur(): string {
  const racine = import.meta.env.DEV ? new URL("/", location.href).href : new URL("../", import.meta.url).href;
  // La version dans l'adresse : après une mise à jour, le navigateur ne garde pas l'ancien travailleur.
  return new URL(`correcteur/travailleur.js?v=${typeof __VERSION__ === "string" ? __VERSION__ : "dev"}`, racine).href;
}

function obtenir(): Worker | null {
  if (travailleur) return travailleur;
  if (typeof Worker === "undefined" || etat === "indisponible") return null;
  try {
    travailleur = new Worker(adresseTravailleur());
  } catch (e) {
    console.warn("Correcteur indisponible :", e);
    changerEtat("indisponible");
    return null;
  }
  changerEtat("chargement");
  travailleur.onmessage = (e: MessageEvent) => {
    const d = e.data as { type: string; id?: number; remarques?: RemarqueBrute[]; message?: string };
    if (etat === "chargement" && d.type !== "erreur") changerEtat("pret");
    const a = d.id !== undefined ? attentes.get(d.id) : undefined;
    if (!a) return;
    attentes.delete(d.id!);
    if (d.type === "resultat") a.ok(d.remarques ?? []);
    else a.ko(new Error(d.message ?? "Correcteur indisponible"));
  };
  travailleur.onerror = (e) => {
    console.warn("Correcteur indisponible :", e.message);
    changerEtat("indisponible");
    attentes.forEach((a) => a.ko(new Error("Correcteur indisponible")));
    attentes.clear();
  };
  if (motsEnAttente) {
    travailleur.postMessage({ type: "mots", mots: motsEnAttente });
    motsEnAttente = null;
  }
  return travailleur;
}

/** Les mots que l'outil connaît (noms, communes, dictionnaires) : envoyés seulement s'ils ont changé. */
export function definirMotsConnus(mots: string[]) {
  const empreinte = `${mots.length}:${mots.slice(0, 50).join("|")}:${mots.slice(-50).join("|")}`;
  if (empreinte === motsEnvoyes) return;
  motsEnvoyes = empreinte;
  memoire.clear();
  if (travailleur) travailleur.postMessage({ type: "mots", mots });
  else motsEnAttente = mots;
}

function grammalecte(texte: string): Promise<RemarqueBrute[]> {
  const deja = memoire.get(texte);
  if (deja) return Promise.resolve(deja);
  const w = obtenir();
  if (!w) return Promise.resolve([]);
  const id = ++suivant;
  return new Promise<RemarqueBrute[]>((ok, ko) => {
    attentes.set(id, {
      ok: (r) => {
        if (memoire.size > 300) memoire.delete(memoire.keys().next().value!);
        memoire.set(texte, r);
        ok(r);
      },
      ko,
    });
    w.postMessage({ type: "verifier", id, texte });
  }).catch(() => []);
}

/**
 * §CORRECTEUR-COMPLEMENT — Un relecteur de plus, branché par le logiciel pour Windows (§POSTE-ALBERT-RELECTEUR) :
 * il rend tout de suite ce qu'il sait déjà du texte, et travaille en arrière-plan pour le reste.
 */
let complement: ((texte: string) => Remarque[]) | null = null;
export function brancherRelecteur(f: ((texte: string) => Remarque[]) | null) {
  complement = f;
}

/** Toutes les remarques sur un texte, avant les réglages de chacun. */
export async function corriger(texte: string, ctx: ContexteRedaction): Promise<Remarque[]> {
  if (!texte.trim()) return [];
  const maison = relire(texte, ctx);
  const brutes = await grammalecte(texte);
  const res = fusionner(texte, brutes, maison);
  // Albert ne vient qu'en dernier : là où une règle ou Grammalecte ont déjà parlé, il se tait.
  for (const a of complement?.(texte) ?? []) if (!res.some((r) => recouvre(r, a))) res.push(a);
  return res;
}
