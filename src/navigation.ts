/**
 * Navigation par l'adresse (« #/dossiers/12 ») : le bouton Précédent fonctionne, et une page
 * peut être rouverte telle quelle.
 */
import { useEffect, useState } from "react";

export type Route =
  | { page: "accueil" }
  | { page: "mes-dossiers" }
  | { page: "dossier"; id: number }
  | { page: "diagnostic" };

export function lireRoute(hash: string): Route {
  const morceaux = hash.replace(/^#\/?/, "").split("/").filter(Boolean);
  if (morceaux[0] === "mes-dossiers") return { page: "mes-dossiers" };
  if (morceaux[0] === "dossiers" && Number(morceaux[1]) > 0) return { page: "dossier", id: Number(morceaux[1]) };
  if (morceaux[0] === "diagnostic") return { page: "diagnostic" };
  return { page: "accueil" };
}

export function lienVers(r: Route): string {
  switch (r.page) {
    case "mes-dossiers":
      return "#/mes-dossiers";
    case "dossier":
      return `#/dossiers/${r.id}`;
    case "diagnostic":
      return "#/diagnostic";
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
