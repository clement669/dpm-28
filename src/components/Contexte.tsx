/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §CONTEXTE — Version 0.26.1 (lot 17a) : le contexte des dossiers.
 *
 * Ce qui aide à mener un dossier, rangé avec lui : les fiches des établissements concernés, une vue
 * de la carte, un point, une procédure, un document, un autre dossier. Ce sont des repères
 * (§REPERES) : un clic y mène, et ils servent ailleurs (listes, envoi à un collègue).
 *  - contexte global : celui du dossier, ajouté à la création ou au fil de l'eau ;
 *  - contexte local : le même, attaché à une tâche ou à un jalon précis.
 * Dans un dossier, ce qui a disparu (école fermée) reste affiché, en grisé, avec ce que l'outil en
 * savait : le dossier garde son histoire. « Préparer l'édition suivante » et les modèles reprennent
 * le contexte (§CONTEXTE-REPRISE).
 */
import { useMemo, useRef, useState } from "react";
import { useMagasin } from "../donnees/magasin";
import { Dossier } from "../donnees/modele";
import { useFichesAnnuaire } from "../ecrans/Annuaire";
import { useReperes } from "../hooks/useReperes";
import { normaliser, rechercher } from "../lib/annuaire";
import { communesDe } from "../lib/annuaireOutils";
import { estClos } from "../lib/referentiels";
import { cleRepere, Destination, LigneRepere, placementsDe, Repere, repereCommune, repereDossier, repereEcrit, repereFiche } from "../lib/reperes";
import { BoutonAide } from "./Aide";
import { BulleFlottante } from "./BulleFlottante";
import { PastilleRepere } from "./Reperes";

/** Les repères d'une destination, avec leur placement, dans l'ordre. */
function useElements(d: Destination) {
  const m = useMagasin();
  const r = useReperes();
  const parId = useMemo(() => new Map(m.reperes.map((x) => [x.id, x])), [m.reperes]);
  return placementsDe(m.placements, d)
    .map((p) => ({ p, rep: parId.get(p.repere) }))
    .filter((x): x is { p: (typeof x)["p"]; rep: LigneRepere } => Boolean(x.rep))
    .map((x) => ({ ...x, aff: r.afficher(x.rep) }));
}

/** §CONTEXTE-GLOBAL — La rubrique « Contexte » de la fiche d'un dossier. */
export function ContexteDossier({ dossier, modifiable }: { dossier: Dossier; modifiable: boolean }) {
  const r = useReperes();
  const elements = useElements({ dossier: dossier.id });
  const [ajout, setAjout] = useState(false);
  const bouton = useRef<HTMLButtonElement>(null);
  if (!elements.length && !modifiable) return null;
  return (
    <section className="bloc contexte">
      <div className="bloc__entete">
        <h2 className="bloc__titre">
          <span className="fr-icon-compass-3-line" aria-hidden="true" /> Contexte <BoutonAide cible="fiche#contexte" />
        </h2>
        {modifiable && (
          <button ref={bouton} type="button" className="fr-btn fr-btn--sm fr-btn--tertiary fr-icon-add-line fr-btn--icon-left" aria-expanded={ajout} onClick={() => setAjout(!ajout)}>
            Ajouter
          </button>
        )}
      </div>
      {elements.length === 0 ? (
        <p className="etat-vide">Les établissements concernés, une vue de la carte, la procédure à suivre, un document de travail : rangez ici ce qui aide à mener le dossier.</p>
      ) : (
        <ul className="contexte__elements">
          {elements.map(({ p, rep, aff }) => (
            <li key={p.id}>
              <PastilleRepere repere={rep} affiche={aff} note={p.note}>
                {modifiable && <button type="button" className="pastille-repere__retirer fr-icon-close-line" aria-label={`Retirer « ${aff.titre} » du contexte`} title="Retirer du contexte" onClick={() => void r.retirer(p.id)} />}
              </PastilleRepere>
            </li>
          ))}
        </ul>
      )}
      {ajout && (
        <BulleFlottante ancre={bouton.current} titre="Ajouter au contexte" onFermer={() => setAjout(false)} largeur={26} alignement="droite">
          <ChoixRepere destination={{ dossier: dossier.id }} dossierCourant={dossier.id} />
        </BulleFlottante>
      )}
    </section>
  );
}

