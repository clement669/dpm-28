/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §NAVIGATION-ROUTES — La navigation par l'adresse : « #/dossiers/12 », « #/carte/commune/28218 »…
 *
 * L'outil vit dans un cadre de Grist ; il n'a donc pas de « vraies » pages. Tout se joue après le
 * dièse de l'adresse : c'est ce qui permet au bouton Précédent de fonctionner, et à une page d'être
 * rouverte telle quelle.
 *
 * Trois choses à savoir avant de toucher à ce fichier :
 *   - le type Route énumère toutes les pages possibles, avec leurs paramètres ;
 *   - lireRoute traduit une adresse en Route, lienVers fait l'inverse ; les deux doivent rester en
 *     miroir (un test le vérifie pour la carte) ;
 *   - une adresse inconnue mène à l'accueil, jamais à une erreur.
 *
 * Pour ajouter une page : un cas dans Route, une ligne dans lireRoute, un cas dans lienVers, puis
 * l'affichage dans App.tsx (§DEMARRAGE-COQUILLE). Les liens n'ont de sens qu'à l'intérieur de
 * l'outil : l'adresse du cadre de Grist, elle, ne change pas.
 */
import { useEffect, useState } from "react";

/** Toutes les pages de l'outil. Les identifiants numériques sont les numéros de ligne Grist. */
export type Route =
  | { page: "accueil" }
  | { page: "mes-dossiers" }
  | { page: "dossier"; id: number }
  | { page: "bureau"; bureau: string }
  | { page: "division" }
  | { page: "pilotage" }
  | { page: "pilotage-agent"; id: number }
  | { page: "equipe" }
  | { page: "profil" }
  | { page: "etiquettes" }
  | { page: "reglages" }
  | { page: "installer" }
  | { page: "diagnostic" }
  | { page: "indicateurs" }
  | { page: "aide"; article?: string; ancre?: string }
  | { page: "technicien"; onglet?: string }
  | { page: "impression"; annee?: string }
  | { page: "conges"; id?: number }
  | { page: "calendrier"; evenement?: number }
  | { page: "modeles" }
  | { page: "annuaire"; cle?: string }
  /** Lot 15 bis : la carte ; cible « fiche/<clé> », « commune/<code INSEE> » ou « zone/<couche>/<clé> ». */
  | { page: "carte"; cible?: string }
  | { page: "courriers"; dossier?: number; campagne?: number }
  | { page: "organigramme" }
  /** 0.31.0 : la feuille de route (versions publiées et étapes à venir). */
  | { page: "feuille-de-route" }
  /** 0.34.0 : la carte scolaire (lot 22). */
  | { page: "carte-scolaire" }
  /** Lot 18 : le correcteur (règles, dictionnaire de la division, contestations). */
  | { page: "correcteur" }
  /** Lot 16 (0.20.0) : le registre du courrier départ ; un courrier ouvert, ou son papillon. */
  | { page: "registre"; id?: number; papillon?: boolean }
  /** 0.20.2 : la bibliothèque de procédures ; une procédure ouverte. */
  | { page: "procedures"; id?: number }
  /** 0.20.3 : les documents rédigés à plusieurs ; un document ouvert. */
  | { page: "documents"; id?: number }
  /** 0.111.0 : « Calculer », les classeurs de l'équipe ; un classeur ouvert. */
  | { page: "classeurs"; id?: number }
  /** 0.22.0 : la boîte à outils ; une famille (« pdf ») ou un outil (« assembler ») ouvert. */
  | { page: "outils"; famille?: string; outil?: string }
  /** 0.26.0 : mes listes (favoris, listes nommées, listes de l'équipe) ; une liste ouverte. */
  | { page: "listes"; id?: number }
  /** 0.103.0 : la boîte mail (logiciel seulement) ; un message ouvert par son adresse, pour une autre fenêtre. */
  | { page: "boite-mail"; message?: { compte: string; dossier: string; generation: number; uid: number } }
  /** 0.107.0 (§FICHIER-OUVERT) : un PDF, un courriel ou un rendez-vous ouvert depuis Windows (logiciel seulement). */
  | { page: "ouvert"; jeton: string };

