/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §COURRIERS-WORD — Lot 16 : les fichiers Word (.docx), lus, remplis et assemblés dans le navigateur.
 *
 * Un .docx n'est qu'une archive zip de fichiers XML ; le corps du document est dans
 * word/document.xml. Tout se fait donc ici, sur le poste, sans rien envoyer nulle part, avec la
 * même petite bibliothèque zip (fflate) que pour les classeurs Excel.
 *
 * Ce qu'il faut savoir avant de toucher à ce fichier, et que j'ai appris à mes dépens :
 *
 *   1. Word découpe le texte à sa guise. « «Formule d'appel» » tapé d'une traite peut se retrouver
 *      en trois morceaux (« « », « Formule d'appel », « » »), chacun dans sa balise <w:t>, parce
 *      que le correcteur orthographique ou une retouche est passé par là. On recolle donc les
 *      morceaux d'un même paragraphe avant de chercher les champs (§COURRIERS-WORD-RECOLLER), en
 *      gardant la mise en forme du premier morceau.
 *   2. Un ancien modèle de publipostage Word contient de vrais champs de fusion (MERGEFIELD) et un
 *      lien vers sa source de données. On remplace les champs par leur texte « «Nom» » et l'on
 *      retire le lien : sans quoi Word, à l'ouverture du fichier produit, réclamerait une source
 *      que nous n'avons pas (§COURRIERS-WORD-FUSION-WORD).
 *   3. Chaque lettre devient une « section » du document (§COURRIERS-WORD-ASSEMBLER). C'est ce qui
 *      fait réapparaître l'en-tête de première page (le papier à en-tête, souvent) en tête de
 *      chaque lettre, et repartir la numérotation des pages à 1. Un simple saut de page n'y
 *      suffirait pas.
 *   4. Les identifiants internes (images, signets) doivent rester uniques dans le document final,
 *      sans quoi Word annonce un « contenu illisible » ; on les renumérote ou on les ôte.
 *   5. Les champs placés dans l'en-tête ou le pied de page ne peuvent pas changer d'une lettre à
 *      l'autre (ces parties sont communes à tout le document) : on le signale, sans plus.
 */
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { cleChamp, CHAMPS, Correspondances, lireJeton, lireLigne, LigneRiche, MOTIF_JETON, nomColonne, Segment, typographie } from "./publipostage";

// ---------------------------------------------------------------------------
// XML : échappement

export const echapper = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
export const desechapper = (s: string) =>
  s
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_m, n: string) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_m, n: string) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&amp;/g, "&");

// ---------------------------------------------------------------------------
// Lecture

/** §COURRIERS-WORD-LIRE — Un modèle Word, tel qu'on l'a lu : ses fichiers, et ce qu'on y a trouvé. */
export interface ModeleWord {
  fichiers: Record<string, Uint8Array>;
  /** word/document.xml, déjà « recollé » et débarrassé des champs de fusion de Word. */
  document: string;
  /** Les champs (« «…» ») trouvés dans le corps, dans l'ordre. */
  jetons: string[];
  /** Champs trouvés dans un en-tête ou un pied de page (ils ne seront pas remplacés). */
  jetonsEnTete: string[];
  /** Le modèle venait d'un publipostage Word (champs de fusion, source de données). */
  publipostageWord: boolean;
}

export class ErreurWord extends Error {}

/** Lit un .docx. Un ancien .doc, un PDF ou un fichier abîmé donnent un message clair. */
export function lireModele(octets: Uint8Array): ModeleWord {
  if (octets[0] === 0xd0 && octets[1] === 0xcf) throw new ErreurWord("Ce fichier est au format Word 97-2003 (.doc). Ouvrez-le dans Word, puis « Enregistrer sous » au format « Document Word (.docx) ».");
  if (octets[0] === 0x25 && octets[1] === 0x50) throw new ErreurWord("Ce fichier est un PDF. Il faut le modèle Word lui-même (.docx).");
  let fichiers: Record<string, Uint8Array>;
  try {
    fichiers = unzipSync(octets);
  } catch {
    throw new ErreurWord("Ce fichier n'est pas un document Word lisible (.docx).");
  }
  if (!fichiers["word/document.xml"]) throw new ErreurWord("Ce fichier ne contient pas de document Word (.docx).");
  const brut = strFromU8(fichiers["word/document.xml"]);
  const sansFusion = remplacerChampsDeFusion(brut);
  const document = recoller(sansFusion);
  const enTetes = Object.keys(fichiers).filter((n) => /^word\/(header|footer)\d*\.xml$/.test(n));
  const jetonsEnTete = enTetes.flatMap((n) => jetonsDuXml(recoller(remplacerChampsDeFusion(strFromU8(fichiers[n])))));
  const reglages = fichiers["word/settings.xml"] ? strFromU8(fichiers["word/settings.xml"]) : "";
  return {
    fichiers,
    document,
    jetons: jetonsDuXml(document),
    jetonsEnTete,
    publipostageWord: sansFusion !== brut || /<w:mailMerge\b/.test(reglages),
  };
}

