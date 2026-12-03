/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §TESTS-LOT11 — Tests du lot 11 : tableaux de congés, calendrier, reprise du fichier Excel.
 */
import { strToU8, zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { Conge, Fermeture, Indisponibilite } from "../donnees/modele";
import { Agent } from "./agents";
import {
  absencesDuJour, actionsConges, decompte, ensembleConges, jourDe, jourFerme, joursDeLaPeriode, peutPoserPour, peutValider, periodesSuggerees, presence, quantite, sousLeSeuil,
  texteAbsence, texteCreneaux, texteDates,
} from "./conges";
import { calendrierIcs, congesVersIcs, echapper, plier } from "./ics";
import { lireClasseurConges, rapprocher, valideurDe } from "../technique/importConges";

const agent = (id: number, p: Partial<Agent> = {}): Agent => ({
  id, email: `a${id}@x.fr`, prenom: `P${id}`, nom: `N${id}`, role: "Agent", bureaux: ["2D"], actif: true, administrateur: false, genre: "", anniversaire: "", parametres: "", poste: "", horsOrganigramme: false, ...p,
});
const J = (a: number, m: number, j: number) => jourDe(a, m - 1, j);
let n = 0;
const conge = (a: number, jour: number, moment = "Matin"): Conge => ({ id: ++n, agent: a, jour, moment });
const journee = (a: number, jour: number) => [conge(a, jour, "Matin"), conge(a, jour, "Après-midi")];
const NOEL = { debut: J(2026, 12, 21), fin: J(2027, 1, 1) };

describe("tableau de congés", () => {
  it("couvre les jours ouvrés, fériés compris (ils sont grisés)", () => {
    const jours = joursDeLaPeriode(NOEL);
    expect(jours.length).toBe(10);
    expect(jourFerme(J(2026, 12, 25), [])).toBe("Noël");
    expect(jourFerme(J(2027, 1, 1), [])).toBe("Jour de l'an");
    expect(jourFerme(J(2027, 5, 6), [])).toBe("Ascension");
    expect(jourFerme(J(2027, 5, 7), [{ id: 1, jour: J(2027, 5, 7), libelle: "Pont" }])).toBe("Pont");
  });

  it("écrit le décompte comme le fichier Excel", () => {
    expect(quantite(0)).toBe("0 jour");
    expect(quantite(1)).toBe("une demi-journée");
    expect(quantite(9)).toBe("4 jours et une demi-journée");
    const jours = joursDeLaPeriode(NOEL);
    // Du lundi 21 après-midi au jeudi 24 : 3 jours et demi.
    const poses = ensembleConges([conge(1, J(2026, 12, 21), "Après-midi"), ...[22, 23, 24].flatMap((j) => journee(1, J(2026, 12, j)))]);
    expect(decompte(1, jours, poses, [], []).phrase).toBe("3 jours et une demi-journée à poser, du lundi 21 décembre après-midi au jeudi 24 décembre");
    // Noël (férié) ne coupe pas la période ; changement de mois et d'année.
    const p2 = ensembleConges([24, 28, 29, 30, 31].flatMap((j) => journee(2, J(2026, 12, j))));
    expect(decompte(2, jours, p2, [], []).phrase).toBe("5 jours à poser, du jeudi 24 au jeudi 31 décembre");
    const p3 = ensembleConges([...journee(3, J(2026, 12, 21)), ...journee(3, J(2026, 12, 22)), conge(3, J(2026, 12, 31))]);
    expect(decompte(3, jours, p3, [], []).phrase).toBe("2 jours et une demi-journée à poser, du lundi 21 au mardi 22 décembre et le jeudi 31 décembre matin");
    expect(decompte(4, jours, p3, [], []).phrase).toBe("Aucun congé posé");
    const indispo: Indisponibilite[] = [{ id: 1, agent: 4, debut: J(2026, 11, 1), fin: null }];
    expect(decompte(4, jours, p3, [], indispo)).toMatchObject({ phrase: "Indisponibilité longue", indisponible: true });
  });

  it("compte les présents et signale la permanence non assurée", () => {
    const agents = [agent(1), agent(2), agent(3), agent(4, { actif: false })];
    const j = J(2026, 12, 29);
    const poses = ensembleConges([...journee(1, j), conge(2, j, "Matin")]);
    const matin = presence(j, "Matin", agents, poses, [], []);
    expect([matin.concernes, matin.presents, matin.absents.map((a) => a.id)]).toEqual([3, 1, [1, 2]]);
    const apm = presence(j, "Après-midi", agents, poses, [], []);
    expect(apm.presents).toBe(2);
    expect(sousLeSeuil([matin, apm], 2)).toEqual([matin]);
    expect(presence(J(2026, 12, 25), "Matin", agents, poses, [], []).ferme).toBe("Noël");
    // Une indisponibilité ne compte ni dans les présents ni dans les concernés.
    const p = presence(j, "Après-midi", agents, poses, [], [{ id: 1, agent: 3, debut: j, fin: j }]);
    expect([p.concernes, p.presents]).toEqual([2, 1]);
    expect(texteCreneaux([{ jour: j, moment: "Matin" }, { jour: j, moment: "Après-midi" }, { jour: j + 86400, moment: "Matin" }])).toEqual(["le mardi 29 décembre", "le mercredi 30 décembre matin"]);
  });

  it("n'écrit que ce qui change, et jamais sur une case grisée", () => {
    const existants = [conge(1, J(2026, 12, 21))];
    const cibles = [
      { agent: 1, jour: J(2026, 12, 21), moment: "Matin" },
      { agent: 1, jour: J(2026, 12, 21), moment: "Après-midi" },
      { agent: 1, jour: J(2026, 12, 21), moment: "Après-midi" },
      { agent: 1, jour: J(2026, 12, 25), moment: "Matin" },
    ];
    const a = actionsConges(cibles, true, existants, [], [], 0);
    expect(a).toEqual([["AddRecord", "Conges", null, { Agent: 1, Jour: J(2026, 12, 21), Moment: "Après-midi", PoseLe: 0 }]]);
    expect(actionsConges(cibles, false, existants, [], [], 0)).toEqual([["RemoveRecord", "Conges", existants[0].id]]);
    const fermetures: Fermeture[] = [{ id: 1, jour: J(2026, 12, 21), libelle: "Fermeture" }];
    expect(actionsConges(cibles, true, [], fermetures, [], 0)).toEqual([]);
  });

  it("propose les vacances scolaires, du premier au dernier jour ouvré", () => {
    const s = periodesSuggerees(J(2026, 12, 3), []);
    // Lot 13 : les suggestions portent aussi l'année scolaire.
    expect(s[0]).toEqual({ titre: "Congés de Noël 2026", debut: J(2026, 12, 21), fin: J(2027, 1, 1), annee: "2026-2027" });
    expect(s[1]).toEqual({ titre: "Congés d'hiver 2027", debut: J(2027, 2, 22), fin: J(2027, 3, 5), annee: "2026-2027" });
    expect(periodesSuggerees(J(2026, 12, 3), [{ id: 1, titre: "x", debut: J(2026, 12, 21), fin: J(2027, 1, 1), seuil: 0, statut: "Ouverte", valideePar: "", valideeLe: null, creePar: "" }])[0].titre).toBe("Congés d'hiver 2027");
    expect(texteDates(J(2026, 12, 21), J(2027, 1, 1))).toBe("du 21 décembre 2026 au 1er janvier 2027");
    expect(texteDates(J(2027, 2, 22), J(2027, 2, 26))).toBe("du 22 au 26 février 2027");
    expect(texteDates(J(2027, 2, 22), J(2027, 3, 5))).toBe("du 22 février au 5 mars 2027");
  });

  it("réserve la validation au chef de division, et la pose pour autrui à l'encadrement", () => {
    const chef = agent(1, { role: "Chef de division", bureaux: ["Division"] });
    const cheffe = agent(2, { role: "Cheffe de bureau", bureaux: ["2D"] });
    const a3 = agent(3, { bureaux: ["2D"] });
    const a4 = agent(4, { bureaux: ["1D"] });
    const admin = agent(5, { administrateur: true });
    const tous = [chef, cheffe, a3, a4, admin];
    expect(peutValider(chef, tous)).toBe(true);
    expect(peutValider(admin, tous)).toBe(false);
    expect(peutValider(admin, [admin, a3])).toBe(true);
    expect(peutValider(cheffe, tous)).toBe(false);
    expect(peutPoserPour(a3, a3, tous)).toBe(true);
    expect(peutPoserPour(a3, a4, tous)).toBe(false);
    expect(peutPoserPour(cheffe, a3, tous)).toBe(true);
    expect(peutPoserPour(cheffe, a4, tous)).toBe(false);
    expect(peutPoserPour(chef, a4, tous)).toBe(true);
  });
});

describe("calendrier", () => {
  it("dit « absent » sans jamais donner le motif", () => {
    const f = agent(1, { prenom: "Hélène", genre: "Féminin" });
    const m = agent(2, { prenom: "Marc", genre: "Masculin" });
    const c = agent(3, { prenom: "Claude" });
    const j = J(2026, 12, 29);
    const abs = absencesDuJour(j, [f, m, c], ensembleConges([...journee(1, j), conge(2, j, "Matin")]), [{ id: 1, agent: 3, debut: j, fin: null }]);
    expect(abs.map(texteAbsence)).toEqual(["Absence de Claude", "Hélène absente", "Marc absent le matin"]);
    expect(absencesDuJour(J(2026, 12, 26), [f], ensembleConges(journee(1, J(2026, 12, 26))), [])).toEqual([]);
  });

  it("produit des fichiers .ics conformes", () => {
    expect(echapper("a, b; c\\d\nsuite")).toBe("a\\, b\\; c\\\\d\\nsuite");
    const longue = `SUMMARY:${"é".repeat(60)}`;
    expect(plier(longue).split("\r\n").every((l) => new TextEncoder().encode(l).length <= 75)).toBe(true);
    const ics = calendrierIcs(
      [
        { uid: "a@x", titre: "Réunion, division", jour: J(2026, 12, 4), heureDebut: "09:30", heureFin: "11:00", lieu: "Salle 204" },
        { uid: "b@x", titre: "Formation", jour: J(2026, 12, 10), jourFin: J(2026, 12, 11) },
      ],
      "Pilotage DPM",
      Date.UTC(2026, 11, 3, 8, 0, 0),
    );
    expect(ics).toContain("DTSTART;TZID=Europe/Paris:20261204T093000\r\nDTEND;TZID=Europe/Paris:20261204T110000");
    expect(ics).toContain("SUMMARY:Réunion\\, division");
    expect(ics).toContain("DTSTART;VALUE=DATE:20261210\r\nDTEND;VALUE=DATE:20261212");
    expect(ics).toContain("DTSTAMP:20261203T080000Z");
    expect(ics.startsWith("BEGIN:VCALENDAR\r\n") && ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
  });

  it("regroupe les congés en blocs, week-end compris", () => {
    const cs = [...[17, 18, 21, 22].flatMap((j) => journee(1, J(2026, 12, j))), conge(1, J(2026, 12, 24), "Après-midi")];
    const blocs = congesVersIcs(1, cs);
    expect(blocs.map((b) => [b.titre, b.jour, b.jourFin ?? null])).toEqual([
      ["Congé", J(2026, 12, 17), J(2026, 12, 22)],
      ["Congé (après-midi)", J(2026, 12, 24), null],
    ]);
  });
});

describe("reprise du fichier Excel", () => {
  /** Petit classeur synthétique : une croix = bordures en diagonale (style 1), gris = style 2. */
  function classeur(): Uint8Array {
    const chaines = ["Congés de Noël DPM 2026", "Lu", "Ma", "AGENT", "décembre", "DURAND Marc", "Petit Paul", "Présents", "Validé par Marc Durand le 15/12/2026 à 10:00", "Me"];
    const si = chaines.map((t) => `<si><t>${t}</t></si>`).join("");
    const c = (r: string, v: string | number, s = 0, t?: string) => `<c r="${r}" s="${s}"${t ? ` t="${t}"` : ""}><v>${v}</v></c>`;
    const lignes = [
      `<row r="2">${c("B2", 0, 0, "s")}</row>`,
      `<row r="8">${c("B8", 3, 0, "s")}${c("C8", 1, 0, "s")}${c("E8", 2, 0, "s")}${c("G8", 9, 0, "s")}</row>`,
      `<row r="9">${c("C9", 21)}${c("E9", 22)}${c("G9", 23)}</row>`,
      `<row r="10">${c("C10", 4, 0, "s")}</row>`,
      `<row r="11">${c("B11", 5, 0, "s")}${c("C11", "", 1)}${c("D11", "", 1)}${c("E11", "", 0)}${c("F11", "", 1)}${c("G11", "", 0)}${c("H11", "", 0)}</row>`,
      `<row r="12">${c("B12", 6, 0, "s")}${["C", "D", "E", "F", "G", "H"].map((x) => c(`${x}12`, "", 2)).join("")}</row>`,
      `<row r="13">${c("B13", 7, 0, "s")}</row>`,
      `<row r="15">${c("B15", 8, 0, "s")}</row>`,
    ].join("");
    const styles = `<styleSheet><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFE5E5E5"/></patternFill></fill></fills><borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border diagonalUp="1" diagonalDown="1"><left/><right/><top/><bottom/><diagonal style="medium"><color rgb="FF000091"/></diagonal></border></borders><cellXfs count="3"><xf borderId="0" fillId="0"/><xf borderId="1" fillId="0"/><xf borderId="0" fillId="2"/></cellXfs></styleSheet>`;
    return zipSync({
      "xl/workbook.xml": strToU8(`<workbook><sheets><sheet name="Noël 2026" sheetId="1" r:id="rId1"/><sheet name="Paramètres" sheetId="2" r:id="rId2"/></sheets></workbook>`),
      "xl/_rels/workbook.xml.rels": strToU8(`<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Target="worksheets/sheet2.xml"/></Relationships>`),
      "xl/sharedStrings.xml": strToU8(`<sst>${si}</sst>`),
      "xl/styles.xml": strToU8(styles),
      "xl/worksheets/sheet1.xml": strToU8(`<worksheet><sheetData>${lignes}</sheetData></worksheet>`),
      "xl/worksheets/sheet2.xml": strToU8(`<worksheet><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>Rien ici</t></is></c></row></sheetData></worksheet>`),
    });
  }

  it("lit les croix, les dates, les indisponibilités et la validation", () => {
    const [t, ...autres] = lireClasseurConges(classeur());
    expect(autres).toEqual([]);
    expect(t.titre).toBe("Congés de Noël DPM 2026");
    expect(t.jours).toEqual([J(2026, 12, 21), J(2026, 12, 22), J(2026, 12, 23)]);
    expect(t.lignes.map((l) => l.nom)).toEqual(["DURAND Marc", "Petit Paul"]);
    expect(t.lignes[0].poses).toEqual([
      { jour: J(2026, 12, 21), moment: "Matin" },
      { jour: J(2026, 12, 21), moment: "Après-midi" },
      { jour: J(2026, 12, 22), moment: "Après-midi" },
    ]);
    expect(t.lignes[1]).toMatchObject({ poses: [], indisponible: true });
    expect(t.valide).toBe(true);
    expect(valideurDe(t.texteValidation)).toBe("Marc Durand");
  });

  it("rapproche les noms des fiches agents, accents et ordre indifférents", () => {
    const agents = [{ prenom: "Marie-Pierre", nom: "Sionneau" }, { prenom: "Clément", nom: "Gagnot" }];
    expect(rapprocher("SIONNEAU Marie-pierre", agents)).toBe(agents[0]);
    expect(rapprocher("Clement GAGNOT", agents)).toBe(agents[1]);
    expect(rapprocher("Inconnu", agents)).toBeUndefined();
  });
});
