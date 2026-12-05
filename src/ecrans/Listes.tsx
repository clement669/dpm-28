/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §LISTES — Version 0.26.0 (lot 17a) : « Mes listes ».
 *
 * À gauche, les favoris, mes listes et celles que l'équipe partage ; à droite, la liste ouverte :
 * ses repères (§REPERES), qu'on réordonne en les glissant (ou avec les flèches, au clavier), qu'on
 * annote d'un mot (« appeler après 16 h ») et qu'on retire d'un clic. Tout le monde ajoute et
 * retire dans une liste partagée ; seul son auteur la renomme, cesse de la partager ou la supprime.
 * Ce qui n'existe plus (école fermée, dossier supprimé) disparaît simplement de la liste.
 */
import { glisserRepere } from "../lib/ici";
import { DragEvent, useMemo, useState } from "react";
import { BoutonAide } from "../components/Aide";
import { ChampTexte } from "../components/ChampTexte";
import { PastilleRepere } from "../components/Reperes";
import { useMagasin } from "../donnees/magasin";
import { useFichesAnnuaire } from "../ecrans/Annuaire";
import { useReperes } from "../hooks/useReperes";
import { estAdministrateur, nomAgent } from "../lib/agents";
import { CHAMPS_PAR_DEFAUT, libellesAnnuaire, valeursAnnuaire } from "../lib/annuaireOutils";
import { actionsReordonner, Liste, peutGererListe, peutModifierListe, placementsDe } from "../lib/reperes";
import { aller } from "../navigation";
import { classeur, telecharger } from "../technique/xlsx";

export function Listes({ id }: { id?: number }) {
  const m = useMagasin();
  const r = useReperes();
  const [nouvelle, setNouvelle] = useState("");
  const toutes = [...(r.listes.favoris ? [r.listes.favoris] : []), ...r.listes.miennes, ...r.listes.equipe];
  const ouverte = toutes.find((l) => l.id === id) ?? (id === undefined ? r.listes.favoris ?? toutes[0] : undefined);
  const parId = useMemo(() => new Map(m.reperes.map((x) => [x.id, x])), [m.reperes]);
  // Ce qui a disparu (école fermée…) ne compte pas.
  const nombre = (l: Liste) =>
    placementsDe(m.placements, { liste: l.id }).filter((p) => {
      const x = parId.get(p.repere);
      return x && !r.afficher(x).disparu;
    }).length;
  const creer = async () => {
    if (!nouvelle.trim()) return;
    const nid = await r.creerListe(nouvelle);
    setNouvelle("");
    aller({ page: "listes", id: nid });
  };
  const lien = (l: Liste) => (
    <a className={`listes__lien${ouverte?.id === l.id ? " est-ouverte" : ""}`} href={`#/listes/${l.id}`} aria-current={ouverte?.id === l.id ? "page" : undefined}>
      <span className={`${l.favoris ? "fr-icon-star-line" : l.partagee ? "fr-icon-team-line" : "fr-icon-bookmark-line"} fr-icon--sm`} aria-hidden="true" />
      <span className="listes__nom">{l.favoris ? "Favoris" : l.nom}</span>
      <span className="listes__nombre">{nombre(l)}</span>
    </a>
  );

  return (
    <>
      <div className="entete-page">
        <div>
          <h1 className="titre-page fr-mb-1w">Mes listes <BoutonAide cible="listes" /></h1>
          <p className="texte-intro texte-discret fr-mb-0">
            Vos favoris et vos listes : des fiches de l'annuaire, des vues de la carte, des dossiers, des écrits. L'étoile et le bouton « Ranger » les y ajoutent, partout dans l'outil.
          </p>
        </div>
      </div>
      <div className="listes">
        <nav className="listes__menu" aria-label="Listes">
          <ul>
            <li>
              {r.listes.favoris ? (
                lien(r.listes.favoris)
              ) : (
                <a className={`listes__lien${!ouverte ? " est-ouverte" : ""}`} href="#/listes">
                  <span className="fr-icon-star-line fr-icon--sm" aria-hidden="true" />
                  <span className="listes__nom">Favoris</span>
                  <span className="listes__nombre">0</span>
                </a>
              )}
            </li>
            {r.listes.miennes.map((l) => <li key={l.id}>{lien(l)}</li>)}
          </ul>
          <form
            className="listes__nouvelle"
            onSubmit={(e) => {
              e.preventDefault();
              void creer();
            }}
          >
            <input className="fr-input fr-input--sm" aria-label="Nom de la nouvelle liste" placeholder="Nouvelle liste…" value={nouvelle} onChange={(e) => setNouvelle(e.target.value)} />
            <button type="submit" className="fr-btn fr-btn--sm fr-icon-add-line" aria-label="Créer la liste" title="Créer la liste" disabled={!nouvelle.trim() || Boolean(m.enTantQue)} />
          </form>
          {r.listes.equipe.length > 0 && (
            <>
              <p className="listes__intertitre">Listes de l'équipe</p>
              <ul>{r.listes.equipe.map((l) => <li key={l.id}>{lien(l)}</li>)}</ul>
            </>
          )}
        </nav>
        <section className="listes__contenu" aria-live="polite">
          {ouverte ? <ListeOuverte liste={ouverte} /> : <FavorisVides />}
        </section>
      </div>
    </>
  );
}

