/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §DIAGNOSTIC-NAVIGATEUR — Les vérifications faites dans le navigateur, pour la page Diagnostic :
 * la police Marianne est-elle chargée, les icônes s'affichent-elles, aucune ressource n'est-elle
 * venue d'ailleurs ?
 */
import { EtatVerification } from "../components/Verification";
import { ressourcesExternes } from "./diagnostic";

function messageErreur(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

export async function verifierPolice(): Promise<EtatVerification> {
  try {
    await document.fonts.load("400 1rem Marianne");
    await document.fonts.load("700 1rem Marianne");
    return document.fonts.check("400 1rem Marianne") && document.fonts.check("700 1rem Marianne")
      ? { statut: "ok", message: "La police Marianne est chargée depuis le widget lui-même." }
      : { statut: "erreur", message: "La police Marianne n'a pas pu être chargée : le texte s'affiche avec une police de secours." };
  } catch (e) {
    return { statut: "erreur", message: messageErreur(e) };
  }
}

export async function verifierIcones(): Promise<EtatVerification> {
  const essai = document.createElement("span");
  essai.className = "fr-icon-team-line";
  essai.style.position = "absolute";
  essai.style.visibility = "hidden";
  document.body.appendChild(essai);
  try {
    const style = getComputedStyle(essai, "::before");
    const masque = style.getPropertyValue("mask-image") || style.getPropertyValue("-webkit-mask-image");
    const adresse = /url\(["']?([^"')]+)["']?\)/.exec(masque)?.[1];
    if (!adresse) return { statut: "erreur", message: "Les styles des icônes ne sont pas chargés." };
    const reponse = await fetch(adresse);
    return reponse.ok
      ? { statut: "ok", message: "Les icônes sont servies avec le widget." }
      : { statut: "erreur", message: `Le fichier d'icône est introuvable (code ${reponse.status}).` };
  } catch (e) {
    return { statut: "erreur", message: messageErreur(e) };
  } finally {
    essai.remove();
  }
}

export function verifierRessources(): EtatVerification {
  // Les échanges de données (pièces jointes, calendrier scolaire officiel…) ne comptent pas :
  // seuls le code, les polices et les icônes doivent venir de l'adresse du widget.
  const adresses = (performance.getEntriesByType("resource") as PerformanceResourceTiming[])
    .filter((r) => !["fetch", "xmlhttprequest", "beacon"].includes(r.initiatorType))
    // Fond de carte officiel de l'IGN (lot 14) : une donnée publique, pas du code.
    .filter((r) => !r.name.startsWith("https://data.geopf.fr/"))
    .map((r) => r.name);
  const externes = ressourcesExternes(adresses, location.origin);
  return externes.length === 0
    ? { statut: "ok", message: `${adresses.length} ressource(s) chargée(s) (code, polices, icônes), toutes depuis l'adresse du widget.` }
    : { statut: "attention", message: `Ressource(s) extérieure(s) : ${externes.join(", ")}` };
}
