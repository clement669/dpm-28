/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §ARRETE — Version 0.92.0 : l'arrêté des mesures de carte scolaire, tel que la division le signe.
 *
 * L'arrêté est un classeur Excel de deux feuilles : la première page (les « Vu », « ARRÊTE » et
 * l'objet), puis l'article 1, son tableau N° UAI · Commune - école · + · − · Observations en sept
 * parties séparées par une bande grise, l'article 2, « Fait à Chartres, le … » et la signature.
 * Ici, je range les lignes : une partie par nature de mesure, et dans chaque partie le niveau
 * (maternelle, élémentaire, primaire), puis la commune de A à Z (l'article compte, « LE GUE DE
 * LONGROI » est à la lettre L ; les accents ne comptent pas), puis le nom de l'école. La mise en
 * forme est dans §ARRETE-XLSX ; les textes réglables sont rangés dans Configuration (« Arrete »).
 */
import { normaliser } from "./annuaire";

export type PartieArrete = "poste-pre-plus" | "poste-pre-moins" | "poste-ele-plus" | "poste-ele-moins" | "decharge-direction" | "decharge-exceptionnelle" | "decharge-ter";

/** Les sept parties, dans l'ordre de l'arrêté, avec le titre de leur bande grise. */
export const PARTIES: { id: PartieArrete; titre: string }[] = [
  { id: "poste-pre-plus", titre: "Ajouts de postes en préélémentaire" },
  { id: "poste-pre-moins", titre: "Retraits de postes en préélémentaire" },
  { id: "poste-ele-plus", titre: "Ajouts de postes en élémentaire" },
  { id: "poste-ele-moins", titre: "Retraits de postes en élémentaire" },
  { id: "decharge-direction", titre: "Décharges de direction" },
  { id: "decharge-exceptionnelle", titre: "Décharges exceptionnelles" },
  { id: "decharge-ter", titre: "Décharges complémentaires (dans le cadre du TER)" },
];

export type Niveau = "maternelle" | "elementaire" | "primaire" | "";

export interface LigneArrete {
  /** L'identifiant de la mesure (table MesuresCarteScolaire), pour la retrouver depuis l'aperçu. */
  id?: number;
  partie: PartieArrete;
  uai: string;
  commune: string;
  /** Le nom de l'école, tel que l'annuaire le donne (« École maternelle Jacques Prévert »). */
  ecole: string;
  niveau: Niveau;
  /** Le libellé imprimé, quand la mesure en porte un (sinon « COMMUNE - école », §ARRETE). */
  libelle?: string;
  /** La quantité, toujours positive : un poste (1) ou une quotité de décharge (0,08). */
  quantite: number;
  observation: string;
}

/** La colonne « + » ou « − » d'une ligne. */
export function sens(l: Pick<LigneArrete, "partie">, quantiteSignee?: number): "plus" | "moins" {
  if (l.partie.endsWith("-plus")) return "plus";
  if (l.partie.endsWith("-moins")) return "moins";
  return (quantiteSignee ?? 1) < 0 ? "moins" : "plus";
}

const RANG_NIVEAU: Record<Niveau, number> = { maternelle: 0, elementaire: 1, primaire: 2, "": 3 };

/** Le niveau d'une école d'après son nom ou sa nature (« École maternelle », « École primaire »…). */
export function niveauEcole(nomOuNature: string): Niveau {
  const n = normaliser(nomOuNature);
  if (/maternelle|preelementaire/.test(n)) return "maternelle";
  if (/elementaire/.test(n)) return "elementaire";
  if (/primaire/.test(n)) return "primaire";
  return "";
}

/** La clé de tri d'un nom : sans accents ni ponctuation, l'article compris. */
const cle = (s: string) => normaliser(s).replace(/[^a-z0-9]+/g, " ").trim();

/** « CHÂTEAUDUN - École maternelle Jacques Prévert » : la commune en capitales, accents gardés. */
export function libelleArrete(commune: string, ecole: string): string {
  const c = commune.trim().toLocaleUpperCase("fr-FR");
  const e = ecole.trim();
  return c && e ? `${c} - ${e}` : c || e;
}

/** Le tri voulu par la division : niveau, puis commune, puis école (puis UAI, pour un ordre stable). */
export function comparerLignes(a: LigneArrete, b: LigneArrete): number {
  return RANG_NIVEAU[a.niveau] - RANG_NIVEAU[b.niveau] || cle(a.commune).localeCompare(cle(b.commune), "fr") || cle(a.ecole).localeCompare(cle(b.ecole), "fr") || a.uai.localeCompare(b.uai);
}

export interface PartieRemplie {
  id: PartieArrete;
  titre: string;
  lignes: LigneArrete[];
}

/** Les parties de l'arrêté, triées ; une partie sans ligne est gardée (vide) ou retirée selon `garderVides`. */
export function partiesArrete(lignes: LigneArrete[], garderVides = false): PartieRemplie[] {
  return PARTIES.map((p) => ({ ...p, lignes: lignes.filter((l) => l.partie === p.id).sort(comparerLignes) })).filter((p) => garderVides || p.lignes.length);
}

/** Les totaux de l'arrêté, pour l'aperçu : postes ajoutés et retirés, décharges données et reprises. */
export function bilanArrete(lignes: LigneArrete[]) {
  const somme = (f: (l: LigneArrete) => boolean) => Math.round(lignes.filter(f).reduce((s, l) => s + l.quantite, 0) * 100) / 100;
  return {
    postesPlus: somme((l) => l.partie === "poste-pre-plus" || l.partie === "poste-ele-plus"),
    postesMoins: somme((l) => l.partie === "poste-pre-moins" || l.partie === "poste-ele-moins"),
    ecoles: new Set(lignes.map((l) => l.uai)).size,
  };
}

