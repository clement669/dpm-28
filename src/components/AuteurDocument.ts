/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §CHAMP-AUTEUR-LIEN — 0.76.0 : l'auteur d'un document (§CHAMP-AUTEUR), tiré de la fiche Agents.
 * C'est celui qui a créé le document (attribut « auteur » du document, posé à sa création) ; pour un
 * document plus ancien, celui qui l'a ouvert.
 */
import type { Editor } from "@tiptap/core";
import { useEditorState } from "@tiptap/react";
import { useMemo } from "react";
import { useMagasin } from "../donnees/magasin";
import { Agent, libelleRole, trouverAgent } from "../lib/agents";
import { CLE_PAPIER, INDICATIF_PAR_DEFAUT, ligneDirecte, lirePapier, POSTE_STANDARD } from "../lib/papierEnTete";
import type { Auteur } from "../lib/publipostage";

export function auteurDe(a: Agent | undefined, indicatif: string, bureaux: Record<string, { libelle: string }>): Auteur | undefined {
  if (!a) return undefined;
  const ind = indicatif.trim() || INDICATIF_PAR_DEFAUT;
  return {
    prenom: a.prenom,
    nom: a.nom,
    fonction: libelleRole(a),
    telephone: ligneDirecte(ind, a.poste) || ligneDirecte(ind, POSTE_STANDARD),
    courriel: a.email,
    bureau: a.bureaux.map((b) => bureaux[b]?.libelle.trim() || b).join(", "),
    genre: a.genre,
  };
}

/** L'auteur du document ouvert dans cet éditeur (ou, sans éditeur, la personne connectée). */
export function useAuteurDocument(editor: Editor | null): Auteur | undefined {
  const m = useMagasin();
  const email = useEditorState({ editor, selector: ({ editor: e }) => (e?.state.doc.attrs.auteur as string | null) ?? null });
  const papier = lirePapier(m.configuration[CLE_PAPIER]);
  const agent = (email && trouverAgent(m.agents, email)) || m.moiReel || m.moi;
  return useMemo(() => auteurDe(agent, papier.indicatif, papier.bureaux), [agent, papier.indicatif, JSON.stringify(papier.bureaux)]); // eslint-disable-line react-hooks/exhaustive-deps
}
