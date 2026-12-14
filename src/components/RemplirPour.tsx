/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §CHAMP-RUBAN — Version 0.50.0 : les champs dans le ruban de « Rédiger ».
 *
 *  - « Champ » ouvre le menu des champs à l'endroit du curseur (comme taper « / ») ;
 *  - « Remplir pour » choisit dans l'annuaire l'établissement, l'école ou la mairie à qui le
 *    document s'adresse : chaque champ prend aussitôt sa valeur (formule d'appel, adresse,
 *    commune…), à l'écran, dans le Word et dans le PDF. Sans établissement, les champs montrent
 *    leur nom. Le choix vaut pour toute l'équipe (§CHAMP-REMPLIR).
 */
import { Editor } from "@tiptap/core";
import { useEditorState } from "@tiptap/react";
import { useMemo, useState } from "react";
import { useFichesAnnuaire } from "../ecrans/Annuaire";
import { CATEGORIES, normaliser } from "../lib/annuaire";
import { BulleFlottante } from "./BulleFlottante";
import type { DestinataireDocument } from "./EditeurProcedure";
import { useRegistre } from "./Registre";

/** Ouvre le menu des champs là où est le curseur : une barre « / », précédée d'une espace s'il le faut. */
export function ouvrirMenuChamps(editeur: Editor) {
  const { from } = editeur.state.selection;
  const avant = from > 1 ? editeur.state.doc.textBetween(from - 1, from, "\n", " ") : "";
  editeur.chain().focus().insertContent(avant && !/[\s(]/.test(avant) ? " /" : "/").run();
}

export function RemplirPour({ editeur }: { editeur: Editor | null }) {
  const [ancre, setAncre] = useState<HTMLElement | null>(null);
  const dest = useEditorState({ editor: editeur, selector: ({ editor: e }) => (e?.state.doc.attrs.destinataire as DestinataireDocument | null) ?? null });
  const choisir = (d: DestinataireDocument | null) => {
    if (!editeur) return;
    editeur.view.dispatch(editeur.state.tr.setDocAttribute("destinataire", d));
    setAncre(null);
  };
  return (
    <>
      <button
        type="button"
        className={`ruban__bouton ruban__bouton--texte${dest ? " est-actif" : ""}`}
        aria-haspopup="dialog"
        aria-pressed={Boolean(dest)}
        disabled={!editeur}
        title={dest ? `Les champs se remplissent pour ${dest.nom}` : "Choisir l'établissement pour lequel les champs se remplissent"}
        onMouseDown={(e) => e.preventDefault()}
        onClick={(e) => setAncre(ancre ? null : e.currentTarget)}
      >
        <span className="fr-icon-building-line fr-icon--sm" aria-hidden="true" />
        <span className="ruban__texte remplir-pour__nom">{dest ? dest.nom : "Remplir pour…"}</span>
      </button>
      {ancre && <BulleRemplir ancre={ancre} actuel={dest} onChoisir={choisir} onFermer={() => setAncre(null)} />}
    </>
  );
}

function BulleRemplir({ ancre, actuel, onChoisir, onFermer }: { ancre: HTMLElement; actuel: DestinataireDocument | null; onChoisir: (d: DestinataireDocument | null) => void; onFermer: () => void }) {
  const fiches = useFichesAnnuaire();
  const [q, setQ] = useState("");
  const trouves = useMemo(() => {
    const n = normaliser(q.trim());
    if (!n) return [];
    return fiches.filter((f) => normaliser(`${f.nom} ${f.commune} ${f.uai}`).includes(n)).slice(0, 8);
  }, [fiches, q]);
  return (
    <BulleFlottante ancre={ancre} titre="Remplir les champs pour" onFermer={onFermer} largeur={26}>
      <p className="bulle-flottante__titre">Remplir les champs pour</p>
      <p className="fr-hint-text fr-mb-1w">Un établissement, une école ou une mairie de l'annuaire : chaque champ du document prend sa valeur, pour toute l'équipe et dans le Word.</p>
      <input className="fr-input fr-input--sm" type="search" placeholder="Nom, commune ou UAI…" aria-label="Chercher dans l'annuaire" value={q} onChange={(e) => setQ(e.target.value)} data-focus-initial="" />
      {!fiches.length && <p className="fr-text--sm texte-discret fr-mt-1w fr-mb-0">L'annuaire se charge…</p>}
      {trouves.length > 0 && (
        <ul className="remplir-pour__liste">
          {trouves.map((f) => (
            <li key={f.cle}>
              <button type="button" onClick={() => onChoisir({ cle: f.cle, nom: f.nom })}>
                <span>{f.nom}</span>
                <span className="fr-text--xs texte-discret">{CATEGORIES.find((c) => c.id === f.categorie)?.libelle ?? ""} · {f.commune}{f.uai ? ` · ${f.uai}` : ""}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {actuel && (
        <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary fr-mt-1w" onClick={() => onChoisir(null)}>
          Ne plus remplir (montrer le nom des champs)
        </button>
      )}
    </BulleFlottante>
  );
}

/**
 * §CHAMP-SIGNATAIRE — Version 0.52.0 : le bloc d'un signataire du registre (prénom, nom, qualité),
 * comme dans « Courriers » : posé au curseur, décalé à droite (§ECRITS-RETRAIT).
 */
export function BoutonSignataire({ editeur }: { editeur: Editor | null }) {
  const [ancre, setAncre] = useState<HTMLElement | null>(null);
  const { signataires } = useRegistre();
  const inserer = (bloc: string) => {
    if (!editeur) return;
    const paragraphes = bloc.split("\n").map((l) => ({ type: "paragraph", attrs: { retrait: 9 }, content: l.trim() ? [{ type: "text", text: l }] : [] }));
    editeur.chain().focus().insertContent(paragraphes).run();
    setAncre(null);
  };
  return (
    <>
      <button
        type="button"
        className="ruban__bouton ruban__bouton--texte"
        aria-haspopup="menu"
        disabled={!editeur}
        title="Insérer le bloc d'un signataire"
        onMouseDown={(e) => e.preventDefault()}
        onClick={(e) => setAncre(ancre ? null : e.currentTarget)}
      >
        <span className="fr-icon-ball-pen-line fr-icon--sm" aria-hidden="true" />
        <span className="ruban__texte">Signataire</span>
      </button>
      {ancre && (
        <BulleFlottante ancre={ancre} titre="Signataire" onFermer={() => setAncre(null)} largeur={22}>
          <p className="bulle-flottante__titre">Signataire</p>
          {signataires.length === 0 ? (
            <p className="fr-text--sm fr-mb-0">Aucun signataire n'est réglé. L'administrateur les saisit dans le <a href="#/registre">registre du courrier départ</a>.</p>
          ) : (
            <ul className="remplir-pour__liste">
              {signataires.map((s) => (
                <li key={s.id}>
                  <button type="button" onClick={() => inserer(s.bloc)}>
                    <span>{s.libelle}</span>
                    <span className="fr-text--xs texte-discret">{s.bloc.split("\n").filter(Boolean).slice(-1)[0] ?? ""}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </BulleFlottante>
      )}
    </>
  );
}
