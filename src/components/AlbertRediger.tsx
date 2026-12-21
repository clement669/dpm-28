/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §POSTE-ALBERT-REDIGER — Albert dans Rédiger, à la manière des meilleurs éditeurs : là où l'on écrit.
 *
 * Quatre accès, un seul panneau :
 *   - le bouton « IA » du ruban ;
 *   - le clic droit dans le texte (Maj + clic droit garde le menu habituel de Windows : coller, orthographe) ;
 *   - Ctrl + J, au curseur ;
 *   - la petite étincelle qui paraît au bout d'une sélection.
 * Sur une sélection, Albert corrige, reformule, raccourcit… ; sans sélection, il travaille sur le paragraphe
 * du curseur, ou écrit à partir de notes. La proposition s'affiche sous le texte, les écarts marqués : on
 * remplace, on insère après, on la retouche ou l'on redemande. Rien n'est appliqué sans un clic, et
 * Ctrl + Z annule comme d'habitude. Les demandes et la lecture des réponses : §ALBERT-REDACTION.
 *
 * Dans le navigateur, Albert est hors de portée (l'API refuse les appels venus d'une page web) : le bouton
 * « IA » l'explique et propose d'ouvrir la page dans le logiciel pour Windows (§LOGICIEL-OUVRIR).
 */
import type { Editor } from "@tiptap/core";
import type { Node as NoeudPM } from "@tiptap/pm/model";
import { FormEvent, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ACTIONS_ALBERT, ActionAlbert, champsPerdus, ecarts, lireProposition, messagesRedaction, PASSAGE_MAX } from "../lib/albertRedaction";
import { appareilConcerne } from "../lib/logiciel";
import { champIci, versDocument } from "../lib/noeudChamp";
import { albertDiscuter, lireReglages } from "../poste/pont";
import { modeleAlbert } from "../poste/albertPoste";
import { BulleFlottante } from "./BulleFlottante";
import { useAuteurDocument } from "./AuteurDocument";
import { accordPropose, champAuteurPour, changerCasse, estUnMot, jetonAccord, jetonARemplir, selectionConvertible } from "../lib/actionsSelection";
import { accordAuteur, lireJeton } from "../lib/publipostage";
import { BoutonOuvrirDansLogiciel } from "./OuvrirDansLogiciel";

const EVENEMENT = "pilotage-dpm:albert-rediger";

/** Ouvrir le panneau d'Albert (bouton du ruban), au curseur. */
export const ouvrirAlbert = () => window.dispatchEvent(new Event(EVENEMENT));

const feuille = (n: NoeudPM) => (n.type.name === "champ" ? `«${String(n.attrs.jeton)}»` : "");

/** Le texte d'une plage, une ligne par paragraphe, « - » devant une puce, les champs entre chevrons. */
export function lirePassage(doc: NoeudPM, from: number, to: number): string {
  const lignes: string[] = [];
  doc.nodesBetween(from, to, (noeud, pos, parent) => {
    if (!noeud.isTextblock) return true;
    const debut = Math.max(from, pos + 1);
    const fin = Math.min(to, pos + noeud.nodeSize - 1);
    lignes.push((parent?.type.name === "listItem" ? "- " : "") + doc.textBetween(debut, fin, "\n", feuille));
    return false;
  });
  return lignes.join("\n").trim();
}

interface Cible {
  from: number;
  to: number;
  passage: string;
  /** Sans sélection : le paragraphe du curseur. */
  paragraphe: boolean;
  ancre: { gauche: number; haut: number; bas: number };
}

type Etape =
  | { nom: "menu" }
  | { nom: "attente"; libelle: string }
  | { nom: "proposition"; texte: string; action: ActionAlbert }
  | { nom: "erreur"; message: string }
  | { nom: "sans-cle" };

/** Ce sur quoi Albert travaillera : la sélection, sinon le paragraphe du curseur. */
function cibler(e: Editor, x?: number, y?: number): Cible {
  const { from, to, empty, $from } = e.state.selection;
  let a = from;
  let b = to;
  if (empty && $from.parent.isTextblock) {
    a = $from.start();
    b = $from.end();
  }
  const c1 = e.view.coordsAtPos(Math.min(a, e.state.doc.content.size));
  const c2 = e.view.coordsAtPos(Math.min(b, e.state.doc.content.size));
  const ancre = x !== undefined && y !== undefined ? { gauche: x, haut: y, bas: y } : { gauche: Math.min(c1.left, c2.left), haut: c1.top, bas: Math.max(c1.bottom, c2.bottom) };
  return { from: a, to: b, passage: lirePassage(e.state.doc, a, b), paragraphe: empty, ancre };
}

