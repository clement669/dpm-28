/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §ICI — Version 0.28.0 (lot 17c) : « où j'en suis », pour le partager dans la messagerie.
 *
 * Chaque écran qui montre quelque chose de précis le déclare ici le temps qu'il est affiché : les
 * boutons des repères (étoile, Ranger, Envoyer) le font d'office, si bien qu'une fiche de
 * l'annuaire, un dossier, un écrit ou la carte sont connus sans rien ajouter. Le dernier déclaré
 * l'emporte (une fiche ouverte par-dessus l'annuaire, par exemple). Si rien n'est déclaré, c'est
 * la page elle-même : son adresse et son titre.
 *
 * Une source peut être une fonction, lue au moment voulu : la vue de la carte change sans cesse,
 * on la lit quand on partage (et, en direct, à chaque battement).
 */
import { useEffect, useRef } from "react";
import { lireRoute } from "../navigation";
import { decoderVue, Repere, repereCommune, repereDossier, repereEcrit, reperePage, reperePoint, repereVue } from "./reperes";
import { nomOutil } from "./marque";

type Source = Repere | (() => Repere);
const pile: { id: number; lire: () => Repere }[] = [];
let suivant = 1;
const abonnes = new Set<() => void>();
const prevenir = () => abonnes.forEach((f) => f());

/** Déclare une source ; la fonction rendue la retire. */
export function declarerIci(lire: () => Repere): () => void {
  const id = suivant++;
  pile.push({ id, lire });
  prevenir();
  return () => {
    const i = pile.findIndex((x) => x.id === id);
    if (i >= 0) pile.splice(i, 1);
    prevenir();
  };
}

/** Le nom des pages, quand rien de plus précis n'est déclaré. */
const PAGES: Record<string, string> = {
  accueil: "Accueil", "mes-dossiers": "Mes dossiers", division: "État de la division", pilotage: "Pilotage", indicateurs: "Indicateurs",
  equipe: "Gérer l'équipe", reglages: "Mes réglages", profil: "Mon profil", etiquettes: "Étiquettes", aide: "Aide", conges: "Congés",
  calendrier: "Calendrier", modeles: "Modèles", annuaire: "Annuaire", carte: "Carte", courriers: "Courriers", organigramme: "Organigramme",
  correcteur: "Correcteur", registre: "Registre du courrier", procedures: "Procédures", documents: "Documents", classeurs: "Classeurs", outils: "Boîte à outils", listes: "Mes listes",
};

/** Le titre de la page : son nom connu, ou son premier grand titre, sinon le nom de l'outil. */
function titrePage(): string {
  const page = lireRoute(window.location.hash).page;
  if (page === "bureau") {
    const bureau = (lireRoute(window.location.hash) as { bureau: string }).bureau;
    return bureau === "Division" ? "Dossiers de la division" : `Bureau ${bureau}`;
  }
  if (PAGES[page]) return PAGES[page];
  const h = document.querySelector("main h1, main .fr-h1, main .fr-h2, main h2");
  return (h?.textContent ?? "").replace(/\s+/g, " ").trim().slice(0, 80);
}

/** Où j'en suis, à cet instant. */
export function lireIci(): Repere {
  for (let i = pile.length - 1; i >= 0; i--) {
    try {
      return pile[i].lire();
    } catch {
      /* une source défaillante laisse la place à la précédente */
    }
  }
  return reperePage(window.location.hash || "#/", titrePage());
}

/** Être prévenu quand la source change (ouverture ou fermeture d'une fiche…). */
export function ecouterIci(f: () => void): () => void {
  abonnes.add(f);
  return () => abonnes.delete(f);
}

/** Déclare la source tant que le composant est affiché (et que « actif » le permet). */
export function useIci(source: Source, actif = true) {
  const courante = useRef(source);
  courante.current = source;
  useEffect(() => {
    if (!actif) return;
    return declarerIci(() => {
      const s = courante.current;
      return typeof s === "function" ? s() : s;
    });
  }, [actif]);
}

/* ———————————————————————————————— §ICI-GLISSER : un repère glissé jusqu'à la messagerie */

/** Le type des données glissées : un repère, en JSON. */
export const TYPE_GLISSE = "application/x-dpm-repere";

