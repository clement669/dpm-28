/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §CALCUL — Version 0.109.0 : le moteur de calcul de l'outil, derrière une porte à nous.
 *
 * C'est HyperFormula 3.5.0 (Handsontable), sous licence GPL v3, compatible avec l'AGPL de l'outil. La
 * version est tenue à la 3.5.0, exactement : la 4.0.0 est devenue propriétaire (voir
 * AUTEUR-ET-LICENCE.md). Rien d'autre que ce fichier ne doit l'appeler : on pourra ainsi le remplacer.
 *
 * Premier usage (§CALCUL-CONTROLE) : avant de remettre un classeur, ses formules sont recalculées et
 * comparées aux résultats annoncés. Chercher dans une colonne entière est lent pour ce moteur ; sur de grands
 * tableaux, on contrôle donc un échantillon de lignes, choisi pour couvrir tous les cas.
 */
import { HyperFormula, RawCellContent } from "hyperformula";
import { Demande, planifier, valeurRapportee } from "../lib/rapprochementClasseur";
import { nombreDe, Valeur } from "../lib/tableauType";

/** Une cellule pour le moteur : l'apostrophe dit « du texte », sinon « 01 » deviendrait 1. */
const brute = (v: Valeur | undefined): RawCellContent => (v === null || v === undefined || v === "" ? null : typeof v === "string" ? `'${v}` : typeof v === "object" ? v.n : v);

/** Calcule un classeur et rend les valeurs demandées. */
export function calculer(feuilles: Record<string, RawCellContent[][]>, feuille: string): unknown[][] {
  const lignes = Math.max(1000, ...Object.values(feuilles).map((f) => f.length + 10));
  // Comme Excel : « é » et « e » diffèrent, la casse ne compte pas.
  const h = HyperFormula.buildFromSheets(feuilles, { licenseKey: "gpl-v3", accentSensitive: true, caseSensitive: false, useArrayArithmetic: true, useWildcards: true, maxRows: lignes, maxColumns: 1000 });
  try {
    return h.getSheetValues(h.getSheetId(feuille)!);
  } finally {
    h.destroy();
  }
}

export interface Controle {
  /** Formules recalculées. */
  verifiees: number;
  /** Formules en tout. */
  total: number;
  ecarts: { ligne: number; colonne: number; attendu: string; obtenu: string }[];
}

const COMPARAISONS_MAX = 600_000;

/** Des lignes de chaque sorte (retrouvée, validée, introuvable, sans clé, à plusieurs réponses), réparties sur tout le tableau. */
function echantillon({ r }: Demande, taille: number): number[] {
  const n = r.statuts.length;
  if (n <= taille) return r.statuts.map((_, i) => i);
  const choisies = new Set<number>();
  const sortes = new Map<string, number>();
  for (let i = 0; i < n; i++) {
    const s = `${r.statuts[i]}${r.lignes[i].length > 1 ? "+" : ""}`;
    const deja = sortes.get(s) ?? 0;
    if (deja < taille / 10) {
      choisies.add(i);
      sortes.set(s, deja + 1);
    }
  }
  for (let i = 0; i < n && choisies.size < taille; i += Math.max(1, Math.floor(n / taille))) choisies.add(i);
  return [...choisies].sort((a, b) => a - b).slice(0, taille);
}

/** §CALCUL-CONTROLE — Les formules du classeur, recalculées par le moteur et comparées à ce qu'on annonce. */
export function controlerFormules(d: Demande): Controle {
  const { A, B, paires, r, rapports, siAbsent } = d;
  const plan = planifier(d);
  const taille = Math.max(15, Math.min(400, Math.floor(COMPARAISONS_MAX / Math.max(1, B.lignes.length * rapports.length))));
  const lignes = echantillon(d, taille);
  const utiles = new Map(rapports.flatMap((x) => ("mode" in x ? [[x.colonne, x.mode === "somme"] as const] : [])));
  for (const x of rapports) if ("mode" in x && x.mode === "somme") utiles.set(x.colonne, true);
  // Seule différence connue avec Excel : ce moteur change en 0 une case vide trouvée par RECHERCHEX avant même
  // qu'on la compare à "". On lui donne un texte vide à la place (une apostrophe seule).
  const trouvable = (v: Valeur, somme: boolean) => brute(somme && typeof v === "string" ? nombreDe(v) ?? v : v) ?? "'";
  const reference: RawCellContent[][] = [
    [...(plan.direct ? [] : ["'Clé"]), ...B.titres.map((t) => `'${t}`)],
    ...B.lignes.map((l, i) => {
      const cellules = l.map((v, c) => (utiles.has(c) ? trouvable(v, utiles.get(c)!) : plan.direct && c === paires[0].b ? brute(v) : null));
      return plan.direct ? cellules : [r.clesB[i] ? brute(plan.ecrire(r.clesB[i])) : null, ...cellules];
    }),
  ];
  const premiere = A.titres.length + 1;
  const resultat: RawCellContent[][] = [
    [],
    ...lignes.map((i, n) => {
      const l: RawCellContent[] = Array.from({ length: premiere }, () => null);
      l[plan.cleA] = plan.direct ? brute(A.lignes[i][paires[0].a]) : brute(plan.ecrire(r.retenues[i] || r.clesA[i]));
      return [...l, ...rapports.map((x) => `=${plan.formule(x, n + 2).replace(/,TRUE,/g, ",TRUE(),")}`)];
    }),
  ];
  const valeurs = calculer({ [plan.nomReference]: reference, [plan.nomResultat]: resultat }, plan.nomResultat);
  const ecarts: Controle["ecarts"] = [];
  lignes.forEach((i, n) =>
    rapports.forEach((x, c) => {
      const attendu = valeurRapportee(B, x, r.lignes[i], siAbsent);
      const obtenu = valeurs[n + 1]?.[premiere + c];
      if (!pareil(attendu, obtenu)) ecarts.push({ ligne: i + 2, colonne: c, attendu: String(brute(attendu) ?? ""), obtenu: typeof obtenu === "object" && obtenu ? String((obtenu as { value?: string }).value) : String(obtenu ?? "") });
    }),
  );
  return { verifiees: lignes.length * rapports.length, total: A.lignes.length * rapports.length, ecarts };
}

function pareil(attendu: Valeur, obtenu: unknown): boolean {
  const a = attendu && typeof attendu === "object" ? attendu.n : attendu;
  if (a === null || a === "") return obtenu === null || obtenu === undefined || obtenu === "";
  if (typeof a === "number") return typeof obtenu === "number" && Math.abs(a - obtenu) <= Math.max(1e-9, Math.abs(a) * 1e-9);
  if (typeof a === "string") return typeof obtenu === "string" && (a === obtenu || a.replace(/,/g, ".") === obtenu.replace(/,/g, "."));
  return a === obtenu;
}
