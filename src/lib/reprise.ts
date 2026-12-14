/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §REPRISE — Version 0.29.11 : après un redémarrage imprévu, l'outil reprend là où l'on en était.
 *
 * L'outil ne se recharge jamais de lui-même (seuls les boutons « Recharger » le font). Mais Grist
 * recrée parfois le cadre du widget (reconnexion après une coupure de réseau ou une mise en veille,
 * document rechargé par le serveur), et le navigateur recharge un onglet qu'il avait mis en veille.
 * Le widget repartait alors de l'accueil. Désormais :
 *
 *  - l'outil note sans cesse où l'on en est : la page (l'adresse après le dièse), le défilement, et
 *    le champ de saisie en cours avec son texte. Toutes les secondes, et à chaque changement ;
 *  - au démarrage, si l'outil tournait encore il y a moins de 30 secondes dans cet onglet (ou s'il
 *    a été arrêté pendant qu'on regardait ailleurs, il y a moins de deux heures), il rouvre la même
 *    page, au même endroit, et remet le texte du champ en cours, sans rien dire ;
 *  - au-delà, ou dans un nouvel onglet, l'outil s'ouvre normalement sur l'accueil.
 *
 * Tout est gardé dans le stockage de l'onglet (sessionStorage) : rien ne passe d'un onglet à
 * l'autre, rien ne reste quand l'onglet est fermé, et rien ne part vers Grist. Jamais de mot de
 * passe ni de clé : seuls les champs de texte ordinaires, qui ont un identifiant, sont repris.
 *
 * Chaque redémarrage est noté sur le poste (vingt derniers, avec l'écart et la cause probable) :
 * le Diagnostic les montre, pour savoir s'ils sont fréquents et d'où ils viennent.
 */

const CLE = "pilotage-dpm:reprise";
const CLE_JOURNAL = "pilotage-dpm:redemarrages";
/** L'outil tournait encore il y a moins de… (le temps que Grist recrée le cadre et que l'outil revienne). */
export const SEUIL_VISIBLE_MS = 30_000;
/** … ou il s'est arrêté pendant qu'on regardait ailleurs (onglet caché), il y a moins de… */
export const SEUIL_MASQUE_MS = 2 * 3600_000;

export interface Champ {
  id: string;
  valeur: string;
  debut: number | null;
  fin: number | null;
  /** Lot J : de quoi retrouver le champ si son identifiant a changé (page rouverte plus tard). */
  repere?: string;
}

export interface Instantane {
  adresse: string;
  defilement: number;
  champ?: Champ;
  /** Dernier signe de vie de l'outil (ms). */
  quand: number;
  /** L'onglet était caché au dernier signe de vie. */
  masque: boolean;
}

export interface Redemarrage {
  quand: number;
  /** Temps écoulé depuis le dernier signe de vie (ms). */
  ecart: number;
  repris: boolean;
  /** Ce que le navigateur en dit : « navigate », « reload », « back_forward », et « veille » si l'onglet avait été mis en veille. */
  cause: string;
  adresse: string;
}

/** Faut-il reprendre ? (Fonction pure, testée.) */
export function fautIlReprendre(i: Instantane | null, maintenant: number, misEnVeille: boolean): boolean {
  if (!i) return false;
  const ecart = maintenant - i.quand;
  if (ecart < 0) return false;
  if (misEnVeille) return ecart < 12 * 3600_000;
  return ecart < (i.masque ? SEUIL_MASQUE_MS : SEUIL_VISIBLE_MS);
}

const lire = (): Instantane | null => {
  try {
    const v = JSON.parse(sessionStorage.getItem(CLE) ?? "null");
    return v && typeof v.adresse === "string" && typeof v.quand === "number" ? (v as Instantane) : null;
  } catch {
    return null;
  }
};
const ecrire = (i: Instantane) => {
  try {
    sessionStorage.setItem(CLE, JSON.stringify(i));
  } catch {
    /* stockage plein ou interdit : tant pis, l'outil repartira de l'accueil */
  }
};

export function lireJournal(): Redemarrage[] {
  try {
    const v = JSON.parse(localStorage.getItem(CLE_JOURNAL) ?? "[]");
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}
function noter(r: Redemarrage) {
  try {
    localStorage.setItem(CLE_JOURNAL, JSON.stringify([r, ...lireJournal()].slice(0, 20)));
  } catch {
    /* rien */
  }
}

/**
 * §REPRISE-CHAMP-REPERE — Lot J : les identifiants fabriqués par React changent quand une page est
 * rouverte plus tard ; le libellé ou le texte d'invite du champ, eux, restent.
 */
function repereDuChamp(c: HTMLInputElement | HTMLTextAreaElement): string | undefined {
  const echapper = (v: string) => v.replace(/["\\]/g, "\\$&");
  const etiquette = c.getAttribute("aria-label");
  if (etiquette) return `${c.tagName.toLowerCase()}[aria-label="${echapper(etiquette)}"]`;
  if (c.placeholder) return `${c.tagName.toLowerCase()}[placeholder="${echapper(c.placeholder)}"]`;
  if (c.name) return `${c.tagName.toLowerCase()}[name="${echapper(c.name)}"]`;
  return undefined;
}

/** Les champs que l'on reprend : du texte ordinaire, avec un identifiant, rien de secret. */
function champRepris(e: Element | null): Champ | undefined {
  if (!e || !e.id || /secret|secours|cle|clé|jeton|token|passe|password/i.test(e.id)) return undefined;
  if (e.closest("[data-sans-reprise], .export-pdf")) return undefined;
  const texte = e instanceof HTMLTextAreaElement || (e instanceof HTMLInputElement && ["text", "search", "email", "tel", "url", "number", ""].includes(e.type));
  if (!texte) return undefined;
  const c = e as HTMLInputElement | HTMLTextAreaElement;
  if (!c.value || c.value.length > 20_000 || c.readOnly || c.disabled) return undefined;
  let debut: number | null = null;
  let fin: number | null = null;
  try {
    debut = c.selectionStart;
    fin = c.selectionEnd;
  } catch {
    /* champ numérique : pas de sélection */
  }
  return { id: c.id, valeur: c.value, debut, fin, repere: repereDuChamp(c) };
}

/** L'état de la page à cet instant (exporté pour la zone « Reprendre », §REPRENDRE). */
export function capturer(): Instantane {
  return {
    adresse: location.hash,
    defilement: Math.round(window.scrollY),
    champ: champRepris(document.activeElement),
    quand: Date.now(),
    masque: document.visibilityState === "hidden",
  };
}

/** Ce qu'il reste à remettre (défilement, champ) une fois la page affichée. */
let enAttente: Instantane | null = null;

/**
 * §REPRISE-DEMARRAGE — À appeler avant d'afficher quoi que ce soit : si l'outil vient d'être
 * interrompu, l'adresse de la page est remise tout de suite, pour que l'outil s'ouvre directement
 * dessus (sans passer par l'accueil).
 */
export function reprendreAuDemarrage(maintenant = Date.now()): void {
  const avant = lire();
  const nav = (performance.getEntriesByType?.("navigation")[0] as PerformanceNavigationTiming | undefined)?.type ?? "";
  const misEnVeille = Boolean((document as Document & { wasDiscarded?: boolean }).wasDiscarded);
  if (!avant) return; // premier démarrage dans cet onglet
  const repris = fautIlReprendre(avant, maintenant, misEnVeille);
  // Une adresse explicite (un lien vers une page précise) l'emporte toujours.
  const adresseLibre = !location.hash || location.hash === "#" || location.hash === "#/";
  if (repris && adresseLibre && avant.adresse && avant.adresse !== location.hash) history.replaceState(history.state, "", avant.adresse);
  if (repris) enAttente = { ...avant, quand: maintenant };
  noter({ quand: maintenant, ecart: maintenant - avant.quand, repris, cause: misEnVeille ? "veille" : nav || "inconnue", adresse: repris ? avant.adresse : "" });
}

/**
 * §REPRISE-A-LA-DEMANDE — Lot J : rouvrir une page notée plus tôt (zone « Reprendre » de l'accueil),
 * au même endroit et avec le même texte dans le champ en cours. L'adresse donnée l'emporte sur celle
 * de l'instantané (la carte, par exemple, se rouvre sur sa vue exacte, gardée dans son adresse).
 */
export function reprendreA(i: Instantane, adresse = i.adresse): void {
  enAttente = { ...i, adresse, quand: Date.now() };
  if (location.hash !== adresse) location.hash = adresse;
  // La page s'affiche d'abord ; remettreLaVue patiente ensuite qu'elle soit assez haute.
  window.setTimeout(remettreLaVue, 50);
}

/**
 * §REPRISE-VUE — Une fois l'outil prêt : le défilement, puis le champ en cours. On attend que la page
 * soit assez haute (les données et la page arrivent en quelques instants) ; on renonce au bout de
 * cinq secondes, ou dès que la personne fait défiler, clique ou tape elle-même.
 */
export function remettreLaVue(): void {
  const cible = enAttente;
  if (!cible) return;
  let fini = false;
  const arreter = () => {
    fini = true;
    enAttente = null;
    for (const t of ["wheel", "touchstart", "keydown", "mousedown"]) window.removeEventListener(t, arreter, true);
  };
  for (const t of ["wheel", "touchstart", "keydown", "mousedown"]) window.addEventListener(t, arreter, { capture: true, passive: true });
  const debut = Date.now();
  // D'abord le champ (son texte peut filtrer la page, donc changer sa hauteur), puis le défilement.
  let champFait = !cible.champ;
  let depuisChamp = 0;
  let defilementFait = cible.defilement <= 0;
  const essayer = () => {
    if (fini) return;
    if (!champFait && cible.champ) {
      let e: Element | null = document.getElementById(cible.champ.id);
      if (!e && cible.champ.repere) {
        try {
          e = document.querySelector(cible.champ.repere);
        } catch {
          /* repère illisible : on s'en passe */
        }
      }
      if (e instanceof HTMLInputElement || e instanceof HTMLTextAreaElement) {
        if (!e.value && !e.readOnly && !e.disabled) {
          // Le champ est tenu par React : on passe par le réglage natif, puis l'événement « input ».
          const proto = e instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
          Object.getOwnPropertyDescriptor(proto, "value")?.set?.call(e, cible.champ.valeur);
          e.dispatchEvent(new Event("input", { bubbles: true }));
          e.focus({ preventScroll: true });
          try {
            if (cible.champ.debut !== null) e.setSelectionRange(cible.champ.debut, cible.champ.fin ?? cible.champ.debut);
          } catch {
            /* rien */
          }
        }
        champFait = true;
        depuisChamp = Date.now();
      } else if (Date.now() - debut > 3000) champFait = true;
    }
    if (champFait && !defilementFait && Date.now() - depuisChamp > 150) {
      const max = document.documentElement.scrollHeight - window.innerHeight;
      if (max >= cible.defilement - 2 || Date.now() - debut > 4500) {
        window.scrollTo({ top: Math.min(cible.defilement, Math.max(0, max)), behavior: "instant" as ScrollBehavior });
        defilementFait = true;
      }
    }
    if ((defilementFait && champFait) || Date.now() - debut > 6000) arreter();
    else window.setTimeout(essayer, 100);
  };
  window.setTimeout(essayer, 50);
}

/**
 * §REPRISE-SUIVI — Le relevé continu : toutes les secondes, et à chaque changement. Tant que la vue
 * reprise n'est pas encore remise, on garde l'ancien relevé (avec l'heure du jour) : un second
 * redémarrage dans l'intervalle reprendrait encore au bon endroit.
 */
export function suivreLaPosition(): () => void {
  let prochain = 0;
  const noterMaintenant = () => {
    ecrire(enAttente ? { ...enAttente, quand: Date.now(), masque: document.visibilityState === "hidden" } : capturer());
  };
  const bientot = () => {
    if (prochain) return;
    prochain = window.setTimeout(() => {
      prochain = 0;
      noterMaintenant();
    }, 250);
  };
  const horloge = window.setInterval(noterMaintenant, 1000);
  window.addEventListener("hashchange", noterMaintenant);
  window.addEventListener("scroll", bientot, { passive: true });
  document.addEventListener("input", bientot, true);
  document.addEventListener("focusin", bientot, true);
  document.addEventListener("visibilitychange", noterMaintenant);
  window.addEventListener("pagehide", noterMaintenant);
  noterMaintenant();
  return () => {
    window.clearInterval(horloge);
    window.removeEventListener("hashchange", noterMaintenant);
    window.removeEventListener("scroll", bientot);
    document.removeEventListener("input", bientot, true);
    document.removeEventListener("focusin", bientot, true);
    document.removeEventListener("visibilitychange", noterMaintenant);
    window.removeEventListener("pagehide", noterMaintenant);
  };
}
