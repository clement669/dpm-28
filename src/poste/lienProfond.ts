/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §POSTE-LIEN-RECU — Côté page, ce que fait le logiciel d'un lien « Ouvrir dans le logiciel » (§POSTE-LIEN-PROFOND) :
 * il va à la page demandée et, si aucun document n'est encore réglé, propose l'adresse reçue dans les
 * réglages (sans l'enregistrer d'office). Le programme a déjà trié ce qu'il accepte.
 */
import { ecouterLiens, LienProfond, lienEnAttente } from "./pont";

export const EVENEMENT_DOCUMENT_PROPOSE = "pilotage-dpm:document-propose";
let documentPropose = "";

/** L'adresse de document reçue d'un lien, s'il y en a une (lue par les réglages du poste). */
export const lireDocumentPropose = () => documentPropose;

function appliquer(l: LienProfond | null) {
  if (!l) return;
  if (l.document) {
    documentPropose = l.document;
    window.dispatchEvent(new Event(EVENEMENT_DOCUMENT_PROPOSE));
  }
  if (l.page && l.page.startsWith("#/") && location.hash !== "#/reglages-poste") location.hash = l.page;
}

export function installerLienProfond() {
  void lienEnAttente().then(appliquer, () => undefined);
  ecouterLiens(appliquer);
}
