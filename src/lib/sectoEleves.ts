/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §SECTO-ELEVES — Version 0.108.0 (lot 23, versions b et c) : affecter les élèves de CM2 (et de CM1,
 * CE2) à leur collège de secteur, d'après l'extraction des élèves d'ONDE et la sectorisation des rues
 * enregistrée dans l'onglet « Sectorisation » (§SECTO-RUES).
 *
 * Je reprends les règles de l'outil Excel Secto (modules Secto_Import et Secto_Doublons) :
 *  - les colonnes sont reconnues par leur en-tête, avec les mêmes synonymes ;
 *  - une ligne de l'extraction est un responsable : les lignes d'un même élève (même INE, à défaut
 *    même nom, prénom et date de naissance) sont regroupées ; seules les adresses des représentants
 *    légaux comptent, à défaut celles des autres responsables ;
 *  - l'adresse se lit sur « Ligne 4 », ou sur les lignes 2, 3, 5 quand la ligne 4 n'est qu'un
 *    complément (« Appt 5 ») ou un numéro seul ; « inconnu » et « décédé » valent une adresse absente ;
 *  - plusieurs adresses : les adresses identiques après normalisation sont fusionnées ; s'il en reste
 *    plusieurs, celle qui est trouvée dans la sectorisation l'emporte, puis la seule d'Eure-et-Loir ;
 *    sinon, c'est un cas douteux (« plusieurs adresses »).
 *
 * Tout se passe dans le navigateur : les noms, dates de naissance et adresses ne servent qu'à
 * comparer et ne sont jamais enregistrés. Seuls les nombres d'élèves par collège le sont
 * (table AffectationsSecto), et, si vous le voulez, les corrections d'écriture d'une voie (sans
 * numéro, table SectoCorrections) ; un choix fait pour une adresse précise reste sur le poste.
 */
import { chercherCollege, cleCommune, cleVoie, decouperAdresse, normaliser, RegleRue, Reponse } from "./sectoRues";

export type Niveau = "CM2" | "CM1" | "CE2";
export const NIVEAUX: Niveau[] = ["CM2", "CM1", "CE2"];
/** Le décalage entre l'année d'un niveau et la rentrée en 6e : CM2 → +0 (la rentrée qui suit), CM1 → +1… */
export const DECALAGE: Record<Niveau, number> = { CM2: 0, CM1: 1, CE2: 2 };

type Role = "ine" | "nom" | "prenom" | "naissance" | "adresse" | "l2" | "l3" | "l5" | "cp" | "commune" | "communeBrute" | "responsabilite" | "niveau" | "uai" | "ecole";

/** §SECTO-ELEVES-ENTETES — Les en-têtes reconnus (ceux de RoleEntete dans Secto_Import). */
const ENTETES: Record<string, Role> = {
  "INE": "ine", "N INE": "ine", "NUMERO INE": "ine", "IDENTIFIANT NATIONAL": "ine", "INE ELEVE": "ine",
  "NOM": "nom", "NOM ELEVE": "nom", "NOM DE L ELEVE": "nom", "NOM D USAGE": "nom",
  "PRENOM": "prenom", "PRENOM ELEVE": "prenom", "PRENOM DE L ELEVE": "prenom",
  "DATE DE NAISSANCE": "naissance", "DATE NAISSANCE": "naissance", "NE E LE": "naissance", "NE LE": "naissance", "DDN": "naissance",
  "LIGNE 4": "adresse", "ADRESSE": "adresse", "ADRESSE ELEVE": "adresse", "ADRESSE DE L ELEVE": "adresse", "RUE": "adresse", "VOIE": "adresse",
  "LIGNE 2": "l2", "LIGNE 3": "l3", "LIGNE 5": "l5",
  "CODE POSTAL": "cp", "CP": "cp",
  "COMMUNE RESPONSABLE": "commune", "LOCALITE": "commune", "COMMUNE ELEVE": "commune", "COMMUNE DE L ELEVE": "commune", "VILLE": "commune",
  "COMMUNE": "communeBrute",
  "NIVEAU RESPONSABILITE": "responsabilite", "NIVEAU DE RESPONSABILITE": "responsabilite",
  "NIVEAU": "niveau", "NIV": "niveau",
  "CODE UAI": "uai", "UAI": "uai", "UAI ECOLE": "uai", "UAI ACTUEL": "uai",
  "APPELATIONS OFFICIELLES": "ecole", "APPELLATIONS OFFICIELLES": "ecole", "APPELATION OFFICIELLE": "ecole", "APPELLATION OFFICIELLE": "ecole", "NOM ECOLE": "ecole", "ECOLE": "ecole", "NOM DE L ECOLE": "ecole",
};

