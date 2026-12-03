/**
 * Navigation par l'adresse (« #/dossiers/12 ») : le bouton Précédent fonctionne, et une page
 * peut être rouverte telle quelle.
 */
import { useEffect, useState } from "react";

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
  | { page: "carte"; cible?: string };

export function lireRoute(hash: string): Route {
  const morceaux = hash.replace(/^#\/?/, "").split("/").filter(Boolean);
  if (morceaux[0] === "mes-dossiers") return { page: "mes-dossiers" };
  // Un numéro négatif : dossier créé hors ligne, pas encore enregistré dans Grist (lot 12).
  if (morceaux[0] === "dossiers" && Number.isInteger(Number(morceaux[1])) && Number(morceaux[1]) !== 0) return { page: "dossier", id: Number(morceaux[1]) };
  if (morceaux[0] === "bureaux" && (morceaux[1] === "1D" || morceaux[1] === "2D")) return { page: "bureau", bureau: morceaux[1] };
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
  if (morceaux[0] === "aide") return { page: "aide", article: morceaux[1], ancre: morceaux[2] };
  return { page: "accueil" };
}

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
    case "aide":
      return `#/aide${r.article ? `/${r.article}` : ""}${r.ancre ? `/${r.ancre}` : ""}`;
    default:
      return "#/";
  }
}

export function aller(r: Route): void {
  window.location.hash = lienVers(r);
}

export function useRoute(): Route {
  const [route, setRoute] = useState(() => lireRoute(window.location.hash));
  useEffect(() => {
    const changer = () => {
      setRoute(lireRoute(window.location.hash));
      window.scrollTo({ top: 0 });
    };
    window.addEventListener("hashchange", changer);
    return () => window.removeEventListener("hashchange", changer);
  }, []);
  return route;
}
