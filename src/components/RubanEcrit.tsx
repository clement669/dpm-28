/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §PROCEDURES-RUBAN — Le ruban des écrits (procédures et documents).
 *
 * Version 0.21.0 : de quoi mettre en page un vrai courrier, sans perdre la simplicité d'avant.
 * De gauche à droite, dans l'ordre où l'on s'en sert :
 *  - annuler, rétablir ;
 *  - les mises en forme rapides, « Titre » et « Sous-titre » ;
 *  - la police (Arial ou Marianne) et la taille, avec celles du document par défaut ;
 *  - gras, italique, souligné, couleur du texte ;
 *  - les alignements, l'interligne ;
 *  - listes (sur plusieurs niveaux, puces et numéros mélangés, depuis 0.29.7), encadré « À retenir », séparateur ;
 *  - lien, image, en-tête ;
 *  - « Mise en page » : police, taille et interligne par défaut, marges.
 *
 * Les listes déroulantes affichent ce qui s'applique à l'endroit du curseur ; « Document » veut dire
 * « celle du document » (réglée dans Mise en page).
 *
 * Version 0.24.2 (§PROCEDURES-RUBAN-MOBILE) : sur un téléphone, le ruban complet occupait la moitié
 * de l'écran. Il y devient une seule ligne : annuler, rétablir, gras, italique, souligné, puis trois
 * menus qui se déplient sous la ligne (Texte, Paragraphe, Insérer), avec de grandes cibles pour le
 * doigt. L'outil vit dans un cadre de Grist : il ne peut pas se coller au-dessus du clavier du
 * téléphone de façon fiable ; la ligne reste donc en haut, comme le ruban sur un ordinateur.
 */
import { AlbertRediger, BoutonIA } from "./AlbertRediger";
import { Editor } from "@tiptap/core";
import { useEditorState } from "@tiptap/react";
import { Fragment, RefObject, useEffect, useRef, useState } from "react";
import { INTERLIGNES, MARGES_TYPES, Marges, POLICES, reglagesDe, ReglagesDocument, TAILLES } from "../lib/editeurProcedure";
import { useEcranEtroit } from "../hooks/useEcranEtroit";
import { BulleFlottante } from "./BulleFlottante";
import { useMagasinFacultatif } from "../donnees/magasin";
import { libelleMaPolice, MaPolice, memePolice, POLICE_OUTIL } from "../lib/maPolice";
import { CatalogueIcones } from "./CatalogueIcones";
import { libelleIcone, type Icone } from "../lib/icones";
import type { ActionsEcrit } from "./EditeurProcedure";
import { BoutonSignataire, ouvrirMenuChamps, RemplirPour } from "./RemplirPour";
import { BoutonSigner } from "./Signature";
import { BoutonTableau } from "./TableauxEcrit";

/** Couleurs du texte : lisibles sur fond blanc (contraste suffisant), dans l'esprit du DSFR. */
export const COULEURS_TEXTE: { nom: string; valeur: string }[] = [
  { nom: "Noir", valeur: "#000000" },
  { nom: "Gris foncé", valeur: "#3a3a3a" },
  { nom: "Gris", valeur: "#666666" },
  { nom: "Bleu France", valeur: "#000091" },
  { nom: "Bleu", valeur: "#0063cb" },
  { nom: "Rouge Marianne", valeur: "#e1000f" },
  { nom: "Rouge", valeur: "#ce0500" },
  { nom: "Vert", valeur: "#18753c" },
  { nom: "Orange", valeur: "#b34000" },
  { nom: "Brun", valeur: "#716043" },
  { nom: "Violet", valeur: "#6e445a" },
];

const virgule = (n: number) => n.toLocaleString("fr-FR");

