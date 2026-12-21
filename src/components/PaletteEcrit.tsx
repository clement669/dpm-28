/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §ECRITS-PALETTE — Version 0.56.0 (fin de la réunion de Courriers et Rédiger) : la palette de
 * Courriers dans Rédiger. Les champs suggérés à l'endroit du curseur, les blocs tout faits (formule
 * d'appel, de politesse, établissements concernés, vos coordonnées, pièces jointes) et tous les
 * champs, à cliquer ou à glisser sur la page. Un panneau flottant, qui laisse la page libre.
 */
import type { Editor, JSONContent } from "@tiptap/core";
import { useEditorState } from "@tiptap/react";
import { useCallback, useState } from "react";
import { useMagasin } from "../donnees/magasin";
import { nomAgent } from "../lib/agents";
import type { Categorie } from "../lib/annuaire";
import type { EtatPublipostage } from "../lib/publipostageEcrit";
import { Bloc, ContexteFixe, PaletteChamps, versTexte } from "./EditeurCourrier";

/**
 * §ECRITS-VERS-COURRIER — Le document redevient un modèle de Courriers : l'objet (« Objet : … »), le
 * texte, et la signature (les paragraphes décalés à droite, à la fin). L'en-tête reste au papier.
 */
export function courrierDepuisDocument(doc: JSONContent): { objet: string; texte: string; signature: string } {
  const blocs = (doc.content ?? []).filter((n) => n.type !== "enTete");
  let objet = "";
  const i = blocs.findIndex((n) => n.type === "paragraph" && /^\s*Objet\s*:/i.test((n.content ?? []).map((x) => x.text ?? "").join("")));
  if (i >= 0) {
    const contenu = [...(blocs[i].content ?? [])];
    // « Objet : » (souvent en gras) s'en va ; le reste de la ligne est l'objet, champs compris.
    const tete = /^\s*Objet\s*:\s*/i.exec(contenu.map((x) => (x.type === "text" ? (x.text ?? "") : "\u0000")).join(""));
    let reste = tete ? tete[0].length : 0;
    while (reste > 0 && contenu.length && contenu[0].type === "text") {
      const t = contenu[0].text ?? "";
      if (t.length <= reste) {
        reste -= t.length;
        contenu.shift();
      } else {
        contenu[0] = { ...contenu[0], text: t.slice(reste) };
        reste = 0;
      }
    }
    // 0.93.0 (§OBJET-GRAS) : la ligne d'objet est en gras d'office ; ce gras-là ne passe pas dans le modèle.
    const toutGras = contenu.length > 0 && contenu.every((x) => x.marks?.some((m) => m.type === "bold"));
    const sansGras = toutGras ? contenu.map((x) => ({ ...x, marks: x.marks?.filter((m) => m.type !== "bold") })) : contenu;
    objet = versTexte({ type: "doc", content: [{ type: "paragraph", content: sansGras }] }).trim();
    blocs.splice(i, 1);
  }
  let fin = blocs.length;
  while (fin > 0 && blocs[fin - 1].type === "paragraph" && (Number(blocs[fin - 1].attrs?.retrait) > 0 || !(blocs[fin - 1].content ?? []).length)) fin--;
  const signature = versTexte({ type: "doc", content: blocs.slice(fin).filter((n) => (n.content ?? []).length) }).trim();
  let debut = 0;
  while (debut < fin && blocs[debut].type === "paragraph" && !(blocs[debut].content ?? []).length) debut++;
  return { objet, texte: versTexte({ type: "doc", content: blocs.slice(debut, fin) }), signature };
}

