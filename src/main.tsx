/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §DEMARRAGE-POINT-ENTREE — Le tout premier fichier exécuté : il monte l'application dans la page.
 *
 * Rien de savant ici. On charge le Système de design de l'État (styles, police Marianne, icônes),
 * puis notre propre feuille de styles, et l'on confie la balise « racine » d'index.html au
 * composant App. Le mode strict de React double certains appels en développement pour débusquer
 * les effets mal fermés ; il est sans effet une fois l'outil publié.
 */
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
/**
 * Le DSFR est embarqué avec le widget : aucune requête vers un serveur extérieur, ce qui compte
 * sur grist.numerique.gouv.fr, où les ressources distantes sont mal vues.
 */
import "@gouvfr/dsfr/dist/dsfr.min.css";
import "@gouvfr/dsfr/dist/utility/icons/icons.min.css";
import "./styles/app.css";
import { App } from "./App";
import { reprendreAuDemarrage, suivreLaPosition } from "./lib/reprise";
import { ReglagesPoste } from "./poste/ReglagesPoste";

// 0.29.11 (§REPRISE) : après un redémarrage imprévu, rouvrir la page où l'on était, avant tout affichage.
reprendreAuDemarrage();
suivreLaPosition();

// §DEMARRAGE-POSTE — Dans le logiciel pour Windows (construction « poste », voir poste/pilotage), on
// commence par les réglages du poste : l'adresse du document et les clés. Dans le widget, __POSTE__
// vaut false et Vite retire cette branche de la construction.
createRoot(document.getElementById("racine")!).render(
  <StrictMode>
    {__POSTE__ ? <ReglagesPoste /> : <App />}
  </StrictMode>,
);