export interface AdresseLue {
  /** L'adresse retenue parmi les lignes 2 à 5 (§SECTO-ELEVES-LIGNES). */
  adresse: string;
  codePostal: string;
  commune: string;
  legal: boolean;
}

export interface EleveLu {
  cle: string;
  niveau: Niveau;
  uaiEcole: string;
  ecole: string;
  adresses: AdresseLue[];
}

export interface Extraction {
  eleves: EleveLu[];
  /** Les colonnes reconnues, par leur en-tête dans le fichier. */
  reconnues: string[];
  /** Les élèves d'autres niveaux (écartés), et les lignes sans élève identifiable. */
  autresNiveaux: number;
  sansIdentite: number;
  /** Vrai quand la commune lue est celle de l'école (pas de colonne « Commune responsable »). */
  communeEcole: boolean;
}

/** Le niveau d'une cellule : « CM2 », « CM2 - Cours moyen 2e année », « Cours moyen 1 »… */
export function lireNiveau(t: string): Niveau | null {
  const s = normaliser(t).replace(/ /g, "");
  if (/^CM2|COURSMOYEN2|COURSMOYENDEUXIEME|COURSMOYEN2EME/.test(s)) return "CM2";
  if (/^CM1|COURSMOYEN1|COURSMOYENPREMIERE|COURSMOYEN1ERE/.test(s)) return "CM1";
  if (/^CE2|COURSELEMENTAIRE2|COURSELEMENTAIREDEUXIEME|COURSELEMENTAIRE2EME/.test(s)) return "CE2";
  return null;
}

/* ---------------------------------------------------------------- lignes d'adresse ---------------------------------------------------------------- */

const MOTS_VOIE = new Set("RUE R AVENUE AV AVE ALLEE ALL CHEMIN CHE CHEM ROUTE RTE IMPASSE IMP PLACE PL BOULEVARD BD BLD SQUARE SQ LOTISSEMENT LOT LOTIS RESIDENCE RES RESID CITE HAMEAU HAM SENTIER SENTE PASSAGE QUAI COURS MAIL CLOS VILLA RUELLE DOMAINE CHAUSSEE ESPLANADE PARC FAUBOURG FBG VOIE CARREFOUR TRAVERSE PROMENADE ZA ZAC ZI".split(" "));
const MOTS_COMPLEMENT = new Set("LOGEMENT LOGT LGT LOG APPARTEMENT APPART APPT APT APP BATIMENT BAT ETAGE ETG ESCALIER ESC CHEZ BP MME MR MLLE MONSIEUR MADAME M RDC HALL ENTREE ENT COULOIR CEDEX".split(" "));

type NatureLigne = "vide" | "complement" | "numero" | "voie" | "texte" | "inconnu";

/** « inconnu », « décédé » seuls : une adresse absente. */
export const adresseIgnoree = (t: string) => /^(INCONNUE?|DECEDEE?)$/.test(normaliser(t));

function natureLigne(brut: string): NatureLigne {
  const s = normaliser(brut);
  if (!s) return "vide";
  if (adresseIgnoree(s)) return "inconnu";
  if (/^\d+( BIS| TER| QUATER| [A-Z])?$/.test(s)) return "numero";
  if (MOTS_COMPLEMENT.has(s.split(" ")[0]) || /^\d+(ER|EME|E|IEME)? (ETAGE|ETG)( |$)/.test(s)) return "complement";
  if (s.length === 1) return "vide";
  if (s.split(" ").some((m) => MOTS_VOIE.has(m))) return "voie";
  return /^\d+( BIS| TER| QUATER| [A-Z])? [A-Z][A-Z]/.test(s) ? "voie" : "texte";
}

