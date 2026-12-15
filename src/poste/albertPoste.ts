/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §POSTE-ALBERT-MODELE — Le modèle d'Albert retenu, demandé une fois par ouverture du logiciel (choisirModele, dans lib/albert.ts),
 * pour le résumé (§POSTE-RESUME) comme pour Rédiger (§POSTE-ALBERT-REDIGER).
 */
import { choisirModele } from "../lib/albert";
import { albertModeles } from "./pont";

let modeleRetenu: Promise<string> | null = null;

export function modeleAlbert(): Promise<string> {
  modeleRetenu ??= albertModeles().then((liste) => {
    const m = choisirModele(liste);
    if (!m) throw new Error("Albert ne propose aucun modèle de conversation en ce moment.");
    return m;
  });
  modeleRetenu.catch(() => (modeleRetenu = null));
  return modeleRetenu;
}