export function RubanProcedure({ editeur, actionsRef, envoiImage }: { editeur: Editor | null; actionsRef?: RefObject<ActionsEcrit | null>; envoiImage?: string }) {
  const etat = useEditorState({
    editor: editeur,
    selector: ({ editor: e }) => {
      if (!e) return null;
      const style = e.getAttributes("textStyle") as { fontFamily?: string; fontSize?: string; color?: string };
      const bloc = e.state.selection.$from.parent;
      const alignement = (bloc.attrs.textAlign as string) || "left";
      return {
        titre: e.isActive("heading", { level: 2 }),
        sousTitre: e.isActive("heading", { level: 3 }),
        gras: e.isActive("bold"),
        italique: e.isActive("italic"),
        souligne: e.isActive("underline"),
        puces: e.isActive("bulletList"),
        numeros: e.isActive("orderedList"),
        // 0.29.7 : les niveaux de liste (Tab et Maj + Tab), aussi en boutons.
        retraitPlus: e.can().sinkListItem("listItem"),
        retraitMoins: e.can().liftListItem("listItem"),
        encadre: e.isActive("blockquote"),
        lien: e.isActive("link"),
        annuler: e.can().undo(),
        refaire: e.can().redo(),
        police: style.fontFamily ?? "",
        taille: style.fontSize ? parseFloat(style.fontSize) : 0,
        couleur: style.color ?? "",
        alignement,
        interligne: (bloc.attrs.interligne as number | null) ?? 0,
        signature: Boolean(bloc.attrs.retrait),
        reglages: reglagesDe(e.state.doc.attrs),
        enTete: e.state.doc.firstChild?.type.name === "enTete",
      };
    },
  });
  const [lien, setLien] = useState<string | null>(null);
  const [couleur, setCouleur] = useState<HTMLElement | null>(null);
  const [page, setPage] = useState<HTMLElement | null>(null);
  const [menu, setMenu] = useState<"" | "texte" | "paragraphe" | "inserer">("");
  const [icones, setIcones] = useState(false);
  /** 0.29.8 : l'icône choisie, à l'endroit du curseur, avec la couleur et la taille du texte autour. */
  const insererIcone = (i: Icone) => {
    setIcones(false);
    editeur
      ?.chain()
      .focus()
      .command(({ tr, state }) => {
        const type = state.schema.nodes.icone;
        if (!type) return false;
        tr.replaceSelectionWith(type.create({ nom: i.nom, dessin: i.dessin, libelle: libelleIcone(i.nom, i.mots) }), true);
        return true;
      })
      .run();
  };
  const catalogue = icones && <CatalogueIcones onChoisir={insererIcone} onFermer={() => { setIcones(false); editeur?.commands.focus(); }} />;
  const etroit = useEcranEtroit();
  const rubanMobile = useRef<HTMLDivElement>(null);
  // Un menu ouvert se referme quand on touche ailleurs (la feuille, la page) ou qu'on appuie sur Échap.
  useEffect(() => {
    if (!menu) return;
    const ailleurs = (e: Event) => {
      if (!rubanMobile.current?.contains(e.target as Node)) setMenu("");
    };
    const echap = (e: KeyboardEvent) => e.key === "Escape" && setMenu("");
    document.addEventListener("pointerdown", ailleurs);
    document.addEventListener("keydown", echap);
    return () => {
      document.removeEventListener("pointerdown", ailleurs);
      document.removeEventListener("keydown", echap);
    };
  }, [menu]);
  const fichier = useRef<HTMLInputElement>(null);
  const actif = Boolean(editeur?.isEditable);
  const ch = () => editeur!.chain().focus();

  const bouton = (libelle: string, raccourci: string, estActif: boolean | undefined, action: () => void, contenu: React.ReactNode, desactive = false, plus = "") => (
    <button
      type="button"
      className={`ruban__bouton${estActif ? " est-actif" : ""}${plus}`}
      aria-pressed={estActif}
      aria-label={raccourci ? `${libelle} (${raccourci})` : libelle}
      title={raccourci ? `${libelle} (${raccourci})` : libelle}
      disabled={!actif || desactive}
      onMouseDown={(e) => e.preventDefault()}
      onClick={action}
    >
      {contenu}
    </button>
  );
  const icone = (c: string) => <span className={`${c} fr-icon--sm`} aria-hidden="true" />;
  const r = etat?.reglages;

  /* Les pièces communes aux deux rubans : champ de fichier, saisie du lien, palette, mise en page. */
  const champFichier = (
    <input
      ref={fichier}
      type="file"
      accept="image/png,image/jpeg,image/gif,image/webp,image/svg+xml,.svg"
      multiple
      hidden
      onChange={(e) => {
        const f = [...(e.target.files ?? [])];
        e.target.value = "";
        if (f.length) actionsRef?.current?.insererImages(f);
      }}
    />
  );
  const saisieLien = lien !== null && (
    <form
      className="ruban__lien"
      onSubmit={(e) => {
        e.preventDefault();
        const href = lien.trim();
        if (href) ch().extendMarkRange("link").setLink({ href: /^[a-z]+:/i.test(href) ? href : `https://${href}` }).run();
        else ch().extendMarkRange("link").unsetLink().run();
        setLien(null);
      }}
    >
      <input className="fr-input fr-input--sm" autoFocus type="url" inputMode="url" aria-label="Adresse du lien" placeholder="https://… (vide : retirer le lien)" value={lien} onChange={(e) => setLien(e.target.value)} onKeyDown={(e) => e.key === "Escape" && setLien(null)} />
      <button type="submit" className="fr-btn fr-btn--sm">OK</button>
    </form>
  );
  const palette = (fermer: () => void) => (
    <div className="palette-couleurs">
      <button type="button" className={`palette-couleurs__auto${!etat?.couleur ? " est-choisie" : ""}`} onMouseDown={(e) => e.preventDefault()} onClick={() => { ch().unsetColor().run(); fermer(); }}>
        <span className="palette-couleurs__pastille" style={{ background: "#161616" }} aria-hidden="true" /> Automatique
      </button>
      {COULEURS_TEXTE.map((c) => (
        <button
          key={c.valeur}
          type="button"
          className={`palette-couleurs__pastille${etat?.couleur?.toLowerCase() === c.valeur ? " est-choisie" : ""}`}
          style={{ background: c.valeur }}
          title={c.nom}
          aria-label={c.nom}
          aria-pressed={etat?.couleur?.toLowerCase() === c.valeur}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => { ch().setColor(c.valeur).run(); fermer(); }}
        />
      ))}
    </div>
  );
  const listePolice = (
    <select className="ruban__liste ruban__liste--police" aria-label="Police" title="Police" disabled={!actif} value={etat?.police ?? ""} onChange={(e) => (e.target.value ? ch().setFontFamily(e.target.value).run() : ch().unsetFontFamily().run())}>
      <option value="">{r ? `${r.police} (doc.)` : "Police"}</option>
      {POLICES.map((p) => <option key={p} value={p}>{p}</option>)}
    </select>
  );
  const listeTaille = (
    <select className="ruban__liste ruban__liste--taille" aria-label="Taille" title="Taille, en points" disabled={!actif} value={etat?.taille ? String(etat.taille) : ""} onChange={(e) => (e.target.value ? ch().setFontSize(`${e.target.value}pt`).run() : ch().unsetFontSize().run())}>
      <option value="">{r ? `${virgule(r.taille)} (doc.)` : "Taille"}</option>
      {[...new Set([...TAILLES, ...(etat?.taille ? [etat.taille] : [])])].sort((a, b) => a - b).map((t) => <option key={t} value={t}>{virgule(t)}</option>)}
    </select>
  );
  const listeInterligne = (
    <select
      className="ruban__liste ruban__liste--interligne"
      aria-label="Interligne"
      title="Interligne du paragraphe"
      disabled={!actif}
      value={etat?.interligne ? String(etat.interligne) : ""}
      onChange={(e) => {
        const v = e.target.value ? Number(e.target.value) : null;
        ch().updateAttributes("paragraph", { interligne: v }).updateAttributes("heading", { interligne: v }).run();
      }}
    >
      <option value="">{r ? `↕ ${virgule(r.interligne)} (doc.)` : "Interligne"}</option>
      {INTERLIGNES.map((i) => <option key={i} value={i}>↕ {virgule(i)}</option>)}
    </select>
  );
  const ALIGNEMENTS = [
    ["left", "Aligner à gauche", "Ctrl Maj L", "fr-icon-align-left", "À gauche"],
    ["center", "Centrer", "Ctrl Maj E", "fr-icon-align-center", "Centré"],
    ["right", "Aligner à droite", "Ctrl Maj R", "fr-icon-align-right", "À droite"],
    ["justify", "Justifier", "Ctrl Maj J", "fr-icon-align-justify", "Justifié"],
  ] as const;
  const aligner = (v: (typeof ALIGNEMENTS)[number][0]) => (v === "left" ? ch().unsetTextAlign().run() : ch().setTextAlign(v).run());

  if (etroit) {
    /** Une grande case de menu : icône (ou texte) et libellé ; le menu se referme après l'action. */
    const caseMenu = (libelle: string, estActif: boolean | undefined, action: () => void, visuel: React.ReactNode, garder = false, desactive = false) => (
      <button
        type="button"
        className={`ruban-mobile__case${estActif ? " est-actif" : ""}`}
        aria-pressed={estActif}
        disabled={!actif || desactive}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => {
          action();
          if (!garder) setMenu("");
        }}
      >
        <span className="ruban-mobile__visuel" aria-hidden="true">{visuel}</span>
        <span className="ruban-mobile__libelle">{libelle}</span>
      </button>
    );
    const ouvrirMenu = (m: typeof menu, libelle: string, icone_: string) => (
      <button
        type="button"
        className={`ruban__bouton ruban-mobile__menu${menu === m ? " est-actif" : ""}`}
        aria-expanded={menu === m}
        aria-label={libelle}
        disabled={!actif}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => setMenu(menu === m ? "" : m)}
      >
        {icone(icone_)}
        <span className="ruban-mobile__titre-menu">{libelle}</span>
        <span className="fr-icon-arrow-down-s-line fr-icon--xs ruban-mobile__fleche" aria-hidden="true" />
      </button>
    );
    return (
      <div ref={rubanMobile} className="ruban ruban--mobile" role="toolbar" aria-label="Mise en forme">
        <div className="ruban-mobile__ligne">
          {bouton("Annuler", "", undefined, () => ch().undo().run(), icone("fr-icon-arrow-go-back-line"), !etat?.annuler)}
          {bouton("Rétablir", "", undefined, () => ch().redo().run(), icone("fr-icon-arrow-go-forward-line"), !etat?.refaire)}
          <span className="ruban-mobile__separation" aria-hidden="true" />
          {bouton("Gras", "", etat?.gras, () => ch().toggleBold().run(), <strong>G</strong>)}
          {bouton("Italique", "", etat?.italique, () => ch().toggleItalic().run(), <em>I</em>)}
          {bouton("Souligné", "", etat?.souligne, () => ch().toggleUnderline().run(), <u>S</u>)}
          <span className="ruban-mobile__separation" aria-hidden="true" />
          {ouvrirMenu("texte", "Texte", "fr-icon-font-size")}
          {ouvrirMenu("paragraphe", "Paragraphe", "fr-icon-align-left")}
          {ouvrirMenu("inserer", "Insérer", "fr-icon-add-line")}
        </div>
        {menu === "texte" && (
          <div className="ruban-mobile__panneau" role="group" aria-label="Texte">
            <div className="ruban-mobile__cases">
              {caseMenu("Titre", etat?.titre, () => ch().toggleHeading({ level: 2 }).run(), <span className="ruban-mobile__apercu-titre">T</span>)}
              {caseMenu("Sous-titre", etat?.sousTitre, () => ch().toggleHeading({ level: 3 }).run(), <span className="ruban-mobile__apercu-sous-titre">T</span>)}
              {caseMenu("Texte normal", !etat?.titre && !etat?.sousTitre, () => ch().setParagraph().run(), <span>¶</span>)}
              {caseMenu("Effacer la mise en forme", undefined, () => ch().unsetAllMarks().run(), icone("fr-icon-eraser-line"))}
            </div>
            <p className="ruban-mobile__intertitre">Couleur</p>
            {palette(() => setMenu(""))}
            <div className="ruban-mobile__listes">
              <label>Police {listePolice}</label>
              <label>Taille {listeTaille}</label>
            </div>
          </div>
        )}
        {menu === "paragraphe" && (
          <div className="ruban-mobile__panneau" role="group" aria-label="Paragraphe">
            <div className="ruban-mobile__cases">
              {ALIGNEMENTS.map(([v, , , i, court]) => <Fragment key={v}>{caseMenu(court, etat?.alignement === v, () => aligner(v), icone(i), true)}</Fragment>)}
              {caseMenu("Liste à puces", etat?.puces, () => ch().toggleBulletList().run(), icone("fr-icon-list-unordered"))}
              {caseMenu("Liste numérotée", etat?.numeros, () => ch().toggleOrderedList().run(), icone("fr-icon-list-ordered"))}
              {caseMenu("Niveau −", undefined, () => ch().liftListItem("listItem").run(), icone("fr-icon-indent-decrease"), true, !etat?.retraitMoins)}
              {caseMenu("Niveau +", undefined, () => ch().sinkListItem("listItem").run(), icone("fr-icon-indent-increase"), true, !etat?.retraitPlus)}
              {caseMenu("À retenir", etat?.encadre, () => ch().toggleBlockquote().run(), icone("fr-icon-information-line"))}
              {caseMenu("Séparateur", undefined, () => ch().setHorizontalRule().run(), icone("fr-icon-subtract-line"))}
            </div>
            <div className="ruban-mobile__listes">
              <label>Interligne {listeInterligne}</label>
            </div>
          </div>
        )}
        {menu === "inserer" && (
          <div className="ruban-mobile__panneau" role="group" aria-label="Insérer">
            <div className="ruban-mobile__cases">
              {caseMenu(etat?.lien ? "Modifier le lien" : "Lien", etat?.lien, () => setLien(editeur?.getAttributes("link").href ?? ""), icone("fr-icon-link"))}
              {caseMenu("Image", undefined, () => fichier.current?.click(), icone("fr-icon-image-add-line"), false, !actionsRef)}
              {caseMenu("Icône", undefined, () => setIcones(true), icone("fr-icon-shapes-line"))}
              {caseMenu(etat?.enTete ? "Aller à l'en-tête" : "En-tête de courrier", etat?.enTete, () => actionsRef?.current?.insererEnTete(), icone("fr-icon-layout-top-line"), false, !actionsRef)}
              <button type="button" className="ruban-mobile__case" disabled={!actif} onMouseDown={(e) => e.preventDefault()} onClick={(e) => { setPage(e.currentTarget); }}>
                <span className="ruban-mobile__visuel" aria-hidden="true">{icone("fr-icon-layout-line")}</span>
                <span className="ruban-mobile__libelle">Mise en page</span>
              </button>
            </div>
          </div>
        )}
        {champFichier}
        {catalogue}
        {envoiImage && <span className="ruban__envoi" role="status"><span className="fr-icon-refresh-line fr-icon--sm" aria-hidden="true" /> {envoiImage}</span>}
        {saisieLien}
        {page && editeur && r && <BulleMiseEnPage ancre={page} editeur={editeur} r={r} onFermer={() => { setPage(null); setMenu(""); }} />}
      </div>
    );
  }

  return (
    <div className="ruban ruban--procedure" role="toolbar" aria-label="Mise en forme">
      <div className="ruban__groupe" aria-label="Historique">
        {bouton("Annuler ma dernière modification", "Ctrl Z", undefined, () => ch().undo().run(), icone("fr-icon-arrow-go-back-line"), !etat?.annuler)}
        {bouton("Rétablir", "Ctrl Y", undefined, () => ch().redo().run(), icone("fr-icon-arrow-go-forward-line"), !etat?.refaire)}
      </div>
      <div className="ruban__groupe" aria-label="Titres">
        {bouton("Titre de rubrique", "Ctrl Alt 2", etat?.titre, () => ch().toggleHeading({ level: 2 }).run(), <span className="ruban__texte">Titre</span>)}
        {bouton("Sous-titre", "Ctrl Alt 3", etat?.sousTitre, () => ch().toggleHeading({ level: 3 }).run(), <span className="ruban__texte">Sous-titre</span>)}
      </div>
      <div className="ruban__groupe" aria-label="Police">
        {listePolice}
        {listeTaille}
      </div>
      <div className="ruban__groupe" aria-label="Mise en forme">
        {bouton("Gras", "Ctrl B", etat?.gras, () => ch().toggleBold().run(), <strong>G</strong>)}
        {bouton("Italique", "Ctrl I", etat?.italique, () => ch().toggleItalic().run(), <em>I</em>)}
        {bouton("Souligné", "Ctrl U", etat?.souligne, () => ch().toggleUnderline().run(), <u>S</u>)}
        <button
          type="button"
          className="ruban__bouton ruban__bouton--couleur"
          title="Couleur du texte"
          aria-label="Couleur du texte"
          aria-haspopup="dialog"
          disabled={!actif}
          onMouseDown={(e) => e.preventDefault()}
          onClick={(e) => setCouleur(couleur ? null : e.currentTarget)}
        >
          {icone("fr-icon-font-color")}
          <span className="ruban__teinte" style={{ background: etat?.couleur || "currentColor" }} aria-hidden="true" />
        </button>
      </div>
      <div className="ruban__groupe" aria-label="Alignement et interligne">
        {ALIGNEMENTS.map(([v, l, k, i]) => <Fragment key={v}>{bouton(l, k, etat?.alignement === v, () => aligner(v), icone(i))}</Fragment>)}
        {/* 0.52.0 (§ECRITS-RETRAIT) : le bloc de signature d'un courrier, décalé à 9 cm comme dans Courriers. */}
        {bouton("Bloc de signature (décalé à droite)", "", etat?.signature, () => { const v = etat?.signature ? null : 9; ch().updateAttributes("paragraph", { retrait: v }).updateAttributes("heading", { retrait: v }).run(); }, icone("fr-icon-quill-pen-line"))}
        {listeInterligne}
      </div>
      <div className="ruban__groupe" aria-label="Listes et blocs">
        {bouton("Liste à puces", "Ctrl Maj 8", etat?.puces, () => ch().toggleBulletList().run(), icone("fr-icon-list-unordered"))}
        {bouton("Liste numérotée (étapes)", "Ctrl Maj 7", etat?.numeros, () => ch().toggleOrderedList().run(), icone("fr-icon-list-ordered"))}
        {bouton("Remonter d'un niveau", "Maj Tab", undefined, () => ch().liftListItem("listItem").run(), icone("fr-icon-indent-decrease"), !etat?.retraitMoins)}
        {bouton("Descendre d'un niveau (sous-liste)", "Tab", undefined, () => ch().sinkListItem("listItem").run(), icone("fr-icon-indent-increase"), !etat?.retraitPlus)}
        {bouton("Encadré « À retenir »", "Ctrl Maj B", etat?.encadre, () => ch().toggleBlockquote().run(), icone("fr-icon-information-line"))}
        {bouton("Séparateur", "", undefined, () => ch().setHorizontalRule().run(), icone("fr-icon-subtract-line"))}
      </div>
      <div className="ruban__groupe" aria-label="Insérer">
        {bouton(etat?.lien ? "Modifier le lien" : "Ajouter un lien", "Ctrl K", etat?.lien, () => setLien(editeur?.getAttributes("link").href ?? ""), icone("fr-icon-link"))}
        {bouton("Insérer une image (ou collez-la, ou glissez-la dans le texte)", "", undefined, () => fichier.current?.click(), icone("fr-icon-image-add-line"), !actionsRef)}
        <BoutonTableau editor={editeur} actif={actif} />
        {bouton("Insérer une icône (DSFR, Remix Icon)", "", undefined, () => setIcones(true), icone("fr-icon-shapes-line"))}
        {bouton(etat?.enTete ? "Aller à l'en-tête" : "Insérer l'en-tête de courrier (bloc-marque, date, suivi par)", "", etat?.enTete, () => actionsRef?.current?.insererEnTete(), <><span className="fr-icon-layout-top-line fr-icon--sm" aria-hidden="true" /><span className="ruban__texte">En-tête</span></>, !actionsRef)}
        {bouton("Insérer un champ : formule d'appel, établissement, commune, adresse… (ou tapez « / »)", "/", undefined, () => editeur && ouvrirMenuChamps(editeur), <><span className="ruban__accolades" aria-hidden="true">{"{ }"}</span><span className="ruban__texte">Champ</span></>)}
        <RemplirPour editeur={editeur} />
        <BoutonSignataire editeur={editeur} />
        {/* 0.72.0 (§SIGNATURE-VUE) : signer de sa main. */}
        <BoutonSigner editeur={editeur} />
        {champFichier}
        {catalogue}
      </div>
      {/* §POSTE-ALBERT-REDIGER : Albert, au ruban, au clic droit, à Ctrl J. */}
      <div className="ruban__groupe" aria-label="IA">
        <BoutonIA actif={actif} />
        <AlbertRediger editeur={editeur} />
      </div>
      <div className="ruban__groupe" aria-label="Mise en page">
        <button type="button" className="ruban__bouton ruban__bouton--texte" aria-haspopup="dialog" disabled={!actif} title="Police, taille et interligne par défaut, marges" onMouseDown={(e) => e.preventDefault()} onClick={(e) => setPage(page ? null : e.currentTarget)}>
          {icone("fr-icon-layout-line")}
          <span className="ruban__texte">Mise en page</span>
        </button>
      </div>
      {envoiImage && <span className="ruban__envoi" role="status"><span className="fr-icon-refresh-line fr-icon--sm" aria-hidden="true" /> {envoiImage}</span>}

      {saisieLien}
      {couleur && editeur && (
        <BulleFlottante ancre={couleur} titre="Couleur du texte" onFermer={() => setCouleur(null)} largeur={14.5}>
          {palette(() => setCouleur(null))}
        </BulleFlottante>
      )}
      {page && editeur && r && <BulleMiseEnPage ancre={page} editeur={editeur} r={r} onFermer={() => setPage(null)} />}
    </div>
  );
}

