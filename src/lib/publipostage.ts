/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §COURRIERS-REGLES — Lot 16 : le publipostage, côté règles (sans écran ni réseau).
 *
 * Un courrier est un texte où l'on a semé des champs entre chevrons, à la manière du publipostage
 * de Word : « «Formule d'appel», » devient « Madame la Directrice, » pour l'une et « Monsieur le
 * Maire, » pour l'autre. Trois sortes de champs coexistent :
 *   - les champs de l'annuaire (formule d'appel, nom, établissement, adresse…), listés dans CHAMPS ;
 *   - les accords, écrits « «chère|cher» » : la forme féminine, une barre, la forme masculine.
 *     L'outil choisit selon la civilité du destinataire ; si elle est inconnue, il écrit les deux
 *     (« chère ou cher ») plutôt que de deviner, et le signale avant l'envoi ;
 *   - les champs inconnus, souvent hérités d'un ancien modèle Word (« «CIV_MAIRE» ») : on ne les
 *     devine pas non plus ; l'écran propose de les faire correspondre à un champ connu, une fois
 *     pour toutes, et la correspondance est gardée avec le modèle.
 *
 * Reste le cas des guillemets ordinaires, si fréquents dans nos courriers : « comme ceci ». Le
 * texte entre guillemets français, espacé à la française, n'est un champ que si son nom est connu
 * (« « Formule d'appel » » l'est, et Word met justement ces espaces quand on tape un guillemet) ;
 * collé aux chevrons (« «CIV_MAIRE» »), c'est un champ, connu ou non. Ainsi une citation ne se
 * fait jamais passer pour un champ inconnu.
 *
 * Les chevrons se tapent « « » et « » » au clavier français (AltGr + W et AltGr + X sous Windows,
 * ou par la correction automatique de Word) ; « << » et « >> » sont acceptés aussi, pour qui
 * n'aurait pas la patience. Espaces insécables, apostrophes courbes et soulignés (ceux des champs
 * de fusion de Word) ne gênent pas la reconnaissance.
 */
import { Civilite, deDevant, Fiche, fonctionDe, formuleAppel, mairieDe, normaliser } from "./annuaire";
import type { ZoneCommune } from "./secteurs";

// ---------------------------------------------------------------------------
// Destinataires

/** §COURRIERS-DESTINATAIRE — Un destinataire : une fiche de l'annuaire, et pour un courrier par
 * commune, les établissements dont il est question. */
export interface Destinataire {
  cle: string;
  fiche: Fiche;
  etablissements: Fiche[];
  /** 0.51.0 : les valeurs d'un tableur importé pour ce destinataire, par nom de colonne (clé §CHAMP-TABLEUR). */
  colonnes?: Record<string, string>;
}

export interface OptionsFusion {
  /** Le ruban : « Madame le Maire » au lieu de « Madame la Maire », dans tout le document. */
  maireAuMasculin: boolean;
  /** Date du courrier (le jour même, en général). */
  date: Date;
  /** Version 0.20.0 : le numéro du registre du courrier départ (vide tant qu'il n'est pas enregistré). */
  reference?: string;
  /** 0.76.0 (§CHAMP-AUTEUR) : qui écrit le document (champs « Mon nom »…, accords selon l'auteur). */
  auteur?: Auteur;
}

/**
 * §CHAMP-AUTEUR — 0.76.0 (souhait de Clément) : l'auteur du document, pour les champs qui le concernent
 * (« Mon nom », « Ma fonction »…) et pour les accords qui se rapportent à lui (« je soussigné·e »).
 * L'auteur est celui qui a créé le document : un collègue qui l'ouvre ne le voit pas changer de nom.
 */
export interface Auteur {
  prenom: string;
  nom: string;
  fonction: string;
  telephone: string;
  courriel: string;
  bureau: string;
  /** « Féminin », « Masculin » ou vide (Agents, colonne Genre). */
  genre: string;
}

const civiliteDe = (d: Destinataire): Civilite => d.fiche.responsable?.civilite ?? "";

const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];

/** « 3 décembre 2026 », « 1er janvier 2027 ». */
export function dateEnLettres(d: Date): string {
  const j = d.getDate();
  return `${j === 1 ? "1er" : j} ${MOIS[d.getMonth()]} ${d.getFullYear()}`;
}

/** « l'école A, le collège B et l'école C » ; ici sans article, les noms tels qu'ils sont. */
export function enumerer(noms: string[]): string {
  if (noms.length <= 1) return noms[0] ?? "";
  return `${noms.slice(0, -1).join(", ")} et ${noms[noms.length - 1]}`;
}

