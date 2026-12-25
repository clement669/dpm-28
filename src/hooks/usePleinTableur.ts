/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §TABLEUR-PLEIN — Version 0.113.0 : le tableur en plein écran. L'en-tête de l'outil et celui du classeur s'effacent ;
 * du premier ne reste que le bouton du menu, posé dans le coin, avec toutes les pages (§BARRE-MENU).
 *
 * Le navigateur est prié de passer lui aussi en plein écran, ce qui cache ses onglets et la barre de Grist. Grist
 * peut le refuser à un widget : le tableur prend alors toute la place du widget, sans rien dire de plus.
 */
import { useCallback, useEffect, useState } from "react";

const CLASSE = "tableur-plein";

export function usePleinTableur(): { oui: boolean; basculer: () => void } {
  const [oui, setOui] = useState(false);
  useEffect(() => {
    if (!oui) return;
    const racine = document.documentElement;
    let obtenu = Boolean(document.fullscreenElement);
    racine.classList.add(CLASSE);
    // Échap fait sortir le navigateur du plein écran : le tableur en sort avec lui.
    const suivre = () => {
      if (document.fullscreenElement) obtenu = true;
      else if (obtenu) setOui(false);
    };
    document.addEventListener("fullscreenchange", suivre);
    return () => {
      document.removeEventListener("fullscreenchange", suivre);
      racine.classList.remove(CLASSE);
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
    };
  }, [oui]);
  const basculer = useCallback(() => {
    if (!oui) void document.documentElement.requestFullscreen?.().catch(() => undefined);
    setOui(!oui);
  }, [oui]);
  return { oui, basculer };
}