/** Le texte visible du XML, paragraphe par paragraphe (pour l'aperçu et la recherche des champs). */
export function texteDuXml(xml: string): string[] {
  const paragraphes: string[] = [];
  let courant = "";
  const motif = /<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>|<w:(?:tab|br|cr)\b[^>]*\/>|<w:p[\s>/]|<\/w:p>/g;
  for (const m of xml.matchAll(motif)) {
    if (m[1] !== undefined) courant += desechapper(m[1]);
    else if (/^<w:tab/.test(m[0])) courant += "\t";
    else if (/^<w:(br|cr)/.test(m[0])) courant += /type="page"/.test(m[0]) ? "" : "\n";
    else if (m[0] === "</w:p>") {
      paragraphes.push(courant);
      courant = "";
    } else if (courant) {
      // Un paragraphe dans un paragraphe (zone de texte) : on clôt le morceau en cours.
      paragraphes.push(courant);
      courant = "";
    }
  }
  if (courant) paragraphes.push(courant);
  return paragraphes;
}

const jetonsDuXml = (xml: string) => texteDuXml(xml).flatMap((p) => [...p.matchAll(MOTIF_JETON)].map((m) => m[0]));

// ---------------------------------------------------------------------------
// Recoller les morceaux

interface Noeud {
  /** Position de la balise <w:t …> complète dans le XML. */
  debut: number;
  fin: number;
  ouverture: string;
  texte: string;
  groupe: number;
}

/**
 * §COURRIERS-WORD-RECOLLER — Rassemble dans une seule balise <w:t> chaque champ que Word a éparpillé.
 *
 * On relève toutes les balises de texte, groupées par paragraphe (toute balise <w:p> ou </w:p>
 * ouvre un nouveau groupe, ce qui règle au passage le cas des zones de texte, paragraphes logés
 * dans un paragraphe). Dans chaque groupe, un champ qui court sur plusieurs balises est écrit en
 * entier dans la première ; les suivantes perdent la part du champ qu'elles portaient.
 */
export function recoller(xml: string): string {
  const noeuds: Noeud[] = [];
  let groupe = 0;
  const motif = /(<w:t(?:\s[^>]*)?>)([^<]*)<\/w:t>|<w:p[\s>/]|<\/w:p>/g;
  for (const m of xml.matchAll(motif)) {
    if (m[1] === undefined) {
      groupe++;
      continue;
    }
    noeuds.push({ debut: m.index!, fin: m.index! + m[0].length, ouverture: m[1], texte: desechapper(m[2]), groupe });
  }
  const modifies = new Set<Noeud>();
  for (let i = 0; i < noeuds.length; ) {
    let j = i;
    while (j < noeuds.length && noeuds[j].groupe === noeuds[i].groupe) j++;
    const groupeNoeuds = noeuds.slice(i, j);
    i = j;
    if (groupeNoeuds.length < 2) continue;
    const tout = groupeNoeuds.map((n) => n.texte).join("");
    if (!/«|<</.test(tout)) continue;
    // Position de début de chaque nœud dans le texte du paragraphe.
    const positions: number[] = [];
    let p = 0;
    for (const n of groupeNoeuds) {
      positions.push(p);
      p += n.texte.length;
    }
    const noeudA = (pos: number) => {
      let k = 0;
      while (k + 1 < positions.length && positions[k + 1] <= pos) k++;
      return k;
    };
    // On traite les champs de la fin vers le début, pour que les positions restent justes.
    const champs = [...tout.matchAll(MOTIF_JETON)].reverse();
    for (const c of champs) {
      const a = c.index!;
      const b = a + c[0].length; // exclu
      const ka = noeudA(a);
      const kb = noeudA(b - 1);
      if (ka === kb) continue;
      const na = groupeNoeuds[ka];
      const nb = groupeNoeuds[kb];
      const debutDansA = a - positions[ka];
      const finDansB = b - positions[kb];
      na.texte = na.texte.slice(0, debutDansA) + c[0];
      for (let k = ka + 1; k < kb; k++) {
        groupeNoeuds[k].texte = "";
        modifies.add(groupeNoeuds[k]);
      }
      nb.texte = nb.texte.slice(finDansB);
      modifies.add(na);
      modifies.add(nb);
    }
  }
  if (!modifies.size) return xml;
  // Réécriture, de la fin vers le début.
  let r = xml;
  for (const n of [...modifies].sort((x, y) => y.debut - x.debut)) {
    const ouverture = /xml:space=/.test(n.ouverture) ? n.ouverture : n.ouverture.replace(/^<w:t/, '<w:t xml:space="preserve"');
    r = r.slice(0, n.debut) + `${ouverture}${echapper(n.texte)}</w:t>` + r.slice(n.fin);
  }
  return r;
}

// ---------------------------------------------------------------------------
// Les champs de fusion de Word

const nomMergefield = (instruction: string) => {
  const m = /^\s*MERGEFIELD\s+("([^"]+)"|(\S+))/i.exec(instruction);
  return m ? (m[2] ?? m[3]) : null;
};

/** Un « run » de texte simple, avec la mise en forme donnée. */
const runTexte = (texte: string, rPr = "") => `<w:r>${rPr}<w:t xml:space="preserve">${echapper(texte)}</w:t></w:r>`;

/**
 * §COURRIERS-WORD-FUSION-WORD — Les champs de fusion d'un ancien publipostage Word deviennent du texte « «Nom» ».
 *
 * Deux écritures existent dans le XML : le champ simple (<w:fldSimple w:instr="MERGEFIELD Nom">)
 * et le champ complexe, étalé sur plusieurs « runs » (début, instruction, séparateur, résultat,
 * fin). Seuls les MERGEFIELD sont touchés : les numéros de page et autres champs restent intacts.
 */
