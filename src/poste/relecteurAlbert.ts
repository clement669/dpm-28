/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §POSTE-ALBERT-RELECTEUR — Dans le logiciel pour Windows, Albert relit en arrière-plan (§ALBERT-RELECTURE).
 *
 * Humblement : il ne bloque rien et ne demande rien. Le correcteur lui passe le texte à chaque relecture
 * (§CORRECTEUR-COMPLEMENT) ; il rend aussitôt ce qu'il sait déjà, et met de côté les paragraphes achevés
 * qu'il n'a pas encore lus. Une fois la frappe calmée (2,5 s), il les envoie un par un, le plus récent
 * d'abord ; chaque réponse est gardée, paragraphe par paragraphe, et le correcteur relit pour la souligner.
 * Sans clé Albert, ou après trois échecs de suite (réseau coupé), il se tait un moment.
 */
import { brancherRelecteur } from "../lib/correcteur";
import { filtrerConstance, lireRelecture, messagesRelecture, paragraphesARelire } from "../lib/albertRelecture";
import type { Remarque } from "../lib/redaction";
import { modeleAlbert } from "./albertPoste";
import { albertDiscuter, lireReglages } from "./pont";

const memoire = new Map<string, Remarque[]>();
const file: string[] = [];
let occupe = false;
let minuteur = 0;
let echecs = 0;
let silenceJusqua = 0;
let cle: { oui: boolean; lu: number } | null = null;
let version = 0;
const abonnes = new Set<() => void>();

/** §ALBERT-RELECTURE-CONSTANCE : les propositions déjà faites, gardées sur le poste d'une séance à l'autre. */
const CLE_PROPOSITIONS = "pilotage-dpm:albert:propositions";
let propositions: { extrait: string; suggestion: string }[] = (() => {
  try {
    const v = JSON.parse(localStorage.getItem(CLE_PROPOSITIONS) ?? "[]") as unknown;
    return Array.isArray(v) ? (v as { extrait: string; suggestion: string }[]) : [];
  } catch {
    return [];
  }
})();
function retenir(r: Remarque[]) {
  if (!r.length) return;
  propositions = [...propositions, ...r.map((x) => ({ extrait: x.extrait, suggestion: x.suggestions[0] ?? "" }))].slice(-400);
  try {
    localStorage.setItem(CLE_PROPOSITIONS, JSON.stringify(propositions));
  } catch {
    /* sans stockage, la mémoire tient le temps de la séance */
  }
}

export const versionRelecteur = () => version;
export function abonnerRelecteur(f: () => void) {
  abonnes.add(f);
  return () => abonnes.delete(f);
}

function remarques(texte: string): Remarque[] {
  const res: Remarque[] = [];
  for (const p of paragraphesARelire(texte)) {
    const connues = memoire.get(p.texte);
    if (connues) res.push(...connues.map((r) => ({ ...r, debut: r.debut + p.debut, fin: r.fin + p.debut })));
    else if (!file.includes(p.texte)) {
      file.push(p.texte);
      if (file.length > 12) file.shift();
    }
  }
  window.clearTimeout(minuteur);
  if (file.length) minuteur = window.setTimeout(() => void traiter(), 2500);
  return res;
}

async function cleAlbert(): Promise<boolean> {
  if (cle && Date.now() - cle.lu < 60_000) return cle.oui;
  const oui = await lireReglages().then((r) => r.cle_albert, () => false);
  cle = { oui, lu: Date.now() };
  return oui;
}

async function traiter() {
  if (occupe || !file.length || Date.now() < silenceJusqua) return;
  if (!(await cleAlbert())) return;
  occupe = true;
  const paragraphe = file.pop()!;
  try {
    const reponse = await albertDiscuter(await modeleAlbert(), messagesRelecture(paragraphe));
    if (memoire.size > 300) memoire.delete(memoire.keys().next().value!);
    const nouvelles = filtrerConstance(lireRelecture(reponse, paragraphe), propositions);
    retenir(nouvelles);
    memoire.set(paragraphe, nouvelles);
    echecs = 0;
    version++;
    abonnes.forEach((f) => f());
  } catch {
    if (++echecs >= 3) {
      silenceJusqua = Date.now() + 10 * 60_000;
      echecs = 0;
    }
  } finally {
    occupe = false;
  }
  if (file.length) minuteur = window.setTimeout(() => void traiter(), 800);
}

/** Brancher ou débrancher le relecteur (correcteur actif et relecture par Albert voulue). */
export function reglerRelecteur(actif: boolean) {
  brancherRelecteur(actif ? remarques : null);
  if (!actif) {
    file.length = 0;
    window.clearTimeout(minuteur);
  }
}
