/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §COURRIERS-EDITEUR — L'éditeur des courriers : un vrai traitement de texte, où les champs sont
 * des étiquettes qu'on ne peut pas abîmer.
 *
 * J'ai voulu que ce soit le plus bel endroit de l'outil, parce que c'est là qu'on passe du temps,
 * et qu'une lettre partira ensuite chez quarante maires. D'où quelques choix, que je consigne :
 *
 *   - Le moteur est ProseMirror (par TipTap), le même que celui des meilleurs éditeurs du marché.
 *     Écrire soi-même un éditeur riche sur « contenteditable » est un puits sans fond ; je l'ai
 *     sondé, et j'en suis remonté.
 *   - Un champ est un nœud « atomique » (§COURRIERS-EDITEUR-CHAMP) : il se sélectionne, se déplace,
 *     s'efface d'un bloc, prend le gras comme une lettre, mais ne se coupe jamais en deux. Un clic
 *     l'ouvre : on y voit sa valeur pour le destinataire en cours, on le remplace, on corrige une
 *     faute de frappe proposée, ou l'on fait correspondre un champ inconnu à un champ connu.
 *   - On insère un champ en tapant « { » ou « « » : une liste s'ouvre sous le curseur, filtrée à
 *     mesure qu'on tape, avec la valeur de chaque champ pour le destinataire choisi
 *     (§COURRIERS-EDITEUR-SUGGESTION). On peut aussi taper « {Commune} » ou « «Commune» » d'une
 *     traite, ou coller un texte qui en contient : tout devient étiquette.
 *   - Le texte est rangé dans le format simple de §COURRIERS-FORMAT ; l'éditeur le lit et l'écrit
 *     (§COURRIERS-EDITEUR-CONVERSION). Rien de propre à TipTap ne descend dans Grist.
 *   - Le ruban (§COURRIERS-RUBAN) agit sur la zone où se trouve le curseur (objet, corps ou
 *     signature), et montre l'état du texte sélectionné (gras, liste…).
 */
import { apercuChamp, prendreAuPointeur } from "../lib/glisserMatiere";
import { remplirChamp } from "./ChampsARemplir";
import { extensionCompletion } from "./ExtensionCompletion";
import { Editor, Extension, JSONContent, Node } from "@tiptap/core";
import { NoeudChampBase } from "../lib/noeudChamp";
import { Placeholder } from "@tiptap/extensions";
import { PluginKey } from "@tiptap/pm/state";
import { EditorContent, NodeViewWrapper, ReactNodeViewProps, ReactNodeViewRenderer, useEditor, useEditorState } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Suggestion, { exitSuggestion, SuggestionProps } from "@tiptap/suggestion";
import { createContext, CSSProperties, FormEvent, RefObject, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { normaliser } from "../lib/annuaire";
import {
  Champ, CHAMPS, cleChamp, Correspondances, Destinataire, ecrireTexteRiche, fusionner, GroupeChamp, Jeton, LigneRiche, lireJeton, lireTexteRiche, MOTIF_JETON, OptionsFusion, Segment, suggestion,
  valeurSansDestinataire,
} from "../lib/publipostage";
import { ContexteSuggestion, lireUsage, noterUsage, suggerer } from "../lib/suggestions";
import { Fenetre } from "./Fenetre";
import { Ancre, BulleCorrection, useCorrecteur } from "./Correcteur";
import { appliquerSoulignes, extensionCorrecteur, Souligne, texteDuDocument, versSoulignes } from "./ExtensionCorrecteur";
import { corriger } from "../lib/correcteur";
import { ContexteRedaction, Remarque } from "../lib/redaction";

// ---------------------------------------------------------------------------
// Le contexte partagé par les étiquettes

/** Ce que les étiquettes doivent savoir pour s'afficher : valeurs du destinataire, correspondances. */
export interface ContexteEditeur {
  correspondances: Correspondances;
  /** Afficher la valeur pour le destinataire en cours, plutôt que le nom du champ. */
  valeurs: boolean;
  destinataire: Destinataire | null;
  options: OptionsFusion;
  /** Relier un champ inconnu à un champ connu (ou "" : le laisser vide), pour tout le courrier. */
  onCorrespondance: (nomInconnu: string, cible: string | null) => void;
  /** 0.51.0 : les champs en plus de ceux de l'annuaire, les colonnes d'un tableur (§CHAMP-TABLEUR). */
  enPlus?: Champ[];
}

/** Le jeton lu, une colonne du tableur comptant pour un champ connu. */
export function lireJetonCtx(jeton: string, ctx: Pick<ContexteEditeur, "correspondances" | "enPlus">): Jeton {
  const j = lireJeton(jeton, ctx.correspondances);
  if (j.sorte !== "inconnu" || !ctx.enPlus?.length) return j;
  const c = ctx.enPlus.find((x) => cleChamp(x.nom) === cleChamp(j.nom));
  return c ? { sorte: "champ", champ: c, brut: j.brut } : j;
}

export const EditeurContexte = createContext<ContexteEditeur>({
  correspondances: {},
  valeurs: false,
  destinataire: null,
  options: { maireAuMasculin: false, date: new Date() },
  onCorrespondance: () => undefined,
});

/** La valeur d'un champ pour le destinataire, sur une ligne. */
export function valeurEnLigne(jeton: string, ctx: ContexteEditeur): string | null {
  // 0.76.0 : les champs de l'auteur et les champs à remplir n'attendent pas de destinataire.
  if (!ctx.destinataire) return valeurSansDestinataire(jeton, ctx.options);
  return fusionner(`«${jeton}»`, ctx.destinataire, ctx.options, ctx.correspondances).replace(/\n+/g, " · ");
}

// ---------------------------------------------------------------------------
// Conversion entre le format rangé et le document de l'éditeur

// §COURRIERS-EDITEUR-CONVERSION : versDocument vit dans lib/noeudChamp.ts (0.52.0), pour servir aussi à Rédiger.
import { champIci, versDocument } from "../lib/noeudChamp";
export { versDocument };

export function versTexte(doc: JSONContent): string {
  const lignes: LigneRiche[] = [];
  const enLigne = (contenu: JSONContent[] = []): Segment[] =>
    contenu.map((n) => {
      const marques = new Set((n.marks ?? []).map((m) => m.type));
      return {
        texte: n.type === "champ" ? `«${String(n.attrs?.jeton ?? "")}»` : n.type === "text" ? (n.text ?? "") : "",
        gras: marques.has("bold"),
        italique: marques.has("italic"),
        souligne: marques.has("underline"),
      };
    });
  const parcourir = (n: JSONContent, puce: boolean) => {
    if (n.type === "paragraph") lignes.push({ puce, segments: enLigne(n.content) });
    else for (const e of n.content ?? []) parcourir(e, puce || n.type === "bulletList");
  };
  for (const n of doc.content ?? []) parcourir(n, false);
  // Les paragraphes vides de la toute fin ne servent à rien dans un courrier.
  while (lignes.length > 1 && !lignes[lignes.length - 1].segments.some((s) => s.texte)) lignes.pop();
  return ecrireTexteRiche(lignes);
}

// ---------------------------------------------------------------------------
// Le nœud « champ »

/** Un champ tapé d'une traite (« «Commune» », « <<Commune>> », « {Commune} ») devient une étiquette. */
/** §COURRIERS-EDITEUR-CHAMP — Le champ (§CHAMP-NOEUD), avec son étiquette à l'écran. */
export const NoeudChamp = NoeudChampBase.extend({
  addNodeView() {
    return ReactNodeViewRenderer(VueChamp, { as: "span" });
  },
});

/** L'étiquette d'un champ, telle qu'on la voit dans le texte, et sa bulle au clic. */
export function VueChamp({ node, updateAttributes, deleteNode, selected, editor, getPos }: ReactNodeViewProps) {
  /** 0.81.0 : un champ de la page se prend à la souris et se repose ailleurs (§GLISSER-MATIERE). */
  const prendre = (e: React.PointerEvent<HTMLElement>) => {
    if (!editor.isEditable || (e.target as HTMLElement).closest("input, textarea, select")) return;
    const pos = typeof getPos === "function" ? getPos() : undefined;
    if (typeof pos === "number") prendreAuPointeur(e, { source: e.currentTarget, deplacer: { editeur: editor, pos } });
  };
  const ctx = useContext(EditeurContexte);
  const jeton = String(node.attrs.jeton ?? "");
  const j = lireJetonCtx(jeton, ctx);
  const [ouvert, setOuvert] = useState(false);
  const [saisie, setSaisie] = useState<string | null>(null);
  const [nommer, setNommer] = useState<string | null>(null);
  const fait = useRef(false);
  const ancre = useRef<HTMLButtonElement>(null);
  // §CHAMP-A-REMPLIR — 0.76.0 (souhait de Clément) : « né le [date de naissance] ». Bien visible ; un clic
  // ouvre une petite saisie, et ce qu'on tape prend sa place, sans rien sélectionner ni effacer.
  if (j.sorte === "aRemplir") {
    const remplir = (texte: string) => {
      // Une seule fois : la saisie qui disparaît perd aussi le focus, et redemanderait le remplacement.
      if (fait.current) return;
      setSaisie(null);
      if (!texte.trim()) return void editor.commands.focus();
      fait.current = true;
      // 0.77.0 (§CHAMP-A-REMPLIR-BANDEAU) : tous les champs de même nom, d'un coup.
      remplirChamp(editor, jeton, texte);
      editor.commands.focus();
    };
    // 0.78.0 : un champ glissé vide se nomme d'abord (« date de naissance »), puis se remplit.
    const baptiser = (nom: string) => {
      setNommer(null);
      if (nom.trim()) updateAttributes({ jeton: `?${nom.trim()}` });
      editor.commands.focus();
    };
    if (!j.nom) {
      return (
        <NodeViewWrapper as="span" data-jeton={jeton} className={`etiquette-champ etiquette-champ--aRemplir etiquette-champ--anonyme${selected ? " est-choisie" : ""}`} onPointerDown={prendre} onDragStart={(e: React.DragEvent) => e.preventDefault()}>
          {nommer !== null ? (
            <input
              className="etiquette-champ__saisie"
              autoFocus
              value={nommer}
              placeholder="Nom du champ"
              aria-label="Nom du champ à remplir"
              size={Math.max(14, nommer.length + 1)}
              onChange={(e) => setNommer(e.target.value)}
              onKeyDown={(e) => {
                e.stopPropagation();
                if (e.key === "Enter") { e.preventDefault(); baptiser(nommer); }
                if (e.key === "Escape") { e.preventDefault(); setNommer(null); editor.commands.focus(); }
              }}
              onBlur={() => baptiser(nommer)}
            />
          ) : (
            <button type="button" className="etiquette-champ__corps" title="Champ à remplir sans nom : cliquez pour le nommer" onMouseDown={(e) => e.preventDefault()} onClick={() => editor.isEditable && setNommer("")}>
              <span className="etiquette-champ__crochet">[</span>Nommer ce champ…<span className="etiquette-champ__crochet">]</span>
            </button>
          )}
        </NodeViewWrapper>
      );
    }
    return (
      <NodeViewWrapper as="span" data-jeton={jeton} className={`etiquette-champ etiquette-champ--aRemplir${selected ? " est-choisie" : ""}`} onPointerDown={prendre} onDragStart={(e: React.DragEvent) => e.preventDefault()}>
        {saisie !== null ? (
          <input
            className="etiquette-champ__saisie"
            autoFocus
            value={saisie}
            placeholder={j.nom}
            aria-label={`Remplir : ${j.nom}`}
            size={Math.max(8, Math.max(saisie.length, j.nom.length) + 1)}
            onChange={(e) => setSaisie(e.target.value)}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === "Enter") { e.preventDefault(); remplir(saisie); }
              if (e.key === "Escape") { e.preventDefault(); setSaisie(null); editor.commands.focus(); }
            }}
            onBlur={() => remplir(saisie)}
          />
        ) : (
          <button
            type="button"
            className="etiquette-champ__corps"
            title={editor.isEditable ? `À remplir : ${j.nom}. Cliquez et tapez.` : `À remplir : ${j.nom}`}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => editor.isEditable && setSaisie("")}
          >
            <span className="etiquette-champ__crochet">[</span>{j.nom}<span className="etiquette-champ__crochet">]</span>
          </button>
        )}
      </NodeViewWrapper>
    );
  }
  // 0.76.0 : les champs de l'auteur montrent toujours leur valeur (§CHAMP-AUTEUR).
  const valeur = ctx.valeurs ? valeurEnLigne(jeton, ctx) : valeurSansDestinataire(jeton, ctx.options);
  const nom = j.sorte === "accord" ? `${j.feminin} / ${j.masculin}` : j.sorte === "champ" ? j.champ.nom : j.sorte === "inconnu" ? j.nom : jeton;
  const vide = valeur !== null && !valeur.trim();
  const sorte = j.sorte === "vide" ? "champ" : j.sorte;
  const description =
    j.sorte === "champ" ? `${j.champ.groupe === "Tableur" ? "Colonne" : "Champ"} « ${j.champ.nom} »${valeur !== null ? ` : ${valeur || "vide pour ce destinataire"}` : ""}` :
    j.sorte === "accord" && j.auteur ? `Accord selon l'auteur du document : « ${j.feminin} » ou « ${j.masculin} »` :
    j.sorte === "accord" ? `Accord : « ${j.feminin} » ou « ${j.masculin} » selon la civilité` :
    j.sorte === "vide" ? `Champ « ${jeton} », laissé vide` :
    `Champ inconnu « ${jeton} » : cliquez pour le corriger`;
  return (
    <NodeViewWrapper as="span" data-jeton={jeton} className={`etiquette-champ etiquette-champ--${sorte}${j.sorte === "champ" && j.champ.groupe === "Tableur" ? " etiquette-champ--tableur" : ""}${selected ? " est-choisie" : ""}${valeur !== null ? " etiquette-champ--valeur" : ""}${vide ? " etiquette-champ--vide" : ""}`} onPointerDown={prendre} onDragStart={(e: React.DragEvent) => e.preventDefault()}>
      <button
        ref={ancre}
        type="button"
        className="etiquette-champ__corps"
        aria-label={description}
        aria-haspopup="dialog"
        aria-expanded={ouvert}
        title={description}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => editor.isEditable && setOuvert(!ouvert)}
      >
        {j.sorte === "accord" && valeur === null && <span className="etiquette-champ__icone fr-icon-parent-line" aria-hidden="true" />}
        {((j.sorte === "accord" && j.auteur) || (j.sorte === "champ" && j.champ.groupe === "Auteur")) && <span className="etiquette-champ__icone fr-icon-user-line" aria-hidden="true" />}
        {j.sorte === "inconnu" && <span className="etiquette-champ__icone fr-icon-question-line" aria-hidden="true" />}
        {valeur !== null ? (vide ? nom : valeur) : nom}
      </button>
      {ouvert && (
        <BulleChamp
          ancre={ancre}
          jeton={jeton}
          onFermer={() => {
            setOuvert(false);
            editor.commands.focus();
          }}
          onChanger={(v) => updateAttributes({ jeton: v })}
          onRetirer={() => {
            deleteNode();
            editor.commands.focus();
          }}
        />
      )}
    </NodeViewWrapper>
  );
}

