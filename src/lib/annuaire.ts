/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §ANNUAIRE-REGLES — Lot 14 : l'annuaire des établissements scolaires et des mairies d'Eure-et-Loir.
 *
 * Des fonctions pures, sans effet de bord : conversion des données officielles en « fiches »,
 * fusion avec les corrections de l'équipe, recherche, formules d'appel. Les sources, toutes
 * publiques et sans clé (lecture dans technique/annuaire.ts, §ANNUAIRE-SOURCES) :
 *   - les établissements : l'annuaire de l'éducation (data.education.gouv.fr) ;
 *   - les mairies : l'annuaire de l'administration (Service-Public) ;
 *   - les maires : le Répertoire national des élus (data.gouv.fr), dont la date de naissance n'est
 *     jamais lue.
 * Les directeurs et directrices, que nulle source ne publie, viennent de l'équipe : un fichier
 * importé une fois, puis des corrections au fil de l'eau.
 *
 * Quelques choix qui méritent d'être connus :
 *   - les noms officiels sont souvent en capitales (« ECOLE PRIMAIRE DES TILLEULS ») ; joliNom les
 *     remet en forme sans écraser les sigles ni les chiffres romains (§ANNUAIRE-JOLI-NOM) ;
 *   - les formules d'appel suivent la circulaire du 21 novembre 2017 : « Madame la Maire » par
 *     défaut, « Madame le Maire » sur demande (§ANNUAIRE-FORMULES) ;
 *   - une correction de l'équipe est rangée champ par champ, et la plus récente l'emporte.
 */

export type Categorie = "ecole" | "college" | "lycee" | "autre" | "mairie";
export type Civilite = "Madame" | "Monsieur" | "";

export const CATEGORIES: { id: Categorie; libelle: string; icone: string }[] = [
  { id: "ecole", libelle: "Écoles", icone: "fr-icon-pencil-ruler-line" },
  { id: "college", libelle: "Collèges", icone: "fr-icon-building-line" },
  { id: "lycee", libelle: "Lycées", icone: "fr-icon-government-line" },
  { id: "autre", libelle: "Autres services", icone: "fr-icon-team-line" },
  { id: "mairie", libelle: "Mairies", icone: "fr-icon-home-4-line" },
];

/** Champs qu'un agent peut compléter ou corriger. */
export const CHAMPS_MODIFIABLES = ["civilite", "nom", "telephone", "courriel", "site", "note"] as const;
export type ChampModifiable = (typeof CHAMPS_MODIFIABLES)[number];

export interface Horaire {
  jours: string;
  heures: string;
  commentaire: string;
}

export interface Responsable {
  /** « Directrice », « Principal », « Maire »… (accordé selon la civilité). */
  fonction: string;
  civilite: Civilite;
  nom: string;
}

/** Valeur affichée et d'où elle vient (pour la mention « mis à jour par… »). */
export interface Provenance {
  par: string;
  le: number;
}

export interface Fiche {
  /** « uai:0280059M » ou « mairie:<identifiant Service-Public> ». */
  cle: string;
  categorie: Categorie;
  nom: string;
  /** « École maternelle », « Collège », « Mairie déléguée »… */
  nature: string;
  statut: "Public" | "Privé" | "";
  uai: string;
  commune: string;
  codeCommune: string;
  codePostal: string;
  /** Lignes de l'adresse postale (sans la commune). */
  adresse: string[];
  telephone: string;
  courriel: string;
  site: string;
  lat: number | null;
  lon: number | null;
  circonscription: string;
  /** Bassin de formation (annuaire de l'éducation). */
  bassin: string;
  educationPrioritaire: string;
  /** 0.45.0 : l'UAI de l'établissement qui pilote son PIAL (absent des copies plus anciennes). */
  pial?: string;
  /** ULIS, SEGPA, restauration… */
  options: string[];
  horaires: Horaire[];
  /** Page officielle (Service-Public) quand elle existe. */
  lienOfficiel: string;
  responsable: Responsable | null;
  note: string;
  /** Champs corrigés par l'équipe : qui, quand. */
  corrections: Partial<Record<ChampModifiable, Provenance>>;
  /** Texte de recherche normalisé. */
  recherche: string;
}

