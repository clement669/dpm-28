/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §TABLEAU-TYPE — Version 0.109.0 : un tableau dont les cellules gardent leur nature (texte, nombre,
 * date, pourcentage…), à la différence des tableaux de textes de §BOITE-TABLEURS. C'est ce qu'il faut
 * pour rendre un classeur où un effectif s'additionne encore et où une date reste une date.
 *
 * Une date Excel n'est qu'un nombre de jours avec un format d'affichage : je garde les deux ensemble
 * ({ n, format }), et ce qui s'affiche s'en déduit (§TABLEAU-TYPE-TEXTE).
 */
export type Valeur = null | string | number | boolean | { n: number; format: string };

export interface FeuilleTypee {
  nom: string;
  lignes: Valeur[][];
}

/** Un tableau prêt à servir : ses titres (tous remplis, tous différents) et ses lignes. */
export interface Tableau {
  nom: string;
  titres: string[];
  lignes: Valeur[][];
}

/** Le format affiche-t-il une date (« dd/mm/yyyy »), et non un nombre ? Les textes entre guillemets ne comptent pas. */
export const formatDate = (f: string) => /[dy]|m{1,5}|h/i.test(f.replace(/"[^"]*"|\[[^\]]*\]|\\./g, "").replace(/general|standard/gi, ""));

const deux = (n: number) => String(n).padStart(2, "0");

/** Le numéro de jour d'Excel → AAAA-MM-JJ (avec l'heure s'il y en a une). */
export function jourIso(n: number): string {
  const d = new Date(Math.round((n - 25569) * 86400) * 1000);
  if (Number.isNaN(d.getTime())) return "";
  const jour = `${d.getUTCFullYear()}-${deux(d.getUTCMonth() + 1)}-${deux(d.getUTCDate())}`;
  const heure = d.getUTCHours() || d.getUTCMinutes() ? ` ${deux(d.getUTCHours())}:${deux(d.getUTCMinutes())}` : "";
  return jour + heure;
}

const nombreFr = (n: number) => String(Math.abs(n) < 1e15 ? Number(n.toPrecision(12)) : n).replace(".", ",");

/** §TABLEAU-TYPE-TEXTE — Ce qu'une cellule montre, à la française. */
export function texteValeur(v: Valeur | undefined): string {
  if (v === null || v === undefined) return "";
  if (typeof v === "string") return v;
  if (typeof v === "number") return nombreFr(v);
  if (typeof v === "boolean") return v ? "VRAI" : "FAUX";
  if (formatDate(v.format)) {
    // Une heure seule (« 08:30 ») n'a pas de jour.
    if (v.n >= 0 && v.n < 1) return `${deux(Math.floor(Math.round(v.n * 1440) / 60))}:${deux(Math.round(v.n * 1440) % 60)}`;
    const [jour, heure] = jourIso(v.n).split(" ");
    const [a, m, j] = jour.split("-");
    return [`${j}/${m}/${a}`, heure].filter(Boolean).join(" ");
  }
  if (v.format.includes("%")) return `${nombreFr(v.n * 100)} %`;
  // Un format de zéros (« 00000 ») complète un code postal : 1000 se lit 01000.
  if (/^0{2,}$/.test(v.format)) return String(Math.round(v.n)).padStart(v.format.length, "0");
  return nombreFr(v.n);
}

export const estVide = (v: Valeur | undefined) => v === null || v === undefined || (typeof v === "string" && !v.trim());

/** Le nombre d'une cellule, même écrit en texte (« 1 250,5 »), ou null. */
export function nombreDe(v: Valeur | undefined): number | null {
  if (typeof v === "number") return v;
  if (v && typeof v === "object") return v.n;
  if (typeof v !== "string") return null;
  const t = v.replace(/[\s\u00a0\u202f]/g, "").replace(",", ".");
  return /^-?\d+(\.\d+)?$/.test(t) ? Number(t) : null;
}

/**
 * §TABLEAU-TYPE-ENTETE — La ligne des titres, devinée : une extraction porte souvent un ou deux
 * bandeaux au-dessus (« Extraction du 12 octobre »). C'est la première ligne de textes aussi large que
 * le tableau ; -1 s'il n'y en a pas.
 */
export function ligneTitres(lignes: Valeur[][]): number {
  const debut = lignes.slice(0, 25);
  const remplies = debut.map((l) => l.filter((c) => !estVide(c)).length);
  // La largeur habituelle, et non la plus grande : un petit tableau posé à côté du grand fausserait tout.
  const large = [...remplies].sort((x, y) => x - y)[Math.floor(remplies.length * 0.7)] ?? 0;
  // Une année fait un titre (« Effectif », « 2025 », « 2026 ») ; tout autre nombre est une donnée.
  const annee = (c: Valeur) => /^(19[5-9]|20[0-9])\d$/.test(texteValeur(c).trim());
  const mot = (c: Valeur) => typeof c === "string" && c.length <= 200 && !/^[\d\s.,/%-]+$/.test(c.trim());
  for (let i = 0; i < Math.min(15, debut.length - 1); i++) {
    // Assez large, ou aussi large que la ligne qui suit (d'autres tableaux peuvent commencer plus bas, à côté).
    if (remplies[i] < Math.max(1, large * 0.6) && !(remplies[i] >= 3 && remplies[i + 1] <= remplies[i] * 1.5)) continue;
    // La première ligne assez large décide : si ce ne sont pas des titres, le tableau n'en a pas.
    const pleines = debut[i].filter((c) => !estVide(c));
    return pleines.some(mot) && pleines.every((c) => mot(c) || annee(c)) ? i : -1;
  }
  return -1;
}

const lettreColonne = (i: number): string => (i >= 26 ? lettreColonne(Math.floor(i / 26) - 1) : "") + String.fromCharCode(65 + (i % 26));

/** Le tableau d'une feuille : titres pris à la ligne donnée (-1 : aucun), lignes et colonnes vides retirées. */
export function tableauDe(f: FeuilleTypee, titres: number): Tableau {
  const corps = f.lignes.slice(titres + 1).filter((l) => l.some((c) => !estVide(c)));
  const entete = titres >= 0 ? f.lignes[titres] : [];
  let largeur = entete.length;
  for (const l of corps) largeur = Math.max(largeur, l.length);
  const utiles = Array.from({ length: largeur }, (_, c) => c).filter((c) => !estVide(entete[c]) || corps.some((l) => !estVide(l[c])));
  const vus = new Set<string>();
  const noms = utiles.map((c) => {
    const base = texteValeur(entete[c]).replace(/\s+/g, " ").trim() || `Colonne ${lettreColonne(c)}`;
    let n = base;
    for (let i = 2; vus.has(n.toLowerCase()); i++) n = `${base} (${i})`;
    vus.add(n.toLowerCase());
    return n;
  });
  return { nom: f.nom, titres: noms, lignes: corps.map((l) => utiles.map((c) => l[c] ?? null)) };
}

/**
 * §TABLEAU-TYPE-CSV — Un CSV n'est fait que de textes : une colonne entière de nombres redevient des
 * nombres, une colonne entière de dates des dates. Un zéro en tête (code postal, téléphone) ou plus de
 * quinze chiffres (INE, SIRET) sont des codes : ils restent du texte.
 */
export function typerTextes(lignes: string[][]): Valeur[][] {
  const largeur = lignes.reduce((n, l) => Math.max(n, l.length), 0);
  const sortie: Valeur[][] = lignes.map((l) => l.map((c) => (c.trim() ? c : null)));
  const donnees = lignes.slice(ligneTitres(sortie) + 1);
  for (let c = 0; c < largeur; c++) {
    const corps = donnees.map((l) => (l[c] ?? "").trim()).filter(Boolean);
    if (!corps.length) continue;
    const nombre = corps.every((t) => /^-?(0|[1-9]\d{0,14})(,\d+)?$/.test(t));
    const date = !nombre && corps.every((t) => /^(0?[1-9]|[12]\d|3[01])\/(0?[1-9]|1[0-2])\/(19|20)\d\d$/.test(t));
    if (!nombre && !date) continue;
    sortie.forEach((l) => {
      const t = typeof l[c] === "string" ? (l[c] as string).trim() : "";
      if (nombre && /^-?(0|[1-9]\d{0,14})(,\d+)?$/.test(t)) l[c] = Number(t.replace(",", "."));
      else if (date && /^\d{1,2}\/\d{1,2}\/\d{4}$/.test(t)) {
        const [j, m, a] = t.split("/").map(Number);
        l[c] = { n: Date.UTC(a, m - 1, j) / 86400000 + 25569, format: "dd/mm/yyyy" };
      }
    });
  }
  return sortie;
}
