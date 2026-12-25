/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §ECRITS-TABLEAU-OUTILS — Version 0.117.0 : les tableaux dans Rédiger. Une barre au-dessus du tableau où l'on est ;
 * le collage d'un tableau d'Excel ou de « Calculer » ; et, pour un tableau lié à un classeur, ce qui a changé là-bas.
 *
 * Un tableau lié ne s'écrit pas ici : ce qu'on y taperait disparaîtrait à la mise à jour suivante. On le détache
 * d'abord, ou l'on va dans le classeur. À plusieurs, un seul poste applique les mises à jour automatiques.
 */
import { Editor, Extension } from "@tiptap/core";
import type { Node as NoeudPM } from "@tiptap/pm/model";
import { EditorState, Plugin } from "@tiptap/pm/state";
import type { EditorView } from "@tiptap/pm/view";
import { useEditorState } from "@tiptap/react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useMagasin } from "../donnees/magasin";
import type { Noeud } from "../lib/exportWord";
import { reglagesDe } from "../lib/editeurProcedure";
import { lienDe, LienTableau, tableauVide, Traits, TRAIT_SIMPLE } from "../lib/noeudTableau";
import { lienVers } from "../navigation";
import { BulleFlottante } from "./BulleFlottante";
import { Entree, ListeMenu } from "./tableur/Menu";
import { Palette } from "./tableur/Palette";

/** La largeur du texte sur la page, en pixels. */
export function largeurPage(doc: NoeudPM): number {
  const { gauche, droite } = reglagesDe(doc.attrs).marges;
  return Math.floor((Math.max(5, 21 - gauche - droite) * 96) / 2.54);
}
interface Ici {
  pos: number;
  noeud: NoeudPM;
}
/** Le tableau où est le curseur. */
export function tableauIci(state: EditorState): Ici | null {
  const { $from } = state.selection;
  for (let d = $from.depth; d > 0; d--) if ($from.node(d).type.name === "table") return { pos: $from.before(d), noeud: $from.node(d) };
  return null;
}
const lieIci = (state: EditorState) => Boolean(lienDe(tableauIci(state)?.noeud.attrs));

// ————— §ECRITS-TABLEAU-COLLER
const seulTableau = (html: string) => {
  const corps = new DOMParser().parseFromString(html, "text/html").body;
  const t = corps.querySelectorAll("table");
  if (t.length !== 1 || t[0].closest(".ProseMirror, [data-pm-slice]")) return false;
  const reste = corps.cloneNode(true) as HTMLElement;
  reste.querySelectorAll("table, style, script").forEach((x) => x.remove());
  return !(reste.textContent ?? "").trim();
};
/** Insère un bloc après le paragraphe où l'on est, ou à sa place s'il est vide ; le curseur va dessous. */
export function poserBloc(editor: Editor, bloc: Noeud, ou: "ici" | "fin" = "ici"): void {
  const { state } = editor;
  const noeud = state.schema.nodeFromJSON(bloc);
  const vide = state.schema.nodes.paragraph.create();
  let tr = state.tr;
  let pos: number;
  const dernier = state.doc.lastChild;
  if (ou === "fin") {
    pos = state.doc.content.size;
    if (dernier?.type.name === "paragraph" && !dernier.content.size && state.doc.childCount > 1) {
      pos -= dernier.nodeSize;
      tr = tr.insert(pos, noeud);
    } else tr = tr.insert(pos, [noeud, vide]);
  } else {
    const { $from } = state.selection;
    const bas = $from.depth ? $from.before(1) : $from.pos;
    const bloc1 = $from.depth ? $from.node(1) : null;
    const suite = bloc1 ? state.doc.resolve(bas + bloc1.nodeSize).nodeAfter : null;
    if (bloc1?.type.name === "paragraph" && !bloc1.content.size) {
      pos = bas;
      tr = tr.replaceWith(bas, bas + bloc1.nodeSize, suite ? [noeud] : [noeud, vide]);
    } else {
      pos = bloc1 ? bas + bloc1.nodeSize : bas;
      tr = tr.insert(pos, suite ? [noeud] : [noeud, vide]);
    }
  }
  editor.view.dispatch(tr);
  editor.chain().setTextSelection(Math.min(pos + noeud.nodeSize + 1, editor.state.doc.content.size)).run();
  window.setTimeout(() => (editor.view.nodeDOM(pos) as HTMLElement | null)?.scrollIntoView?.({ block: "center", behavior: "smooth" }), 60);
}

