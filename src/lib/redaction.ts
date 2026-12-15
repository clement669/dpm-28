/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §REDACTION — Les règles maison du correcteur : la manière d'écrire de l'administration.
 *
 * Grammalecte veille sur la langue (orthographe, grammaire, typographie). Ces règles-ci veillent
 * sur le style que l'État s'est donné, et sur les mentions que le droit impose à certains
 * courriers. Chacune dit pourquoi, et sur quel texte elle s'appuie : la charte des grands principes
 * rédactionnels de l'État (SIG, 2024), le code des relations entre le public et l'administration,
 * le code de justice administrative, les circulaires du Premier ministre du 21 février 2012 et du
 * ministre de l'Éducation nationale du 5 mai 2021. Aucune règle n'est inventée : quand la charte ne
 * fixe pas de seuil (longueur des phrases, nombre de conjonctions), le seuil retenu est dit tel quel.
 *
 * Trois profils : « courrier » (tout), « document » (procédures, notes : la charte, sans les
 * mentions des courriers), « message » (discussions, commentaires : la langue seulement).
 *
 * Pour ajouter une règle : une entrée dans REGLES, avec son identifiant stable (il sert aux
 * contestations et aux règles écartées par la division), son explication et sa source. Puis un
 * test dans redaction.test.ts. Les règles ne lisent que le texte : aucune ne sort du poste.
 */

export type Famille = "orthographe" | "grammaire" | "typographie" | "style" | "redaction";
export type Profil = "courrier" | "document" | "message";

export interface Source {
  libelle: string;
  url: string;
}

/** Ce que le correcteur signale, d'où qu'il vienne (Grammalecte ou règle maison). */
export interface Remarque {
  debut: number;
  fin: number;
  famille: Famille;
  /** Identifiant stable de la règle (« charte.abreviations », ou celui de Grammalecte). */
  regle: string;
  titre: string;
  message: string;
  suggestions: string[];
  origine: "grammalecte" | "maison" | "albert";
  explication: string;
  source: Source;
  /** Le texte souligné. */
  extrait: string;
}

export interface ContexteRedaction {
  profil: Profil;
  /** Lot 16 : « Madame le Maire » choisi pour ce courrier (§COURRIERS-RUBAN). */
  maireAuMasculin?: boolean;
  /**
   * Version 0.20.0 : la zone du courrier. Dans la signature, les titres gardent les majuscules
   * de l'usage (« L'Inspecteur d'académie, Directeur académique… ») et le nom peut être en capitales.
   */
  zone?: "objet" | "corps" | "signature";
}

interface Trouvaille {
  debut: number;
  fin: number;
  message: string;
  suggestions?: string[];
}

export interface RegleMaison {
  id: string;
  titre: string;
  famille: Famille;
  profils: Profil[];
  explication: string;
  source: Source;
  chercher(texte: string, ctx: ContexteRedaction): Trouvaille[];
}

// ————————————————————————————————————————————————————————————— Sources

const PAGE_CHARTE = "https://www.info.gouv.fr/marque-de-letat/quelques-bonnes-pratiques-redactionnelles";
const charte = (section: string): Source => ({ libelle: `Charte des grands principes rédactionnels de l'État (SIG, 2024) — ${section}`, url: PAGE_CHARTE });
const legifrance = (article: string, code: string, id: string): Source => ({
  libelle: `Article ${article} du ${code}`,
  url: `https://www.legifrance.gouv.fr/codes/article_lc/${id}`,
});
/**
 * §REDACTION-CHARTE-JO — 0.72.0 : la charte orthotypographique du Journal officiel (DILA, janvier 2021),
 * demandée par Clément. Elle est faite pour les lois et décrets ; la charte de l'État (SIG, 2024) reste
 * la référence des courriers. Je n'ai donc repris que ses règles qui ne contredisent pas celle-ci :
 * là où elles divergent (majuscules accentuées, « 12 h 30 » contre « 12h30 », âges en lettres,
 * civilités abrégées), le correcteur garde la charte de l'État, pour ne jamais se contredire.
 */
const PAGE_CHARTE_JO = "https://www.legifrance.gouv.fr/contenu/Media/Files/autour-de-la-loi/legislatif-et-reglementaire/charte_typographique_jo_janvier_2021.pdf";
const chartejo = (section: string): Source => ({ libelle: `Charte orthotypographique du Journal officiel (DILA, janvier 2021) — ${section}`, url: PAGE_CHARTE_JO });
const ORDINAUX_LETTRES: Record<string, string> = { "2": "deuxième", "3": "troisième", "4": "quatrième" };

const CRPA = "code des relations entre le public et l'administration";
const CJA = "code de justice administrative";

export const SOURCES = {
  crpaL111_2: legifrance("L111-2", CRPA, "LEGIARTI000031367321"),
  crpaL112_3: legifrance("L112-3", CRPA, "LEGIARTI000031367338"),
  crpaR112_5: legifrance("R112-5", CRPA, "LEGIARTI000031369981"),
  crpaL114_5: legifrance("L114-5", CRPA, "LEGIARTI000031367402"),
  crpaL211_2: legifrance("L211-2", CRPA, "LEGIARTI000031367505"),
  crpaL211_5: legifrance("L211-5", CRPA, "LEGIARTI000031367513"),
  crpaL212_1: legifrance("L212-1", CRPA, "LEGIARTI000051740675"),
  crpaL411_2: legifrance("L411-2", CRPA, "LEGIARTI000031367829"),
  cjaR421_5: legifrance("R421-5", CJA, "LEGIARTI000006449946"),
  mademoiselle: {
    libelle: "Circulaire du Premier ministre n° 5575/SG du 21 février 2012 (suppression du terme « Mademoiselle »)",
    url: "https://www.legifrance.gouv.fr/circulaire/id/34682",
  },
  feminisation: {
    libelle: "Circulaire du 5 mai 2021, Règles de féminisation dans les actes administratifs du ministère (BO n° 18 du 6 mai 2021)",
    url: "https://www.education.gouv.fr/bo/21/Hebdo18/MENB2114203C.htm",
  },
  prier: { libelle: "Conjugaison du verbe prier (Wiktionnaire)", url: "https://fr.wiktionary.org/wiki/prier" },
};

// ————————————————————————————————————————————————————————————— Outils

/** Bornes de mot qui connaissent les lettres accentuées (\b ne connaît que l'ASCII). */
const G = "(?<![\\p{L}\\p{N}_])";
const D = "(?![\\p{L}\\p{N}_])";
const NBSP = " ";

function motif(source: string, drapeaux = "gu"): RegExp {
  return new RegExp(source, drapeaux);
}

/** Chaque correspondance, avec la position d'un groupe (le soulignement peut viser une partie). */
function* correspondances(texte: string, re: RegExp): Generator<RegExpExecArray> {
  re.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(texte)) !== null) {
    if (m[0] === "") {
      re.lastIndex++;
      continue;
    }
    yield m;
  }
}

/** Position d'un groupe capturé (indices « d »). */
function groupe(m: RegExpExecArray, n: number): [number, number] {
  const ind = (m as RegExpExecArray & { indices?: [number, number][] }).indices;
  if (ind && ind[n]) return ind[n];
  const i = m.index + m[0].indexOf(m[n]);
  return [i, i + m[n].length];
}

const majuscule = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** Une liste de mots, en minuscule ou avec une majuscule initiale (début de phrase). */
const casse = (mots: string[]) => mots.flatMap((m) => [m, majuscule(m)]).join("|");
const minuscule = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

/** Les phrases du texte, avec leurs positions. Une ligne est toujours une fin de phrase. */
export function phrases(texte: string): { debut: number; fin: number; texte: string }[] {
  const res: { debut: number; fin: number; texte: string }[] = [];
  const re = /[^.!?…\n]+(?:[.!?…]+|(?=\n)|$)/gu;
  for (const m of correspondances(texte, re)) {
    const brut = m[0];
    const avant = brut.length - brut.trimStart().length;
    const t = brut.trim();
    if (t) res.push({ debut: m.index + avant, fin: m.index + avant + t.length, texte: t });
  }
  return res;
}

const compterMots = (s: string) => (s.match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) ?? []).length;

/** Une ligne de liste (« - … ») : les points-virgules y sont d'usage. */
function dansListe(texte: string, pos: number): boolean {
  const debutLigne = texte.lastIndexOf("\n", pos - 1) + 1;
  return /^\s*[-–•]\s/.test(texte.slice(debutLigne, debutLigne + 4));
}

const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
const CHIFFRES = ["", "un", "deux", "trois", "quatre", "cinq", "six", "sept", "huit", "neuf"];

// ————————————————————————————————————————————————————————————— Les règles

