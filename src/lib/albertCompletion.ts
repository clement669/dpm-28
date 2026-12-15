/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §ALBERT-COMPLETION — La suite proposée au fil de la saisie, validée par Tab : la demande, et la réponse
 * ramenée à une suite courte et propre. Logique pure ; l'envoi est dans le logiciel (§POSTE-ALBERT-COMPLETION).
 *
 * Je ne propose qu'au milieu d'une phrase commencée (au moins trois mots, pas juste après un point) : c'est
 * là qu'une suite fait gagner du temps ; ailleurs, elle distrait.
 */
import type { Message } from "./albert";

/** Au plus : une fin de phrase, jamais un paragraphe. */
export const SUITE_MAX = 140;

/** Le moment s'y prête-t-il ? Une phrase commencée, assez longue, que l'on est en train d'écrire. */
export function completionPossible(avant: string): boolean {
  const ligne = avant.split("\n").pop() ?? "";
  if (/[.!?…:]\s*$/.test(ligne) || /^\s*$/.test(ligne)) return false;
  const phrase = ligne.split(/[.!?…]\s+/).pop() ?? "";
  return phrase.trim().split(/\s+/).length >= 3;
}

export function messagesCompletion(avant: string, apres = ""): Message[] {
  const consigne = [
    "Vous complétez, au fil de la saisie, le texte d'un agent d'une direction des services départementaux de l'Éducation nationale (courriers, notes, descriptions de dossiers). Registre administratif, vouvoiement, sobre.",
    "On vous donne le texte jusqu'au curseur. Proposez seulement la fin de la phrase en cours : quelques mots, 15 au plus, sans répéter ce qui précède, sans guillemets ni commentaire.",
    "N'inventez ni nom, ni chiffre, ni date. Si aucune suite n'est évidente, répondez par un texte vide.",
  ].join("\n");
  const suite = apres.trim() ? `\n\n(Après le curseur, le texte continue ainsi : « ${apres.trim().slice(0, 300)} »)` : "";
  return [
    { role: "system", content: consigne },
    { role: "user", content: `${avant.slice(-2500)}${suite}` },
  ];
}

/** La suite, sans ce que le modèle répète du texte, sur une ligne, avec la bonne espace au début. */
export function lireCompletion(reponse: string, avant: string): string {
  let t = reponse.replace(/<think>[\s\S]*?<\/think>/gi, "").replace(/```\w*/g, "").split("\n").map((l) => l.trim()).filter(Boolean)[0] ?? "";
  t = t.replace(/^["«“]\s*|\s*["»”]$/g, "").trim();
  if (!t || /^(texte vide|aucune suite|\[vide\])/i.test(t)) return "";
  // Le modèle recopie parfois la fin du texte avant d'enchaîner : je la retire.
  const fin = avant.slice(-80);
  for (let n = Math.min(fin.length, t.length); n >= 4; n--) {
    if (t.toLowerCase().startsWith(fin.slice(-n).toLowerCase())) {
      t = t.slice(n);
      break;
    }
  }
  t = t.replace(/\s+/g, " ");
  if (t.length > SUITE_MAX) t = t.slice(0, SUITE_MAX).replace(/\s+\S*$/, "");
  if (!t.trim()) return "";
  // L'espace : il en faut une entre deux mots, aucune avant une ponctuation simple.
  const colle = /^[,.)]/.test(t.trim());
  const finEspace = /\s$/.test(avant);
  t = t.trim();
  return colle || finEspace ? t : ` ${t}`;
}

/** Le premier mot de la suite (Ctrl + → l'accepte mot par mot), espace de tête comprise. */
export function premierMot(suite: string): string {
  const m = /^\s*\S+\s?/.exec(suite);
  return m ? m[0] : suite;
}