/** Position d'une bulle sous (ou au-dessus de) son ancre, sans sortir de l'écran. */
function useBulle(ancre: RefObject<HTMLElement | null>, bulle: RefObject<HTMLElement | null>, ouverte: boolean): CSSProperties {
  const [style, setStyle] = useState<CSSProperties>({ visibility: "hidden" });
  useLayoutEffect(() => {
    if (!ouverte) return;
    const placer = () => {
      const a = ancre.current?.getBoundingClientRect();
      const b = bulle.current?.getBoundingClientRect();
      if (!a || !b) return;
      const dessous = a.bottom + 8 + b.height < window.innerHeight || a.top - 8 - b.height < 0;
      setStyle({
        top: dessous ? a.bottom + 8 : a.top - 8 - b.height,
        left: Math.max(8, Math.min(a.left, window.innerWidth - b.width - 8)),
      });
    };
    placer();
    window.addEventListener("scroll", placer, true);
    window.addEventListener("resize", placer);
    return () => {
      window.removeEventListener("scroll", placer, true);
      window.removeEventListener("resize", placer);
    };
  }, [ancre, bulle, ouverte]);
  return style;
}

/** Ferme une bulle au clic ailleurs ou sur Échap. */
function useFermeture(boite: RefObject<HTMLElement | null>, onFermer: () => void, aussi?: RefObject<HTMLElement | null>) {
  const fermer = useRef(onFermer);
  fermer.current = onFermer;
  useEffect(() => {
    const clic = (e: MouseEvent) => {
      const t = e.target as globalThis.Node | null;
      if (t && !boite.current?.contains(t) && !aussi?.current?.contains(t)) fermer.current();
    };
    const touche = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        fermer.current();
      }
    };
    document.addEventListener("mousedown", clic);
    document.addEventListener("keydown", touche, true);
    return () => {
      document.removeEventListener("mousedown", clic);
      document.removeEventListener("keydown", touche, true);
    };
  }, [boite, aussi]);
}

