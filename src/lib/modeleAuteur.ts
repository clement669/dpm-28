/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §MODELE-AUTEUR — 0.76.0 (idée de Clément) : à l'enregistrement d'un modèle, ce qui se rapporte à son
 * auteur devient un champ, pour que chaque nouveau document s'adapte à qui l'écrit :
 *  - les mots accordés à l'auteur (« je soussigné ») deviennent des accords selon l'auteur (§CHAMP-AUTEUR) :
 *    « soussignée » pour une femme, « soussigné » pour un homme ;
 *  - ses coordonnées écrites en toutes lettres (« Claire MARTIN », son téléphone, son courriel)
 *    deviennent « Mon nom complet », « Mon téléphone », « Mon courriel ».
 * Rien n'est changé sans l'accord de l'auteur : je propose, il coche. Pour éviter les faux amis, je ne
 * cherche les mots à accorder que dans les phrases où l'auteur parle de lui (« je », « j' »).
 */
import type { JSONContent } from "@tiptap/core";
import { Auteur, nomComplet } from "./publipostage";

export interface Remplacement {
  /** Pour l'affichage et le choix : « soussigné / soussignée », « Claire MARTIN ». */
  cle: string;
  sorte: "accord" | "coordonnee";
  /** Les formes cherchées dans le texte. */
  formes: string[];
  /** Le jeton du champ qui les remplace (sans les chevrons). */
  jeton: string;
  /** Ce que le champ devient (« Mon nom complet ») ou l'accord (« soussignée / soussigné »). */
  libelle: string;
  occurrences: number;
  /** Coché d'emblée. */
  conseille: boolean;
  /** Seulement dans les phrases où l'auteur dit « je » (les accords détectés). */
  phrasesEnJe: boolean;
}

/** Les mots qui s'accordent le plus souvent avec l'auteur d'un courrier administratif : [masculin, féminin, conseillé]. */
const LEXIQUE: [string, string, boolean][] = [
  ["soussigné", "soussignée", true], ["né", "née", true], ["domicilié", "domiciliée", true], ["chargé", "chargée", true],
  ["heureux", "heureuse", true], ["ravi", "ravie", true], ["désolé", "désolée", true], ["navré", "navrée", true],
  ["attaché", "attachée", true], ["convaincu", "convaincue", true], ["persuadé", "persuadée", true], ["prêt", "prête", true],
  ["contraint", "contrainte", true], ["amené", "amenée", true], ["obligé", "obligée", true], ["satisfait", "satisfaite", true],
  ["honoré", "honorée", true], ["surpris", "surprise", true], ["étonné", "étonnée", true], ["intéressé", "intéressée", true],
  ["inquiet", "inquiète", true], ["attentif", "attentive", true], ["soucieux", "soucieuse", true], ["reconnaissant", "reconnaissante", true],
  ["affecté", "affectée", true], ["nommé", "nommée", true], ["employé", "employée", true], ["retraité", "retraitée", true],
  ["disposé", "disposée", true], ["assuré", "assurée", true], ["résolu", "résolue", true], ["content", "contente", true],
  ["certain", "certaine", false], ["seul", "seule", false], ["sûr", "sûre", false], ["tenu", "tenue", false],
  ["informé", "informée", false], ["conscient", "consciente", false], ["venu", "venue", false], ["arrivé", "arrivée", false],
];

/**
 * 0.79.0 : les deux formes d'un mot choisi au clic droit (« soussignée » donne soussigné / soussignée),
 * en gardant sa majuscule. Le mot peut être au masculin ou au féminin.
 */
export function formesAccord(mot: string): { masculin: string; feminin: string } {
  const m = mot.trim();
  const maj = m.charAt(0) !== m.charAt(0).toLocaleLowerCase("fr");
  const remettre = (x: string) => (maj ? x.charAt(0).toLocaleUpperCase("fr") + x.slice(1) : x);
  const bas = m.toLocaleLowerCase("fr");
  const feminin = LEXIQUE.find(([, f]) => f === bas);
  if (feminin && feminin[0] !== bas) return { masculin: remettre(feminin[0]), feminin: remettre(feminin[1]) };
  return { masculin: m, feminin: remettre(femininProbable(bas)) };
}

/** Le féminin le plus probable d'un mot (à vérifier : on peut le corriger). */
export function femininProbable(masculin: string): string {
  const m = masculin.trim();
  const connu = LEXIQUE.find(([a]) => a === m.toLowerCase());
  if (connu) return connu[1];
  const regles: [RegExp, string][] = [[/eux$/, "euse"], [/if$/, "ive"], [/et$/, "ète"], [/er$/, "ère"], [/ien$/, "ienne"], [/el$/, "elle"], [/on$/, "onne"], [/eur$/, "euse"]];
  for (const [r, s] of regles) if (r.test(m)) return m.replace(r, s);
  return /e$/.test(m) ? m : `${m}e`;
}

const LETTRE = "[\\p{L}\\p{N}]";
const echapper = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** Un mot entier, sans souci de la casse de sa première lettre. */
const motif = (formes: string[]) => new RegExp(`(?<!${LETTRE})(${formes.map(echapper).sort((a, b) => b.length - a.length).join("|")})(?!${LETTRE})`, "giu");

/** Les blocs de texte du document, chacun avec son texte (un champ compte pour un caractère). */
function blocs(doc: JSONContent): JSONContent[] {
  const r: JSONContent[] = [];
  const parcourir = (n: JSONContent) => {
    if (n.content?.some((c) => c.type === "text" || c.type === "champ")) r.push(n);
    else n.content?.forEach(parcourir);
  };
  parcourir(doc);
  return r;
}
const texteDe = (b: JSONContent) => (b.content ?? []).map((c) => (c.type === "text" ? c.text ?? "" : "￼")).join("");

