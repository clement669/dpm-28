/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §TABLEUR-ONGLETS — Version 0.111.0 : le bas du tableur : les feuilles, et ce que dit la sélection (somme,
 * moyenne, nombre), avec le zoom. Double-clic sur un onglet : le renommer ; on le tire pour le déplacer.
 */
import { ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { montrer } from "../../lib/classeur/formats";
import { refusNomFeuille } from "../../lib/classeur/modele";
import { bilan } from "../../lib/classeur/parcourir";
import type { Session } from "../../lib/classeur/session";
import { Entree, MenuTableur } from "./Menu";
import type { PriseGrille } from "./Grille";

const TEINTES: [string, string][] = [["Bleu France", "000091"], ["Vert", "18753C"], ["Orange", "FC5D00"], ["Rouge", "E1000F"], ["Violet", "A558A0"], ["Jaune", "FCC63A"]];

export function Onglets({ s, version, prise, zoom, onZoom, plein, onImprimer }: { s: Session; version: number; prise: React.RefObject<PriseGrille | null>; zoom: number; onZoom: (z: number) => void; plein: { oui: boolean; basculer: () => void; etat?: ReactNode }; onImprimer: () => void }) {
  const [nom, setNom] = useState<{ id: string; t: string } | null>(null);
  const [menu, setMenu] = useState<{ id: string; ancre: HTMLElement } | null>(null);
  const [liste, setListe] = useState<HTMLElement | null>(null);
  const [tire, setTire] = useState<{ id: string; rang: number } | null>(null);
  const rail = useRef<HTMLDivElement>(null);
  const { cl } = s.a;
  const visibles = cl.feuilles.filter((f) => !f.etat);
  const cachees = cl.feuilles.filter((f) => f.etat === "hidden");
  // Accolades voulues : les navigateurs récents font de scrollIntoView une promesse, que React prendrait pour un ménage.
  useEffect(() => {
    rail.current?.querySelector(".est-actif")?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [s.feuille]);

  const seule = s.plages.length === 1 && s.plage.l1 === s.plage.l2 && s.plage.c1 === s.plage.c2;
  const b = useMemo(() => (seule ? null : bilan(s.f, s.plages)), [seule, version, s.f, s.ou]); // eslint-disable-line react-hooks/exhaustive-deps
  const lu = (n: number) => montrer(n, b?.fmt ?? (Number.isInteger(n) ? "#,##0" : "#,##0.00")).t;
  const finir = () => {
    if (!nom) return;
    const refus = refusNomFeuille(nom.t, cl.feuilles.filter((f) => f.id !== nom.id).map((f) => f.nom));
    if (refus) s.dire(refus);
    else s.renommerFeuille(nom.id, nom.t);
    setNom(null);
    prise.current?.focus();
  };
  const entrees = (id: string): Entree[] => {
    const f = s.a.feuille(id)!;
    const i = cl.feuilles.indexOf(f);
    return [
      { libelle: "Renommer", icone: "fr-icon-edit-line", touche: "double-clic", action: () => setNom({ id, t: f.nom }) },
      { libelle: "Dupliquer", icone: "fr-icon-article-line", action: () => s.ajouterFeuille(id) },
      { libelle: "Déplacer à gauche", icone: "fr-icon-arrow-left-line", inactive: i === 0, action: () => s.deplacerFeuille(id, i - 1) },
      { libelle: "Déplacer à droite", icone: "fr-icon-arrow-right-line", inactive: i === cl.feuilles.length - 1, action: () => s.deplacerFeuille(id, i + 1) },
      { libelle: "Masquer", icone: "fr-icon-eye-off-line", inactive: visibles.length < 2, action: () => s.montrerFeuille(id, false) },
      ...(cachees.length ? [null, { titre: "Réafficher" } as Entree, ...cachees.map((x): Entree => ({ libelle: x.nom, icone: "fr-icon-eye-line", action: () => s.montrerFeuille(x.id, true) }))] : []),
      null,
      { titre: "Couleur de l'onglet" },
      ...TEINTES.map(([n, c]): Entree => ({ libelle: n, visuel: <i className="onglet-feuille__teinte" style={{ background: `#${c}` }} />, coche: f.onglet === c ? true : undefined, action: () => s.faire([{ o: "prop", f: id, v: { onglet: f.onglet === c ? null : c } }], "Couleur d'onglet") })),
      null,
      { libelle: "Supprimer la feuille", icone: "fr-icon-delete-bin-line", danger: true, inactive: visibles.length < 2, action: () => s.supprimerFeuille(id) },
    ];
  };
  return (
    <div className="pied-tableur">
      <div className="onglets-feuilles">
        {!s.lectureSeule && <button type="button" className="ruban__bouton fr-icon-add-line fr-icon--sm" title="Ajouter une feuille" aria-label="Ajouter une feuille" onClick={() => { if (s.valider()) s.ajouterFeuille(); prise.current?.focus(); }} />}
        <button type="button" className="ruban__bouton fr-icon-menu-fill fr-icon--sm" title="Toutes les feuilles" aria-label="Toutes les feuilles" aria-haspopup="menu" onClick={(e) => setListe(liste ? null : e.currentTarget)} />
        <div className="onglets-feuilles__rail" role="tablist" aria-label="Feuilles" ref={rail}>
          {visibles.map((f) => (
            nom?.id === f.id ? (
              <input key={f.id} className="onglet-feuille onglet-feuille--saisie" autoFocus aria-label="Nom de la feuille" maxLength={31} size={Math.max(6, nom.t.length)} value={nom.t} onFocus={(e) => e.currentTarget.select()} onChange={(e) => setNom({ id: f.id, t: e.target.value })} onBlur={finir}
                onKeyDown={(e) => { if (e.key === "Enter") finir(); if (e.key === "Escape") { setNom(null); prise.current?.focus(); } }} />
            ) : (
              <button key={f.id} type="button" role="tab" aria-selected={f.id === s.feuille} tabIndex={f.id === s.feuille ? 0 : -1} data-feuille={f.id}
                className={`onglet-feuille${f.id === s.feuille ? " est-actif" : ""}${tire?.id === f.id ? " est-tire" : ""}`} style={f.onglet ? { boxShadow: `inset 0 -3px 0 #${f.onglet}` } : undefined}
                onMouseDown={(e) => s.saisie && s.pointable && e.preventDefault()}
                onClick={() => {
                  // En pleine formule, on change de feuille pour y pointer une plage, sans quitter la saisie.
                  if (s.saisie && !s.saisie.texte.startsWith("=") && !s.valider()) return;
                  s.aller(f.id);
                  if (!s.saisie) prise.current?.focus();
                }}
                onDoubleClick={() => !s.lectureSeule && !s.saisie && setNom({ id: f.id, t: f.nom })}
                onContextMenu={(e) => { e.preventDefault(); if (!s.lectureSeule && s.valider()) { s.aller(f.id); setMenu({ id: f.id, ancre: e.currentTarget }); } }}
                onKeyDown={(e) => {
                  const i = visibles.indexOf(f) + (e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0);
                  if ((e.key === "ArrowRight" || e.key === "ArrowLeft") && visibles[i]) { s.aller(visibles[i].id); window.setTimeout(() => rail.current?.querySelector<HTMLElement>(".est-actif")?.focus()); }
                }}
                draggable={!s.lectureSeule} onDragStart={(e) => { e.dataTransfer.effectAllowed = "move"; setTire({ id: f.id, rang: cl.feuilles.indexOf(f) }); }}
                onDragOver={(e) => tire && e.preventDefault()} onDrop={(e) => { e.preventDefault(); if (tire && tire.id !== f.id) s.deplacerFeuille(tire.id, cl.feuilles.indexOf(f)); setTire(null); }} onDragEnd={() => setTire(null)}
              >
                {f.nom}
                {f.id === s.feuille && !s.lectureSeule && <span className="onglet-feuille__plus fr-icon-arrow-down-s-line" title="Renommer, dupliquer, supprimer…" onClick={(e) => { e.stopPropagation(); if (s.valider()) setMenu({ id: f.id, ancre: e.currentTarget.parentElement! }); }} />}
              </button>
            )
          ))}
        </div>
      </div>
      <div className="bilan-tableur" aria-live="polite">
        {b && b.nombres > 1 && <>
          <span>Somme <strong>{lu(b.somme)}</strong></span>
          <span>Moyenne <strong>{montrer(b.somme / b.nombres, b.fmt && b.fmt !== "0" && b.fmt !== "#,##0" ? b.fmt : "#,##0.##").t.replace(/,$/, "")}</strong></span>
          <span className="bilan-tableur__large">Min <strong>{lu(b.min)}</strong></span>
          <span className="bilan-tableur__large">Max <strong>{lu(b.max)}</strong></span>
        </>}
        {b && b.remplies > 0 && <span>{b.remplies} {b.remplies > 1 ? "cases remplies" : "case remplie"}{b.erreurs > 0 && `, dont ${b.erreurs} en erreur`}</span>}
      </div>
      {plein.oui && plein.etat}
      <div className="zoom-tableur">
        <button type="button" className="ruban__bouton fr-icon-printer-line fr-icon--sm" title="Imprimer (Ctrl P)" aria-label="Imprimer" onClick={onImprimer} />
        <button type="button" className={`ruban__bouton ${plein.oui ? "fr-icon-close-line" : "fr-icon-fullscreen-line"} fr-icon--sm`} title={plein.oui ? "Quitter le plein écran" : "Plein écran : la feuille seule"} aria-label={plein.oui ? "Quitter le plein écran" : "Plein écran"} aria-pressed={plein.oui} onClick={() => { plein.basculer(); prise.current?.focus(); }}>{plein.oui && <span className="pied-tableur__quitter">Quitter</span>}</button>
        <button type="button" className="ruban__bouton fr-icon-subtract-line fr-icon--sm" title="Réduire" aria-label="Réduire l'affichage" disabled={zoom <= 0.5} onClick={() => onZoom(Math.max(0.5, Math.round(zoom * 10 - 1) / 10))} />
        <button type="button" className="ruban__bouton ruban__bouton--texte" title="Revenir à 100 %" onClick={() => onZoom(1)}>{Math.round(zoom * 100)} %</button>
        <button type="button" className="ruban__bouton fr-icon-add-line fr-icon--sm" title="Agrandir" aria-label="Agrandir l'affichage" disabled={zoom >= 2} onClick={() => onZoom(Math.min(2, Math.round(zoom * 10 + 1) / 10))} />
      </div>
      {menu && s.a.feuille(menu.id) && <MenuTableur ancre={menu.ancre} titre="Feuille" entrees={entrees(menu.id)} onFermer={() => { setMenu(null); if (!nom) prise.current?.focus(); }} />}
      {liste && <MenuTableur ancre={liste} titre="Toutes les feuilles" onFermer={() => { setListe(null); prise.current?.focus(); }}
        entrees={[...visibles.map((f): Entree => ({ libelle: f.nom, coche: f.id === s.feuille ? true : undefined, action: () => s.aller(f.id) })), ...(cachees.length ? [null, { titre: "Masquées" } as Entree, ...cachees.map((f): Entree => ({ libelle: f.nom, icone: "fr-icon-eye-off-line", inactive: s.lectureSeule, action: () => s.montrerFeuille(f.id, true) }))] : [])]} />}
    </div>
  );
}