/** Ce qui protège un tableau lié, et colle proprement un tableau venu d'ailleurs. */
export function extensionTableaux(editeur: () => Editor | null): Extension {
  const refuser = (v: EditorView) => {
    if (!lieIci(v.state)) return false;
    window.dispatchEvent(new CustomEvent("dpm-tableau-lie"));
    return true;
  };
  return Extension.create({
    name: "tableauxEcrit",
    priority: 1000,
    addProseMirrorPlugins: () => [
      new Plugin({
        props: {
          handleKeyDown: (v, e) => (["Backspace", "Delete", "Enter"].includes(e.key) || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "x") ? refuser(v) : false),
          handleTextInput: (v) => refuser(v),
          handleDOMEvents: {
            beforeinput: (v, e) => {
              if (!v.editable || !lieIci(v.state) || (e as InputEvent).inputType.startsWith("history")) return false;
              e.preventDefault();
              return refuser(v);
            },
          },
          handleDrop: (v, e) => {
            const p = v.posAtCoords({ left: e.clientX, top: e.clientY });
            const $p = p && v.state.doc.resolve(p.pos);
            for (let d = $p?.depth ?? 0; d > 0; d--) if (lienDe($p!.node(d).attrs)) return true;
            return false;
          },
          handlePaste: (v, e) => {
            if (refuser(v)) return true;
            const html = e.clipboardData?.getData("text/html") ?? "";
            // Dans un tableau, les cases collées remplissent celles d'en face : la règle commune s'en charge.
            if (tableauIci(v.state) || !/<table/i.test(html) || /data-pm-slice/.test(html) || !seulTableau(html)) return false;
            void Promise.all([import("../lib/classeur/pressePapiers"), import("../lib/tableauEcrit")]).then(([pp, te]) => {
              const base = { police: "Arial", taille: 10 };
              const lu = pp.lireHtml(html, base);
              const t = lu && te.tableauDepuisColle(lu, base);
              const ed = editeur();
              if (t && ed && !ed.isDestroyed) poserBloc(ed, te.ajuster(t, largeurPage(ed.state.doc)));
              else ed?.commands.insertContent(html);
            });
            return true;
          },
        },
      }),
    ],
  });
}

