/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §MARQUE-COMPOSANTS — L'icône de l'outil (d'origine ou choisie), et le formulaire qui choisit nom,
 * sous-titre et icône, avec l'en-tête en aperçu. Servent à l'installation et dans « Gérer l'équipe ».
 */
import { useEffect, useMemo, useState } from "react";
import { useMagasin } from "../donnees/magasin";
import { urlIcone } from "../lib/icones";
import { appliquerMarque, CLE_MARQUE, ICONE_ORIGINE, lireMarque, Marque } from "../lib/marque";
import { CatalogueIcones } from "./CatalogueIcones";

/** L'icône de l'outil, à la place d'un « fr-icon-… » : même taille (--icon-size), même couleur. */
export function IconeMarque({ marque, className }: { marque: Marque; className: string }) {
  if (!marque.icone) return <span className={`${className} ${ICONE_ORIGINE}`} aria-hidden="true" />;
  return <span className={`${className} icone-marque`} style={{ ["--icone" as string]: urlIcone(marque.icone.dessin) }} aria-hidden="true" />;
}

/** §MARQUE-FORMULAIRE — Nom, sous-titre et icône, avec l'aperçu de l'en-tête tel qu'il sera. */
export function ChoixMarque({ valeur, onChange, idPrefixe = "marque" }: { valeur: Marque; onChange: (m: Marque) => void; idPrefixe?: string }) {
  const [catalogue, setCatalogue] = useState(false);
  return (
    <div className="choix-marque">
      <div className="choix-marque__apercu" aria-label="Aperçu de l'en-tête">
        <IconeMarque marque={valeur} className="barre__logo" />
        <span>
          <span className="barre__titre">{valeur.nom.trim() || "Nom de l'outil"}</span>
          {valeur.sousTitre.trim() && <span className="barre__sous-titre">{valeur.sousTitre}</span>}
        </span>
      </div>
      <div className="fr-input-group">
        <label className="fr-label" htmlFor={`${idPrefixe}-nom`}>
          Nom de l'outil
          <span className="fr-hint-text">Affiché dans l'en-tête, l'onglet et les fenêtres. 40 caractères au plus.</span>
        </label>
        <input id={`${idPrefixe}-nom`} className="fr-input" maxLength={40} value={valeur.nom} onChange={(e) => onChange({ ...valeur, nom: e.target.value })} />
      </div>
      <div className="fr-input-group">
        <label className="fr-label" htmlFor={`${idPrefixe}-sous-titre`}>
          Sous-titre (facultatif)
          <span className="fr-hint-text">Le service, par exemple : « DSDEN du Loiret · Division des moyens ».</span>
        </label>
        <input id={`${idPrefixe}-sous-titre`} className="fr-input" maxLength={90} value={valeur.sousTitre} onChange={(e) => onChange({ ...valeur, sousTitre: e.target.value })} />
      </div>
      <div className="choix-marque__icone">
        <span className="fr-label">Icône</span>
        <button type="button" className="fr-btn fr-btn--secondary fr-btn--sm fr-btn--icon-left fr-icon-image-line" onClick={() => setCatalogue(true)}>
          Choisir une icône
        </button>
        {valeur.icone && (
          <button type="button" className="fr-btn fr-btn--tertiary-no-outline fr-btn--sm" onClick={() => onChange({ ...valeur, icone: null })}>
            Reprendre l'icône d'origine
          </button>
        )}
      </div>
      {catalogue && (
        <CatalogueIcones
          titre="Choisir l'icône de l'outil"
          onChoisir={(i) => {
            onChange({ ...valeur, icone: { nom: i.nom, dessin: i.dessin } });
            setCatalogue(false);
          }}
          onFermer={() => setCatalogue(false)}
        />
      )}
    </div>
  );
}

/** La marque du document ouvert, suivie en direct (un administrateur peut la changer) et retenue pour les textes. */
export function useMarque(): Marque {
  const valeur = useMagasin().configuration[CLE_MARQUE];
  const m = useMemo(() => lireMarque(valeur), [valeur]);
  useEffect(() => appliquerMarque(m), [m]);
  return m;
}