const GROUPES: GroupeChamp[] = ["Destinataire", "Formules", "Établissement", "Adresse", "Courrier par commune", "Auteur", "Divers"];

/** La liste des champs, groupée, pour un menu déroulant (les colonnes du tableur d'abord, s'il y en a). */
function OptionsChamps() {
  const ctx = useContext(EditeurContexte);
  return (
    <>
      {ctx.enPlus?.length ? (
        <optgroup label="Tableur">
          {ctx.enPlus.map((c) => <option key={c.nom} value={c.nom}>{c.nom}</option>)}
        </optgroup>
      ) : null}
      {GROUPES.map((g) => (
        <optgroup key={g} label={g}>
          {CHAMPS.filter((c) => c.groupe === g).map((c) => <option key={c.nom} value={c.nom}>{c.nom}</option>)}
        </optgroup>
      ))}
    </>
  );
}

/** La bulle d'un champ : sa valeur, le remplacer, le corriger, le retirer. */
function BulleChamp({ ancre, jeton, onFermer, onChanger, onRetirer }: { ancre: RefObject<HTMLElement | null>; jeton: string; onFermer: () => void; onChanger: (j: string) => void; onRetirer: () => void }) {
  const ctx = useContext(EditeurContexte);
  const boite = useRef<HTMLDivElement>(null);
  const style = useBulle(ancre, boite, true);
  useFermeture(boite, onFermer, ancre);
  const j = lireJetonCtx(jeton, ctx);
  const [f, setF] = useState(j.sorte === "accord" ? j.feminin : "");
  const [m, setM] = useState(j.sorte === "accord" ? j.masculin : "");
  const valeur = valeurEnLigne(jeton, ctx);
  const proche = j.sorte === "inconnu" ? suggestion(j.nom) : undefined;
  const qui = ctx.destinataire ? ctx.destinataire.fiche.nom : "";

  return createPortal(
    <div ref={boite} className="bulle-champ" role="dialog" aria-label="Champ du courrier" style={style}>
      {j.sorte === "accord" ? (
        <form
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            if (f.trim() && m.trim()) {
              onChanger(`${f.trim()}|${m.trim()}`);
              onFermer();
            }
          }}
        >
          <p className="bulle-champ__titre"><span className="fr-icon-parent-line fr-icon--sm" aria-hidden="true" /> Accord selon la civilité</p>
          <div className="bulle-champ__deux">
            <div className="fr-input-group fr-mb-0">
              <label className="fr-label fr-text--sm" htmlFor="bulle-f">Madame</label>
              <input id="bulle-f" className="fr-input" value={f} autoFocus onChange={(e) => setF(e.target.value)} />
            </div>
            <div className="fr-input-group fr-mb-0">
              <label className="fr-label fr-text--sm" htmlFor="bulle-m">Monsieur</label>
              <input id="bulle-m" className="fr-input" value={m} onChange={(e) => setM(e.target.value)} />
            </div>
          </div>
          <p className="bulle-champ__note">Civilité inconnue : « {f || "…"} ou {m || "…"} ».</p>
          <div className="bulle-champ__actions">
            <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline fr-icon-delete-line fr-btn--icon-left" onClick={onRetirer}>Retirer</button>
            <button type="submit" className="fr-btn fr-btn--sm" disabled={!f.trim() || !m.trim()}>Appliquer</button>
          </div>
        </form>
      ) : j.sorte === "inconnu" ? (
        <>
          <p className="bulle-champ__titre bulle-champ__titre--alerte"><span className="fr-icon-question-line fr-icon--sm" aria-hidden="true" /> Champ inconnu : «{j.nom}»</p>
          <p className="bulle-champ__note">L'outil ne sait pas quoi mettre ici. {proche ? "Une faute de frappe ?" : "Dites-lui à quoi il correspond : ce sera retenu pour tout le courrier."}</p>
          {proche && (
            <button type="button" className="fr-btn fr-btn--sm fr-mb-1w" onClick={() => { onChanger(proche.nom); onFermer(); }}>
              Remplacer par «{proche.nom}»
            </button>
          )}
          <div className="fr-select-group fr-mb-1w">
            <label className="fr-label fr-text--sm" htmlFor="bulle-corr">Correspond à</label>
            <select id="bulle-corr" className="fr-select" defaultValue="" onChange={(e) => { ctx.onCorrespondance(j.nom, e.target.value === "-" ? "" : e.target.value); onFermer(); }}>
              <option value="" disabled>Choisir un champ…</option>
              <option value="-">Rien : le laisser vide</option>
              <OptionsChamps />
            </select>
          </div>
          <div className="bulle-champ__actions">
            <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline fr-icon-delete-line fr-btn--icon-left" onClick={onRetirer}>Retirer</button>
          </div>
        </>
      ) : (
        <>
          <p className="bulle-champ__titre"><span className="fr-icon-braces-line fr-icon--sm" aria-hidden="true" /> {j.sorte === "champ" ? j.champ.nom : jeton}</p>
          {j.sorte === "champ" && j.champ.aide && <p className="bulle-champ__note">{j.champ.aide}</p>}
          {j.sorte === "vide" && <p className="bulle-champ__note">Ce champ d'un ancien modèle est laissé vide.</p>}
          {valeur !== null && (
            <p className="bulle-champ__valeur">
              <span className="bulle-champ__qui">Pour {qui} :</span> {valeur.trim() ? valeur : <em>vide</em>}
            </p>
          )}
          <div className="fr-select-group fr-mb-1w">
            <label className="fr-label fr-text--sm" htmlFor="bulle-autre">Remplacer par</label>
            <select id="bulle-autre" className="fr-select" value={j.sorte === "champ" ? j.champ.nom : ""} onChange={(e) => { onChanger(e.target.value); onFermer(); }}>
              {j.sorte !== "champ" && <option value="" disabled>Choisir un champ…</option>}
              <OptionsChamps />
            </select>
          </div>
          <div className="bulle-champ__actions">
            <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline fr-icon-delete-line fr-btn--icon-left" onClick={onRetirer}>Retirer</button>
          </div>
        </>
      )}
    </div>,
    document.body,
  );
}

// ---------------------------------------------------------------------------
// Le menu qui s'ouvre en tapant « { » ou « « »

type Proposition = { sorte: "champ"; champ: Champ; raison?: string } | { sorte: "accord"; feminin: string; masculin: string; auteur?: boolean } | { sorte: "aide-accord" } | { sorte: "aRemplir"; nom: string };

/** Le jeton qu'une proposition insère. */
const jetonDe = (p: Exclude<Proposition, { sorte: "aide-accord" }>) =>
  p.sorte === "accord" ? `${p.auteur ? "@" : ""}${p.feminin}|${p.masculin}` : p.sorte === "aRemplir" ? `?${p.nom}` : p.champ.nom;

/**
 * Les champs qui répondent à ce qu'on tape. Sans rien tapé, l'ordre est celui des suggestions du
 * contexte (§COURRIERS-SUGGESTIONS), raisons comprises ; dès qu'on tape, la correspondance avec le
 * nom passe d'abord, et le contexte départage les ex æquo.
 */