// ---------------------------------------------------------------------------
// Les champs

export type GroupeChamp = "Destinataire" | "Formules" | "Établissement" | "Adresse" | "Courrier par commune" | "Divers" | "Auteur" | "Tableur";

/** §COURRIERS-CHAMPS — La liste des champs : leur nom tel qu'on l'écrit, une aide et un exemple. */
export interface Champ {
  nom: string;
  groupe: GroupeChamp;
  aide: string;
  exemple: string;
  /** Écrit sur plusieurs lignes (une adresse, une liste). */
  multiligne?: boolean;
  /** Le champ change selon la civilité : son absence mérite une alerte. */
  genre?: boolean;
  valeur: (d: Destinataire, o: OptionsFusion) => string;
}

const formule = (d: Destinataire, o: OptionsFusion) => formuleAppel(d.fiche, civiliteDe(d), { maireAuMasculin: o.maireAuMasculin });

/**
 * §COURRIERS-POLITESSE — La formule de politesse, selon à qui l'on écrit. Aux élus, la « considération
 * distinguée » ; aux directions d'école, aux chefs d'établissement et aux services, les « salutations
 * distinguées », d'usage d'une administration vers ceux qui relèvent d'elle. Si la maison préfère
 * d'autres tournures, c'est ici qu'on les change, et nulle part ailleurs.
 */
export function formuleDePolitesse(d: Destinataire, o: OptionsFusion): string {
  const appel = formule(d, o);
  return d.fiche.categorie === "mairie"
    ? `Je vous prie d'agréer, ${appel}, l'expression de ma considération distinguée.`
    : `Je vous prie d'agréer, ${appel}, l'expression de mes salutations distinguées.`;
}

/** Adresse sans la ligne de la personne : établissement, rue, code postal et COMMUNE. */
const adresseSeule = (f: Fiche) => [f.nom, ...f.adresse, `${f.codePostal} ${f.commune.toUpperCase()}`.trim()].filter(Boolean);

