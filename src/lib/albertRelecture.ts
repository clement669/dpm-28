/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §ALBERT-RELECTURE — Albert en relecteur discret, à côté de Grammalecte et des règles maison (§CORRECTEUR).
 *
 * Logique pure : la demande (un paragraphe achevé à la fois) et la lecture de la réponse, ramenée au format
 * des remarques du correcteur. Albert voit ce que des règles ne voient pas : tournure lourde, mot impropre,
 * répétition, accord de genre lointain, majuscule d'usage administratif. Il doit citer le passage exact : ce
 * qu'on ne retrouve pas mot pour mot dans le paragraphe est écarté, comme une proposition identique au texte.
 * L'envoi, la file d'attente et la mémoire sont dans le logiciel (§POSTE-ALBERT-RELECTEUR).
 */
import type { Message } from "./albert";
import type { Famille, Remarque } from "./redaction";

/** Un paragraphe plus court n'est pas envoyé : Grammalecte suffit. */
export const PARAGRAPHE_MIN = 40;
export const PARAGRAPHE_MAX = 2500;
/** Au plus, par paragraphe : au-delà, la relecture deviendrait un bruit. */
export const REMARQUES_MAX = 4;

export function messagesRelecture(paragraphe: string): Message[] {
  const consigne = [
    "Vous relisez, pour un agent d'une direction des services départementaux de l'Éducation nationale, un paragraphe d'un courrier ou d'un document administratif.",
    "Un correcteur orthographique est déjà passé : ne signalez que ce qu'il ne voit pas. Tournure lourde ou ambiguë, mot impropre ou familier, répétition proche, accord de genre ou de nombre éloigné, majuscules de l'usage administratif (« le recteur », « l'inspecteur d'académie », « la Ville de Chartres »), formule peu adaptée à la fonction publique.",
    "Soyez sobre : seulement une vraie faute ou une maladresse nette, au plus 4 remarques ; aucune si le paragraphe est correct. Ne signalez jamais une formulation correcte au seul motif qu'une autre serait possible. Ne touchez pas aux champs entre chevrons comme «Commune».",
    'Répondez uniquement par un tableau JSON : [{"extrait": "le passage exact, recopié du texte, quelques mots", "suggestion": "le passage corrigé", "type": "grammaire | style | redaction | typographie", "message": "pourquoi, en une phrase courte"}]. Tableau vide [] si rien.',
  ].join("\n");
  return [
    { role: "system", content: consigne },
    { role: "user", content: paragraphe.slice(0, PARAGRAPHE_MAX) },
  ];
}

const FAMILLES: Famille[] = ["grammaire", "style", "redaction", "typographie", "orthographe"];
const TITRES: Record<Famille, string> = {
  orthographe: "Orthographe",
  grammaire: "Accord ou construction",
  typographie: "Typographie",
  style: "Tournure",
  redaction: "Usage administratif",
};

/** La réponse d'Albert, en remarques placées dans le paragraphe (positions relatives au paragraphe). */
export function lireRelecture(reponse: string, paragraphe: string): Remarque[] {
  const t = reponse.replace(/<think>[\s\S]*?<\/think>/gi, "");
  const debut = t.indexOf("[");
  const fin = t.lastIndexOf("]");
  if (debut < 0 || fin <= debut) return [];
  let liste: unknown;
  try {
    liste = JSON.parse(t.slice(debut, fin + 1));
  } catch {
    return [];
  }
  if (!Array.isArray(liste)) return [];
  const res: Remarque[] = [];
  for (const brut of liste) {
    if (res.length >= REMARQUES_MAX) break;
    const o = (brut ?? {}) as Record<string, unknown>;
    const extrait = String(o.extrait ?? "").trim();
    const suggestion = String(o.suggestion ?? "").trim();
    if (extrait.length < 2 || !suggestion || suggestion === extrait) continue;
    const pos = paragraphe.indexOf(extrait);
    if (pos < 0) continue;
    // Un champ ne se corrige pas ; une suggestion qui en perd un non plus.
    const champs = extrait.match(/«[^«»]+»/g) ?? [];
    if (champs.some((c) => !suggestion.includes(c))) continue;
    if (res.some((r) => r.debut < pos + extrait.length && pos < r.fin)) continue;
    const type = String(o.type ?? "").trim().toLowerCase() as Famille;
    const famille: Famille = FAMILLES.includes(type) && type !== "orthographe" ? type : "style";
    res.push({
      debut: pos,
      fin: pos + extrait.length,
      famille,
      regle: `albert.${famille}`,
      titre: TITRES[famille],
      message: String(o.message ?? "").trim() || "Albert propose une autre formulation.",
      suggestions: [suggestion],
      origine: "albert",
      explication:
        "Remarque d'Albert, l'IA de l'État, qui relit discrètement les paragraphes achevés, en plus de Grammalecte et des règles de la charte. Une IA peut se tromper : gardez votre texte si vous le préférez.",
      source: { libelle: "Albert, l'IA de l'État", url: "" },
      extrait,
    });
  }
  return res;
}

/**
 * §ALBERT-RELECTURE-CONSTANCE — Albert ne se contredit pas. Une IA relue deux fois peut critiquer sa propre
 * proposition, puis proposer de revenir au texte de départ, et ainsi de suite sans fin. Je garde donc les
 * propositions déjà faites (extrait → suggestion) et j'écarte une nouvelle remarque :
 *   - qui porte sur un passage qu'Albert a lui-même proposé (on l'a accepté : il ne le critique plus) ;
 *   - ou qui ramènerait à un passage qu'il a déjà fait changer (un aller-retour).
 */
const norme = (t: string) => t.toLowerCase().replace(/\s+/g, " ").replace(/[’']/g, "'").trim();

export function filtrerConstance(remarques: Remarque[], deja: { extrait: string; suggestion: string }[]): Remarque[] {
  return remarques.filter((r) => {
    const e = norme(r.extrait);
    const s = norme(r.suggestions[0] ?? "");
    return !deja.some((d) => {
      const de = norme(d.extrait);
      const ds = norme(d.suggestion);
      const contient = (a: string, b: string) => b.length >= 4 && a.includes(b);
      return contient(ds, e) || contient(e, ds) || contient(de, s) || contient(s, de);
    });
  });
}

/** Les paragraphes d'un texte qui méritent une relecture : assez longs, et achevés (un point à la fin). */
export function paragraphesARelire(texte: string): { debut: number; texte: string }[] {
  const res: { debut: number; texte: string }[] = [];
  let pos = 0;
  for (const ligne of texte.split("\n")) {
    const propre = ligne.trim();
    if (propre.length >= PARAGRAPHE_MIN && /[.!?…»)]$/.test(propre)) res.push({ debut: pos + ligne.indexOf(propre), texte: propre });
    pos += ligne.length + 1;
  }
  return res;
}