/** Les phrases où l'auteur parle de lui : [début, fin] dans le texte du bloc. */
function phrasesEnJe(texte: string): [number, number][] {
  const r: [number, number][] = [];
  let debut = 0;
  for (const m of texte.matchAll(/[.!?;:\n]+|$/g)) {
    const fin = (m.index ?? texte.length) + m[0].length;
    const phrase = texte.slice(debut, fin);
    if (/(?<![\p{L}])(je|j['’])/iu.test(phrase)) r.push([debut, fin]);
    debut = fin;
    if (fin >= texte.length) break;
  }
  return r;
}

/** Les correspondances dans un bloc : [début, fin, texte trouvé]. */
function trouver(texte: string, r: Pick<Remplacement, "formes" | "phrasesEnJe">): [number, number, string][] {
  const zones = r.phrasesEnJe ? phrasesEnJe(texte) : [[0, texte.length] as [number, number]];
  const t: [number, number, string][] = [];
  for (const m of texte.matchAll(motif(r.formes))) {
    const i = m.index ?? 0;
    if (zones.some(([a, b]) => i >= a && i < b)) t.push([i, i + m[0].length, m[0]]);
  }
  return t;
}

const compter = (doc: JSONContent, r: Pick<Remplacement, "formes" | "phrasesEnJe">) => blocs(doc).reduce((n, b) => n + trouver(texteDe(b), r).length, 0);

/** Ce qu'on peut proposer de changer en champ, avant d'enregistrer le modèle. */
export function detecterRemplacements(doc: JSONContent, auteur: Auteur | undefined): Remplacement[] {
  const r: Remplacement[] = [];
  for (const [masc, fem, conseille] of LEXIQUE) {
    const base = { formes: [masc, fem], phrasesEnJe: true };
    const n = compter(doc, base);
    if (n) r.push({ ...base, cle: `${masc} / ${fem}`, sorte: "accord", jeton: `@${fem}|${masc}`, libelle: `${fem} / ${masc}`, occurrences: n, conseille });
  }
  if (auteur) {
    const coordonnees: [string[], string][] = [
      [[nomComplet(auteur), `${auteur.prenom} ${auteur.nom}`.trim()], "Mon nom complet"],
      [[auteur.telephone, auteur.telephone.replace(/\s/g, "")], "Mon téléphone"],
      [[auteur.courriel], "Mon courriel"],
    ];
    for (const [formes, champ] of coordonnees) {
      const f = [...new Set(formes.filter((x) => x.trim().length > 3))];
      if (!f.length) continue;
      const base = { formes: f, phrasesEnJe: false };
      const n = compter(doc, base);
      if (n) r.push({ ...base, cle: f[0], sorte: "coordonnee", jeton: champ, libelle: champ, occurrences: n, conseille: true });
    }
  }
  return r;
}

/** Un mot ajouté à la main : accordé partout où il paraît. */
export function remplacementManuel(doc: JSONContent, masculin: string, feminin: string): Remplacement {
  const base = { formes: [...new Set([masculin.trim(), feminin.trim()])].filter(Boolean), phrasesEnJe: false };
  return { ...base, cle: `${masculin} / ${feminin}`, sorte: "accord", jeton: `@${feminin.trim()}|${masculin.trim()}`, libelle: `${feminin.trim()} / ${masculin.trim()}`, occurrences: compter(doc, base), conseille: true };
}

const majuscule = (s: string) => s.charAt(0).toLocaleUpperCase("fr") + s.slice(1);

/** Le document du modèle, les remplacements choisis faits. Le document d'origine n'est pas touché. */
export function appliquerRemplacements(doc: JSONContent, choisis: Remplacement[]): JSONContent {
  const copie = JSON.parse(JSON.stringify(doc)) as JSONContent;
  for (const b of blocs(copie)) {
    const texte = texteDe(b);
    const trouves = choisis
      .flatMap((r) => trouver(texte, r).map(([a, z, vu]) => ({ a, z, vu, r })))
      .sort((x, y) => x.a - y.a)
      .filter((x, i, t) => i === 0 || x.a >= t[i - 1].z);
    if (!trouves.length) continue;
    const contenu: JSONContent[] = [];
    let pos = 0;
    for (const c of b.content ?? []) {
      const long = c.type === "text" ? (c.text ?? "").length : 1;
      if (c.type !== "text") { contenu.push(c); pos += long; continue; }
      const t = c.text ?? "";
      let i = 0;
      for (const x of trouves) {
        if (x.a < pos || x.z > pos + long) continue; // seulement ce qui tient dans ce morceau de texte
        const a = x.a - pos;
        if (a > i) contenu.push({ ...c, text: t.slice(i, a) });
        // La majuscule du texte est gardée : « Soussignée » en début de phrase.
        const capitale = /^\p{Lu}/u.test(x.vu) && x.r.sorte === "accord";
        const jeton = capitale ? `@${x.r.jeton.slice(1).split("|").map(majuscule).join("|")}` : x.r.jeton;
        contenu.push({ type: "champ", attrs: { jeton }, ...(c.marks ? { marks: c.marks } : {}) });
        i = x.z - pos;
      }
      if (i < t.length) contenu.push({ ...c, text: t.slice(i) });
      pos += long;
    }
    b.content = contenu;
  }
  return copie;
}
