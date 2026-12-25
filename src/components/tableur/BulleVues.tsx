/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §TABLEUR-VUES — Version 0.120.0 : passer d'une vue enregistrée à l'autre, et garder celle qu'on a sous les yeux
 * (§CLASSEUR-VUES).
 */
import { useState } from "react";
import type { Session } from "../../lib/classeur/session";
import { BulleFlottante } from "../BulleFlottante";

export function BulleVues({ s, ancre, onFermer }: { s: Session; ancre: HTMLElement; onFermer: () => void }) {
  const [nom, setNom] = useState("");
  const [renomme, setRenomme] = useState<string | null>(null);
  const vues = s.f.vues ?? [];
  const active = s.vueActive;
  const choix = (cle: string, libelle: string, oui: boolean, action: () => void) => (
    <button type="button" className="bulle-vues__choix" aria-pressed={oui} onClick={action}>
      <span className={`${oui ? "fr-icon-check-line" : cle === "tout" ? "fr-icon-layout-grid-line" : "fr-icon-eye-line"} fr-icon--sm`} aria-hidden="true" />
      <span>{libelle}</span>
    </button>
  );
  const nommer = (id: string, n: string) => {
    s.renommerVue(id, n);
    setRenomme(null);
  };
  return (
    <BulleFlottante ancre={ancre} titre="Vues de la feuille" largeur={20} onFermer={onFermer}>
      <div className="bulle-vues">
        <ul>
          <li>{choix("tout", "Toute la feuille", active === "tout", () => { s.montrerVue(null); onFermer(); })}</li>
          {vues.map((v) => {
            const ici = active !== null && active !== "tout" && active.id === v.id;
            return (
              <li key={v.id}>
                {renomme === v.id
                  ? <input className="fr-input" autoFocus defaultValue={v.nom} maxLength={60} aria-label="Nouveau nom de la vue" onFocus={(e) => e.target.select()} onBlur={(e) => nommer(v.id, e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") nommer(v.id, e.currentTarget.value); else if (e.key === "Escape") { e.stopPropagation(); setRenomme(null); } }} />
                  : choix(v.id, v.nom, ici, () => { s.montrerVue(v); onFermer(); })}
                {renomme !== v.id && <>
                  {active === null && <button type="button" className="fr-icon-refresh-line fr-icon--sm" title="Remplacer par ce qui est affiché" aria-label={`Remplacer « ${v.nom} » par ce qui est affiché`} onClick={() => s.enregistrerVue(v.nom)} />}
                  <button type="button" className="fr-icon-edit-line fr-icon--sm" title="Renommer" aria-label={`Renommer « ${v.nom} »`} onClick={() => setRenomme(v.id)} />
                  <button type="button" className="fr-icon-delete-bin-line fr-icon--sm" title="Retirer cette vue (la feuille ne change pas)" aria-label={`Retirer « ${v.nom} »`} onClick={() => s.retirerVue(v.id)} />
                </>}
              </li>
            );
          })}
        </ul>
        {active === null
          ? (
            <form onSubmit={(e) => { e.preventDefault(); if (!nom.trim()) return; s.enregistrerVue(nom); setNom(""); }}>
              <label className="fr-label" htmlFor="nom-vue">Garder ce que je vois sous le nom</label>
              <div>
                <input id="nom-vue" className="fr-input" value={nom} maxLength={60} placeholder="Ex. : Maternelles de Dreux" onChange={(e) => setNom(e.target.value)} />
                <button type="submit" className="fr-btn fr-btn--sm" disabled={!nom.trim()}>Garder</button>
              </div>
            </form>
          )
          : !vues.length && <p>Filtrez, masquez des colonnes ou repliez des rabats, puis revenez ici : vous pourrez garder cette présentation sous un nom.</p>}
        <p className="texte-discret fr-text--xs">Choisir une vue filtre la feuille pour tous ceux qui l'ont ouverte. Rien n'est effacé.</p>
      </div>
    </BulleFlottante>
  );
}
