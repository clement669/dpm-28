/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §AIDE-MARKDOWN — Un Markdown minimal et sûr, pour la documentation intégrée.
 *
 * Aucun HTML n'y est interprété : les articles ne peuvent rien injecter dans la page. On y trouve
 * seulement ce dont l'aide a besoin :
 *   - blocs : titres (#, ##, ###, avec une ancre facultative « {#ancre} »), paragraphes, listes (-
 *     et 1.), encadrés (> …), images seules sur leur ligne ;
 *   - en ligne : **gras**, *italique*, `touche ou code`, [lien](adresse), où l'adresse peut être
 *     « aide:article#ancre » (un autre article), « #/page » (une page de l'outil) ou « https://… ».
 * Si vous écrivez un article, tenez-vous-en à cela ; le reste s'afficherait tel quel.
 */
import { normaliser } from "../donnees/valeurs";

export type Bloc =
  | { type: "titre"; niveau: 1 | 2 | 3; texte: string; ancre: string }
  | { type: "paragraphe"; texte: string }
  | { type: "liste"; ordonnee: boolean; elements: string[] }
  | { type: "encadre"; texte: string }
  | { type: "image"; alt: string; src: string };

export type EnLigne =
  | { type: "texte"; texte: string }
  | { type: "gras"; texte: string }
  | { type: "italique"; texte: string }
  | { type: "code"; texte: string }
  | { type: "lien"; texte: string; cible: string };

export function ancreDe(texte: string): string {
  return normaliser(texte).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

export function analyser(source: string): Bloc[] {
  const blocs: Bloc[] = [];
  let paragraphe: string[] = [];
  let liste: { ordonnee: boolean; elements: string[] } | null = null;
  let encadre: string[] = [];
  const fermer = () => {
    if (paragraphe.length) blocs.push({ type: "paragraphe", texte: paragraphe.join(" ") });
    if (liste) blocs.push({ type: "liste", ...liste });
    if (encadre.length) blocs.push({ type: "encadre", texte: encadre.join(" ") });
    paragraphe = [];
    liste = null;
    encadre = [];
  };
  for (const brute of source.replace(/\r/g, "").split("\n")) {
    const ligne = brute.trimEnd();
    const t = /^(#{1,3})\s+(.*?)(?:\s+\{#([\w-]+)\})?$/.exec(ligne);
    const img = /^!\[([^\]]*)\]\(([^)\s]+)\)$/.exec(ligne.trim());
    const puce = /^\s*-\s+(.*)$/.exec(ligne);
    const num = /^\s*\d+\.\s+(.*)$/.exec(ligne);
    const cit = /^>\s?(.*)$/.exec(ligne);
    if (!ligne.trim()) {
      fermer();
    } else if (t) {
      fermer();
      blocs.push({ type: "titre", niveau: t[1].length as 1 | 2 | 3, texte: t[2], ancre: t[3] ?? ancreDe(t[2]) });
    } else if (img) {
      fermer();
      blocs.push({ type: "image", alt: img[1], src: img[2] });
    } else if (puce || num) {
      const ordonnee = Boolean(num);
      if (!liste || liste.ordonnee !== ordonnee) {
        fermer();
        liste = { ordonnee, elements: [] };
      }
      liste.elements.push((puce ?? num)![1]);
    } else if (cit) {
      if (!encadre.length) fermer();
      encadre.push(cit[1]);
    } else if (liste && /^\s{2,}\S/.test(brute)) {
      // Suite d'un élément de liste sur la ligne suivante.
      liste.elements[liste.elements.length - 1] += ` ${ligne.trim()}`;
    } else {
      if (liste || encadre.length) fermer();
      paragraphe.push(ligne.trim());
    }
  }
  fermer();
  return blocs;
}

export function enLigne(texte: string): EnLigne[] {
  const r: EnLigne[] = [];
  const motif = /\*\*([^*]+)\*\*|\*([^*]+)\*|`([^`]+)`|\[([^\]]+)\]\(([^)\s]+)\)/g;
  let dernier = 0;
  for (let m = motif.exec(texte); m; m = motif.exec(texte)) {
    if (m.index > dernier) r.push({ type: "texte", texte: texte.slice(dernier, m.index) });
    if (m[1] !== undefined) r.push({ type: "gras", texte: m[1] });
    else if (m[2] !== undefined) r.push({ type: "italique", texte: m[2] });
    else if (m[3] !== undefined) r.push({ type: "code", texte: m[3] });
    else r.push({ type: "lien", texte: m[4], cible: m[5] });
    dernier = motif.lastIndex;
  }
  if (dernier < texte.length) r.push({ type: "texte", texte: texte.slice(dernier) });
  return r;
}

/** Texte brut (pour la recherche et les infobulles). */
export function texteBrut(texte: string): string {
  return enLigne(texte).map((x) => x.texte).join("");
}