/** Correction enregistrée dans la table Grist « Annuaire ». */
export interface CorrectionAnnuaire {
  id: number;
  cle: string;
  champ: string;
  valeur: string;
  majLe: number;
  majPar: string;
}

export interface Maire {
  codeCommune: string;
  civilite: Civilite;
  /** « Prénom NOM ». */
  nom: string;
}

// ---------------------------------------------------------------------------
// Outils

export const normaliser = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[''’`]/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

const json = <T>(v: unknown, parDefaut: T): T => {
  if (Array.isArray(v)) return v as T;
  if (typeof v !== "string" || !v) return parDefaut;
  try {
    return JSON.parse(v) as T;
  } catch {
    return parDefaut;
  }
};

const texte = (v: unknown) => (v === null || v === undefined ? "" : String(v).trim());

/** « 0237451708 » ou « 02 37 45 17 08 » → « 02 37 45 17 08 ». */
export function formaterTelephone(t: string): string {
  const chiffres = t.replace(/\D/g, "").replace(/^33(?=\d{9}$)/, "0");
  if (/^0\d{9}$/.test(chiffres)) return chiffres.replace(/(\d{2})(?=\d)/g, "$1 ");
  return t.trim();
}

/**
 * §ANNUAIRE-TELEPHONE — Le lien d'appel d'un numéro, avec le 0 de sortie de MiCollab si le poste le demande.
 *
 * Lien d'appel. Sans préfixe (téléphone mobile) : « tel:+33237451708 ». Avec le préfixe de
 * sortie de la téléphonie de la DSDEN (MiCollab, « 0 » pour un appel externe) : on compose
 * le préfixe puis le numéro national, « tel:00237451708 ».
 */
export function lienAppel(t: string, prefixeSortie = ""): string {
  const chiffres = t.replace(/\D/g, "").replace(/^33(?=\d{9}$)/, "0");
  if (/^0\d{9}$/.test(chiffres)) return prefixeSortie ? `tel:${prefixeSortie}${chiffres}` : `tel:+33${chiffres.slice(1)}`;
  return `tel:${t.replace(/[^\d+]/g, "")}`;
}

const SIGLES = /^(EREA|SEGPA|ULIS|LGT|ITEP|EPLE|DSDEN)$/;

/**
 * §ANNUAIRE-JOLI-NOM — Remet en forme un nom écrit en capitales, sans toucher aux sigles ni aux chiffres romains.
 *
 * « Ecole élémentaire HENRI IV » → « École élémentaire Henri IV » (petites retouches seulement).
 */
export function joliNom(nom: string): string {
  let n = nom.replace(/\s*-\s+|\s+-\s*/g, " - ").replace(/\s{2,}/g, " ").trim();
  n = n.replace(/^Ecole/i, "École").replace(/^College/i, "Collège").replace(/^Lycee/i, "Lycée");
  // Mots entièrement en capitales : casse de titre ; petits mots en minuscules (sauf un article
  // qui ouvre le nom propre : « Les Trois Ponts ») ; sigles et chiffres romains inchangés.
  const morceaux = n.split(/(\s+|-)/);
  let precedentEnCapitales = false;
  return morceaux
    .map((m) => {
      if (/^(\s+|-)$/.test(m) || !m) return m;
      const enCapitales = /^[A-ZÀ-Ý][A-ZÀ-Ý'’.]*$/u.test(m) && m.length >= 2;
      const debut = !precedentEnCapitales;
      precedentEnCapitales = enCapitales;
      if (!enCapitales || SIGLES.test(m) || ROMAINS.test(m)) return m;
      const bas = m.toLowerCase();
      if (PETITS_MOTS.has(bas) && !(debut && ARTICLES.has(bas))) return bas;
      const apostrophe = /^([ld])['’](.+)$/.exec(bas);
      if (apostrophe) return `${debut ? apostrophe[1].toUpperCase() : apostrophe[1]}'${apostrophe[2].charAt(0).toUpperCase()}${apostrophe[2].slice(1)}`;
      return bas.charAt(0).toUpperCase() + bas.slice(1);
    })
    .join("");
}

