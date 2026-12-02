import { useEffect, useState } from "react";
import { useMagasin } from "../donnees/magasin";
import { EntreeHistorique } from "../donnees/modele";

/** Historique complet, relu à chaque mise à jour des données (null pendant le premier chargement). */
export function useHistorique(): EntreeHistorique[] | null {
  const m = useMagasin();
  const [h, setH] = useState<EntreeHistorique[] | null>(null);
  useEffect(() => {
    let actif = true;
    m.lireHistorique().then((x) => actif && setH(x)).catch(() => actif && setH([]));
    return () => {
      actif = false;
    };
  }, [m.derniereLecture]); // eslint-disable-line react-hooks/exhaustive-deps
  return h;
}
