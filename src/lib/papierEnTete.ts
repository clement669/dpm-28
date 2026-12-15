/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §PAPIER-ENTETE — Version 0.21.0 : le papier à en-tête de la division, et l'en-tête qu'on en tire.
 *
 * Nos courriers ont toujours le même en-tête : le bloc-marque de l'académie en haut à gauche, le nom
 * de la division à droite ; dessous, à gauche, le bloc « suivi par » (le bureau, « Affaire suivie
 * par : », les noms, le téléphone, les adresses électroniques, l'adresse postale) et, à droite,
 * « Chartres, le 4 novembre 2026 ».
 *
 * Ce qui ne change jamais (le bloc-marque, le nom du service, l'adresse, l'intitulé, le téléphone
 * et les adresses fonctionnelles de chaque bureau) est réglé une fois par l'administrateur, dans
 * Configuration (clé « PapierEnTete »). Rien de tout cela n'est dans le dépôt public : chaque
 * division saisit le sien. Le reste se remplit tout seul à partir des agents choisis.
 */
import type { Agent } from "./agents";
import { normaliserEmail, trouverAgent } from "./agents";

export const CLE_PAPIER = "PapierEnTete";

export interface BureauPapier {
  /** « Bureau des moyens du 1er degré ». */
  libelle: string;
  /** Téléphone du bureau, utilisé si les postes des agents ne sont pas connus. */
  telephone: string;
  /** Adresses fonctionnelles, une par ligne (sinon, celles des agents). */
  mels: string;
}

export interface PapierEnTete {
  /** Le bloc-marque : une image de la table ImagesEcrits. */
  blocMarque: { image: number; piece: number; largeurPx: number; hauteurPx: number } | null;
  /** Largeur du bloc-marque sur la page, en centimètres. */
  largeurBloc: number;
  /**
   * 0.21.1 : la mention à droite du bloc-marque, derrière un filet vertical (« Direction des services
   * départementaux de l'Éducation nationale d'Eure-et-Loir »), quand l'image ne la contient pas
   * déjà : c'est le cas du bloc-marque d'origine de l'académie, en SVG. Vide : rien.
   */
  mentionBloc: string;
  /** Le nom du service, à droite du bloc-marque (un retour à la ligne possible). */
  service: string;
  ville: string;
  /** Adresse postale, une ligne par ligne. */
  adresse: string;
  /** Début des numéros directs (« 02 36 15 ») : suivi du poste d'un agent, il donne sa ligne directe. */
  indicatif: string;
  bureaux: Record<string, BureauPapier>;
}

/**
 * §PAPIER-MENTION-PROPORTIONS — Version 0.21.3 : la mention suit le logo, quelle que soit sa taille.
 *
 * Les proportions sont relevées sur le bloc-marque officiel de la DSDEN (logo de l'académie, filet,
 * mention en Marianne grasse) et rapportées à la largeur du logo : changer la largeur agrandit ou
 * réduit le tout, sans rien déformer. Mesures sur le modèle (logo de 339 pixels de large) :
 * filet à 34 pixels du logo, épais de 3 ; texte à 30 pixels du filet ; corps de 20 pixels,
 * interligne de 24 ; première ligne de base à 64 pixels du haut du logo (le haut des capitales
 * s'aligne sur celui d'« ACADÉMIE », la dernière ligne de base sur celle d'« ORLÉANS-TOURS ») ;
 * le filet a la hauteur du logo.
 */
export interface ProportionsMention {
  /** Écart entre le logo et le filet (cm). */
  ecart: number;
  /** Épaisseur du filet (cm). */
  filet: number;
  /** Écart entre le filet et le texte (cm). */
  retrait: number;
  /** Corps du texte (cm). */
  corps: number;
  /** Interligne, en multiple du corps. */
  interligne: number;
  /** Position de la première ligne de base sous le haut du logo (cm). */
  premiereBase: number;
  /**
   * 0.21.4 : le nom du service, à droite (« Division de la Prospective et des Moyens »), mesuré sur
   * le modèle de courrier de la charte graphique (logo de 3,9 cm, service en 12 points gras) : son
   * corps (cm), son interligne et sa première ligne de base, le haut de ses capitales étant aligné
   * sur celui de la mention.
   */
  corpsService: number;
  interligneService: number;
  baseService: number;
}
export function proportionsMention(largeurLogo: number): ProportionsMention {
  const l = largeurLogo;
  const corps = l * (20 / 339);
  const premiereBase = l * (64 / 339);
  // Marianne : capitales de 0,7 corps.
  const corpsService = l * (0.4233 / 3.91);
  return { ecart: l * (34 / 339), filet: l * (3 / 339), retrait: l * (30 / 339), corps, interligne: 1.2, premiereBase, corpsService, interligneService: 1.15, baseService: premiereBase - 0.7 * corps + 0.7 * corpsService };
}
/** La mention telle qu'imprimée : apostrophes typographiques (« d’Eure-et-Loir »). */
/**
 * §PAPIER-LARGEUR-UTILE — Version 0.21.6 : avec une mention, la première rangée de l'en-tête tient
 * environ 3,95 largeurs de logo (logo, filet et mention : 2,3 ; nom du service sur une ligne :
 * 1,35 ; un écart d'au moins 0,3). Si le logo réglé est trop grand pour la largeur du texte, tout
 * est réduit d'autant, pour que rien ne passe à la ligne ni ne déborde.
 */
export function largeurLogoUtile(papier: Pick<PapierEnTete, "largeurBloc" | "mentionBloc">, largeurTexte: number): number {
  return papier.mentionBloc.trim() ? Math.min(papier.largeurBloc, largeurTexte / 3.95) : papier.largeurBloc;
}

/** La largeur du logo dans la charte graphique de la division (modèle de courrier 2025). */
export const LARGEUR_LOGO_CHARTE = 3.9;
export const lignesMention = (mention: string) => mention.trim().split("\n").map((l) => l.trim().replace(/'/g, "\u2019"));

export const PAPIER_PAR_DEFAUT: PapierEnTete = {
  blocMarque: null,
  largeurBloc: 9.5,
  mentionBloc: "",
  service: "Division de la Prospective\net des Moyens",
  ville: "Chartres",
  adresse: "",
  indicatif: "",
  bureaux: {},
};

export function lirePapier(json: string | undefined): PapierEnTete {
  try {
    const v = JSON.parse(json || "{}") as Partial<PapierEnTete>;
    const b = v.blocMarque;
    return {
      blocMarque: b && Number(b.piece) > 0 ? { image: Number(b.image) || 0, piece: Number(b.piece), largeurPx: Number(b.largeurPx) || 0, hauteurPx: Number(b.hauteurPx) || 0 } : null,
      largeurBloc: Number(v.largeurBloc) > 0 ? Number(v.largeurBloc) : PAPIER_PAR_DEFAUT.largeurBloc,
      mentionBloc: typeof v.mentionBloc === "string" ? v.mentionBloc : "",
      service: typeof v.service === "string" ? v.service : PAPIER_PAR_DEFAUT.service,
      ville: typeof v.ville === "string" && v.ville.trim() ? v.ville : PAPIER_PAR_DEFAUT.ville,
      adresse: typeof v.adresse === "string" ? v.adresse : "",
      indicatif: typeof v.indicatif === "string" ? v.indicatif : "",
      bureaux: Object.fromEntries(
        Object.entries(v.bureaux ?? {}).map(([k, x]) => [k, { libelle: String(x?.libelle ?? ""), telephone: String(x?.telephone ?? ""), mels: String(x?.mels ?? "") }]),
      ),
    };
  } catch {
    return { ...PAPIER_PAR_DEFAUT };
  }
}

/* ------------------------------------------------------------------------------------------------
 * La date de la lettre.
 * --------------------------------------------------------------------------------------------- */

/** « 2026-11-04 » → « 4 novembre 2026 » ; « 1er » pour le premier du mois, comme le veut l'usage. */
export function dateEnLettres(iso: string): string {
  const [a, m, j] = iso.split("-").map(Number);
  if (!a || !m || !j) return "";
  const mois = new Date(a, m - 1, j).toLocaleDateString("fr-FR", { month: "long" });
  return `${j === 1 ? "1er" : j} ${mois} ${a}`;
}

export function aujourdhuiIso(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function ligneDate(ville: string, iso: string): string {
  return `${ville || PAPIER_PAR_DEFAUT.ville}, le ${dateEnLettres(iso)}`;
}

/* ------------------------------------------------------------------------------------------------
 * Le bloc « suivi par ».
 * --------------------------------------------------------------------------------------------- */

/** « Clément GAGNOT » : le prénom, puis le nom en capitales, comme dans nos courriers. */
export function nomCourrier(a: Pick<Agent, "prenom" | "nom">): string {
  return [a.prenom.trim(), a.nom.trim().toLocaleUpperCase("fr-FR")].filter(Boolean).join(" ");
}

/**
 * §PAPIER-LIGNE-AGENT — 0.72.0 : dans « Affaire suivie par », le numéro de chaque agent est mis
 * d'office : l'indicatif de la DSDEN (« 02 36 15 », sauf s'il est changé dans le papier à en-tête),
 * puis le poste à 4 chiffres de sa fiche ; sans poste renseigné, celui du standard (« 11 00 »).
 */
export const INDICATIF_PAR_DEFAUT = "02 36 15";
export const POSTE_STANDARD = "1100";

/** La ligne « Affaire suivie par : », en gras comme le nom du bureau au-dessus. */
export function ligneSuiviForte(ligne: string, rang: number): boolean {
  return rang === 0 || /^affaire suivie par/i.test(ligne.trim());
}

/** La ligne directe d'un agent : l'indicatif, puis son poste, par paires (« 02 36 15 11 91 »). */
export function ligneDirecte(indicatif: string, poste: string): string {
  const chiffres = poste.replace(/\D/g, "");
  if (!indicatif.trim() || !chiffres) return "";
  const tout = `${indicatif.replace(/\D/g, "")}${chiffres}`;
  if (tout.length !== 10) return "";
  return tout.replace(/(\d{2})(?=\d)/g, "$1 ");
}

/**
 * Plusieurs numéros d'une même ligne téléphonique s'écrivent comme dans nos courriers :
 * « 02 36 15 11 91/93 » (seule la fin change). Sinon, ils sont séparés par « / ».
 */
export function joindreNumeros(numeros: string[]): string {
  const uniques = [...new Set(numeros.filter(Boolean))];
  if (uniques.length < 2) return uniques[0] ?? "";
  const paires = uniques.map((n) => n.split(" "));
  const memeDebut = paires.every((p) => p.length === paires[0].length && p.slice(0, -1).join(" ") === paires[0].slice(0, -1).join(" "));
  return memeDebut ? `${uniques[0]}/${paires.slice(1).map((p) => p[p.length - 1]).join("/")}` : uniques.join(" / ");
}

/** Les lignes du bloc « suivi par » (la première, le bureau, s'affiche en gras). */
export function lignesSuivi(papier: PapierEnTete, agents: Agent[], suivis: string[]): string[] {
  const choisis = suivis.map((e) => trouverAgent(agents, e)).filter((a): a is Agent => Boolean(a));
  const bureau = choisis.flatMap((a) => a.bureaux).map((b) => papier.bureaux[b]).find((b) => b && b.libelle.trim());
  const lignes: string[] = [];
  lignes.push(bureau?.libelle.trim() || "");
  if (choisis.length) {
    lignes.push("Affaire suivie par :");
    for (const a of choisis) lignes.push(nomCourrier(a));
  }
  // 0.72.0 (§PAPIER-LIGNE-AGENT) : chaque agent a sa ligne ; sans poste connu, le standard.
  const indicatif = papier.indicatif.trim() || INDICATIF_PAR_DEFAUT;
  const directs = choisis.map((a) => ligneDirecte(indicatif, a.poste) || ligneDirecte(indicatif, POSTE_STANDARD));
  const tel = directs.length ? joindreNumeros(directs) : bureau?.telephone.trim() || "";
  if (tel) lignes.push(`Tél : ${tel}`);
  const fonctionnelles = (bureau?.mels ?? "").split("\n").map((x) => x.trim()).filter(Boolean);
  const mels = fonctionnelles.length ? fonctionnelles : [...new Set(choisis.map((a) => normaliserEmail(a.email)).filter(Boolean))];
  mels.forEach((m, i) => lignes.push(i === 0 ? `Mél : ${m}` : `  ${m}`));
  if (papier.adresse.trim()) {
    lignes.push("");
    lignes.push(...papier.adresse.split("\n").map((x) => x.trim()));
  }
  return lignes;
}