/** Pose un repère dans les données d'un glisser (en plus de ce que le navigateur y met déjà). */
export function glisserRepere(dt: DataTransfer, r: Repere) {
  try {
    dt.setData(TYPE_GLISSE, JSON.stringify(r));
  } catch {
    /* certains navigateurs refusent les types maison : le lien suffira */
  }
}

/** Le glisser porte-t-il quelque chose que la messagerie sait recevoir ? */
export const glissePortable = (dt: DataTransfer | null) => Boolean(dt && [...dt.types].some((t) => t === TYPE_GLISSE || t === "text/uri-list"));

/** Le repère glissé : le nôtre, ou à défaut un lien vers une page de l'outil. */
export function repereGlisse(dt: DataTransfer): Repere | null {
  const brut = dt.getData(TYPE_GLISSE);
  if (brut) {
    try {
      const r = JSON.parse(brut) as Repere;
      if (r && typeof r.type === "string" && r.cible) return r;
    } catch {
      /* données illisibles : on essaie le lien */
    }
  }
  const lien = dt.getData("text/uri-list").split("\n").find((l) => l && !l.startsWith("#"))?.trim() ?? "";
  try {
    const u = new URL(lien, window.location.href);
    if (u.origin === window.location.origin && u.hash.startsWith("#/")) return reperePage(decodeURIComponent(u.hash), dt.getData("text/plain").trim().slice(0, 80));
  } catch {
    /* pas un lien de l'outil */
  }
  return null;
}

/**
 * §ICI-ADRESSE — Version 0.29.5 (lot 19) : le repère que désigne une adresse de l'outil (« #/dossiers/12 »),
 * pour montrer un lien collé dans un message comme un repère. Les titres provisoires ci-dessous sont
 * remplacés à l'affichage par les vrais (titre du dossier, nom de l'école…), lus dans le document.
 * Renvoie null pour une adresse qui n'est pas de l'outil.
 */
export function repereDepuisAdresse(adresse: string): Repere | null {
  let a = adresse.trim();
  try {
    if (/^https?:\/\//.test(a)) {
      const u = new URL(a);
      const ici = new URL(window.location.href);
      if (u.origin !== ici.origin || u.pathname !== ici.pathname || !u.hash.startsWith("#/")) return null;
      a = u.hash;
    }
    if (!a.startsWith("#/")) return null;
    const x = decodeURIComponent(a.slice(2)).split("/");
    const n = Number(x[1]);
    if (x[0] === "dossiers" && Number.isInteger(n) && n > 0) return repereDossier({ id: n, titre: "Dossier" });
    if ((x[0] === "procedures" || x[0] === "documents") && Number.isInteger(n) && n > 0) return repereEcrit({ id: n, titre: "", nature: x[0] === "procedures" ? "Procédure" : "Document" });
    if (x[0] === "annuaire" && x[1]) return { type: "fiche", cible: { cle: x.slice(1).join("/") }, titre: "Fiche de l'annuaire", detail: "" };
    if (x[0] === "carte" && x[1] === "commune" && x[2]) return repereCommune(x[2], `Commune ${x[2]}`);
    if (x[0] === "carte" && x[1] === "point" && x[2]) {
      const [lat, lon] = x[2].split(",").map(Number);
      if (Number.isFinite(lat) && Number.isFinite(lon)) return reperePoint(lat, lon, x.slice(3).join("/"));
    }
    if (x[0] === "carte" && x[1] === "vue" && x[2]) {
      const v = decoderVue(x[2]);
      if (v) return repereVue(v, "Vue de la carte", "Carte");
    }
    return reperePage(a, PAGES[x[0]] || nomOutil());
  } catch {
    return null;
  }
}

/** Les adresses de l'outil citées dans un texte, sans doublon, trois au plus. */
export function reperesDuTexte(texte: string): Repere[] {
  const vus = new Set<string>();
  const res: Repere[] = [];
  for (const x of texte.matchAll(/(?:https?:\/\/|#\/)[^\s<>"]+[^\s<>".,;:!?)\]']/g)) {
    const r = repereDepuisAdresse(x[0]);
    if (!r) continue;
    const cle = `${r.type}:${JSON.stringify(r.cible)}`;
    if (vus.has(cle)) continue;
    vus.add(cle);
    res.push(r);
    if (res.length === 3) break;
  }
  return res;
}