/** §CONTEXTE-LOCAL — Le contexte d'une tâche ou d'un jalon : des pastilles compactes, et le bouton pour en ajouter. */
export function ContexteLocal({ dossier, tache = 0, jalon = 0, modifiable }: { dossier: number; tache?: number; jalon?: number; modifiable: boolean }) {
  const r = useReperes();
  const elements = useElements({ dossier, tache, jalon });
  if (!elements.length) return null;
  return (
    <ul className="contexte-local" aria-label="Contexte">
      {elements.map(({ p, rep, aff }) => (
        <li key={p.id}>
          <PastilleRepere repere={rep} affiche={aff} compacte>
            {modifiable && <button type="button" className="pastille-repere__retirer fr-icon-close-line" aria-label={`Retirer « ${aff.titre} »`} title="Retirer" onClick={() => void r.retirer(p.id)} />}
          </PastilleRepere>
        </li>
      ))}
    </ul>
  );
}

/** Le petit bouton qui ajoute au contexte d'une tâche ou d'un jalon. */
export function BoutonContexteLocal({ dossier, tache = 0, jalon = 0, titre }: { dossier: number; tache?: number; jalon?: number; titre: string }) {
  const [ouvert, setOuvert] = useState(false);
  const bouton = useRef<HTMLButtonElement>(null);
  return (
    <>
      <button ref={bouton} type="button" className="fr-btn fr-btn--tertiary-no-outline fr-btn--sm fr-icon-compass-3-line" title="Ajouter au contexte" aria-label={`Ajouter au contexte de « ${titre} »`} aria-expanded={ouvert} onClick={() => setOuvert(!ouvert)} />
      {ouvert && (
        <BulleFlottante ancre={bouton.current} titre={`Contexte de « ${titre} »`} onFermer={() => setOuvert(false)} largeur={26} alignement="droite">
          <ChoixRepere destination={{ dossier, tache, jalon }} dossierCourant={dossier} />
        </BulleFlottante>
      )}
    </>
  );
}

/**
 * §CONTEXTE-CHOIX — Choisir ce qu'on ajoute : une recherche unique (établissements, communes,
 * dossiers, écrits, et les repères déjà posés, vues de la carte et points compris) ; sans
 * recherche, ce qui est dans vos listes et ce qui sert déjà dans d'autres dossiers. On peut en
 * ajouter plusieurs d'affilée.
 */
