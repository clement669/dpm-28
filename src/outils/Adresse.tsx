/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §BOITE-OUTIL-ADRESSE — Version 0.22.1 : le bloc d'adresse, la formule d'appel et la formule de
 * politesse d'une école, d'un établissement ou d'une mairie, tirés de l'annuaire (complété par
 * l'équipe), à copier dans un courrier écrit ailleurs.
 */
import { useMemo, useState } from "react";
import { useFichesAnnuaire } from "../ecrans/Annuaire";
import { adressePostale, Fiche, formuleAppel, rechercher } from "../lib/annuaire";
import type { ProprietesOutil } from "./commun";
import { BoutonCopier } from "./Copier";

export default function Adresse(_: ProprietesOutil) {
  const fiches = useFichesAnnuaire();
  const [requete, setRequete] = useState("");
  const [choisie, setChoisie] = useState<Fiche | null>(null);
  const [maireAuMasculin, setMaireAuMasculin] = useState(false);
  const resultats = useMemo(() => (requete.trim().length >= 2 ? rechercher(fiches, requete).slice(0, 8) : []), [fiches, requete]);

  const civ = choisie?.responsable?.civilite ?? "";
  const appel = choisie ? formuleAppel(choisie, civ, { maireAuMasculin }) : "";
  // Le bloc de l'annuaire (§ANNUAIRE-FORMULES), avec la formule choisie ici en première ligne.
  const bloc = choisie ? [civ ? appel : "", ...adressePostale(choisie).split("\n").slice(civ ? 1 : 0)].filter(Boolean).join("\n") : "";
  const politesse = choisie ? (choisie.categorie === "mairie" ? `Je vous prie d'agréer, ${appel}, l'expression de ma considération distinguée.` : `Je vous prie d'agréer, ${appel}, l'expression de mes salutations distinguées.`) : "";

  return (
    <>
      <div className="fr-search-bar fr-mb-1w" role="search">
        <label className="fr-label" htmlFor="adresse-recherche">Rechercher dans l'annuaire</label>
        <input id="adresse-recherche" className="fr-input" type="search" placeholder="Nom, commune ou UAI" value={requete} onChange={(e) => { setRequete(e.target.value); setChoisie(null); }} />
      </div>
      {!choisie && resultats.length > 0 && (
        <ul className="adresse-resultats">
          {resultats.map((f) => (
            <li key={f.cle}>
              <button type="button" onClick={() => setChoisie(f)}>
                <strong>{f.nom}</strong>
                <span className="fr-hint-text">{[f.nature, f.commune, f.uai].filter(Boolean).join(" · ")}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {!choisie && requete.trim().length >= 2 && !resultats.length && <p className="fr-text--sm">Rien trouvé : essayez le nom de la commune, ou l'UAI.</p>}
      {choisie && (
        <>
          <div className="fichier-choisi">
            <span className="fr-icon-building-line fichier-choisi__icone" aria-hidden="true" />
            <span className="fichier-choisi__nom">
              {choisie.nom}
              <span className="fr-hint-text">{[choisie.nature, choisie.commune].filter(Boolean).join(" · ")}{!civ ? " · civilité inconnue dans l'annuaire" : ""}</span>
            </span>
            <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline fr-icon-refresh-line fr-btn--icon-left" onClick={() => setChoisie(null)}>Changer</button>
          </div>
          {choisie.categorie === "mairie" && civ === "Madame" && (
            <div className="fr-checkbox-group fr-checkbox-group--sm fr-mb-2w">
              <input type="checkbox" id="adresse-maire" checked={maireAuMasculin} onChange={(e) => setMaireAuMasculin(e.target.checked)} />
              <label className="fr-label" htmlFor="adresse-maire">« Madame le Maire » (si l'élue le demande)</label>
            </div>
          )}
          {(
            [
              ["Bloc d'adresse", bloc],
              ["Formule d'appel", `${appel},`],
              ["Formule de politesse", politesse],
            ] as [string, string][]
          ).map(([titre, valeur]) => (
            <div key={titre} className="bloc-a-copier">
              <div className="bloc-a-copier__tete">
                <span className="fr-text--sm fr-mb-0"><strong>{titre}</strong></span>
                <BoutonCopier texte={valeur} />
              </div>
              <pre className="bloc-a-copier__texte">{valeur}</pre>
            </div>
          ))}
          <BoutonCopier texte={`${bloc}\n\n${appel},\n\n\n\n${politesse}`} libelle="Tout copier" secondaire={false} />
        </>
      )}
    </>
  );
}
