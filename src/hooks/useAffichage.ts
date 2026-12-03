/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §REGLAGES-AFFICHAGE — L'affichage d'une page (liste, calendrier, frise), selon les réglages de la personne.
 *
 * Si elle a choisi de rouvrir le dernier affichage utilisé, on le mémorise dans ses réglages à
 * chaque changement ; sinon, on lui propose toujours son affichage par défaut.
 */
/** Affichage d'une page (liste, calendrier, frise), selon les réglages personnels. */
import { useState } from "react";
import { useMagasin } from "../donnees/magasin";
import { Affichage, affichageInitial } from "../lib/parametres";

export function useAffichage(page: string): [Affichage, (a: Affichage) => void] {
  const m = useMagasin();
  const [affichage, setAffichage] = useState<Affichage>(() => affichageInitial(m.parametres, page));
  const changer = (a: Affichage) => {
    setAffichage(a);
    // Mémorisé seulement si la personne a choisi de rouvrir le dernier affichage utilisé.
    if (m.parametres.affichage.memoriser && m.parametres.affichage.derniers[page] !== a) {
      const p = { ...m.parametres, affichage: { ...m.parametres.affichage, derniers: { ...m.parametres.affichage.derniers, [page]: a } } };
      void m.enregistrerParametres(p).catch(() => undefined);
    }
  };
  return [affichage, changer];
}
