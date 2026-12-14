/**
 * §PUBLIPOSTAGE-MENTIONS — 0.57.0 : les mentions que le droit impose, à l'aperçu de « Publiposter ».
 *
 * Je reprends ici le panneau de relecture de l'ancienne feuille de Courriers (avant 0.57.0),
 * pour ne rien perdre à la fusion : les mentions obligatoires et conseillées, « Pourquoi ? » (avec
 * les textes de référence), « Ajouter le paragraphe » (posé avant la formule de politesse, comme
 * avant) et « Sans objet ». Vous trouverez les règles elles-mêmes dans redaction.ts (§REDACTION-MENTIONS).
 */
import type { Editor } from "@tiptap/core";
import { useState } from "react";
import { Mention } from "../lib/redaction";

const POLITESSE = /agréer|salutations|considération|«\s*Formule de politesse\s*»/iu;

/** Ajoute un paragraphe juste avant la formule de politesse, ou à la fin s'il n'y en a pas. */
export function insererAvantPolitesse(editeur: Editor, texte: string) {
  let pos = editeur.state.doc.content.size;
  let trouve = false;
  editeur.state.doc.forEach((n, decalage) => {
    if (!trouve && n.type.name === "paragraph" && POLITESSE.test(n.textContent)) {
      pos = decalage;
      trouve = true;
    }
  });
  editeur.chain().insertContentAt(pos, { type: "paragraph", content: [{ type: "text", text: texte }] }).run();
}

export function MentionsCourrier({ mentions, editeur }: { mentions: Mention[]; editeur: Editor }) {
  const [sansObjet, setSansObjet] = useState<Set<string>>(new Set());
  const visibles = mentions.filter((x) => !x.present && !sansObjet.has(x.id));
  if (!visibles.length) return null;
  const manquantes = visibles.filter((x) => x.obligatoire).length;
  return (
    <section className="relecture fr-mb-2w" aria-label="Mentions à vérifier">
      <p className="relecture__titre">
        <span className="fr-icon-quill-pen-line fr-icon--sm" aria-hidden="true" /> {manquantes ? `Mention${manquantes > 1 ? "s" : ""} à vérifier` : "Mentions conseillées"}
      </p>
      <ul className="relecture__mentions">
        {visibles.map((x) => <LigneMention key={x.id} m={x} onInserer={(bloc) => insererAvantPolitesse(editeur, bloc)} onSansObjet={() => setSansObjet(new Set([...sansObjet, x.id]))} />)}
      </ul>
    </section>
  );
}

function LigneMention({ m, onInserer, onSansObjet }: { m: Mention; onInserer: (bloc: string) => void; onSansObjet: () => void }) {
  const [ouverte, setOuverte] = useState(false);
  const classe = m.obligatoire ? "mention-legale--manque" : "mention-legale--conseil";
  const icone = m.obligatoire ? "fr-icon-warning-line" : "fr-icon-info-line";
  return (
    <li className={`mention-legale ${classe}`}>
      <p className="mention-legale__tete">
        <span className={`${icone} fr-icon--sm`} aria-hidden="true" />
        <span>
          {m.titre}
          <span className="fr-sr-only">{m.obligatoire ? " : manquant" : " : conseillé"}</span>
        </span>
      </p>
      <div className="mention-legale__corps">
        <p>{m.pourquoi} {m.obligatoire ? "Il manque" : "Il serait bon d'ajouter"} {m.manque.join(", ")}.</p>
        {ouverte && (
          <>
            <p>{m.explication}</p>
            <p className="mention-legale__sources">
              {m.sources.map((s) => <a key={s.url} className="fr-link fr-link--sm fr-mr-2w" href={s.url} target="_blank" rel="noopener noreferrer" title={`${s.libelle} — nouvelle fenêtre`}>{s.libelle}</a>)}
            </p>
          </>
        )}
        <div className="mention-legale__actions">
          {m.bloc && <button type="button" className="fr-btn fr-btn--sm fr-btn--secondary" onClick={() => onInserer(m.bloc!)} title={m.bloc}>Ajouter le paragraphe</button>}
          <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline" aria-expanded={ouverte} onClick={() => setOuverte(!ouverte)}>Pourquoi ?</button>
          <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline" onClick={onSansObjet}>Sans objet</button>
        </div>
      </div>
    </li>
  );
}