/* ------------------------------------------------------------------------------------------------
 * §ECRITS-MISE-EN-PAGE — Les réglages du document : partagés en direct, comme le texte.
 * --------------------------------------------------------------------------------------------- */

/**
 * §ECRITS-POLICE-DOCUMENT — 0.93.0 (souhait de Clément) : changer la police de tout un document, facilement.
 *  - « Tout le texte suit » : les passages qui ont gardé leur propre police ou taille (un collage depuis Word,
 *    un essai oublié) la perdent et suivent celle du document. Le gras, l'italique et la couleur restent.
 *  - « Prendre ma police » / « En faire ma police » : le lien avec Mes réglages (§ECRITS-MA-POLICE).
 */
export function passagesHabilles(editeur: Editor): number {
  let n = 0;
  let dernier = -2;
  editeur.state.doc.descendants((noeud, pos) => {
    const style = noeud.marks.find((m) => m.type.name === "textStyle");
    if (noeud.isInline && style && (style.attrs.fontFamily || style.attrs.fontSize)) {
      // Des morceaux qui se touchent comptent pour un seul passage.
      if (pos !== dernier) n++;
      dernier = pos + noeud.nodeSize;
    }
  });
  return n;
}

export function toutLeTexteSuit(editeur: Editor) {
  const { from, to } = editeur.state.selection;
  editeur.chain().setTextSelection({ from: 0, to: editeur.state.doc.content.size }).unsetFontFamily().unsetFontSize().setTextSelection({ from, to }).run();
}

