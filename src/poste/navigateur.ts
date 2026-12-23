/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §POSTE-NAVIGATEUR — Ce que le navigateur faisait pour l'outil, refait pour le logiciel du poste.
 *
 * L'outil a été écrit pour un navigateur : un lien « _blank » ouvre un onglet, un lien « download »
 * enregistre un fichier, window.open(blob) affiche un PDF. Le logiciel n'a ni onglets ni barre de
 * téléchargements. Plutôt que de retoucher chaque écran, j'intercepte ces gestes ici, une fois :
 *   - un lien vers l'extérieur s'ouvre dans le navigateur habituel (ou la messagerie, pour mailto:) ;
 *   - le téléchargement du document Grist passe par le programme, avec la clé ;
 *   - un fichier produit par l'outil va dans les Téléchargements, avec un toast « Ouvrir » ;
 *   - un document ouvert par window.open s'ouvre dans son application habituelle (Acrobat…).
 */
import { ecrireDepuisLien } from "./mail/redactions";
import { enregistrerFichier, gristTelecharger, ouvrirChemin, ouvrirFichier, ouvrirLien } from "./pont";

/** L'extension qui va avec un type de fichier, pour nommer un document sans nom. */
const EXTENSIONS: Record<string, string> = {
  "application/pdf": ".pdf",
  "text/html": ".html",
  "image/png": ".png",
  "image/jpeg": ".jpg",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": ".docx",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": ".xlsx",
  "text/csv": ".csv",
};

/** Ce qu'il faut faire d'une adresse, d'après sa forme (logique pure, testée dans src/lib/poste.test.ts). */
export type Geste =
  | { type: "document-grist"; chemin: string }
  | { type: "lien" }
  | { type: "fichier-local" }
  | { type: "interne" };

export function gesteDuLien(href: string, adresseDocument: string, origine: string): Geste {
  if (/^(blob|data):/i.test(href)) return { type: "fichier-local" };
  if (/^(mailto|tel):/i.test(href)) return { type: "lien" };
  if (!/^https?:/i.test(href)) return { type: "interne" };
  if (adresseDocument && href.startsWith(`${adresseDocument}/download`)) {
    return { type: "document-grist", chemin: href.slice(adresseDocument.length + 1).split("#")[0] };
  }
  return href.startsWith(origine) ? { type: "interne" } : { type: "lien" };
}

// ---------------------------------------------------------------- le toast

let bandeau: HTMLDivElement | null = null;
let minuteur = 0;

/**
 * §POSTE-TOAST-FICHIER — 0.72.0 : « Enregistré dans Téléchargements », en toast centré en haut de la
 * fenêtre, du même dessin que celui des mises à jour (§POSTE-TOAST-MAJ). Avant, c'était un bandeau
 * ajouté au bas de la page : il fallait descendre pour le voir. La souris dessus le retient.
 */
function annoncer(texte: string, erreur: boolean, chemin?: string) {
  bandeau?.remove();
  window.clearTimeout(minuteur);
  const duree = erreur ? 15000 : 8000;
  const b = document.createElement("div");
  b.className = `poste-bandeau maj-toast maj-toast--centre ${erreur ? "maj-toast--erreur" : "maj-toast--succes"}`;
  b.setAttribute("role", erreur ? "alert" : "status");
  const icone = document.createElement("span");
  icone.className = `maj-toast__icone ${erreur ? "fr-icon-error-warning-line" : "fr-icon-check-line"}`;
  icone.setAttribute("aria-hidden", "true");
  const corps = document.createElement("div");
  corps.className = "maj-toast__corps";
  // Le titre court, puis le nom du fichier en dessous.
  const [titre, ...reste] = texte.split(" : ");
  const t = document.createElement("p");
  t.className = "maj-toast__titre";
  t.textContent = reste.length ? titre : texte;
  corps.append(t);
  if (reste.length) {
    const d = document.createElement("p");
    d.className = "maj-toast__texte";
    d.textContent = reste.join(" : ");
    corps.append(d);
  }
  if (chemin) {
    const actions = document.createElement("div");
    actions.className = "maj-toast__actions";
    const ouvrir = document.createElement("button");
    ouvrir.type = "button";
    ouvrir.className = "maj-toast__bouton maj-toast__bouton--plein";
    ouvrir.textContent = "Ouvrir";
    ouvrir.onclick = () => {
      fermer();
      void ouvrirChemin(chemin).catch((e) => annoncer((e as Error).message, true));
    };
    actions.append(ouvrir);
    corps.append(actions);
  }
  const croix = document.createElement("button");
  croix.type = "button";
  croix.className = "maj-toast__fermer fr-icon-close-line";
  croix.title = "Fermer";
  croix.setAttribute("aria-label", "Fermer");
  const temps = document.createElement("span");
  temps.className = "maj-toast__temps";
  temps.style.setProperty("--duree", `${duree}ms`);
  temps.setAttribute("aria-hidden", "true");
  b.append(icone, corps, croix, temps);

  let restant = duree;
  let depuis = Date.now();
  function fermer() {
    window.clearTimeout(minuteur);
    b.classList.add("maj-toast--sortie");
    window.setTimeout(() => b.remove(), 220);
    if (bandeau === b) bandeau = null;
  }
  croix.onclick = fermer;
  // Retenu tant que la souris ou le clavier est dessus ; le temps restant repart ensuite.
  const retenir = () => {
    window.clearTimeout(minuteur);
    restant -= Date.now() - depuis;
    temps.classList.add("maj-toast__temps--retenu");
  };
  const relacher = () => {
    depuis = Date.now();
    temps.classList.remove("maj-toast__temps--retenu");
    minuteur = window.setTimeout(fermer, Math.max(restant, 1500));
  };
  b.addEventListener("mouseenter", retenir);
  b.addEventListener("mouseleave", relacher);
  document.body.append(b);
  bandeau = b;
  minuteur = window.setTimeout(fermer, duree);
}