// ————— §TABLEAU-LIE-SUIVI
export interface EtatLien {
  pos: number;
  lien: LienTableau;
  /** Ce qu'on sait du classeur : cases changées (-1 : l'allure seulement), ou pourquoi on ne sait pas. */
  etat: "lecture" | "à jour" | "changé" | "perdu";
  n: number;
}
interface SuiviTableaux {
  etats: EtatLien[];
  mettreAJour: (pos?: number) => void;
}
const liensDe = (doc: NoeudPM) => {
  const r: { pos: number; noeud: NoeudPM; lien: LienTableau }[] = [];
  doc.descendants((n, pos) => {
    if (n.type.name !== "table") return !n.isTextblock;
    const lien = lienDe(n.attrs);
    if (lien) r.push({ pos, noeud: n, lien });
    return false;
  });
  return r;
};
/** Les tableaux liés du document, comparés à leurs classeurs. `chef` : ce poste applique les mises à jour automatiques. */
export function useTableauxLies(editor: Editor | null, lectureSeule: boolean, chef: () => boolean, relire: number): SuiviTableaux {
  const m = useMagasin();
  const magasin = useRef(m);
  magasin.current = m;
  const [etats, setEtats] = useState<EtatLien[]>([]);
  const ateliers = useRef(new Map<number, import("../lib/classeur/atelier").Atelier | "perdu">());
  const ids = useEditorState({ editor, selector: ({ editor: e }) => (e ? [...new Set(liensDe(e.state.doc).map((x) => x.lien.classeur))].sort((a, b) => a - b).join(",") : "") }) ?? "";
  const comparer = useRef<(appliquer?: number | "tous") => Promise<void>>(async () => undefined);
  const chefRef = useRef(chef);
  chefRef.current = chef;

  comparer.current = async (appliquer) => {
    if (!editor || editor.isDestroyed) return;
    const te = await import("../lib/tableauEcrit");
    if (editor.isDestroyed) return;
    const max = largeurPage(editor.state.doc);
    const r: EtatLien[] = [];
    let tr = editor.state.tr;
    let fait = false;
    let discret = true;
    for (const x of liensDe(editor.state.doc)) {
      const a = ateliers.current.get(x.lien.classeur);
      if (!a || a === "perdu") {
        r.push({ pos: x.pos, lien: x.lien, etat: a ? "perdu" : "lecture", n: 0 });
        continue;
      }
      const lu = te.relireLie(a.cl, a.moteur, x.lien, max);
      if (!lu) {
        r.push({ pos: x.pos, lien: x.lien, etat: "perdu", n: 0 });
        continue;
      }
      const ici = x.noeud.toJSON() as Noeud;
      const mien = te.largeursDe(ici);
      const sien = te.largeursDe(lu);
      // Les largeurs réglées dans le document restent, tant que les colonnes sont les mêmes.
      const neuf = mien && sien && mien.length === sien.length ? te.avecLargeurs(lu, mien) : lu;
      const n = te.ecart(ici, editor.schema.nodeFromJSON(neuf).toJSON() as Noeud);
      const auto = x.lien.mode === "auto" && !lectureSeule && chefRef.current();
      if (n && !lectureSeule && (auto || appliquer === "tous" || appliquer === x.pos)) {
        const de = tr.mapping.map(x.pos);
        tr = tr.replaceWith(de, de + x.noeud.nodeSize, editor.schema.nodeFromJSON({ ...neuf, attrs: { ...x.noeud.attrs } }));
        fait = true;
        if (!auto) discret = false;
        r.push({ pos: x.pos, lien: x.lien, etat: "à jour", n: 0 });
      } else r.push({ pos: x.pos, lien: x.lien, etat: n ? "changé" : "à jour", n });
    }
    if (fait) editor.view.dispatch(discret ? tr.setMeta("addToHistory", false) : tr);
    setEtats((avant) => (JSON.stringify(avant) === JSON.stringify(r) ? avant : r));
  };

  // Les classeurs cités, lus une fois, puis suivis tant que le document est ouvert.
  useEffect(() => {
    if (!editor || !ids) {
      setEtats([]);
      return;
    }
    let vivant = true;
    let attente: number | undefined;
    const liste = ids.split(",").map(Number);
    const charger = async () => {
      const { atelierActuel, rattraper } = await import("../technique/classeurs");
      await Promise.all(
        liste.map(async (id) => {
          const a = ateliers.current.get(id);
          const fiche = magasin.current.classeurs.find((x) => x.id === id);
          try {
            if (a && a !== "perdu") await rattraper(id, a);
            else if (fiche) ateliers.current.set(id, await atelierActuel(fiche));
            else ateliers.current.set(id, "perdu");
          } catch {
            // Coupure de réseau : ce qu'on savait reste valable, on relira.
            if (!a && !fiche) ateliers.current.set(id, "perdu");
          }
        }),
      );
      if (vivant) await comparer.current();
    };
    const bientot = (delai: number) => {
      window.clearTimeout(attente);
      attente = window.setTimeout(() => void charger(), delai);
    };
    bientot(0);
    const desabonner = m.surDirect((cle) => liste.some((id) => cle.startsWith(`Classeurs:${id}:`)) && bientot(1500));
    const retour = () => document.visibilityState === "visible" && bientot(300);
    document.addEventListener("visibilitychange", retour);
    const secours = window.setInterval(() => document.visibilityState === "visible" && !magasin.current.enDirect && bientot(0), 20_000);
    return () => {
      vivant = false;
      window.clearTimeout(attente);
      window.clearInterval(secours);
      document.removeEventListener("visibilitychange", retour);
      desabonner();
    };
  }, [editor, ids]); // eslint-disable-line react-hooks/exhaustive-deps

  // Le texte a bougé (un tableau déplacé, collé, défait…) : on recompare, sans relire les classeurs.
  useEffect(() => {
    if (!ids) return;
    const t = window.setTimeout(() => void comparer.current(), 400);
    return () => window.clearTimeout(t);
  }, [relire, ids]);

  return { etats, mettreAJour: (pos) => void comparer.current(pos ?? "tous") };
}