const ABREVIATIONS: { re: string; par: string[] }[] = [
  { re: `${G}Mme${D}\\.?`, par: ["Madame"] },
  { re: `${G}Mmes${D}`, par: ["Mesdames"] },
  { re: `${G}M\\.(?=\\s+\\p{Lu})`, par: ["Monsieur"] },
  { re: `${G}MM\\.(?=\\s+\\p{Lu})`, par: ["Messieurs"] },
  { re: `${G}Me(?=\\s+\\p{Lu}\\p{Ll})`, par: ["Maître"] },
  { re: `${G}[Bb]d\\.?(?=\\s)`, par: ["boulevard"] },
  { re: `${G}[Aa]v\\.(?=\\s)`, par: ["avenue"] },
  { re: `${G}[Aa]rt\\.(?=\\s*\\d)`, par: ["article"] },
  { re: `${G}[Pp]\\.\\s?[Ee]x\\.`, par: ["par exemple"] },
  { re: `${G}[Ee]x\\.(?=\\s)`, par: ["par exemple", "exemple"] },
  { re: `${G}(?:RDV|rdv|Rdv)${D}`, par: ["rendez-vous"] },
  { re: `${G}(?:SVP|svp|S\\.V\\.P\\.)(?![\\p{L}])`, par: ["s'il vous plaît"] },
  { re: `${G}PV${D}`, par: ["procès-verbal"] },
  { re: `${G}SDF${D}`, par: ["sans domicile fixe"] },
  { re: `${G}St(?=[\\s-]\\p{Lu})`, par: ["Saint"] },
  { re: `${G}Ste(?=[\\s-]\\p{Lu})`, par: ["Sainte"] },
  { re: `${G}(?<![Aa]rticle\\s)(?<![Aa]rt\\.\\s)1(?:er|ᵉʳ)${D}(?!\\s+(?:${MOIS.join("|")}))`, par: ["premier"] },
  { re: `${G}1(?:ère|re|ʳᵉ)${D}`, par: ["première"] },
  { re: `${G}J\\.\\s?O\\.`, par: ["Journal officiel"] },
  { re: `${G}[Bb]ac${D}(?!-)`, par: ["baccalauréat"] },
  { re: `${G}[Tt]él\\.`, par: ["téléphone", "Téléphone"] },
];

const ANGLICISMES: { mots: string; par: string[]; charte?: boolean; tolere?: boolean }[] = [
  { mots: "e-mails?|emails?", par: ["courriel", "courriels"], charte: true },
  { mots: "challenger|challengée?s?", par: ["mettre au défi"], charte: true },
  { mots: "datas?", par: ["données"], charte: true },
  { mots: "feed-?backs?", par: ["commentaires", "retour"], charte: true },
  { mots: "forwarder|forwardée?s?|forwardez", par: ["transférer", "transféré"], charte: true },
  { mots: "implémenter|implémentée?s?|implémentons|implémentez", par: ["mettre en place", "mis en place"], charte: true },
  { mots: "implémentations?", par: ["mise en place"], charte: true },
  { mots: "managers?", par: ["responsable", "responsables"], charte: true },
  { mots: "meetings?", par: ["réunion", "réunions"], charte: true },
  { mots: "process", par: ["procédure", "processus"], charte: true },
  { mots: "deadlines?", par: ["date limite", "échéance"] },
  { mots: "briefings?", par: ["réunion préparatoire", "point"] },
  { mots: "d[ée]briefings?", par: ["compte rendu", "bilan"] },
  { mots: "newsletters?", par: ["lettre d'information"] },
  { mots: "mailings?", par: ["publipostage"] },
  { mots: "workshops?", par: ["atelier", "ateliers"] },
  { mots: "check-?lists?", par: ["liste de contrôle"] },
  { mots: "reporting", par: ["compte rendu", "suivi"] },
  { mots: "slides?", par: ["diapositive", "diapositives"] },
  { mots: "timing", par: ["calendrier"] },
  { mots: "brainstormings?", par: ["remue-méninges"] },
  { mots: "workflows?", par: ["circuit de validation", "processus"] },
  { mots: "best practices", par: ["bonnes pratiques"] },
  { mots: "checker", par: ["vérifier"] },
  { mots: "updater|updatée?s?", par: ["mettre à jour", "mis à jour"] },
  { mots: "parkings?", par: ["parc de stationnement"], tolere: true },
  { mots: "plannings?", par: ["calendrier", "programme"], tolere: true },
];

/** §REDACTION-FONCTIONS — Les fonctions, qui s'écrivent en minuscules. */
const FONCTIONS = [
  "Ministre", "Recteur", "Rectrice", "Directeur", "Directrice", "Inspecteur", "Inspectrice", "Proviseur", "Proviseure",
  "Principal", "Principale", "Président", "Présidente", "Conseiller", "Conseillère", "Secrétaire", "Adjoint", "Adjointe",
  "Chef", "Cheffe", "Délégué", "Déléguée", "Maire", "Sous-préfet", "Sous-préfète", "Gestionnaire", "Responsable",
];

/** §REDACTION-ACCENTS — Les mots dont la majuscule porte un accent. La liste vise l'usage courant de la division. */
const ACCENTS_E = new Set([
  "état", "états", "états-unis", "éducation", "école", "écoles", "élève", "élèves", "établissement", "établissements", "équipe", "équipes",
  "évaluation", "évaluations", "égalité", "économie", "étude", "études", "épreuve", "épreuves", "été", "élu", "élue", "élus", "élues",
  "élection", "élections", "électeur", "électeurs", "énergie", "éducateur", "éducatrice", "également", "évidemment", "étant", "écrit",
  "émission", "époque", "étape", "étapes", "événement", "événements", "évènement", "évènements", "échéance", "échéances", "élémentaire",
  "élémentaires", "équipement", "équipements", "élément", "éléments", "éventuellement", "évolution", "évolutions", "écoute", "édition",
  "éditions", "éducative", "éducatif", "éducatives", "éducatifs", "épidémie", "étranger", "étrangère", "étrangers", "étudiant", "étudiants",
]);

const MOTS_A = new Set([
  "partir", "compter", "noter", "cet", "cette", "ce", "titre", "défaut", "la", "votre", "vous", "nouveau", "bientôt", "savoir", "l'attention",
  "l'issue", "l'occasion", "l'exception", "l'appui", "l'heure", "toutes", "tous", "tout", "propos", "réception", "mon", "ma", "mes", "notre", "nos",
  "ces", "ceux", "celles", "chaque", "titre", "terme", "venir", "jour", "défaut", "l'aide", "l'avenir",
]);

/** §REDACTION-SIGLES — Les sigles de l'éducation et leur signification. */
export const LEXIQUE_SIGLES: Record<string, string> = {
  DSDEN: "direction des services départementaux de l'Éducation nationale",
  DASEN: "directeur académique des services de l'Éducation nationale",
  "IA-DASEN": "inspecteur d'académie-directeur académique des services de l'Éducation nationale",
  IEN: "inspecteur de l'Éducation nationale",
  CPC: "conseiller pédagogique de circonscription",
  EPLE: "établissement public local d'enseignement",
  UAI: "unité administrative immatriculée",
  ULIS: "unité localisée pour l'inclusion scolaire",
  SEGPA: "section d'enseignement général et professionnel adapté",
  RASED: "réseau d'aides spécialisées aux élèves en difficulté",
  AESH: "accompagnant d'élèves en situation de handicap",
  PIAL: "pôle inclusif d'accompagnement localisé",
  MDPH: "maison départementale des personnes handicapées",
  PPS: "projet personnalisé de scolarisation",
  PAP: "plan d'accompagnement personnalisé",
  PAI: "projet d'accueil individualisé",
  PPRE: "programme personnalisé de réussite éducative",
  REP: "réseau d'éducation prioritaire",
  "REP+": "réseau d'éducation prioritaire renforcé",
  ATSEM: "agent territorial spécialisé des écoles maternelles",
  EREA: "établissement régional d'enseignement adapté",
  CIO: "centre d'information et d'orientation",
  CPE: "conseiller principal d'éducation",
  CDEN: "conseil départemental de l'Éducation nationale",
  CAPD: "commission administrative paritaire départementale",
  DHG: "dotation horaire globale",
  ETP: "équivalent temps plein",
  ONDE: "outil numérique pour la direction d'école",
  AFFELNET: "affectation des élèves par le net",
  BOEN: "Bulletin officiel de l'Éducation nationale",
  DPM: "division de la prospective et des moyens",
  ENT: "espace numérique de travail",
  LSU: "livret scolaire unique",
  APC: "activités pédagogiques complémentaires",
  EPS: "éducation physique et sportive",
};

const FEMININS: Record<string, string> = {
  Directeur: "la Directrice", Recteur: "la Rectrice", Inspecteur: "l'Inspectrice", Proviseur: "la Proviseure", Principal: "la Principale",
  Président: "la Présidente", Conseiller: "la Conseillère", Préfet: "la Préfète", "Sous-préfet": "la Sous-préfète", Délégué: "la Déléguée",
  "Secrétaire général": "la Secrétaire générale", Maire: "la Maire", Ministre: "la Ministre", Adjoint: "l'Adjointe",
};