/**
 * §SECTO-ELEVES-LIGNES — L'adresse parmi les lignes 2, 3, 4 et 5 (ChoisirAdresse de Secto) : la ligne 4
 * si elle dit une voie ou un autre texte ; sinon la première des lignes 2, 3, 5 qui est une voie ; un
 * numéro seul en ligne 4 est mis devant la voie (ou le lieu-dit) trouvée ailleurs.
 */
export function choisirAdresse(l2: string, l3: string, l4: string, l5: string): string {
  if (!l2 && !l3 && !l5) return l4;
  const t4 = natureLigne(l4);
  if (t4 === "voie" || t4 === "texte" || t4 === "inconnu") return l4;
  const autres = [l2, l3, l5];
  const natures = autres.map(natureLigne);
  let k = natures.indexOf("voie");
  if (k < 0 && t4 === "numero") k = natures.indexOf("texte");
  if (k < 0) return l4;
  return t4 === "numero" && !/^\d/.test(autres[k].trim()) ? `${l4.trim()} ${autres[k].trim()}` : autres[k];
}

/* ---------------------------------------------------------------- lecture ---------------------------------------------------------------- */

/** §SECTO-ELEVES-LIRE — L'extraction des élèves d'ONDE (classeur ou CSV), feuille par feuille. */
export function lireExtractionEleves(feuilles: { nom: string; lignes: string[][] }[]): Extraction | null {
  for (const f of feuilles) {
    const r = lireFeuille(f.lignes);
    if (r) return r;
  }
  return null;
}

function lireFeuille(lignes: string[][]): Extraction | null {
  let h = -1;
  let roles = new Map<Role, number>();
  let cps: number[] = [];
  for (let i = 0; i < Math.min(lignes.length, 30) && h < 0; i++) {
    const m = new Map<Role, number>();
    const c: number[] = [];
    (lignes[i] ?? []).forEach((cel, j) => {
      const role = ENTETES[normaliser(String(cel ?? ""))];
      if (!role) return;
      if (role === "cp") c.push(j);
      else if (!m.has(role)) m.set(role, j);
    });
    // Il faut au moins une adresse, une commune et de quoi reconnaître l'élève.
    if ((m.has("adresse") || m.has("l2")) && (m.has("commune") || m.has("communeBrute")) && (m.has("ine") || m.has("nom"))) {
      h = i;
      roles = m;
      cps = c;
    }
  }
  if (h < 0) return null;
  const communeEcole = !roles.has("commune");
  const iCommune = roles.get("commune") ?? roles.get("communeBrute")!;
  // Deux colonnes « Code postal » : celle de l'élève est la dernière avant sa commune (l'autre est celle de l'école).
  const iCp = cps.filter((j) => j < iCommune).pop() ?? cps[0] ?? -1;
  const cel = (l: string[], r: Role) => {
    const j = roles.get(r);
    return j === undefined ? "" : String(l[j] ?? "").trim();
  };
  const parCle = new Map<string, EleveLu>();
  let autresNiveaux = 0;
  let sansIdentite = 0;
  const autresVus = new Set<string>();
  for (const l of lignes.slice(h + 1)) {
    if (!l || !l.some((c) => String(c ?? "").trim())) continue;
    const ine = normaliser(cel(l, "ine")).replace(/ /g, "");
    const ident = [cel(l, "nom"), cel(l, "prenom"), cel(l, "naissance")].map(normaliser);
    const cle = ine ? `INE ${ine}` : ident[0] && ident[1] ? `NPD ${ident.join("|")}` : "";
    if (!cle) {
      sansIdentite++;
      continue;
    }
    const niveau = roles.has("niveau") ? lireNiveau(cel(l, "niveau")) : "CM2";
    if (!niveau) {
      if (!autresVus.has(cle)) autresNiveaux++;
      autresVus.add(cle);
      continue;
    }
    const e = parCle.get(cle) ?? { cle, niveau, uaiEcole: cel(l, "uai").toUpperCase(), ecole: cel(l, "ecole"), adresses: [] };
    parCle.set(cle, e);
    const adresse = choisirAdresse(cel(l, "l2"), cel(l, "l3"), cel(l, "adresse"), cel(l, "l5"));
    if (!adresse.trim() || adresseIgnoree(adresse)) continue;
    const resp = normaliser(cel(l, "responsabilite"));
    e.adresses.push({ adresse, codePostal: iCp >= 0 ? String(l[iCp] ?? "").trim() : "", commune: String(l[iCommune] ?? "").trim(), legal: !roles.has("responsabilite") || resp.includes("LEGAL") });
  }
  const reconnues = [...roles.entries()].sort((a, b) => a[1] - b[1]).map(([, j]) => String(lignes[h][j]).trim());
  if (iCp >= 0) reconnues.push(String(lignes[h][iCp]).trim());
  return { eleves: [...parCle.values()], reconnues, autresNiveaux, sansIdentite, communeEcole };
}

