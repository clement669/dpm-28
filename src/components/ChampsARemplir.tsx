/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §CHAMP-A-REMPLIR-BANDEAU — 0.77.0 (idées de Clément) :
 *  - les champs à remplir de même nom sont reliés : en remplir un remplit tous les autres ;
 *  - un bandeau « Champs à remplir », à côté du document : la liste des champs du document, à remplir
 *    d'un coup, et de quoi en créer (insérés au curseur, ou glissés sur la page) ; les noms déjà
 *    employés sur ce poste sont proposés, pour les réutiliser d'un modèle à l'autre.
 */
import { apercuChamp, prendreAuPointeur } from "../lib/glisserMatiere";
import type { Editor } from "@tiptap/core";
import { champIci } from "../lib/noeudChamp";
import { useEditorState } from "@tiptap/react";
import { DragEvent, FormEvent, useState } from "react";

const CLE_RECENTS = "pilotage-dpm:champs-a-remplir";

function lireRecents(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(CLE_RECENTS) || "[]");
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string").slice(0, 12) : [];
  } catch {
    return [];
  }
}
function noterRecent(nom: string) {
  const l = [nom, ...lireRecents().filter((x) => x !== nom)].slice(0, 12);
  localStorage.setItem(CLE_RECENTS, JSON.stringify(l));
}

/** Remplit toutes les occurrences d'un champ à remplir (même jeton, à la lettre près), en une seule étape d'annulation. */
export function remplirChamp(editor: Editor, jeton: string, texte: string): boolean {
  if (!texte.trim()) return false;
  const places: { pos: number; taille: number }[] = [];
  editor.state.doc.descendants((n, pos) => {
    if (n.type.name === "champ" && n.attrs.jeton === jeton) places.push({ pos, taille: n.nodeSize });
  });
  if (!places.length) return false;
  let tr = editor.state.tr;
  for (const p of places.reverse()) {
    const marques = editor.state.doc.nodeAt(p.pos)?.marks ?? [];
    tr = tr.replaceWith(p.pos, p.pos + p.taille, editor.state.schema.text(texte, marques));
  }
  editor.view.dispatch(tr);
  return true;
}

const echapper = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");

/** Renomme toutes les occurrences d'un champ à remplir. */
export function renommerChamp(editor: Editor, jeton: string, nom: string) {
  const n = nom.trim();
  if (!n || `?${n}` === jeton) return;
  let tr = editor.state.tr;
  editor.state.doc.descendants((x, pos) => {
    if (x.type.name === "champ" && x.attrs.jeton === jeton) tr = tr.setNodeMarkup(pos, undefined, { ...x.attrs, jeton: `?${n}` });
  });
  editor.view.dispatch(tr);
}

/**
 * Pour glisser un champ sur la page : le même HTML que celui du nœud « champ ». 0.81.0 : à la souris,
 * sans le glisser-déposer du navigateur (§GLISSER-MATIERE).
 */
const glisser = (nom: string) => (e: React.PointerEvent<HTMLElement>) => {
  const j = `?${nom}`;
  prendreAuPointeur(e, { source: e.currentTarget, html: `<span data-champ="${echapper(j)}">«${echapper(j)}»</span>`, apercu: apercuChamp(nom ? `[${nom}]` : "[…]") });
};

/** 0.96.0 (§ECRITS-PDF-FORMULAIRE) : combien de champs à remplir restent vides dans le document. */
export function useNombreChampsARemplir(editeur: Editor | null): number {
  return (
    useEditorState({
      editor: editeur,
      selector: ({ editor: e }) => {
        let n = 0;
        e?.state.doc.descendants((x) => {
          if (x.type.name === "champ" && String(x.attrs.jeton).startsWith("?")) n++;
        });
        return n;
      },
    }) ?? 0
  );
}

