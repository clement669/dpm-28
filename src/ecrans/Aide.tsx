/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §AIDE-PAGE — La documentation intégrée : le sommaire par rubrique, la recherche sans accents, l'article.
 *
 * Les articles sont les fichiers Markdown de src/aide/, livrés avec chaque version et déclarés dans
 * src/aide/index.ts (§AIDE-SOMMAIRE).
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { ARTICLES, article, rechercher } from "../aide";
import { allerAncre } from "../components/Aide";
import { Markdown } from "../components/Markdown";
import { lancerVisite } from "../components/Visite";

/** Documentation intégrée : sommaire par rubrique, recherche, article. */
export function Aide({ id, ancre }: { id?: string; ancre?: string }) {
  const a = article(id ?? "") ?? ARTICLES[0];
  const [requete, setRequete] = useState("");
  const resultats = useMemo(() => rechercher(requete), [requete]);
  const zone = useRef<HTMLDivElement>(null);
  const rubriques = [...new Set(ARTICLES.map((x) => x.rubrique))];
  // Sur téléphone, l'article passe d'abord ; le sommaire se déplie à la demande.
  const etroit = window.innerWidth < 768;
  const [sommaire, setSommaire] = useState(!etroit || !id);
  useEffect(() => setSommaire(!etroit || !id), [id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const t = window.setTimeout(() => allerAncre(zone.current, ancre ?? ""), 80);
    return () => window.clearTimeout(t);
  }, [a.id, ancre]);

  return (
    <>
      <nav className="fr-breadcrumb fr-mt-0 fr-mb-2w" aria-label="Vous êtes ici :">
        <ol className="fr-breadcrumb__list">
          <li><a className="fr-breadcrumb__link" href="#/">Accueil</a></li>
          <li><a className="fr-breadcrumb__link" href="#/aide">Aide et documentation</a></li>
          <li><a className="fr-breadcrumb__link" aria-current="page">{a.titre}</a></li>
        </ol>
      </nav>
      <div className="aide">
        <aside className="aide__sommaire">
          <div className="fr-search-bar aide__recherche" role="search">
            <label className="fr-label" htmlFor="aide-recherche">Rechercher dans l'aide</label>
            <input id="aide-recherche" className="fr-input" type="search" placeholder="Rechercher (ex. : signature, frise…)" value={requete} onChange={(e) => setRequete(e.target.value)} />
          </div>
          {etroit && !requete.trim() && (
            <button type="button" className="fr-btn fr-btn--tertiary fr-btn--sm fr-btn--icon-left fr-icon-list-unordered aide__bascule" aria-expanded={sommaire} onClick={() => setSommaire(!sommaire)}>
              {sommaire ? "Masquer le sommaire" : "Tous les articles"}
            </button>
          )}
          {requete.trim().length > 1 ? (
            <ul className="aide__resultats">
              {resultats.length === 0 && <li className="texte-discret fr-text--sm">Aucun résultat. Essayez un autre mot.</li>}
              {resultats.map((r) => (
                <li key={`${r.article.id}-${r.ancre}`}>
                  <a href={`#/aide/${r.article.id}${r.ancre ? `/${r.ancre}` : ""}`} onClick={() => setRequete("")}>
                    <strong>{r.titre}</strong>
                    <span className="texte-discret fr-text--xs">{r.extrait.slice(0, 110)}{r.extrait.length > 110 ? "…" : ""}</span>
                  </a>
                </li>
              ))}
            </ul>
          ) : (
            sommaire &&
            rubriques.map((rub) => (
              <div key={rub} className="aide__rubrique">
                <p className="aide__rubrique-titre">{rub}</p>
                <ul>
                  {ARTICLES.filter((x) => x.rubrique === rub).map((x) => (
                    <li key={x.id}>
                      <a href={`#/aide/${x.id}`} aria-current={x.id === a.id ? "page" : undefined}>
                        <span className={`${x.icone} fr-icon--sm`} aria-hidden="true" /> {x.titre}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            ))
          )}
          <button type="button" className="fr-btn fr-btn--secondary fr-btn--sm fr-btn--icon-left fr-icon-compass-3-line fr-mt-2w" onClick={() => lancerVisite()}>
            Rejouer la visite guidée
          </button>
        </aside>
        <article className="aide__article bloc" ref={zone}>
          <h1 className="fr-h3"><span className={`${a.icone}`} aria-hidden="true" /> {a.titre}</h1>
          <Markdown blocs={a.blocs} onArticle={(c) => (window.location.hash = `#/aide/${c.replace("#", "/")}`)} />
        </article>
      </div>
    </>
  );
}
