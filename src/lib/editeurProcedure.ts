/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §PROCEDURES-SCHEMA — Ce qu'un texte de procédure peut contenir : titres (deux niveaux),
 * paragraphes, listes à puces et numérotées, gras, italique, souligné, liens, encadrés « À retenir »
 * et séparateurs. Tous les postes doivent partager exactement ce schéma : une étape de l'un
 * s'applique sur le texte de l'autre. Il ne change donc qu'avec une nouvelle version de l'outil, et
 * seulement par ajout.
 */
import { getSchema, type AnyExtension } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";

export function extensionsProcedure(): AnyExtension[] {
  return [
    StarterKit.configure({
      heading: { levels: [2, 3] },
      code: false,
      codeBlock: false,
      strike: false,
      // L'annulation reste propre à chacun : Ctrl + Z défait mes frappes, jamais celles des autres.
      undoRedo: { depth: 200 },
      link: { openOnClick: false, autolink: true, defaultProtocol: "https" },
      trailingNode: false,
    }),
  ];
}

let schema: ReturnType<typeof getSchema> | null = null;
/** Le schéma ProseMirror des procédures (le même sur tous les postes). */
export function schemaProcedure() {
  return (schema ??= getSchema(extensionsProcedure()));
}
