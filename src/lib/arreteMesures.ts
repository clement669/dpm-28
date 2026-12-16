/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §ARRETE-MESURES — Version 0.92.0 : des mesures décidées (§MESURES-DECIDEES) aux lignes de l'arrêté
 * (§ARRETE), aux décharges de direction qui les suivent (§DECHARGES-DIRECTION) et aux courriers aux
 * maires.
 *
 * Un arrêté est celui d'une phase : la carte scolaire (Ph1), les ajustements de juin (Ph2) ou le
 * constat de rentrée. Ph1 et Ph2 impriment les mesures de leur phase, sauf une conditionnelle qui
 * n'entre à l'arrêté qu'une fois levée. Le constat de rentrée imprime ses propres mesures et ce que
 * les conditionnelles tranchées y mettent (§CONDITIONNELLES-ARRETE) : la levée d'une ouverture pas
 * encore arrêtée, le retrait d'une ouverture arrêtée puis annulée.
 */
import type { Fiche } from "./annuaire";
import { LigneArrete, Niveau, niveauEcole, PartieArrete as PartieTexte } from "./arrete";
import { dechargeSuivante } from "./decharges";
import { ChampsMesure, estPoste, ligneArreteRentree, MesureDecidee, observationDe, partieArrete, PartieArrete, PhaseMesure } from "./mesuresDecidees";

const PARTIE: Record<PartieArrete, PartieTexte> = {
  1: "poste-pre-plus",
  2: "poste-pre-moins",
  3: "poste-ele-plus",
  4: "poste-ele-moins",
  5: "decharge-direction",
  6: "decharge-exceptionnelle",
  7: "decharge-ter",
};

/** Une ligne de l'arrêté, avec la mesure qui la porte et sa quantité signée. */
export interface LigneDeMesure {
  mesure: MesureDecidee;
  /** Signée : +1, −1, +0,08. */
  quantite: number;
  partie: PartieArrete;
  observation: string;
  /** La ligne défait une mesure déjà arrêtée (conditionnelle annulée). */
  annulation: boolean;
}

/** Les mesures qu'imprime l'arrêté d'une rentrée et d'une phase. */
export function lignesDeLArrete(mesures: MesureDecidee[], rentree: number, phase: PhaseMesure): LigneDeMesure[] {
  const r: LigneDeMesure[] = [];
  const ids = new Set(mesures.map((m) => m.id));
  // Une décharge de direction liée à une mesure la suit (§ARRETE-DECHARGES) : je la place après coup.
  const liee = (m: MesureDecidee) => m.nature === "decharge-direction" && m.mesureLiee > 0 && ids.has(m.mesureLiee);
  for (const m of mesures) {
    if (m.rentree !== rentree || liee(m)) continue;
    if (phase === "rentree" && m.conditionnelle) {
      const l = ligneArreteRentree(m);
      if (l) r.push({ mesure: m, quantite: l.quantite, partie: l.partie, observation: l.observation, annulation: m.statut === "annulee" });
      continue;
    }
    if (m.phase !== phase || !m.quantite) continue;
    if (m.conditionnelle && !m.dejaArretee) continue;
    // Une conditionnelle arrêtée puis tranchée reste dans l'arrêté de sa phase, tel qu'il a été signé.
    if (m.statut === "annulee" && !m.conditionnelle) continue;
    const telleQuelle = m.conditionnelle && (m.statut === "annulee" || m.statut === "levee") ? { ...m, statut: "votee" as const } : m;
    r.push({ mesure: m, quantite: m.quantite, partie: partieArrete(m), observation: observationDe(telleQuelle), annulation: false });
  }
  // La décharge liée entre là où sa mesure entre, dans le même sens (une ouverture : la décharge monte).
  const sources = new Map(r.map((l) => [l.mesure.id, l]));
  for (const m of mesures) {
    if (m.rentree !== rentree || !liee(m) || m.statut === "annulee" || !m.quantite) continue;
    const s = sources.get(m.mesureLiee);
    if (s && Math.sign(s.quantite) === Math.sign(m.quantite)) r.push({ mesure: m, quantite: m.quantite, partie: 5, observation: observationDe(m), annulation: false });
  }
  return r;
}

/** Commune, nom et niveau d'une école, par l'annuaire ; à défaut, lus dans le libellé « COMMUNE - École … ». */
export function ecoleDe(uai: string, libelle: string, fiches: Map<string, Fiche>): { commune: string; ecole: string; niveau: Niveau } {
  const f = fiches.get(uai.toUpperCase());
  const [c, ...e] = libelle.split(" - ");
  const commune = f?.commune || (e.length ? c : "");
  const ecole = f?.nom || (e.length ? e.join(" - ") : libelle);
  return { commune, ecole, niveau: niveauEcole(`${f?.nature ?? ""} ${f?.nom ?? ""} ${ecole}`) };
}

/** Les lignes, prêtes pour le classeur (§ARRETE-XLSX). */
export function versLignesArrete(lignes: LigneDeMesure[], fiches: Map<string, Fiche>): LigneArrete[] {
  return lignes.map((l) => ({
    id: l.mesure.id,
    partie: PARTIE[l.partie],
    uai: l.mesure.uai,
    ...ecoleDe(l.mesure.uai, l.mesure.libelle, fiches),
    libelle: l.mesure.libelle,
    quantite: Math.abs(l.quantite),
    observation: l.observation,
  }));
}

/**
 * §ARRETE-DECHARGES — Les décharges de direction que les mesures de postes appellent et que
 * l'arrêté n'a pas encore : une par ouverture ou fermeture qui change la quotité, liée à sa mesure.
 */
export function dechargesAAjouter(lignes: LigneDeMesure[], toutes: MesureDecidee[], phase: PhaseMesure): ChampsMesure[] {
  const r: ChampsMesure[] = [];
  for (const l of lignes) {
    const m = l.mesure;
    if (!estPoste(m.nature) || !m.classesApres) continue;
    if (toutes.some((x) => x.nature === "decharge-direction" && x.mesureLiee === m.id && x.statut !== "annulee" && Math.sign(x.quantite) === Math.sign(l.quantite))) continue;
    // Une annulation ramène l'école à ses classes d'avant la mesure.
    const apres = l.annulation ? m.classesApres - Math.round(m.quantite) : m.classesApres;
    const avant = apres - Math.round(l.quantite);
    const d = dechargeSuivante(avant, apres, m.rang || undefined);
    if (!d) continue;
    r.push({
      rentree: m.rentree,
      uai: m.uai,
      libelle: m.libelle,
      nature: "decharge-direction",
      quantite: d.quantite,
      rang: m.rang,
      classesApres: apres,
      dechargeApres: d.apres,
      observation: d.observation,
      phase,
      conditionnelle: false,
      condition: "",
      seuil: 0,
      dejaArretee: false,
      statut: m.statut === "proposee" ? "proposee" : "votee",
      statutLe: 0,
      mesureLiee: m.id,
      commentaire: "",
    });
  }
  return r;
}