export function propositions(requete: string, contexte?: ContexteSuggestion, enPlus: Champ[] = []): Proposition[] {
  // « « » suivi d'une espace : c'est un guillemet de citation, pas un champ.
  if (/^[\s\u00a0\u202f]/.test(requete)) return [];
  if (requete.includes("|")) {
    // 0.76.0 : « @soussignée|soussigné », un accord selon l'auteur du document (§CHAMP-AUTEUR).
    const auteur = requete.trim().startsWith("@");
    const [f, m] = requete.trim().replace(/^@/, "").split("|").map((x) => x.trim());
    return f && m ? [{ sorte: "accord", feminin: f, masculin: m, ...(auteur ? { auteur: true } : {}) }] : [{ sorte: "aide-accord" }];
  }
  const classement = contexte ? suggerer(contexte) : CHAMPS.map((c) => ({ champ: c, score: 0, raison: "" }));
  const rang = new Map(classement.map((x, i) => [x.champ.nom, i]));
  const raison = new Map(classement.map((x) => [x.champ.nom, x.score > 0.9 ? x.raison : ""]));
  const q = cleChamp(requete);
  const enTete: Proposition[] = enPlus.map((c) => ({ sorte: "champ", champ: c }));
  if (!q) return [...enTete, ...classement.map((x): Proposition => ({ sorte: "champ", champ: x.champ, raison: raison.get(x.champ.nom) })), { sorte: "aide-accord" }];
  const notes = [...enPlus, ...CHAMPS].map((c) => {
    const n = cleChamp(c.nom);
    const note = n.startsWith(q) ? 0 : n.split(" ").some((mot) => mot.startsWith(q)) ? 1 : n.includes(q) ? 2 : normaliser(c.aide).includes(q) ? 3 : 9;
    return { c, note };
  })
    .filter((x) => x.note < 9)
    .sort((a, b) => a.note - b.note || (rang.get(a.c.nom) ?? -1) - (rang.get(b.c.nom) ?? -1));
  const r: Proposition[] = notes.map((x) => ({ sorte: "champ", champ: x.c, raison: raison.get(x.c.nom) }));
  if ("accord".startsWith(q)) r.push({ sorte: "aide-accord" });
  // 0.76.0 (§CHAMP-A-REMPLIR) : ce qu'on a tapé, en champ à remplir à la main.
  const nom = requete.trim().replace(/^\?/, "").trim();
  return nom ? [...r.slice(0, 11), { sorte: "aRemplir", nom }] : r.slice(0, 12);
}

/** Le contexte figé d'un éditeur (destinataires, modèles…), que l'éditeur complète avec la position du curseur. */
export type ContexteFixe = Omit<ContexteSuggestion, "avant" | "debutDeLettre" | "zone" | "usage">;

/** Ce qui précède le curseur, champs compris, et si l'on est en tout début de texte. */
export function contexteCurseur(editor: Editor, retirer = ""): { avant: string; debutDeLettre: boolean } {
  const { from } = editor.state.selection;
  const feuille = (n: { type: { name: string }; attrs: Record<string, unknown> }) => (n.type.name === "champ" ? `«${String(n.attrs.jeton)}»` : "");
  let tout = editor.state.doc.textBetween(0, from, "\n", feuille);
  if (retirer && tout.endsWith(retirer)) tout = tout.slice(0, -retirer.length);
  return { avant: tout.slice(-300), debutDeLettre: !tout.trim() };
}

interface EtatSuggestion {
  items: Proposition[];
  rect: DOMRect | null;
  choisir: (p: Proposition) => void;
}

interface Pont {
  maj: (p: SuggestionProps<Proposition, Proposition> | null) => void;
  touche: (e: KeyboardEvent, sortir: () => void) => boolean;
}

/** §COURRIERS-EDITEUR-SUGGESTION — Deux déclencheurs, « { » et « « », un seul menu. */
function extensionSuggestion(pont: RefObject<Pont>, contexte: RefObject<(() => ContexteFixe) | undefined>, zone: ContexteSuggestion["zone"], declencheurs: readonly string[] = ["{", "«"], enPlus?: RefObject<(() => Champ[]) | undefined>) {
  return Extension.create({
    name: "suggestionChamps",
    addProseMirrorPlugins() {
      return declencheurs.map((char) => {
        const cle = new PluginKey(`champs-${char === "{" ? "accolade" : char === "«" ? "chevron" : "barre"}`);
        return Suggestion<Proposition, Proposition>({
          editor: this.editor,
          char,
          pluginKey: cle,
          // 0.50.0 : « / » (§CHAMP-BARRE) ne s'ouvre qu'en début de mot, et se referme à l'espace :
          // « et/ou » ou une date « 12/03 » restent du texte.
          allowSpaces: char !== "/",
          // « l'«Établissement» », « («Commune») » : le déclencheur peut suivre n'importe quoi.
          allowedPrefixes: char === "/" ? [" ", "\u00a0", "("] : null,
          decorationClass: "suggestion-en-cours",
          items: ({ query, editor }) => {
            const fixe = contexte.current?.();
            const plus = enPlus?.current?.() ?? [];
            if (!fixe) return propositions(query, undefined, plus);
            return propositions(query, { ...fixe, ...contexteCurseur(editor, `${char}${query}`), zone, usage: lireUsage() }, plus);
          },
          command: ({ editor, range, props }) => {
            if (props.sorte === "aide-accord") return;
            const jeton = jetonDe(props);
            editor.chain().focus().insertContentAt(range, champIci(editor, jeton, range.from)).run(); // 0.93.0 (§CHAMP-POLICE)
            if (props.sorte === "champ" && props.champ.groupe !== "Tableur") noterUsage(props.champ.nom);
          },
          render: () => ({
            onStart: (p) => pont.current.maj(p),
            onUpdate: (p) => pont.current.maj(p),
            onExit: () => pont.current.maj(null),
            onKeyDown: ({ event, view }) => pont.current.touche(event, () => exitSuggestion(view, cle)),
          }),
        });
      });
    },
  });
}