export function remplacerChampsDeFusion(xml: string): string {
  // 1. Champs simples : d'abord ceux qui se ferment d'eux-mêmes, puis les autres.
  const instruction = (attrs: string) => desechapper(/w:instr="([^"]*)"/.exec(attrs)?.[1] ?? "");
  let r = xml.replace(/<w:fldSimple\b([^>]*?)\/>/g, (tout, attrs: string) => {
    const nom = nomMergefield(instruction(attrs));
    return nom ? runTexte(`«${nom}»`) : tout;
  });
  r = r.replace(/<w:fldSimple\b([^>]*)>([\s\S]*?)<\/w:fldSimple>/g, (tout, attrs: string, contenu: string) => {
    const nom = nomMergefield(instruction(attrs));
    if (!nom) return tout;
    const rPr = /<w:rPr>[\s\S]*?<\/w:rPr>/.exec(contenu)?.[0] ?? "";
    return runTexte(`«${nom}»`, rPr);
  });

  // 2. Champs complexes : on parcourt les runs dans l'ordre.
  const runs = [...r.matchAll(/<w:r\b(?:[^>]*[^/])?>[\s\S]*?<\/w:r>/g)];
  if (!runs.some((m) => /w:fldCharType="begin"/.test(m[0]))) return r;
  interface Champ {
    instr: string;
    runs: { index: number; longueur: number; role: "instr" | "resultat" | "fin" }[];
    etat: "instr" | "resultat";
    rPr: string;
  }
  const pile: Champ[] = [];
  const termines: Champ[] = [];
  for (const m of runs) {
    const x = m[0];
    const index = m.index!;
    const debut = /w:fldCharType="begin"/.test(x);
    const sep = /w:fldCharType="separate"/.test(x);
    const fin = /w:fldCharType="end"/.test(x);
    if (debut) {
      pile.push({ instr: "", runs: [{ index, longueur: x.length, role: "instr" }], etat: "instr", rPr: /<w:rPr>[\s\S]*?<\/w:rPr>/.exec(x)?.[0] ?? "" });
      continue;
    }
    const c = pile[pile.length - 1];
    if (!c) continue;
    if (sep) {
      c.runs.push({ index, longueur: x.length, role: "instr" });
      c.etat = "resultat";
    } else if (fin) {
      c.runs.push({ index, longueur: x.length, role: "fin" });
      termines.push(pile.pop()!);
    } else if (c.etat === "instr") {
      const t = /<w:instrText[^>]*>([^<]*)<\/w:instrText>/.exec(x);
      if (t) c.instr += desechapper(t[1]);
      c.runs.push({ index, longueur: x.length, role: "instr" });
    } else {
      c.runs.push({ index, longueur: x.length, role: "resultat" });
    }
  }
  const remplacements: { index: number; longueur: number; par: string }[] = [];
  for (const c of termines) {
    const nom = nomMergefield(c.instr);
    if (!nom) continue;
    let premier = true;
    for (const x of c.runs) {
      // Le champ entier devient un seul run « «Nom» », à la place du premier run ; le reste disparaît.
      remplacements.push({ index: x.index, longueur: x.longueur, par: premier ? runTexte(`«${nom}»`, c.rPr) : "" });
      premier = false;
    }
  }
  for (const x of remplacements.sort((a, b) => b.index - a.index)) r = r.slice(0, x.index) + x.par + r.slice(x.index + x.longueur);
  return r;
}

