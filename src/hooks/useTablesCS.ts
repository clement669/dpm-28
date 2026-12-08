/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §PREVISIONS-HOOK — Version 0.35.2 : les prévisions des directeurs et les photos de la carte
 * scolaire, lues à la demande (ces tables ne servent qu'à cette page : elles ne sont pas gardées en
 * mémoire avec le reste). Relues après chaque écriture de l'équipe, et par `recharger()`.
 */
import { useCallback, useEffect, useState } from "react";
import { useMagasin } from "../donnees/magasin";
import { transport } from "../donnees/transport";
import { Photo, versPhoto } from "../lib/photos";
import { Prevision, versPrevision } from "../lib/previsions";

export function useTablesCS() {
  const m = useMagasin();
  const [version, setVersion] = useState(0);
  const [previsions, setPrevisions] = useState<Prevision[]>([]);
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [manquantes, setManquantes] = useState(false);
  useEffect(() => {
    let actif = true;
    Promise.all([transport.lireTable("Previsions"), transport.lireTable("PhotosCarteScolaire")])
      .then(([p, f]) => {
        if (!actif) return;
        setPrevisions(p.map((l) => versPrevision(l as never)).filter((x) => x.uai && x.rentree));
        setPhotos(f.map((l) => versPhoto(l as never)).sort((a, b) => b.creeLe - a.creeLe));
        setManquantes(false);
      })
      // Le document n'a pas encore ces tables (« Mettre à jour le document ») : rien à montrer.
      .catch(() => actif && setManquantes(true));
    return () => {
      actif = false;
    };
  }, [version, m.derniereLecture]);
  const recharger = useCallback(() => setVersion((v) => v + 1), []);
  return { previsions, photos, manquantes, recharger };
}