const ROMAINS = /^(I|II|III|IV|V|VI|VII|VIII|IX|X|XI|XII|XIII|XIV|XV|XVI)$/;
const PETITS_MOTS = new Set(["de", "des", "du", "la", "le", "les", "et", "en", "sur", "sous", "aux", "au", "a", "à"]);
const ARTICLES = new Set(["le", "la", "les"]);

const capitaliser = (s: string) => s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();

/** Catégorie d'un établissement de l'annuaire de l'éducation. */
export function categorieDe(type: string, nature: string): Categorie {
  const t = normaliser(type);
  const n = normaliser(nature);
  if (t === "ecole") return "ecole";
  if (t === "college" || n.startsWith("section enseignt gen et prof adapte")) return "college";
  if (t === "lycee" || n.startsWith("section d enseignement professionnel") || n.startsWith("section enseigt general")) return "lycee";
  return "autre";
}

// ---------------------------------------------------------------------------
// Fonctions et formules d'appel

/** Fonction de la personne responsable, accordée : « Directrice », « Principal », « Inspectrice »… */
export function fonctionDe(f: Pick<Fiche, "categorie" | "nature">, civilite: Civilite): string {
  const femme = civilite === "Madame";
  if (f.categorie === "mairie") return f.nature === "Mairie déléguée" ? (femme ? "Maire déléguée" : "Maire délégué") : "Maire";
  if (f.categorie === "college") return femme ? "Principale" : "Principal";
  if (f.categorie === "lycee") return femme ? "Proviseure" : "Proviseur";
  if (/circonscription/i.test(f.nature)) return femme ? "Inspectrice" : "Inspecteur";
  return femme ? "Directrice" : "Directeur";
}

/**
 * §ANNUAIRE-FORMULES — La formule d'appel accordée : « Madame la Directrice », « Monsieur le Principal »…
 *
 * Formule d'appel : « Madame la Directrice », « Monsieur le Principal », « Madame la Maire »
 * (forme féminisée recommandée par la circulaire du 21 novembre 2017 ; « Madame le Maire » sur
 * demande). Sans civilité connue : « Madame, Monsieur ».
 */
export function formuleAppel(f: Pick<Fiche, "categorie" | "nature">, civilite: Civilite, options: { maireAuMasculin?: boolean } = {}): string {
  if (!civilite) return "Madame, Monsieur";
  const fonction = fonctionDe(f, civilite);
  if (civilite === "Madame" && f.categorie === "mairie" && options.maireAuMasculin) return `Madame le ${fonction.replace(/ée$/, "é")}`;
  const article = /^[aeiouyh]/i.test(fonction) ? "l'" : civilite === "Madame" ? "la " : "le ";
  return `${civilite} ${article}${fonction}`;
}

// ---------------------------------------------------------------------------
// Conversion des données officielles

export interface EnregistrementEducation {
  identifiant_de_l_etablissement?: string;
  nom_etablissement?: string;
  type_etablissement?: string | null;
  statut_public_prive?: string | null;
  adresse_1?: string | null;
  adresse_2?: string | null;
  code_postal?: string | null;
  code_commune?: string | null;
  nom_commune?: string | null;
  telephone?: string | null;
  mail?: string | null;
  web?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  libelle_nature?: string | null;
  nom_circonscription?: string | null;
  libelle_bassin_formation?: string | null;
  appartenance_education_prioritaire?: string | null;
  ulis?: number | null;
  segpa?: string | number | null;
  restauration?: number | null;
  hebergement?: number | null;
  section_internationale?: string | number | null;
  section_europeenne?: string | number | null;
  lycee_des_metiers?: string | number | null;
  /** 0.45.0 : l'UAI de l'établissement qui pilote le PIAL (pôle inclusif d'accompagnement localisé). */
  pial?: string | null;
}