function FavorisVides() {
  return (
    <div className="etat-vide-illustre listes__vide">
      <span className="etat-vide-illustre__icone fr-icon-star-line" aria-hidden="true" />
      <p className="fr-mb-1w"><strong>Pas encore de favoris.</strong></p>
      <p className="texte-discret fr-mb-0">Touchez l'étoile d'une fiche de l'annuaire, d'un dossier, d'un document ou d'une procédure : elle se range ici.</p>
    </div>
  );
}

function ListeOuverte({ liste }: { liste: Liste }) {
  const m = useMagasin();
  const r = useReperes();
  const fiches = useFichesAnnuaire();
  const [glisse, setGlisse] = useState<number | null>(null);
  const [survol, setSurvol] = useState<number | null>(null);
  const [supprimer, setSupprimer] = useState(false);
  const [note, setNote] = useState<{ id: number; texte: string } | null>(null);
  const email = r.email;
  const lecture = Boolean(m.enTantQue);
  const modifiable = !lecture && peutModifierListe(liste, email);
  const gerable = !lecture && peutGererListe(liste, email, estAdministrateur(m.moiReel));
  const auteur = m.agents.find((a) => a.email.toLowerCase() === liste.proprietaire.toLowerCase());
  const parId = useMemo(() => new Map(m.reperes.map((x) => [x.id, x])), [m.reperes]);
  const placements = placementsDe(m.placements, { liste: liste.id });
  // Les repères dont la cible a disparu sont tus (décision du 5 décembre 2026).
  const elements = placements
    .map((p) => ({ p, rep: parId.get(p.repere) }))
    .filter((x): x is { p: (typeof placements)[number]; rep: NonNullable<ReturnType<typeof parId.get>> } => Boolean(x.rep))
    .map((x) => ({ ...x, aff: r.afficher(x.rep) }))
    .filter((x) => !x.aff.disparu);
  const deplacer = (pid: number, versIndex: number) => {
    const actions = actionsReordonner(placements, pid, versIndex);
    if (actions.length) void m.ecrireAvecSignal(actions);
  };
  const fichesDeLaListe = elements.filter((x) => x.rep.type === "fiche").map((x) => fiches.find((f) => f.cle === x.rep.cible.cle)).filter((f) => f !== undefined);

  return (
    <>
      <header className="listes__tete">
        <div className="listes__titre">
          {liste.favoris ? (
            <h2 className="fr-h4 fr-mb-0"><span className="fr-icon-star-fill listes__etoile" aria-hidden="true" /> Favoris</h2>
          ) : (
            <h2 className="fr-h4 fr-mb-0">
              <ChampTexte valeur={liste.nom} libelle="Nom de la liste" obligatoire desactive={!gerable} onEnregistrer={(v) => void r.modifierListe(liste.id, { Nom: v })} />
            </h2>
          )}
          <p className="fr-text--sm texte-discret fr-mb-0">
            {elements.length} élément{elements.length > 1 ? "s" : ""}
            {liste.partagee ? ` · liste partagée${auteur && liste.proprietaire.toLowerCase() !== email.toLowerCase() ? ` par ${nomAgent(auteur)}` : " avec l'équipe"}` : liste.favoris ? " · visibles de vous seul" : " · liste personnelle"}
          </p>
        </div>
        {!liste.favoris && (
          <div className="listes__actions">
            {gerable && liste.proprietaire.toLowerCase() === email.toLowerCase() && (
              <div className="fr-toggle fr-toggle--label-left listes__partage">
                <input type="checkbox" className="fr-toggle__input" id={`partage-${liste.id}`} checked={liste.partagee} onChange={(e) => void r.modifierListe(liste.id, { Partagee: e.target.checked })} />
                <label className="fr-toggle__label" htmlFor={`partage-${liste.id}`}>Partagée avec l'équipe</label>
              </div>
            )}
            {gerable &&
              (supprimer ? (
                <span className="listes__confirmer" role="group" aria-label="Confirmer la suppression">
                  <span className="fr-text--sm">Supprimer « {liste.nom} » ?</span>
                  <button type="button" className="fr-btn fr-btn--sm" onClick={() => void r.supprimerListe(liste.id).then(() => aller({ page: "listes" }))}>Supprimer</button>
                  <button type="button" className="fr-btn fr-btn--sm fr-btn--secondary" onClick={() => setSupprimer(false)}>Garder</button>
                </span>
              ) : (
                <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline fr-icon-delete-line fr-btn--icon-left" onClick={() => setSupprimer(true)}>Supprimer la liste</button>
              ))}
          </div>
        )}
      </header>
      {!liste.favoris && (gerable || liste.description) && (
        <ChampTexte valeur={liste.description} libelle="Description" placeholder="Ajouter une description…" className="listes__description" desactive={!gerable} onEnregistrer={(v) => void r.modifierListe(liste.id, { Description: v })} />
      )}

      {elements.length === 0 ? (
        liste.favoris ? (
          <FavorisVides />
        ) : (
          <p className="etat-vide">Liste vide. Le bouton « Ranger » d'une fiche, d'un dossier, d'un écrit ou de la carte y ajoute ce que vous consultez.</p>
        )
      ) : (
        <ol className="listes__elements">
          {elements.map(({ p, rep, aff }, i) => (
            <li
              key={p.id}
              className={`listes__element${glisse === p.id ? " est-glisse" : ""}${survol === i && glisse !== null && glisse !== p.id ? " est-survole" : ""}`}
              draggable={modifiable}
              onDragStart={(e: DragEvent) => {
                setGlisse(p.id);
                // Déplacer dans la liste, ou copier dans la messagerie (0.28.0).
                e.dataTransfer.effectAllowed = "copyMove";
                e.dataTransfer.setData("text/plain", aff.titre);
                glisserRepere(e.dataTransfer, rep);
              }}
              onDragOver={(e) => {
                if (glisse === null) return;
                e.preventDefault();
                setSurvol(i);
              }}
              onDrop={(e) => {
                e.preventDefault();
                if (glisse !== null) deplacer(glisse, i);
                setGlisse(null);
                setSurvol(null);
              }}
              onDragEnd={() => {
                setGlisse(null);
                setSurvol(null);
              }}
            >
              {modifiable && <span className="listes__poignee fr-icon-drag-move-2-line" aria-hidden="true" title="Glisser pour déplacer" />}
              <PastilleRepere repere={rep} affiche={aff} note={note?.id === p.id ? undefined : p.note} />
              {note?.id === p.id && (
                <form
                  className="listes__note"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void r.noter(p.id, note.texte.trim());
                    setNote(null);
                  }}
                >
                  <input className="fr-input fr-input--sm" autoFocus aria-label="Note" maxLength={140} value={note.texte} onChange={(e) => setNote({ id: p.id, texte: e.target.value })} onKeyDown={(e) => e.key === "Escape" && setNote(null)} onBlur={() => { void r.noter(p.id, note.texte.trim()); setNote(null); }} />
                </form>
              )}
              {modifiable && (
                <span className="listes__boutons">
                  <button type="button" className="bouton-rond bouton-rond--petit fr-icon-edit-line" aria-label={`Note sur « ${aff.titre} »`} title={p.note ? "Modifier la note" : "Ajouter une note"} onClick={() => setNote({ id: p.id, texte: p.note })} />
                  <button type="button" className="bouton-rond bouton-rond--petit fr-icon-arrow-up-line" aria-label={`Monter « ${aff.titre} »`} title="Monter" disabled={i === 0} onClick={() => deplacer(p.id, i - 1)} />
                  <button type="button" className="bouton-rond bouton-rond--petit fr-icon-arrow-down-line" aria-label={`Descendre « ${aff.titre} »`} title="Descendre" disabled={i === elements.length - 1} onClick={() => deplacer(p.id, i + 1)} />
                  <button type="button" className="bouton-rond bouton-rond--petit fr-icon-close-line" aria-label={`Retirer « ${aff.titre} » de la liste`} title="Retirer de la liste" onClick={() => void r.retirer(p.id)} />
                </span>
              )}
            </li>
          ))}
        </ol>
      )}
      {fichesDeLaListe.length > 0 && (
        <div className="outil-actions">
          <button
            type="button"
            className="fr-btn fr-btn--sm fr-btn--secondary fr-icon-download-line fr-btn--icon-left"
            onClick={() => telecharger(classeur([{ nom: "Liste", colonnes: libellesAnnuaire(CHAMPS_PAR_DEFAUT), lignes: fichesDeLaListe.map((f) => valeursAnnuaire(f, CHAMPS_PAR_DEFAUT)) }]), `${liste.favoris ? "Favoris" : liste.nom}.xlsx`)}
          >
            Établissements en Excel ({fichesDeLaListe.length})
          </button>
        </div>
      )}
    </>
  );
}