const casesDites = (n: number) => (n < 0 ? "sa mise en forme" : `${n} case${n > 1 ? "s" : ""}`);

/** Au-dessus de la feuille : les tableaux liés dont le classeur a changé. */
export function AvisTableaux({ suivi, lectureSeule }: { suivi: SuiviTableaux; lectureSeule: boolean }) {
  const [plusTard, setPlusTard] = useState("");
  const changes = suivi.etats.filter((x) => x.etat === "changé" && x.lien.mode === "avis");
  const cle = JSON.stringify(changes.map((x) => [x.lien.classeur, x.lien.ref, x.n]));
  if (!changes.length || cle === plusTard) return null;
  const titres = [...new Set(changes.map((x) => `« ${x.lien.titre} »`))];
  const total = changes.some((x) => x.n > 0) ? changes.reduce((a, x) => a + Math.max(0, x.n), 0) : -1;
  return (
    <div className="avis-tableaux" role="status">
      <span className="fr-icon-table-2" aria-hidden="true" />
      <p><strong>{titres.length > 1 ? `Les classeurs ${titres.join(", ")} ont changé` : `Le classeur ${titres[0]} a changé`}</strong> depuis que {changes.length > 1 ? "ces tableaux ont été insérés" : "ce tableau a été inséré"} ({casesDites(total)}).</p>
      {!lectureSeule && <button type="button" className="fr-btn fr-btn--sm" onClick={() => suivi.mettreAJour()}>Mettre à jour</button>}
      <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline" onClick={() => setPlusTard(cle)}>Plus tard</button>
    </div>
  );
}