export const CHAMPS: Champ[] = [
  {
    nom: "Formule d'appel",
    groupe: "Destinataire",
    aide: "Selon la fonction et la civilité ; « Madame, Monsieur » si la civilité est inconnue.",
    exemple: "Madame la Directrice",
    genre: true,
    valeur: formule,
  },
  {
    nom: "Formule de politesse",
    groupe: "Formules",
    aide: "La phrase finale, accordée au destinataire : « l'expression de ma considération distinguée » pour un élu, « de mes salutations distinguées » pour un chef d'établissement ou une direction d'école.",
    exemple: "Je vous prie d'agréer, Madame la Directrice, l'expression de mes salutations distinguées.",
    genre: true,
    valeur: (d, o) => formuleDePolitesse(d, o),
  },
  { nom: "Civilité", groupe: "Destinataire", aide: "Madame ou Monsieur.", exemple: "Madame", genre: true, valeur: (d) => civiliteDe(d) },
  { nom: "Nom", groupe: "Destinataire", aide: "Prénom et nom de la personne, s'ils sont connus.", exemple: "Claire MARTIN", valeur: (d) => d.fiche.responsable?.nom ?? "" },
  {
    nom: "Fonction",
    groupe: "Destinataire",
    aide: "Accordée : Directrice, Principal, Maire déléguée…",
    exemple: "Directrice",
    genre: true,
    valeur: (d) => (civiliteDe(d) ? fonctionDe(d.fiche, civiliteDe(d)) : ""),
  },
  { nom: "Établissement", groupe: "Établissement", aide: "Nom de l'établissement ou de la mairie.", exemple: "École élémentaire Jean Moulin", valeur: (d) => d.fiche.nom },
  { nom: "Nature", groupe: "Établissement", aide: "École maternelle, Collège, Mairie déléguée…", exemple: "École élémentaire", valeur: (d) => d.fiche.nature },
  { nom: "UAI", groupe: "Établissement", aide: "Numéro de l'établissement.", exemple: "0280000A", valeur: (d) => d.fiche.uai },
  { nom: "Circonscription", groupe: "Établissement", aide: "Pour une école.", exemple: "Chartres 1", valeur: (d) => d.fiche.circonscription },
  { nom: "Téléphone", groupe: "Établissement", aide: "", exemple: "02 37 00 00 00", valeur: (d) => d.fiche.telephone },
  { nom: "Courriel", groupe: "Établissement", aide: "", exemple: "ce.0280000a@ac-orleans-tours.fr", valeur: (d) => d.fiche.courriel },
  {
    nom: "Adresse postale",
    groupe: "Adresse",
    aide: "Le bloc complet, prêt pour une enveloppe à fenêtre : formule, établissement, rue, code postal et commune.",
    exemple: "Madame la Directrice\nÉcole élémentaire Jean Moulin\n1 rue de l'École\n28000 CHARTRES",
    multiligne: true,
    genre: true,
    valeur: (d, o) => [civiliteDe(d) ? formule(d, o) : "", ...adresseSeule(d.fiche)].filter(Boolean).join("\n"),
  },
  { nom: "Adresse", groupe: "Adresse", aide: "Rue et compléments, sans le code postal.", exemple: "1 rue de l'École", multiligne: true, valeur: (d) => d.fiche.adresse.join("\n") },
  { nom: "Code postal", groupe: "Adresse", aide: "", exemple: "28000", valeur: (d) => d.fiche.codePostal },
  { nom: "Commune", groupe: "Adresse", aide: "", exemple: "Chartres", valeur: (d) => d.fiche.commune },
  { nom: "de + commune", groupe: "Adresse", aide: "« de Chartres », « d'Anet », « du Thieulin ».", exemple: "de Chartres", valeur: (d) => (d.fiche.commune ? deDevant(d.fiche.commune) : "") },
  {
    nom: "Établissements",
    groupe: "Courrier par commune",
    aide: "Les établissements concernés, un par ligne (courrier par commune).",
    exemple: "École élémentaire Jean Moulin\nCollège Victor Hugo",
    multiligne: true,
    valeur: (d) => d.etablissements.map((e) => e.nom).join("\n"),
  },
  {
    nom: "Liste des établissements",
    groupe: "Courrier par commune",
    aide: "Les mêmes, en une phrase : « A, B et C ».",
    exemple: "École élémentaire Jean Moulin et Collège Victor Hugo",
    valeur: (d) => enumerer(d.etablissements.map((e) => e.nom)),
  },
  {
    nom: "Nombre d'établissements",
    groupe: "Courrier par commune",
    aide: "",
    exemple: "2",
    valeur: (d) => (d.etablissements.length ? String(d.etablissements.length) : ""),
  },
  // 0.76.0 (§CHAMP-AUTEUR) : l'auteur du document.
  { nom: "Mon prénom", groupe: "Auteur", aide: "Le prénom de l'auteur du document.", exemple: "Claire", valeur: (_d, o) => o.auteur?.prenom ?? "" },
  { nom: "Mon nom", groupe: "Auteur", aide: "Le nom de l'auteur, en capitales.", exemple: "MARTIN", valeur: (_d, o) => (o.auteur?.nom ?? "").toLocaleUpperCase("fr") },
  { nom: "Mon nom complet", groupe: "Auteur", aide: "Prénom NOM de l'auteur du document.", exemple: "Claire MARTIN", valeur: (_d, o) => nomComplet(o.auteur) },
  { nom: "Ma fonction", groupe: "Auteur", aide: "La fonction de l'auteur, accordée.", exemple: "Cheffe de bureau", valeur: (_d, o) => o.auteur?.fonction ?? "" },
  { nom: "Mon téléphone", groupe: "Auteur", aide: "La ligne directe de l'auteur.", exemple: "02 36 15 11 00", valeur: (_d, o) => o.auteur?.telephone ?? "" },
  { nom: "Mon courriel", groupe: "Auteur", aide: "L'adresse électronique de l'auteur.", exemple: "claire.martin@ac-orleans-tours.fr", valeur: (_d, o) => o.auteur?.courriel ?? "" },
  { nom: "Mon bureau", groupe: "Auteur", aide: "Le bureau de l'auteur.", exemple: "Bureau 1D", valeur: (_d, o) => o.auteur?.bureau ?? "" },
  { nom: "Date", groupe: "Divers", aide: "La date du jour, en toutes lettres.", exemple: "3 décembre 2026", valeur: (_d, o) => dateEnLettres(o.date) },
  {
    nom: "Référence",
    groupe: "Divers",
    aide: "Le numéro du courrier au registre du courrier départ (le même pour tous les destinataires). Il se remplit une fois le courrier enregistré, à l'étape d'envoi.",
    exemple: "DPM-2026-0042",
    valeur: (_d, o) => o.reference ?? "",
  },
];

/** « Claire MARTIN ». */
export function nomComplet(a: Auteur | undefined): string {
  return a ? `${a.prenom} ${a.nom.toLocaleUpperCase("fr")}`.trim() : "";
}

