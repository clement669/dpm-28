/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §MESSAGERIE-OBJET — Version 0.28.0 (lot 17c) : un repère partagé dans la messagerie.
 *
 * Décision du 5 décembre 2026 : un objet « intelligent », qu'on reconnaît d'un coup d'œil. Sa
 * bordure est un dégradé animé bleu France, glycine et or, un reflet le traverse à son arrivée,
 * quelques étincelles scintillent autour ; tout s'arrête si le poste demande moins d'animations.
 * Un clic mène à l'endroit désigné : la fiche, la vue de la carte avec ses réglages, le dossier,
 * l'écrit. Ce qui a disparu depuis (école fermée) reste lisible, en grisé, sans lien.
 *
 * Le partage en direct (0.28.1) passe par le même objet : une pastille « En direct » qui pulse,
 * et « Suivre ».
 */
import { ReactNode } from "react";
import { useReperes } from "../../hooks/useReperes";
import { NATURES_REPERE, Repere, texteDisparu } from "../../lib/reperes";

/** Demande à la fenêtre de la messagerie de se faire discrète (plein écran, téléphone) : on part voir. */
export const REDUIRE_MESSAGERIE = "dpm:messagerie-reduire";

export function ObjetRepere({ repere, mot, etiquette, enDirect, children }: { repere: Repere; mot?: string; etiquette: string; enDirect?: boolean; children?: ReactNode }) {
  const r = useReperes();
  const a = r.afficher(repere);
  const aller = () => window.dispatchEvent(new CustomEvent(REDUIRE_MESSAGERIE));
  const corps = (
    <>
      <span className={`objet-repere__icone ${a.icone}`} aria-hidden="true" />
      <span className="objet-repere__textes">
        <span className="objet-repere__nature">
          {enDirect && <span className="objet-repere__direct" aria-hidden="true" />}
          {etiquette}
        </span>
        <span className="objet-repere__titre">{a.titre}</span>
        {(a.disparu || a.detail) && <span className="objet-repere__detail">{a.disparu ? texteDisparu(repere.type) : a.detail}</span>}
      </span>
      {!a.disparu && <span className="objet-repere__aller fr-icon-arrow-right-line" aria-hidden="true" />}
    </>
  );
  return (
    <span className={`objet-repere${a.disparu ? " objet-repere--disparu" : ""}${enDirect ? " objet-repere--direct" : ""}`}>
      <span className="objet-repere__etincelle objet-repere__etincelle--1" aria-hidden="true">✦</span>
      <span className="objet-repere__etincelle objet-repere__etincelle--2" aria-hidden="true">✦</span>
      <span className="objet-repere__etincelle objet-repere__etincelle--3" aria-hidden="true">✧</span>
      {a.disparu ? (
        <span className="objet-repere__carte">{corps}</span>
      ) : (
        <a className="objet-repere__carte" href={a.lien} onClick={aller} title={`${NATURES_REPERE[repere.type]} — y aller`}>
          {corps}
        </a>
      )}
      {mot && <span className="objet-repere__mot">{mot}</span>}
      {children}
    </span>
  );
}