// ————— §ECRITS-TABLEAU-BARRE
export function BarreTableau({ editor, suivi }: { editor: Editor; suivi: SuiviTableaux }) {
  const boite = useRef<HTMLDivElement>(null);
  const [fond, setFond] = useState<HTMLElement | null>(null);
  const [menu, setMenu] = useState<{ mot: string; ancre: HTMLElement; entrees: Entree[] } | null>(null);
  const [secousse, setSecousse] = useState(0);
  const ici = useEditorState({
    editor,
    selector: ({ editor: e }) => {
      const t = tableauIci(e.state);
      return t && { pos: t.pos, taille: t.noeud.nodeSize, lien: lienDe(t.noeud.attrs), fond: String((e.getAttributes("tableCell").fond ?? e.getAttributes("tableHeader").fond) || ""), fusionner: e.can().mergeCells(), scinder: e.can().splitCell() };
    },
  });
  useEffect(() => {
    const non = () => setSecousse((n) => n + 1);
    window.addEventListener("dpm-tableau-lie", non);
    return () => window.removeEventListener("dpm-tableau-lie", non);
  }, []);
  // Au-dessus du tableau ; en haut de l'écran quand son début est passé.
  useLayoutEffect(() => {
    if (!ici) return;
    const placer = () => {
      const t = (editor.view.nodeDOM(ici.pos) as HTMLElement | null)?.getBoundingClientRect?.();
      const b = boite.current;
      if (!t || !b) return;
      const haut = Math.max(...[...document.querySelectorAll(".barre, .procedure__ruban")].map((x) => x.getBoundingClientRect()).filter((r) => r.left < t.right && r.right > t.left && r.top < window.innerHeight / 3).map((r) => r.bottom), 0) + 6;
      const y = t.top - b.offsetHeight - 8;
      b.style.top = `${y < haut ? Math.min(haut, t.bottom + 8) : y}px`;
      b.style.left = `${Math.max(8, Math.min(t.left, window.innerWidth - b.offsetWidth - 8))}px`;
      b.style.visibility = t.bottom < haut || t.top > window.innerHeight ? "hidden" : "visible";
    };
    placer();
    window.addEventListener("scroll", placer, true);
    window.addEventListener("resize", placer);
    return () => {
      window.removeEventListener("scroll", placer, true);
      window.removeEventListener("resize", placer);
    };
  });
  if (!ici) return null;
  const c = () => editor.chain().focus();
  const bouton = (titre: string, icone: string, action: () => void, inactif = false) => (
    <button key={titre} type="button" className={`ruban__bouton ${icone} fr-icon--sm`} title={titre} aria-label={titre} disabled={inactif} onMouseDown={(e) => e.preventDefault()} onClick={action} />
  );
  const texte = (mot: string, titre: string, action: () => void, inactif = false) => (
    <button key={titre} type="button" className="ruban__bouton ruban__bouton--texte" title={titre} disabled={inactif} onMouseDown={(e) => e.preventDefault()} onClick={action}><span className="ruban__texte">{mot}</span></button>
  );
  const deroulant = (mot: string, entrees: Entree[]) => (
    <button type="button" className="ruban__bouton ruban__bouton--texte" aria-haspopup="menu" aria-expanded={menu?.mot === mot} onMouseDown={(e) => e.preventDefault()} onClick={(e) => setMenu(menu?.mot === mot ? null : { mot, ancre: e.currentTarget, entrees })}><span className="ruban__texte">{mot}</span><span className="fr-icon-arrow-down-s-line fr-icon--xs" aria-hidden="true" /></button>
  );
  const poserLien = (lien: LienTableau | null) => {
    const t = tableauIci(editor.state);
    if (t) editor.view.dispatch(editor.state.tr.setNodeMarkup(t.pos, undefined, { ...t.noeud.attrs, lien }));
    editor.view.focus();
  };
  const etat = suivi.etats.find((x) => x.pos === ici.pos);
  const supprimer = bouton("Supprimer le tableau", "fr-icon-delete-bin-line", () => c().deleteTable().run());
  const aLaPage = texte("À la page", "Le tableau à la largeur du texte", () => {
    void import("../lib/tableauEcrit").then((te) => {
      const t = tableauIci(editor.state);
      const large = t && te.largeursDe(t.noeud.toJSON() as Noeud);
      const max = largeurPage(editor.state.doc);
      const n = t && (t.noeud.firstChild?.content.content.reduce((a, x) => a + (Number(x.attrs.colspan) || 1), 0) ?? 1);
      if (!t) return;
      const total = large?.reduce((a, b) => a + b, 0) ?? 0;
      const l = large ? large.map((x) => Math.floor((x * max) / total)) : Array.from({ length: n! }, () => Math.floor(max / n!));
      editor.view.dispatch(editor.state.tr.replaceWith(t.pos, t.pos + t.noeud.nodeSize, editor.schema.nodeFromJSON(te.avecLargeurs(t.noeud.toJSON() as Noeud, l))));
      editor.chain().focus().setTextSelection(t.pos + 4).run();
    });
  });
  return createPortal(
    <div ref={boite} className="barre-tableau m-verre" role="toolbar" aria-label="Tableau">
      {ici.lien ? (
        <>
          <span key={secousse} className={`barre-tableau__lien${secousse ? " est-secouee" : ""}`} role="status">
            <span className="fr-icon-link fr-icon--sm" aria-hidden="true" />
            <span>{secousse ? "Ce tableau s'écrit dans son classeur : " : "Lié à "}<a href={lienVers({ page: "classeurs", id: ici.lien.classeur })}>{ici.lien.titre}</a>{etat?.etat === "changé" ? `, ${casesDites(etat.n)} à mettre à jour` : etat?.etat === "perdu" ? ", introuvable maintenant" : etat?.etat === "à jour" ? ", à jour" : ""}</span>
          </span>
          {etat?.etat === "changé" && texte("Mettre à jour", "Reprendre ce que contient le classeur maintenant", () => suivi.mettreAJour(ici.pos))}
          <label className="barre-tableau__auto" title="Les changements du classeur arrivent ici d'eux-mêmes, quand le document est ouvert"><input type="checkbox" checked={ici.lien.mode === "auto"} onChange={(e) => poserLien({ ...ici.lien!, mode: e.target.checked ? "auto" : "avis" })} /> Automatique</label>
          {texte("Détacher", "Le tableau reste, se modifie ici, et ne suit plus le classeur", () => poserLien(null))}
          {aLaPage}
          {supprimer}
        </>
      ) : (
        <>
          {deroulant("Lignes", [
            { libelle: "Insérer une ligne au-dessous", icone: "fr-icon-add-line", action: () => c().addRowAfter().run() },
            { libelle: "Insérer une ligne au-dessus", icone: "fr-icon-add-line", action: () => c().addRowBefore().run() },
            { libelle: "Supprimer la ligne", icone: "fr-icon-delete-bin-line", danger: true, action: () => c().deleteRow().run() },
          ])}
          {deroulant("Colonnes", [
            { libelle: "Insérer une colonne à droite", icone: "fr-icon-add-line", action: () => c().addColumnAfter().run() },
            { libelle: "Insérer une colonne à gauche", icone: "fr-icon-add-line", action: () => c().addColumnBefore().run() },
            { libelle: "Supprimer la colonne", icone: "fr-icon-delete-bin-line", danger: true, action: () => c().deleteColumn().run() },
          ])}
          {ici.scinder ? texte("Séparer", "Séparer les cases fusionnées", () => c().splitCell().run()) : texte("Fusionner", "Fusionner les cases choisies (glissez la souris sur plusieurs cases)", () => c().mergeCells().run(), !ici.fusionner)}
          <button type="button" className="ruban__bouton fr-icon-paint-line fr-icon--sm" title="Couleur de fond" aria-label="Couleur de fond" aria-haspopup="dialog" onMouseDown={(e) => e.preventDefault()} onClick={(e) => setFond(fond ? null : e.currentTarget)} />
          {texte("Bordures", "Tracer ou retirer les bordures des cases choisies", () => {
            const t = (editor.getAttributes("tableCell").traits ?? editor.getAttributes("tableHeader").traits) as Traits | null;
            c().setCellAttribute("traits", t && !Object.keys(t).length ? { h: TRAIT_SIMPLE, b: TRAIT_SIMPLE, g: TRAIT_SIMPLE, d: TRAIT_SIMPLE } : {}).run();
          })}
          {aLaPage}
          {supprimer}
        </>
      )}
      {menu && <BulleFlottante ancre={menu.ancre} titre={menu.mot} onFermer={() => setMenu(null)} largeur={17}><ListeMenu entrees={menu.entrees} onFermer={() => setMenu(null)} /></BulleFlottante>}
      {fond && (
        <BulleFlottante ancre={fond} titre="Couleur de fond" onFermer={() => setFond(null)} largeur={17}>
          <Palette choisie={ici.fond.slice(1).toUpperCase() || undefined} aucune="Aucune couleur" proposees={[]} dites="" employees={[]} onChoisir={(x) => { c().setCellAttribute("fond", x ? `#${x.toLowerCase()}` : null).run(); setFond(null); }} />
        </BulleFlottante>
      )}
    </div>,
    document.body,
  );
}