/** Quelques autres noms reconnus d'emblée (anciens modèles, fautes courantes). */
const ALIAS: Record<string, string> = {
  formule: "Formule d'appel",
  "formule appel": "Formule d'appel",
  appel: "Formule d'appel",
  civ: "Civilité",
  etablissement: "Établissement",
  ecole: "Établissement",
  cp: "Code postal",
  ville: "Commune",
};

const PAR_NOM = new Map<string, Champ>(CHAMPS.map((c) => [normaliser(c.nom), c]));
for (const [alias, nom] of Object.entries(ALIAS)) PAR_NOM.set(normaliser(alias), CHAMPS.find((c) => c.nom === nom)!);

/** Le nom d'un champ tel qu'on le compare : sans accents, sans casse, sans ponctuation. « de + commune »
 * a besoin de son « + », que normaliser() effacerait. */
export const cleChamp = (nom: string) => (/^\s*de\s*\+\s*commune\s*$/i.test(nettoyer(nom)) ? "de + commune" : normaliser(nettoyer(nom)));

/** Espaces insécables, apostrophes courbes, soulignés de Word : rien de tout cela ne doit gêner. */
export const nettoyer = (s: string) =>
  s
    .replace(/[   ]/g, " ")
    .replace(/[’`]/g, "'")
    .replace(/_/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/** Correspondances d'un modèle : nom inconnu (clé normalisée) → nom d'un champ connu, ou "" pour laisser vide. */
export type Correspondances = Record<string, string>;

export function trouverChamp(nom: string, correspondances: Correspondances = {}): Champ | "vide" | undefined {
  const cle = cleChamp(nom);
  if (cle === "de + commune") return CHAMPS.find((c) => c.nom === "de + commune");
  const direct = PAR_NOM.get(cle);
  if (direct) return direct;
  if (cle in correspondances) {
    const cible = correspondances[cle];
    return cible ? CHAMPS.find((c) => c.nom === cible) : "vide";
  }
  return undefined;
}

// ---------------------------------------------------------------------------
// Lecture des jetons

/** §COURRIERS-JETONS — « «Nom» » ou « <<Nom>> », sur une seule ligne. */
export const MOTIF_JETON = /«([^«»\n]{1,80})»|<<([^<>\n]{1,80})>>/g;

export type Jeton =
  | { sorte: "texte"; brut: string }
  | { sorte: "champ"; champ: Champ; brut: string }
  | { sorte: "vide"; brut: string }
  /** auteur : 0.76.0, l'accord suit l'auteur du document (jeton « @soussignée|soussigné »), et non le destinataire. */
  | { sorte: "accord"; feminin: string; masculin: string; brut: string; auteur?: boolean }
  | { sorte: "inconnu"; nom: string; brut: string }
  /** 0.76.0 (§CHAMP-A-REMPLIR) : un champ à remplir à la main (jeton « ?date de naissance »). */
  | { sorte: "aRemplir"; nom: string; brut: string };

export function lireJeton(interieur: string, correspondances: Correspondances = {}): Jeton {
  const brut = interieur;
  let propre = nettoyer(interieur);
  // 0.78.0 : « ? » seul, un champ à remplir glissé sur la page et pas encore nommé.
  if (propre.startsWith("?")) return { sorte: "aRemplir", nom: propre.slice(1).trim(), brut };
  const auteur = propre.startsWith("@") && propre.includes("|");
  if (auteur) propre = propre.slice(1).trim();
  if (propre.includes("|")) {
    const i = propre.indexOf("|");
    return { sorte: "accord", feminin: propre.slice(0, i).trim(), masculin: propre.slice(i + 1).trim(), brut, ...(auteur ? { auteur: true } : {}) };
  }
  const c = trouverChamp(propre, correspondances);
  if (c === "vide") return { sorte: "vide", brut };
  if (c) return { sorte: "champ", champ: c, brut };
  // Des guillemets à la française autour d'un texte quelconque : une citation, pas un champ.
  if (/^[\s\u00a0\u202f\u2009]|[\s\u00a0\u202f\u2009]$/.test(interieur)) return { sorte: "texte", brut };
  return { sorte: "inconnu", nom: propre, brut };
}

/** Tous les jetons d'un texte, dans l'ordre. */
export function jetonsDe(texte: string, correspondances: Correspondances = {}): Jeton[] {
  const r: Jeton[] = [];
  for (const m of texte.matchAll(MOTIF_JETON)) r.push(lireJeton(m[1] ?? m[2], correspondances));
  return r;
}

/** Distance d'édition (Damerau-Levenshtein restreinte) : pour proposer « Formule d'appel » à qui a tapé « Formul d'appel ». */
export function distance(a: string, b: string): number {
  const d: number[][] = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array<number>(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cout = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cout);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[a.length][b.length];
}

/** Le champ connu le plus proche d'un nom inconnu, s'il l'est assez pour être une faute de frappe. */
export function suggestion(nom: string): Champ | undefined {
  const cle = cleChamp(nom);
  let meilleur: Champ | undefined;
  let min = Infinity;
  for (const c of CHAMPS) {
    const n = distance(cle, cleChamp(c.nom));
    if (n < min) [min, meilleur] = [n, c];
  }
  // Une faute pour cinq lettres, trois au plus.
  return min <= Math.min(3, Math.max(1, Math.floor(cle.length / 5))) ? meilleur : undefined;
}

/** Les noms inconnus d'un texte (sans doublon), dans l'ordre d'apparition. */
export function champsInconnus(textes: string[], correspondances: Correspondances = {}): string[] {
  const vus = new Map<string, string>();
  for (const t of textes) for (const j of jetonsDe(t, correspondances)) if (j.sorte === "inconnu" && !vus.has(cleChamp(j.nom))) vus.set(cleChamp(j.nom), j.nom);
  return [...vus.values()];
}

// ---------------------------------------------------------------------------
// La fusion

/** La valeur d'un jeton pour un destinataire. Un champ inconnu reste tel quel, chevrons compris :
 * on le voit dans l'aperçu, et l'écran a déjà prévenu. */
export function valeurJeton(j: Jeton, d: Destinataire, o: OptionsFusion): string {
  switch (j.sorte) {
    case "champ":
      return j.champ.valeur(d, o);
    case "vide":
      return "";
    case "accord": {
      if (j.auteur) return accordAuteur(j, o.auteur);
      const civ = civiliteDe(d);
      if (civ === "Madame") return j.feminin;
      if (civ === "Monsieur") return j.masculin;
      return j.feminin === j.masculin ? j.feminin : `${j.feminin} ou ${j.masculin}`;
    }
    case "inconnu": {
      // 0.51.0 : une colonne du tableur importé (§CHAMP-TABLEUR).
      const v = d.colonnes?.[cleChamp(j.nom)];
      return v ?? `«${j.brut}»`;
    }
    case "texte":
      return `«${j.brut}»`;
    case "aRemplir":
      return `[${j.nom || "…"}]`;
  }
}

/** « soussignée », « soussigné », ou « soussigné·e » quand le genre de l'auteur n'est pas connu. */
export function accordAuteur(j: { feminin: string; masculin: string }, a: Auteur | undefined): string {
  if (a?.genre === "Féminin") return j.feminin;
  if (a?.genre === "Masculin") return j.masculin;
  if (j.feminin === j.masculin) return j.feminin;
  return j.feminin.startsWith(j.masculin) ? `${j.masculin}·${j.feminin.slice(j.masculin.length)}` : `${j.feminin} ou ${j.masculin}`;
}

/**
 * La valeur d'un jeton qui ne dépend d'aucun destinataire : les champs de l'auteur, les accords de
 * l'auteur, les champs à remplir. null pour les autres (ils attendent « Remplir pour » ou le publipostage).
 */
export function valeurSansDestinataire(interieur: string, o: OptionsFusion): string | null {
  const j = lireJeton(interieur);
  if (j.sorte === "champ" && j.champ.groupe === "Auteur") return j.champ.valeur({} as Destinataire, o);
  if (j.sorte === "accord" && j.auteur) return accordAuteur(j, o.auteur);
  if (j.sorte === "aRemplir") return `[${j.nom || "…"}]`;
  return null;
}

/** §COURRIERS-FUSION — Un texte, rempli pour un destinataire. */
export function fusionner(texte: string, d: Destinataire, o: OptionsFusion, correspondances: Correspondances = {}): string {
  return texte.replace(MOTIF_JETON, (m, a: string | undefined, b: string | undefined) => {
    const j = lireJeton(a ?? b ?? "", correspondances);
    // Une citation ou un champ inconnu restent exactement tels qu'ils étaient écrits.
    if (j.sorte === "inconnu") return d.colonnes?.[cleChamp(j.nom)] ?? m;
    return j.sorte === "texte" ? m : valeurJeton(j, d, o);
  });
}

/** §COURRIERS-ALERTES — Ce qu'il faut savoir avant d'envoyer : civilités inconnues, champs vides. */
export interface Bilan {
  /** Destinataires dont la civilité manque alors que le texte en dépend. */
  sansCivilite: Destinataire[];
  /** Pour chaque champ utilisé, les destinataires pour qui il est vide. */
  vides: { champ: string; destinataires: Destinataire[] }[];
}

export function bilan(textes: string[], destinataires: Destinataire[], o: OptionsFusion, correspondances: Correspondances = {}): Bilan {
  const jetons = textes.flatMap((t) => jetonsDe(t, correspondances));
  const dependDuGenre = jetons.some((j) => j.sorte === "accord" || (j.sorte === "champ" && j.champ.genre));
  const champs = [...new Map(jetons.filter((j): j is Extract<Jeton, { sorte: "champ" }> => j.sorte === "champ").map((j) => [j.champ.nom, j.champ])).values()];
  return {
    sansCivilite: dependDuGenre ? destinataires.filter((d) => !civiliteDe(d)) : [],
    vides: champs
      // La civilité et la fonction vides sont déjà dites par « sans civilité ».
      .filter((c) => c.nom !== "Civilité" && c.nom !== "Fonction")
      .map((c) => ({ champ: c.nom, destinataires: destinataires.filter((d) => !c.valeur(d, o).trim()) }))
      .filter((x) => x.destinataires.length > 0),
  };
}

// ---------------------------------------------------------------------------
// Choisir les destinataires

/** §COURRIERS-PAR-COMMUNE — Un courrier par commune : au maire, avec la liste des établissements choisis. */
export function destinatairesParCommune(etablissements: Fiche[], toutes: Fiche[]): { destinataires: Destinataire[]; sansMairie: Fiche[] } {
  const parCommune = new Map<string, Fiche[]>();
  for (const e of etablissements) {
    const l = parCommune.get(e.codeCommune) ?? [];
    l.push(e);
    parCommune.set(e.codeCommune, l);
  }
  const destinataires: Destinataire[] = [];
  const sansMairie: Fiche[] = [];
  for (const [code, liste] of parCommune) {
    const mairie = code ? mairieDe(toutes, code) : undefined;
    if (!mairie) {
      sansMairie.push(...liste);
      continue;
    }
    destinataires.push({ cle: `commune:${code}`, fiche: mairie, etablissements: [...liste].sort((a, b) => a.nom.localeCompare(b.nom, "fr")) });
  }
  return { destinataires: destinataires.sort((a, b) => a.fiche.commune.localeCompare(b.fiche.commune, "fr")), sansMairie };
}

export const destinatairesIndividuels = (fiches: Fiche[]): Destinataire[] =>
  [...fiches]
    .sort((a, b) => a.commune.localeCompare(b.commune, "fr") || a.nom.localeCompare(b.nom, "fr"))
    .map((f) => ({ cle: f.cle, fiche: f, etablissements: f.categorie === "mairie" ? [] : [f] }));

/**
 * La liste définitive des destinataires, d'après les fiches cochées. En courrier par commune, les
 * établissements cochés sont regroupés au nom du maire ; une mairie cochée en plus rejoint la
 * lettre de sa commune s'il y en a une (on n'écrit pas deux fois au même maire), sinon reçoit la
 * sienne.
 */
export function composerDestinataires(choisies: Fiche[], toutes: Fiche[], parCommune: boolean): { destinataires: Destinataire[]; sansMairie: Fiche[] } {
  if (!parCommune) return { destinataires: destinatairesIndividuels(choisies), sansMairie: [] };
  const r = destinatairesParCommune(choisies.filter((f) => f.categorie !== "mairie"), toutes);
  const deja = new Set(r.destinataires.map((x) => x.fiche.cle));
  const mairies = choisies.filter((f) => f.categorie === "mairie" && !deja.has(f.cle)).map((f) => ({ cle: f.cle, fiche: f, etablissements: [] }));
  return { destinataires: [...r.destinataires, ...mairies].sort((a, b) => a.fiche.commune.localeCompare(b.fiche.commune, "fr") || a.fiche.nom.localeCompare(b.fiche.nom, "fr")), sansMairie: r.sansMairie };
}

/** §COURRIERS-FILTRES — Les filtres de l'étape « Destinataires ». Une valeur vide ne filtre pas. */
export interface Filtres {
  categorie: Fiche["categorie"];
  circonscription: string;
  bassin: string;
  /** Clé d'un collège de la couche « Secteurs » (UAI, ou libellé normalisé). */
  secteur: string;
  statut: "" | "Public" | "Privé";
  nature: string;
  recherche: string;
  /** 0.26.2 : une de mes listes (§REPERES), par son numéro ; vide : toutes les fiches. */
  liste: string;
}

export const FILTRES_VIDES: Filtres = { categorie: "ecole", circonscription: "", bassin: "", secteur: "", statut: "", nature: "", recherche: "", liste: "" };

export interface Zones {
  secteurs: Map<string, ZoneCommune[]>;
  circonscriptions: Map<string, ZoneCommune[]>;
  bassins: Map<string, ZoneCommune[]>;
}

/** La commune est-elle dans cette zone ? (Une ville partagée entre deux collèges est dans les deux.) */
const communeDans = (zones: Map<string, ZoneCommune[]>, code: string, cle: string) => (zones.get(code) ?? []).some((z) => z.cle === cle);

/**
 * Une école se range dans sa propre circonscription et son propre bassin ; les mairies (et les
 * établissements sans cette information) dans ceux de leur commune, déduits des écoles. Le secteur
 * de collège, lui, est toujours celui de la commune.
 */
export function filtrer(fiches: Fiche[], f: Filtres, zones: Zones, dansListe?: Set<string>): Fiche[] {
  const mots = normaliser(f.recherche).split(" ").filter(Boolean);
  return fiches.filter((x) => {
    if (x.categorie !== f.categorie) return false;
    if (f.liste && dansListe && !dansListe.has(x.cle)) return false;
    if (f.circonscription) {
      const ok = x.circonscription ? x.circonscription === f.circonscription : communeDans(zones.circonscriptions, x.codeCommune, f.circonscription);
      if (!ok) return false;
    }
    if (f.bassin) {
      const ok = x.bassin ? x.bassin === f.bassin : communeDans(zones.bassins, x.codeCommune, f.bassin);
      if (!ok) return false;
    }
    if (f.secteur && !communeDans(zones.secteurs, x.codeCommune, f.secteur)) return false;
    if (f.statut && x.statut !== f.statut) return false;
    if (f.nature && x.nature !== f.nature) return false;
    if (mots.length) {
      const t = x.recherche || normaliser(`${x.nom} ${x.commune} ${x.uai} ${x.responsable?.nom ?? ""}`);
      if (!mots.every((m) => t.includes(m))) return false;
    }
    return true;
  });
}

// ---------------------------------------------------------------------------
// Texte de l'éditeur intégré

/**
 * §COURRIERS-FORMAT — Le format du texte rédigé dans l'outil, tel qu'il est rangé dans Grist.
 *
 * Volontairement simple et lisible à l'œil nu, pour qu'on puisse encore relire un modèle dans la
 * table Grist sans l'outil :
 *   - une ligne par paragraphe ; une ligne qui commence par « - » est un élément de liste à puces ;
 *   - **gras**, *italique*, __souligné__ ;
 *   - les champs entre chevrons, recopiés tels quels (aucune marque n'est lue à l'intérieur) ;
 *   - une barre oblique inverse protège le caractère qui la suit : « \* » est un astérisque, pas
 *     un italique. L'éditeur écrit ces protections tout seul ; on n'a jamais à les taper.
 * L'éditeur (§COURRIERS-EDITEUR) lit et écrit ce format ; le document Word et le courriel en
 * partent aussi. Changer ce format, c'est changer les trois : faites-le avec ménagement.
 */
export interface Segment {
  texte: string;
  gras: boolean;
  italique: boolean;
  souligne: boolean;
}

export interface LigneRiche {
  puce: boolean;
  segments: Segment[];
}

/** « Le **12 janvier**, *au plus tard* » → trois segments (et deux de ponctuation). */
export function segments(ligne: string): Segment[] {
  const r: Segment[] = [];
  let gras = false;
  let italique = false;
  let souligne = false;
  let courant = "";
  const pousser = () => {
    if (!courant) return;
    const dernier = r[r.length - 1];
    if (dernier && dernier.gras === gras && dernier.italique === italique && dernier.souligne === souligne) dernier.texte += courant;
    else r.push({ texte: courant, gras, italique, souligne });
    courant = "";
  };
  for (let i = 0; i < ligne.length; i++) {
    const c = ligne[i];
    if (c === "\\" && i + 1 < ligne.length) {
      courant += ligne[++i];
    } else if (c === "«") {
      // Un champ se recopie tel quel, chevrons compris.
      const fin = ligne.indexOf("»", i + 1);
      const champ = fin > i && fin - i <= 81 ? ligne.slice(i, fin + 1) : "";
      if (champ && !champ.slice(1, -1).includes("«")) {
        courant += champ;
        i = fin;
      } else courant += c;
    } else if (c === "*" && ligne[i + 1] === "*") {
      pousser();
      gras = !gras;
      i++;
    } else if (c === "_" && ligne[i + 1] === "_") {
      pousser();
      souligne = !souligne;
      i++;
    } else if (c === "*") {
      pousser();
      italique = !italique;
    } else courant += c;
  }
  pousser();
  return r;
}

/** Une ligne du format : sa puce éventuelle, et ses segments. */
export function lireLigne(ligne: string): LigneRiche {
  const m = /^\s*-\s+/.exec(ligne);
  return m ? { puce: true, segments: segments(ligne.slice(m[0].length)) } : { puce: false, segments: segments(ligne) };
}

export const lireTexteRiche = (texte: string): LigneRiche[] => texte.replace(/\r\n?/g, "\n").split("\n").map(lireLigne);

/** Protège ce qui serait pris pour une marque ; les champs restent tels quels. */
function proteger(texte: string): string {
  let r = "";
  let dernier = 0;
  for (const m of texte.matchAll(MOTIF_JETON)) {
    r += protegerBrut(texte.slice(dernier, m.index)) + m[0];
    dernier = m.index! + m[0].length;
  }
  return r + protegerBrut(texte.slice(dernier));
}
const protegerBrut = (t: string) => t.replace(/\\/g, "\\\\").replace(/\*/g, "\\*").replace(/_{2,}/g, (x) => x.replace(/_/g, "\\_"));

/** L'inverse de lireTexteRiche : des lignes et leurs marques, vers le format rangé dans Grist. */
export function ecrireTexteRiche(lignes: LigneRiche[]): string {
  return lignes
    .map((l) => {
      let r = "";
      let etat = { gras: false, italique: false, souligne: false };
      for (const s of l.segments) {
        if (!s.texte) continue;
        if (s.gras !== etat.gras) r += "**";
        if (s.souligne !== etat.souligne) r += "__";
        if (s.italique !== etat.italique) r += "*";
        r += proteger(s.texte);
        etat = s;
      }
      if (etat.italique) r += "*";
      if (etat.souligne) r += "__";
      if (etat.gras) r += "**";
      if (l.puce) return `- ${r}`;
      // Un paragraphe ordinaire qui commencerait par « - » deviendrait une puce : on protège le tiret.
      return /^\s*-\s/.test(r) ? r.replace(/^(\s*)-/, "$1\\-") : r;
    })
    .join("\n");
}

/**
 * §COURRIERS-TYPOGRAPHIE — Les espaces insécables de la typographie française : avant « : », « ; »,
 * « ! », « ? » et « » », après « « ». Sans elles, Word laisse un deux-points orphelin en début de
 * ligne, ce qui fait négligé dans une lettre officielle. Les champs (« «Nom» », sans espace)
 * n'en sont pas affectés.
 */
export const typographie = (t: string) => t.replace(/[ \u00a0]+([:;!?»])/g, "\u00a0$1").replace(/«[ \u00a0]+/g, "«\u00a0");

/** Le texte sans mise en forme, pour un courriel (les puces deviennent des tirets). */
export const sansMiseEnForme = (texte: string) =>
  lireTexteRiche(texte)
    .map((l) => `${l.puce ? "- " : ""}${l.segments.map((s) => s.texte).join("")}`)
    .join("\n");

// ---------------------------------------------------------------------------
// Le publipostage de Word, à l'ancienne

/**
 * §COURRIERS-WORD-CLASSIQUE — Le nom de colonne d'un champ dans la base Excel, et donc dans Word.
 *
 * Word n'aime ni les espaces, ni les apostrophes, ni les accents dans un nom de champ de fusion :
 * « Formule d'appel » devient Formule_d_appel. Ces noms se relisent d'ailleurs très bien dans
 * l'outil, qui les reconnaît (§COURRIERS-JETONS) : un document repris de Word revient sans heurt.
 */
export function nomColonne(nom: string): string {
  if (nom === "de + commune") return "De_commune";
  return nom
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^A-Za-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

/** Les colonnes de la base, dans l'ordre des champs. */
export const COLONNES_BASE = CHAMPS.map((c) => nomColonne(c.nom));

/** La base Excel du publipostage de Word : une colonne par champ, une ligne par destinataire, tout en texte. */
export function tableBase(destinataires: Destinataire[], o: OptionsFusion): { colonnes: string[]; lignes: string[][] } {
  return { colonnes: COLONNES_BASE, lignes: destinataires.map((d) => CHAMPS.map((c) => c.valeur(d, o))) };
}

/** Nom de fichier sûr : « Courriers - Rentrée 2027 - 3 décembre 2026.docx ». */
export function nomFichier(titre: string, date: Date, prefixe = "Courriers", extension = "docx"): string {
  const t = titre.replace(/[\\/:*?"<>|«»\n\r\t]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 80);
  return `${prefixe}${t ? ` - ${t}` : ""} - ${dateEnLettres(date)}.${extension}`;
}
