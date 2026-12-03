/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §CARTE-REGLES — Lot 15 bis : les règles de l'outil Carte, sans interface.
 *
 * Les couches de zones, les liens vers une vue précise (une fiche, une commune, un secteur), et le
 * discernement qui décide si un texte tapé est une adresse, donc s'il peut partir vers la Base
 * Adresse Nationale. Rangées ici pour être testées sans navigateur (lot15.test.ts).
 */
import type { ResultatAdresse } from "./geo";

export type Couche = "aucune" | "secteurs" | "circonscriptions" | "bassins";
export const COUCHES: { id: Couche; libelle: string; aide: string }[] = [
  { id: "aucune", libelle: "Communes", aide: "Contours, population, mairie" },
  { id: "secteurs", libelle: "Secteurs de collège", aide: "D'après le fichier « Montants CM2 » importé" },
  { id: "circonscriptions", libelle: "Circonscriptions", aide: "Déduites des écoles publiques" },
  { id: "bassins", libelle: "Bassins de formation", aide: "Déduits des établissements" },
];
export const estCouche = (c: string | undefined): c is Couche => COUCHES.some((x) => x.id === c);

/** Ce qui est sélectionné ; « deplacer » : la carte s'y rend (choix fait dans le panneau ou par un lien). */
export type Selection =
  | { type: "fiche"; cle: string; deplacer?: boolean }
  | { type: "commune"; code: string; deplacer?: boolean }
  | { type: "zone"; cle: string; deplacer?: boolean }
  | { type: "adresse"; adresse: ResultatAdresse; deplacer?: boolean };

/**
 * §CARTE-LIENS — Lit la fin d'un lien vers la carte : « fiche/… », « commune/…[/couche] », « zone/couche/… ».
 *
 * Lien vers la carte : « fiche/<clé> », « commune/<code>[/<couche>] », « zone/<couche>/<clé> ».
 */
export function lireCible(cible: string | undefined): { selection: Selection | null; couche?: Couche } {
  const [type, ...reste] = (cible ?? "").split("/");
  if (type === "fiche" && reste.length) return { selection: { type: "fiche", cle: reste.join("/"), deplacer: true } };
  if (type === "commune" && reste[0]) return { selection: { type: "commune", code: reste[0], deplacer: true }, couche: estCouche(reste[1]) ? reste[1] : undefined };
  if (type === "zone" && estCouche(reste[0]) && reste.length > 1) return { selection: { type: "zone", cle: reste.slice(1).join("/"), deplacer: true }, couche: reste[0] };
  return { selection: null };
}

/**
 * §CARTE-ADRESSE-OU-PAS — Une adresse se reconnaît à un numéro ou à un type de voie ; seule celle-ci part vers la BAN.
 *
 * Une adresse se reconnaît à un numéro ou à un type de voie : seules celles-là partent vers la BAN.
 */
export function ressembleAUneAdresse(texte: string): boolean {
  return /\d/.test(texte) || /(?<!\p{L})(rue|avenue|av|bd|boulevard|chemin|ch|place|pl|impasse|imp|all[ée]e|route|rte|quai|square|cours|faubourg|r[ée]sidence|lieu[- ]dit|hameau|sentier|passage|cit[ée]|lotissement|voie|rond[- ]point)(?!\p{L})/iu.test(texte);
}