/** §ECRITS-TABLEAU-INSERER — Choisir la taille d'un nouveau tableau en passant la souris, comme dans Word. */
export function BoutonTableau({ editor, actif }: { editor: Editor | null; actif: boolean }) {
  const [ancre, setAncre] = useState<HTMLElement | null>(null);
  const [vise, setVise] = useState({ l: 3, c: 3 });
  const L = 8;
  const C = 8;
  const poser = (l: number, c: number) => {
    setAncre(null);
    if (!editor) return;
    poserBloc(editor, tableauVide(l, c, largeurPage(editor.state.doc)));
    // On écrit tout de suite dans la première case.
    let pos = -1;
    editor.state.doc.nodesBetween(0, editor.state.selection.from, (n, p) => {
      if (n.type.name === "table") pos = p;
      return !n.isTextblock && n.type.name !== "table";
    });
    if (pos >= 0) editor.chain().focus().setTextSelection(pos + 4).run();
  };
  return (
    <>
      <button type="button" className="ruban__bouton fr-icon-table-2" title="Insérer un tableau (ou collez-en un d'Excel ou de Calculer)" aria-label="Insérer un tableau" aria-haspopup="dialog" disabled={!actif} onMouseDown={(e) => e.preventDefault()} onClick={(e) => setAncre(ancre ? null : e.currentTarget)} />
      {ancre && (
        <BulleFlottante ancre={ancre} titre="Insérer un tableau" onFermer={() => setAncre(null)} largeur={14}>
          <p className="choix-tableau__dit" aria-live="polite">{vise.c} colonne{vise.c > 1 ? "s" : ""} sur {vise.l} ligne{vise.l > 1 ? "s" : ""}</p>
          <div
            className="choix-tableau"
            style={{ gridTemplateColumns: `repeat(${C}, 1fr)` }}
            onKeyDown={(e) => {
              const n = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[e.key];
              if (!n) return;
              e.preventDefault();
              const v = { l: Math.min(L, Math.max(1, vise.l + n[0])), c: Math.min(C, Math.max(1, vise.c + n[1])) };
              setVise(v);
              e.currentTarget.querySelector<HTMLElement>(`[data-case="${v.l}:${v.c}"]`)?.focus();
            }}
          >
            {Array.from({ length: L * C }, (_, i) => ({ l: Math.floor(i / C) + 1, c: (i % C) + 1 })).map((x) => (
              <button key={`${x.l}:${x.c}`} type="button" data-case={`${x.l}:${x.c}`} tabIndex={x.l === vise.l && x.c === vise.c ? 0 : -1} className={x.l <= vise.l && x.c <= vise.c ? "est-vise" : undefined} aria-label={`${x.c} colonnes sur ${x.l} lignes`} onMouseEnter={() => setVise(x)} onFocus={() => setVise(x)} onClick={() => poser(x.l, x.c)} />
            ))}
          </div>
        </BulleFlottante>
      )}
    </>
  );
}