const nomDuChemin = (chemin: string) => chemin.split(/[\\/]/).pop() ?? chemin;

async function enregistrer(href: string, nom: string) {
  try {
    const blob = await (await fetch(href)).blob();
    const chemin = await enregistrerFichier(blob, nom || `document${EXTENSIONS[blob.type] ?? ""}`);
    annoncer(`Enregistré dans Téléchargements : ${nomDuChemin(chemin)}`, false, chemin);
  } catch (e) {
    annoncer(`Le fichier n'a pas pu être enregistré : ${(e as Error).message}`, true);
  }
}

async function ouvrir(href: string) {
  try {
    const blob = await (await fetch(href)).blob();
    await ouvrirFichier(blob, `Pilotage DPM${EXTENSIONS[blob.type] ?? ""}`);
  } catch (e) {
    annoncer(`Le document n'a pas pu être ouvert : ${(e as Error).message}`, true);
  }
}

async function telechargerDocument(chemin: string) {
  annoncer("Téléchargement du document Grist…", false);
  try {
    const fichier = await gristTelecharger(chemin);
    annoncer(`Enregistré dans Téléchargements : ${nomDuChemin(fichier)}`, false, fichier);
  } catch (e) {
    annoncer(`Le document n'a pas pu être téléchargé : ${(e as Error).message}`, true);
  }
}

function lienExterne(href: string) {
  // 0.104.0 (§MAIL-REDACTIONS) : une adresse de courriel s'écrit dans la boîte mail, si une boîte est reliée.
  if (/^mailto:/i.test(href)) {
    void ecrireDepuisLien(href)
      .catch(() => false)
      .then((fait) => (fait ? undefined : ouvrirLien(href)))
      .catch((e) => annoncer((e as Error).message, true));
    return;
  }
  void ouvrirLien(href).catch((e) => annoncer((e as Error).message, true));
}

// ---------------------------------------------------------------- l'interception

/** Traite le clic sur un lien ; renvoie vrai si le logiciel s'en est chargé. */
function traiter(a: HTMLAnchorElement, adresseDocument: () => string): boolean {
  const href = a.href;
  if (!href) return false;
  const g = gesteDuLien(href, adresseDocument(), location.origin);
  if (g.type === "fichier-local") {
    // Passe qualité (0.82.0) : un document à « ouvrir » (lien vers un blob, nouvel onglet, sans nom de fichier)
    // s'ouvre dans son application, comme window.open ; seul un lien « download » enregistre le fichier.
    if (!a.hasAttribute("download") && a.target === "_blank") void ouvrir(href);
    else void enregistrer(href, a.download);
    return true;
  }
  if (g.type === "document-grist") {
    void telechargerDocument(g.chemin);
    return true;
  }
  if (g.type === "lien") {
    lienExterne(href);
    return true;
  }
  // Un lien interne (« #/dossiers », l'aide) reste dans la fenêtre ; un onglet de plus n'existe pas ici.
  if (a.target === "_blank" && !href.includes("#")) return true;
  return false;
}

/** Met en place l'interception, une fois, au démarrage du logiciel. */
export function installerNavigateurPoste(adresseDocument: () => string) {
  document.addEventListener(
    "click",
    (e) => {
      if (e.defaultPrevented || e.button !== 0) return;
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      // Dans un texte en cours d'écriture, un clic place le curseur.
      if (a?.closest(".ecrire-texte")) return e.preventDefault();
      if (a && traiter(a, adresseDocument)) e.preventDefault();
    },
    true,
  );
  // Les liens créés par le code et cliqués sans être posés dans la page (exports PDF, Excel, Word).
  const clicDOrigine = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function (this: HTMLAnchorElement) {
    if (!this.isConnected && traiter(this, adresseDocument)) return;
    clicDOrigine.call(this);
  };
  window.open = ((url?: string | URL) => {
    const href = url ? new URL(String(url), location.href).href : "";
    const g = gesteDuLien(href, adresseDocument(), location.origin);
    if (g.type === "fichier-local") void ouvrir(href);
    else if (g.type === "document-grist") void telechargerDocument(g.chemin);
    else if (g.type === "lien") lienExterne(href);
    return null;
  }) as typeof window.open;
}