/** §NAVIGATION-LIRE — Adresse → page. Les morceaux de l'adresse sont décodés ici, et ici seulement. */
export function lireRoute(hash: string): Route {
  const morceaux = hash.replace(/^#\/?/, "").split("/").filter(Boolean);
  if (morceaux[0] === "mes-dossiers") return { page: "mes-dossiers" };
  // Un numéro négatif : dossier créé hors ligne, pas encore enregistré dans Grist (lot 12).
  if (morceaux[0] === "dossiers" && Number.isInteger(Number(morceaux[1])) && Number(morceaux[1]) !== 0) return { page: "dossier", id: Number(morceaux[1]) };
  if (morceaux[0] === "bureaux" && (morceaux[1] === "1D" || morceaux[1] === "2D" || morceaux[1] === "Division")) return { page: "bureau", bureau: morceaux[1] };
  if (morceaux[0] === "division") return { page: "division" };
  if (morceaux[0] === "pilotage" && Number(morceaux[1]) > 0) return { page: "pilotage-agent", id: Number(morceaux[1]) };
  if (morceaux[0] === "pilotage") return { page: "pilotage" };
  if (morceaux[0] === "equipe") return { page: "equipe" };
  if (morceaux[0] === "profil") return { page: "profil" };
  if (morceaux[0] === "etiquettes") return { page: "etiquettes" };
  if (morceaux[0] === "reglages") return { page: "reglages" };
  if (morceaux[0] === "installer") return { page: "installer" };
  if (morceaux[0] === "diagnostic") return { page: "diagnostic" };
  if (morceaux[0] === "indicateurs") return { page: "indicateurs" };
  if (morceaux[0] === "technicien" && morceaux[1] === "impression") return { page: "impression", annee: morceaux[2] };
  if (morceaux[0] === "technicien") return { page: "technicien", onglet: morceaux[1] };
  if (morceaux[0] === "conges") return { page: "conges", id: Number(morceaux[1]) > 0 ? Number(morceaux[1]) : undefined };
  if (morceaux[0] === "calendrier") return { page: "calendrier", evenement: morceaux[1] === "evenement" && Number(morceaux[2]) > 0 ? Number(morceaux[2]) : undefined };
  if (morceaux[0] === "modeles") return { page: "modeles" };
  if (morceaux[0] === "annuaire") return { page: "annuaire", cle: morceaux[1] ? decodeURIComponent(morceaux[1]) : undefined };
  if (morceaux[0] === "carte") return { page: "carte", cible: morceaux.length > 1 ? morceaux.slice(1).map(decodeURIComponent).join("/") : undefined };
  if (morceaux[0] === "courriers") {
    if (morceaux[1] === "campagne" && Number(morceaux[2]) > 0) return { page: "courriers", campagne: Number(morceaux[2]) };
    return morceaux[1] === "dossier" && Number(morceaux[2]) > 0 ? { page: "courriers", dossier: Number(morceaux[2]) } : { page: "courriers" };
  }
  if (morceaux[0] === "organigramme") return { page: "organigramme" };
  if (morceaux[0] === "feuille-de-route") return { page: "feuille-de-route" };
  if (morceaux[0] === "carte-scolaire") return { page: "carte-scolaire" };
  if (morceaux[0] === "correcteur") return { page: "correcteur" };
  if (morceaux[0] === "registre") return { page: "registre", id: Number(morceaux[1]) > 0 ? Number(morceaux[1]) : undefined, papillon: morceaux[2] === "papillon" };
  if (morceaux[0] === "documents") return { page: "documents", id: Number(morceaux[1]) > 0 ? Number(morceaux[1]) : undefined };
  if (morceaux[0] === "classeurs") return { page: "classeurs", id: Number(morceaux[1]) > 0 ? Number(morceaux[1]) : undefined };
  if (morceaux[0] === "procedures") return { page: "procedures", id: Number(morceaux[1]) > 0 ? Number(morceaux[1]) : undefined };
  if (morceaux[0] === "listes") return { page: "listes", id: Number(morceaux[1]) > 0 ? Number(morceaux[1]) : undefined };
  if (morceaux[0] === "boite-mail") {
    const [, quoi, compte, dossier, generation, uid] = morceaux;
    return quoi === "message" && compte && dossier && Number(generation) > 0 && Number(uid) > 0 ? { page: "boite-mail", message: { compte, dossier: decodeURIComponent(dossier), generation: Number(generation), uid: Number(uid) } } : { page: "boite-mail" };
  }
  if (morceaux[0] === "ouvert" && /^o\d{1,9}$/.test(morceaux[1] ?? "")) return { page: "ouvert", jeton: morceaux[1] };
  if (morceaux[0] === "outils") return morceaux[1] === "famille" ? { page: "outils", famille: morceaux[2] } : { page: "outils", outil: morceaux[1] };
  if (morceaux[0] === "aide") return { page: "aide", article: morceaux[1], ancre: morceaux[2] };
  return { page: "accueil" };
}

/**
 * §NAVIGATION-LIEN — Page → adresse. Toujours passer par cette fonction pour fabriquer un lien interne :
 * elle encode ce qui doit l'être (une clé d'annuaire contient des deux-points, un nom de zone des espaces).
 */
export function lienVers(r: Route): string {
  switch (r.page) {
    case "mes-dossiers":
      return "#/mes-dossiers";
    case "dossier":
      return `#/dossiers/${r.id}`;
    case "bureau":
      return `#/bureaux/${r.bureau}`;
    case "division":
      return "#/division";
    case "pilotage":
      return "#/pilotage";
    case "pilotage-agent":
      return `#/pilotage/${r.id}`;
    case "equipe":
      return "#/equipe";
    case "profil":
      return "#/profil";
    case "etiquettes":
      return "#/etiquettes";
    case "reglages":
      return "#/reglages";
    case "installer":
      return "#/installer";
    case "diagnostic":
      return "#/diagnostic";
    case "indicateurs":
      return "#/indicateurs";
    case "technicien":
      return `#/technicien${r.onglet ? `/${r.onglet}` : ""}`;
    case "impression":
      return `#/technicien/impression${r.annee ? `/${r.annee}` : ""}`;
    case "conges":
      return `#/conges${r.id ? `/${r.id}` : ""}`;
    case "calendrier":
      return `#/calendrier${r.evenement ? `/evenement/${r.evenement}` : ""}`;
    case "modeles":
      return "#/modeles";
    case "annuaire":
      return `#/annuaire${r.cle ? `/${encodeURIComponent(r.cle)}` : ""}`;
    case "carte":
      return `#/carte${r.cible ? `/${r.cible.split("/").map(encodeURIComponent).join("/")}` : ""}`;
    case "courriers":
      return r.campagne ? `#/courriers/campagne/${r.campagne}` : r.dossier ? `#/courriers/dossier/${r.dossier}` : "#/courriers";
    case "organigramme":
      return "#/organigramme";
    case "feuille-de-route":
      return "#/feuille-de-route";
    case "carte-scolaire":
      return "#/carte-scolaire";
    case "correcteur":
      return "#/correcteur";
    case "registre":
      return `#/registre${r.id ? `/${r.id}${r.papillon ? "/papillon" : ""}` : ""}`;
    case "procedures":
      return `#/procedures${r.id ? `/${r.id}` : ""}`;
    case "documents":
      return `#/documents${r.id ? `/${r.id}` : ""}`;
    case "classeurs":
      return `#/classeurs${r.id ? `/${r.id}` : ""}`;
    case "listes":
      return `#/listes${r.id ? `/${r.id}` : ""}`;
    case "boite-mail":
      // Le programme n'ouvre une fenêtre que sur une adresse simple : j'encode aussi !'()*~.
      return r.message ? `#/boite-mail/message/${r.message.compte}/${encodeURIComponent(r.message.dossier).replace(/[!'()*~]/g, (x) => `%${x.charCodeAt(0).toString(16).toUpperCase()}`)}/${r.message.generation}/${r.message.uid}` : "#/boite-mail";
    case "ouvert":
      return `#/ouvert/${r.jeton}`;
    case "outils":
      return r.famille ? `#/outils/famille/${r.famille}` : `#/outils${r.outil ? `/${r.outil}` : ""}`;
    case "aide":
      return `#/aide${r.article ? `/${r.article}` : ""}${r.ancre ? `/${r.ancre}` : ""}`;
    default:
      return "#/";
  }
}

/** Va à une page. Le changement d'adresse suffit : useRoute s'en aperçoit et l'écran suit. */
export function aller(r: Route): void {
  window.location.hash = lienVers(r);
}

/** La page courante, tenue à jour au fil des changements d'adresse ; chaque changement remonte en haut de page. */
/**
 * §NAVIGATION-ENVELOPPE — Le changement de page passe par cette enveloppe. Dans le widget, elle ne fait
 * qu'appliquer le changement ; le logiciel pour Windows la remplace pour une transition douce entre les
 * pages (§POSTE-FLUIDITE).
 */
let enveloppe: (changer: () => void) => void = (changer) => changer();
export function envelopperNavigation(e: (changer: () => void) => void) {
  enveloppe = e;
}

export function useRoute(): Route {
  const [route, setRoute] = useState(() => lireRoute(window.location.hash));
  useEffect(() => {
    const changer = () =>
      enveloppe(() => {
        setRoute(lireRoute(window.location.hash));
        window.scrollTo({ top: 0 });
      });
    window.addEventListener("hashchange", changer);
    return () => window.removeEventListener("hashchange", changer);
  }, []);
  return route;
}