/** Formes féminines d'un mot écrit au point médian (« directeur·rice·s »). */
function doubleFlexion(base: string, suffixe: string, pluriel: boolean): string | null {
  let fem: string;
  if (suffixe === "e" || suffixe === "es") fem = base + "e";
  else if ((suffixe === "rice" || suffixe === "rices") && base.endsWith("eur")) fem = base.slice(0, -3) + "rice";
  else if ((suffixe === "trice" || suffixe === "trices") && base.endsWith("teur")) fem = base.slice(0, -4) + "trice";
  else if ((suffixe === "euse" || suffixe === "euses") && base.endsWith("eur")) fem = base.slice(0, -3) + "euse";
  else if ((suffixe === "ère" || suffixe === "ères") && base.endsWith("er")) fem = base.slice(0, -2) + "ère";
  else if (suffixe === "ne" || suffixe === "nes") fem = base + "ne";
  else if (suffixe === "le" || suffixe === "les") fem = base + "le";
  else if ((suffixe === "ve" || suffixe === "ves") && base.endsWith("f")) fem = base.slice(0, -1) + "ve";
  else return null;
  const p = pluriel || suffixe.endsWith("s");
  return p ? `${fem}s et ${base}${base.endsWith("s") || base.endsWith("x") ? "" : "s"}` : `${fem} ou ${base}`;
}

function dateValide(j: number, m: number, a: number): boolean {
  const d = new Date(a, m - 1, j);
  return d.getFullYear() === a && d.getMonth() === m - 1 && d.getDate() === j;
}

const format = (n: number) => n.toLocaleString("fr-FR").replace(/[ \s]/g, NBSP);

