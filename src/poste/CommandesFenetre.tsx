/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §POSTE-COMMANDES-FENETRE — Les commandes de la fenêtre, au bout de l'en-tête, en plein écran fenêtré
 * seulement (la barre de titre de Windows n'est plus là pour les porter). Mêmes places et mêmes gestes que
 * celles de Windows : réduire, quitter le plein écran fenêtré, fermer.
 */
import { useEffect, useState } from "react";
import { basculerSansCadre, estSansCadre, fermerFenetre, reduireFenetre, surSansCadre } from "./fenetre";

export function CommandesFenetre() {
  const [sansCadre, setSansCadre] = useState(estSansCadre);
  useEffect(() => surSansCadre(setSansCadre), []);
  if (!sansCadre) return null;
  return (
    <div className="commandes-fenetre" role="group" aria-label="Fenêtre">
      <button type="button" className="commandes-fenetre__bouton fr-icon-subtract-line" title="Réduire" aria-label="Réduire la fenêtre" onClick={() => void reduireFenetre()} />
      <button type="button" className="commandes-fenetre__bouton fr-icon-window-line" title="Quitter le plein écran fenêtré (F11)" aria-label="Quitter le plein écran fenêtré" onClick={() => void basculerSansCadre()} />
      <button type="button" className="commandes-fenetre__bouton commandes-fenetre__bouton--fermer fr-icon-close-line" title="Fermer Pilotage DPM" aria-label="Fermer Pilotage DPM" onClick={() => void fermerFenetre()} />
    </div>
  );
}
