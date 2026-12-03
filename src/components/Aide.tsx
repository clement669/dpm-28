/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §AIDE-PANNEAU — Le « ? » d'aide contextuelle : un extrait au survol, l'article complet dans un panneau au clic.
 *
 * Chaque titre de page ou de bloc peut porter un BoutonAide qui vise un article (« conges ») ou une
 * section (« annuaire#appeler »). Un test vérifie qu'aucun ne pointe dans le vide : si vous renommez
 * une ancre dans un article, il vous le dira.
 */
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { article, extrait, lireCible, titreCible } from "../aide";
import { Markdown } from "./Markdown";
import { PanneauLateral } from "./PanneauLateral";

/** Fait défiler jusqu'à l'ancre d'un article affiché (dans la page ou le panneau). */
export function allerAncre(conteneur: HTMLElement | null, ancre: string) {
  if (!conteneur) return;
  const cible = ancre ? conteneur.querySelector<HTMLElement>(`#doc-${CSS.escape(ancre)}`) : null;
  if (cible) {
    cible.scrollIntoView({ behavior: "smooth", block: "start" });
    cible.classList.add("doc__repere");
    window.setTimeout(() => cible.classList.remove("doc__repere"), 1800);
  } else {
    conteneur.scrollTo?.({ top: 0 });
  }
}

/** Article dans le panneau latéral (navigation d'article en article sans quitter la page). */
export function PanneauAide({ cible, onFermer }: { cible: string; onFermer: () => void }) {
  const [courante, setCourante] = useState(cible);
  const zone = useRef<HTMLDivElement>(null);
  const { article: a, ancre } = lireCible(courante);
  useEffect(() => {
    const t = window.setTimeout(() => allerAncre(zone.current, ancre), 80);
    return () => window.clearTimeout(t);
  }, [courante, ancre]);
  if (!a) return null;
  return (
    <PanneauLateral titre={a.titre} sousTitre="Aide" onFermer={onFermer}>
      <div className="aide-panneau" ref={zone}>
        <Markdown blocs={a.blocs} onArticle={setCourante} />
      </div>
      <p className="aide-panneau__pied">
        <a className="fr-link fr-icon-book-2-line fr-link--icon-left" href={`#/aide/${a.id}${ancre ? `/${ancre}` : ""}`} onClick={onFermer}>
          Ouvrir dans la documentation
        </a>
      </p>
    </PanneauLateral>
  );
}

/**
 * Petit « ? » d'aide contextuelle : l'extrait de la documentation au survol (ou au focus), l'article
 * complet dans un panneau au clic.
 */
export function BoutonAide({ cible, libelle }: { cible: string; libelle?: string }) {
  const [ouvert, setOuvert] = useState(false);
  if (!article(cible.split("#")[0])) return null;
  const titre = titreCible(cible);
  return (
    <span className="aide-contexte">
      <button type="button" className="aide-contexte__bouton" aria-label={`Aide : ${libelle ?? titre}`} onClick={() => setOuvert(true)}>
        ?
      </button>
      <span className="aide-contexte__bulle" role="tooltip">
        <strong>{titre}</strong>
        <span>{extrait(cible)}</span>
        <span className="aide-contexte__suite">Cliquer pour en savoir plus</span>
      </span>
      {/* Rendu hors du titre qui contient le bouton : le panneau n'hérite pas de son style. */}
      {ouvert && createPortal(<PanneauAide cible={cible} onFermer={() => setOuvert(false)} />, document.body)}
    </span>
  );
}