/* §ARRETE-TEXTES — Les textes de l'arrêté, réglables une fois et gardés d'une année sur l'autre. */

export const CLE_ARRETE = "Arrete";

export interface TextesArrete {
  /** L'année de la rentrée (2027 pour la rentrée 2027). */
  rentree: number;
  /** En haut à droite de la première page. */
  service: string;
  /** Les « Vu… », un par paragraphe. */
  vus: string[];
  /** « LE DIRECTEUR ACADÉMIQUE… PAR DÉLÉGATION… ». */
  autorite: string;
  /** Sous « ARRÊTE » : « LES MESURES SUIVANTES… POUR LA RENTRÉE SCOLAIRE {rentree} : ». */
  objet: string;
  /** « À compter de la rentrée scolaire {rentree}, les mesures d'ajustements suivantes sont applicables : ». */
  article1: string;
  article2: string;
  /** « Chartres ». */
  lieu: string;
  /** La date de signature, en ISO (2026-12-01) ; vide : laissée en blanc pour la signature. */
  date: string;
  /** « Pour le recteur et par délégation, … » (plusieurs lignes). */
  qualite: string;
  /** Le nom du signataire. */
  signataire: string;
}

/** Les textes de départ : ceux de l'arrêté de la division, à ajuster une fois (dates d'avis, signataire). */
export function textesParDefaut(rentree: number): TextesArrete {
  return {
    rentree,
    service: "Division de la Prospective\net des Moyens",
    vus: [
      "Vu la loi n° 83-8 du 7 janvier 1983, modifiée et complétée par la loi n° 85-97 du 25 janvier 1985 relative à la répartition des compétences entre les communes, les départements, les régions et l'État,",
      "Vu la circulaire du 21 février 1986 relative à la planification scolaire pour les écoles en élémentaires et en maternelles publiques,",
      "Vu l'arrêté académique du … portant délégation permanente de signature à l'inspecteur d'académie, directeur académique des services départementaux de l'Éducation nationale d'Eure-et-Loir,",
      "Vu l'avis du Comité social d'administration spécial départemental du …,",
      "Vu l'avis du Conseil départemental de l'Éducation nationale du …,",
    ],
    autorite: "LE DIRECTEUR ACADÉMIQUE DES SERVICES DE L'ÉDUCATION NATIONALE D'EURE-ET-LOIR, PAR DÉLÉGATION DE MONSIEUR LE RECTEUR DE L'ACADÉMIE D'ORLÉANS-TOURS",
    objet: "LES MESURES SUIVANTES D'AJOUT ET DE RETRAIT DE POSTES DANS LES ÉCOLES EN CLASSES MATERNELLES ET ÉLÉMENTAIRES DU DÉPARTEMENT D'EURE-ET-LOIR POUR LA RENTRÉE SCOLAIRE {rentree} :",
    article1: "À compter de la rentrée scolaire {rentree}, les mesures d'ajustements suivantes sont applicables :",
    article2:
      "La Secrétaire générale de la direction des services départementaux de l'Éducation nationale d'Eure-et-Loir, les inspecteurs de l'Éducation nationale sont chargés, chacun en ce qui le concerne, de l'exécution du présent arrêté qui sera publié au recueil des actes administratifs de la préfecture d'Eure-et-Loir.",
    lieu: "Chartres",
    date: "",
    qualite: "Pour le recteur et par délégation,\nL'Inspecteur d'académie,\nDirecteur académique des services\nde l'Éducation nationale d'Eure-et-Loir,",
    signataire: "",
  };
}

/** Les textes rangés dans Configuration, complétés de ceux de départ ; l'année vient du scénario. */
export function lireTextes(brut: string | undefined, rentree: number): TextesArrete {
  let x: Partial<TextesArrete> = {};
  try {
    x = brut ? (JSON.parse(brut) as Partial<TextesArrete>) : {};
  } catch {
    x = {};
  }
  const d = textesParDefaut(rentree);
  return { ...d, ...x, vus: Array.isArray(x.vus) && x.vus.length ? x.vus.map(String) : d.vus, rentree };
}

/** {rentree} remplacé par l'année. */
export const avecAnnee = (t: string, rentree: number) => t.replace(/\{rentree\}/g, String(rentree));

/** « 1er décembre 2026 », « 15 décembre 2026 » ; vide si la date n'est pas donnée. */
export function dateLongue(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return "";
  const mois = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"][Number(m[2]) - 1];
  const j = Number(m[3]);
  return `${j === 1 ? "1er" : j} ${mois} ${m[1]}`;
}

/** « Fait à Chartres, le 1er décembre 2026 », ou « Fait à Chartres, le » suivi d'un blanc pour la date à la main. */
export const faitA = (t: TextesArrete) => `Fait à ${t.lieu.trim() || "Chartres"}, le ${dateLongue(t.date) || "                    "}`.trimEnd();

/** Le nom du fichier : « Arrêté des mesures - rentrée 2027.xlsx ». */
export const nomFichierArrete = (rentree: number, version = "") => `Arrêté des mesures - rentrée ${rentree}${version ? ` - ${version}` : ""}.xlsx`;