// ————— §TABLEAU-EN-ATTENTE — Un tableau de « Calculer » en route vers un document existant.
let attente: { document: number; tableau: Noeud; titre: string } | null = null;
export const deposerTableau = (x: NonNullable<typeof attente>) => void (attente = x);
export function TableauEnAttente({ document: id, editor }: { document: number; editor: Editor | null }) {
  const [x, setX] = useState(() => (attente?.document === id ? attente : null));
  if (!x || !editor) return null;
  const finir = () => {
    attente = null;
    setX(null);
  };
  const poser = (ou: "ici" | "fin") => {
    void import("../lib/tableauEcrit").then((te) => {
      poserBloc(editor, te.ajuster(x.tableau, largeurPage(editor.state.doc)), ou);
      finir();
    });
  };
  return (
    <div className="avis-tableaux avis-tableaux--attente" role="status">
      <span className="fr-icon-table-2" aria-hidden="true" />
      <p><strong>Votre tableau de « {x.titre} » est prêt.</strong> Cliquez dans le texte à l'endroit voulu, puis sur « Insérer ici ».</p>
      <button type="button" className="fr-btn fr-btn--sm" onMouseDown={(e) => e.preventDefault()} onClick={() => poser("ici")}>Insérer ici</button>
      <button type="button" className="fr-btn fr-btn--sm fr-btn--secondary" onClick={() => poser("fin")}>À la fin</button>
      <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline" onClick={finir}>Annuler</button>
    </div>
  );
}
