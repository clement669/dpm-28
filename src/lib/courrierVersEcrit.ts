/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §COURRIER-VERS-ECRIT — Version 0.52.0 : un courrier de « Courriers » devient un document de
 * « Rédiger » (étape c de la réunion des deux outils). Rien ne se perd : l'en-tête (agents qui
 * suivent l'affaire, adresse du destinataire sous la date), l'objet, le texte et ses champs, la
 * mise en forme (gras, italique, souligné, puces), le bloc de signature décalé à droite, les
 * correspondances des champs inconnus, « Madame le Maire », les destinataires cochés, le courrier
 * par commune et le numéro du registre.
 */
import type { JSONContent } from "@tiptap/core";
import { versDocument } from "./noeudChamp";
import { Correspondances, Filtres, FILTRES_VIDES } from "./publipostage";
import { EtatPublipostage } from "./publipostageEcrit";

export interface CourrierAOuvrir {
  objet: string;
  texte: string;
  signature: string;
  correspondances?: Correspondances;
  maireAuMasculin?: boolean;
  choisis?: string[];
  parCommune?: boolean;
  filtres?: Filtres;
  registre?: number;
  ouverts?: string[];
  suivis?: string[];
  suiviTexte?: string | null;
  /** 0.56.0 : le modèle de courrier de l'équipe d'origine (table Courriers), pour l'enregistrer de nouveau. */
  modele?: number;
}

export function documentDepuisCourrier(c: CourrierAOuvrir): JSONContent {
  const contenu: JSONContent[] = [{ type: "enTete", attrs: { date: "", ville: "", suivis: c.suivis ?? [], suiviTexte: c.suiviTexte ?? null, service: null, adresse: true } }];
  // §OBJET-GRAS — 0.93.0 (souhait de Clément) : toute la ligne d'objet en gras, pas seulement « Objet : ».
  const gras = (n: JSONContent): JSONContent => ({ ...n, marks: [...(n.marks ?? []).filter((x) => x.type !== "bold"), { type: "bold" }] });
  const objet = (versDocument(c.objet, true).content?.[0]?.content ?? []).map(gras);
  if (objet.length) contenu.push({ type: "paragraph", content: [{ type: "text", text: "Objet : ", marks: [{ type: "bold" }] }, ...objet] }, { type: "paragraph" });
  contenu.push(...(versDocument(c.texte).content ?? []));
  if (c.signature.trim()) {
    contenu.push({ type: "paragraph" });
    for (const n of versDocument(c.signature).content ?? []) contenu.push(n.type === "paragraph" ? { ...n, attrs: { ...(n.attrs ?? {}), retrait: 9 } } : n);
  }
  const publipostage: EtatPublipostage = {
    filtres: c.filtres ?? FILTRES_VIDES,
    choisis: c.choisis ?? [],
    parCommune: c.parCommune ?? false,
    maireAuMasculin: c.maireAuMasculin ?? false,
    registre: c.registre ?? 0,
    ouverts: c.ouverts ?? [],
  };
  const attrs: Record<string, unknown> = { correspondances: c.correspondances && Object.keys(c.correspondances).length ? c.correspondances : null };
  if (publipostage.choisis.length || publipostage.registre || publipostage.maireAuMasculin || publipostage.parCommune || c.filtres) attrs.publipostage = publipostage;
  if (c.modele) attrs.modeleCourrier = c.modele;
  return { type: "doc", attrs, content: contenu };
}
