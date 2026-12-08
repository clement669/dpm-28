/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §AIDE-AFFICHAGE — L'affichage d'un article de l'aide (aucun HTML n'y est interprété, voir §AIDE-MARKDOWN).
 */
import { Fragment } from "react";
import { Bloc, enLigne } from "../lib/markdown";

interface Props {
  blocs: Bloc[];
  /** Lien vers un autre article (« article#ancre ») : navigation interne. */
  onArticle?: (cible: string) => void;
}

/** Une ligne de Markdown en ligne (gras, italique, liens) ; 0.31.0 : servie aussi à la feuille de route. */
export function Ligne({ texte, onArticle }: { texte: string; onArticle?: (cible: string) => void }) {
  return (
    <>
      {enLigne(texte).map((x, i) => {
        if (x.type === "gras") return <strong key={i}>{x.texte}</strong>;
        if (x.type === "italique") return <em key={i}>{x.texte}</em>;
        if (x.type === "code") return <kbd key={i} className="touche">{x.texte}</kbd>;
        if (x.type === "lien") {
          if (x.cible.startsWith("aide:")) {
            const cible = x.cible.slice(5);
            return (
              <a
                key={i}
                href={`#/aide/${cible.replace("#", "/")}`}
                onClick={(e) => {
                  if (!onArticle) return;
                  e.preventDefault();
                  onArticle(cible);
                }}
              >
                {x.texte}
              </a>
            );
          }
          if (/^https?:\/\//.test(x.cible)) return <a key={i} href={x.cible} target="_blank" rel="noopener noreferrer">{x.texte}</a>;
          if (x.cible.startsWith("#/")) return <a key={i} href={x.cible}>{x.texte}</a>;
          return <Fragment key={i}>{x.texte}</Fragment>;
        }
        return <Fragment key={i}>{x.texte}</Fragment>;
      })}
    </>
  );
}

/** Affiche un article de la documentation (aucun HTML n'est interprété). */
export function Markdown({ blocs, onArticle }: Props) {
  return (
    <div className="doc">
      {blocs.map((b, i) => {
        switch (b.type) {
          case "titre":
            return b.niveau === 3 ? <h4 key={i} id={`doc-${b.ancre}`}>{b.texte}</h4> : <h3 key={i} id={`doc-${b.ancre}`}>{b.texte}</h3>;
          case "paragraphe":
            return <p key={i}><Ligne texte={b.texte} onArticle={onArticle} /></p>;
          case "liste": {
            const Liste = b.ordonnee ? "ol" : "ul";
            return (
              <Liste key={i}>
                {b.elements.map((e, j) => <li key={j}><Ligne texte={e} onArticle={onArticle} /></li>)}
              </Liste>
            );
          }
          case "encadre":
            return <div key={i} className="doc__encadre"><Ligne texte={b.texte} onArticle={onArticle} /></div>;
          case "image":
            return (
              <figure key={i} className="doc__image">
                <img src={`./aide/${b.src}`} alt={b.alt} loading="lazy" onError={(e) => ((e.currentTarget.parentElement as HTMLElement).style.display = "none")} />
                {b.alt && <figcaption>{b.alt}</figcaption>}
              </figure>
            );
        }
      })}
    </div>
  );
}
