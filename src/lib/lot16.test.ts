/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §TESTS-LOT16 — Tests du lot 16 : le publipostage (champs, accords, destinataires, filtres) et
 * les fichiers Word (recollage, champs de fusion de Word, assemblage d'une lettre par section).
 *
 * Toutes les personnes et tous les établissements sont inventés.
 */
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { Fiche } from "./annuaire";
import {
  bilan, champsInconnus, composerDestinataires, dateEnLettres, Destinataire, destinatairesIndividuels, destinatairesParCommune, distance, enumerer, filtrer, FILTRES_VIDES, fusionner, jetonsDe, nomFichier,
  ecrireTexteRiche, lireTexteRiche, nomColonne, typographie, OptionsFusion, sansMiseEnForme, segments, suggestion, tableBase, trouverChamp, Zones,
} from "./publipostage";
import { accordFusion, apercuTexte, documentDeFusion, enChampsDeFusion, assembler, ErreurWord, lireModele, modeleIntegre, recoller, remplacerChampsDeFusion, remplir, texteDuXml } from "./word";
import { enTeteSeul } from "./exportWord";

const fiche = (x: Partial<Fiche>): Fiche => ({
  cle: "uai:0280000A", categorie: "ecole", nom: "École élémentaire Les Tilleuls", nature: "École élémentaire", statut: "Public", uai: "0280000A", commune: "Anet", codeCommune: "28004",
  codePostal: "28260", adresse: ["2 rue des Écoles"], telephone: "02 37 00 00 01", courriel: "ce.0280000a@ac-orleans-tours.fr", site: "", lat: null, lon: null, circonscription: "Dreux 2",
  bassin: "Dreux", educationPrioritaire: "", options: [], horaires: [], lienOfficiel: "", responsable: { fonction: "Directrice", civilite: "Madame", nom: "Claire Dubois" }, note: "",
  corrections: {}, recherche: "", ...x,
});

const ecole = fiche({});
const ecoleSansCivilite = fiche({ cle: "uai:0280000B", uai: "0280000B", nom: "École maternelle Le Moulin", nature: "École maternelle", responsable: null, courriel: "" });
const college = fiche({ cle: "uai:0280000C", uai: "0280000C", categorie: "college", nom: "Collège Victor Hugo", nature: "Collège", circonscription: "", responsable: { fonction: "Principal", civilite: "Monsieur", nom: "Paul Petit" } });
const mairieAnet = fiche({ cle: "mairie:1", categorie: "mairie", uai: "", nom: "Mairie d'Anet", nature: "Mairie", circonscription: "", bassin: "", adresse: ["Place de la Mairie"], responsable: { fonction: "Maire", civilite: "Madame", nom: "Jeanne Martin" } });
const ecoleThieulin = fiche({ cle: "uai:0280000D", uai: "0280000D", nom: "École primaire du Thieulin", commune: "Le Thieulin", codeCommune: "28386", codePostal: "28240" });
const mairieThieulin = fiche({ cle: "mairie:2", categorie: "mairie", uai: "", nom: "Mairie du Thieulin", nature: "Mairie", commune: "Le Thieulin", codeCommune: "28386", codePostal: "28240", circonscription: "", bassin: "", responsable: { fonction: "Maire", civilite: "Monsieur", nom: "Luc Bernard" } });
const deleguee = fiche({ cle: "mairie:3", categorie: "mairie", uai: "", nom: "Mairie déléguée de Vérigny", nature: "Mairie déléguée", commune: "Mittainvilliers-Vérigny", codeCommune: "28254", responsable: { fonction: "Maire déléguée", civilite: "Madame", nom: "Anne Roux" } });

const o: OptionsFusion = { maireAuMasculin: false, date: new Date(2026, 11, 3) };
const d = (f: Fiche, etablissements: Fiche[] = f.categorie === "mairie" ? [] : [f]): Destinataire => ({ cle: f.cle, fiche: f, etablissements });

describe("publipostage : champs et accords", () => {
  it("reconnaît les champs malgré casse, accents, espaces insécables, apostrophes courbes et soulignés", () => {
    for (const nom of ["Formule d'appel", "formule d’appel", "FORMULE_D_APPEL", "\u00a0Formule d'appel\u00a0", "formule"]) expect(trouverChamp(nom)).toMatchObject({ nom: "Formule d'appel" });
    expect(trouverChamp("de + commune")).toMatchObject({ nom: "de + commune" });
    expect(trouverChamp("Etablissement")).toMatchObject({ nom: "Établissement" });
    expect(trouverChamp("CIV_MAIRE")).toBeUndefined();
  });

  it("remplit la formule d'appel, la fonction et l'adresse selon la fiche", () => {
    expect(fusionner("«Formule d'appel»,", d(ecole), o)).toBe("Madame la Directrice,");
    expect(fusionner("«Formule d'appel»,", d(college), o)).toBe("Monsieur le Principal,");
    expect(fusionner("<<Formule d'appel>>", d(mairieAnet), o)).toBe("Madame la Maire");
    expect(fusionner("«Formule d'appel» «Fonction»", d(ecoleSansCivilite), o)).toBe("Madame, Monsieur ");
    expect(fusionner("«Adresse postale»", d(ecole), o)).toBe("Madame la Directrice\nÉcole élémentaire Les Tilleuls\n2 rue des Écoles\n28260 ANET");
    expect(fusionner("«Adresse postale»", d(ecoleSansCivilite), o)).toBe("École maternelle Le Moulin\n2 rue des Écoles\n28260 ANET");
    expect(fusionner("la mairie «de + commune»", d(mairieThieulin), o)).toBe("la mairie du Thieulin");
    expect(fusionner("Fait le «Date»", d(ecole), { ...o, date: new Date(2027, 0, 1) })).toBe("Fait le 1er janvier 2027");
  });

  it("applique « Madame le Maire » à toutes les occurrences, mairies déléguées comprises, sans toucher aux autres", () => {
    const m = { ...o, maireAuMasculin: true };
    expect(fusionner("«Formule d'appel», «Adresse postale»", d(mairieAnet), m)).toBe("Madame le Maire, Madame le Maire\nMairie d'Anet\nPlace de la Mairie\n28260 ANET");
    expect(fusionner("«Formule d'appel»", d(deleguee), m)).toBe("Madame le Maire délégué");
    expect(fusionner("«Formule d'appel»", d(ecole), m)).toBe("Madame la Directrice");
    expect(fusionner("«Formule d'appel»", d(mairieThieulin), m)).toBe("Monsieur le Maire");
  });

  it("accorde selon la civilité, et écrit les deux formes si elle est inconnue", () => {
    const t = "Je vous prie d'agréer, «Formule d'appel», l'expression de ma considération «distinguée|distingué». Vous êtes «invitée|invité».";
    expect(fusionner(t, d(ecole), o)).toContain("Vous êtes invitée.");
    expect(fusionner(t, d(college), o)).toContain("Vous êtes invité.");
    expect(fusionner(t, d(ecoleSansCivilite), o)).toContain("Vous êtes invitée ou invité.");
  });

  it("laisse un champ inconnu visible, le propose de corriger, et applique les correspondances", () => {
    expect(fusionner("«CIV_MAIRE» «Formul d'appel»", d(ecole), o)).toBe("«CIV_MAIRE» «Formul d'appel»");
    expect(champsInconnus(["«CIV_MAIRE» et «Formul d'appel», «civ maire»"])).toEqual(["CIV MAIRE", "Formul d'appel"]);
    expect(suggestion("Formul d'appel")?.nom).toBe("Formule d'appel");
    expect(suggestion("Code postale")?.nom).toBe("Code postal");
    expect(suggestion("CIV MAIRE")).toBeUndefined();
    const corr = { "civ maire": "Formule d'appel", "ancien champ": "" };
    expect(fusionner("«CIV_MAIRE»|«ancien champ»|", d(mairieAnet), o, corr)).toBe("Madame la Maire||");
    expect(champsInconnus(["«CIV_MAIRE» «ancien champ»"], corr)).toEqual([]);
    expect(distance("ab", "ba")).toBe(1);
    // Une citation entre guillemets n'est pas un champ ; un champ connu espacé à la française, si.
    expect(fusionner("Le dispositif « école ouverte » et «\u00a0Commune\u00a0».", d(ecole), o)).toBe("Le dispositif « école ouverte » et Anet.");
    expect(champsInconnus(["Le dispositif « école ouverte »."])).toEqual([]);
  });

  it("dresse le bilan : civilités inconnues et champs vides", () => {
    const b = bilan(["«Formule d'appel» «Courriel» «UAI»"], [d(ecole), d(ecoleSansCivilite), d(mairieAnet)], o);
    expect(b.sansCivilite.map((x) => x.cle)).toEqual(["uai:0280000B"]);
    expect(b.vides).toEqual([
      { champ: "Courriel", destinataires: [expect.objectContaining({ cle: "uai:0280000B" })] },
      { champ: "UAI", destinataires: [expect.objectContaining({ cle: "mairie:1" })] },
    ]);
    // Sans champ dépendant du genre, la civilité inconnue n'est pas un souci.
    expect(bilan(["«Établissement»"], [d(ecoleSansCivilite)], o).sansCivilite).toEqual([]);
  });

  it("lit la mise en forme de l'éditeur et l'ôte pour un courriel", () => {
    const n = { gras: false, italique: false, souligne: false };
    expect(segments("Le **12 janvier**, *au plus tard*.")).toEqual([
      { ...n, texte: "Le " },
      { ...n, texte: "12 janvier", gras: true },
      { ...n, texte: ", " },
      { ...n, texte: "au plus tard", italique: true },
      { ...n, texte: "." },
    ]);
    expect(sansMiseEnForme("Le **12 janvier**, *au plus tard*.")).toBe("Le 12 janvier, au plus tard.");
    expect(jetonsDe("«chère|cher»")[0]).toMatchObject({ sorte: "accord", feminin: "chère", masculin: "cher" });
    expect(dateEnLettres(new Date(2026, 11, 3))).toBe("3 décembre 2026");
    expect(enumerer(["A", "B", "C"])).toBe("A, B et C");
    expect(nomFichier("Rentrée 2027 : «EILE»", new Date(2026, 11, 3))).toBe("Courriers - Rentrée 2027 EILE - 3 décembre 2026.docx");
  });
});

describe("publipostage : destinataires", () => {
  it("regroupe les établissements par commune, au maire, avec leur liste", () => {
    const r = destinatairesParCommune([ecoleThieulin, college, ecole, ecoleSansCivilite], [mairieAnet, mairieThieulin, deleguee, ecole]);
    expect(r.destinataires.map((x) => x.fiche.nom)).toEqual(["Mairie d'Anet", "Mairie du Thieulin"]);
    expect(fusionner("«Liste des établissements» («Nombre d'établissements»)", r.destinataires[0], o)).toBe("Collège Victor Hugo, École élémentaire Les Tilleuls et École maternelle Le Moulin (3)");
    expect(fusionner("«Établissements»", r.destinataires[1], o)).toBe("École primaire du Thieulin");
    expect(destinatairesParCommune([fiche({ codeCommune: "28999" })], [mairieAnet]).sansMairie).toHaveLength(1);
  });

  it("compose les destinataires : une mairie cochée en plus rejoint la lettre de sa commune", () => {
    const toutes = [mairieAnet, mairieThieulin, deleguee];
    const r = composerDestinataires([ecole, mairieAnet, deleguee], toutes, true);
    expect(r.destinataires.map((x) => [x.fiche.nom, x.etablissements.length])).toEqual([["Mairie d'Anet", 1], ["Mairie déléguée de Vérigny", 0]]);
    expect(composerDestinataires([ecole, mairieAnet], toutes, false).destinataires).toHaveLength(2);
  });

  it("trie les destinataires par commune puis par nom", () => {
    expect(destinatairesIndividuels([ecoleThieulin, ecoleSansCivilite, ecole]).map((x) => x.fiche.nom)).toEqual(["École élémentaire Les Tilleuls", "École maternelle Le Moulin", "École primaire du Thieulin"]);
  });

  it("filtre par catégorie, circonscription, secteur, statut, nature et recherche", () => {
    const zones: Zones = {
      secteurs: new Map([["28004", [{ cle: "0280000C", libelle: "Collège Victor Hugo", court: "Victor Hugo" }]]]),
      circonscriptions: new Map([["28004", [{ cle: "Dreux 2", libelle: "Dreux 2", court: "Dreux 2" }]]]),
      bassins: new Map(),
    };
    const toutes = [ecole, ecoleSansCivilite, ecoleThieulin, college, mairieAnet, mairieThieulin, fiche({ cle: "uai:0280000E", statut: "Privé", nom: "École Sainte-Marie" })];
    expect(filtrer(toutes, { ...FILTRES_VIDES, categorie: "ecole", nature: "École maternelle" }, zones)).toEqual([ecoleSansCivilite]);
    expect(filtrer(toutes, { ...FILTRES_VIDES, categorie: "ecole", statut: "Privé" }, zones).map((x) => x.nom)).toEqual(["École Sainte-Marie"]);
    // Les mairies prennent la circonscription de leur commune, déduite des écoles.
    expect(filtrer(toutes, { ...FILTRES_VIDES, categorie: "mairie", circonscription: "Dreux 2" }, zones)).toEqual([mairieAnet]);
    expect(filtrer(toutes, { ...FILTRES_VIDES, categorie: "mairie", secteur: "0280000C" }, zones)).toEqual([mairieAnet]);
    expect(filtrer(toutes, { ...FILTRES_VIDES, categorie: "ecole", recherche: "thieulin" }, zones)).toEqual([ecoleThieulin]);
  });
});

// ---------------------------------------------------------------------------
// Word

const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:w14="http://schemas.microsoft.com/office/word/2010/wordml"';
const sect = '<w:sectPr><w:headerReference w:type="first" r:id="rId8"/><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="567" w:footer="567" w:gutter="0"/><w:titlePg/></w:sectPr>';
const docx = (corps: string, extra: Record<string, string> = {}) =>
  zipSync({
    "[Content_Types].xml": strToU8("<Types/>"),
    "word/document.xml": strToU8(`<?xml version="1.0"?><w:document ${W}><w:body>${corps}${sect}</w:body></w:document>`),
    ...Object.fromEntries(Object.entries(extra).map(([k, v]) => [k, strToU8(v)])),
  });

describe("Word : lecture et remplissage", () => {
  it("recolle un champ éparpillé par Word sur plusieurs morceaux, en gardant la mise en forme du premier", () => {
    const xml = '<w:p><w:r><w:rPr><w:b/></w:rPr><w:t>Bonjour «</w:t></w:r><w:proofErr w:type="spellStart"/><w:r><w:t>Formule</w:t></w:r><w:r><w:t xml:space="preserve"> d\'appel</w:t></w:r><w:r><w:t>», et «Commune».</w:t></w:r></w:p>';
    const r = recoller(xml);
    expect(texteDuXml(r)).toEqual(["Bonjour «Formule d'appel», et «Commune»."]);
    expect(r).toContain('<w:rPr><w:b/></w:rPr><w:t xml:space="preserve">Bonjour «Formule d&apos;appel»</w:t>'.replace("&apos;", "'"));
    // Deux paragraphes ne se recollent jamais ensemble.
    expect(recoller("<w:p><w:r><w:t>«Nom</w:t></w:r></w:p><w:p><w:r><w:t>»</w:t></w:r></w:p>")).toBe("<w:p><w:r><w:t>«Nom</w:t></w:r></w:p><w:p><w:r><w:t>»</w:t></w:r></w:p>");
  });

  it("transforme les champs de fusion de Word (simples et complexes) en texte, sans toucher aux numéros de page", () => {
    const simple = '<w:p><w:fldSimple w:instr=" MERGEFIELD Civ_Maire "><w:r><w:rPr><w:i/></w:rPr><w:t>«Civ_Maire»</w:t></w:r></w:fldSimple></w:p>';
    expect(remplacerChampsDeFusion(simple)).toBe('<w:p><w:r><w:rPr><w:i/></w:rPr><w:t xml:space="preserve">«Civ_Maire»</w:t></w:r></w:p>');
    const complexe =
      '<w:p><w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText xml:space="preserve"> MERGEFIELD "Nom école" </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:t>«Nom école»</w:t></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r>' +
      '<w:r><w:t xml:space="preserve"> page </w:t></w:r><w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText>PAGE</w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:t>1</w:t></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r></w:p>';
    const r = remplacerChampsDeFusion(complexe);
    expect(texteDuXml(r)).toEqual(["«Nom école» page 1"]);
    expect(r).toContain("<w:instrText>PAGE</w:instrText>");
    expect(r).not.toContain("MERGEFIELD");
  });

  it("remplit les champs, et écrit une adresse sur plusieurs lignes dans le même paragraphe", () => {
    const r = remplir('<w:p><w:r><w:t>«Adresse postale»</w:t></w:r></w:p>', () => "Madame la Directrice\nÉcole & Co\n28260 ANET");
    expect(r).toBe('<w:p><w:r><w:t xml:space="preserve">Madame la Directrice</w:t><w:br/><w:t xml:space="preserve">École &amp; Co</w:t><w:br/><w:t xml:space="preserve">28260 ANET</w:t></w:r></w:p>');
  });

  it("refuse clairement un .doc, un PDF ou un fichier quelconque", () => {
    expect(() => lireModele(new Uint8Array([0xd0, 0xcf, 0x11, 0xe0]))).toThrow(/Word 97-2003/);
    expect(() => lireModele(strToU8("%PDF-1.4"))).toThrow(/PDF/);
    expect(() => lireModele(strToU8("bonjour"))).toThrow(ErreurWord);
  });

  it("repère les champs du corps et ceux, non remplaçables, de l'en-tête ; signale un ancien publipostage", () => {
    const m = lireModele(
      docx('<w:p><w:r><w:t>«Formule d\'appel»,</w:t></w:r></w:p>', {
        "word/header1.xml": `<w:hdr ${W}><w:p><w:r><w:t>«Commune»</w:t></w:r></w:p></w:hdr>`,
        "word/settings.xml": `<w:settings ${W}><w:mailMerge><w:mainDocumentType w:val="formLetters"/><w:dataSource r:id="rId1"/></w:mailMerge><w:zoom/></w:settings>`,
        "word/_rels/settings.xml.rels": '<Relationships><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/mailMergeSource" Target="file:///X:/base.xlsx" TargetMode="External"/></Relationships>',
      }),
    );
    expect(m.jetons).toEqual(["«Formule d'appel»"]);
    expect(m.jetonsEnTete).toEqual(["«Commune»"]);
    expect(m.publipostageWord).toBe(true);
  });
});

describe("Word : assemblage", () => {
  const modele = lireModele(
    docx(
      '<w:p w14:paraId="1A2B3C4D"><w:bookmarkStart w:id="0" w:name="_GoBack"/><w:r><w:t>«Formule d\'appel»,</w:t></w:r><w:bookmarkEnd w:id="0"/></w:p>' +
        '<w:p><w:r><w:drawing><wp:inline><wp:docPr id="7" name="Logo"/></wp:inline></w:drawing></w:r><w:r><w:t>Vous êtes «invitée|invité».</w:t></w:r></w:p>',
      {
        "word/footer1.xml": `<w:ftr ${W}><w:p><w:r><w:instrText> NUMPAGES </w:instrText></w:r></w:p></w:ftr>`,
        "word/settings.xml": `<w:settings ${W}><w:mailMerge><w:dataSource r:id="rId1"/></w:mailMerge></w:settings>`,
      },
    ),
  );
  const dests = [d(ecole), d(college), d(ecoleSansCivilite)];
  const sortie = unzipSync(assembler(modele, dests.map((x) => (j: string) => fusionner(j, x, o))));
  const xml = strFromU8(sortie["word/document.xml"]);

  it("produit une lettre par destinataire, chacune dans sa section", () => {
    expect(texteDuXml(xml).filter((p) => p.trim())).toEqual([
      "Madame la Directrice,", "Vous êtes invitée.",
      "Monsieur le Principal,", "Vous êtes invité.",
      "Madame, Monsieur,", "Vous êtes invitée ou invité.",
    ]);
    // Trois sections : deux fins de lettre, et la mise en page finale ; toutes gardent l'en-tête de première page.
    expect(xml.match(/<w:sectPr>/g)).toHaveLength(3);
    expect(xml.match(/<w:headerReference w:type="first" r:id="rId8"\/>/g)).toHaveLength(3);
    expect(xml.match(/<w:pgNumType w:start="1"\/>/g)).toHaveLength(3);
  });

  it("garde des identifiants uniques et retire la source de données de Word", () => {
    expect([...xml.matchAll(/wp:docPr id="(\d+)"/g)].map((m) => m[1])).toEqual(["1", "2", "3"]);
    expect(xml).not.toMatch(/bookmarkStart|paraId/);
    expect(strFromU8(sortie["word/settings.xml"])).not.toContain("mailMerge");
    expect(strFromU8(sortie["word/footer1.xml"])).toContain("SECTIONPAGES");
  });

  it("donne un aperçu en texte d'une lettre", () => {
    expect(apercuTexte(modele, (j) => fusionner(j, d(college), o)).filter(Boolean)).toEqual(["Monsieur le Principal,", "Vous êtes invité."]);
  });

  it("met en page un courrier rédigé dans l'outil, et le remplit comme un modèle Word", () => {
    const m = modeleIntegre({ expediteur: "Direction des services départementaux\nDivision de la prospective et des moyens", lieu: "Chartres", objet: "Rentrée «Commune»", texte: "«Formule d'appel»,\n\nJe vous informe du **12 janvier**.", signature: "Le chef de division" });
    expect(m.jetons).toEqual(["«Date»", "«Adresse postale»", "«Commune»", "«Formule d'appel»"]);
    const x = strFromU8(unzipSync(assembler(m, [(j: string) => fusionner(j, d(mairieThieulin), o)]))["word/document.xml"]);
    const t = texteDuXml(x);
    expect(t).toContain("Chartres, le 3 décembre 2026");
    expect(t).toContain("Objet\u00a0: Rentrée Le Thieulin");
    expect(t).toContain("Monsieur le Maire,");
    expect(t).toContain("Monsieur le Maire\nMairie du Thieulin\n2 rue des Écoles\n28240 LE THIEULIN");
    expect(x).toContain("<w:b/></w:rPr><w:t xml:space=\"preserve\">12 janvier</w:t>");
  });
  it("0.48.0 : prend l'en-tête du papier de la division, image comprise, pour chaque lettre", () => {
    const png = { octets: new Uint8Array([137, 80, 78, 71, 1, 2, 3]), type: "image/png" };
    const enTete = enTeteSeul(
      { service: "Division de la Prospective\net des Moyens", suivi: ["Bureau du 1er degré", "Affaire suivie par :", "Alice MARTIN"], date: "Chartres, le «Date»", blocMarque: { piece: 9, largeur: 3.9, largeurPx: 400, hauteurPx: 300 }, mention: "Direction des services\ndépartementaux", adresse: ["«Adresse postale»"] },
      png,
      2,
    );
    const m = modeleIntegre({ expediteur: "Ancien expéditeur", lieu: "Chartres", objet: "Rentrée", texte: "«Formule d'appel»,", signature: "", enTete });
    expect(m.jetons).toEqual(["«Date»", "«Adresse postale»", "«Formule d'appel»"]);
    const z = unzipSync(assembler(m, [(j: string) => fusionner(j, d(mairieThieulin), o), (j: string) => fusionner(j, d(ecole), o)]));
    const x = strFromU8(z["word/document.xml"]);
    const t = texteDuXml(x);
    expect(t).not.toContain("Ancien expéditeur");
    expect(t).toContain("Chartres, le 3 décembre 2026");
    expect(t).toContain("Affaire suivie par :");
    expect(t.join("\n")).toContain("Mairie du Thieulin\n2 rue des Écoles");
    expect(x.match(/<w:tbl>/g)).toHaveLength(2);
    expect([...x.matchAll(/wp:docPr id="(\d+)"/g)].map((r) => r[1])).toEqual(["1", "2"]);
    expect(z["word/media/image1.png"]).toEqual(png.octets);
    expect(strFromU8(z["word/_rels/document.xml.rels"])).toContain('Id="rIdImg1"');
    expect(strFromU8(z["[Content_Types].xml"])).toContain('Extension="png"');
  });
});

describe("format du texte rédigé dans l'outil", () => {
  it("lit et réécrit à l'identique : marques imbriquées, puces, protections, champs", () => {
    const t = [
      "«Formule d'appel»,",
      "Un ***mot*** __souligné et **gras**__, un astérisque \\* et un tiret bas \\_\\_ protégés.",
      "- première pièce : le *formulaire*",
      "- «Liste des établissements»",
      "\\- pas une puce",
      "«CIV_MAIRE» et «chère|cher».",
    ].join("\n");
    const l = lireTexteRiche(t);
    expect(l.map((x) => x.puce)).toEqual([false, false, true, true, false, false]);
    expect(l[1].segments.map((x) => x.texte).join("")).toBe("Un mot souligné et gras, un astérisque * et un tiret bas __ protégés.");
    expect(l[4].segments[0].texte).toBe("- pas une puce");
    expect(l[5].segments[0].texte).toBe("«CIV_MAIRE» et «chère|cher».");
    expect(lireTexteRiche(ecrireTexteRiche(l))).toEqual(l);
    expect(sansMiseEnForme("- un *mot*\nLe \\*")).toBe("- un mot\nLe *");
    expect(typographie("Objet : « école ouverte » ; «Commune» ?")).toBe("Objet\u00a0: «\u00a0école ouverte\u00a0»\u00a0; «Commune»\u00a0?");
  });
});

describe("Word : le publipostage à l'ancienne", () => {
  it("nomme les colonnes comme Word les aime, et l'outil les relit", () => {
    expect(nomColonne("Formule d'appel")).toBe("Formule_d_appel");
    expect(nomColonne("Établissement")).toBe("Etablissement");
    expect(nomColonne("de + commune")).toBe("De_commune");
    for (const c of ["Formule_d_appel", "Etablissement", "De_commune", "Nombre_d_etablissements", "Liste_des_etablissements", "Code_postal", "Civilite", "Telephone"]) expect(trouverChamp(c)).toBeTruthy();
  });

  it("produit la base Excel : une colonne par champ, une ligne par destinataire", () => {
    const b = tableBase([d(ecole), d(ecoleSansCivilite)], o);
    expect(b.colonnes.slice(0, 5)).toEqual(["Formule_d_appel", "Formule_de_politesse", "Civilite", "Nom", "Fonction"]);
    expect(b.lignes[0].filter((_, i) => i !== 1).slice(0, 4)).toEqual(["Madame la Directrice", "Madame", "Claire Dubois", "Directrice"]);
    expect(b.lignes[1][0]).toBe("Madame, Monsieur");
  });

  it("change les champs en vrais champs de fusion, et les accords en champs conditionnels", () => {
    const rPr = "<w:rPr><w:b/></w:rPr>";
    const r = enChampsDeFusion(`<w:p><w:r>${rPr}<w:t xml:space="preserve">Vous êtes «invitée|invité», «Formule d'appel» « citée » «ANCIEN»</w:t></w:r></w:p>`);
    expect(r.inconnus).toEqual(["ANCIEN"]);
    expect(r.xml).toContain(" MERGEFIELD Formule_d_appel \\* MERGEFORMAT ");
    expect(r.xml).toContain(`<w:r>${rPr}<w:t xml:space="preserve">«Formule_d_appel»</w:t></w:r>`);
    expect(r.xml).toContain(" = &quot;Madame&quot; &quot;invitée&quot; ");
    expect(r.xml).toContain(" = &quot;Monsieur&quot; &quot;invité&quot; &quot;invitée ou invité&quot; ");
    expect(texteDuXml(r.xml).join("")).toBe("Vous êtes invitée, «Formule_d_appel» « citée » «ANCIEN»");
    // Les débuts et fins de champs s'équilibrent.
    expect(r.xml.match(/fldCharType="begin"/g)?.length).toBe(r.xml.match(/fldCharType="end"/g)?.length);
    expect(accordFusion("", 'dit "a"', "b")).toContain("&quot;dit \\&quot;a\\&quot;&quot;");
  });

  it("fait un document principal à partir du courrier de l'éditeur, en-tête compris", () => {
    const m = lireModele(docx('<w:p><w:r><w:t>«Formule d\'appel»</w:t></w:r></w:p>', { "word/header1.xml": `<w:hdr ${W}><w:p><w:r><w:t>«Commune»</w:t></w:r></w:p></w:hdr>`, "word/settings.xml": `<w:settings ${W}><w:mailMerge><w:dataSource r:id="rId1"/></w:mailMerge></w:settings>` }));
    const f = unzipSync(documentDeFusion(m).octets);
    expect(strFromU8(f["word/document.xml"])).toContain("MERGEFIELD Formule_d_appel");
    expect(strFromU8(f["word/header1.xml"])).toContain("MERGEFIELD Commune");
    expect(strFromU8(f["word/settings.xml"])).not.toContain("mailMerge");
  });
});

describe("l'éditeur : conversion du format rangé", () => {
  it("passe du texte au document de l'éditeur et retour, sans rien perdre", async () => {
    const { versDocument, versTexte } = await import("../components/EditeurCourrier");
    const t = "«Formule d'appel»,\n\nUn **mot «Commune»** et *«chère|cher»*.\n- une puce\n- une autre « citée »\nFin.";
    const doc = versDocument(t);
    expect(doc.content?.map((n) => n.type)).toEqual(["paragraph", "paragraph", "paragraph", "bulletList", "paragraph"]);
    expect(JSON.stringify(doc)).toContain('"type":"champ","attrs":{"jeton":"Commune"},"marks":[{"type":"bold"}]');
    expect(JSON.stringify(doc)).not.toContain('"jeton":" citée "');
    expect(versTexte(doc)).toBe(t);
    // L'objet : une seule ligne.
    expect(versDocument("a\nb", true).content).toHaveLength(1);
  });

  it("propose les champs à mesure qu'on tape, ignore les citations, reconnaît un accord", async () => {
    const { propositions } = await import("../components/EditeurCourrier");
    const noms = (q: string) => propositions(q).map((p) => (p.sorte === "champ" ? p.champ.nom : p.sorte));
    expect(noms("comm").slice(0, 2)).toEqual(["Commune", "de + commune"]);
    expect(noms("form")[0]).toBe("Formule d'appel");
    expect(noms(" école")).toEqual([]);
    expect(propositions("chère|cher")).toEqual([{ sorte: "accord", feminin: "chère", masculin: "cher" }]);
    expect(noms("").length).toBeGreaterThan(15);
  });
});

// ---------------------------------------------------------------------------
// Version 0.18.1

import { appliquerReconnaissances, modifierTexte, paragraphesPositionnes, retirerParagraphes } from "./word";
import { reconnaitre, remplacerDansTexte } from "./reconnaissance";
import { derniersMots, ressemblance, suggerer, ContexteSuggestion } from "./suggestions";
import { formuleDePolitesse } from "./publipostage";

describe("0.18.1 : modifier un modèle Word à un endroit précis", () => {
  const xml = '<w:body><w:p><w:r><w:rPr><w:b/></w:rPr><w:t>Bonjour </w:t></w:r><w:r><w:t xml:space="preserve">la directrice</w:t></w:r></w:p><w:p><w:pPr><w:rPr><w:sz w:val="18"/></w:rPr></w:pPr></w:p><w:p><w:r><w:t>Ligne 3</w:t></w:r></w:p></w:body>';
  it("donne le texte des paragraphes et la place de chaque morceau", () => {
    const ps = paragraphesPositionnes(xml);
    expect(ps.map((p) => p.texte)).toEqual(["Bonjour la directrice", "", "Ligne 3"]);
    expect(ps[0].morceaux.map((m) => [m.noeud, m.debut])).toEqual([[0, 0], [1, 8]]);
  });
  it("insère à un endroit, remplace une sélection à cheval sur deux morceaux, remplit un paragraphe vide", () => {
    expect(texteDuXml(modifierTexte(xml, 0, 8, 8, "«Formule d'appel» "))[0]).toBe("Bonjour «Formule d'appel» la directrice");
    const r = modifierTexte(xml, 0, 4, 11, "«X»");
    expect(texteDuXml(r)[0]).toBe("Bonj«X»directrice");
    expect(r).toContain('<w:rPr><w:b/></w:rPr><w:t xml:space="preserve">Bonj«X»</w:t>');
    const vide = modifierTexte(xml, 1, 0, 0, "«Date»");
    expect(vide).toContain('<w:r><w:rPr><w:sz w:val="18"/></w:rPr><w:t xml:space="preserve">«Date»</w:t></w:r></w:p>');
    expect(texteDuXml(retirerParagraphes(xml, [1, 2]))).toEqual(["Bonjour la directrice"]);
  });
});

describe("0.18.1 : transformer une vraie lettre en modèle", () => {
  const lettre = [
    "Chartres, le 2 décembre 2026",
    "Madame la Directrice",
    "École élémentaire Les Tilleuls",
    "2 rue des Écoles",
    "28260 ANET",
    "",
    "Objet : rentrée à Anet, le 3 décembre 2026",
    "Madame la Directrice,",
    "L'École élémentaire Les Tilleuls (UAI 0280000A) accueillera la mairie d'Anet et la planète entière.",
    "Je vous prie d'agréer, Madame la Directrice, l'expression de mes salutations distinguées.",
  ];
  const r = reconnaitre(lettre, [ecole, mairieAnet]);
  const resume = r.map((x) => [x.champ, x.valeur, x.occurrences.length, x.parDefaut]);
  it("repère le bloc d'adresse, les formules, les noms, l'UAI et les dates (seule celle de la lettre est cochée), sans prendre notre ville pour celle du destinataire", () => {
    expect(reconnaitre(["Anet, le 1er mars 2027"], [mairieAnet]).map((x) => x.champ)).toEqual(["Date"]);
    expect(resume).toEqual([
      ["Date", "2 décembre 2026", 1, true],
      ["Adresse postale", "Madame la Directrice / École élémentaire Les Tilleuls / 2 rue des Écoles / 28260 ANET", 1, true],
      ["Commune", "Anet", 1, true],
      ["Date", "3 décembre 2026", 1, false],
      ["Formule d'appel", "Madame la Directrice", 1, true],
      ["Établissement", "École élémentaire Les Tilleuls", 1, true],
      ["UAI", "0280000A", 1, true],
      ["de + commune", "d'Anet", 1, true],
      ["Formule de politesse", "Je vous prie d'agréer, Madame la Directrice, l'expression de mes salutations distinguées.", 1, true],
    ]);
  });
  it("transforme la lettre en modèle d'un seul geste", () => {
    const doc = lettre.map((l) => `<w:p><w:r><w:t xml:space="preserve">${l}</w:t></w:r></w:p>`).join("");
    const t = texteDuXml(appliquerReconnaissances(doc, r));
    expect(t).toEqual([
      "Chartres, le «Date»",
      "«Adresse postale»",
      "",
      "Objet : rentrée à «Commune», le «Date»",
      "«Formule d'appel»,",
      "L'«Établissement» (UAI «UAI») accueillera la mairie «de + commune» et la planète entière.",
      "«Formule de politesse»",
    ]);
  });
});

describe("0.18.1 : les valeurs écrites en toutes lettres dans l'éditeur", () => {
  it("les propose, sans jamais toucher un champ déjà posé, et les remplace", () => {
    const t = "«Formule d'appel»,\nL'**École élémentaire Les Tilleuls** recevra Madame la Directrice.";
    const r = reconnaitre(t.split("\n"), [ecole]);
    expect(r.map((x) => x.champ)).toEqual(["Établissement", "Formule d'appel"]);
    expect(remplacerDansTexte(t, r)).toBe("«Formule d'appel»,\nL'**«Établissement»** recevra «Formule d'appel».");
  });
});

describe("0.18.1 : suggestions selon le contexte", () => {
  const ctx = (x: Partial<ContexteSuggestion>): ContexteSuggestion => ({ avant: "", zone: "corps", debutDeLettre: false, categories: ["ecole"], parCommune: false, courant: "", modeles: [], usage: {}, ...x });
  const premier = (x: Partial<ContexteSuggestion>) => suggerer(ctx(x))[0];
  it("lit la place et les mots qui précèdent", () => {
    expect(premier({ debutDeLettre: true })).toMatchObject({ champ: { nom: "Formule d'appel" }, raison: "en tête de lettre" });
    expect(premier({ avant: "Je vous prie d'agréer, " }).champ.nom).toBe("Formule d'appel");
    expect(premier({ avant: "dans les établissements suivants : ", parCommune: true }).champ.nom).toBe("Liste des établissements");
    expect(premier({ avant: "les élèves de la commune de " }).champ.nom).toBe("Commune");
    expect(premier({ avant: "la direction de l'école " }).champ.nom).toBe("Établissement");
    expect(derniersMots("la «Commune» de l'école", 3)).toBe("de l ecole");
  });
  it("apprend des modèles de l'équipe, et favorise ceux qui ressemblent au courrier", () => {
    const modeles = [{ titre: "Effectifs", texte: "Merci de vérifier le tableau pour «UAI» avant vendredi." }];
    expect(premier({ avant: "le tableau pour ", modeles })).toMatchObject({ champ: { nom: "UAI" }, raison: "suit souvent « tableau pour » dans les modèles de l'équipe" });
    expect(ressemblance("Effectifs : vérifier le tableau", "Effectifs vérifier tableau UAI")).toBeGreaterThan(0.3);
    expect(premier({ avant: "Bonjour ", courant: "Effectifs : merci de vérifier le tableau", modeles }).champ.nom).toBe("UAI");
  });
  it("écarte la liste des établissements hors courrier par commune, et retient les habitudes", () => {
    const s = suggerer(ctx({}));
    expect(s.findIndex((x) => x.champ.nom === "Établissements")).toBeGreaterThan(s.length - 4);
    expect(premier({ usage: { Commune: 12 } })).toMatchObject({ champ: { nom: "Commune" }, raison: "souvent employé par vous" });
  });
  it("accorde la formule de politesse au destinataire", () => {
    expect(formuleDePolitesse(d(mairieAnet), o)).toBe("Je vous prie d'agréer, Madame la Maire, l'expression de ma considération distinguée.");
    expect(formuleDePolitesse(d(college), o)).toBe("Je vous prie d'agréer, Monsieur le Principal, l'expression de mes salutations distinguées.");
  });
});