/** Le menu lui-même, posé sous le curseur. */
function MenuSuggestion({ etat, indice, onIndice }: { etat: EtatSuggestion; indice: number; onIndice: (i: number) => void }) {
  const ctx = useContext(EditeurContexte);
  const boite = useRef<HTMLDivElement>(null);
  const [style, setStyle] = useState<CSSProperties>({ visibility: "hidden" });
  useLayoutEffect(() => {
    const r = etat.rect;
    const b = boite.current?.getBoundingClientRect();
    if (!r || !b) return;
    const dessous = r.bottom + 6 + b.height < window.innerHeight || r.top - 6 - b.height < 0;
    setStyle({ top: dessous ? r.bottom + 6 : r.top - 6 - b.height, left: Math.max(8, Math.min(r.left - 8, window.innerWidth - b.width - 8)) });
  }, [etat]);
  useEffect(() => {
    boite.current?.querySelector(`[data-indice="${indice}"]`)?.scrollIntoView({ block: "nearest" });
  }, [indice]);
  return createPortal(
    <div ref={boite} className="menu-champs" role="listbox" aria-label="Champs à insérer" style={style}>
      <ul className="menu-champs__liste">
        {etat.items.map((p, i) => {
          const choisi = i === indice;
          if (p.sorte === "aide-accord")
            return (
              <li key="accord" data-indice={i} className={`menu-champs__aide${choisi ? " est-choisi" : ""}`} role="option" aria-selected={choisi} onMouseEnter={() => onIndice(i)}>
                <span className="fr-icon-parent-line fr-icon--sm" aria-hidden="true" /> <span><strong>Un accord ?</strong> Tapez la forme féminine, une barre, puis la masculine : <kbd>chère|cher</kbd> (selon le destinataire), <kbd>@soussignée|soussigné</kbd> (selon l'auteur)</span>
              </li>
            );
          const jeton = jetonDe(p);
          const valeur = p.sorte === "aRemplir" ? null : valeurEnLigne(jeton, ctx);
          return (
            <li
              key={jeton}
              data-indice={i}
              className={`menu-champs__item${choisi ? " est-choisi" : ""}`}
              role="option"
              aria-selected={choisi}
              onMouseEnter={() => onIndice(i)}
              onMouseDown={(e) => {
                e.preventDefault();
                etat.choisir(p);
              }}
            >
              <span className={`menu-champs__nom menu-champs__nom--${p.sorte}`}>{p.sorte === "accord" ? `${p.feminin} / ${p.masculin}` : p.sorte === "aRemplir" ? `[${p.nom}]` : p.champ.nom}</span>
              <span className="menu-champs__exemple">
                {p.sorte === "aRemplir" ? "À remplir à la main, d'un clic" : p.sorte === "accord" ? (p.auteur ? "Accord selon l'auteur du document" : "Accord selon la civilité") : valeur !== null ? valeur || "vide pour ce destinataire" : p.champ.exemple.replace(/\n/g, " · ")}
              </span>
              {p.sorte === "champ" && (p.raison ? <span className="menu-champs__raison" title="Pourquoi cette proposition">✦ {p.raison}</span> : <span className="menu-champs__groupe">{p.champ.groupe}</span>)}
            </li>
          );
        })}
      </ul>
      <p className="menu-champs__pied"><kbd>↑</kbd><kbd>↓</kbd> choisir · <kbd>Entrée</kbd> insérer · <kbd>Échap</kbd> fermer</p>
    </div>,
    document.body,
  );
}

/**
 * §CHAMP-MENU — Le menu des champs d'un éditeur : son extension (les déclencheurs) et ce qu'il
 * affiche. Courriers l'ouvre par « { » et « « » ; Rédiger aussi par « / » (0.50.0).
 */
export function useMenuChamps(contexte: (() => ContexteFixe) | undefined, zone: ContexteSuggestion["zone"], declencheurs: readonly string[] = ["{", "«"], enPlus?: () => Champ[]) {
  const contexteRef = useRef(contexte);
  contexteRef.current = contexte;
  const enPlusRef = useRef(enPlus);
  enPlusRef.current = enPlus;
  const [sugg, setSugg] = useState<EtatSuggestion | null>(null);
  const [indice, setIndice] = useState(0);
  const etatRef = useRef({ sugg, indice });
  etatRef.current = { sugg, indice };
  const pont = useRef<Pont>({
    maj: (p) => {
      if (!p || !p.items.length) {
        setSugg(null);
        return;
      }
      setSugg((avant) => {
        if (!avant || avant.items.length !== p.items.length) setIndice(0);
        return { items: p.items, rect: p.clientRect?.() ?? null, choisir: (x) => p.command(x) };
      });
    },
    touche: (e, sortir) => {
      const { sugg: s, indice: i } = etatRef.current;
      if (!s || !s.items.length) return false;
      if (e.key === "ArrowDown") {
        setIndice((i + 1) % s.items.length);
        return true;
      }
      if (e.key === "ArrowUp") {
        setIndice((i - 1 + s.items.length) % s.items.length);
        return true;
      }
      if (e.key === "Enter" || e.key === "Tab") {
        const p = s.items[i];
        if (p && p.sorte !== "aide-accord") {
          s.choisir(p);
          return true;
        }
        return false;
      }
      if (e.key === "Escape") {
        // On referme pour de bon : le menu, et la recherche en cours dans l'éditeur.
        etatRef.current = { sugg: null, indice: 0 };
        setSugg(null);
        sortir();
        return true;
      }
      return false;
    },
  });

  // L'extension se crée une fois pour toutes.
  const extension = useMemo(() => extensionSuggestion(pont, contexteRef, zone, declencheurs, enPlusRef), [zone, declencheurs.join("")]); // eslint-disable-line react-hooks/exhaustive-deps
  return { extension, ouvert: Boolean(sugg), menu: sugg ? <MenuSuggestion etat={sugg} indice={Math.min(indice, sugg.items.length - 1)} onIndice={setIndice} /> : null };
}

// ---------------------------------------------------------------------------
// L'éditeur

/** Le document d'une seule ligne (l'objet) : un paragraphe, pas davantage. */
const DocumentUneLigne = Node.create({ name: "doc", topNode: true, content: "paragraph" });

export function EditeurRiche({
  valeur,
  onChange,
  uneLigne = false,
  placeholder,
  etiquette,
  onActif,
  onEntree,
  onPret,
  className,
  contexte,
  zone = "corps",
  correction = null,
  onRemarques,
}: {
  valeur: string;
  onChange: (texte: string) => void;
  uneLigne?: boolean;
  placeholder: string;
  /** Nom de la zone, pour les lecteurs d'écran (« Corps du courrier »). */
  etiquette: string;
  /** La zone reçoit le curseur : le ruban agira sur elle. */
  onActif?: (e: Editor) => void;
  /** Entrée dans une zone d'une ligne : on passe à la suivante. */
  onEntree?: () => void;
  /** L'éditeur est prêt : le ruban peut s'en servir avant même le premier clic. */
  onPret?: (e: Editor) => void;
  className?: string;
  /** Le contexte des suggestions (destinataires, modèles de l'équipe…). */
  contexte?: () => ContexteFixe;
  zone?: ContexteSuggestion["zone"];
  /** Lot 18 : le profil du correcteur (null : pas de correction dans cette zone). */
  correction?: ContexteRedaction | null;
  /** Les remarques en cours, pour le panneau de relecture. */
  onRemarques?: (r: Remarque[]) => void;
}) {
  const correcteur = useCorrecteur();
  const corrige = Boolean(correction) && correcteur.reglages.actif;
  const [bulle, setBulle] = useState<{ ici: Souligne[]; ancre: Ancre } | null>(null);
  const surClic = useRef<((ici: Souligne[], view: import("@tiptap/pm/view").EditorView) => void) | null>(null);
  surClic.current = (ici, view) => {
    if (!ici.length) return setBulle(null);
    const debut = view.coordsAtPos(ici[0].de);
    const fin = view.coordsAtPos(ici[0].a);
    setBulle({ ici, ancre: { gauche: debut.left, haut: debut.top, bas: Math.max(debut.bottom, fin.bottom) } });
  };
  const contexteRef = useRef(contexte);
  contexteRef.current = contexte;
  const dernierTexte = useRef(valeur);
  const changer = useRef(onChange);
  changer.current = onChange;
  const entree = useRef(onEntree);
  entree.current = onEntree;
  const actif = useRef(onActif);
  actif.current = onActif;

  const { extension: suggestionChamps, menu: menuChamps, ouvert: suggOuvert } = useMenuChamps(contexte, zone);
  const extensions = useMemo(
    () => [
      StarterKit.configure({
        heading: false,
        codeBlock: false,
        code: false,
        blockquote: false,
        horizontalRule: false,
        strike: false,
        link: false,
        orderedList: false,
        hardBreak: false,
        trailingNode: false,
        ...(uneLigne ? { document: false, bulletList: false, listItem: false, listKeymap: false } : {}),
      }),
      ...(uneLigne ? [DocumentUneLigne] : []),
      Placeholder.configure({ placeholder }),
      NoeudChamp,
      suggestionChamps,
      extensionCorrecteur(surClic),
      // §COMPLETION-EDITEUR : la suite d'Albert, Tab pour la prendre (logiciel pour Windows).
      extensionCompletion(),
      Extension.create({
        name: "entreeUneLigne",
        addKeyboardShortcuts: (): Record<string, () => boolean> =>
          uneLigne
            ? {
                Enter: () => {
                  entree.current?.();
                  return true;
                },
              }
            : {},
      }),
    ],
    // Les extensions se créent une fois pour toutes : la valeur du texte de remplacement suffit.
    [uneLigne, placeholder, zone],
  );

  const editor = useEditor({
    extensions,
    content: versDocument(valeur, uneLigne),
    shouldRerenderOnTransaction: false,
    editorProps: {
      attributes: {
        class: `editeur-riche__zone${className ? ` ${className}` : ""}`,
        "aria-label": etiquette,
        role: "textbox",
        "aria-multiline": uneLigne ? "false" : "true",
        // Avec le correcteur de l'outil, celui du navigateur se tait : deux soulignements se brouilleraient.
        spellcheck: corrige ? "false" : "true",
        lang: "fr",
      },
    },
    onUpdate: ({ editor: e }) => {
      const t = versTexte(e.getJSON());
      dernierTexte.current = t;
      changer.current(t);
      setBulle(null);
      setRelire((n) => n + 1);
    },
    onFocus: ({ editor: e }) => actif.current?.(e),
  });

  // §CORRECTEUR-RELECTURE — Relecture, un instant après la dernière frappe. Le résultat n'est posé que
  // si le texte n'a pas bougé entre-temps ; sinon, la relecture suivante s'en chargera.
  const [relire, setRelire] = useState(0);
  const remarquesRef = useRef(onRemarques);
  remarquesRef.current = onRemarques;
  const cleCorrection = correction ? JSON.stringify(correction) : "";
  useEffect(() => {
    if (!editor) return;
    if (!corrige || !correction) {
      appliquerSoulignes(editor.view, []);
      remarquesRef.current?.([]);
      return;
    }
    let vivant = true;
    const t = window.setTimeout(() => {
      const doc = editor.state.doc;
      const texte = texteDuDocument(doc, exempleJeton);
      void corriger(texte.texte, correction).then((brutes) => {
        if (!vivant || editor.isDestroyed || !editor.state.doc.eq(doc)) return;
        const r = correcteur.filtrer(brutes);
        const soulignes = versSoulignes(texte, r);
        appliquerSoulignes(editor.view, soulignes);
        remarquesRef.current?.(soulignes.map((s) => s.r));
      });
    }, 400);
    return () => {
      vivant = false;
      window.clearTimeout(t);
    };
  }, [editor, relire, corrige, cleCorrection, correcteur.version]); // eslint-disable-line react-hooks/exhaustive-deps

  const appliquerSuggestion = (s: Souligne, par: string) => {
    if (!editor) return;
    editor.view.dispatch(editor.state.tr.insertText(par, s.de, s.a));
    editor.view.focus();
    setBulle(null);
  };

  const pret = useRef(onPret);
  pret.current = onPret;
  useEffect(() => {
    if (editor) pret.current?.(editor);
  }, [editor]);

  // Un texte changé du dehors (modèle ouvert, nouveau courrier) remplace le contenu ; nos propres
  // modifications, elles, ne reviennent pas en boucle.
  useEffect(() => {
    if (!editor || valeur === dernierTexte.current) return;
    dernierTexte.current = valeur;
    editor.commands.setContent(versDocument(valeur, uneLigne), { emitUpdate: false });
  }, [editor, valeur, uneLigne]);

  return (
    <div className="editeur-riche">
      <EditorContent editor={editor} />
      {menuChamps}
      {bulle && !suggOuvert && (
        <BulleCorrection
          remarques={bulle.ici.map((x) => x.r)}
          ancre={bulle.ancre}
          texte={editor ? texteDuDocument(editor.state.doc, exempleJeton).texte : ""}
          onAppliquer={(r, par) => {
            const s = bulle.ici.find((x) => x.r === r);
            if (s) appliquerSuggestion(s, par);
          }}
          onFermer={() => setBulle(null)}
        />
      )}
    </div>
  );
}

/** L'exemple d'un champ, pour que la grammaire autour reste juste (« Madame la Directrice »). */
function exempleJeton(jeton: string): string {
  const j = lireJeton(jeton);
  if (j.sorte === "champ") return j.champ.exemple.split("\n")[0];
  if (j.sorte === "accord") return j.feminin;
  if (j.sorte === "texte") return jeton.trim();
  return "Durand";
}

// ---------------------------------------------------------------------------
// Le ruban

/** §COURRIERS-RUBAN — Le ruban d'outils, sur la zone active. */
export function Ruban({
  editeur,
  word,
  maireAuMasculin,
  onMaireAuMasculin,
  valeurs,
  onValeurs,
  navigation,
  onEnTete,
  signataires = [],
  onSignataire,
}: {
  editeur: Editor | null;
  /** Avec un modèle Word : on copie les champs au lieu de les insérer. */
  word: boolean;
  maireAuMasculin: boolean;
  onMaireAuMasculin: (v: boolean) => void;
  valeurs: boolean;
  onValeurs: (v: boolean) => void;
  /** Le sélecteur de destinataire (aperçu des valeurs). */
  navigation?: React.ReactNode;
  onEnTete?: () => void;
  /** Version 0.20.0 : les signataires habituels (§REGISTRE-SIGNATAIRES) ; un clic pose leur bloc dans la signature. */
  signataires?: { id: string; libelle: string; bloc: string }[];
  onSignataire?: (bloc: string) => void;
}) {
  const etat = useEditorState({
    editor: editeur,
    selector: ({ editor: e }) =>
      e
        ? {
            gras: e.isActive("bold"),
            italique: e.isActive("italic"),
            souligne: e.isActive("underline"),
            liste: e.isActive("bulletList"),
            listePossible: e.can().toggleBulletList(),
            annuler: e.can().undo(),
            refaire: e.can().redo(),
          }
        : null,
  });
  const [menu, setMenu] = useState<"" | "champs" | "accord" | "signataire">("");
  const [message, setMessage] = useState("");
  const boite = useRef<HTMLDivElement>(null);
  useFermeture(boite, () => setMenu(""));

  useEffect(() => {
    if (!message) return;
    const t = window.setTimeout(() => setMessage(""), 5000);
    return () => window.clearTimeout(t);
  }, [message]);

  const placer = async (jeton: string) => {
    setMenu("");
    if (!word && editeur) {
      insererChamp(editeur, jeton);
      return;
    }
    const texte = `«${jeton}»`;
    try {
      await navigator.clipboard.writeText(texte);
      setMessage(`${texte} est copié : collez-le dans votre modèle Word, à sa place (Ctrl V).`);
    } catch {
      setMessage(`Recopiez ce champ dans votre modèle Word : ${texte}`);
    }
  };

  const bouton = (libelle: string, raccourci: string, actif: boolean | undefined, action: () => void, contenu: React.ReactNode, desactive = false) => (
    <button
      type="button"
      className={`ruban__bouton${actif ? " est-actif" : ""}`}
      aria-pressed={actif}
      aria-label={`${libelle} (${raccourci})`}
      title={`${libelle} (${raccourci})`}
      disabled={!editeur || desactive}
      onMouseDown={(e) => e.preventDefault()}
      onClick={action}
    >
      {contenu}
    </button>
  );

  return (
    <div className="ruban" role="toolbar" aria-label="Outils du courrier" ref={boite}>
      {!word && (
        <>
          <div className="ruban__groupe" aria-label="Historique">
            {bouton("Annuler", "Ctrl Z", undefined, () => editeur?.chain().focus().undo().run(), <span className="fr-icon-arrow-go-back-line fr-icon--sm" aria-hidden="true" />, !etat?.annuler)}
            {bouton("Rétablir", "Ctrl Y", undefined, () => editeur?.chain().focus().redo().run(), <span className="fr-icon-arrow-go-forward-line fr-icon--sm" aria-hidden="true" />, !etat?.refaire)}
          </div>
          <div className="ruban__groupe" aria-label="Mise en forme">
            {bouton("Gras", "Ctrl B", etat?.gras, () => editeur?.chain().focus().toggleBold().run(), <strong>G</strong>)}
            {bouton("Italique", "Ctrl I", etat?.italique, () => editeur?.chain().focus().toggleItalic().run(), <em>I</em>)}
            {bouton("Souligné", "Ctrl U", etat?.souligne, () => editeur?.chain().focus().toggleUnderline().run(), <u>S</u>)}
            {bouton("Liste à puces", "Ctrl Maj 8", etat?.liste, () => editeur?.chain().focus().toggleBulletList().run(), <span className="fr-icon-list-unordered fr-icon--sm" aria-hidden="true" />, !etat?.listePossible && !etat?.liste)}
          </div>
        </>
      )}

      <div className="ruban__groupe" aria-label="Champs">
        <div className="ruban__menu">
          <button type="button" className="ruban__bouton ruban__bouton--texte" aria-expanded={menu === "champs"} onMouseDown={(e) => e.preventDefault()} onClick={() => setMenu(menu === "champs" ? "" : "champs")}>
            <span className="fr-icon-braces-line fr-icon--sm" aria-hidden="true" /> {word ? "Copier un champ" : "Champ"} <span className="fr-icon-arrow-down-s-line fr-icon--sm" aria-hidden="true" />
          </button>
          {menu === "champs" && (
            <div className="ruban__panneau ruban__panneau--champs" role="menu">
              {!word && <p className="ruban__astuce">Astuce : tapez <kbd>{"{"}</kbd> dans le texte pour chercher un champ sans quitter le clavier.</p>}
              {GROUPES.map((g) => (
                <div key={g} className="ruban__section">
                  <p className="ruban__titre">{g}</p>
                  {CHAMPS.filter((c) => c.groupe === g).map((c) => (
                    <button key={c.nom} type="button" role="menuitem" className="ruban__champ" title={c.aide || undefined} onMouseDown={(e) => e.preventDefault()} onClick={() => void placer(c.nom)}>
                      <span className="ruban__nom">{c.nom}</span>
                      <span className="ruban__exemple">{c.exemple.split("\n")[0]}{c.exemple.includes("\n") ? "…" : ""}</span>
                    </button>
                  ))}
                </div>
              ))}
            </div>
          )}
        </div>
        <div className="ruban__menu">
          <button type="button" className="ruban__bouton ruban__bouton--texte" aria-expanded={menu === "accord"} onMouseDown={(e) => e.preventDefault()} onClick={() => setMenu(menu === "accord" ? "" : "accord")}>
            <span className="fr-icon-parent-line fr-icon--sm" aria-hidden="true" /> Accord
          </button>
          {menu === "accord" && <PanneauAccord word={word} onInserer={(f, m) => void placer(`${f}|${m}`)} />}
        </div>
      </div>

      {!word && (
        <div className="ruban__groupe ruban__groupe--apercu" aria-label="Affichage des champs">
          <div className="ruban__bascule" role="radiogroup" aria-label="Afficher">
            <button type="button" role="radio" aria-checked={!valeurs} className={!valeurs ? "est-actif" : ""} onClick={() => onValeurs(false)}>Champs</button>
            <button type="button" role="radio" aria-checked={valeurs} className={valeurs ? "est-actif" : ""} onClick={() => onValeurs(true)}>Valeurs</button>
          </div>
          {valeurs && navigation}
        </div>
      )}

      <div className="ruban__groupe" aria-label="Formules">
        <div className="fr-checkbox-group fr-checkbox-group--sm ruban__case">
          <input type="checkbox" id="ruban-maire" checked={maireAuMasculin} onChange={(e) => onMaireAuMasculin(e.target.checked)} />
          <label className="fr-label" htmlFor="ruban-maire" title="S'applique à toutes les formules d'appel et adresses du document, pour toutes les mairies dirigées par une femme.">« Madame le Maire »</label>
        </div>
      </div>

      {onEnTete && (
        <div className="ruban__groupe ruban__groupe--fin">
          {onSignataire && (
            <div className="ruban__menu">
              <button type="button" className="ruban__bouton ruban__bouton--texte" aria-expanded={menu === "signataire"} onMouseDown={(e) => e.preventDefault()} onClick={() => setMenu(menu === "signataire" ? "" : "signataire")}>
                <span className="fr-icon-ball-pen-line fr-icon--sm" aria-hidden="true" /> Signataire <span className="fr-icon-arrow-down-s-line fr-icon--sm" aria-hidden="true" />
              </button>
              {menu === "signataire" && (
                <div className="ruban__panneau ruban__panneau--signataire" role="menu">
                  {signataires.length === 0 ? (
                    <p className="ruban__astuce">Aucun signataire n'est réglé. L'administrateur les saisit dans le <a href="#/registre">registre du courrier départ</a>.</p>
                  ) : (
                    signataires.map((s) => (
                      <button key={s.id} type="button" role="menuitem" className="ruban__champ" onMouseDown={(e) => e.preventDefault()} onClick={() => { onSignataire(s.bloc); setMenu(""); }}>
                        <span className="ruban__nom">{s.libelle}</span>
                        <span className="ruban__exemple">{s.bloc.split("\n").filter(Boolean).slice(-1)[0] ?? ""}</span>
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>
          )}
          <button type="button" className="ruban__bouton ruban__bouton--texte" onClick={onEnTete}>
            <span className="fr-icon-file-text-line fr-icon--sm" aria-hidden="true" /> En-tête
          </button>
        </div>
      )}
      {message && <p className="ruban__message" role="status">{message}</p>}
    </div>
  );
}

/** Le petit formulaire d'accord du ruban. */
function PanneauAccord({ word, onInserer }: { word: boolean; onInserer: (f: string, m: string) => void }) {
  const [f, setF] = useState("");
  const [m, setM] = useState("");
  return (
    <form
      className="ruban__panneau ruban__panneau--accord"
      onSubmit={(e) => {
        e.preventDefault();
        if (f.trim() && m.trim()) onInserer(f.trim(), m.trim());
      }}
    >
      <p className="fr-text--sm fr-mb-1w">Un mot qui s'accorde avec la personne. L'outil choisit selon sa civilité, et écrit les deux formes si elle est inconnue.</p>
      <div className="bulle-champ__deux">
        <div className="fr-input-group fr-mb-0">
          <label className="fr-label fr-text--sm" htmlFor="accord-f">Madame</label>
          <input id="accord-f" className="fr-input" value={f} placeholder="chère" autoFocus onChange={(e) => setF(e.target.value)} />
        </div>
        <div className="fr-input-group fr-mb-0">
          <label className="fr-label fr-text--sm" htmlFor="accord-m">Monsieur</label>
          <input id="accord-m" className="fr-input" value={m} placeholder="cher" onChange={(e) => setM(e.target.value)} />
        </div>
      </div>
      <button type="submit" className="fr-btn fr-btn--sm fr-mt-1w" disabled={!f.trim() || !m.trim()}>{word ? "Copier l'accord" : "Insérer"}</button>
    </form>
  );
}

// ---------------------------------------------------------------------------
// En-tête et lieu

/** §COURRIERS-REGLAGES — L'expéditeur et le lieu des courriers rédigés dans l'outil, communs à l'équipe. */
export const CLE_EXPEDITEUR = "CourrierExpediteur";
export const CLE_LIEU = "CourrierLieu";
export const EXPEDITEUR_PAR_DEFAUT = "Direction des services départementaux de l'Éducation nationale d'Eure-et-Loir\nDivision de la prospective et des moyens";
export const LIEU_PAR_DEFAUT = "Chartres";

export function FenetreEnTete({ expediteur, lieu, onEnregistrer, onFermer }: { expediteur: string; lieu: string; onEnregistrer: (expediteur: string, lieu: string) => Promise<void>; onFermer: () => void }) {
  const [e, setE] = useState(expediteur);
  const [l, setL] = useState(lieu);
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState("");
  return (
    <Fenetre titre="En-tête et lieu des courriers" onFermer={onFermer}>
      <p className="fr-text--sm texte-discret">Communs à toute l'équipe, pour les courriers rédigés dans l'outil. Un modèle Word, lui, garde son propre papier à en-tête.</p>
      <div className="fr-input-group">
        <label className="fr-label" htmlFor="entete-exp">Expéditeur<span className="fr-hint-text">En haut à gauche, ligne par ligne : service, affaire suivie par, téléphone…</span></label>
        <textarea id="entete-exp" className="fr-input" rows={5} value={e} onChange={(x) => setE(x.target.value)} />
      </div>
      <div className="fr-input-group">
        <label className="fr-label" htmlFor="entete-lieu">Lieu<span className="fr-hint-text">La lettre est datée « {l.trim() || "…"}, le 3 décembre 2026 ».</span></label>
        <input id="entete-lieu" className="fr-input" value={l} onChange={(x) => setL(x.target.value)} />
      </div>
      {erreur && <p className="fr-error-text" role="alert">{erreur}</p>}
      <ul className="fr-btns-group fr-btns-group--inline-md fr-btns-group--right">
        <li><button type="button" className="fr-btn fr-btn--secondary" onClick={onFermer}>Annuler</button></li>
        <li>
          <button
            type="button"
            className="fr-btn"
            disabled={enCours}
            onClick={async () => {
              setEnCours(true);
              try {
                await onEnregistrer(e.trim(), l.trim());
                onFermer();
              } catch (x) {
                setErreur(x instanceof Error ? x.message : String(x));
                setEnCours(false);
              }
            }}
          >
            Enregistrer pour l'équipe
          </button>
        </li>
      </ul>
    </Fenetre>
  );
}

// ---------------------------------------------------------------------------
// Insérer au clic : le sélecteur de champ, et la palette à côté de la feuille

/** Insère un champ à l'endroit du curseur, et retient l'habitude. */
export function insererChamp(editeur: Editor | null, jeton: string) {
  if (!editeur) return;
  editeur.chain().focus().insertContent(champIci(editeur, jeton)).run(); // 0.93.0 (§CHAMP-POLICE)
  if (!jeton.includes("|")) noterUsage(jeton);
}

const echapperHtml = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Du HTML pour le glisser-déposer : les champs deviennent des étiquettes à l'arrivée. */
export function htmlDepuisTexte(texte: string): string {
  return texte
    .split("\n")
    .map((ligne) => `<p>${echapperHtml(ligne).replace(/«([^«»\n]{1,80})»/g, (_m, nom: string) => `<span data-champ="${nom}">«${nom}»</span>`)}</p>`)
    .join("");
}

/**
 * §COURRIERS-CHOIX-CHAMP — Le sélecteur de champ : un champ de recherche, la liste classée selon le
 * contexte (raisons comprises), et la saisie d'un accord. Servi par la palette et par le modèle Word.
 */
export function ChoixChamp({ contexte, onChoisir, titre }: { contexte?: ContexteSuggestion; onChoisir: (jeton: string) => void; titre?: string }) {
  const [requete, setRequete] = useState("");
  const [indice, setIndice] = useState(0);
  const [accord, setAccord] = useState(false);
  const [f, setF] = useState("");
  const [m, setM] = useState("");
  const liste = propositions(requete, contexte).filter((p): p is Extract<Proposition, { sorte: "champ" | "accord" }> => p.sorte !== "aide-accord");
  const choisir = (p: (typeof liste)[number]) => onChoisir(p.sorte === "accord" ? `${p.feminin}|${p.masculin}` : p.champ.nom);
  const boite = useRef<HTMLUListElement>(null);
  useEffect(() => setIndice(0), [requete]);
  useEffect(() => {
    boite.current?.querySelector(`[data-indice="${indice}"]`)?.scrollIntoView({ block: "nearest" });
  }, [indice]);
  if (accord)
    return (
      <form
        className="choix-champ"
        onSubmit={(e) => {
          e.preventDefault();
          if (f.trim() && m.trim()) onChoisir(`${f.trim()}|${m.trim()}`);
        }}
      >
        <p className="choix-champ__titre">Un mot qui s'accorde</p>
        <div className="bulle-champ__deux">
          <div className="fr-input-group fr-mb-0">
            <label className="fr-label fr-text--sm" htmlFor="choix-f">Madame</label>
            <input id="choix-f" className="fr-input" value={f} placeholder="chère" autoFocus onChange={(e) => setF(e.target.value)} />
          </div>
          <div className="fr-input-group fr-mb-0">
            <label className="fr-label fr-text--sm" htmlFor="choix-m">Monsieur</label>
            <input id="choix-m" className="fr-input" value={m} placeholder="cher" onChange={(e) => setM(e.target.value)} />
          </div>
        </div>
        <div className="bulle-champ__actions fr-mt-1w">
          <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline" onClick={() => setAccord(false)}>Retour</button>
          <button type="submit" className="fr-btn fr-btn--sm" disabled={!f.trim() || !m.trim()}>Poser l'accord</button>
        </div>
      </form>
    );
  return (
    <div className="choix-champ">
      {titre && <p className="choix-champ__titre">{titre}</p>}
      <input
        className="fr-input choix-champ__recherche"
        type="search"
        placeholder="Chercher un champ…"
        aria-label="Chercher un champ"
        autoFocus
        value={requete}
        onChange={(e) => setRequete(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setIndice(Math.min(indice + 1, liste.length - 1));
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setIndice(Math.max(indice - 1, 0));
          } else if (e.key === "Enter" && liste[indice]) {
            e.preventDefault();
            choisir(liste[indice]);
          }
        }}
      />
      <ul className="choix-champ__liste" ref={boite} role="listbox" aria-label="Champs">
        {liste.map((p, i) => (
          <li key={p.sorte === "accord" ? "accord" : p.champ.nom} data-indice={i} role="option" aria-selected={i === indice} className={i === indice ? "est-choisi" : ""} onMouseEnter={() => setIndice(i)} onMouseDown={(e) => e.preventDefault()} onClick={() => choisir(p)}>
            <span className={`menu-champs__nom menu-champs__nom--${p.sorte}`}>{p.sorte === "accord" ? `${p.feminin} / ${p.masculin}` : p.champ.nom}</span>
            {p.sorte === "champ" && p.raison && <span className="menu-champs__raison">✦ {p.raison}</span>}
          </li>
        ))}
        {!liste.length && <li className="choix-champ__vide">Aucun champ de ce nom. Pour un accord, tapez <kbd>chère|cher</kbd>.</li>}
      </ul>
      <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline fr-icon-parent-line fr-btn--icon-left" onClick={() => setAccord(true)}>Un accord (chère / cher)…</button>
    </div>
  );
}

export interface Bloc {
  titre: string;
  description: string;
  texte: string;
}

/**
 * §COURRIERS-PALETTE — La palette, à côté de la feuille : les champs suggérés à l'endroit du
 * curseur (ils changent quand on se déplace dans la lettre), des blocs tout faits, et tous les
 * champs. Un clic insère au curseur ; on peut aussi les glisser sur la feuille.
 */
export function PaletteChamps({ editeur, contexte, zone, blocs }: { editeur: Editor | null; contexte: () => ContexteFixe; zone: ContexteSuggestion["zone"]; blocs: Bloc[] }) {
  const position = useEditorState({
    editor: editeur,
    selector: ({ editor: e }) => (e ? contexteCurseur(e) : null),
    equalityFn: (a, b) => a?.avant === b?.avant && a?.debutDeLettre === b?.debutDeLettre,
  });
  const [tous, setTous] = useState(false);
  const suggestions = useMemo(() => {
    const ctx: ContexteSuggestion = { ...contexte(), avant: position?.avant ?? "", debutDeLettre: position?.debutDeLettre ?? false, zone, usage: lireUsage() };
    return suggerer(ctx).filter((s) => s.score > 0.9).slice(0, 5);
  }, [position, zone]); // eslint-disable-line react-hooks/exhaustive-deps
  // Rien ne désigne un champ en particulier à cet endroit : les plus courants, tout simplement.
  const courants = ["Formule d'appel", "Établissement", "Commune"];

  // 0.81.0 : glisser à la souris, avec la copie qui suit vraiment (§GLISSER-MATIERE).
  const glisser = (html: string, apercu?: string) => (e: React.PointerEvent<HTMLElement>) => prendreAuPointeur(e, { source: e.currentTarget, html, apercu });
  const champ = (nom: string, raison?: string) => (
    <button
      key={nom}
      type="button"
      className="palette__champ"
      onPointerDown={glisser(`<span data-champ="${nom}">«${nom}»</span>`, apercuChamp(nom, "champ"))}
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => insererChamp(editeur, nom)}
      disabled={!editeur}
      title={raison ? `Suggéré : ${raison}` : CHAMPS.find((c) => c.nom === nom)?.aide}
    >
      <span className="palette__nom">{nom}</span>
      {raison && <span className="palette__raison">{raison}</span>}
    </button>
  );

  return (
    <aside className="palette" aria-label="Champs et blocs à insérer">
      <section>
        <h3 className="palette__titre"><span aria-hidden="true">✦</span> Suggérés ici</h3>
        {suggestions.length ? (
          suggestions.map((s) => champ(s.champ.nom, s.raison))
        ) : (
          <>
            <p className="palette__vide">Rien de particulier à cet endroit ; les plus courants :</p>
            {courants.map((n) => champ(n))}
          </>
        )}
      </section>
      <section>
        <h3 className="palette__titre">Blocs</h3>
        {blocs.map((b) => (
          <button
            key={b.titre}
            type="button"
            className="palette__bloc"
            onPointerDown={glisser(htmlDepuisTexte(b.texte))}
            onMouseDown={(e) => e.preventDefault()}
            disabled={!editeur}
            onClick={() => {
              if (!editeur) return;
              const doc = versDocument(b.texte);
              editeur.chain().focus().insertContent(doc.content ?? []).run();
            }}
          >
            <span className="palette__nom">{b.titre}</span>
            <span className="palette__raison">{b.description}</span>
          </button>
        ))}
      </section>
      <section>
        <button type="button" className="palette__titre palette__titre--bouton" aria-expanded={tous} onClick={() => setTous(!tous)}>
          Tous les champs <span className={`fr-icon-arrow-${tous ? "up" : "down"}-s-line fr-icon--sm`} aria-hidden="true" />
        </button>
        {tous && GROUPES.map((g) => (
          <div key={g}>
            <p className="ruban__titre">{g}</p>
            {CHAMPS.filter((c) => c.groupe === g).map((c) => champ(c.nom))}
          </div>
        ))}
      </section>
      <p className="palette__astuce">Un clic insère au curseur ; on peut aussi glisser un champ ou un bloc sur la feuille.</p>
    </aside>
  );
}
