/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §MAIL-VEILLE — Version 0.103.0 : la boîte mail depuis le reste de l'outil. L'enveloppe de l'en-tête compte les
 * non lus de toutes les boîtes ; la fenêtre principale relève le courrier chaque minute et prévient Windows
 * d'un nouveau message (même réglage que les autres notifications du poste).
 */
import { useEffect } from "react";
import { notificationsWindows } from "../bureau";
import { DepartsMail } from "./DepartsMail";
import { rappelerAttentes } from "./regles";
import { INTERVALLE_RELEVE_MS, installerEcoute, lireComptes, nonLusTotal, releverTout, useMail } from "./magasin";

/** Une seule fenêtre relève : les autres reçoivent les compteurs. */
export function VeilleMail() {
  useEffect(() => {
    installerEcoute();
    const tour = () => void releverTout(notificationsWindows).catch(() => undefined).then(() => rappelerAttentes(notificationsWindows()));
    const depart = window.setTimeout(tour, 3000);
    const m = window.setInterval(tour, INTERVALLE_RELEVE_MS);
    window.addEventListener("online", tour);
    return () => {
      window.clearTimeout(depart);
      window.clearInterval(m);
      window.removeEventListener("online", tour);
    };
  }, []);
  return null;
}

export function EnveloppeMail() {
  const e = useMail();
  useEffect(() => {
    installerEcoute();
    void lireComptes().catch(() => undefined);
  }, []);
  const n = nonLusTotal(e);
  const texte = n ? `Boîte mail : ${n} non lu${n > 1 ? "s" : ""}` : "Boîte mail";
  return (
    <>
    <DepartsMail />
    <a className={`rond ${n ? "fr-icon-mail-unread-line" : "fr-icon-mail-line"}`} href="#/boite-mail" title={`${texte} (Ctrl 6)`} aria-label={texte}>
      {n > 0 && <span key={n} className="rond__pastille" aria-hidden="true">{n > 99 ? "99+" : n}</span>}
    </a>
    </>
  );
}
