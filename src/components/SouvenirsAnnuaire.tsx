/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §ANNUAIRE-SOUVENIRS — Lot L : l'annuaire qui se souvient. Quand la recherche est vide, deux rangées
 * de raccourcis : les fiches consultées récemment (sur ce poste), puis celles que citent mes dossiers
 * en cours (une suggestion, avec son étincelle ; elle se coupe dans Mes réglages).
 */
import { useMemo } from "react";
import { useMagasin } from "../donnees/magasin";
import { estClos } from "../lib/referentiels";
import { lienRepere, repereFiche } from "../lib/reperes";
import { lireJournal } from "../lib/reprendre";
import { citationsDe } from "../lib/voisins";
import type { Fiche } from "../lib/annuaire";

const PLUS = 6;

export function SouvenirsAnnuaire({ fiches }: { fiches: Fiche[] }) {
  const m = useMagasin();
  const moi = m.moi;
  const { recentes, deMesDossiers } = useMemo(() => {
    const parCle = new Map(fiches.map((f) => [f.cle, f]));
    const recentes = (lireJournal(m.session.email).recents ?? [])
      .filter((r) => r.lien.startsWith("#/annuaire/"))
      .map((r) => parCle.get(decodeURIComponent(r.lien.slice("#/annuaire/".length))))
      .filter((f): f is Fiche => Boolean(f))
      .slice(0, PLUS);
    const deMesDossiers: { fiche: Fiche; dossier: string }[] = [];
    if (moi && m.parametres.suggestions) {
      const vues = new Set(recentes.map((f) => f.cle));
      for (const d of m.dossiers) {
        if (d.archive || estClos(d.avancement) || (d.responsable !== moi.id && !d.contributeurs.includes(moi.id))) continue;
        for (const cle of citationsDe(d, { reperes: m.reperes, placements: m.placements, fiches, communes: [] }).fiches.keys()) {
          const f = parCle.get(cle);
          if (f && !vues.has(cle)) {
            vues.add(cle);
            deMesDossiers.push({ fiche: f, dossier: d.titre });
          }
        }
      }
    }
    return { recentes, deMesDossiers: deMesDossiers.slice(0, PLUS) };
  }, [fiches, m.session.email, m.dossiers, m.reperes, m.placements, moi, m.parametres.suggestions]);
  if (!recentes.length && !deMesDossiers.length) return null;
  return (
    <div className="souvenirs">
      {recentes.length > 0 && (
        <p className="souvenirs__rangee">
          <span className="souvenirs__titre"><span className="fr-icon-time-line fr-icon--xs" aria-hidden="true" /> Consultées récemment</span>
          {recentes.map((f) => (
            <a key={f.cle} className="souvenirs__puce" href={lienRepere(repereFiche(f))} title={`${f.nom} · ${f.commune}`}>{f.nom}</a>
          ))}
        </p>
      )}
      {deMesDossiers.length > 0 && (
        <p className="souvenirs__rangee">
          <span className="souvenirs__titre souvenirs__titre--suggestion"><span className="fr-icon-sparkling-2-line fr-icon--xs" aria-hidden="true" /> De vos dossiers en cours</span>
          {deMesDossiers.map(({ fiche: f, dossier }) => (
            <a key={f.cle} className="souvenirs__puce souvenirs__puce--suggestion" href={lienRepere(repereFiche(f))} title={`Suggestion : citée par votre dossier « ${dossier} »`}>{f.nom}</a>
          ))}
        </p>
      )}
    </div>
  );
}