/** Le contenu à insérer : une ligne seule reste dans le paragraphe ; plusieurs lignes deviennent des paragraphes. */
function contenu(texte: string) {
  const doc = versDocument(texte);
  const blocs = doc.content ?? [];
  if (blocs.length === 1 && blocs[0].type === "paragraph") return blocs[0].content ?? [];
  return blocs;
}

function Ecarts({ avant, apres }: { avant: string; apres: string }) {
  const morceaux = avant ? ecarts(avant, apres) : null;
  if (!morceaux) return <div className="albert__texte">{apres}</div>;
  return (
    <div className="albert__texte">
      {morceaux.map((m, i) =>
        m.sorte === "pareil" ? <span key={i}>{m.texte}</span> : m.sorte === "ajout" ? <ins key={i}>{m.texte}</ins> : <del key={i}>{m.texte}</del>,
      )}
    </div>
  );
}

/** Le bouton « IA » du ruban. */
export function BoutonIA({ actif }: { actif: boolean }) {
  return (
    <button
      type="button"
      className="ruban__bouton ruban__bouton--texte ruban__bouton--ia"
      title="Albert, l'IA de l'État : corriger, reformuler, raccourcir, écrire (Ctrl J, ou clic droit dans le texte)"
      aria-label="IA : Albert (Ctrl J)"
      aria-haspopup="dialog"
      disabled={!actif}
      onMouseDown={(e) => e.preventDefault()}
      onClick={ouvrirAlbert}
    >
      <span className="fr-icon-sparkling-2-line fr-icon--sm" aria-hidden="true" />
      <span className="ruban__texte">IA</span>
    </button>
  );
}

/** Le panneau, le menu du clic droit et l'étincelle : posés une fois, à côté du ruban. */
interface Contextuel {
  x: number;
  y: number;
  selection: boolean;
  /** Les mots choisis, s'ils peuvent devenir un champ (sinon vide). */
  texte: string;
  /** Le champ sous la souris, s'il peut redevenir du texte. */
  champ?: { pos: number; jeton: string };
}