export function ChoixRepere({ destination, dossierCourant, onChoisir }: { destination?: Destination; dossierCourant?: number; onChoisir?: (r: Repere) => void | Promise<void> }) {
  const m = useMagasin();
  const r = useReperes();
  const fiches = useFichesAnnuaire();
  const [q, setQ] = useState("");
  const [enCours, setEnCours] = useState("");
  // 0.28.0 : sans destination, le choix est rendu à l'appelant (la messagerie, par exemple).
  const dejaLa = new Set(destination ? placementsDe(m.placements, destination).map((p) => p.repere) : []);
  const cleDejaLa = new Set(m.reperes.filter((x) => dejaLa.has(x.id)).map((x) => x.cle));

  const groupes = useMemo(() => {
    const n = normaliser(q);
    const contient = (t: string) => normaliser(t).includes(n);
    if (!n) {
      const dansListes = new Set(m.placements.filter((p) => p.liste && [r.listes.favoris, ...r.listes.miennes, ...r.listes.equipe].some((l) => l?.id === p.liste)).map((p) => p.repere));
      const ailleurs = new Map<number, number>();
      for (const p of m.placements) if (p.dossier && p.dossier !== dossierCourant) ailleurs.set(p.repere, Math.max(ailleurs.get(p.repere) ?? 0, p.ajouteLe ?? 0));
      const parId = new Map(m.reperes.map((x) => [x.id, x]));
      const listes = [...dansListes].map((id) => parId.get(id)).filter((x): x is LigneRepere => Boolean(x));
      const recents = [...ailleurs].sort((a, b) => b[1] - a[1]).map(([id]) => parId.get(id)).filter((x): x is LigneRepere => Boolean(x) && !dansListes.has(x!.id)).slice(0, 8);
      return [
        { titre: "Dans vos listes", reperes: listes as Repere[] },
        { titre: "Déjà dans d'autres dossiers", reperes: recents as Repere[] },
      ];
    }
    const etablissements = rechercher(fiches, q).slice(0, 6).map(repereFiche);
    const communes = communesDe(fiches).filter((c) => contient(c.nom)).slice(0, 3).map((c) => repereCommune(c.code, c.nom));
    const dossiers = m.dossiers.filter((d) => d.id !== dossierCourant && !d.archive && contient(d.titre)).slice(0, 5).map((d) => repereDossier({ ...d, avancement: estClos(d.avancement) ? "Dossier clos" : d.avancement }));
    const ecrits = m.procedures.filter((p) => !p.archivee && contient(p.titre)).slice(0, 5).map(repereEcrit);
    const autres = m.reperes.filter((x) => (x.type === "carte" || x.type === "point") && contient(x.titre)).slice(0, 5);
    return [
      { titre: "Établissements et mairies", reperes: etablissements },
      { titre: "Communes", reperes: communes },
      { titre: "Dossiers", reperes: dossiers },
      { titre: "Écrits", reperes: ecrits },
      { titre: "Vues de la carte et points", reperes: autres as Repere[] },
    ];
  }, [q, fiches, m.dossiers, m.procedures, m.reperes, m.placements, r.listes, dossierCourant]);

  const ajouter = async (x: Repere) => {
    const cle = cleRepere(x);
    setEnCours(cle);
    try {
      if (onChoisir) await onChoisir(x);
      else if (destination) await r.placer(x, destination);
    } finally {
      setEnCours("");
    }
  };
  // Ce qui a disparu (école fermée) ne se propose plus.
  const visibles = groupes.map((g) => ({ ...g, reperes: g.reperes.filter((x) => !r.afficher(x).disparu) })).filter((g) => g.reperes.length);
  return (
    <div className="choix-repere">
      <div className="fr-search-bar" role="search">
        <label className="fr-label" htmlFor="choix-repere-q">Chercher</label>
        <input id="choix-repere-q" className="fr-input" type="search" data-focus-initial placeholder="École, commune, dossier, procédure…" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      {visibles.length === 0 ? (
        <p className="fr-text--sm texte-discret fr-mt-1w fr-mb-0">
          {q.trim() ? "Rien trouvé." : "Cherchez un établissement, une commune, un dossier ou un écrit. Pour une vue de la carte, le bouton « Ranger » de la carte l'envoie dans un dossier."}
        </p>
      ) : (
        visibles.map((g) => (
          <div key={g.titre} className="choix-repere__groupe">
            <p className="choix-repere__titre">{g.titre}</p>
            <ul>
              {g.reperes.map((x) => {
                const cle = cleRepere(x);
                const la = cleDejaLa.has(cle);
                const aff = r.afficher(x);
                return (
                  <li key={cle}>
                    <button type="button" className={`choix-repere__element${la ? " est-ajoute" : ""}`} disabled={la || enCours === cle} onClick={() => void ajouter(x)}>
                      <span className={`${aff.icone} choix-repere__icone`} aria-hidden="true" />
                      <span className="choix-repere__texte">
                        <span>{aff.titre}</span>
                        {aff.detail && <span className="fr-hint-text">{aff.detail}</span>}
                      </span>
                      <span className={`${la ? "fr-icon-check-line" : onChoisir ? "fr-icon-send-plane-line" : "fr-icon-add-line"} fr-icon--sm`} aria-hidden="true" />
                      <span className="fr-sr-only">{la ? "déjà ajouté" : onChoisir ? "choisir" : "ajouter"}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ))
      )}
    </div>
  );
}
