/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §DOSSIERS-VOISINS-ENCART — Lot L : l'encart « Dossiers voisins » d'un dossier (règles : §DOSSIERS-VOISINS).
 * C'est une suggestion : il porte le liseré lumineux (§STYLE-SUGGESTION) et se coupe dans Mes réglages.
 */
import { useMemo } from "react";
import { useMagasin } from "../donnees/magasin";
import type { Dossier } from "../donnees/modele";
import { useFichesAnnuaire } from "../ecrans/Annuaire";
import { communesDe } from "../lib/annuaireOutils";
import { aujourdhui, echeanceRelative } from "../lib/dates";
import { citationsDe, dossiersVoisins } from "../lib/voisins";
import { BoutonAide } from "./Aide";

export function DossiersVoisins({ dossier }: { dossier: Dossier }) {
  const m = useMagasin();
  const fiches = useFichesAnnuaire();
  const communes = useMemo(() => communesDe(fiches), [fiches]);
  const voisins = useMemo(() => {
    const cache = new Map<number, ReturnType<typeof citationsDe>>();
    const citer = (d: Dossier) => {
      if (!cache.has(d.id)) cache.set(d.id, citationsDe(d, { reperes: m.reperes, placements: m.placements, fiches, communes }));
      return cache.get(d.id)!;
    };
    return dossiersVoisins(dossier, m.dossiers, citer);
  }, [dossier, m.dossiers, m.reperes, m.placements, fiches, communes]);
  if (!m.parametres.suggestions || !voisins.length) return null;
  const jour = aujourdhui();
  return (
    <section className="bloc voisins" aria-labelledby={`voisins-${dossier.id}`}>
      <h2 className="bloc__titre" id={`voisins-${dossier.id}`}>
        <span className="fr-icon-sparkling-2-line" aria-hidden="true" /> Dossiers voisins <BoutonAide cible="dossiers#voisins" />
      </h2>
      <p className="fr-text--sm texte-discret fr-mb-1w">D'autres dossiers en cours citent le même établissement ou la même commune : de quoi ne pas écrire deux fois au même interlocuteur.</p>
      <ul className="voisins__liste">
        {voisins.map((v) => (
          <li key={v.dossier.id}>
            <a className="voisins__lien" href={`#/dossiers/${v.dossier.id}`}>
              <span className="fr-icon-folder-2-line fr-icon--sm" aria-hidden="true" />
              <span className="voisins__titre">{v.dossier.titre}</span>
              <span className="voisins__pourquoi">
                {v.pourquoi}
                {v.dossier.echeance !== null ? ` · échéance ${echeanceRelative(v.dossier.echeance, jour)}` : ""}
              </span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * §DOSSIERS-ECRIRE-AUX-CITES — Lot L : quand un dossier cite des établissements, une ligne discrète propose
 * de leur écrire ; Courriers s'ouvre avec eux pour destinataires (§COURRIERS-DEPUIS-DOSSIER).
 */
export function EcrireAuxCites({ dossier }: { dossier: Dossier }) {
  const m = useMagasin();
  const fiches = useFichesAnnuaire();
  const n = useMemo(() => {
    const connues = new Set(fiches.map((f) => f.cle));
    return [...citationsDe(dossier, { reperes: m.reperes, placements: m.placements, fiches, communes: [] }).fiches.keys()].filter((k) => connues.has(k)).length;
  }, [dossier, m.reperes, m.placements, fiches]);
  if (!m.parametres.suggestions || n < 1) return null;
  return (
    <p className="ecrire-cites" title="Suggestion : les établissements rangés dans le contexte de ce dossier. Les suggestions se coupent dans Mes réglages.">
      <span className="fr-icon-sparkling-2-line fr-icon--xs" aria-hidden="true" />
      Ce dossier cite {n} établissement{n > 1 ? "s" : ""}.
      <a className="fr-link fr-link--sm fr-icon-mail-line fr-link--icon-left" href={`#/courriers/dossier/${dossier.id}`}>
        {n > 1 ? "Leur écrire un courrier" : "Lui écrire un courrier"}
      </a>
    </p>
  );
}
