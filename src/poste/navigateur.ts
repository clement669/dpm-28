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
 *   - un fichier produit par l'outil va dans les Téléchargements, avec un bandeau « Ouvrir » ;
 *   - un document ouvert par window.open s'ouvre dans son application habituelle (Acrobat…).
 */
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

// ---------------------------------------------------------------- le bandeau

let bandeau: HTMLDivElement | null = null;
let minuteur = 0;

/** Un petit bandeau en bas de la fenêtre, à la manière de la barre de téléchargements d'un navigateur. */
function annoncer(texte: string, erreur: boolean, chemin?: string) {
  bandeau?.remove();
  window.clearTimeout(minuteur);
  const b = document.createElement("div");
  b.className = `poste-bandeau fr-alert fr-alert--sm ${erreur ? "fr-alert--error" : "fr-alert--success"}`;
  b.setAttribute("role", erreur ? "alert" : "status");
  const p = document.createElement("p");
  p.textContent = texte;
  b.append(p);
  if (chemin) {
    const ouvrir = document.createElement("button");
    ouvrir.type = "button";
    ouvrir.className = "fr-btn fr-btn--sm fr-btn--secondary";
    ouvrir.textContent = "Ouvrir";
    ouvrir.onclick = () => void ouvrirChemin(chemin).catch((e) => annoncer((e as Error).message, true));
    b.append(ouvrir);
  }
  const fermer = document.createElement("button");
  fermer.type = "button";
  fermer.className = "fr-btn--close fr-btn";
  fermer.title = "Fermer";
  fermer.textContent = "Fermer";
  fermer.onclick = () => b.remove();
  b.append(fermer);
  document.body.append(b);
  bandeau = b;
  minuteur = window.setTimeout(() => b.remove(), erreur ? 15000 : 10000);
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
  void ouvrirLien(href).catch((e) => annoncer((e as Error).message, true));
}

// ---------------------------------------------------------------- l'interception

/** Traite le clic sur un lien ; renvoie vrai si le logiciel s'en est chargé. */
function traiter(a: HTMLAnchorElement, adresseDocument: () => string): boolean {
  const href = a.href;
  if (!href) return false;
  const g = gesteDuLien(href, adresseDocument(), location.origin);
  if (g.type === "fichier-local") {
    void enregistrer(href, a.download);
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