/** Retire le lien vers la source de données d'un publipostage Word (settings.xml et ses relations). */
export function sansSourceDeDonnees(fichiers: Record<string, Uint8Array>): Record<string, Uint8Array> {
  const r = { ...fichiers };
  if (r["word/settings.xml"]) r["word/settings.xml"] = strToU8(strFromU8(r["word/settings.xml"]).replace(/<w:mailMerge\b[\s\S]*?<\/w:mailMerge>|<w:mailMerge\b[^>]*\/>/g, ""));
  if (r["word/_rels/settings.xml.rels"]) {
    r["word/_rels/settings.xml.rels"] = strToU8(strFromU8(r["word/_rels/settings.xml.rels"]).replace(/<Relationship\b[^>]*Type="[^"]*\/(mailMergeSource|mailMergeHeaderSource|recipientData)"[^>]*\/>/g, ""));
  }
  return r;
}

// ---------------------------------------------------------------------------
// Remplir

/**
 * Remplace les champs dans le XML d'un corps de document. `valeur` reçoit le champ tel qu'il est
 * écrit (« «Formule d'appel» ») et rend le texte, éventuellement sur plusieurs lignes : chaque
 * retour à la ligne devient un saut de ligne Word, dans le même paragraphe et la même mise en forme.
 */
export function remplir(xml: string, valeur: (jeton: string) => string): string {
  return xml.replace(/(<w:t(?:\s[^>]*)?>)([^<]*)<\/w:t>/g, (tout, ouverture: string, contenu: string) => {
    const t = desechapper(contenu);
    if (!/«|<</.test(t)) return tout;
    const rempli = t.replace(MOTIF_JETON, (m) => valeur(m));
    if (rempli === t) return tout;
    const ouv = /xml:space=/.test(ouverture) ? ouverture : ouverture.replace(/^<w:t/, '<w:t xml:space="preserve"');
    return rempli
      .split("\n")
      .map((ligne) => `${ouv}${echapper(ligne)}</w:t>`)
      .join("<w:br/>");
  });
}

// ---------------------------------------------------------------------------
// Assembler

/** Le corps d'un document : ce qui précède la dernière <w:sectPr> (mise en page finale), et celle-ci. */
function decouperCorps(document: string): { avant: string; corps: string; sectPr: string; apres: string } {
  const ouverture = /<w:body>/.exec(document);
  const fermeture = document.lastIndexOf("</w:body>");
  if (!ouverture || fermeture < 0) throw new ErreurWord("Le document Word n'a pas de corps lisible.");
  const debut = ouverture.index + ouverture[0].length;
  const interieur = document.slice(debut, fermeture);
  // La mise en page finale suit le dernier paragraphe, tableau ou bloc du corps. (Chercher la dernière
  // <w:sectPr> tout court serait une erreur : une section intérieure ou une révision s'y logent aussi.)
  const dernier = Math.max(...["</w:p>", "</w:tbl>", "</w:sdt>"].map((x) => { const i = interieur.lastIndexOf(x); return i < 0 ? 0 : i + x.length; }));
  const i = interieur.slice(dernier).search(/<w:sectPr[\s>/]/);
  const m = i < 0 ? null : { index: dernier + i, texte: interieur.slice(dernier + i).trim() };
  return {
    avant: document.slice(0, debut),
    corps: m ? interieur.slice(0, m.index) : interieur,
    sectPr: m ? m.texte : '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="567" w:footer="567" w:gutter="0"/></w:sectPr>',
    apres: document.slice(fermeture),
  };
}

/** La première section d'une lettre : elle commence sur une nouvelle page, et ses numéros de page repartent à 1. */
function sectionLettre(sectPr: string): string {
  let s = sectPr.replace(/<w:type\b[^>]*\/>/g, "");
  if (/<w:pgNumType\b/.test(s)) s = s.replace(/<w:pgNumType\b([^>]*?)\s*(\/?)>/, (_m, attrs: string, ferme: string) => `<w:pgNumType${attrs.replace(/\s*w:start="[^"]*"/, "")} w:start="1"${ferme}>`);
  else {
    const avant = /<w:(cols|formProt|vAlign|noEndnote|titlePg|textDirection|bidi|rtlGutter|docGrid|printerSettings|sectPrChange)\b|<\/w:sectPr>/.exec(s);
    if (avant) s = s.slice(0, avant.index) + '<w:pgNumType w:start="1"/>' + s.slice(avant.index);
  }
  return s;
}

/** Le petit paragraphe, quasi invisible, qui clôt une lettre et porte sa mise en page. */
const finDeLettre = (sectPr: string) =>
  `<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="20" w:lineRule="exact"/><w:rPr><w:sz w:val="2"/><w:szCs w:val="2"/></w:rPr>${sectPr}</w:pPr></w:p>`;

/** Signets, commentaires, identifiants de paragraphe : rien qui doive rester unique ne se duplique. */
function nettoyerCopie(xml: string): string {
  return xml
    .replace(/<w:bookmark(Start|End)\b[^>]*\/>/g, "")
    .replace(/<w:comment(RangeStart|RangeEnd)\b[^>]*\/>/g, "")
    .replace(/<w:r\b[^>]*>(?:(?!<\/w:r>)[\s\S])*?<w:commentReference\b[^>]*\/>(?:(?!<\/w:r>)[\s\S])*?<\/w:r>/g, "")
    .replace(/\sw14:(paraId|textId)="[^"]*"/g, "")
    .replace(/<w:proofErr\b[^>]*\/>/g, "");
}

/** Les sections intérieures d'une lettre (modèles à plusieurs sections) : la première repart à la page 1. */
function premiereSectionAUn(xml: string): string {
  let fait = false;
  return xml.replace(/<w:sectPr\b[\s\S]*?<\/w:sectPr>/g, (s) => {
    if (fait) return s;
    fait = true;
    return sectionLettre(s);
  });
}

/** Les identifiants des dessins (wp:docPr) renumérotés, uniques dans tout le document. */
function renumeroterDessins(xml: string): string {
  let n = 1;
  return xml.replace(/(<wp:docPr\b[^>]*\bid=")(\d+)(")/g, (_m, a: string, _id: string, b: string) => `${a}${n++}${b}`);
}

/** NUMPAGES compte les pages du document entier ; SECTIONPAGES, celles de la lettre. */
function pagesParLettre(xml: string): string {
  return xml.replace(/(<w:instrText[^>]*>[^<]*?)\bNUMPAGES\b/g, "$1SECTIONPAGES").replace(/(w:instr="[^"]*?)\bNUMPAGES\b/g, "$1SECTIONPAGES");
}

/**
 * §COURRIERS-WORD-ASSEMBLER — Un seul fichier Word, une lettre par destinataire.
 *
 * `valeurs[i]` remplit les champs de la lettre i. Chaque lettre est une copie du corps du modèle,
 * terminée par une fin de section ; la dernière garde la mise en page finale du modèle.
 */
