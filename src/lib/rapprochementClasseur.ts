/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §RAPPROCHER-CLASSEUR — Version 0.109.0 : le résultat de « Rapprocher deux tableaux » (§RAPPROCHER), en
 * classeur Excel, avec de vraies formules RECHERCHEX ou en valeurs.
 *
 * Excel ne rapproche que des écritures identiques (à la casse près). Quand les deux colonnes le sont,
 * la formule s'appuie sur elles. Sinon, les deux feuilles reçoivent une colonne « Clé de
 * rapprochement », écrite pareil des deux côtés, et la formule s'appuie sur elle : elle reste ainsi courte et
 * lisible, quoi qu'il ait fallu nettoyer. Les pièges connus d'Excel sont évités ici : une cellule vide
 * rapportée qui devient 0, une clé vide qui trouve la première ligne blanche, un code pris pour un nombre.
 */
import { formuleFichier, formuleFrancaise, nomFeuilleFormule, texteFormule } from "./formules";
import { colonneDates, estNombre, Paire, Rapport, Rapprochement } from "./rapprochement";
import { estVide, nombreDe, Tableau, texteValeur, Valeur } from "./tableauType";
import { Cellule, Feuille, lettre, nomFeuille } from "../technique/xlsx";

export const TITRE_CLE = "Clé de rapprochement";
export const TITRE_STATUT = "Rapprochement";
/** Une ligne sans clé : ce tiret ne se trouve jamais en face. */
const SANS_CLE = "—";

export interface Demande {
  A: Tableau;
  B: Tableau;
  paires: Paire[];
  r: Rapprochement;
  rapports: Rapport[];
  /** Ce qu'on écrit quand rien n'est trouvé : « introuvable », rien, 0… */
  siAbsent: string;
}

/** Une clé telle qu'Excel la compare : la nature compte, la casse non. */
const cleExcel = (v: Valeur | undefined) => (typeof v === "string" ? `s${v.toLowerCase()}` : typeof v === "number" ? `n${v}` : v && typeof v === "object" ? `n${v.n}` : v === true || v === false ? `b${v}` : "");

/** NB.SI.ENS et SOMME.SI.ENS prennent « 01 » pour 1, et « * » pour n'importe quoi. */
const piegeuse = (t: string) => /[*?~]|^[<>=]/.test(t) || (/^[\d\s.,/:+-]+$/.test(t) && /\d/.test(t)) || /^\d+e\d+$/i.test(t) || t.length > 250;

/** Les colonnes communes se suffisent-elles, telles qu'elles sont écrites ? */
export function clesDirectes({ A, B, paires, r, rapports }: Demande): boolean {
  if (paires.length !== 1) return false;
  const [{ a, b }] = paires;
  const compte = rapports.some((x) => "nombre" in x || x.mode === "somme" || x.mode === "liste");
  const index = new Map<string, number[]>([[cleExcel(B.titres[b]), [-1]]]);
  for (let i = 0; i < B.lignes.length; i++) {
    const v = B.lignes[i][b];
    if (compte && typeof v === "string" && piegeuse(v)) return false;
    const k = cleExcel(v);
    const l = index.get(k);
    if (l) l.push(i);
    else index.set(k, [i]);
  }
  return A.lignes.every((l, i) => {
    const v = l[a];
    if (estVide(v) || r.statuts[i] === "validee" || (compte && typeof v === "string" && piegeuse(v))) return false;
    const la = index.get(cleExcel(v)) ?? [];
    const ici = r.lignes[i];
    return la.length === ici.length && la[0] === ici[0] && la[la.length - 1] === ici[ici.length - 1];
  });
}

/** L'écriture des clés dans la colonne d'appui : des nombres si toutes en sont, jamais un texte qui en a l'air. */
function ecritureCles(r: Rapprochement): (cle: string) => string | number {
  const toutes = [...new Set([...r.clesA, ...r.clesB])].filter(Boolean);
  if (toutes.every((k) => /^(0|[1-9]\d{0,14})$/.test(k))) return (k) => (k ? Number(k) : SANS_CLE);
  const neutre: Record<string, string> = { "*": "×", "?": "¿", "~": "¬" };
  return (k) => (!k ? SANS_CLE : piegeuse(k) ? `n° ${k.replace(/[*?~]/g, (c) => neutre[c])}`.slice(0, 250) : k);
}

export interface Plan {
  direct: boolean;
  nomResultat: string;
  nomReference: string;
  /** Colonne d'appui dans la feuille de résultat et dans la référence. */
  cleA: number;
  cleB: number;
  /** Décalage des colonnes de la référence (1 quand la clé est posée devant). */
  decalage: number;
  ecrire: (cle: string) => string | number;
  /** La formule d'une colonne rapportée, pour une ligne de la feuille (2 : la première). */
  formule: (rapport: Rapport, ligne: number) => string;
}

