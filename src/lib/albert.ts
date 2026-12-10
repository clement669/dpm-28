/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §ALBERT — Albert, l'IA de l'État, dans le logiciel pour Windows : le choix du modèle, la consigne
 * pour résumer un document, et la lecture de la réponse.
 *
 * Logique pure, testée dans src/lib/albert.test.ts. L'appel lui-même passe par le programme du
 * logiciel (§POSTE-PILOTAGE-ALBERT), qui seul détient la clé.
 */

/** Les modèles préférés pour lire et résumer du français administratif, du plus au moins souhaité. */
const PREFERES = [/^albert-large$/, /^gemma-4/, /^mistral-(medium|small)/, /^deepseek-v4/, /^gpt-oss-120b$/, /^ministral/, /^albert-small$/];

/** Ce qui n'est pas un modèle de conversation (transcription, plongements, reclassement). */
const PAS_DE_CONVERSATION = /whisper|embed|bge|rerank|e5-|speech|audio/i;

/**
 * Le modèle à utiliser, d'après la liste de /v1/models (forme d'OpenAI : { data: [{ id, type? }] }).
 * Le premier des préférés qui existe ; à défaut, le premier modèle de conversation.
 */
export function choisirModele(reponse: unknown): string | null {
  const donnees = (reponse as { data?: { id?: unknown; type?: unknown }[] } | null)?.data;
  if (!Array.isArray(donnees)) return null;
  const ids = donnees
    .filter((m) => typeof m.id === "string" && !PAS_DE_CONVERSATION.test(m.id) && (m.type === undefined || /text|chat|generation|language/i.test(String(m.type))))
    .map((m) => m.id as string);
  for (const motif of PREFERES) {
    const trouve = ids.find((id) => motif.test(id));
    if (trouve) return trouve;
  }
  return ids[0] ?? null;
}

/** Au-delà, le texte est coupé (environ 10 000 mots) : assez pour une note ou une circulaire. */
export const LONGUEUR_MAX = 60000;

export interface Message {
  role: "system" | "user";
  content: string;
}

/** §ALBERT-CONSIGNE — La demande de résumé : la consigne, puis le document. */
export function messagesResume(nom: string, texte: string): { messages: Message[]; coupe: boolean } {
  const propre = texte.replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
  const coupe = propre.length > LONGUEUR_MAX;
  const consigne = [
    "Vous aidez les agents de la Division de la prospective et des moyens d'une direction des services départementaux de l'Éducation nationale (carte scolaire, moyens, effectifs, secteurs de collège).",
    "On vous donne le texte d'un document joint à un dossier. Lisez-le et répondez en français, sans rien inventer : si une information n'est pas dans le texte, ne la mentionnez pas.",
    "Répondez uniquement par un objet JSON, sans autre texte, de cette forme :",
    '{"resume": "le résumé en 3 à 6 phrases", "points": ["les points essentiels, une phrase chacun, 6 au plus"], "demandes": ["ce qui est demandé ou attendu, avec la date limite si le texte en donne une"], "cites": ["les établissements, communes, services ou personnes cités"]}',
    "Une liste sans objet reste vide.",
  ].join("\n");
  const document = `Document : « ${nom} »${coupe ? " (seul le début est fourni, le document étant long)" : ""}\n\n${propre.slice(0, LONGUEUR_MAX)}`;
  return { messages: [{ role: "system", content: consigne }, { role: "user", content: document }], coupe };
}

export interface Resume {
  resume: string;
  points: string[];
  demandes: string[];
  cites: string[];
  /** Vrai si la réponse n'était pas le JSON demandé : on montre alors le texte tel quel. */
  brut: boolean;
}

const liste = (v: unknown): string[] => (Array.isArray(v) ? v.map((x) => String(x ?? "").trim()).filter(Boolean) : []);

/** §ALBERT-LECTURE — La réponse d'Albert : le JSON demandé, même entouré de texte ou de ```json. */
export function lireResume(contenu: string): Resume {
  // Certains modèles « pensent » à voix haute avant de répondre : on ne garde que la réponse.
  const sansReflexion = contenu.replace(/<think>[\s\S]*?<\/think>/gi, "").trim();
  const debut = sansReflexion.indexOf("{");
  const fin = sansReflexion.lastIndexOf("}");
  if (debut >= 0 && fin > debut) {
    try {
      const o = JSON.parse(sansReflexion.slice(debut, fin + 1)) as Record<string, unknown>;
      if (typeof o.resume === "string" && o.resume.trim()) {
        return { resume: o.resume.trim(), points: liste(o.points), demandes: liste(o.demandes), cites: liste(o.cites), brut: false };
      }
    } catch {
      /* pas du JSON : on montre le texte */
    }
  }
  return { resume: sansReflexion.replace(/^```\w*\s*|```\s*$/g, "").trim(), points: [], demandes: [], cites: [], brut: true };
}

/** Le résumé en texte simple, à copier dans un courriel ou une note. */
export function resumeEnTexte(nom: string, r: Resume): string {
  const bloc = (titre: string, l: string[]) => (l.length ? `\n\n${titre}\n${l.map((x) => `- ${x}`).join("\n")}` : "");
  return `Résumé de « ${nom} »\n\n${r.resume}${bloc("Points essentiels", r.points)}${bloc("Demandes et échéances", r.demandes)}${bloc("Cités", r.cites)}`;
}