export function assembler(modele: ModeleWord, valeurs: ((jeton: string) => string)[]): Uint8Array {
  if (!valeurs.length) throw new ErreurWord("Aucun destinataire : il n'y a rien à produire.");
  const { avant, corps, sectPr, apres } = decouperCorps(modele.document);
  const base = nettoyerCopie(corps);
  // Modèle d'une seule section (le cas courant) : la lettre entière est une section, qui commence
  // sur une nouvelle page. Modèle à plusieurs sections : c'est sa première qui recommence.
  const plusieursSections = /<w:sectPr[\s>/]/.test(base);
  const fin = plusieursSections ? sectPr : sectionLettre(sectPr);
  const lettres = valeurs.map((v, i) => {
    const rempli = premiereSectionAUn(remplir(base, v));
    return i < valeurs.length - 1 ? rempli + finDeLettre(fin) : rempli + fin;
  });
  const document = renumeroterDessins(avant + lettres.join("") + apres);
  const fichiers = sansSourceDeDonnees(modele.fichiers);
  fichiers["word/document.xml"] = strToU8(document);
  for (const nom of Object.keys(fichiers)) if (/^word\/(header|footer)\d*\.xml$/.test(nom)) fichiers[nom] = strToU8(pagesParLettre(strFromU8(fichiers[nom])));
  return zipSync(fichiers, { level: 6 });
}

/** Une seule lettre, remplie, réduite à son texte : pour l'aperçu à l'écran. */
export function apercuTexte(modele: ModeleWord, valeur: (jeton: string) => string): string[] {
  return texteDuXml(remplir(decouperCorps(modele.document).corps, valeur));
}

// ---------------------------------------------------------------------------
// Le modèle de l'éditeur intégré

/** §COURRIERS-WORD-INTEGRE — Ce que l'éditeur intégré met dans un courrier. */
export interface CourrierSimple {
  /** Bloc de l'expéditeur, en haut à gauche (service, affaire suivie par…). */
  expediteur: string;
  /** « Chartres » : la lettre est datée « Chartres, le «Date» ». */
  lieu: string;
  objet: string;
  /** Corps du courrier : une ligne par paragraphe, **gras** et *italique* permis. */
  texte: string;
  /** Signature, à droite. */
  signature: string;
  /**
   * 0.48.0 : l'en-tête du papier de la division (§COURRIERS-ENTETE-WORD), date et adresse comprises :
   * il remplace alors l'expéditeur et la ligne de date. Son XML appelle ses images rIdImg1, rIdImg2…
   */
  enTete?: { xml: string; medias: { nom: string; octets: Uint8Array }[] };
}

const POLICE = '<w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial" w:eastAsia="Arial"/>';
/** Colonne de droite : l'adresse tombe dans la fenêtre d'une enveloppe DL (≈ 10 cm du bord gauche). */
const RETRAIT_DROITE = 5103; // 9 cm en vingtièmes de point (marge de 2 cm comprise : 11 cm du bord)

interface OptionsParagraphe {
  retrait?: number;
  taille?: number;
  justifie?: boolean;
  apres?: number;
}

const brut = (texte: string): LigneRiche => ({ puce: false, segments: [{ texte, gras: false, italique: false, souligne: false }] });

/** Un run de texte avec sa mise en forme. */
function run(s: Segment, taille?: number): string {
  const rPr = `<w:rPr>${POLICE}${s.gras ? "<w:b/>" : ""}${s.italique ? "<w:i/>" : ""}${s.souligne ? '<w:u w:val="single"/>' : ""}${taille ? `<w:sz w:val="${taille}"/><w:szCs w:val="${taille}"/>` : ""}</w:rPr>`;
  return `<w:r>${rPr}<w:t xml:space="preserve">${echapper(typographie(s.texte))}</w:t></w:r>`;
}

/** Un paragraphe de l'éditeur ; une puce devient un tiret suivi d'une tabulation, en retrait suspendu. */
function paragraphe(l: LigneRiche, o: OptionsParagraphe = {}): string {
  const gauche = (o.retrait ?? 0) + (l.puce ? 567 : 0);
  const pPr = [
    l.puce ? '<w:tabs><w:tab w:val="left" w:pos="' + gauche + '"/></w:tabs>' : "",
    `<w:spacing w:before="0" w:after="${o.apres ?? (l.puce ? 60 : 160)}"/>`,
    gauche ? `<w:ind w:left="${gauche}"${l.puce ? ' w:hanging="283"' : ""}/>` : "",
    o.justifie ? '<w:jc w:val="both"/>' : "",
  ].join("");
  const puce = l.puce ? `<w:r><w:rPr>${POLICE}</w:rPr><w:t>–</w:t><w:tab/></w:r>` : "";
  return `<w:p><w:pPr>${pPr}</w:pPr>${puce}${l.segments.map((x) => run(x, o.taille)).join("")}</w:p>`;
}

const lignes = (s: string) => s.replace(/\r\n?/g, "\n").split("\n");

