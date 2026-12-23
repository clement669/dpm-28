/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §CLASSEUR-TYPE — Version 0.109.0 : lire un classeur Excel en gardant la nature de chaque cellule
 * (§TABLEAU-TYPE) : un nombre reste un nombre, une date une date, un pourcentage un pourcentage. D'une
 * formule, on garde le résultat enregistré par Excel. Les CSV passent par la lecture de §BOITE-TABLEURS.
 */
import { strFromU8, unzipSync } from "fflate";
import { FeuilleTypee, typerTextes, Valeur } from "../lib/tableauType";
import { attributs, decoder, elements, position, texteDe } from "./importConges";
import { lireTableauFichier } from "./tableurs";

/** Les formats numérotés d'Excel, qui ne sont pas écrits dans le fichier. */
const FORMATS: Record<number, string> = {
  1: "0", 2: "0.00", 3: "#,##0", 4: "#,##0.00", 9: "0%", 10: "0.00%",
  14: "dd/mm/yyyy", 15: "dd/mm/yyyy", 16: "dd/mm", 17: "mm/yyyy", 18: "hh:mm", 19: "hh:mm:ss", 20: "hh:mm", 21: "hh:mm:ss", 22: "dd/mm/yyyy hh:mm", 45: "mm:ss", 46: "[h]:mm:ss", 47: "mm:ss",
};

function formatsDesStyles(xml: string): string[] {
  const propres = new Map(elements(xml.match(/<numFmts[\s\S]*?<\/numFmts>/)?.[0] ?? "", "numFmt").map((f) => [Number(f.attr.numFmtId), f.attr.formatCode ?? ""]));
  return elements(xml.match(/<cellXfs[\s\S]*?<\/cellXfs>/)?.[0] ?? "", "xf").map((x) => {
    const id = Number(x.attr.numFmtId ?? 0);
    const f = propres.get(id) ?? FORMATS[id] ?? "";
    return /^(general|@)$/i.test(f) ? "" : f;
  });
}

function lireFeuilleTypee(xml: string, chaines: string[], formats: string[], decalage: number): Valeur[][] {
  const lignes: Valeur[][] = [];
  // Une cellule après l'autre, sans tout garder en mémoire : une extraction de 40 000 lignes en a 600 000.
  const re = /<c(\s[^>]*?)?(?:\/>|>([\s\S]*?)<\/c>)/g;
  for (let m = re.exec(xml); m; m = re.exec(xml)) {
    const contenu = m[2];
    if (!contenu) continue;
    const a = attributs(m[1] ?? "");
    const [r, col] = position(a.r ?? "");
    if (!r) continue;
    const brut = /<v[^>]*>([\s\S]*?)<\/v>/.exec(contenu)?.[1];
    let v: Valeur = null;
    if (a.t === "s") v = brut === undefined ? null : chaines[Number(brut)] ?? null;
    else if (a.t === "inlineStr") v = texteDe(contenu);
    else if (a.t === "str" || a.t === "e") v = brut === undefined ? null : decoder(brut);
    else if (a.t === "b") v = brut === "1";
    else if (a.t === "d") v = brut ?? null;
    else if (brut) {
      const n = Number(brut);
      const format = formats[Number(a.s ?? 0)] ?? "";
      if (Number.isFinite(n)) v = format ? { n: /[dy]/i.test(format) ? n + decalage : n, format } : n;
    }
    if (v === null || v === "") continue;
    const l = (lignes[r - 1] ??= []);
    l[col - 1] = v;
  }
  const largeur = lignes.reduce((n, l) => Math.max(n, l?.length ?? 0), 0);
  return Array.from(lignes, (l) => Array.from({ length: l ? largeur : 0 }, (_, c) => l[c] ?? null));
}

export function lireClasseurType(octets: Uint8Array): FeuilleTypee[] {
  const fichiers = unzipSync(octets, { filter: (f) => /^xl\/(workbook\.xml|sharedStrings\.xml|styles\.xml|_rels\/|worksheets\/[^/]+\.xml)/.test(f.name) });
  const lire = (nom: string) => (fichiers[nom] ? strFromU8(fichiers[nom]) : "");
  const classeur = lire("xl/workbook.xml");
  if (!classeur) throw new Error("classeur illisible");
  // Les classeurs nés sur un vieux Mac comptent les jours depuis 1904.
  const decalage = /<workbookPr[^>]*date1904="(1|true)"/.test(classeur) ? 1462 : 0;
  const chaines = elements(lire("xl/sharedStrings.xml"), "si").map((si) => texteDe(si.contenu.replace(/<rPh[\s\S]*?<\/rPh>/g, "")));
  const formats = formatsDesStyles(lire("xl/styles.xml"));
  const liens = new Map(elements(lire("xl/_rels/workbook.xml.rels"), "Relationship").map((r) => [r.attr.Id, r.attr.Target]));
  const feuilles: FeuilleTypee[] = [];
  for (const f of elements(classeur, "sheet")) {
    const cible = liens.get(f.attr["r:id"]);
    if (!cible) continue;
    const xml = lire(cible.startsWith("/") ? cible.slice(1) : `xl/${cible}`);
    feuilles.push({ nom: f.attr.name ?? "", lignes: lireFeuilleTypee(xml, chaines, formats, decalage) });
  }
  return feuilles;
}

/** Un fichier déposé (Excel ou CSV), en feuilles typées ; les feuilles vides sont écartées. */
export async function lireFichierType(f: File): Promise<FeuilleTypee[]> {
  let feuilles: FeuilleTypee[];
  if (/\.(csv|tsv|txt)$/i.test(f.name) || /text\/csv/i.test(f.type)) {
    feuilles = (await lireTableauFichier(f)).feuilles.map((x) => ({ nom: x.nom, lignes: typerTextes(x.lignes) }));
  } else {
    try {
      feuilles = lireClasseurType(new Uint8Array(await f.arrayBuffer()));
    } catch {
      throw new Error("Ce classeur ne se lit pas : est-il protégé par un mot de passe, ou abîmé ? Ouvrez-le dans Excel et enregistrez-en une copie au format .xlsx.");
    }
  }
  const pleines = feuilles.filter((x) => x.lignes.some((l) => l.some((c) => c !== null)));
  if (!pleines.length) throw new Error("Ce fichier ne contient aucune ligne.");
  return pleines;
}