export function BandeauChampsARemplir({ editeur }: { editeur: Editor | null }) {
  const champs = useEditorState({
    editor: editeur,
    selector: ({ editor: e }) => {
      const compte = new Map<string, number>();
      e?.state.doc.descendants((n) => {
        if (n.type.name === "champ" && String(n.attrs.jeton).startsWith("?")) compte.set(n.attrs.jeton, (compte.get(n.attrs.jeton) ?? 0) + 1);
      });
      return JSON.stringify([...compte]);
    },
  });
  const liste = JSON.parse(champs ?? "[]") as [string, number][];
  const [valeurs, setValeurs] = useState<Record<string, string>>({});
  const [nouveau, setNouveau] = useState("");
  const [recents, setRecents] = useState(lireRecents);
  const [renomme, setRenomme] = useState<{ jeton: string; nom: string } | null>(null);
  const presents = new Set(liste.map(([j]) => j.slice(1)));
  const proposes = recents.filter((r) => !presents.has(r)).slice(0, 6);

  const inserer = (nom: string) => {
    const n = nom.trim();
    if (!editeur || !n) return;
    editeur.chain().focus().insertContent(champIci(editeur, `?${n}`)).run();
    noterRecent(n);
    setRecents(lireRecents());
  };
  const creer = (e: FormEvent) => {
    e.preventDefault();
    inserer(nouveau);
    setNouveau("");
  };
  const remplir = (jeton: string) => {
    if (editeur && remplirChamp(editeur, jeton, valeurs[jeton] ?? "")) setValeurs((v) => ({ ...v, [jeton]: "" }));
  };

  return (
    <section className="champs-bandeau" aria-label="Champs à remplir">
      <h2 className="champs-bandeau__titre">
        <span className="fr-icon-edit-box-line fr-icon--sm" aria-hidden="true" /> Champs à remplir
      </h2>
      {/* 0.78.0 (Clément : « trop technique ») : un bloc à glisser sur la page, nommé ensuite, sur place. */}
      <button
        type="button"
        className="champs-bandeau__vide"
        onPointerDown={glisser("")}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => editeur?.chain().focus().insertContent(champIci(editeur, "?")).run()}
        title="Glissez-le à l'endroit voulu de la page (ou cliquez pour l'insérer au curseur), puis nommez-le"
      >
        <span className="fr-icon-drag-move-2-line fr-icon--sm" aria-hidden="true" />
        <span>
          <strong>Champ à remplir</strong>
          <span className="champs-bandeau__vide-aide">Glissez-le sur la page, puis nommez-le</span>
        </span>
      </button>
      {liste.length ? (
        <ul className="champs-bandeau__liste">
          {liste.map(([jeton, n]) => (
            <li key={jeton}>
              {renomme?.jeton === jeton ? (
                <input
                  className="fr-input fr-input--sm champs-bandeau__renommer"
                  autoFocus
                  aria-label="Nouveau nom du champ"
                  value={renomme.nom}
                  onChange={(e) => setRenomme({ jeton, nom: e.target.value })}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") { e.preventDefault(); if (editeur) renommerChamp(editeur, jeton, renomme.nom); setRenomme(null); }
                    if (e.key === "Escape") setRenomme(null);
                  }}
                  onBlur={() => { if (editeur) renommerChamp(editeur, jeton, renomme.nom); setRenomme(null); }}
                />
              ) : (
                <div className="champs-bandeau__tete">
                  <label className="champs-bandeau__nom" htmlFor={`cb-${jeton}`} onPointerDown={glisser(jeton.slice(1))} title="Glissez-le sur la page pour l'y ajouter encore">
                    {jeton.slice(1) || "sans nom"} {n > 1 && <span className="champs-bandeau__compte">× {n}</span>}
                  </label>
                  <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline fr-icon-edit-line champs-bandeau__crayon" title="Renommer (partout dans le document)" onClick={() => setRenomme({ jeton, nom: jeton.slice(1) })}>
                    Renommer
                  </button>
                </div>
              )}
              <div className="champs-bandeau__saisie">
                <input
                  id={`cb-${jeton}`}
                  className="fr-input fr-input--sm"
                  value={valeurs[jeton] ?? ""}
                  placeholder="Valeur…"
                  onChange={(e) => setValeurs((v) => ({ ...v, [jeton]: e.target.value }))}
                  onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), remplir(jeton))}
                />
                <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary fr-icon-check-line" title={n > 1 ? `Remplir les ${n} endroits` : "Remplir"} disabled={!(valeurs[jeton] ?? "").trim()} onClick={() => remplir(jeton)}>
                  Remplir
                </button>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="fr-text--xs texte-discret fr-mb-1w">Aucun pour l'instant. Un champ à remplir se voit en jaune, comme [date de naissance] ; ceux de même nom se remplissent ensemble.</p>
      )}
      <form className="champs-bandeau__nouveau" onSubmit={creer}>
        <input className="fr-input fr-input--sm" aria-label="Nom d'un nouveau champ à remplir" placeholder="Nouveau champ (ex. : lieu de naissance)" value={nouveau} onChange={(e) => setNouveau(e.target.value)} maxLength={60} />
        <button type="submit" className="fr-btn fr-btn--sm fr-btn--secondary fr-icon-add-line" title="Insérer au curseur" disabled={!nouveau.trim()}>Insérer</button>
      </form>
      {proposes.length > 0 && (
        <div className="champs-bandeau__recents">
          <span className="fr-text--xs texte-discret">Déjà employés :</span>
          {proposes.map((r) => (
            <button key={r} type="button" className="champs-bandeau__recent" onPointerDown={glisser(r)} onMouseDown={(e) => e.preventDefault()} onClick={() => inserer(r)} title="Cliquez pour l'insérer au curseur, ou glissez-le sur la page">
              {r}
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