/** Le document Word d'un courrier rédigé dans l'outil, champs compris (ils seront remplis ensuite). */
export function modeleIntegre(c: CourrierSimple): ModeleWord {
  const corps: string[] = [];
  if (c.enTete) {
    corps.push(c.enTete.xml);
    corps.push(paragraphe(brut(""), { apres: 240 }));
  } else {
    for (const l of lignes(c.expediteur).filter((x) => x.trim())) corps.push(paragraphe(brut(l), { taille: 18, apres: 0 }));
    corps.push(paragraphe(brut(""), { apres: 0 }));
    corps.push(paragraphe(brut(`${c.lieu.trim() ? `${c.lieu.trim()}, le ` : "Le "}«Date»`), { retrait: RETRAIT_DROITE, apres: 360 }));
    corps.push(paragraphe(brut("«Adresse postale»"), { retrait: RETRAIT_DROITE, apres: 600 }));
  }
  if (c.objet.trim()) {
    const objet = lireLigne(c.objet.trim());
    // 0.93.0 (§OBJET-GRAS) : toute la ligne en gras.
    corps.push(paragraphe({ puce: false, segments: [{ texte: "Objet : ", gras: true, italique: false, souligne: false }, ...objet.segments.map((s) => ({ ...s, gras: true }))] }, { apres: 360 }));
  }
  for (const l of lignes(c.texte)) corps.push(paragraphe(lireLigne(l), { justifie: true }));
  if (c.signature.trim()) {
    corps.push(paragraphe(brut(""), { apres: 240 }));
    for (const l of lignes(c.signature)) corps.push(paragraphe(lireLigne(l), { retrait: RETRAIT_DROITE, apres: 0 }));
  }
  const document =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" ' +
    'xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture">' +
    `<w:body>${corps.join("")}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="567" w:footer="567" w:gutter="0"/></w:sectPr></w:body></w:document>`;
  const fichiers: Record<string, Uint8Array> = {
    "[Content_Types].xml": strToU8(
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="jpeg" ContentType="image/jpeg"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>',
    ),
    "_rels/.rels": strToU8(
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
    ),
    "word/_rels/document.xml.rels": strToU8(
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
        (c.enTete?.medias ?? []).map((x, i) => `<Relationship Id="rIdImg${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/${x.nom}"/>`).join("") +
        "</Relationships>",
    ),
    "word/styles.xml": strToU8(
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:docDefaults><w:rPrDefault><w:rPr>' +
        POLICE +
        '<w:sz w:val="22"/><w:szCs w:val="22"/><w:lang w:val="fr-FR"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="264" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style></w:styles>',
    ),
  };
  fichiers["word/document.xml"] = strToU8(document);
  for (const x of c.enTete?.medias ?? []) fichiers[`word/media/${x.nom}`] = x.octets;
  return { fichiers, document, jetons: jetonsDuXml(document), jetonsEnTete: [], publipostageWord: false };
}

/** Le modèle intégré, en .docx (sans remplir les champs) : un point de départ pour un modèle Word maison. */
export const docxModele = (m: ModeleWord) => zipSync(m.fichiers, { level: 6 });

// ---------------------------------------------------------------------------
// Le publipostage de Word, à l'ancienne

const runChamp = (rPr: string, contenu: string) => `<w:r>${rPr}${contenu}</w:r>`;
const instruction = (rPr: string, t: string) => runChamp(rPr, `<w:instrText xml:space="preserve">${echapper(t)}</w:instrText>`);
const car = (rPr: string, type: "begin" | "separate" | "end") => runChamp(rPr, `<w:fldChar w:fldCharType="${type}"/>`);
const affiche = (rPr: string, t: string) => runChamp(rPr, `<w:t xml:space="preserve">${echapper(t)}</w:t>`);

/** Un champ de fusion Word complet : { MERGEFIELD Nom \* MERGEFORMAT }, qui s'affiche «Nom». */
export const champFusion = (rPr: string, colonne: string) => car(rPr, "begin") + instruction(rPr, ` MERGEFIELD ${colonne} \\* MERGEFORMAT `) + car(rPr, "separate") + affiche(rPr, `«${colonne}»`) + car(rPr, "end");

const citer = (t: string) => `"${t.replace(/"/g, '\\"')}"`;

/**
 * Un accord, en champs conditionnels de Word :
 * { IF { MERGEFIELD Civilite } = "Madame" "chère" { IF { MERGEFIELD Civilite } = "Monsieur" "cher" "chère ou cher" } }
 * Word affiche d'abord la forme féminine, puis choisit à la fusion.
 */
export function accordFusion(rPr: string, feminin: string, masculin: string): string {
  // Les champs intérieurs n'ont pas de résultat affiché : Word les calcule, et seul compte celui du champ extérieur.
  const civ = car(rPr, "begin") + instruction(rPr, " MERGEFIELD Civilite ") + car(rPr, "end");
  const interieur = car(rPr, "begin") + instruction(rPr, " IF ") + civ + instruction(rPr, ` = "Monsieur" ${citer(masculin)} ${citer(`${feminin} ou ${masculin}`)} `) + car(rPr, "end");
  return car(rPr, "begin") + instruction(rPr, " IF ") + civ + instruction(rPr, ` = "Madame" ${citer(feminin)} `) + interieur + instruction(rPr, " ") + car(rPr, "separate") + affiche(rPr, feminin) + car(rPr, "end");
}

/**
 * Remplace les champs d'un XML par de vrais champs de fusion Word. Le texte d'une balise <w:t> est
 * découpé autour de chaque champ ; le run qui la porte est coupé en autant de runs, qui gardent sa
 * mise en forme. Rend aussi les champs restés inconnus, pour prévenir.
 */