/* ---------------------------------------------------------------- corrections ---------------------------------------------------------------- */

/** Une correction d'écriture de voie, partagée (table SectoCorrections) : sans numéro, donc sans adresse d'élève. */
export interface CorrectionVoie {
  id: number;
  commune: string;
  /** La voie telle qu'écrite dans les adresses (« R DU GAL DE GAULLE »). */
  saisie: string;
  /** La voie de la sectorisation (« AVENUE DU GENERAL DE GAULLE »). */
  voie: string;
}

/** Un choix fait pour une adresse précise : gardé sur le poste seulement (clé : commune et adresse normalisées). */
export interface ChoixAdresse {
  cle: string;
  college: string;
  uai: string;
  /** La rentrée de la sectorisation consultée : un choix devient douteux si la sectorisation change. */
  rentree: number;
}

export const cleAdresse = (commune: string, adresse: string) => {
  const { numero, voie } = decouperAdresse(adresse);
  return `${cleCommune(commune)}|${numero || ""}|${cleVoie(voie)}`;
};
export const cleCorrection = (commune: string, voie: string) => `${cleCommune(commune)}|${cleVoie(voie)}`;

/* ---------------------------------------------------------------- affectation ---------------------------------------------------------------- */

/** Un secteur de commune (table Secteurs) : la sectorisation à la commune, pour les communes sans sectorisation des rues. */
export interface SecteurCommune {
  codeCommune: string;
  commune: string;
  college: string;
  uai: string;
}

export type Issue =
  | "rue" // trouvé dans la sectorisation des rues
  | "approche" // voie rapprochée d'une autre écriture : compté, à vérifier
  | "commune" // commune sans sectorisation des rues, mais d'un seul collège
  | "choix" // tranché à la main (correction ou choix d'adresse)
  | "ambigu" // plusieurs collèges possibles
  | "introuvable" // voie absente de la sectorisation de sa commune
  | "plusieurs" // plusieurs adresses qui mènent à des collèges différents
  | "sansAdresse"
  | "hors"; // commune ni dans la sectorisation des rues ni d'un seul collège

export const COMPTEES: Issue[] = ["rue", "approche", "commune", "choix"];
export const DOUTEUSES: Issue[] = ["ambigu", "introuvable", "plusieurs"];

export interface Affectation {
  eleve: EleveLu;
  issue: Issue;
  college?: { college: string; uai: string };
  /** L'adresse retenue (ou la première, pour un cas douteux). */
  adresse?: AdresseLue;
  reponse?: Reponse;
  /** Les adresses en concurrence (« plusieurs »). */
  candidates?: { adresse: AdresseLue; reponse: Reponse }[];
}