export function AlbertRediger({ editeur }: { editeur: Editor | null }) {
  const [cible, setCible] = useState<Cible | null>(null);
  const [etape, setEtape] = useState<Etape>({ nom: "menu" });
  const [consigne, setConsigne] = useState("");
  const [retouche, setRetouche] = useState("");
  const [edition, setEdition] = useState<string | null>(null);
  const [contextuel, setContextuel] = useState<Contextuel | null>(null);
  const [accord, setAccord] = useState<{ masculin: string; feminin: string } | null>(null);
  const auteur = useAuteurDocument(editeur);
  const [etincelle, setEtincelle] = useState<{ gauche: number; haut: number } | null>(null);
  const ancre = useRef<HTMLSpanElement>(null);
  const ancreMenu = useRef<HTMLSpanElement>(null);
  const essai = useRef(0);

  const ouvrir = (x?: number, y?: number) => {
    if (!editeur) return;
    setContextuel(null);
    setEtincelle(null);
    setCible(cibler(editeur, x, y));
    setEtape({ nom: "menu" });
    setConsigne("");
    setRetouche("");
    setEdition(null);
  };
  const fermer = () => {
    essai.current++;
    setCible(null);
    editeur?.commands.focus();
  };

  // Le bouton du ruban.
  useEffect(() => {
    const f = () => ouvrir();
    window.addEventListener(EVENEMENT, f);
    return () => window.removeEventListener(EVENEMENT, f);
  });

  // Ctrl + J, le clic droit, et l'étincelle au bout d'une sélection (logiciel seulement).
  useEffect(() => {
    if (!editeur) return;
    const dom = editeur.view.dom;
    const touche = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === "j") {
        e.preventDefault();
        ouvrir();
      }
    };
    const clicDroit = (e: MouseEvent) => {
      if (e.shiftKey || !editeur.isEditable) return;
      // §ACTIONS-SELECTION-MENU — 0.79.0 : le champ sous la souris, pour « Remettre en texte ».
      const etiquette = (e.target as HTMLElement).closest?.(".etiquette-champ");
      let champ: Contextuel["champ"];
      if (etiquette) {
        editeur.state.doc.descendants((n, p) => {
          if (champ) return false;
          if (n.type.name === "champ" && editeur.view.nodeDOM(p)?.contains(etiquette)) champ = { pos: p, jeton: String(n.attrs.jeton ?? "") };
          return true;
        });
      }
      // Un clic droit hors de la sélection place d'abord le curseur là, comme partout.
      const pos = editeur.view.posAtCoords({ left: e.clientX, top: e.clientY })?.pos;
      const { from, to } = editeur.state.selection;
      const dedans = pos === undefined || (pos >= from && pos <= to);
      const sel = editeur.state.selection;
      const texte = dedans && !sel.empty && sel.$from.parent === sel.$to.parent ? editeur.state.doc.textBetween(sel.from, sel.to, "\n", "\uFFFC") : "";
      const convertible = selectionConvertible(texte);
      const champUtile = champ && ["aRemplir", "accord"].includes(lireJeton(champ.jeton).sorte);
      // Dans le navigateur, sans Albert, je laisse le menu habituel quand je n'ai rien à proposer.
      if (!__POSTE__ && !convertible && !champUtile) return;
      e.preventDefault();
      if (!dedans && pos !== undefined) editeur.commands.setTextSelection(pos);
      setEtincelle(null);
      setAccord(null);
      setContextuel({ x: e.clientX, y: e.clientY, selection: !editeur.state.selection.empty, texte: convertible ? texte : "", champ: champUtile ? champ : undefined });
    };
    dom.addEventListener("keydown", touche);
    dom.addEventListener("contextmenu", clicDroit);
    let minuteur = 0;
    const selection = () => {
      window.clearTimeout(minuteur);
      setEtincelle(null);
      if (!__POSTE__) return;
      const { from, to, empty } = editeur.state.selection;
      if (empty || editeur.state.doc.textBetween(from, to, " ").trim().length < 12) return;
      minuteur = window.setTimeout(() => {
        if (!editeur.view.hasFocus()) return;
        const c = editeur.view.coordsAtPos(editeur.state.selection.to);
        setEtincelle({ gauche: c.right + 6, haut: c.top - 4 });
      }, 450);
    };
    const sortie = () => window.setTimeout(() => setEtincelle(null), 150);
    editeur.on("selectionUpdate", selection);
    editeur.on("blur", sortie);
    return () => {
      editeur.off("blur", sortie);
      window.clearTimeout(minuteur);
      dom.removeEventListener("keydown", touche);
      dom.removeEventListener("contextmenu", clicDroit);
      editeur.off("selectionUpdate", selection);
    };
  }, [editeur]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Envoyer une demande à Albert. Une demande ancienne, dépassée par une autre ou par la fermeture, est ignorée. */
  const demander = async (action: ActionAlbert, texteConsigne = "", sur?: string) => {
    if (!cible || !editeur) return;
    const n = ++essai.current;
    const def = ACTIONS_ALBERT.find((a) => a.id === action)!;
    setEdition(null);
    setEtape({ nom: "attente", libelle: def.libelle });
    try {
      if (!(await lireReglages()).cle_albert) return n === essai.current && setEtape({ nom: "sans-cle" });
      const passage = sur ?? cible.passage;
      const contexte = action === "ecrire" ? lirePassage(editeur.state.doc, 0, cible.from).slice(-3000) : "";
      const reponse = await albertDiscuter(await modeleAlbert(), messagesRedaction(action, passage, texteConsigne, contexte));
      const texte = lireProposition(reponse);
      if (!texte) throw new Error("Albert n'a rien proposé.");
      if (n === essai.current) setEtape({ nom: "proposition", texte, action });
    } catch (e) {
      if (n === essai.current) setEtape({ nom: "erreur", message: e instanceof Error ? e.message : String(e) });
    }
  };

  /** Appliquer la proposition : à la place du passage, ou juste après. */
  const appliquer = (texte: string, ou: "remplacer" | "apres" | "curseur") => {
    if (!cible || !editeur) return;
    const doc = editeur.state.doc;
    if (ou === "remplacer" && lirePassage(doc, cible.from, cible.to) !== cible.passage) {
      setEtape({ nom: "erreur", message: "le texte a changé entre-temps (peut-être un collègue) : copiez la proposition, ou redemandez." });
      return;
    }
    const chaine = editeur.chain().focus();
    if (ou === "remplacer") chaine.insertContentAt({ from: cible.from, to: cible.to }, contenu(texte));
    else if (ou === "curseur") chaine.insertContentAt(cible.from, versDocument(texte).content ?? []);
    else {
      const $to = doc.resolve(Math.min(cible.to, doc.content.size));
      chaine.insertContentAt($to.depth > 0 ? $to.after($to.depth) : cible.to, versDocument(texte).content ?? []);
    }
    chaine.run();
    setCible(null);
  };

  /** Les mots choisis remplacés par un champ (§ACTIONS-SELECTION). */
  const remplacerSelection = (noeud: { type: string; attrs: Record<string, unknown> }) => {
    if (!editeur) return;
    const { from, to } = editeur.state.selection;
    // 0.93.0 (§CHAMP-POLICE) : le champ garde la police et la taille des mots qu'il remplace.
    editeur.chain().focus().insertContentAt({ from, to }, noeud.type === "champ" ? champIci(editeur, String(noeud.attrs.jeton ?? "")) : noeud).run();
    setContextuel(null);
    setAccord(null);
  };
  const casse = (c: "majuscules" | "minuscules" | "phrase") => {
    if (!editeur) return;
    const { from, to } = editeur.state.selection;
    const t = editeur.state.doc.textBetween(from, to);
    editeur.chain().focus().command(({ tr }) => {
      tr.insertText(changerCasse(t, c), from, to);
      return true;
    }).setTextSelection({ from, to }).run();
    setContextuel(null);
  };
  /** Un champ à remplir ou un accord redevient du texte : son nom, ou la forme qui convient. */
  const remettreEnTexte = () => {
    const c = contextuel?.champ;
    if (!editeur || !c) return;
    const j = lireJeton(c.jeton);
    const texte = j.sorte === "aRemplir" ? j.nom : j.sorte === "accord" ? accordAuteur(j, auteur) : "";
    if (texte && editeur.state.doc.nodeAt(c.pos)?.type.name === "champ") editeur.chain().focus().insertContentAt({ from: c.pos, to: c.pos + 1 }, texte).run();
    setContextuel(null);
  };

  const copier = (texte: string) => void navigator.clipboard.writeText(texte).catch(() => undefined);

  // Où poser le panneau : sous le passage (ou là où l'on a cliqué).
  const place = cible ? { position: "fixed" as const, left: cible.ancre.gauche, top: cible.ancre.haut, width: 1, height: Math.max(1, cible.ancre.bas - cible.ancre.haut) } : undefined;

  const passageVide = cible && !cible.passage.trim();
  const tropLong = cible && cible.passage.length > PASSAGE_MAX;

  const panneau = () => {
    if (!cible) return null;
    if (!__POSTE__) {
      return (
        <div className="albert">
          <p className="fr-text--sm">
            Albert, l'IA de l'État, corrige, reformule et écrit avec vous dans Rédiger. Il passe par le <strong>logiciel pour Windows</strong> : son service
            refuse les appels venus d'une page web, et votre clé Albert reste ainsi dans le coffre de Windows.
          </p>
          {appareilConcerne(navigator.userAgent, navigator.maxTouchPoints) ? (
            <BoutonOuvrirDansLogiciel classe="fr-btn fr-btn--sm">Ouvrir ce document dans le logiciel</BoutonOuvrirDansLogiciel>
          ) : (
            <a className="fr-link fr-link--sm" href="#/aide/installer/logiciel">Le logiciel pour Windows</a>
          )}
        </div>
      );
    }
    if (etape.nom === "sans-cle") {
      return (
        <div className="albert">
          <p className="fr-text--sm">Pour écrire avec Albert, ajoutez d'abord votre clé Albert : <strong>Paramètres</strong> (l'écrou), en haut à droite.</p>
          <a className="fr-link fr-link--sm" href="#/aide/installer/albert" onClick={fermer}>Où trouver la clé Albert</a>
        </div>
      );
    }
    if (etape.nom === "attente") {
      return (
        <div className="albert albert--attente" role="status">
          <span className="albert__onde" aria-hidden="true" />
          <span>Albert : {etape.libelle.toLowerCase()}…</span>
          <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline" onClick={() => { essai.current++; setEtape({ nom: "menu" }); }}>Arrêter</button>
        </div>
      );
    }
    if (etape.nom === "erreur") {
      return (
        <div className="albert">
          <p className="fr-error-text fr-mt-0">Albert n'a pas pu répondre : {etape.message}</p>
          <button type="button" className="fr-btn fr-btn--sm fr-btn--secondary" onClick={() => setEtape({ nom: "menu" })}>Revenir aux choix</button>
        </div>
      );
    }
    if (etape.nom === "proposition") {
      const texte = edition ?? etape.texte;
      const perdus = champsPerdus(cible.passage, texte);
      const ecrire = etape.action === "ecrire";
      return (
        <div className="albert albert--proposition">
          <p className="albert__entete">
            <span className="fr-icon-sparkling-2-line fr-icon--xs" aria-hidden="true" /> Proposition d'Albert {ecrire ? "" : etape.action === "corriger" ? "(corrections marquées)" : "(changements marqués)"}
          </p>
          {edition === null ? (
            <Ecarts avant={ecrire ? "" : cible.passage} apres={texte} />
          ) : (
            <textarea className="fr-input albert__retouche-texte" rows={Math.min(12, texte.split("\n").length + 2)} value={edition} onChange={(e) => setEdition(e.target.value)} aria-label="Retoucher la proposition" />
          )}
          {perdus.length > 0 && <p className="fr-info-text">Albert a laissé de côté {perdus.length > 1 ? "les champs" : "le champ"} {perdus.map((c) => `«${c}»`).join(", ")} : vérifiez avant de remplacer.</p>}
          <div className="albert__boutons">
            {ecrire ? (
              <button type="button" className="fr-btn fr-btn--sm fr-btn--icon-left fr-icon-check-line" onClick={() => appliquer(texte, "curseur")} autoFocus>Insérer</button>
            ) : (
              <>
                <button type="button" className="fr-btn fr-btn--sm fr-btn--icon-left fr-icon-check-line" onClick={() => appliquer(texte, "remplacer")} autoFocus>Remplacer</button>
                <button type="button" className="fr-btn fr-btn--sm fr-btn--secondary" onClick={() => appliquer(texte, "apres")}>Insérer après</button>
              </>
            )}
            <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary" onClick={() => setEdition(edition === null ? etape.texte : null)}>{edition === null ? "Retoucher" : "Voir les écarts"}</button>
            <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline fr-icon-clipboard-line" title="Copier la proposition" aria-label="Copier la proposition" onClick={() => copier(texte)} />
            <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline fr-icon-refresh-line" title="Redemander" aria-label="Redemander" onClick={() => void demander(etape.action, consigne)} />
          </div>
          <form
            className="albert__affiner"
            onSubmit={(e: FormEvent) => {
              e.preventDefault();
              if (retouche.trim()) void demander("consigne", retouche, texte).then(() => setRetouche(""));
            }}
          >
            <input className="fr-input" value={retouche} onChange={(e) => setRetouche(e.target.value)} placeholder="Demander une retouche : plus court, plus ferme, sans la dernière phrase…" aria-label="Demander une retouche à Albert" />
          </form>
          <p className="albert__pied">Albert peut se tromper : relisez avant d'envoyer. Ctrl Z annule un remplacement.</p>
        </div>
      );
    }
    // Le menu des actions.
    return (
      <div className="albert">
        <p className="albert__entete">
          <span className="fr-icon-sparkling-2-line fr-icon--xs" aria-hidden="true" /> Albert, {passageVide ? "au curseur" : cible.paragraphe ? "sur ce paragraphe" : "sur la sélection"}
        </p>
        {!passageVide && !tropLong && (
          <div className="albert__actions" role="group" aria-label="Actions sur le texte">
            {ACTIONS_ALBERT.filter((a) => a.surPassage && a.id !== "consigne").map((a) => (
              <button key={a.id} type="button" className="albert__action" onClick={() => void demander(a.id)}>
                <span className={`${a.icone} fr-icon--sm`} aria-hidden="true" />
                {a.libelle}
              </button>
            ))}
          </div>
        )}
        {tropLong && <p className="fr-info-text fr-mt-0">Le passage est long : choisissez-en une partie (quelques paragraphes) pour qu'Albert le reprenne fidèlement.</p>}
        <form
          className="albert__consigne"
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            if (!consigne.trim()) return;
            void demander(passageVide ? "ecrire" : "consigne", consigne);
          }}
        >
          <label className="fr-label fr-text--sm" htmlFor="albert-consigne">
            {passageVide ? "Écrire à partir de notes" : "Ou votre consigne"}
          </label>
          <div className="albert__consigne-ligne">
            <input
              id="albert-consigne"
              className="fr-input"
              data-focus-initial
              value={consigne}
              onChange={(e) => setConsigne(e.target.value)}
              placeholder={passageVide ? "Ex. : relance aux mairies, réponse avant le 15 janvier, ton cordial" : "Ex. : mettez en liste à puces, ajoutez une phrase de remerciement"}
            />
            <button type="submit" className="fr-btn fr-btn--sm fr-icon-arrow-right-line" title="Envoyer à Albert" aria-label="Envoyer à Albert" disabled={!consigne.trim()} />
          </div>
        </form>
        <p className="albert__pied">Le texte part chez Albert, l'IA de l'État, hébergée en France ; rien n'est appliqué sans votre accord.</p>
      </div>
    );
  };

  return (
    <>
      {createPortal(<span ref={ancre} className="albert__ancre" style={place} aria-hidden="true" />, document.body)}
      {cible && (
        <BulleFlottante ancre={ancre.current} titre="Albert" onFermer={fermer} largeur={30}>
          {panneau()}
        </BulleFlottante>
      )}

      {createPortal(<span ref={ancreMenu} className="albert__ancre" style={contextuel ? { position: "fixed", left: contextuel.x, top: contextuel.y, width: 1, height: 1 } : undefined} aria-hidden="true" />, document.body)}
      {contextuel && (
        <BulleFlottante ancre={ancreMenu.current} titre="Menu du texte" onFermer={() => { setContextuel(null); setAccord(null); }} largeur={18}>
          {accord ? (
            <form
              className="menu-texte menu-texte__accord"
              onSubmit={(e: FormEvent) => {
                e.preventDefault();
                if (accord.masculin.trim() && accord.feminin.trim()) remplacerSelection({ type: "champ", attrs: { jeton: jetonAccord(accord) } });
              }}
            >
              <p className="fr-text--sm fr-mb-1w">Le mot prendra la forme qui convient à l'auteur du document. Vérifiez les deux formes :</p>
              <label className="fr-label" htmlFor="accord-f">Au féminin</label>
              <input id="accord-f" className="fr-input" value={accord.feminin} onChange={(e) => setAccord({ ...accord, feminin: e.target.value })} autoFocus />
              <label className="fr-label fr-mt-1w" htmlFor="accord-m">Au masculin</label>
              <input id="accord-m" className="fr-input" value={accord.masculin} onChange={(e) => setAccord({ ...accord, masculin: e.target.value })} />
              <div className="albert__boutons fr-mt-2w">
                <button type="submit" className="fr-btn fr-btn--sm fr-btn--icon-left fr-icon-check-line">Rendre accordable</button>
                <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline" onClick={() => setAccord(null)}>Retour</button>
              </div>
            </form>
          ) : (
          <div className="menu-texte" role="menu">
            {contextuel.selection && (
              <>
                <button type="button" role="menuitem" className="menu-texte__entree" onClick={() => { document.execCommand("cut"); setContextuel(null); }}>
                  <span className="fr-icon-scissors-line fr-icon--sm" aria-hidden="true" /> Couper <kbd>Ctrl X</kbd>
                </button>
                <button type="button" role="menuitem" className="menu-texte__entree" onClick={() => { document.execCommand("copy"); setContextuel(null); }}>
                  <span className="fr-icon-clipboard-line fr-icon--sm" aria-hidden="true" /> Copier <kbd>Ctrl C</kbd>
                </button>
                <hr className="menu-texte__separation" />
              </>
            )}
            {contextuel.texte && (
              <>
                <p className="menu-texte__titre menu-texte__titre--outil">
                  <span className="fr-icon-edit-box-line fr-icon--xs" aria-hidden="true" /> Les mots choisis
                </p>
                <button type="button" role="menuitem" className="menu-texte__entree" onClick={() => remplacerSelection({ type: "champ", attrs: { jeton: jetonARemplir(contextuel.texte) } })}>
                  <span className="fr-icon-edit-box-line fr-icon--sm" aria-hidden="true" /> Transformer en champ à remplir
                </button>
                {estUnMot(contextuel.texte) && (
                  <button type="button" role="menuitem" className="menu-texte__entree" onClick={() => setAccord(accordPropose(contextuel.texte))}>
                    <span className="fr-icon-user-line fr-icon--sm" aria-hidden="true" /> Rendre accordable selon l'auteur…
                  </button>
                )}
                {champAuteurPour(contextuel.texte, auteur) && (
                  <button type="button" role="menuitem" className="menu-texte__entree" onClick={() => remplacerSelection({ type: "champ", attrs: { jeton: champAuteurPour(contextuel.texte, auteur)! } })}>
                    <span className="fr-icon-user-line fr-icon--sm" aria-hidden="true" /> Remplacer par « {champAuteurPour(contextuel.texte, auteur)} »
                  </button>
                )}
                <div className="menu-texte__casse" role="group" aria-label="Changer la casse">
                  <button type="button" role="menuitem" title="EN MAJUSCULES" onClick={() => casse("majuscules")}>AA</button>
                  <button type="button" role="menuitem" title="en minuscules" onClick={() => casse("minuscules")}>aa</button>
                  <button type="button" role="menuitem" title="Première lettre en capitale" onClick={() => casse("phrase")}>Aa</button>
                </div>
                {__POSTE__ && <hr className="menu-texte__separation" />}
              </>
            )}
            {contextuel.champ && (
              <>
                <button type="button" role="menuitem" className="menu-texte__entree" onClick={remettreEnTexte}>
                  <span className="fr-icon-link-unlink fr-icon--sm" aria-hidden="true" /> Remettre ce champ en texte
                </button>
                {__POSTE__ && <hr className="menu-texte__separation" />}
              </>
            )}
            {__POSTE__ && <>
            <p className="menu-texte__titre">
              <span className="fr-icon-sparkling-2-line fr-icon--xs" aria-hidden="true" /> Albert {contextuel.selection ? "· la sélection" : "· ce paragraphe"}
            </p>
            {ACTIONS_ALBERT.filter((a) => a.surPassage && a.id !== "consigne" && a.id !== "developper").map((a) => (
              <button
                key={a.id}
                type="button"
                role="menuitem"
                className="menu-texte__entree"
                onClick={() => {
                  const { x, y } = contextuel;
                  ouvrir(x, y);
                  // ouvrir() a posé la cible ; la demande part au rendu suivant, une fois la cible connue.
                  window.setTimeout(() => window.dispatchEvent(new CustomEvent(EVENEMENT + ":action", { detail: a.id })), 0);
                }}
              >
                <span className={`${a.icone} fr-icon--sm`} aria-hidden="true" /> {a.libelle}
              </button>
            ))}
            <button type="button" role="menuitem" className="menu-texte__entree" onClick={() => ouvrir(contextuel.x, contextuel.y)}>
              <span className="fr-icon-more-line fr-icon--sm" aria-hidden="true" /> Autre demande… <kbd>Ctrl J</kbd>
            </button>
            </>}
            <p className="menu-texte__pied">Maj + clic droit : le menu habituel (coller, orthographe).</p>
          </div>
          )}
        </BulleFlottante>
      )}

      {etincelle && !cible && !contextuel &&
        createPortal(
          <button
            type="button"
            className="albert__etincelle"
            style={{ left: etincelle.gauche, top: etincelle.haut }}
            title="Albert : corriger, reformuler… (Ctrl J)"
            aria-label="Albert sur la sélection (Ctrl J)"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => ouvrir()}
          >
            <span className="fr-icon-sparkling-2-line fr-icon--sm" aria-hidden="true" />
          </button>,
          document.body,
        )}
      <ActionDiffere onAction={(a) => void demander(a)} actif={Boolean(cible)} />
    </>
  );
}

/** Une action choisie dans le menu du clic droit, lancée une fois le panneau ouvert sur sa cible. */
function ActionDiffere({ onAction, actif }: { onAction: (a: ActionAlbert) => void; actif: boolean }) {
  const rappel = useRef(onAction);
  rappel.current = onAction;
  const [enAttente, setEnAttente] = useState<ActionAlbert | null>(null);
  useEffect(() => {
    const f = (e: Event) => setEnAttente((e as CustomEvent<ActionAlbert>).detail);
    window.addEventListener(EVENEMENT + ":action", f);
    return () => window.removeEventListener(EVENEMENT + ":action", f);
  }, []);
  useEffect(() => {
    if (enAttente && actif) {
      rappel.current(enAttente);
      setEnAttente(null);
    }
  }, [enAttente, actif]);
  return null;
}