export function enChampsDeFusion(xml: string, correspondances: Correspondances = {}): { xml: string; inconnus: string[] } {
  const inconnus = new Set<string>();
  const r = xml.replace(/<w:r\b(?:[^>]*[^/])?>(?:(?!<\/w:r>)[\s\S])*?<\/w:r>/g, (runXml) => {
    if (!/«|<</.test(runXml) || /<w:(drawing|pict|object|txbxContent)\b/.test(runXml)) return runXml;
    const rPr = /<w:rPr>[\s\S]*?<\/w:rPr>/.exec(runXml)?.[0] ?? "";
    // Un run « simple » : sa mise en forme, puis des textes, sauts de ligne et tabulations.
    const contenu = runXml.replace(/^<w:r\b[^>]*>/, "").replace(/<\/w:r>$/, "").replace(rPr, "");
    const pieces = [...contenu.matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>|<w:(?:tab|br|cr)\b[^>]*\/>|<w:t\/>/g)];
    if (pieces.map((p) => p[0]).join("") !== contenu) return runXml;
    let sortie = "";
    for (const p of pieces) {
      if (p[1] === undefined) {
        sortie += runChamp(rPr, p[0]);
        continue;
      }
      const t = desechapper(p[1]);
      let dernier = 0;
      for (const m of t.matchAll(MOTIF_JETON)) {
        const j = lireJeton(m[1] ?? m[2], correspondances);
        if (j.sorte === "texte") continue;
        if (m.index! > dernier) sortie += affiche(rPr, t.slice(dernier, m.index));
        if (j.sorte === "champ") sortie += champFusion(rPr, nomColonne(j.champ.nom));
        else if (j.sorte === "accord") sortie += accordFusion(rPr, j.feminin, j.masculin);
        else if (j.sorte === "inconnu") {
          inconnus.add(j.nom);
          sortie += affiche(rPr, m[0]);
        }
        dernier = m.index! + m[0].length;
      }
      if (dernier < t.length) sortie += affiche(rPr, t.slice(dernier));
    }
    return sortie;
  });
  return { xml: r, inconnus: [...inconnus] };
}

/**
 * §COURRIERS-WORD-DOCUMENT-FUSION — Le document principal d'un publipostage Word : le modèle, avec
 * de vrais champs de fusion, y compris dans l'en-tête et le pied de page (là, Word sait faire).
 * Il n'est relié à aucune source : dans Word, Publipostage › Sélection des destinataires ›
 * Utiliser une liste existante, puis la base Excel produite avec lui.
 */
export function documentDeFusion(modele: ModeleWord, correspondances: Correspondances = {}): { octets: Uint8Array; inconnus: string[] } {
  const fichiers = sansSourceDeDonnees(modele.fichiers);
  const inconnus = new Set<string>();
  const doc = enChampsDeFusion(modele.document, correspondances);
  doc.inconnus.forEach((x) => inconnus.add(x));
  fichiers["word/document.xml"] = strToU8(doc.xml);
  for (const nom of Object.keys(fichiers)) {
    if (!/^word\/(header|footer)\d*\.xml$/.test(nom)) continue;
    const e = enChampsDeFusion(recoller(remplacerChampsDeFusion(strFromU8(fichiers[nom]))), correspondances);
    e.inconnus.forEach((x) => inconnus.add(x));
    fichiers[nom] = strToU8(e.xml);
  }
  return { octets: zipSync(fichiers, { level: 6 }), inconnus: [...inconnus] };
}

/** Pour les tests et l'écran : la colonne d'un champ connu, d'après son nom écrit n'importe comment. */
export const colonneDe = (nom: string) => {
  const c = CHAMPS.find((x) => cleChamp(x.nom) === cleChamp(nom));
  return c ? nomColonne(c.nom) : "";
};

// ---------------------------------------------------------------------------
// Modifier un modèle Word à un endroit précis (champs au clic, lettre transformée en modèle)

/**
 * §COURRIERS-WORD-POSITIONS — Le texte d'un document Word, paragraphe par paragraphe, avec l'adresse
 * de chaque caractère dans le XML : c'est ce qui permet de poser un champ là où l'on a cliqué.
 *
 * Chaque balise <w:t> du document reçoit un numéro (son rang). Un paragraphe connaît ses morceaux
 * (numéro de balise et position du morceau dans le texte du paragraphe), et, quand c'est un vrai
 * paragraphe Word, l'emplacement de sa balise <w:p> et de sa fermeture, pour pouvoir le retirer.
 */
export interface Morceau {
  noeud: number;
  debut: number;
  texte: string;
}

export interface Paragraphe {
  texte: string;
  morceaux: Morceau[];
  /** Position de « <w:p » qui ouvre le paragraphe, -1 si le groupe ne commence pas par un paragraphe. */
  ouverture: number;
  /** Position juste après « </w:p> », -1 si le groupe ne finit pas par une fermeture de paragraphe. */
  fermeture: number;
}

interface NoeudXml {
  debut: number;
  fin: number;
  ouverture: string;
  texte: string;
}

function noeudsXml(xml: string): NoeudXml[] {
  return [...xml.matchAll(/(<w:t(?:\s[^>]*)?>)([^<]*)<\/w:t>/g)].map((m) => ({ debut: m.index!, fin: m.index! + m[0].length, ouverture: m[1], texte: desechapper(m[2]) }));
}

export function paragraphesPositionnes(xml: string): Paragraphe[] {
  const r: Paragraphe[] = [];
  let courant: Paragraphe = { texte: "", morceaux: [], ouverture: -1, fermeture: -1 };
  let noeud = 0;
  const clore = () => {
    if (courant.ouverture >= 0 || courant.morceaux.length) r.push(courant);
  };
  for (const m of xml.matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>|<w:p[\s>/]|<\/w:p>/g)) {
    if (m[0].startsWith("<w:t")) {
      const t = desechapper(m[1]);
      courant.morceaux.push({ noeud: noeud++, debut: courant.texte.length, texte: t });
      courant.texte += t;
    } else if (m[0] === "</w:p>") {
      courant.fermeture = m.index! + m[0].length;
      clore();
      courant = { texte: "", morceaux: [], ouverture: -1, fermeture: -1 };
    } else {
      // Un paragraphe s'ouvre (éventuellement dans un autre : zone de texte).
      clore();
      courant = { texte: "", morceaux: [], ouverture: m.index!, fermeture: -1 };
    }
  }
  clore();
  return r;
}

