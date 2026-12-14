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
import { estPrincipale, ouvrirDansUneFenetre } from "./fenetres";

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

/**
 * §POSTE-BOUTON-PLEIN-ECRAN — Fenêtre ordinaire : un bouton rond dans l'en-tête, à côté de la cloche, pour
 * passer en plein écran fenêtré sans avoir à connaître F11. En plein écran fenêtré, ce sont les commandes
 * ci-dessus qui prennent le relais.
 */
export function BoutonPleinEcran() {
  const [sansCadre, setSansCadre] = useState(estSansCadre);
  useEffect(() => surSansCadre(setSansCadre), []);
  if (sansCadre) return null;
  return (
    <button
      type="button"
      className="rond fr-icon-fullscreen-line"
      title="Plein écran fenêtré (F11)"
      aria-label="Passer en plein écran fenêtré"
      onClick={() => void basculerSansCadre()}
    />
  );
}

/** §POSTE-FENETRES-BOUTON — Lot F : la page affichée dans une nouvelle fenêtre (Ctrl Maj N). */
export function BoutonNouvelleFenetre() {
  const [erreur, setErreur] = useState("");
  return (
    <button
      type="button"
      className="rond fr-icon-window-2-line"
      title={erreur || "Ouvrir cette page dans une nouvelle fenêtre (Ctrl Maj N, ou Ctrl+clic sur un lien)"}
      aria-label="Ouvrir cette page dans une nouvelle fenêtre"
      onClick={() => void ouvrirDansUneFenetre().then(() => setErreur(""), (e: Error) => setErreur(`La fenêtre n'a pas pu s'ouvrir : ${e.message}`))}
    />
  );
}

export { estPrincipale };
