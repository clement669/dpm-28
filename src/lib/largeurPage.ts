/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §LARGEUR-PAGE — 0.83.1 : sur un grand écran (à partir de 1600 px), les pages de listes et de tableaux
 * prennent plus de largeur ; les pages de lecture (fiche d'un dossier, réglages, aide…) gardent la largeur
 * de lecture. Je décide ici, page par page, laquelle des deux largeurs s'applique ; la mise en forme est dans
 * src/styles/app.css (§STYLE-LARGEUR-PAGE).
 */
import type { Route } from "../navigation";

/** Les deux largeurs du contenu : « lecture » (78 rem, la largeur de toujours) ou « large » (listes, tableaux). */
export type LargeurPage = "lecture" | "large";

/**
 * Les pages faites surtout de listes, de tableaux, de tuiles ou de graphiques. Une page absente de cette liste
 * garde la largeur de lecture : c'est le choix prudent pour une page nouvelle.
 */
const PAGES_LARGES: ReadonlySet<Route["page"]> = new Set<Route["page"]>([
  "mes-dossiers", "bureau", "division", "pilotage", "pilotage-agent", "equipe", "etiquettes", "indicateurs",
  "technicien", "impression", "conges", "calendrier", "modeles", "annuaire", "courriers", "organigramme",
  "carte-scolaire", "registre", "boite-mail", "ouvert", "classeurs",
]);

/**
 * §LARGEUR-PAGE-CHOIX — La largeur d'une page. Les procédures et les documents sont larges en liste, mais une
 * procédure ou un document ouvert se lit : il garde la largeur de lecture. (Le registre reste large avec un
 * courrier ouvert : le courrier s'ouvre dans une fenêtre, par-dessus la liste ; son papillon, une feuille à
 * imprimer, garde la largeur de lecture.)
 */
export function largeurPage(route: Route): LargeurPage {
  if (route.page === "registre" && route.papillon) return "lecture";
  if (PAGES_LARGES.has(route.page)) return "large";
  if ((route.page === "procedures" || route.page === "documents") && !route.id) return "large";
  return "lecture";
}
