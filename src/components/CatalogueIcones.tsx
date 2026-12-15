/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §ECRITS-ICONES-CHOIX — Version 0.29.8 : la fenêtre pour choisir une icône à insérer dans le texte.
 *
 * Une recherche (en français ou en anglais), une famille, contour ou plein ; les dernières icônes
 * choisies sur ce poste en tête. Un clic insère l'icône à l'endroit du curseur et referme la
 * fenêtre ; Entrée dans la recherche insère la première. Les résultats s'affichent par 240, pour
 * que la fenêtre reste vive : « Afficher plus » en ajoute.
 */
import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { Fenetre } from "./Fenetre";
import { chargerCatalogue, chercherIcones, iconesRecentes, libelleIcone, retenirIcone, urlIcone, type Catalogue, type Icone } from "../lib/icones";

const PAR_PAGE = 240;

export function CatalogueIcones({ onChoisir, onFermer, titre = "Insérer une icône" }: { onChoisir: (i: Icone) => void; onFermer: () => void; titre?: string }) {
  const [catalogue, setCatalogue] = useState<Catalogue | null>(null);
  const [erreur, setErreur] = useState("");
  const [requete, setRequete] = useState("");
  const [famille, setFamille] = useState(-1);
  const [style, setStyle] = useState<"" | "line" | "fill">("line");
  const [nombre, setNombre] = useState(PAR_PAGE);
  const [survol, setSurvol] = useState<Icone | null>(null);

  useEffect(() => {
    chargerCatalogue().then(setCatalogue, (e) => setErreur(e instanceof Error ? e.message : String(e)));
  }, []);
  useEffect(() => setNombre(PAR_PAGE), [requete, famille, style]);

  const trouvees = useMemo(() => (catalogue ? chercherIcones(catalogue.icones, requete, { famille, style }) : []), [catalogue, requete, famille, style]);
  const recentes = useMemo(() => {
    if (!catalogue || requete || famille >= 0) return [];
    const parNom = new Map(catalogue.icones.map((i) => [i.nom, i]));
    return iconesRecentes().map((n) => parNom.get(n)).filter((i): i is Icone => !!i);
  }, [catalogue, requete, famille]);

  const choisir = (i: Icone) => {
    retenirIcone(i.nom);
    onChoisir(i);
  };

  const vignette = (i: Icone, prefixe: string) => (
    <li key={`${prefixe}${i.nom}`}>
      <button
        type="button"
        className="icones__choix"
        title={`${libelleIcone(i.nom, i.mots)} (${i.nom})`}
        aria-label={`${libelleIcone(i.nom, i.mots)}, ${i.nom.replace(/-/g, " ")}`}
        onClick={() => choisir(i)}
        onMouseEnter={() => setSurvol(i)}
        onFocus={() => setSurvol(i)}
      >
        <span className="icone-ecrit" style={{ ["--icone" as string]: urlIcone(i.dessin) }} aria-hidden="true" />
      </button>
    </li>
  );

  // Hors du ruban (collé en haut de l'écran, il enfermerait la fenêtre) : directement dans la page.
  return createPortal(
    <Fenetre titre={titre} onFermer={onFermer} large>
      <div className="icones__recherche">
        <div className="fr-input-group">
          <label className="fr-label" htmlFor="icones-recherche">
            Rechercher
            <span className="fr-hint-text">En français ou en anglais : calendrier, téléphone, mail, flèche…</span>
          </label>
          <input
            id="icones-recherche"
            className="fr-input"
            type="search"
            value={requete}
            autoComplete="off"
            onChange={(e) => setRequete(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && trouvees[0]) {
                e.preventDefault();
                choisir(trouvees[0]);
              }
            }}
          />
        </div>
        <div className="fr-select-group">
          <label className="fr-label" htmlFor="icones-famille">Famille</label>
          <select id="icones-famille" className="fr-select" value={famille} onChange={(e) => setFamille(Number(e.target.value))}>
            <option value={-1}>Toutes</option>
            {catalogue?.familles.map((f, n) => <option key={f.id} value={n}>{f.libelle}</option>)}
          </select>
        </div>
        <div className="icones__styles" role="group" aria-label="Style">
          {([["line", "Contour"], ["fill", "Plein"], ["", "Les deux"]] as const).map(([v, l]) => (
            <button key={v} type="button" className="fr-tag fr-tag--sm" aria-pressed={style === v} onClick={() => setStyle(v)}>{l}</button>
          ))}
        </div>
      </div>

      {erreur && <p className="fr-error-text">Le catalogue des icônes n'a pas pu être chargé ({erreur}). Réessayez dans un instant.</p>}
      {!catalogue && !erreur && <p aria-busy="true"><span className="fr-icon-refresh-line fr-icon--sm" aria-hidden="true" /> Chargement des icônes…</p>}

      {catalogue && (
        <div className="icones__defilement">
          {recentes.length > 0 && (
            <>
              <p className="icones__titre-groupe">Récemment choisies</p>
              <ul className="icones__grille">{recentes.map((i) => vignette(i, "r-"))}</ul>
              <p className="icones__titre-groupe">Toutes</p>
            </>
          )}
          <p className="icones__compte" role="status">
            {trouvees.length ? `${trouvees.length} icône${trouvees.length > 1 ? "s" : ""}${requete ? ` pour « ${requete} »` : ""}` : `Aucune icône pour « ${requete} » : essayez un autre mot, ou en anglais.`}
          </p>
          <ul className="icones__grille">{trouvees.slice(0, nombre).map((i) => vignette(i, ""))}</ul>
          {trouvees.length > nombre && (
            <p className="fr-mt-2w fr-mb-0">
              <button type="button" className="fr-btn fr-btn--sm fr-btn--secondary" onClick={() => setNombre((n) => n + PAR_PAGE)}>
                Afficher plus ({trouvees.length - nombre} autres)
              </button>
            </p>
          )}
        </div>
      )}

      <div className="icones__pied">
        <span className="icones__apercu" aria-live="polite">
          {survol && (
            <>
              <span className="icone-ecrit" style={{ ["--icone" as string]: urlIcone(survol.dessin) }} aria-hidden="true" />
              {libelleIcone(survol.nom, survol.mots)} · <code>{survol.nom}</code> · {catalogue?.jeux[survol.jeu].replace(/ \(.*/, "")}
            </>
          )}
        </span>
        <span>L'icône prend la couleur et la taille du texte. Icônes du DSFR et de Remix Icon (licence Apache 2.0).</span>
      </div>
    </Fenetre>,
    document.body,
  );
}