export const REGLES: RegleMaison[] = [
  {
    id: "charte.abreviations",
    titre: "Abréviation",
    famille: "redaction",
    profils: ["courrier", "document"],
    explication:
      "Sauf exception, la charte proscrit les abréviations : Madame, Monsieur, Maître, boulevard, avenue, article, exemple, premier, procès-verbal, rendez-vous, s'il vous plaît s'écrivent en toutes lettres. Seules sont admises cf., etc., HT, NB, n° et les unités de mesure (20 kg, 200 km, 20h).",
    source: charte("Abréviations"),
    chercher(texte) {
      const res: Trouvaille[] = [];
      for (const a of ABREVIATIONS) {
        for (const m of correspondances(texte, motif(a.re))) {
          res.push({ debut: m.index, fin: m.index + m[0].length, message: `Écrivez « ${a.par[0]} » en toutes lettres.`, suggestions: a.par });
        }
      }
      return res;
    },
  },
  {
    id: "circulaire.mademoiselle",
    titre: "« Mademoiselle »",
    famille: "redaction",
    profils: ["courrier", "document"],
    explication:
      "Depuis la circulaire du Premier ministre du 21 février 2012, les administrations éliminent « Mademoiselle » de leurs formulaires et correspondances : la civilité « Madame » convient à toutes les femmes, sans rien dire de leur situation.",
    source: SOURCES.mademoiselle,
    chercher(texte) {
      const res: Trouvaille[] = [];
      for (const m of correspondances(texte, motif(`${G}(?:Mademoiselle|mademoiselle|Mlle|Mlles)${D}`))) {
        const pluriel = m[0] === "Mlles";
        res.push({ debut: m.index, fin: m.index + m[0].length, message: "Les administrations n'emploient plus « Mademoiselle » : écrivez « Madame ».", suggestions: [pluriel ? "Mesdames" : "Madame"] });
      }
      return res;
    },
  },
  {
    id: "charte.anglicismes",
    titre: "Anglicisme",
    famille: "redaction",
    profils: ["courrier", "document"],
    explication:
      "La charte proscrit les anglicismes quand un équivalent existe en français courant (courriel plutôt qu'e-mail, réunion plutôt que meeting). Certains sont admis (Internet), d'autres tolérés mais à éviter (parking). Les équivalents marqués « exemple de la charte » viennent de son tableau, les autres sont des équivalents d'usage courant.",
    source: charte("Anglicismes"),
    chercher(texte) {
      const res: Trouvaille[] = [];
      for (const a of ANGLICISMES) {
        for (const m of correspondances(texte, motif(`${G}(?:${a.mots})${D}`, "giu"))) {
          const note = a.charte ? " (exemple de la charte)" : "";
          res.push({
            debut: m.index,
            fin: m.index + m[0].length,
            message: a.tolere
              ? `« ${m[0]} » est toléré, mais la charte invite à l'éviter : « ${a.par[0]} ».`
              : `Anglicisme : préférez « ${a.par[0]} »${note}.`,
            suggestions: a.par,
          });
        }
      }
      // « mail » seul : seulement après un déterminant, et pas devant un nom propre (« le mail Jean-Moulin »).
      const dets = casse(["un", "le", "les", "des", "du", "par", "ce", "ces", "votre", "vos", "mon", "mes", "notre", "nos", "en", "ton", "tes"]);
      const re = motif(`${G}(?:${dets})\\s+(mails?)${D}(?!\\s+\\p{Lu})`, "gdu");
      for (const m of correspondances(texte, re)) {
        const [d, f] = groupe(m, 1);
        res.push({ debut: d, fin: f, message: "Anglicisme : préférez « courriel » (exemple de la charte).", suggestions: [m[1].endsWith("s") ? "courriels" : "courriel"] });
      }
      return res;
    },
  },
  {
    id: "charte.guillemets",
    titre: "Guillemets",
    famille: "typographie",
    profils: ["courrier", "document"],
    explication: "Toute citation s'écrit entre guillemets à la française « », précédée ou suivie de sa source.",
    source: charte("Citations"),
    chercher(texte) {
      const res: Trouvaille[] = [];
      for (const m of correspondances(texte, /"([^"\n]{1,300})"|“([^”\n]{1,300})”/gu)) {
        const dedans = (m[1] ?? m[2]).trim();
        res.push({ debut: m.index, fin: m.index + m[0].length, message: "Guillemets à la française : « … ».", suggestions: [`«${NBSP}${dedans}${NBSP}»`] });
      }
      return res;
    },
  },
  {
    id: "charte.conjonctions",
    titre: "Conjonctions",
    famille: "style",
    profils: ["courrier", "document"],
    explication:
      "La charte invite à limiter autant que possible les conjonctions de coordination (mais, ou, et, donc, or, ni, car) à une seule par phrase. Pour ne pas vous importuner, l'outil ne le signale qu'à partir de trois dans la même phrase : c'est un seuil de l'outil, non de la charte.",
    source: charte("Conjonctions de coordination"),
    chercher(texte) {
      const res: Trouvaille[] = [];
      for (const p of phrases(texte)) {
        const cs = [...correspondances(p.texte, motif(`${G}(?:mais|ou|et|donc|or|ni|car)${D}`, "giu"))];
        if (cs.length < 3) continue;
        for (const c of cs.slice(1)) {
          res.push({
            debut: p.debut + c.index,
            fin: p.debut + c.index + c[0].length,
            message: `Cette phrase compte ${cs.length} conjonctions de coordination. Coupez-la en deux si vous le pouvez.`,
          });
        }
      }
      return res;
    },
  },
  {
    id: "charte.dates",
    titre: "Date",
    famille: "typographie",
    profils: ["courrier", "document"],
    explication: "Les dates s'écrivent en chiffres, sauf le mois, en toutes lettres et sans majuscule : 28 novembre 2019.",
    source: charte("Dates et horaires"),
    chercher(texte) {
      const res: Trouvaille[] = [];
      const reMois = motif(`${G}(?:1er|\\d{1,2})\\s+(Janvier|Février|Fevrier|Mars|Avril|Mai|Juin|Juillet|Août|Aout|Septembre|Octobre|Novembre|Décembre|Decembre)${D}`, "gdu");
      for (const m of correspondances(texte, reMois)) {
        const [d, f] = groupe(m, 1);
        const juste = MOIS.find((x) => x.normalize("NFD").replace(/\p{M}/gu, "") === m[1].toLowerCase().normalize("NFD").replace(/\p{M}/gu, "")) ?? m[1].toLowerCase();
        res.push({ debut: d, fin: f, message: "Le mois s'écrit sans majuscule.", suggestions: [juste] });
      }
      for (const m of correspondances(texte, motif(`${G}(\\d{1,2})[/.](\\d{1,2})[/.](\\d{4}|\\d{2})${D}(?![/.]\\d)`))) {
        const j = Number(m[1]);
        const mo = Number(m[2]);
        const a = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
        if (!dateValide(j, mo, a)) continue;
        res.push({ debut: m.index, fin: m.index + m[0].length, message: "Écrivez le mois en toutes lettres.", suggestions: [`${j === 1 ? "1er" : j}${NBSP}${MOIS[mo - 1]} ${a}`] });
      }
      return res;
    },
  },
  {
    id: "charte.horaires",
    titre: "Horaire",
    famille: "typographie",
    profils: ["courrier", "document"],
    explication: "Les horaires s'écrivent en chiffres, « heures » abrégé en « h » : 20h00.",
    source: charte("Dates et horaires"),
    chercher(texte) {
      const res: Trouvaille[] = [];
      const ajouter = (debut: number, fin: number, h: string, mn: string | undefined) => {
        const heure = Number(h);
        if (heure > 24 || (mn !== undefined && Number(mn) > 59)) return;
        res.push({ debut, fin, message: "Écrivez l'horaire en chiffres, avec « h » : 20h00.", suggestions: mn ? [`${heure}h${mn}`] : [`${heure}h`, `${heure}h00`] });
      };
      // « 14 h 30 », « 14 H 30 », « 14H30 », « 14H »
      for (const m of correspondances(texte, motif(`${G}(\\d{1,2})(?:\\s*H\\s*|\\s+h\\s*|\\s*h\\s+)(\\d{2})?${D}`))) {
        if (/^\d{1,2}h(?:\d{2})?$/.test(m[0])) continue;
        ajouter(m.index, m.index + m[0].length, m[1], m[2]);
      }
      // « 14:30 »
      for (const m of correspondances(texte, motif(`${G}(\\d{1,2}):(\\d{2})${D}(?!:\\d)`))) ajouter(m.index, m.index + m[0].length, m[1], m[2]);
      // « 20 heures », « 14 heures 30 »
      for (const m of correspondances(texte, motif(`${G}(\\d{1,2})\\s+heures?(?:\\s+(\\d{2}))?${D}`))) ajouter(m.index, m.index + m[0].length, m[1], m[2]);
      return res;
    },
  },
  {
    id: "charte.francais",
    titre: "Français ou français ?",
    famille: "typographie",
    profils: ["courrier", "document"],
    explication: "Les noms de peuples ou d'habitants prennent une majuscule : les Français, les Parisiens. Dans tous les autres cas, « français » s'écrit sans majuscule : « Les Français parlent le français. »",
    source: charte("Français ou français ?"),
    chercher(texte) {
      const res: Trouvaille[] = [];
      const dets = casse(["les", "des", "aux", "ces", "nos", "vos", "leurs", "tous les", "deux", "trois", "plusieurs", "millions de", "milliers de"]);
      const re = motif(`${G}(?:${dets})\\s+(français|françaises)${D}`, "gdu");
      for (const m of correspondances(texte, re)) {
        const [d, f] = groupe(m, 1);
        res.push({ debut: d, fin: f, message: "Les habitants prennent une majuscule : les Français.", suggestions: [majuscule(m[1])] });
      }
      return res;
    },
  },
  {
    id: "charte.fonctions",
    titre: "Fonction ou institution",
    famille: "typographie",
    profils: ["courrier", "document"],
    explication:
      "Les fonctions et les titres s'écrivent en minuscules (« le président de la République a reçu le Premier ministre et le ministre de l'Éducation nationale »), les institutions avec une majuscule (le Gouvernement, le Sénat, l'Assemblée nationale). Dans la formule d'appel (« Madame la Directrice ») et dans le bloc de signature, les titres gardent leurs majuscules : c'est l'usage de la correspondance.",
    source: charte("Majuscules, fonctions et ministères"),
    chercher(texte, ctx) {
      const res: Trouvaille[] = [];
      if (ctx.zone === "signature") return res;
      const det = `(?:${casse(["le", "la", "l['’]", "du", "de la", "de l['’]", "au", "à la", "à l['’]", "les", "des", "aux", "ce", "cette", "ces", "notre", "votre", "son", "sa", "leur", "un", "une"])})\\s*`;
      const re = motif(`${G}${det}(${FONCTIONS.join("|")}|Préfet(?=\\s+(?:de|d['’]|du|des)\\s)|Préfète(?=\\s+(?:de|d['’]|du|des)\\s))${D}`, "gdu");
      for (const m of correspondances(texte, re)) {
        // « Madame la Directrice », « Monsieur le Maire » : formule d'appel, majuscule d'usage.
        if (/(?:Madame|Monsieur|Mesdames|Messieurs)\s*$/u.test(texte.slice(Math.max(0, m.index - 14), m.index))) continue;
        const [d, f] = groupe(m, 1);
        res.push({ debut: d, fin: f, message: "Les fonctions s'écrivent en minuscules.", suggestions: [minuscule(m[1])] });
      }
      const institutions: [string, string][] = [
        [`${G}(?:${casse(["le", "du", "au"])})\\s+(gouvernement)${D}`, "Gouvernement"],
        [`${G}(?:${casse(["le", "du", "au"])})\\s+(sénat)${D}`, "Sénat"],
        [`${G}(?:${casse(["l['’]", "de l['’]", "à l['’]"])})(assemblée nationale)${D}`, "Assemblée nationale"],
        [`${G}(?:${casse(["le", "du", "au"])})\\s+(conseil d['’](?:é|E|e)tat|Conseil d['’]Etat)${D}`, "Conseil d'État"],
        [`${G}(?:${casse(["le", "du", "au"])})\\s+(conseil constitutionnel)${D}`, "Conseil constitutionnel"],
        [`${G}(?:[Mm]inistère|[Mm]inistre)\\s+de\\s+l['’]((?:é|E|e)ducation nationale)${D}`, "Éducation nationale"],
      ];
      for (const [r, juste] of institutions) {
        for (const m of correspondances(texte, motif(r, "gdu"))) {
          const [d, f] = groupe(m, 1);
          if (m[1] === juste) continue;
          res.push({ debut: d, fin: f, message: `Les institutions prennent une majuscule : ${juste}.`, suggestions: [juste] });
        }
      }
      // « Ministère » au milieu d'une phrase.
      for (const m of correspondances(texte, motif(`(?<=[\\p{Ll},;:]\\s)Ministère${D}`))) {
        res.push({ debut: m.index, fin: m.index + m[0].length, message: "« ministère » s'écrit sans majuscule : le ministère des Armées.", suggestions: ["ministère"] });
      }
      return res;
    },
  },
  {
    id: "charte.majuscules-accentuees",
    titre: "Majuscule accentuée",
    famille: "typographie",
    profils: ["courrier", "document", "message"],
    explication: "Les majuscules portent accents et cédilles comme les minuscules : écrivez « l'État » et non « l'Etat ».",
    source: charte("Majuscules, fonctions et ministères"),
    chercher(texte) {
      const res: Trouvaille[] = [];
      for (const m of correspondances(texte, motif(`${G}([EAC])([\\p{L}'’-]*)${D}`))) {
        const [lettre, reste] = [m[1], m[2]];
        let juste: string | null = null;
        if (m[0] === "A") {
          const suite = /^\s+([\p{L}'’]+)/u.exec(texte.slice(m.index + 1));
          if (suite && MOTS_A.has(suite[1].toLowerCase().replace("’", "'"))) juste = "À";
        } else if (m[0] === "Ca" || m[0] === "CA") {
          const suite = /^\s+(\p{Ll})/u.exec(texte.slice(m.index + 2));
          if (suite) juste = m[0] === "CA" ? "ÇA" : "Ça";
        } else if (lettre === "E" && ACCENTS_E.has("é" + reste.toLowerCase())) {
          juste = "É" + reste;
        }
        if (juste) res.push({ debut: m.index, fin: m.index + m[0].length, message: `La majuscule garde son accent : « ${juste} ».`, suggestions: [juste] });
      }
      return res;
    },
  },
  {
    id: "charte.tout-majuscules",
    titre: "Texte en majuscules",
    famille: "redaction",
    profils: ["courrier", "document"],
    explication:
      "Sauf exception, n'écrivez jamais un texte tout en majuscules. Pour mettre un titre ou un paragraphe en valeur, augmentez la taille du texte ou passez-le en gras.",
    source: charte("Majuscules, fonctions et ministères"),
    chercher(texte, ctx) {
      const res: Trouvaille[] = [];
      if (ctx.zone === "signature") return res;
      const mot = "\\p{Lu}[\\p{Lu}'’-]+";
      for (const m of correspondances(texte, motif(`${G}${mot}(?:[\\s,]+${mot}){2,}${D}`))) {
        const mots = m[0].split(/[\s,]+/);
        if (mots.every((x) => x in LEXIQUE_SIGLES || x.length <= 3)) continue;
        const phrase = m[0].toLowerCase();
        res.push({ debut: m.index, fin: m.index + m[0].length, message: "Évitez le texte tout en majuscules.", suggestions: [majuscule(phrase)] });
      }
      return res;
    },
  },
  {
    id: "charte.negations",
    titre: "Négation",
    famille: "style",
    profils: ["courrier", "document"],
    explication:
      "La négation se construit avec « ne… pas ». Évitez la demi-négation (« le salarié ne peut refuser ») et les négations multipliées (« l'adoption n'est pas possible pour les couples non mariés »). Quand c'est possible, préférez la forme affirmative : « il est encore temps » plutôt que « il n'est pas trop tard ».",
    source: charte("Négations"),
    chercher(texte) {
      const res: Trouvaille[] = [];
      const verbes = "peux|peut|peuvent|pouvons|pouvez|pourra|pourrait|pourraient|pourront|pourrons|pourrez|saurait|sauraient|saurais";
      const interdits = "pas|plus|jamais|guère|point|rien|aucun|aucune|personne|que|qu['’]|ni|nullement";
      const re = motif(`${G}(ne\\s+|n['’])(${verbes})\\s+(?!(?:${interdits})${D})(\\p{L}+)`, "giu");
      for (const m of correspondances(texte, re)) {
        res.push({
          debut: m.index,
          fin: m.index + m[0].length,
          message: "Demi-négation : complétez avec « pas ».",
          suggestions: [`${m[1]}${m[2]} pas ${m[3]}`],
        });
      }
      const affirmatives: [string, string][] = [
        ["il n['’]est pas trop tard", "il est encore temps"],
        ["n['’]est pas impossible", "est possible"],
        ["n['’]est pas inutile", "est utile"],
        ["n['’]est pas rare", "est fréquent"],
        ["ne sont pas rares", "sont fréquents"],
        ["n['’]est pas exclu", "est possible"],
      ];
      for (const [r, par] of affirmatives) {
        for (const m of correspondances(texte, motif(`${G}${r}${D}`, "giu"))) {
          const juste = m[0][0] === m[0][0].toUpperCase() ? majuscule(par) : par;
          res.push({ debut: m.index, fin: m.index + m[0].length, message: "Préférez la forme affirmative.", suggestions: [juste] });
        }
      }
      for (const p of phrases(texte)) {
        const neg = /(?:^|[^\p{L}])(?:ne|n['’])\s*\p{L}+(?:\s+\p{L}+)?\s+(?:pas|plus|jamais)(?![\p{L}])/iu.exec(p.texte);
        if (!neg) continue;
        const non = motif(`${G}non${D}(?!-)`, "giu");
        non.lastIndex = neg.index + neg[0].length;
        const n = non.exec(p.texte);
        if (n) res.push({ debut: p.debut + n.index, fin: p.debut + n.index + 3, message: "Deux négations dans la même phrase : tournez-la à l'affirmative si vous le pouvez." });
      }
      return res;
    },
  },
  {
    id: "charte.nombres",
    titre: "Nombre",
    famille: "typographie",
    profils: ["courrier", "document"],
    explication:
      "Les chiffres de un à neuf s'écrivent en toutes lettres, les nombres en chiffres (18 ans, 20 000 participants). « millions » et « milliards » s'écrivent en toutes lettres : 66,9 millions de Français, 70 milliards d'euros. Les unités abrégées gardent le chiffre (20 kg, 20h).",
    source: charte("Nombres"),
    chercher(texte) {
      const res: Trouvaille[] = [];
      const unites = "h|min|s|km|m|cm|mm|kg|g|l|ml|ha|ko|Mo|Go|e|er|ère|re|ème|è";
      const avantInterdit = /(?:n°|no|article|art\.|alinéa|al\.|page|p\.|classe|niveau|annexe|point|chapitre|titre|étape|numéro|version|lot|tome|groupe|bureau|salle|cycle|degré|tranche|phase|catégorie|échelon|grade|rang|option|semaine|jour|réf\.)\s*$/iu;
      for (const m of correspondances(texte, motif(`(?<![\\p{L}\\p{N},.:/-])([1-9])(?![\\p{N},.:/%°€-])(?=\\s+(\\p{Ll}[\\p{L}'’-]*))`))) {
        const suivant = m[2];
        if (new RegExp(`^(?:${unites})$`, "u").test(suivant) || MOIS.includes(suivant)) continue;
        if (avantInterdit.test(texte.slice(Math.max(0, m.index - 14), m.index))) continue;
        const n = Number(m[1]);
        res.push({ debut: m.index, fin: m.index + 1, message: "De un à neuf, écrivez le nombre en toutes lettres.", suggestions: n === 1 ? ["un", "une"] : [CHIFFRES[n]] });
      }
      const grands = motif(`(?<![\\p{L}\\p{N},.])(\\d{1,3}(?:[ \\u00a0\\u202f.]\\d{3}){2,}|\\d{7,})(?![\\p{N},])(\\s*(?:€|euros?)|\\s+(?=\\p{Ll}))?`);
      const pris: [number, number][] = [];
      for (const m of correspondances(texte, grands)) {
        const valeur = Number(m[1].replace(/\D/g, ""));
        if (valeur < 1e6 || valeur % 1e5 !== 0) continue;
        const [mot, div] = valeur >= 1e9 ? ["milliards", 1e9] : ["millions", 1e6];
        const x = (valeur / div).toLocaleString("fr-FR", { maximumFractionDigits: 1 });
        const euros = m[2] && /€|euro/.test(m[2]);
        const suite = texte.slice(m.index + m[0].length);
        const elision = /^[aeiouyhâàéèêîôûœ]/iu.test(suite);
        const par = euros ? `${x} ${mot} d'euros` : m[2] ? `${x} ${mot} ${elision ? "d'" : "de "}` : `${x} ${mot}`;
        res.push({ debut: m.index, fin: m.index + m[0].length, message: `« ${mot} » s'écrit en toutes lettres.`, suggestions: [par] });
        pris.push([m.index, m.index + m[0].length]);
      }
      for (const m of correspondances(texte, motif(`(?<![\\p{L}\\p{N},.]|n°\\s?|N°\\s?)([1-9]\\d{4,})(?![\\p{N},.])(?=\\s+\\p{Ll})`))) {
        if (pris.some(([d, f]) => m.index >= d && m.index < f)) continue;
        res.push({ debut: m.index, fin: m.index + m[0].length, message: "Séparez les milliers par une espace : 20 000.", suggestions: [format(Number(m[1]))] });
      }
      return res;
    },
  },
  {
    id: "charte.ponctuation",
    titre: "Ponctuation",
    famille: "style",
    profils: ["courrier", "document"],
    explication:
      "Le point s'utilise sans réserve, la virgule raisonnablement. Les points de suspension et le point d'exclamation s'emploient rarement : l'emphase est rarement utile. Le point-virgule est à éviter : son usage, de moins en moins courant, peut paraître pompeux. Les listes à puces gardent leurs points-virgules, d'usage dans les énumérations.",
    source: charte("Ponctuation"),
    chercher(texte, ctx) {
      const res: Trouvaille[] = [];
      for (const m of correspondances(texte, /[\s  ]*;/gu)) {
        if (dansListe(texte, m.index)) continue;
        res.push({ debut: m.index, fin: m.index + m[0].length, message: "Point-virgule : un point fera souvent mieux l'affaire.", suggestions: ["."] });
      }
      if (ctx.profil === "courrier") {
        for (const m of correspondances(texte, /[\s  ]*!+/gu)) {
          res.push({ debut: m.index + m[0].indexOf("!"), fin: m.index + m[0].length, message: "Le point d'exclamation est rarement de mise dans un courrier." });
        }
        for (const m of correspondances(texte, /(?<![([])(?:…|\.\.\.)(?![)\]])/gu)) {
          res.push({ debut: m.index, fin: m.index + m[0].length, message: "Les points de suspension sont rarement de mise dans un courrier." });
        }
      }
      return res;
    },
  },
  {
    id: "charte.phrases-longues",
    titre: "Phrase longue",
    famille: "style",
    profils: ["courrier", "document"],
    explication:
      "Plus vous utilisez le point, plus vos phrases sont courtes. La charte invite à éviter les phrases trop longues sans fixer de seuil : l'outil signale celles de plus de 40 mots.",
    source: charte("Ponctuation"),
    chercher(texte) {
      return phrases(texte)
        .filter((p) => compterMots(p.texte) > 40)
        .map((p) => ({ debut: p.debut, fin: p.fin, message: `Phrase de ${compterMots(p.texte)} mots : coupez-la si vous le pouvez.` }));
    },
  },
  {
    id: "charte.sigles",
    titre: "Sigle",
    famille: "redaction",
    profils: ["courrier", "document"],
    explication:
      "Quand le sigle n'est pas évidemment connu de tous, précisez à sa première apparition les mots qui le composent, entre parenthèses ; ensuite, le sigle suffit. En cas de doute, partez du principe que le lecteur ne le connaît pas. L'outil connaît les sigles courants de l'éducation : il ne signale que ceux-là.",
    source: charte("Sigles et acronymes"),
    chercher(texte) {
      const res: Trouvaille[] = [];
      const vus = new Set<string>();
      for (const m of correspondances(texte, motif(`${G}(\\p{Lu}{2,8}(?:-\\p{Lu}{2,8})?\\+?)(?![\\p{L}\\p{N}_+])`))) {
        const s = m[1];
        const sens = LEXIQUE_SIGLES[s];
        if (!sens || vus.has(s)) continue;
        vus.add(s);
        const echappe = s.replace(/[+]/g, "\\+");
        const defini =
          new RegExp(`${echappe}\\s*\\(`, "u").test(texte) ||
          new RegExp(`\\(\\s*${echappe}\\s*\\)`, "u").test(texte) ||
          texte.toLowerCase().includes(sens.toLowerCase());
        if (defini) continue;
        res.push({ debut: m.index, fin: m.index + s.length, message: `Précisez la signification de « ${s} » à sa première apparition.`, suggestions: [`${s} (${sens})`] });
      }
      return res;
    },
  },
  {
    id: "circulaire.point-median",
    titre: "Point médian",
    famille: "redaction",
    profils: ["courrier", "document", "message"],
    explication:
      "La circulaire du 5 mai 2021 demande de ne pas utiliser le point médian pour faire apparaître ensemble le féminin et le masculin d'un mot employé dans un sens générique, et de respecter les règles d'accord usuelles. Elle encourage en revanche la féminisation des métiers et des fonctions.",
    source: SOURCES.feminisation,
    chercher(texte) {
      const res: Trouvaille[] = [];
      const suffixes = "e|es|s|ne|nes|rice|rices|trice|trices|euse|euses|ère|ères|le|les|ve|ves";
      const re = motif(`${G}(\\p{L}+)(?:[·•∙⋅]|\\.(?=(?:${suffixes})(?:[·•∙⋅.]s)?${D}))(${suffixes})(?:[·•∙⋅.](s))?${D}(?![@.]\\p{L})(?!@)`);
      for (const m of correspondances(texte, re)) {
        if (m[0].includes(".") && !/^\p{Ll}/u.test(m[1])) continue;
        const sugg = doubleFlexion(m[1], m[2], Boolean(m[3]));
        res.push({
          debut: m.index,
          fin: m.index + m[0].length,
          message: sugg ? `Sans point médian : « ${sugg} ».` : "Évitez le point médian : écrivez le féminin et le masculin en entier.",
          suggestions: sugg ? [sugg] : [],
        });
      }
      return res;
    },
  },
  {
    id: "circulaire.feminisation",
    titre: "Féminisation de la fonction",
    famille: "redaction",
    profils: ["courrier", "document"],
    explication:
      "Selon la circulaire du 5 mai 2021, l'intitulé des fonctions tenues par une femme est systématiquement féminisé : « Madame la Directrice ». Pour une maire qui préfère « Madame le Maire », cochez la case « Madame le Maire » dans le ruban du courrier : l'outil n'en dira plus rien.",
    source: SOURCES.feminisation,
    chercher(texte, ctx) {
      const res: Trouvaille[] = [];
      const fonctions = Object.keys(FEMININS).join("|");
      for (const m of correspondances(texte, motif(`${G}Madame\\s+((?:le\\s+|l['’])(${fonctions}))${D}`, "gdu"))) {
        if (m[2] === "Maire" && ctx.maireAuMasculin) continue;
        const [d, f] = groupe(m, 1);
        res.push({ debut: d, fin: f, message: `Fonction tenue par une femme : « Madame ${FEMININS[m[2]]} ».`, suggestions: [FEMININS[m[2]]] });
      }
      return res;
    },
  },
  // ——— §REDACTION-CHARTE-JO : les règles de la charte du Journal officiel.
  {
    id: "jo.ordinaux",
    titre: "Ordinal abrégé",
    famille: "typographie",
    profils: ["courrier", "document"],
    explication: "Les ordinaux abrégés prennent « e » seul : 2e, 3e, XVIIIe siècle ; jamais « 2ème », « 2ième » ni « 1ier ». On ne fait pas non plus suivre une fraction d'un « e » : 1/25 et non 1/25e.",
    source: chartejo("Exposants et Fractions"),
    chercher(texte) {
      const res: Trouvaille[] = [];
      for (const m of correspondances(texte, motif(`${G}(\\d+|[IVXLC]{1,6})(ème|eme|ième|ieme|è)${D}`))) {
        if (m[1] === "1") continue;
        res.push({ debut: m.index, fin: m.index + m[0].length, message: `L'ordinal s'abrège en « ${m[1]}e ».`, suggestions: [`${m[1]}e`] });
      }
      // « 1ier », « 1ière » : la charte de l'État préfère « premier » en toutes lettres (§REDACTION-CHARTE-JO).
      for (const m of correspondances(texte, motif(`${G}1(ier|ière|ere|eme|ème)${D}`))) {
        const f = /i?[eè]re$/.test(m[1]);
        res.push({ debut: m.index, fin: m.index + m[0].length, message: `Écrivez « ${f ? "première" : "premier"} ».`, suggestions: [f ? "première" : "premier"] });
      }
      for (const m of correspondances(texte, motif(`${G}(\\d+/\\d+)(?:e|ème|ième)${D}`))) {
        res.push({ debut: m.index, fin: m.index + m[0].length, message: "Pas de « e » après une fraction.", suggestions: [m[1]] });
      }
      return res;
    },
  },
  {
    id: "jo.semestres",
    titre: "Trimestre, semestre",
    famille: "typographie",
    profils: ["courrier", "document"],
    explication: "La numérotation des trimestres et des semestres s'écrit en toutes lettres : le premier trimestre, le second semestre.",
    source: chartejo("Numérotation"),
    chercher(texte) {
      const res: Trouvaille[] = [];
      for (const m of correspondances(texte, motif(`${G}(1er|1ᵉʳ|[2-4](?:e|ème|ᵉ)|2nd)(\\s+)(trimestres?|semestres?)${D}`, "gdu"))) {
        const n = m[1].charAt(0);
        const mot = n === "1" ? "premier" : m[3].startsWith("semestre") ? "second" : (ORDINAUX_LETTRES[n] ?? m[1]);
        const [d, f] = groupe(m, 1);
        res.push({ debut: d, fin: f, message: `En toutes lettres : « ${mot} ${m[3]} ».`, suggestions: [mot] });
      }
      return res;
    },
  },
  {
    id: "jo.etc",
    titre: "« etc. »",
    famille: "typographie",
    profils: ["courrier", "document", "message"],
    explication: "Jamais de points de suspension derrière « etc. » : c'est un pléonasme. Et les points de suspension sont toujours au nombre de trois.",
    source: chartejo("Ponctuation"),
    chercher(texte) {
      const res: Trouvaille[] = [];
      for (const m of correspondances(texte, motif(`${G}etc(?:\\.{2,}|\\.?…)`))) res.push({ debut: m.index, fin: m.index + m[0].length, message: "« etc. » suffit : pas de points de suspension.", suggestions: ["etc."] });
      for (const m of correspondances(texte, /(?<!\.)\.{4,}(?!\.)/gu)) res.push({ debut: m.index, fin: m.index + m[0].length, message: "Les points de suspension sont au nombre de trois.", suggestions: ["…"] });
      return res;
    },
  },
  {
    id: "jo.parentheses",
    titre: "Parenthèses",
    famille: "typographie",
    profils: ["courrier", "document", "message"],
    explication: "Les parenthèses ouvrantes et fermantes collent au texte placé à l'intérieur : (texte), et non ( texte ).",
    source: chartejo("Ponctuation"),
    chercher(texte) {
      const res: Trouvaille[] = [];
      for (const m of correspondances(texte, /\([ \u00a0\u202f]+(?=\S)|(?<=\S)[ \u00a0\u202f]+\)/gu)) {
        res.push({ debut: m.index, fin: m.index + m[0].length, message: "La parenthèse colle au texte.", suggestions: [m[0].trim()] });
      }
      return res;
    },
  },
  {
    id: "jo.sigles-points",
    titre: "Sigle sans points",
    famille: "typographie",
    profils: ["courrier", "document", "message"],
    explication: "Jamais de points dans les sigles et acronymes, toujours en majuscules : SNCF, AFNOR, INSERM.",
    source: chartejo("Acronymes et sigles"),
    chercher(texte) {
      const res: Trouvaille[] = [];
      for (const m of correspondances(texte, motif(`${G}(?:\\p{Lu}\\.){2,}\\p{Lu}\\.?(?![\\p{L}-])`))) {
        const sigle = m[0].replace(/\./g, "");
        // « S.V.P. » et « J.O. » ont leur propre remarque (en toutes lettres, charte de l'État).
        if (sigle === "SVP" || sigle === "JO" || sigle.length < 3) continue;
        res.push({ debut: m.index, fin: m.index + m[0].length, message: `Sans points : « ${sigle} ».`, suggestions: [sigle] });
      }
      return res;
    },
  },
  {
    id: "jo.civilites",
    titre: "Civilité",
    famille: "typographie",
    profils: ["courrier", "document"],
    explication: "« Mr » n'est pas une abréviation française de Monsieur (c'est « M. ») ; « Melle » n'existe pas, et « Mademoiselle » n'a plus cours dans les textes administratifs. Dans un courrier, la charte de l'État demande d'écrire la civilité en toutes lettres.",
    source: chartejo("Titres de civilité"),
    chercher(texte) {
      const res: Trouvaille[] = [];
      for (const m of correspondances(texte, motif(`${G}(Mr\\.?|MR\\.?|Mrs)(?=\\s+\\p{Lu})`))) {
        res.push({ debut: m.index, fin: m.index + m[0].length, message: "« Mr » est anglais : écrivez « Monsieur ».", suggestions: [m[1] === "Mrs" ? "Messieurs" : "Monsieur"] });
      }
      for (const m of correspondances(texte, motif(`${G}(?:Melle|Melles)${D}`))) {
        res.push({ debut: m.index, fin: m.index + m[0].length, message: "Écrivez « Madame ».", suggestions: [m[0].endsWith("s") ? "Mesdames" : "Madame"] });
      }
      return res;
    },
  },
  {
    id: "jo.numero",
    titre: "Numéro",
    famille: "typographie",
    profils: ["courrier", "document"],
    explication: "Le mot « numéro » s'abrège en « n° » (minuscule) devant un nombre, collé au mot qui précède et suivi d'une espace : la question n° 1230.",
    source: chartejo("Numérotation"),
    chercher(texte) {
      const res: Trouvaille[] = [];
      // « N° » au milieu d'une phrase (« la question N° 12 »).
      for (const m of correspondances(texte, motif(`(?<=\\p{Ll}[ \\u00a0])N°`))) res.push({ debut: m.index, fin: m.index + 2, message: "En minuscule : « n° ».", suggestions: ["n°"] });
      // « n°12 » : une espace (insécable) après « n° ».
      for (const m of correspondances(texte, /(?<![\p{L}])([nN]°)(\d)/gdu)) {
        const [d, f] = groupe(m, 1);
        res.push({ debut: d, fin: f + 1, message: "Une espace après « n° ».", suggestions: [`${m[1]}${NBSP}${m[2]}`] });
      }
      return res;
    },
  },
  {
    id: "jo.code-postal",
    titre: "Code postal",
    famille: "typographie",
    profils: ["courrier", "document"],
    explication: "Le code postal se met devant le nom de la ville, sans espace à l'intérieur : 28000 Chartres.",
    source: chartejo("Adresses"),
    chercher(texte) {
      const res: Trouvaille[] = [];
      for (const m of correspondances(texte, motif(`(?<=^|\\n|,\\s)((?:[0-8]\\d|9[0-8]))[ \\u00a0\\u202f.](\\d{3})(?=[ \\u00a0]+\\p{Lu}\\p{L})`, "gmdu"))) {
        res.push({ debut: m.index, fin: m.index + m[0].length, message: "Pas d'espace dans un code postal.", suggestions: [`${m[1]}${m[2]}`] });
      }
      return res;
    },
  },
  {
    id: "jo.unites",
    titre: "Unité de mesure",
    famille: "typographie",
    profils: ["courrier", "document", "message"],
    explication: "Les symboles des unités sont invariables, sans point et en minuscules (sauf ceux qui viennent d'un nom propre) : 4 km, 20 kg. Les degrés Celsius sont séparés du nombre : 37,6 °C.",
    source: chartejo("Unités de mesure"),
    chercher(texte) {
      const res: Trouvaille[] = [];
      const justes: Record<string, string> = { kms: "km", Km: "km", KM: "km", Kms: "km", kgs: "kg", Kg: "kg", KG: "kg", Kgs: "kg" };
      for (const m of correspondances(texte, motif(`(?<=\\d[ \\u00a0\\u202f]?)(kms|Kms|Km|KM|kgs|Kgs|Kg|KG)${D}`))) {
        res.push({ debut: m.index, fin: m.index + m[0].length, message: `Le symbole est « ${justes[m[1]]} ».`, suggestions: [justes[m[1]]] });
      }
      for (const m of correspondances(texte, /(\d)(°C)/gdu)) {
        const [d] = groupe(m, 2);
        res.push({ debut: d - 1, fin: d + 2, message: "Une espace avant « °C ».", suggestions: [`${m[1]}${NBSP}°C`] });
      }
      return res;
    },
  },
  {
    id: "langue.je-vous-prie",
    titre: "Conjugaison",
    famille: "grammaire",
    profils: ["courrier", "document", "message"],
    explication: "Le verbe prier, au présent, fait « je prie » : « Je vous prie d'agréer… ». « Pris » est le participe passé du verbe prendre.",
    source: SOURCES.prier,
    chercher(texte) {
      return [...correspondances(texte, motif(`${G}([Jj]e\\s+vous\\s+)(pris)${D}`, "gdu"))].map((m) => {
        const [d, f] = groupe(m, 2);
        return { debut: d, fin: f, message: "Au présent : « je vous prie ».", suggestions: ["prie"] };
      });
    },
  },
];

/** Les règles maison applicables à un texte, avec leurs remarques. */
export function relire(texte: string, ctx: ContexteRedaction, ecartees: ReadonlySet<string> = new Set()): Remarque[] {
  const res: Remarque[] = [];
  for (const r of REGLES) {
    if (!r.profils.includes(ctx.profil) || ecartees.has(r.id)) continue;
    let trouvailles: Trouvaille[] = [];
    try {
      trouvailles = r.chercher(texte, ctx);
    } catch (e) {
      console.warn(`Règle ${r.id} :`, e);
    }
    for (const t of trouvailles) {
      if (t.fin <= t.debut) continue;
      res.push({
        debut: t.debut,
        fin: t.fin,
        famille: r.famille,
        regle: r.id,
        titre: r.titre,
        message: t.message,
        suggestions: (t.suggestions ?? []).filter((s, i, tout) => tout.indexOf(s) === i),
        origine: "maison",
        explication: r.explication,
        source: r.source,
        extrait: texte.slice(t.debut, t.fin),
      });
    }
  }
  return res.sort((a, b) => a.debut - b.debut || a.fin - b.fin);
}

// ————————————————————————————————————————————————————————————— Mentions des courriers

/**
 * §REDACTION-MENTIONS — Ce que le droit impose à certains courriers.
 *
 * Le correcteur reconnaît, à des tournures typiques, une décision, une décision défavorable, un
 * accusé de réception, une demande de pièces manquantes ; il vérifie alors que le courrier porte
 * les mentions que le code exige. C'est une aide, non un contrôle de légalité : chaque mention
 * peut être déclarée « sans objet » d'un clic, et l'outil le dit franchement quand il devine.
 */
export interface Mention {
  id: string;
  titre: string;
  present: boolean;
  /** Obligatoire, ou seulement conseillé (correspondance avec une autre administration). */
  obligatoire: boolean;
  /** Pourquoi l'outil pense que la mention s'applique. */
  pourquoi: string;
  /** Ce qui manque, en clair. */
  manque: string[];
  explication: string;
  sources: Source[];
  /** Un paragraphe prêt à insérer, s'il y en a un. */
  bloc?: string;
}

export interface CourrierARelire {
  objet: string;
  texte: string;
  signature: string;
  /** En-tête de l'expéditeur (adresse du service). */
  entete?: string;
}

export const BLOC_VOIES_DE_RECOURS =
  "Cette décision peut faire l'objet, dans un délai de deux mois à compter de sa notification, d'un recours gracieux auprès de son auteur ou d'un recours hiérarchique auprès de l'autorité hiérarchique. " +
  "Elle peut aussi être contestée, dans le même délai de deux mois, devant le tribunal administratif d'Orléans (28, rue de la Bretonnerie, 45057 Orléans Cedex 1), qui peut être saisi par l'application Télérecours citoyens, accessible sur le site www.telerecours.fr.";

const RE_DEFAVORABLE =
  /(?:\brefus(?:er|é|ée|ons)?\b|\brejet(?:er|é|ée|ons)?\b|ne (?:peux|pouvons|puis) (?:pas )?(?:donner|réserver) (?:une )?suite favorable|ne (?:peux|pouvons) (?:pas )?(?:accéder|faire droit)|n['’]est pas en mesure|ne sera pas (?:accordée?|retenue?)|est (?:refusée?|rejetée?|retirée?|abrogée?)|j['’]ai le regret|\bsanction|\bretrait de)/iu;
const RE_DECISION = /(?:je (?:décide|vous informe que j['’]ai décidé)|j['’]ai décidé|(?:vous )?est accordée?|\bdécide\s*:|\barrête\s*:|j['’]ai le plaisir de vous informer que votre demande)/iu;
const RE_ACCUSE = /(?:accus(?:é|e|ons) (?:de )?réception|(?:avons|ai) bien reçu votre)/iu;
const RE_INCOMPLET = /(?:dossier (?:est )?incomplet|pièces? manquantes?|il manque|manque(?:nt)? (?:la|le|les) (?:pièces?|documents?|justificatifs?))/iu;
const RE_DATE = /(?:\b\d{1,2}(?:er)?\s+(?:janvier|février|mars|avril|mai|juin|juillet|août|septembre|octobre|novembre|décembre)\b|\b\d{1,2}\/\d{1,2}\/\d{2,4}\b|«[^»]*date[^»]*»)/iu;
const RE_TELEPHONE = /(?:\b0\d(?:[\s. ]?\d{2}){4}\b|\bposte\s+\d{3,6}\b|«\s*Téléphone\s*»)/iu;
const RE_FONCTION = /(?:directeur|directrice|inspecteur|inspectrice|chef|cheffe|adjoint|adjointe|secrétaire|responsable|DASEN|recteur|rectrice|délégué|déléguée|conseiller|conseillère|gestionnaire|attaché|attachée|par délégation)/iu;

/** Une signature avec prénom et nom (deux mots en majuscule) et une qualité (une fonction, ou une seconde ligne). */
function signatureComplete(s: string): { nom: boolean; qualite: boolean } {
  const lignes = s.split("\n").map((l) => l.trim()).filter(Boolean);
  const nom = lignes.some((l) => /\p{Lu}[\p{L}'’-]+\s+\p{Lu}[\p{L}'’-]+/u.test(l) || /«\s*(?:Nom|Signataire)\s*»/u.test(l));
  const qualite = RE_FONCTION.test(s) || lignes.length >= 2;
  return { nom, qualite };
}

export function verifierMentions(c: CourrierARelire): Mention[] {
  const tout = `${c.objet}\n${c.texte}`;
  const res: Mention[] = [];
  const defavorable = RE_DEFAVORABLE.test(tout);
  const decision = defavorable || RE_DECISION.test(tout);
  const sig = signatureComplete(c.signature);

  if (decision) {
    const recours = /recours/iu.test(tout);
    const juge = /tribunal administratif|télérecours/iu.test(tout);
    const delai = /(?:deux|2)\s+mois/iu.test(tout);
    const manque = [!recours && "les voies de recours (gracieux, hiérarchique, contentieux)", !juge && "le tribunal administratif compétent", !delai && "le délai de deux mois"].filter(Boolean) as string[];
    res.push({
      id: "voies-de-recours",
      titre: "Voies et délais de recours",
      present: manque.length === 0,
      obligatoire: true,
      pourquoi: defavorable ? "Ce courrier semble refuser ou retirer quelque chose : c'est une décision." : "Ce courrier semble porter une décision.",
      manque,
      explication:
        "Les délais de recours contre une décision ne sont opposables que s'ils ont été mentionnés, avec les voies de recours, dans sa notification. Sans eux, la décision reste contestable bien au-delà de deux mois. Toute décision peut faire l'objet d'un recours gracieux ou hiérarchique dans le délai du recours contentieux.",
      sources: [SOURCES.cjaR421_5, SOURCES.crpaL411_2],
      bloc: BLOC_VOIES_DE_RECOURS,
    });
    res.push({
      id: "signataire",
      titre: "Prénom, nom et qualité du signataire",
      present: sig.nom && sig.qualite,
      obligatoire: true,
      pourquoi: "Toute décision porte la signature de son auteur.",
      manque: [!sig.nom && "le prénom et le nom du signataire", !sig.qualite && "sa qualité (sa fonction)"].filter(Boolean) as string[],
      explication: "Toute décision prise par une administration comporte la signature de son auteur, ainsi que la mention, en caractères lisibles, de son prénom, de son nom et de sa qualité.",
      sources: [SOURCES.crpaL212_1],
    });
  }
  if (defavorable) {
    const droit = /(?:\barticle\b|\bcode\b|\bdécret\b|\barrêté\b|\bloi\b|\bcirculaire\b|en application|conformément|\bvu\b|\brèglement)/iu.test(tout);
    const fait = /(?:compte tenu|au motif|en raison|considérant|dès lors|étant donné|du fait|\bcar\b|puisque|parce que|en effet)/iu.test(tout);
    res.push({
      id: "motivation",
      titre: "Motivation en droit et en fait",
      present: droit && fait,
      obligatoire: true,
      pourquoi: "Ce courrier semble refuser ou retirer quelque chose.",
      manque: [!droit && "le texte sur lequel la décision se fonde (considérations de droit)", !fait && "les faits qui la justifient (considérations de fait)"].filter(Boolean) as string[],
      explication:
        "Les décisions individuelles défavorables (refus d'une autorisation ou d'un avantage dû, retrait, sanction…) doivent être motivées. La motivation est écrite et énonce les considérations de droit et de fait qui fondent la décision.",
      sources: [SOURCES.crpaL211_2, SOURCES.crpaL211_5],
    });
  }
  if (RE_ACCUSE.test(tout)) {
    const implicite = /(?:réputée?s?\s+(?:acceptée?s?|rejetée?s?)|décision implicite)/iu.test(tout);
    const rejet = /réputée?s?\s+rejetée?s?|implicite de rejet/iu.test(tout);
    const accepte = /réputée?s?\s+acceptée?s?|implicite d['’]acceptation/iu.test(tout);
    const manque = [
      !RE_DATE.test(tout) && "la date de réception de la demande",
      !implicite && "la date à laquelle, sans réponse, la demande sera réputée acceptée ou rejetée",
      !RE_TELEPHONE.test(`${tout}\n${c.signature}\n${c.entete ?? ""}`) && "le téléphone du service chargé du dossier",
      rejet && !/recours/iu.test(tout) && "les voies et délais de recours contre la décision implicite de rejet",
      accepte && !/attestation/iu.test(tout) && "la possibilité de demander l'attestation de décision implicite d'acceptation",
    ].filter(Boolean) as string[];
    res.push({
      id: "accuse-reception",
      titre: "Mentions de l'accusé de réception",
      present: manque.length === 0,
      obligatoire: true,
      pourquoi: "Ce courrier semble accuser réception d'une demande.",
      manque,
      explication:
        "L'accusé de réception indique la date de réception de la demande et la date à laquelle, à défaut de décision expresse, elle sera réputée acceptée ou rejetée ; la désignation, l'adresse et le téléphone du service chargé du dossier ; selon le cas, les voies et délais de recours ou la possibilité d'obtenir une attestation.",
      sources: [SOURCES.crpaL112_3, SOURCES.crpaR112_5],
    });
  }
  if (RE_INCOMPLET.test(tout)) {
    const liste = /^\s*[-–•]\s/mu.test(c.texte) || /suivant(?:e|s|es)?\s*:/iu.test(c.texte);
    const delai = /(?:avant le|au plus tard|dans un délai|d['’]ici le|jusqu['’]au|sous (?:huit|quinze|\d+) jours)/iu.test(tout);
    res.push({
      id: "pieces-manquantes",
      titre: "Pièces manquantes et délai",
      present: liste && delai,
      obligatoire: true,
      pourquoi: "Ce courrier semble demander des pièces manquantes.",
      manque: [!liste && "la liste des pièces et informations manquantes", !delai && "le délai fixé pour les produire"].filter(Boolean) as string[],
      explication: "Quand une demande est incomplète, l'administration indique les pièces et informations manquantes et fixe un délai pour les recevoir.",
      sources: [SOURCES.crpaL114_5],
    });
  }
  const suivi = /(?:affaire|dossier)\s+suivie?\s+par|interlocut(?:eur|rice)|contact\s*:/iu.test(`${tout}\n${c.signature}\n${c.entete ?? ""}`);
  res.push({
    id: "agent",
    titre: "Agent chargé de l'affaire",
    present: suivi || (sig.nom && sig.qualite && Boolean(c.entete?.trim())),
    obligatoire: false,
    pourquoi: "Toute correspondance adressée au public.",
    manque: suivi ? [] : ["le prénom, le nom, la qualité et l'adresse administrative de l'agent qui traite l'affaire (« Affaire suivie par… »)"],
    explication:
      "Toute personne a le droit de connaître le prénom, le nom, la qualité et l'adresse administratives de l'agent chargé de son affaire ; ces éléments figurent sur les correspondances qui lui sont adressées. Obligatoire envers le public (une personne, une association, une entreprise), c'est une bonne pratique envers une autre administration.",
    sources: [SOURCES.crpaL111_2],
  });
  return res;
}