const absent = (t: string) => (/^-?\d+$/.test(t.trim()) ? Number(t) : t);

/** §RAPPROCHER-PLAN — Où va chaque chose, et la formule de chaque colonne. */
export function planifier(d: Demande): Plan {
  const { A, B, paires, rapports } = d;
  const direct = clesDirectes(d);
  const noms = new Set<string>();
  const nomResultat = nomFeuille("Résultat", noms);
  const nomReference = nomFeuille((B.nom || "Référence").replace(/'/g, "’"), noms);
  const cleA = direct ? paires[0].a : A.titres.length;
  const cleB = direct ? paires[0].b : 0;
  const decalage = direct ? 0 : 1;
  const F = nomFeuilleFormule(nomReference);
  const colonne = (c: number) => `${F}!$${lettre(c)}:$${lettre(c)}`;
  const bornee = (c: number) => `${F}!$${lettre(c)}$2:$${lettre(c)}$${B.lignes.length + 1}`;
  const nf = absent(d.siAbsent);
  const non = typeof nf === "number" ? String(nf) : texteFormule(nf);
  const trous = new Map(rapports.map((x) => ("nombre" in x ? [-1, false] : [x.colonne, B.lignes.some((l) => estVide(l[x.colonne]))])));
  const formule = (x: Rapport, ligne: number): string => {
    const k = `$${lettre(cleA)}${ligne}`;
    const cles = colonne(cleB);
    if ("nombre" in x) return `COUNTIFS(${cles},${k})`;
    const c = x.colonne + decalage;
    if (x.mode === "somme") return `IF(COUNTIFS(${cles},${k})=0,${non},SUMIFS(${colonne(c)},${cles},${k}))`;
    if (x.mode === "liste") return `IF(COUNTIFS(${cles},${k})=0,${non},IFERROR(TEXTJOIN(" ; ",TRUE,UNIQUE(FILTER(${bornee(c)},(${bornee(cleB)}=${k})*(${bornee(c)}<>"")))),""))`;
    const cherche = `XLOOKUP(${k},${cles},${colonne(c)},${non}${x.mode === "derniere" ? ",0,-1" : ""})`;
    // Une cellule vide rapportée s'afficherait « 0 » : on la rend vide.
    return trous.get(x.colonne) ? `IF(${cherche}="","",${cherche})` : cherche;
  };
  return { direct, nomResultat, nomReference, cleA, cleB, decalage, ecrire: ecritureCles(d.r), formule };
}

/** §RAPPROCHER-VALEUR — Ce qu'une ligne rapporte (le même résultat que la formule, calculé ici). */
export function valeurRapportee(B: Tableau, rapport: Rapport, rangs: number[], siAbsent: string): Valeur {
  if ("nombre" in rapport) return rangs.length;
  if (!rangs.length) return absent(siAbsent);
  const cellules = rangs.map((i) => B.lignes[i][rapport.colonne]);
  if (rapport.mode === "somme") {
    const n = cellules.reduce<number>((s, v) => s + (nombreDe(v) ?? 0), 0);
    return Number(n.toPrecision(15));
  }
  if (rapport.mode === "liste") {
    const vus = new Map<string, string>();
    for (const v of cellules) {
      const t = v && typeof v === "object" ? texteValeur(v.n) : texteValeur(v);
      if (t && !vus.has(t.toLowerCase())) vus.set(t.toLowerCase(), t);
    }
    return [...vus.values()].join(" ; ");
  }
  const v = cellules[rapport.mode === "derniere" ? cellules.length - 1 : 0];
  return estVide(v) ? "" : v;
}

export const titreRapport = (B: Tableau, x: Rapport) => ("nombre" in x ? `Nombre de lignes dans ${B.nom}` : B.titres[x.colonne]);

/** Le format d'affichage d'une colonne (dates, pourcentages), pris à sa première cellule qui en porte un. */
function formatColonne(B: Tableau, x: Rapport): string | undefined {
  if ("nombre" in x || x.mode === "liste") return undefined;
  for (const l of B.lignes) {
    const v = l[x.colonne];
    if (v && typeof v === "object") return v.format;
  }
  return undefined;
}

/** Des titres tous différents, les colonnes rapportées s'effaçant devant celles du tableau. */
function titresUniques(titres: string[]): string[] {
  const vus = new Set<string>();
  return titres.map((t) => {
    let n = t;
    for (let i = 2; vus.has(n.toLowerCase()); i++) n = `${t} (${i})`;
    vus.add(n.toLowerCase());
    return n;
  });
}

export function phraseStatut(d: Demande, i: number): string {
  const { r, B, paires } = d;
  if (r.statuts[i] === "introuvable") return "Introuvable";
  if (r.statuts[i] === "vide") return "Sans clé";
  if (r.statuts[i] === "retrouvee") return "Retrouvé";
  return `Rapproché de « ${paires.map((p) => texteValeur(B.lignes[r.lignes[i][0]][p.b])).filter(Boolean).join(", ")} »`;
}

/** Le tableau complété, ligne par ligne (pour l'aperçu comme pour le classeur). */
export function titresResultat(d: Demande): string[] {
  return titresUniques([...d.A.titres, ...d.rapports.map((x) => titreRapport(d.B, x)), TITRE_STATUT]);
}

const TAILLE_MAX = 32000;

/** §RAPPROCHER-FEUILLES — Les feuilles du classeur produit. */
export function feuillesRapprochement(d: Demande, enFormules: boolean): Feuille[] {
  const { A, B, paires, r, rapports, siAbsent } = d;
  const plan = planifier(d);
  const appui = enFormules && !plan.direct;
  const formats = rapports.map((x) => formatColonne(B, x));
  const titres = titresResultat(d);
  const n = A.titres.length;
  const feuilles: Feuille[] = [
    {
      nom: plan.nomResultat,
      colonnes: appui ? titresUniques([...titres.slice(0, n), TITRE_CLE, ...titres.slice(n)]) : titres,
      ajoutees: Array.from({ length: rapports.length + (appui ? 2 : 1) }, (_, i) => n + i),
      lignes: A.lignes.map((l, i) => {
        const rapportees = rapports.map((x, j): Cellule => {
          const v = valeurRapportee(B, x, r.lignes[i], siAbsent);
          if (!enFormules || (typeof v === "string" && v.length > TAILLE_MAX)) return typeof v === "string" ? v.slice(0, TAILLE_MAX) : v;
          return { formule: formuleFichier(plan.formule(x, i + 2)), resultat: v === null ? "" : typeof v === "object" ? v.n : v, format: formats[j], matricielle: "mode" in x && x.mode === "liste" };
        });
        return [...l, ...(appui ? [plan.ecrire(r.retenues[i] || r.clesA[i])] : []), ...rapportees, phraseStatut(d, i)];
      }),
    },
  ];
  if (enFormules) {
    // Un nombre rangé en texte ne s'additionne pas dans Excel : il redevient un nombre.
    const sommes = new Set(rapports.flatMap((x) => ("mode" in x && x.mode === "somme" ? [x.colonne] : [])));
    feuilles.push({
      nom: plan.nomReference,
      colonnes: appui ? titresUniques([TITRE_CLE, ...B.titres]) : B.titres,
      ajoutees: appui ? [0] : [],
      lignes: B.lignes.map((l, i) => {
        const cellules = l.map((v, c) => (sommes.has(c) && typeof v === "string" ? nombreDe(v) ?? v : v));
        return appui ? [r.clesB[i] ? plan.ecrire(r.clesB[i]) : null, ...cellules] : cellules;
      }),
    });
  }
  if (r.sansReponse.length)
    feuilles.push({
      nom: "Introuvables",
      colonnes: titresUniques([...paires.map((p) => A.titres[p.a]), "Lignes concernées", "Première ligne"]),
      lignes: r.sansReponse.map((s) => [...paires.map((p) => A.lignes[s.lignes[0]][p.a]), s.lignes.length, s.lignes[0] + 2]),
    });
  if (r.jamaisCitees.length) feuilles.push({ nom: "Jamais citées", colonnes: B.titres, lignes: r.jamaisCitees.map((i) => B.lignes[i]) });
  return feuilles;
}

/** §RAPPROCHER-PHRASE — La formule d'une colonne, dite en une phrase. */
export function phraseFormule(d: Demande, x: Rapport): string {
  const { A, B, paires, siAbsent } = d;
  const quoi = paires.map((p) => `« ${A.titres[p.a]} »`).join(" et ");
  const non = siAbsent.trim() ? `écrit « ${siAbsent.trim()} »` : "laisse la case vide";
  if ("nombre" in x) return `Compte les lignes de « ${B.nom} » qui ont le même ${quoi}.`;
  const titre = `« ${B.titres[x.colonne]} »`;
  const action =
    x.mode === "somme" ? `additionne ${titre} sur toutes les lignes trouvées`
    : x.mode === "liste" ? `réunit les ${titre} trouvés, sans répétition`
    : `rapporte ${titre}${x.mode === "derniere" ? " de la dernière ligne trouvée" : ""}`;
  return `Cherche ${quoi} dans « ${B.nom} » et ${action} ; sinon, ${non}.`;
}
export const formuleLisible = (plan: Plan, x: Rapport) => formuleFrancaise(plan.formule(x, 2));

/** Les modes qui ont un sens pour une colonne. */
export function modesPossibles(B: Tableau, colonne: number, numerique: boolean): ("premiere" | "derniere" | "somme" | "liste")[] {
  return ["premiere", "derniere", ...(numerique ? (["somme"] as const) : []), ...(colonneDates(B, colonne) || B.lignes.some((l) => estNombre(l[colonne]) && typeof l[colonne] === "object") ? [] : (["liste"] as const))];
}