function MaPoliceDuDocument({ editeur, r }: { editeur: Editor; r: ReglagesDocument }) {
  const m = useMagasinFacultatif();
  const nb = useEditorState({ editor: editeur, selector: ({ editor }) => (editor ? passagesHabilles(editor) : 0) }) ?? 0;
  const ma: MaPolice = m?.parametres.maPolice ?? POLICE_OUTIL;
  const ici: MaPolice = { police: r.police, taille: r.taille, interligne: r.interligne };
  const prendre = () => {
    const tr = editeur.state.tr.setDocAttribute("police", ma.police).setDocAttribute("taille", ma.taille).setDocAttribute("interligne", ma.interligne);
    editeur.view.dispatch(tr);
  };
  return (
    <div className="ma-police">
      {nb > 0 && (
        <p className="ma-police__ligne">
          <span className="fr-text--sm">{nb === 1 ? "Un passage garde sa propre police ou taille." : `${nb} passages gardent leur propre police ou taille.`}</span>
          <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary fr-icon-font-size fr-btn--icon-left" title="Ces passages prennent la police et la taille du document ; le gras, l'italique et les couleurs restent" onClick={() => toutLeTexteSuit(editeur)}>
            Tout le texte suit
          </button>
        </p>
      )}
      {m && (memePolice(ma, ici) ? (
        <p className="fr-hint-text fr-mb-0"><span className="fr-icon-check-line fr-icon--xs" aria-hidden="true" /> C'est aussi votre police pour les nouveaux documents.</p>
      ) : (
        <p className="ma-police__ligne">
          <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline" onClick={prendre}>Prendre ma police ({libelleMaPolice(ma)})</button>
          <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline" title="Vos prochains documents s'ouvriront avec ces réglages (Mes réglages › Mes documents)" onClick={() => void m.enregistrerParametres({ ...m.parametres, maPolice: ici })}>
            En faire ma police par défaut
          </button>
        </p>
      ))}
    </div>
  );
}

