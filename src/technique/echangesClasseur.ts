/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §CLASSEURS-ECHANGES — Version 0.111.0 : un fichier devient un classeur de « Calculer », et l'inverse. Le fichier
 * importé n'est jamais modifié : il est gardé à côté du classeur, et l'on sait ce qui n'a pas pu en être repris.
 */
import { texteWindows } from "../lib/conversions";
import { ecrireOds } from "../lib/classeur/ecrireOds";
import { ecrireXlsx } from "../lib/classeur/ecrireXlsx";
import { montrer } from "../lib/classeur/formats";
import { lireXlsx } from "../lib/classeur/lireXlsx";
import { Classeur, classeurVide, etendue, Feuille, nomLibre, style, texteSain } from "../lib/classeur/modele";
import { valeurDe } from "../lib/classeur/parcourir";
import { cle } from "../lib/classeur/refs";
import { lireSaisie } from "../lib/classeur/saisie";
import { FicheClasseur } from "../lib/classeurs";
import { decoderTexte, lireCsv, separateurProbable } from "../lib/listes";
import { nomFichierWord } from "../lib/exportWord";
import { octetsOrigine } from "./classeurs";
import { telecharger } from "./xlsx";

/** Au-delà, la grille reste juste mais devient lente sur un poste ordinaire : on prévient. */
export const CASES_CONSEILLEES = 50_000;
export const EXTENSIONS_CLASSEUR = ".xlsx,.xlsm,.xltx,.csv,.tsv,.txt";

export interface ClasseurImporte {
  titre: string;
  cl: Classeur;
  reserves: string[];
  /** À relire, sans que rien ne manque. */
  remarques: string[];
  cases: number;
}
const casesDe = (cl: Classeur) => cl.feuilles.reduce((n, f) => n + [...f.cel.values()].filter((c) => c.v !== undefined && c.v !== null).length, 0);

/** §CLASSEURS-IMPORTER — Lit un classeur Excel ou un fichier CSV. */
export async function importerClasseur(f: File): Promise<ClasseurImporte> {
  const titre = f.name.replace(/\.[a-z0-9]+$/i, "");
  const octets = new Uint8Array(await f.arrayBuffer());
  if (/\.(csv|tsv|txt)$/i.test(f.name)) {
    const { texte } = decoderTexte(octets);
    const cl = classeurVide();
    const g = cl.feuilles[0];
    g.nom = nomLibre(titre, []);
    const larges: number[] = [];
    lireCsv(texte, /\.tsv$/i.test(f.name) ? "\t" : separateurProbable(texte)).forEach((ligne, l) =>
      ligne.forEach((t, c) => {
        if (t === "") return;
        // Un texte de fichier commençant par « = » reste un texte : on n'exécute pas une formule venue d'ailleurs.
        const x = t.startsWith("=") || t.startsWith("'") ? { v: t } : lireSaisie(t);
        larges[c] = Math.min(60, Math.max(larges[c] ?? 8, t.length + 2));
        g.cel.set(cle(l, c), { v: typeof x.v === "string" ? texteSain(x.v) : x.v, ...("fmt" in x && x.fmt ? { s: style({ fmt: x.fmt }) } : {}) });
      }),
    );
    larges.forEach((t, c) => t > 11 && g.cols.set(c, { t }));
    return { titre, cl, reserves: [], remarques: [], cases: casesDe(cl) };
  }
  if (/\.(xls|ods|xlsb)$/i.test(f.name)) throw new Error("Ce format ne se lit pas ici. Ouvrez le fichier dans Excel ou LibreOffice, enregistrez-le au format « Classeur Excel (.xlsx) », puis importez cette copie.");
  let lu: ReturnType<typeof lireXlsx>;
  try {
    lu = lireXlsx(octets);
  } catch {
    throw new Error("Ce classeur ne se lit pas : est-il protégé par un mot de passe, ou abîmé ? Ouvrez-le dans Excel et enregistrez-en une copie au format .xlsx.");
  }
  return { titre, cl: lu.classeur, reserves: lu.constat.perdu, remarques: lu.constat.approche, cases: casesDe(lu.classeur) };
}

/** §CLASSEURS-CSV — Une feuille en texte, comme Excel l'enregistre en français : point-virgule, virgule décimale, ANSI. */
export function csvDe(f: Feuille): Uint8Array {
  const e = etendue(f);
  const lignes: string[] = [];
  for (let l = 0; l <= e.l; l++) {
    const r: string[] = [];
    for (let c = 0; c <= e.c; c++) {
      const t = montrer(valeurDe(f, l, c), f.cel.get(cle(l, c))?.s?.fmt).t;
      r.push(/[;"\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t);
    }
    lignes.push(r.join(";"));
  }
  return texteWindows(`${lignes.join("\r\n")}\r\n`).octets;
}

const nomFichier = (titre: string, ext: string) => nomFichierWord(titre || "Classeur").replace(/\.docx$/, `.${ext}`);
/** §CLASSEURS-EXPORTER — Télécharge le classeur. Images et graphiques du fichier d'origine reviennent dans l'Excel. */
export async function exporterClasseur(fiche: FicheClasseur, cl: Classeur, format: "xlsx" | "ods" | "csv", active?: string): Promise<void> {
  if (format === "csv") return telecharger(csvDe(cl.feuilles.find((f) => f.id === active) ?? cl.feuilles[0]), nomFichier(fiche.titre, "csv"), "text/csv");
  if (format === "ods") return telecharger(ecrireOds(cl, { active, titre: fiche.titre }), nomFichier(fiche.titre, "ods"), "application/vnd.oasis.opendocument.spreadsheet");
  const origine = /\.(xlsx|xlsm|xltx)$/i.test(fiche.origineNom) ? await octetsOrigine(fiche) : undefined;
  telecharger(ecrireXlsx(cl, { origine, active, titre: fiche.titre }), nomFichier(fiche.titre, "xlsx"));
}
export async function telechargerOrigine(fiche: FicheClasseur): Promise<void> {
  const o = await octetsOrigine(fiche);
  if (o) telecharger(o, fiche.origineNom || "Fichier d'origine.xlsx", "application/octet-stream");
}
