/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §OUTILS-REPERES — Fabrique docs/REPERES.md, la table des repères « § » semés dans le code.
 *
 * Un repère se pose dans un commentaire : le signe paragraphe collé à son nom (« §SECTEURS-COULEURS »),
 * puis un tiret cadratin et une courte description. Le nom : des capitales sans accents, des chiffres et des
 * tirets. Ce script parcourt le code, relève chaque repère avec
 * son fichier, et range le tout par domaine (le premier mot du nom).
 *
 *   node outils/reperes.mjs        réécrit docs/REPERES.md
 *
 * Un test (src/lib/reperes.test.ts) vérifie que la table est à jour et que chaque repère est
 * unique : si vous en ajoutez un, relancez simplement le script avant de publier.
 */
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

export const RACINE = join(dirname(fileURLToPath(import.meta.url)), "..");
const DOSSIERS = ["src", "banc-essai", "outils", ".github"];
// Et, à la racine, les deux fichiers qui en portent aussi.
const FICHIERS_RACINE = ["vite.config.ts", "index.html"];
const EXTENSIONS = /\.(ts|tsx|mjs|js|css|py|yml|html)$/;
// Le nom, puis un tiret cadratin, puis la description jusqu'à la fin de la ligne.
const MOTIF = /§([A-Z0-9]+(?:-[A-Z0-9]+)*)\s+—\s+(.+?)\s*(?:\*\/\}?)?\s*$/;

function fichiers(dossier) {
  const r = [];
  for (const e of readdirSync(dossier, { withFileTypes: true })) {
    const chemin = join(dossier, e.name);
    if (e.isDirectory()) r.push(...fichiers(chemin));
    else if (EXTENSIONS.test(e.name)) r.push(chemin);
  }
  return r;
}

/** Relève tous les repères : { nom, description, fichier }, dans l'ordre des fichiers. */
export function releverReperes(racine = RACINE) {
  const reperes = [];
  for (const d of DOSSIERS) {
    let liste = [];
    try {
      liste = fichiers(join(racine, d));
    } catch {
      continue; // dossier absent : rien à relever
    }
    for (const f of liste.sort()) {
      for (const ligne of readFileSync(f, "utf8").split("\n")) {
        const m = MOTIF.exec(ligne);
        if (m) reperes.push({ nom: m[1], description: m[2], fichier: relative(racine, f).replaceAll("\\", "/") });
      }
    }
  }
  for (const f of FICHIERS_RACINE) {
    let texte = "";
    try {
      texte = readFileSync(join(racine, f), "utf8");
    } catch {
      continue;
    }
    for (const ligne of texte.split("\n")) {
      const m = MOTIF.exec(ligne);
      if (m) reperes.push({ nom: m[1], description: m[2], fichier: f });
    }
  }
  return reperes;
}

/** Le contenu de docs/REPERES.md. */
export function genererReperes(racine = RACINE) {
  const reperes = releverReperes(racine).sort((a, b) => a.nom.localeCompare(b.nom));
  const domaines = new Map();
  for (const r of reperes) {
    const d = r.nom.split("-")[0];
    domaines.set(d, [...(domaines.get(d) ?? []), r]);
  }
  const lignes = [
    "# Les repères du code",
    "",
    "Cette table est fabriquée par `node outils/reperes.mjs` : ne la modifiez pas à la main.",
    "",
    "Chaque repère est posé dans un commentaire du code : `\u00a7DOMAINE-SUJET`, un tiret cadratin, puis sa description.",
    "Pour vous y rendre, copiez son nom (signe « § » compris : Maj + ! sur un clavier français) et",
    "cherchez-le avec Ctrl+F dans votre éditeur, ou Ctrl+Maj+F pour tout le projet. Chercher le seul",
    "domaine (`§CARTE`, `§CONGES`…) fait défiler tous les repères qui s'y rapportent.",
    "",
    `${reperes.length} repères, en ${domaines.size} domaines.`,
    "",
  ];
  for (const [d, rs] of domaines) {
    lignes.push(`## ${d}`, "", "| Repère | De quoi il s'agit | Fichier |", "| --- | --- | --- |");
    for (const r of rs) lignes.push(`| \`§${r.nom}\` | ${r.description.replaceAll("|", "\\|")} | \`${r.fichier}\` |`);
    lignes.push("");
  }
  return lignes.join("\n");
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  writeFileSync(join(RACINE, "docs", "REPERES.md"), genererReperes());
  console.log("docs/REPERES.md réécrit.");
}
