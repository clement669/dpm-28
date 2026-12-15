/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §POSTE-ALBERT-COMPLETION — Le moteur de la complétion au fil de la saisie (§ALBERT-COMPLETION), dans le
 * logiciel pour Windows. Une demande à la fois ; une réponse arrivée trop tard (le texte a bougé) est jetée
 * par l'appelant. Les suites sont gardées par début de texte : revenir au même endroit ne coûte rien.
 * Trois suites refusées de suite (on continue d'écrire sans les prendre) : je me tais une minute, pour ne pas
 * devenir insistant.
 */
import { completionPossible, lireCompletion, messagesCompletion } from "../lib/albertCompletion";
import { modeleAlbert } from "./albertPoste";
import { albertDiscuter, lireReglages } from "./pont";

let actif = false;
let occupe = false;
let refus = 0;
let silenceJusqua = 0;
let cle: { oui: boolean; lu: number } | null = null;
const memoire = new Map<string, string>();

export const completionActive = () => actif && Date.now() >= silenceJusqua;
export function reglerCompletion(oui: boolean) {
  actif = oui;
}

/** Une suite proposée et laissée de côté. */
export function suiteRefusee() {
  if (++refus >= 3) {
    refus = 0;
    silenceJusqua = Date.now() + 60_000;
  }
}
export function suiteAcceptee() {
  refus = 0;
}

async function cleAlbert(): Promise<boolean> {
  if (cle && Date.now() - cle.lu < 60_000) return cle.oui;
  const oui = await lireReglages().then((r) => r.cle_albert, () => false);
  cle = { oui, lu: Date.now() };
  return oui;
}

/** La suite d'un texte, ou "" (rien d'évident, occupé, sans clé, sans réseau). */
export async function demanderSuite(avant: string, apres = ""): Promise<string> {
  if (!completionActive() || occupe || !completionPossible(avant)) return "";
  const cleMemoire = avant.slice(-400);
  const deja = memoire.get(cleMemoire);
  if (deja !== undefined) return deja;
  if (!(await cleAlbert())) return "";
  occupe = true;
  try {
    const suite = lireCompletion(await albertDiscuter(await modeleAlbert(), messagesCompletion(avant, apres)), avant);
    if (memoire.size > 200) memoire.delete(memoire.keys().next().value!);
    memoire.set(cleMemoire, suite);
    return suite;
  } catch {
    return "";
  } finally {
    occupe = false;
  }
}