export interface Contexte {
  regles: RegleRue[];
  secteurs: SecteurCommune[];
  corrections: CorrectionVoie[];
  choix: ChoixAdresse[];
}

/** §SECTO-ELEVES-INDEX — Les règles et secteurs rangés par commune, une fois pour toutes. */
export function indexer(c: Contexte) {
  const regles = new Map<string, RegleRue[]>();
  for (const r of c.regles) {
    for (const k of [cleCommune(r.commune), r.codeCommune].filter(Boolean)) {
      if (!regles.has(k)) regles.set(k, []);
      regles.get(k)!.push(r);
    }
  }
  const secteurs = new Map<string, Map<string, { college: string; uai: string }>>();
  for (const s of c.secteurs) {
    for (const k of [cleCommune(s.commune.replace(/\(.*\)/, "")), s.codeCommune].filter(Boolean)) {
      if (!secteurs.has(k)) secteurs.set(k, new Map());
      secteurs.get(k)!.set(s.uai || normaliser(s.college), { college: s.college, uai: s.uai });
    }
  }
  return {
    regles,
    secteurs,
    corrections: new Map(c.corrections.map((x) => [cleCorrection(x.commune, x.saisie), x.voie])),
    choix: new Map(c.choix.map((x) => [x.cle, x])),
  };
}
export type Index = ReturnType<typeof indexer>;

/** La commune d'une adresse : le nom lu, ou celui que le code postal désigne sans hésitation (commune « CEDEX », vide…). */
function reglesDe(ix: Index, a: AdresseLue): RegleRue[] {
  return ix.regles.get(cleCommune(a.commune.replace(/\bCEDEX\b.*$/i, ""))) ?? [];
}

/** §SECTO-ELEVES-ADRESSE — Le collège d'une adresse : choix du poste, puis correction de voie, puis la sectorisation. */
export function affecterAdresse(ix: Index, a: AdresseLue): { issue: Issue; college?: { college: string; uai: string }; reponse?: Reponse } {
  const choix = ix.choix.get(cleAdresse(a.commune, a.adresse));
  if (choix) return { issue: "choix", college: { college: choix.college, uai: choix.uai } };
  const ici = reglesDe(ix, a);
  if (ici.length) {
    const { numero, voie } = decouperAdresse(a.adresse);
    const corrigee = ix.corrections.get(cleCorrection(a.commune, voie));
    const reponse = chercherCollege(ici, ici[0].commune, corrigee ? `${numero || ""} ${corrigee}` : a.adresse);
    if (reponse.statut === "trouve") return { issue: corrigee ? "choix" : "rue", college: reponse.colleges[0], reponse };
    if (reponse.statut === "approche") return { issue: "approche", college: reponse.colleges[0], reponse };
    return { issue: reponse.statut === "ambigu" ? "ambigu" : "introuvable", reponse };
  }
  const s = ix.secteurs.get(cleCommune(a.commune.replace(/\bCEDEX\b.*$/i, "")));
  if (s && s.size === 1) return { issue: "commune", college: [...s.values()][0] };
  return { issue: "hors" };
}

