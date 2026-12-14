/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §REPRENDRE-ZONE — Lot J : la zone « Reprendre » de l'accueil, et le carnet qui la nourrit.
 * Les règles (quelles cartes, quand elles se taisent) sont dans lib/reprendre.ts (§REPRENDRE).
 */
import { useEffect, useMemo, useState } from "react";
import { useMagasin } from "../donnees/magasin";
import { aujourdhui } from "../lib/dates";
import { lireIci } from "../lib/ici";
import { ICONES_REPERE, lienRepere } from "../lib/reperes";
import { accepter, Carte, choisirCartes, ecrireJournal, lireJournal, refuser } from "../lib/reprendre";
import { capturer, reprendreA } from "../lib/reprise";
import { lireRoute } from "../navigation";
import { BoutonAide } from "./Aide";

/** Les pages qui ne valent pas une carte « Là où vous étiez » (l'accueil lui-même, un dossier : il a la sienne). */
const SANS_CARTE = new Set(["accueil", "dossier", "bienvenue"]);

/**
 * §REPRENDRE-CARNET — Note, toutes les deux secondes et à chaque changement de page, la page où l'on
 * est (à l'état exact) et le dernier dossier ouvert. Monté une fois, dans la coquille de l'outil.
 */
export function useCarnetReprendre(email: string) {
  useEffect(() => {
    if (!email) return;
    const noter = () => {
      if (document.visibilityState === "hidden") return;
      const route = lireRoute(window.location.hash);
      const j = lireJournal(email);
      if (route.page === "dossier") {
        ecrireJournal(email, { ...j, dossier: { id: route.id, quand: Date.now() } });
        return;
      }
      if (SANS_CARTE.has(route.page)) return;
      const ici = lireIci();
      const instantane = capturer();
      // Le champ en cours n'a plus le curseur (on vient de cliquer ailleurs) : je garde son texte du moment.
      const avant = j.page?.instantane;
      if (!instantane.champ && avant?.champ && avant.adresse === instantane.adresse) {
        const e = document.getElementById(avant.champ.id);
        if ((e instanceof HTMLInputElement || e instanceof HTMLTextAreaElement) && e.value) instantane.champ = { ...avant.champ, valeur: e.value, debut: e.value.length, fin: e.value.length };
      }
      // La vue exacte de la carte vit dans son adresse ; ailleurs, l'adresse de la page.
      const lien = ici.type === "carte" ? lienRepere(ici) : instantane.adresse;
      ecrireJournal(email, { ...j, page: { instantane, lien: lien || instantane.adresse, titre: ici.titre || "Page", detail: ici.type === "page" ? "" : ici.detail, icone: ICONES_REPERE[ici.type] } });
    };
    const minuterie = window.setInterval(noter, 2000);
    window.addEventListener("hashchange", noter);
    return () => {
      window.clearInterval(minuterie);
      window.removeEventListener("hashchange", noter);
    };
  }, [email]);
}

/** La zone « Reprendre » : quatre cartes au plus, rien si rien n'est utile. */
export function Reprendre() {
  const m = useMagasin();
  const email = m.session.email;
  const [journal, setJournal] = useState(() => lireJournal(email));
  const maintenant = useMemo(() => Date.now(), [journal]); // eslint-disable-line react-hooks/exhaustive-deps
  const cartes = useMemo(
    () => (m.moi ? choisirCartes({ journal, moi: { id: m.moi.id, email: m.moi.email || email }, dossiers: m.dossiers, procedures: m.procedures, registre: m.registre, jour: aujourdhui(), maintenant }) : []),
    [journal, m.moi, m.dossiers, m.procedures, m.registre, email, maintenant],
  );
  if (!cartes.length) return null;

  const changer = (j: ReturnType<typeof lireJournal>) => {
    ecrireJournal(email, j);
    setJournal(j);
  };
  const ouvrir = (c: Carte, e: React.MouseEvent) => {
    changer(accepter(lireJournal(email), c.genre));
    // Ctrl+clic (nouvelle fenêtre, onglet) : le lien fait son travail ordinaire.
    if (c.page && !e.ctrlKey && !e.metaKey && !e.shiftKey && e.button === 0) {
      e.preventDefault();
      reprendreA(c.page.instantane, c.page.lien);
    }
  };

  return (
    <section className="reprendre" aria-labelledby="reprendre-titre">
      <h2 className="reprendre__titre" id="reprendre-titre">
        <span className="fr-icon-time-line fr-icon--sm" aria-hidden="true" /> Reprendre <BoutonAide cible="accueil#reprendre" />
      </h2>
      <ul className="reprendre__cartes">
        {cartes.map((c) => (
          <li key={c.genre} className={`reprendre__carte${c.genre === "suggestion" ? " reprendre__carte--suggestion" : ""}`}>
            <a className="reprendre__lien" href={c.lien} onClick={(e) => ouvrir(c, e)}>
              <span className={`reprendre__icone ${c.icone}`} aria-hidden="true" />
              <span className="reprendre__textes">
                <span className="reprendre__sur">
                  {c.genre === "suggestion" && <span className="fr-icon-sparkling-2-line fr-icon--xs" aria-hidden="true" />}
                  {c.sur}
                </span>
                <span className="reprendre__nom">{c.titre}</span>
                <span className="reprendre__detail">{c.detail}</span>
              </span>
            </a>
            <button type="button" className="reprendre__fermer fr-icon-close-line" title="Pas maintenant" aria-label={`Pas maintenant : ${c.titre}`} onClick={() => changer(refuser(lireJournal(email), c, Date.now()))} />
          </li>
        ))}
      </ul>
    </section>
  );
}