function BulleMiseEnPage({ ancre, editeur, r, onFermer }: { ancre: HTMLElement; editeur: Editor; r: ReglagesDocument; onFermer: () => void }) {
  const regler = (cle: keyof ReglagesDocument, valeur: unknown) => editeur.view.dispatch(editeur.state.tr.setDocAttribute(cle, valeur));
  const marge = (cote: keyof Marges, v: string) => {
    const n = Math.round(Number(v.replace(",", ".")) * 100) / 100;
    if (Number.isFinite(n) && n >= 0 && n <= 6) regler("marges", { ...r.marges, [cote]: n });
  };
  const type = MARGES_TYPES.find((t) => (Object.keys(t.marges) as (keyof Marges)[]).every((k) => t.marges[k] === r.marges[k]));
  return (
    <BulleFlottante ancre={ancre} titre="Mise en page" onFermer={onFermer} largeur={21} alignement="droite">
      <p className="bulle-flottante__titre">Mise en page du document</p>
      <p className="fr-hint-text fr-mb-1w">Pour tout le document, et pour tous ceux qui l'écrivent.</p>
      <div className="mise-en-page__ligne">
        <span className="fr-text--sm">Police</span>
        <div className="mise-en-page__choix" role="radiogroup" aria-label="Police du document">
          {POLICES.map((p) => (
            <button key={p} type="button" role="radio" aria-checked={r.police === p} className={`fr-tag fr-tag--sm mise-en-page__police mise-en-page__police--${p.toLowerCase()}`} onClick={() => regler("police", p)}>{p}</button>
          ))}
        </div>
      </div>
      <div className="mise-en-page__ligne">
        <label className="fr-text--sm" htmlFor="mp-taille">Taille</label>
        <select id="mp-taille" className="fr-select fr-select--sm mise-en-page__petit" value={r.taille} onChange={(e) => regler("taille", Number(e.target.value))}>
          {TAILLES.map((t) => <option key={t} value={t}>{virgule(t)} pt</option>)}
        </select>
      </div>
      <div className="mise-en-page__ligne">
        <label className="fr-text--sm" htmlFor="mp-interligne">Interligne</label>
        <select id="mp-interligne" className="fr-select fr-select--sm mise-en-page__petit" value={r.interligne} onChange={(e) => regler("interligne", Number(e.target.value))}>
          {INTERLIGNES.map((i) => <option key={i} value={i}>{virgule(i)}</option>)}
        </select>
      </div>
      <MaPoliceDuDocument editeur={editeur} r={r} />
      <p className="fr-text--sm fr-mb-1v fr-mt-2w">Marges</p>
      <div className="mise-en-page__choix fr-mb-1w" role="radiogroup" aria-label="Marges toutes faites">
        {MARGES_TYPES.map((t) => (
          <button key={t.nom} type="button" role="radio" aria-checked={type?.nom === t.nom} className="fr-tag fr-tag--sm" onClick={() => regler("marges", t.marges)}>{t.nom}</button>
        ))}
      </div>
      <div className="mise-en-page__marges">
        {(
          [
            ["haut", "En haut"],
            ["bas", "En bas"],
            ["gauche", "À gauche"],
            ["droite", "À droite"],
          ] as const
        ).map(([c, l]) => (
          <label key={c} className="fr-text--sm">
            {l}
            <span className="mise-en-page__cm">
              <input key={`${c}-${r.marges[c]}`} className="fr-input fr-input--sm" inputMode="decimal" defaultValue={virgule(r.marges[c])} aria-label={`Marge ${l.toLowerCase()}, en centimètres`} onBlur={(e) => marge(c, e.target.value)} onKeyDown={(e) => e.key === "Enter" && marge(c, (e.target as HTMLInputElement).value)} />
              cm
            </span>
          </label>
        ))}
      </div>
    </BulleFlottante>
  );
}