/** §SECTO-ELEVES-AFFECTER — Le collège d'un élève, d'après ses adresses (règles de Secto_Doublons). */
export function affecterEleve(ix: Index, e: EleveLu): Affectation {
  const legales = e.adresses.filter((a) => a.legal);
  const retenues = legales.length ? legales : e.adresses;
  // Adresses identiques après normalisation : une seule.
  const uniques = [...new Map(retenues.map((a) => [cleAdresse(a.commune, a.adresse), a])).values()];
  if (!uniques.length) return { eleve: e, issue: "sansAdresse" };
  const res = uniques.map((adresse) => ({ adresse, ...affecterAdresse(ix, adresse) }));
  if (res.length === 1) return { eleve: e, issue: res[0].issue, college: res[0].college, adresse: res[0].adresse, reponse: res[0].reponse };
  const placees = res.filter((r) => COMPTEES.includes(r.issue));
  const colleges = new Set(placees.map((r) => r.college!.uai || normaliser(r.college!.college)));
  // Toutes les adresses placées vont au même collège, et aucune autre n'est douteuse : pas de question.
  if (placees.length && colleges.size === 1 && placees.length + res.filter((r) => r.issue === "hors" || r.issue === "introuvable").length === res.length) {
    const r = placees.find((x) => x.issue === "rue") ?? placees[0];
    return { eleve: e, issue: r.issue, college: r.college, adresse: r.adresse, reponse: r.reponse };
  }
  // Une seule adresse en Eure-et-Loir (code postal 28) : c'est elle.
  const en28 = res.filter((r) => /^28/.test(r.adresse.codePostal.replace(/\s/g, "")));
  if (en28.length === 1 && res.length > 1 && res.some((r) => r.adresse.codePostal)) {
    const r = en28[0];
    return { eleve: e, issue: r.issue, college: r.college, adresse: r.adresse, reponse: r.reponse };
  }
  if (!placees.length) {
    const r = res.find((x) => x.issue !== "hors") ?? res[0];
    return { eleve: e, issue: r.issue, adresse: r.adresse, reponse: r.reponse };
  }
  return { eleve: e, issue: "plusieurs", adresse: res[0].adresse, candidates: res.map((r) => ({ adresse: r.adresse, reponse: r.reponse ?? { statut: "hors", colleges: r.college ? [r.college] : [], regles: [], numero: 0 } })) };
}

/* ---------------------------------------------------------------- bilan ---------------------------------------------------------------- */

export interface LigneBilan {
  college: string;
  uai: string;
  /** Élèves par rentrée des 6e. */
  parRentree: Map<number, number>;
  /** Communes du secteur de ce collège où des élèves n'ont pas pu être placés : le compte serait incomplet. */
  incomplet: string[];
  /** Élèves douteux dont ce collège est un des possibles. */
  aTrancher: number;
}

/** La rentrée des 6e d'un élève : celle des CM2 (`rentreeCm2`), plus un an par niveau en dessous. */
export const rentreeDe = (e: EleveLu, rentreeCm2: number) => rentreeCm2 + DECALAGE[e.niveau];

/** §SECTO-ELEVES-BILAN — Les élèves comptés par collège et par rentrée, et ce qui manque. */
export function bilan(affectations: Affectation[], rentreeCm2: number, ix: Index): LigneBilan[] {
  const lignes = new Map<string, LigneBilan>();
  const ligne = (c: { college: string; uai: string }) => {
    const k = c.uai || normaliser(c.college);
    if (!lignes.has(k)) lignes.set(k, { college: c.college, uai: c.uai, parRentree: new Map(), incomplet: [], aTrancher: 0 });
    return lignes.get(k)!;
  };
  const horsParCommune = new Map<string, string>();
  for (const a of affectations) {
    if (COMPTEES.includes(a.issue) && a.college) {
      const l = ligne(a.college);
      const r = rentreeDe(a.eleve, rentreeCm2);
      l.parRentree.set(r, (l.parRentree.get(r) ?? 0) + 1);
    } else if (DOUTEUSES.includes(a.issue)) {
      const possibles = a.candidates ? a.candidates.flatMap((c) => c.reponse.colleges) : a.reponse?.colleges ?? [];
      for (const c of new Map(possibles.map((c) => [c.uai || normaliser(c.college), c])).values()) ligne(c).aTrancher++;
    } else if (a.issue === "hors" && a.adresse) {
      horsParCommune.set(cleCommune(a.adresse.commune), a.adresse.commune);
    }
  }
  // Un collège dont le secteur (à la commune) touche une commune aux élèves non placés est incomplet.
  for (const [k, nom] of horsParCommune) {
    for (const c of ix.secteurs.get(k)?.values() ?? []) {
      const l = lignes.get(c.uai || normaliser(c.college));
      if (l && !l.incomplet.includes(nom)) l.incomplet.push(nom);
    }
  }
  return [...lignes.values()].sort((a, b) => a.college.localeCompare(b.college, "fr"));
}

