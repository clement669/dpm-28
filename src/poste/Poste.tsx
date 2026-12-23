/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §POSTE-DEMARRAGE — Le démarrage du logiciel du poste : les réglages d'abord s'il en manque, puis l'outil.
 *
 * Une fois l'outil ouvert, les réglages restent accessibles par le pied de page (« Réglages du poste »,
 * adresse #/reglages-poste). Ils s'affichent alors par-dessus l'outil, qui reste ouvert derrière : pas
 * de reconnexion. Si l'on change de document ou de clé Grist, l'outil est rechargé en revenant.
 */
import { useEffect, useState } from "react";
import { App } from "../App";
import { EcranChargement } from "../components/EcranChargement";
import { installerNavigateurPoste } from "./navigateur";
import { installerDefilementDoux } from "./defilement";
import { installerFenetre } from "./fenetre";
import { installerFluidite } from "./fluidite";
import { installerBureau } from "./bureau";
import { estPrincipale, installerFenetres } from "./fenetres";
import { lireReglages, policeSysteme } from "./pont";
import { installerLienProfond } from "./lienProfond";
import { installerOuverture } from "./ouverture";
import { ReglagesPoste } from "./ReglagesPoste";
import { BandeauMiseAJour } from "./MiseAJour";
import { CompletionChamps } from "./CompletionChamps";
import { transport } from "../donnees/transport";
import { fournirPoliceSysteme } from "../lib/policeSysteme";

const ADRESSE_REGLAGES = "#/reglages-poste";

let adresseDocument = "";
let installe = false;

export function Poste() {
  // Une fois pour toutes, et seulement dans le logiciel (ce composant n'existe pas dans le widget).
  if (!installe) {
    installe = true;
    installerNavigateurPoste(() => adresseDocument);
    // §POSTE-POLICE-SYSTEME : l'Arial de Windows pour le PDF de Rédiger.
    fournirPoliceSysteme(policeSysteme);
    // Repère pour les styles propres au logiciel (§STYLE-POSTE-PLEIN-ECRAN).
    document.documentElement.classList.add("poste");
    installerDefilementDoux();
    installerFenetre();
    installerFluidite();
    // Lot F (§POSTE-FENETRES) : le rangement près de l'horloge ne concerne que la fenêtre principale.
    if (estPrincipale()) installerBureau();
    installerFenetres();
    // Lot H (§POSTE-LIEN-RECU) : « Ouvrir dans le logiciel », depuis le navigateur.
    if (estPrincipale()) {
      installerLienProfond();
      installerOuverture();
    }
    // Au démarrage, on ne rouvre pas les réglages même si c'était la dernière page vue (§REPRISE).
    if (location.hash === ADRESSE_REGLAGES) history.replaceState(null, "", "#/");
  }
  const [phase, setPhase] = useState<"lecture" | "reglages" | "outil">("lecture");
  const [reglagesOuverts, setReglagesOuverts] = useState(false);

  useEffect(() => {
    lireReglages()
      .then((r) => setPhase(r.serveur && r.document && r.cle_grist ? "outil" : "reglages"))
      .catch(() => setPhase("reglages"));
    const suivre = () => setReglagesOuverts(location.hash === ADRESSE_REGLAGES);
    window.addEventListener("hashchange", suivre);
    return () => window.removeEventListener("hashchange", suivre);
  }, []);

  useEffect(() => {
    if (phase === "outil") void transport.adresseDocument().then((a) => (adresseDocument = a), () => undefined);
  }, [phase]);

  if (phase === "lecture") return <EcranChargement />;
  if (phase === "reglages") {
    return (
      <ReglagesPoste
        onOuvrir={() => {
          if (location.hash === ADRESSE_REGLAGES) history.replaceState(null, "", "#/");
          setReglagesOuverts(false);
          setPhase("outil");
        }}
      />
    );
  }
  return (
    <>
      <div hidden={reglagesOuverts}>
        <App />
      </div>
      {!reglagesOuverts && estPrincipale() && <BandeauMiseAJour />}
      {/* §COMPLETION-CHAMPS : la suite d'Albert dans les zones de texte de tout l'outil. */}
      {!reglagesOuverts && <CompletionChamps />}
      {reglagesOuverts && (
        <ReglagesPoste
          dansLOutil
          onOuvrir={(modifie) => {
            if (modifie) {
              location.replace(location.href.split("#")[0] + "#/");
              location.reload();
            } else history.back();
          }}
        />
      )}
    </>
  );
}
