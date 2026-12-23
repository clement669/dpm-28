/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §TABLEUR-HISTORIQUE — Version 0.112.0 : le volet « Historique » : qui a travaillé sur le classeur, quand, et ce
 * qu'il a changé. Un clic montre le classeur tel qu'il était alors, dans la grille même (§CLASSEUR-HISTORIQUE).
 */
import { useEffect, useRef, useState } from "react";
import { Avatar } from "../Avatar";
import { classeurAlors, ClasseurAlors, Moment, momentsDuJournal, PhotoLue } from "../../lib/classeur/historique";
import type { LigneClasseur } from "../../lib/classeur/atelier";
import type { FicheClasseur } from "../../lib/classeurs";
import { horodatage } from "../../lib/dates";
import { lireHistorique } from "../../technique/classeurs";
import { VoletTableur } from "./Volets";

export interface Regard extends ClasseurAlors {
  /** « mercredi 23 décembre à 10:41, après Luce Hermann ». */
  quand: string;
  /** La dernière ligne du journal comprise dans ce que l'on regarde. */
  jusqua: number;
}
const jour = (s: number) => new Date(s * 1000).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
const heure = (s: number) => new Date(s * 1000).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });

export function VoletHistorique({ c, marque, qui, regard, onRegard, onFermer }: {
  c: FicheClasseur;
  /** Où en est le journal : le volet se relit quand il avance. */
  marque: number;
  qui: (email: string) => string;
  regard: Regard | null;
  onRegard: (r: Regard | null) => void;
  onFermer: () => void;
}) {
  const lu = useRef<{ photos: PhotoLue[]; lignes: LigneClasseur[] } | null>(null);
  const [moments, setMoments] = useState<Moment[] | null>(null);
  const [erreur, setErreur] = useState("");
  const [combien, setCombien] = useState(30);
  useEffect(() => {
    let vivant = true;
    // Un collègue qui tape vite ne fait pas relire le volet à chaque case.
    const t = window.setTimeout(() => void lireHistorique(c.id).then((h) => {
      if (!vivant) return;
      lu.current = h;
      setMoments(momentsDuJournal(h.lignes));
      setErreur("");
    }, (e: unknown) => vivant && setErreur(e instanceof Error ? e.message : String(e))), lu.current ? 1500 : 0);
    return () => {
      vivant = false;
      window.clearTimeout(t);
    };
  }, [c.id, marque]);

  const voir = (x: Moment, une?: LigneClasseur) => {
    const h = lu.current;
    if (!h) return;
    const jusqua = une?.id ?? x.lignes[x.lignes.length - 1].id;
    if (regard?.jusqua === jusqua) return onRegard(null);
    const alors = classeurAlors(h.photos, h.lignes, jusqua, une?.id ?? x.lignes[0].id);
    if (!alors) return setErreur("Ce moment est trop ancien : son contenu n'est plus gardé.");
    const t = une?.moment ?? x.fin;
    onRegard({ ...alors, jusqua, quand: `${jour(t)} à ${heure(t)}, après ${qui(x.auteur)}` });
  };
  let precedent = "";
  return (
    <VoletTableur titre="Historique" onFermer={onFermer}>
      <p className="volet-forme__ou">Choisissez un moment : la feuille montre le classeur tel qu'il était, avec ce qui venait de changer.</p>
      {erreur && <p className="fr-error-text" role="alert">{erreur}</p>}
      {!moments && !erreur && <p aria-busy="true" className="fr-text--sm">Lecture de l'historique…</p>}
      {moments && (
        <ol className="histoire">
          {moments.slice(0, combien).map((x) => {
            const j = jour(x.fin);
            const neuf = j !== precedent;
            precedent = j;
            const ouvert = Boolean(regard && x.lignes.some((l) => l.id === regard.jusqua));
            const der = x.lignes[x.lignes.length - 1].id;
            return (
              <li key={x.lignes[0].id}>
                {neuf && <p className="histoire__jour">{j}</p>}
                <button type="button" className="histoire__moment" aria-pressed={regard?.jusqua === der} onClick={() => voir(x)}>
                  <Avatar nom={qui(x.auteur)} email={x.auteur} taille="sm" />
                  <span>
                    <strong>{qui(x.auteur)}</strong>
                    <span className="histoire__heure">{heure(x.debut) === heure(x.fin) ? heure(x.fin) : `${heure(x.debut)} à ${heure(x.fin)}`}</span>
                    <span className="histoire__quoi">{x.quoi.slice(0, 2).join(" · ")}{x.quoi.length > 2 ? ` · et ${x.quoi.length - 2} autre${x.quoi.length > 3 ? "s" : ""}` : ""}</span>
                  </span>
                </button>
                {ouvert && x.lignes.length > 1 && (
                  <ul className="histoire__detail" aria-label="Geste par geste">
                    {[...x.lignes].reverse().slice(0, 60).map((l) => (
                      <li key={l.id}><button type="button" aria-pressed={regard?.jusqua === l.id} onClick={() => voir(x, l)}><span>{heure(l.moment)}</span>{l.quoi || "Modification"}</button></li>
                    ))}
                  </ul>
                )}
              </li>
            );
          })}
          <li className="histoire__fin">
            {moments.length > combien
              ? <button type="button" className="fr-link fr-text--sm" onClick={() => setCombien(combien + 30)}>Voir plus ancien</button>
              : <>Classeur créé {horodatage(c.creeLe)}{c.creePar ? ` par ${qui(c.creePar)}` : ""}{c.origineNom ? `, depuis « ${c.origineNom} »` : ""}. L'historique remonte à un mois.</>}
          </li>
        </ol>
      )}
    </VoletTableur>
  );
}
