/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §POSTE-PAR-DEFAUT-PAGE — Lot 10 (0.107.0) : ce que la page fait de ce que Windows confie au logiciel
 * (§POSTE-PAR-DEFAUT). Un fichier s'affiche sur sa page (#/ouvert/<jeton>, §FICHIER-OUVERT) ; un lien
 * mailto: ouvre un message à écrire dans la boîte mail, déjà adressé.
 */
import { corpsEnHtml, lireMailto } from "../lib/mailto";
import { ecouterOuverts, Ouvert, ouvertEnAttente, ouvertVu } from "./pont";

const connus = new Map<string, Ouvert>();
/** Ce que la page sait d'un fichier ouvert (son nom, son genre), d'après son jeton. */
export const ouvertConnu = (jeton: string) => connus.get(jeton);

async function traiter(o: Ouvert) {
  void ouvertVu(o.jeton).catch(() => undefined);
  if (o.genre === "mailto") {
    const l = lireMailto(o.adresse);
    if (!l) return;
    location.hash = "#/boite-mail";
    // La boîte mail se charge à la demande : j'attends qu'elle soit là pour ouvrir l'onglet d'écriture.
    const { ecrire } = await import("./mail/redactions");
    const personne = (adresse: string) => ({ nom: "", adresse });
    window.setTimeout(() => ecrire({ a: l.a.map(personne), cc: l.cc.map(personne), cci: l.cci.map(personne), objet: l.objet, html: corpsEnHtml(l.corps) }), 300);
    return;
  }
  connus.set(o.jeton, o);
  location.hash = `#/ouvert/${o.jeton}`;
}

export function installerOuverture() {
  void ouvertEnAttente().then((l) => l.forEach((o) => void traiter(o)), () => undefined);
  ecouterOuverts((o) => void traiter(o));
}
