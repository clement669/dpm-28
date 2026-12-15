/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §ECRITS-MODELES-DOCUMENT — « Enregistrer comme modèle » : un document de Rédiger, tel quel, devient un
 * point de départ pour toute l'équipe (titres, mise en page, en-tête, images, champs, signature).
 *
 * Le modèle est rangé dans la table des modèles de courrier (Courriers), source « Document », le document
 * entier dans la colonne Texte : rien à ajouter au document Grist. Il est proposé dans « Nouveau document »,
 * en tête. Un document né d'un modèle s'en souvient (attribut modeleDocument) : on peut alors mettre ce
 * modèle à jour, ou le retirer. Ce qui est propre au document (les personnes qui suivent l'affaire dans
 * l'en-tête, le tableur et la liste du publipostage) n'est pas gardé dans le modèle.
 */
import type { Editor, JSONContent } from "@tiptap/core";
import { FormEvent, useState } from "react";
import { useMagasin } from "../donnees/magasin";
import { Fenetre } from "./Fenetre";

/** Le document à garder comme modèle : sans ce qui n'appartient qu'à lui. */
export function documentPourModele(doc: JSONContent): JSONContent {
  const attrs = { ...(doc.attrs ?? {}) };
  delete attrs.tableur;
  delete attrs.publipostage;
  delete attrs.modeleDocument;
  return {
    ...doc,
    attrs,
    // 0.72.0 : une signature (§SIGNATURE-POSTE) ne passe jamais dans un modèle.
    content: doc.content?.filter((n) => n.type !== "signature").map((n) => (n.type === "enTete" ? { ...n, attrs: { ...n.attrs, suivis: [] } } : n)),
  };
}

/** Lire le document d'un modèle (null s'il est illisible). */
export function lireModeleDocument(texte: string): JSONContent | null {
  try {
    const d = JSON.parse(texte) as JSONContent;
    return d && d.type === "doc" ? d : null;
  } catch {
    return null;
  }
}

export function FenetreModeleDocument({ editeur, titreDocument, onFermer }: { editeur: Editor; titreDocument: string; onFermer: () => void }) {
  const m = useMagasin();
  const origine = m.courriers.find((x) => x.id === Number(editeur.state.doc.attrs.modeleDocument ?? 0) && x.source === "Document");
  const [titre, setTitre] = useState(origine ? "" : titreDocument);
  const [description, setDescription] = useState("");
  const [etat, setEtat] = useState<"" | "envoi" | "fait" | "retire">("");
  const [erreur, setErreur] = useState("");
  const [retirer, setRetirer] = useState(false);

  const enregistrer = async (nouveau: boolean, e?: FormEvent) => {
    e?.preventDefault();
    const t = (nouveau ? titre : origine?.titre ?? "").trim();
    if (!t || etat === "envoi") return;
    setEtat("envoi");
    setErreur("");
    try {
      const valeurs = {
        Titre: t,
        Source: "Document",
        Destinataires: "",
        ParCommune: false,
        Objet: nouveau ? description.trim() : (description.trim() || origine?.objet || ""),
        Texte: JSON.stringify(documentPourModele(editeur.getJSON())),
        Signature: "",
        Fichier: null,
        NomFichier: "",
        Correspondances: JSON.stringify(editeur.state.doc.attrs.correspondances ?? {}),
        MajLe: Math.floor(Date.now() / 1000),
        MajPar: m.moiReel?.email ?? "",
      };
      if (nouveau || !origine) {
        const r = await m.ecrireAvecSignal([["AddRecord", "Courriers", null, valeurs]]);
        editeur.view.dispatch(editeur.state.tr.setDocAttribute("modeleDocument", Number(r[0]) || null));
      } else await m.ecrireAvecSignal([["UpdateRecord", "Courriers", origine.id, valeurs]]);
      setEtat("fait");
    } catch (x) {
      setErreur(x instanceof Error ? x.message : String(x));
      setEtat("");
    }
  };

  const retirerModele = async () => {
    if (!origine) return;
    setEtat("envoi");
    try {
      await m.ecrireAvecSignal([["RemoveRecord", "Courriers", origine.id]]);
      editeur.view.dispatch(editeur.state.tr.setDocAttribute("modeleDocument", null));
      setEtat("retire");
    } catch (x) {
      setErreur(x instanceof Error ? x.message : String(x));
      setEtat("");
    }
  };

  if (etat === "fait" || etat === "retire") {
    return (
      <Fenetre titre="Modèle de document" onFermer={onFermer}>
        <div className="fr-alert fr-alert--success fr-alert--sm">
          <p>{etat === "fait" ? "C'est enregistré : le modèle est proposé à toute l'équipe dans « Nouveau document »." : "Le modèle est retiré. Le document, lui, ne change pas."}</p>
        </div>
        <div className="fenetre__actions">
          <button type="button" className="fr-btn" onClick={onFermer} autoFocus>Fermer</button>
        </div>
      </Fenetre>
    );
  }

  return (
    <Fenetre titre="Enregistrer comme modèle de document" onFermer={onFermer}>
      <p className="fr-text--sm">
        Le document tel qu'il est (titres, mise en page, en-tête, images, champs et signature) devient un point de départ pour toute l'équipe, dans{" "}
        <strong>Rédiger</strong> → <strong>Nouveau document</strong>. Le document lui-même ne change pas.
      </p>
      {origine && (
        <div className="modele-doc__origine">
          <p className="fr-text--sm fr-mb-1w">
            Ce document vient du modèle <strong>« {origine.titre} »</strong>.
          </p>
          <div className="fenetre__actions fenetre__actions--gauche">
            <button type="button" className="fr-btn fr-btn--sm fr-icon-refresh-line fr-btn--icon-left" disabled={etat === "envoi"} onClick={() => void enregistrer(false)}>
              Mettre ce modèle à jour
            </button>
            {retirer ? (
              <>
                <button type="button" className="fr-btn fr-btn--sm fr-btn--secondary" onClick={() => void retirerModele()}>Oui, retirer le modèle</button>
                <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline" onClick={() => setRetirer(false)}>Non</button>
              </>
            ) : (
              <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline fr-icon-delete-line fr-btn--icon-left" onClick={() => setRetirer(true)}>Retirer ce modèle</button>
            )}
          </div>
          <p className="fr-text--sm fr-mt-2w fr-mb-0">Ou en faire un nouveau modèle :</p>
        </div>
      )}
      <form onSubmit={(e) => void enregistrer(true, e)}>
        <div className="fr-input-group">
          <label className="fr-label" htmlFor="md-titre">Nom du modèle</label>
          <input id="md-titre" className="fr-input" value={titre} onChange={(e) => setTitre(e.target.value)} autoFocus={!origine} required />
        </div>
        <div className="fr-input-group">
          <label className="fr-label" htmlFor="md-description">
            À quoi il sert <span className="fr-hint-text">Facultatif. Une ligne, affichée sous le nom : « Convocation au conseil d'école, avec l'ordre du jour ».</span>
          </label>
          <input id="md-description" className="fr-input" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={140} />
        </div>
        {erreur && <p className="fr-error-text">L'enregistrement n'a pas abouti : {erreur}</p>}
        <div className="fenetre__actions">
          <button type="button" className="fr-btn fr-btn--secondary" onClick={onFermer}>Annuler</button>
          <button type="submit" className="fr-btn fr-icon-save-line fr-btn--icon-left" disabled={!titre.trim() || etat === "envoi"}>
            {etat === "envoi" ? "Enregistrement…" : "Enregistrer le modèle"}
          </button>
        </div>
      </form>
    </Fenetre>
  );
}
