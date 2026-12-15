/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §ALBERT-REDACTION — Albert dans Rédiger : les demandes, et la lecture des réponses.
 *
 * Logique pure, sans réseau (le logiciel du poste fait l'appel, §POSTE-ALBERT-REDIGER). Trois règles :
 *   - Albert ne touche qu'au passage choisi, et rend le texte seul, sans commentaire ;
 *   - les champs « «Commune» » restent tels quels : je le demande, puis je vérifie (champsPerdus) ;
 *   - rien n'est appliqué sans que l'agent ait lu la proposition.
 * Les tests sont dans src/lib/albertRedaction.test.ts.
 */
import type { Message } from "./albert";

export type ActionAlbert = "corriger" | "administratif" | "raccourcir" | "developper" | "courtois" | "consigne" | "ecrire";

export interface DefinitionAction {
  id: ActionAlbert;
  libelle: string;
  icone: string;
  /** Ce que l'on demande à Albert. */
  demande: string;
  /** Faut-il un passage choisi dans le texte ? (« écrire » part de rien, au curseur). */
  surPassage: boolean;
}

export const ACTIONS_ALBERT: DefinitionAction[] = [
  { id: "corriger", libelle: "Corriger", icone: "fr-icon-check-line", surPassage: true, demande: "Corrigez l'orthographe, la grammaire, la ponctuation et la typographie française (espaces insécables avant « : ; ? ! », guillemets « »). Ne changez ni le sens, ni le ton, ni la tournure des phrases correctes." },
  { id: "administratif", libelle: "Style administratif", icone: "fr-icon-quill-pen-line", surPassage: true, demande: "Réécrivez dans un style administratif clair, précis et sobre, comme un courrier de l'Éducation nationale : phrases courtes, vocabulaire exact, sans jargon inutile. Gardez toutes les informations." },
  { id: "raccourcir", libelle: "Raccourcir", icone: "fr-icon-subtract-line", surPassage: true, demande: "Raccourcissez d'environ un tiers en gardant toutes les informations utiles (dates, chiffres, noms, demandes)." },
  { id: "developper", libelle: "Développer", icone: "fr-icon-add-line", surPassage: true, demande: "Développez un peu le propos (un tiers de plus environ), en restant factuel : n'inventez ni chiffre, ni date, ni nom, ni engagement." },
  { id: "courtois", libelle: "Plus courtois", icone: "fr-icon-heart-line", surPassage: true, demande: "Rendez le ton plus courtois et plus chaleureux, sans perdre en clarté ni en fermeté sur les demandes." },
  { id: "consigne", libelle: "Ma consigne", icone: "fr-icon-edit-line", surPassage: true, demande: "" },
  { id: "ecrire", libelle: "Écrire à partir de notes", icone: "fr-icon-sparkling-2-line", surPassage: false, demande: "" },
];

/** Au-delà, le passage est trop long pour une réécriture fidèle : je demande d'en choisir un plus court. */
export const PASSAGE_MAX = 12000;

const CONTEXTE =
  "Vous aidez un agent de la Division de la prospective et des moyens d'une direction des services départementaux de l'Éducation nationale (DSDEN) à rédiger : courriers aux maires et aux directeurs d'école, notes, procédures. Vous écrivez en français, au vouvoiement.";

const REGLES = [
  "Répondez uniquement par le texte demandé : pas de titre, pas de guillemets autour, pas de « Voici… », pas d'explication.",
  "Les champs écrits entre chevrons, comme «Commune» ou «Formule d'appel», sont remplacés plus tard par des valeurs : recopiez-les exactement, chevrons compris, sans les traduire ni les remplir.",
  "Gardez les paragraphes : une ligne par paragraphe. Une ligne qui commence par « - » est une puce : gardez-la ainsi.",
  "N'inventez aucun fait, chiffre, date, nom ou engagement qui ne figure pas dans le texte ou la consigne.",
].join("\n");

/** §ALBERT-REDACTION-DEMANDE — Les messages envoyés à Albert. */
export function messagesRedaction(action: ActionAlbert, passage: string, consigne = "", contexte = ""): Message[] {
  const def = ACTIONS_ALBERT.find((a) => a.id === action)!;
  const systeme = `${CONTEXTE}\n${REGLES}`;
  if (action === "ecrire") {
    const autour = contexte.trim() ? `\n\nPour le ton et le sujet, voici le début du document où le texte sera inséré :\n${contexte.trim().slice(0, 3000)}` : "";
    return [
      { role: "system", content: systeme },
      { role: "user", content: `Rédigez le texte décrit par ces notes, prêt à être inséré dans le document :\n${consigne.trim()}${autour}` },
    ];
  }
  const demande = action === "consigne" ? consigne.trim() : def.demande;
  return [
    { role: "system", content: systeme },
    { role: "user", content: `${demande}\n\nTexte :\n${passage.trim()}` },
  ];
}

/** §ALBERT-REDACTION-LECTURE — La réponse, débarrassée de ce qu'un modèle ajoute parfois autour du texte. */
export function lireProposition(reponse: string): string {
  let t = reponse.replace(/<think>[\s\S]*?<\/think>/gi, "").trim();
  t = t.replace(/^```\w*\s*\n?/, "").replace(/\n?```\s*$/, "").trim();
  // « Voici le texte corrigé : » seul sur sa première ligne.
  t = t.replace(/^(voici|ci-dessous)[^\n]{0,80}:\s*\n+/i, "").trim();
  // Des guillemets autour de tout le texte.
  const g = /^["«“]\s*([\s\S]*?)\s*["»”]$/.exec(t);
  if (g && !g[1].includes("\n\n") && !/[«»]/.test(g[1])) t = g[1];
  // Une ligne vide entre deux paragraphes : une seule ligne suffit dans l'éditeur.
  return t.replace(/\r/g, "").replace(/\n{2,}/g, "\n").trim();
}

const champs = (t: string) => [...t.matchAll(/«([^«»\n]{1,80})»/g)].map((m) => m[1]);

/** Les champs du passage qu'Albert a perdus ou changés en route. */
export function champsPerdus(avant: string, apres: string): string[] {
  const restants = champs(apres);
  const perdus: string[] = [];
  for (const c of champs(avant)) {
    const i = restants.indexOf(c);
    if (i >= 0) restants.splice(i, 1);
    else if (!perdus.includes(c)) perdus.push(c);
  }
  return perdus;
}

export type Morceau = { sorte: "pareil" | "ajout" | "retrait"; texte: string };

/**
 * §ALBERT-REDACTION-ECARTS — Ce qui change, mot à mot (plus longue sous-suite commune). Au-delà de 1 500
 * mots de chaque côté, je renonce (null) : la proposition s'affiche alors sans les marques.
 */
export function ecarts(avant: string, apres: string): Morceau[] | null {
  const a = avant.split(/(\s+)/).filter(Boolean);
  const b = apres.split(/(\s+)/).filter(Boolean);
  if (a.length > 3000 || b.length > 3000) return null;
  const n = a.length;
  const m = b.length;
  const l: Uint16Array[] = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) l[i][j] = a[i] === b[j] ? l[i + 1][j + 1] + 1 : Math.max(l[i + 1][j], l[i][j + 1]);
  const r: Morceau[] = [];
  const pousser = (sorte: Morceau["sorte"], texte: string) => {
    const d = r[r.length - 1];
    if (d && d.sorte === sorte) d.texte += texte;
    else r.push({ sorte, texte });
  };
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) {
      pousser("pareil", a[i]);
      i++;
      j++;
    } else if (l[i + 1][j] >= l[i][j + 1]) pousser("retrait", a[i++]);
    else pousser("ajout", b[j++]);
  }
  while (i < n) pousser("retrait", a[i++]);
  while (j < m) pousser("ajout", b[j++]);
  return r;
}