const oui = (v: unknown) => v === 1 || v === "1" || v === true || /^oui$/i.test(String(v ?? ""));

/** « ECOLE DE NIVEAU ELEMENTAIRE » → « École élémentaire ». */
export function libelleNature(nature: string): string {
  const n = normaliser(nature);
  if (n === "ecole de niveau elementaire") return "École élémentaire";
  if (n === "ecole maternelle") return "École maternelle";
  if (n.startsWith("ecole elementaire d application")) return "École élémentaire d'application";
  if (n.startsWith("ecole maternelle d application")) return "École maternelle d'application";
  if (n === "college") return "Collège";
  if (n.startsWith("lycee polyvalent")) return "Lycée polyvalent";
  if (n.startsWith("lycee professionnel")) return "Lycée professionnel";
  if (n.startsWith("lycee enseignt general et technologique")) return "Lycée général et technologique";
  if (n.startsWith("lycee d enseignement general")) return "Lycée général";
  if (n.startsWith("circonscriptions")) return "Circonscription du premier degré";
  if (n.startsWith("centre d information")) return "Centre d'information et d'orientation";
  if (n.startsWith("section enseignt gen et prof adapte")) return "SEGPA";
  if (n.startsWith("section d enseignement professionnel")) return "Section d'enseignement professionnel";
  return capitaliser(nature.replace(/ D /g, " d'").replace(/\s+/g, " "));
}