/** Réécrit des balises <w:t> données par leur rang, de la fin vers le début. */
function reecrire(xml: string, changements: Map<number, string>): string {
  const noeuds = noeudsXml(xml);
  let r = xml;
  for (const [rang, texte] of [...changements].sort((a, b) => b[0] - a[0])) {
    const n = noeuds[rang];
    if (!n) continue;
    const ouverture = /xml:space=/.test(n.ouverture) ? n.ouverture : n.ouverture.replace(/^<w:t/, '<w:t xml:space="preserve"');
    r = r.slice(0, n.debut) + `${ouverture}${echapper(texte)}</w:t>` + r.slice(n.fin);
  }
  return r;
}

/**
 * Remplace, dans un paragraphe, le texte compris entre deux positions (égales : une simple insertion).
 * Le texte inséré prend la mise en forme de l'endroit où il tombe. Un paragraphe vide reçoit un run
 * neuf, avec la mise en forme de sa marque de paragraphe.
 */
export function modifierTexte(xml: string, numero: number, debut: number, fin: number, insertion: string): string {
  const p = paragraphesPositionnes(xml)[numero];
  if (!p) return xml;
  if (!p.morceaux.length) {
    if (p.fermeture < 0) return xml;
    const fermeture = p.fermeture - "</w:p>".length;
    const pPr = /<w:pPr>[\s\S]*?<\/w:pPr>/.exec(xml.slice(p.ouverture, fermeture))?.[0] ?? "";
    const rPr = /<w:rPr>[\s\S]*?<\/w:rPr>/.exec(pPr)?.[0] ?? "";
    return xml.slice(0, fermeture) + runTexte(insertion, rPr) + xml.slice(fermeture);
  }
  // Le morceau qui contient le début (une insertion en fin de morceau s'y rattache), et celui de la fin.
  const trouver = (pos: number, pourFin: boolean) => {
    for (let k = 0; k < p.morceaux.length; k++) {
      const x = p.morceaux[k];
      if (pourFin ? pos <= x.debut + x.texte.length : pos < x.debut + x.texte.length || k === p.morceaux.length - 1) return k;
    }
    return p.morceaux.length - 1;
  };
  const ka = debut === fin ? trouver(debut, true) : trouver(debut, false);
  const kb = trouver(fin, true);
  const a = p.morceaux[ka];
  const b = p.morceaux[kb];
  const changements = new Map<number, string>();
  if (ka === kb) {
    changements.set(a.noeud, a.texte.slice(0, debut - a.debut) + insertion + a.texte.slice(fin - a.debut));
  } else {
    changements.set(a.noeud, a.texte.slice(0, debut - a.debut) + insertion);
    for (let k = ka + 1; k < kb; k++) changements.set(p.morceaux[k].noeud, "");
    changements.set(b.noeud, b.texte.slice(fin - b.debut));
  }
  return reecrire(xml, changements);
}

/** Retire des paragraphes entiers (les lignes d'un bloc d'adresse devenu un seul champ). */
export function retirerParagraphes(xml: string, numeros: number[]): string {
  const ps = paragraphesPositionnes(xml);
  let r = xml;
  for (const n of [...numeros].sort((a, b) => b - a)) {
    const p = ps[n];
    if (!p || p.ouverture < 0 || p.fermeture < 0) continue;
    const contenu = xml.slice(p.ouverture, p.fermeture);
    // Un paragraphe qui en contient d'autres (zone de texte) ne se retire pas.
    if ((contenu.match(/<w:p[\s>/]/g) ?? []).length > 1) continue;
    r = r.slice(0, p.ouverture) + r.slice(p.fermeture);
  }
  return r;
}

/** Un modèle dont le document a changé : ses champs relus, ses fichiers à jour. */
export function avecDocument(modele: ModeleWord, document: string): ModeleWord {
  const fichiers = { ...modele.fichiers, "word/document.xml": strToU8(document) };
  return { ...modele, fichiers, document, jetons: jetonsDuXml(document) };
}

/** Le fichier .docx d'un modèle (après modifications), prêt à enregistrer ou à télécharger. */
export const octetsModele = (modele: ModeleWord) => zipSync(modele.fichiers, { level: 6 });

/** Remplace chaque trouvaille par son champ, de la fin du document vers le début (les positions restent justes). */
export function appliquerReconnaissances(xml: string, trouvailles: { champ: string; occurrences: { paragraphe: number; debut: number; fin: number }[]; bloc?: { debut: number; fin: number } }[]): string {
  const operations = trouvailles.flatMap((t) => t.occurrences.map((o) => ({ ...o, champ: t.champ, bloc: t.bloc })));
  operations.sort((a, b) => b.paragraphe - a.paragraphe || b.debut - a.debut);
  let r = xml;
  for (const o of operations) {
    if (o.bloc) {
      const ps = paragraphesPositionnes(r);
      r = modifierTexte(r, o.bloc.debut, 0, ps[o.bloc.debut]?.texte.length ?? 0, `«${o.champ}»`);
      r = retirerParagraphes(r, Array.from({ length: o.bloc.fin - o.bloc.debut }, (_, k) => o.bloc!.debut + 1 + k));
    } else r = modifierTexte(r, o.paragraphe, o.debut, o.fin, `«${o.champ}»`);
  }
  return r;
}