export function PaletteEcrit({ editeur, onFermer }: { editeur: Editor; onFermer: () => void }) {
  const m = useMagasin();
  const reglage = useEditorState({
    editor: editeur,
    selector: ({ editor: e }) => {
      const p = e.state.doc.attrs.publipostage as EtatPublipostage | null;
      return `${p?.filtres?.categorie ?? ""}|${p?.parCommune ? 1 : 0}`;
    },
  });
  const [categorie, parCommune] = (reglage ?? "|0").split("|");
  const contexte = useCallback(
    (): ContexteFixe => ({
      categories: categorie ? [categorie as Categorie] : ["ecole"],
      parCommune: parCommune === "1",
      courant: editeur.state.doc.textContent.slice(0, 4000),
      modeles: m.courriers.filter((x) => x.source === "Texte").map((x) => ({ titre: x.titre, texte: `${x.objet}\n${x.texte}` })),
    }),
    [categorie, parCommune, editeur, m.courriers],
  );
  const moi = m.moiReel;
  const blocs: Bloc[] = [
    { titre: "Formule d'appel", description: "Le début de la lettre", texte: "«Formule d'appel»," },
    { titre: "Formule de politesse", description: "Accordée à chaque destinataire", texte: "«Formule de politesse»" },
    { titre: "Établissements concernés", description: "Pour un courrier par commune", texte: "Sont concernés : «Liste des établissements»." },
    ...(moi ? [{ titre: "Pour tout renseignement", description: "Vos coordonnées", texte: `Pour tout renseignement, vous pouvez joindre ${nomAgent(moi)} (${moi.email}).` }] : []),
    { titre: "Pièces jointes", description: "La mention en fin de lettre", texte: "**P. J. :** " },
  ];
  return (
    <div className="palette-ecrit" role="complementary" aria-label="Champs et blocs">
      <div className="palette-ecrit__tete">
        <span className="palette-ecrit__titre"><span className="fr-icon-braces-line fr-icon--sm" aria-hidden="true" /> Champs et blocs</span>
        <button type="button" className="fr-btn--close fr-btn fr-btn--sm" title="Fermer la palette" onClick={onFermer}>Fermer</button>
      </div>
      <PaletteChamps editeur={editeur} contexte={contexte} zone="corps" blocs={blocs} />
      <EnregistrerModele editeur={editeur} categorie={categorie} parCommune={parCommune === "1"} />
    </div>
  );
}

/** §ECRITS-ENREGISTRER-MODELE — « Enregistrer comme modèle de courrier » : pour toute l'équipe, dans Courriers comme dans Rédiger. */
function EnregistrerModele({ editeur, categorie, parCommune }: { editeur: Editor; categorie: string; parCommune: boolean }) {
  const m = useMagasin();
  const origine = m.courriers.find((x) => x.id === Number(editeur.state.doc.attrs.modeleCourrier ?? 0) && x.source === "Texte");
  const [titre, setTitre] = useState<string | null>(null);
  const [etat, setEtat] = useState("");
  const enregistrer = async (nouveau: boolean) => {
    const t = (nouveau ? (titre ?? "") : origine?.titre ?? "").trim();
    if (!t) return;
    setEtat("…");
    try {
      const c = courrierDepuisDocument(editeur.getJSON());
      const valeurs = {
        Titre: t,
        Source: "Texte",
        Destinataires: categorie || "ecole",
        ParCommune: parCommune,
        Objet: c.objet,
        Texte: c.texte,
        Signature: c.signature,
        Fichier: null,
        NomFichier: "",
        Correspondances: JSON.stringify(editeur.state.doc.attrs.correspondances ?? {}),
        MajLe: Math.floor(Date.now() / 1000),
        MajPar: m.moiReel?.email ?? "",
      };
      if (nouveau || !origine) {
        const r = await m.ecrireAvecSignal([["AddRecord", "Courriers", null, valeurs]]);
        editeur.view.dispatch(editeur.state.tr.setDocAttribute("modeleCourrier", Number(r[0]) || null));
      } else await m.ecrireAvecSignal([["UpdateRecord", "Courriers", origine.id, valeurs]]);
      setTitre(null);
      setEtat(nouveau || !origine ? `Modèle « ${t} » enregistré pour l'équipe.` : "Modèle mis à jour.");
    } catch (e) {
      setEtat(`L'enregistrement n'a pas abouti : ${e instanceof Error ? e.message : String(e)}`);
    }
  };
  return (
    <div className="palette-ecrit__modele">
      {titre === null ? (
        <>
          <button type="button" className="fr-btn fr-btn--sm fr-btn--secondary fr-icon-save-line fr-btn--icon-left" onClick={() => { setTitre(""); setEtat(""); }}>Enregistrer comme modèle de courrier</button>
          {origine && <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline" onClick={() => void enregistrer(false)}>Mettre à jour « {origine.titre} »</button>}
        </>
      ) : (
        <form onSubmit={(e) => { e.preventDefault(); void enregistrer(true); }}>
          <label className="fr-label fr-text--sm" htmlFor="palette-modele-titre">Titre du modèle</label>
          <input id="palette-modele-titre" className="fr-input" value={titre} autoFocus onChange={(e) => setTitre(e.target.value)} />
          <p className="fr-hint-text">Objet, texte, champs et signature ; l'en-tête reste celui du papier de la division. Titres, images et couleurs ne passent pas dans le modèle.</p>
          <div className="palette-ecrit__boutons">
            <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline" onClick={() => setTitre(null)}>Annuler</button>
            <button type="submit" className="fr-btn fr-btn--sm" disabled={!titre.trim()}>Enregistrer</button>
          </div>
        </form>
      )}
      {etat && etat !== "…" && <p className="fr-text--xs fr-mb-0" role="status">{etat}</p>}
    </div>
  );
}