/** §ANNUAIRE-EDUCATION — Un établissement de l'annuaire de l'éducation devient une fiche. */
export function depuisEducation(e: EnregistrementEducation): Fiche | null {
  const uai = texte(e.identifiant_de_l_etablissement).toUpperCase();
  if (!uai || !e.nom_etablissement) return null;
  const nature = libelleNature(texte(e.libelle_nature));
  const commune = texte(e.nom_commune);
  let nom = joliNom(texte(e.nom_etablissement));
  // Une école sans nom propre (« École primaire ») prend celui de sa commune : « École primaire d'Ymonville ».
  if (/^(École|Collège) (primaire|maternelle|élémentaire|publique?)( (publique|privée))?$/i.test(nom) && commune) nom = `${nom} ${deDevant(commune)}`;
  const categorie = categorieDe(texte(e.type_etablissement), texte(e.libelle_nature));
  const options = [
    oui(e.ulis) ? "ULIS" : "",
    oui(e.segpa) ? "SEGPA" : "",
    oui(e.section_internationale) ? "Section internationale" : "",
    oui(e.section_europeenne) ? "Section européenne" : "",
    oui(e.lycee_des_metiers) ? "Lycée des métiers" : "",
    oui(e.restauration) ? "Restauration" : "",
    oui(e.hebergement) ? "Internat" : "",
  ].filter(Boolean);
  return {
    cle: `uai:${uai}`,
    categorie,
    nom,
    nature,
    statut: e.statut_public_prive === "Privé" ? "Privé" : e.statut_public_prive === "Public" ? "Public" : "",
    uai,
    commune,
    codeCommune: texte(e.code_commune),
    codePostal: texte(e.code_postal),
    adresse: [texte(e.adresse_1), texte(e.adresse_2)].filter(Boolean),
    telephone: formaterTelephone(texte(e.telephone)),
    courriel: texte(e.mail).toLowerCase(),
    site: texte(e.web),
    lat: typeof e.latitude === "number" ? e.latitude : null,
    lon: typeof e.longitude === "number" ? e.longitude : null,
    circonscription: texte(e.nom_circonscription).replace(/^Circonscription d'inspection du 1er degré de /i, ""),
    bassin: texte(e.libelle_bassin_formation),
    educationPrioritaire: texte(e.appartenance_education_prioritaire),
    pial: texte(e.pial).toUpperCase(),
    options,
    horaires: [],
    lienOfficiel: "",
    responsable: null,
    note: "",
    corrections: {},
    recherche: "",
  };
}

export interface EnregistrementMairie {
  id?: string;
  nom?: string;
  pivot?: unknown;
  adresse?: unknown;
  telephone?: unknown;
  adresse_courriel?: string | null;
  site_internet?: unknown;
  plage_ouverture?: unknown;
  code_insee_commune?: string | null;
  url_service_public?: string | null;
}

const heure = (h: string) => h.slice(0, 5).replace(/^0/, "").replace(":00", " h").replace(":", " h ");

/** Plages d'ouverture de Service-Public → « Lundi au vendredi : 9 h – 12 h, 14 h – 18 h ». */
export function lireHoraires(brut: unknown): Horaire[] {
  return json<Record<string, string>[]>(brut, []).map((p) => {
    const jours = p.nom_jour_debut === p.nom_jour_fin || !p.nom_jour_fin ? p.nom_jour_debut : `${p.nom_jour_debut} au ${(p.nom_jour_fin ?? "").toLowerCase()}`;
    const plages = [[p.valeur_heure_debut_1, p.valeur_heure_fin_1], [p.valeur_heure_debut_2, p.valeur_heure_fin_2]].filter(([a, b]) => a && b).map(([a, b]) => `${heure(a)} – ${heure(b)}`);
    return { jours: jours ?? "", heures: plages.join(", "), commentaire: texte(p.commentaire) };
  }).filter((h) => h.jours);
}

/** « de Chartres », « d'Anet », « du Thieulin », « des Autels-Villevillon », « de La Loupe ». */
export function deDevant(commune: string): string {
  if (/^Le\s/.test(commune)) return `du ${commune.slice(3)}`;
  if (/^Les\s/.test(commune)) return `des ${commune.slice(4)}`;
  if (/^[AEIOUYÀÂÄÉÈÊËÎÏÔÖÛÜ]/i.test(commune)) return `d'${commune}`;
  return `de ${commune}`;
}

/** §ANNUAIRE-MAIRIES — Une mairie de Service-Public devient une fiche. */
export function depuisServicePublic(m: EnregistrementMairie): Fiche | null {
  const id = texte(m.id);
  const nomBrut = texte(m.nom);
  if (!id || !nomBrut) return null;
  const adr = json<Record<string, string>[]>(m.adresse, []).find((a) => a.type_adresse === "Adresse") ?? json<Record<string, string>[]>(m.adresse, [])[0] ?? {};
  const tel = json<{ valeur?: string }[]>(m.telephone, [])[0]?.valeur ?? "";
  const site = json<{ valeur?: string }[]>(m.site_internet, [])[0]?.valeur ?? "";
  const deleguee = /^Mairie déléguée/i.test(nomBrut);
  const commune = nomBrut.replace(/^Mairie( déléguée)?\s*-\s*/i, "");
  const lat = Number(adr.latitude);
  const lon = Number(adr.longitude);
  return {
    cle: `mairie:${id}`,
    categorie: "mairie",
    nom: `${deleguee ? "Mairie déléguée" : "Mairie"} ${deDevant(commune)}`,
    nature: deleguee ? "Mairie déléguée" : "Mairie",
    statut: "",
    uai: "",
    commune: texte(adr.nom_commune) || commune,
    codeCommune: texte(m.code_insee_commune),
    codePostal: texte(adr.code_postal),
    adresse: [texte(adr.complement1), texte(adr.complement2), texte(adr.numero_voie), texte(adr.service_distribution)].filter(Boolean),
    telephone: formaterTelephone(tel),
    courriel: texte(m.adresse_courriel).toLowerCase(),
    site,
    lat: Number.isFinite(lat) && lat !== 0 ? lat : null,
    lon: Number.isFinite(lon) && lon !== 0 ? lon : null,
    circonscription: "",
    bassin: "",
    educationPrioritaire: "",
    options: [],
    horaires: lireHoraires(m.plage_ouverture),
    lienOfficiel: texte(m.url_service_public),
    responsable: null,
    note: "",
    corrections: {},
    recherche: "",
  };
}

export interface EnregistrementElu {
  "Code de la commune"?: string;
  "Nom de l'élu"?: string;
  "Prénom de l'élu"?: string;
  "Code sexe"?: string;
}

export function depuisRne(e: EnregistrementElu): Maire | null {
  const code = texte(e["Code de la commune"]);
  if (!code) return null;
  const sexe = texte(e["Code sexe"]).toUpperCase();
  return {
    codeCommune: code,
    civilite: sexe === "F" ? "Madame" : sexe === "M" ? "Monsieur" : "",
    nom: [texte(e["Prénom de l'élu"]), texte(e["Nom de l'élu"])].filter(Boolean).join(" "),
  };
}

// ---------------------------------------------------------------------------
// Assemblage : sources officielles + corrections de l'équipe

/** Dernière correction de chaque champ de chaque fiche. */
export function indexerCorrections(corrections: CorrectionAnnuaire[]): Map<string, Map<string, CorrectionAnnuaire>> {
  const r = new Map<string, Map<string, CorrectionAnnuaire>>();
  for (const c of [...corrections].sort((a, b) => a.majLe - b.majLe || a.id - b.id)) {
    if (!r.has(c.cle)) r.set(c.cle, new Map());
    r.get(c.cle)!.set(c.champ, c);
  }
  return r;
}

const estCivilite = (s: string): Civilite => (s === "Madame" || s === "Monsieur" ? s : "");

/** §ANNUAIRE-ASSEMBLER — Les fiches officielles, les maires et les corrections de l'équipe, réunis en un seul annuaire. */
export function assembler(base: Fiche[], maires: Maire[], corrections: CorrectionAnnuaire[], nomAgent: (email: string) => string = (e) => e): Fiche[] {
  const parCommune = new Map(maires.map((m) => [m.codeCommune, m]));
  const index = indexerCorrections(corrections);
  const nomsUai = new Map(base.map((b) => [b.uai, b.nom]));
  return base.map((f) => {
    const x: Fiche = { ...f, corrections: {} };
    const maire = f.categorie === "mairie" && f.nature === "Mairie" ? parCommune.get(f.codeCommune) : undefined;
    let civilite: Civilite = maire?.civilite ?? "";
    let nom = maire?.nom ?? "";
    const cs = index.get(f.cle);
    if (cs) {
      for (const champ of CHAMPS_MODIFIABLES) {
        const c = cs.get(champ);
        if (!c) continue;
        x.corrections[champ] = { par: nomAgent(c.majPar), le: c.majLe };
        if (champ === "civilite") civilite = estCivilite(c.valeur);
        else if (champ === "nom") nom = c.valeur;
        else if (champ === "telephone") x.telephone = formaterTelephone(c.valeur);
        else x[champ] = c.valeur;
      }
    }
    x.responsable = civilite || nom ? { fonction: fonctionDe(f, civilite), civilite, nom } : null;
    // 0.45.0 : « pial » et le nom de l'établissement pilote, pour trouver toutes les écoles d'un PIAL.
    const pial = x.pial ? `pial ${nomsUai.get(x.pial) ?? ""}` : "";
    x.recherche = normaliser([x.nom, x.nature, x.commune, x.codePostal, x.uai, x.circonscription, nom, x.categorie === "mairie" ? "mairie" : "", pial].join(" "));
    return x;
  });
}

// ---------------------------------------------------------------------------
// Recherche

const POIDS_CATEGORIE: Record<Categorie, number> = { ecole: 0, college: 1, lycee: 2, mairie: 3, autre: 4 };

/**
 * §ANNUAIRE-RECHERCHE — La recherche instantanée : sans accents, mot à mot, les meilleures correspondances d'abord.
 *
 * Recherche instantanée : chaque mot tapé doit se retrouver (début de mot) dans la fiche ;
 * le nom et la commune comptent davantage ; un UAI exact passe en premier.
 */
export function rechercher(fiches: Fiche[], requete: string, categories?: Set<Categorie>): Fiche[] {
  const mots = normaliser(requete).split(" ").filter(Boolean);
  const candidates = categories && categories.size ? fiches.filter((f) => categories.has(f.categorie)) : fiches;
  if (!mots.length) return [...candidates].sort((a, b) => a.commune.localeCompare(b.commune, "fr") || POIDS_CATEGORIE[a.categorie] - POIDS_CATEGORIE[b.categorie] || a.nom.localeCompare(b.nom, "fr"));
  const resultats: { f: Fiche; score: number }[] = [];
  for (const f of candidates) {
    const enMots = ` ${f.recherche} `;
    if (!mots.every((m) => enMots.includes(` ${m}`))) continue;
    const nom = ` ${normaliser(f.nom)} `;
    const commune = ` ${normaliser(f.commune)} `;
    let score = 0;
    for (const m of mots) {
      if (f.uai && normaliser(f.uai) === m) score += 100;
      if (nom.includes(` ${m}`)) score += 10;
      if (commune.includes(` ${m}`)) score += 6;
      if (commune.trim() === m) score += 4;
    }
    if (normaliser(f.nom).startsWith(mots[0])) score += 3;
    resultats.push({ f, score });
  }
  return resultats
    .sort((a, b) => b.score - a.score || POIDS_CATEGORIE[a.f.categorie] - POIDS_CATEGORIE[b.f.categorie] || a.f.nom.localeCompare(b.f.nom, "fr"))
    .map((r) => r.f);
}

/** La mairie (principale) d'une commune. */
export function mairieDe(fiches: Fiche[], codeCommune: string): Fiche | undefined {
  return fiches.find((f) => f.categorie === "mairie" && f.nature === "Mairie" && f.codeCommune === codeCommune);
}

/** Établissements d'une commune (écoles d'abord). */
export function etablissementsDe(fiches: Fiche[], codeCommune: string): Fiche[] {
  return fiches
    .filter((f) => f.categorie !== "mairie" && f.codeCommune === codeCommune)
    .sort((a, b) => POIDS_CATEGORIE[a.categorie] - POIDS_CATEGORIE[b.categorie] || a.nom.localeCompare(b.nom, "fr"));
}

/** Adresse postale complète, prête à coller dans un courrier. */
export function adressePostale(f: Fiche): string {
  const destinataire = f.responsable?.civilite ? formuleAppel(f, f.responsable.civilite) : "";
  return [destinataire, f.nom, ...f.adresse, `${f.codePostal} ${f.commune.toUpperCase()}`.trim()].filter(Boolean).join("\n");
}

// ---------------------------------------------------------------------------
// Import d'un fichier de civilités (UAI, civilité, nom)

export interface LigneImport {
  uai: string;
  civilite: Civilite;
  nom: string;
}

/** « Madame la Directrice » → Madame ; « Monsieur le Directeur / Madame la Directrice » → inconnue. */
export function lireCivilite(s: string): Civilite {
  const n = normaliser(s);
  const madame = /\b(madame|mme)\b/.test(n);
  const monsieur = /\b(monsieur|m|mr)\b/.test(n);
  if (madame && !monsieur) return "Madame";
  if (monsieur && !madame) return "Monsieur";
  return "";
}

const NOMS_VIDES = /^(non renseigne|vacant|inconnu|a pourvoir|\?|-|)$/;

/**
 * §ANNUAIRE-IMPORT-CIVILITES — Lit un fichier des directions : colonne UAI, colonne de civilité, et éventuellement les noms.
 *
 * Trouve, dans un tableau (lignes de cellules), la ligne d'en-têtes et les colonnes UAI/RNE,
 * civilité et nom (« Nouveaux directeurs » de préférence), puis lit les lignes.
 */
export function lireImport(lignes: string[][]): { lignes: LigneImport[]; colonnes: { uai: string; civilite: string; nom: string } } | null {
  for (let i = 0; i < Math.min(lignes.length, 30); i++) {
    const en = lignes[i].map((c) => normaliser(c ?? ""));
    const cUai = en.findIndex((h) => /^(uai|rne|code uai|numero uai|identifiant)/.test(h));
    // La civilité de la direction (jamais celle d'un enseignant, d'un élève ou d'un agent).
    const AUTRUI = /(enseignant|professeur|eleve|agent|maire|elu)/;
    const cCiv = en.findIndex((h) => /civilit/.test(h) && !AUTRUI.test(h));
    if (cUai < 0 || cCiv < 0) continue;
    // 0.47.1 : un fichier peut séparer PRENOM et NOM. « prenom » contient « nom » : avant, la colonne
    // des prénoms était prise pour celle des noms (seul le prénom s'affichait). Le prénom est désormais lu à
    // part, puis placé devant le nom (« Aude MATHÉ »).
    const cPrenom = en.findIndex((h, k) => k !== cUai && k !== cCiv && /^prenom/.test(h) && !AUTRUI.test(h));
    const candidatsNom = en
      .map((h, k) => ({ h, k }))
      .filter(({ h, k }) => k !== cUai && k !== cCiv && k !== cPrenom && /(direct|nom|chef|responsable)/.test(h) && !/(ancien|ecole|etablissement|commune|denomination|civilit|prenom)/.test(h) && !AUTRUI.test(h));
    const cNom = (candidatsNom.find(({ h }) => /nouveau/.test(h)) ?? candidatsNom.find(({ h }) => /^nom( de famille| d'usage)?$/.test(h)) ?? candidatsNom[0])?.k ?? -1;
    const r: LigneImport[] = [];
    for (const l of lignes.slice(i + 1)) {
      const uai = String(l[cUai] ?? "").trim().toUpperCase();
      if (!/^\d{7}[A-Z]$/.test(uai)) continue;
      const nomBrut = [cPrenom >= 0 ? String(l[cPrenom] ?? "").trim() : "", cNom >= 0 ? String(l[cNom] ?? "").trim() : ""].filter(Boolean).join(" ");
      const nomVide = NOMS_VIDES.test(normaliser(nomBrut.split("/")[0] ?? ""));
      r.push({ uai, civilite: lireCivilite(String(l[cCiv] ?? "")), nom: nomVide ? "" : nomBrut });
    }
    return { lignes: r, colonnes: { uai: lignes[i][cUai], civilite: lignes[i][cCiv], nom: [cPrenom >= 0 ? lignes[i][cPrenom] : "", cNom >= 0 ? lignes[i][cNom] : ""].filter(Boolean).join(" + ") } };
  }
  return null;
}

/** Actions d'import : seulement ce qui change (civilité, nom), pour des UAI connus. */
export function actionsImport(
  lignes: LigneImport[],
  fiches: Fiche[],
  existantes: CorrectionAnnuaire[],
  quand: number,
  email: string,
  remplacer = false,
): { actions: unknown[][]; nouvelles: number; modifiees: number; conservees: number; inconnus: string[]; sansCivilite: number } {
  const connues = new Set(fiches.map((f) => f.cle));
  const index = indexerCorrections(existantes);
  const actions: unknown[][] = [];
  let nouvelles = 0;
  let modifiees = 0;
  let sansCivilite = 0;
  let conservees = 0;
  const inconnus: string[] = [];
  for (const l of lignes) {
    const cle = `uai:${l.uai}`;
    if (connues.size && !connues.has(cle)) {
      inconnus.push(l.uai);
      continue;
    }
    if (!l.civilite) sansCivilite++;
    const fiche = fiches.find((f) => f.cle === cle);
    for (const [champ, valeur] of [["civilite", l.civilite], ["nom", l.nom]] as const) {
      if (!valeur) continue;
      const actuelle = index.get(cle)?.get(champ)?.valeur ?? (champ === "civilite" ? fiche?.responsable?.civilite : fiche?.responsable?.nom) ?? "";
      if (actuelle === valeur) continue;
      if (actuelle && !remplacer) {
        conservees++;
        continue;
      }
      if (actuelle) modifiees++;
      else nouvelles++;
      actions.push(["AddRecord", "Annuaire", null, { Cle: cle, Champ: champ, Valeur: valeur, MajLe: quand, MajPar: email }]);
    }
  }
  return { actions, nouvelles, modifiees, conservees, inconnus, sansCivilite };
}