/* ---------------------------------------------------------------- cas douteux ---------------------------------------------------------------- */

export interface CasDouteux {
  /** Clé de l'adresse (commune, numéro, voie) : les élèves d'une même adresse se tranchent ensemble. */
  cle: string;
  issue: Issue;
  commune: string;
  adresse: string;
  eleves: number;
  /** Les collèges possibles (vide pour une voie introuvable). */
  colleges: { college: string; uai: string }[];
  /** Les voies proches dans la commune, pour une correction d'écriture. */
  voiesProches: string[];
  /** Pour « plusieurs adresses » : les autres adresses de l'élève. */
  autres?: string[];
}

/** §SECTO-ELEVES-DOUTES — Les cas douteux, regroupés par adresse, les plus nombreux d'abord. */
export function casDouteux(affectations: Affectation[], ix: Index): CasDouteux[] {
  const parCle = new Map<string, CasDouteux>();
  for (const a of affectations) {
    if (!DOUTEUSES.includes(a.issue) || !a.adresse) continue;
    // « Plusieurs adresses » se tranche élève par élève ; les autres cas, adresse par adresse.
    const cle = a.issue === "plusieurs" ? `E:${a.eleve.cle}` : cleAdresse(a.adresse.commune, a.adresse.adresse);
    const deja = parCle.get(cle);
    if (deja) {
      deja.eleves++;
      continue;
    }
    const ici = reglesDe(ix, a.adresse);
    const { voie } = decouperAdresse(a.adresse.adresse);
    const k = cleVoie(voie, true);
    const voies = [...new Set(ici.map((r) => r.voie))];
    // Les voies dont un mot au moins est commun, les plus proches d'abord.
    const proches = voies
      .map((v) => {
        const mv = new Set(cleVoie(v, true).split(" "));
        const communs = k.split(" ").filter((m) => m.length > 2 && mv.has(m)).length;
        return { v, communs };
      })
      .filter((x) => x.communs > 0)
      .sort((x, y) => y.communs - x.communs || x.v.localeCompare(y.v, "fr"))
      .slice(0, 8)
      .map((x) => x.v);
    const colleges = a.candidates ? [...new Map(a.candidates.flatMap((c) => c.reponse.colleges).map((c) => [c.uai || normaliser(c.college), c])).values()] : a.reponse?.colleges ?? [];
    parCle.set(cle, {
      cle,
      issue: a.issue,
      commune: a.adresse.commune,
      adresse: a.adresse.adresse,
      eleves: 1,
      colleges,
      voiesProches: a.issue === "introuvable" ? proches : [],
      autres: a.candidates?.slice(1).map((c) => `${c.adresse.adresse}, ${c.adresse.commune}`),
    });
  }
  return [...parCle.values()].sort((a, b) => b.eleves - a.eleves || a.commune.localeCompare(b.commune, "fr") || a.adresse.localeCompare(b.adresse, "fr"));
}

/** Les collèges de la sectorisation d'une commune (pour trancher un cas sans candidat). */
export function collegesDeLaCommune(ix: Index, commune: string): { college: string; uai: string }[] {
  const ici = ix.regles.get(cleCommune(commune)) ?? [];
  return [...new Map(ici.map((r) => [r.uaiCollege || normaliser(r.college), { college: r.college, uai: r.uaiCollege }])).values()].sort((a, b) => a.college.localeCompare(b.college, "fr"));
}

/**
 * §SECTO-ELEVES-TRANCHER — Un élève à plusieurs adresses tranché dans la fenêtre : son choix ne se garde
 * pas (il faudrait garder qui il est), il ne vaut que pour cet import.
 */
export function appliquerChoixEleves(affectations: Affectation[], choix: Map<string, { college: string; uai: string }>): Affectation[] {
  return affectations.map((a) => {
    const c = a.issue === "plusieurs" ? choix.get(`E:${a.eleve.cle}`) : undefined;
    return c ? { ...a, issue: "choix", college: c } : a;
  });
}
