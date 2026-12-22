/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §BOITE-EN-SERIE (traitements) — Version 0.96.0 : ce que font, sans écran, les outils d'une recette
 * appliquée à plusieurs fichiers d'un coup (§BOITE-EN-SERIE). Chaque traitement reçoit un fichier et
 * en rend un, comme l'écran de l'outil le ferait avec ses réglages par défaut. Quand l'outil n'a rien
 * à changer (PDF qui a déjà son texte, déjà léger, sans endroit à remplir), le fichier passe tel quel
 * et une note le dit.
 */
import { genreFichier } from "../lib/boiteOutils";
import { nomDerive } from "../lib/pages";
import type { SurAvance } from "./numerisation";

export interface Etape {
  fichier: File;
  /** Ce que l'outil a fait, ou pourquoi il n'a rien changé. */
  note: string;
}

const pdf = (octets: Uint8Array, nom: string) => new File([octets as BlobPart], nom, { type: "application/pdf" });

export async function traiter(outil: string, fichier: File, surAvance: SurAvance = () => {}): Promise<Etape> {
  const octets = new Uint8Array(await fichier.arrayBuffer());
  if (outil === "cherchable") {
    const n = await import("./numerisation");
    if (genreFichier(fichier) === "pdf" && (await n.analyserPdf(octets)).numerique) return { fichier, note: "avait déjà son texte" };
    const r = await n.rendreCherchable(genreFichier(fichier) === "pdf" ? octets : fichier, fichier.name.replace(/\.[^.]+$/, ""), surAvance);
    return { fichier: pdf(r.octets, nomDerive(fichier.name, "cherchable")), note: "texte reconnu" };
  }
  if (outil === "alleger") {
    const { alleger } = await import("./pdfOutils");
    // Le niveau « Standard » de l'outil (150 points par pouce).
    const r = await alleger(octets, 150, 0.72, surAvance);
    if (r.octets.length >= fichier.size * 0.97) return { fichier, note: "déjà léger" };
    return { fichier: pdf(r.octets, nomDerive(fichier.name, "allégé")), note: `${Math.round((1 - r.octets.length / fichier.size) * 100)} % plus léger` };
  }
  if (outil === "ameliorer") {
    // §BOITE-AMELIORER : en série, l'outil choisit les réglages de chaque page, au poids Standard.
    const { ameliorerFichier } = await import("./amelioration");
    const { decrireReglages } = await import("../lib/amelioration");
    const r = await ameliorerFichier(fichier, null, "standard", surAvance);
    return { fichier: r.fichier, note: r.reglages.length === 1 ? decrireReglages(r.reglages[0]) : `${r.reglages.length} pages, réglées une à une` };
  }
  if (outil === "drapeau") {
    // §BOITE-DRAPEAU : en série, chaque page reçoit le drapeau trouvé seul ; sans drapeau, rien ne change.
    const { recolorerAuto } = await import("./drapeau");
    const r = await recolorerAuto(fichier, surAvance);
    if (!r.pages.length) return { fichier, note: "aucun drapeau reconnu" };
    return { fichier: r.fichier, note: r.pages.length === 1 && genreFichier(fichier) === "image" ? "drapeau en couleurs" : `drapeau en couleurs (page${r.pages.length > 1 ? "s" : ""} ${r.pages.join(", ")})` };
  }
  if (outil === "formulaire") {
    const f = await import("./formulairePdf");
    const champs = await f.repererChamps(octets, surAvance);
    if (!champs.length) return { fichier, note: "aucun endroit à remplir repéré" };
    return { fichier: pdf(await f.ecrireFormulaire(octets, champs), nomDerive(fichier.name, "à remplir")), note: `${champs.length} champ${champs.length > 1 ? "s" : ""}` };
  }
  throw new Error(`l'outil « ${outil} » demande vos réglages : il ne se lance pas en série`);
}
