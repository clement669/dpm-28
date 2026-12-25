/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §TABLEUR-TABLEAU — Version 0.114.0 : les réglages du tableau où l'on est : son nom, ses couleurs, sa ligne de
 * total, ses filtres (§CLASSEUR-OBJET-TABLEAU).
 */
import { useState } from "react";
import { allureDuStyle, STYLES_TABLEAU } from "../../lib/classeur/objetTableau";
import { valeurDe } from "../../lib/classeur/parcourir";
import { corps } from "../../lib/classeur/tableaux";
import type { Session } from "../../lib/classeur/session";
import { BulleFlottante } from "../BulleFlottante";

export function BulleTableau({ s, ancre, onFermer }: { s: Session; ancre: HTMLElement; onFermer: () => void }) {
  const t = s.objet;
  const [nom, setNom] = useState(t?.nom ?? "");
  if (!t) return null;
  // Un exemple qui marche tel quel : la somme d'une colonne de nombres, sinon un compte.
  const chiffree = t.colonnes.findIndex((_, i) => typeof valeurDe(s.f, corps(t).l1, t.plage.c1 + i) === "number");
  const exemple = `=${chiffree < 0 ? "NBVAL" : "SOMME"}(${t.nom}[${t.colonnes[Math.max(0, chiffree)].nom.replace(/\s+/g, " ")}])`;
  const nommer = () => {
    s.renommerTableau(nom);
    setNom(s.objet?.nom ?? nom);
  };
  const reglage = (libelle: string, oui: boolean, action: () => void) => (
    <label><input type="checkbox" checked={oui} onChange={action} /> <span>{libelle}</span></label>
  );
  return (
    <BulleFlottante ancre={ancre} titre="Tableau" largeur={19} onFermer={onFermer}>
      <div className="bulle-tableau">
        <form onSubmit={(e) => { e.preventDefault(); nommer(); }}>
          <label className="fr-label" htmlFor="nom-tableau">Nom, pour les formules</label>
          <input id="nom-tableau" className="fr-input" value={nom} onChange={(e) => setNom(e.target.value)} onBlur={nommer} />
          <p className="texte-discret fr-text--xs">Par exemple : {exemple}</p>
        </form>
        <div className="bulle-tableau__styles" role="radiogroup" aria-label="Couleurs du tableau">
          {STYLES_TABLEAU.map((x) => {
            const a = allureDuStyle(x.nom)!;
            return (
              <button key={x.nom} type="button" role="radio" aria-checked={t.style === x.nom} title={x.titre} aria-label={x.titre} onClick={() => s.styliser(x.nom, Boolean(a.bande))}>
                <i style={{ background: `#${a.titres.fond}` }} />
                {[0, 1, 2].map((i) => <i key={i} style={{ background: a.bande && i % 2 === 0 ? `#${a.bande.fond}` : "#fff", borderBottom: a.ligne && `1px solid #${a.ligne.c}` }} />)}
              </button>
            );
          })}
          <button type="button" role="radio" aria-checked={!t.style} title="Sans couleurs" aria-label="Sans couleurs" onClick={() => s.styliser(undefined, false)}><i /><i /><i /><i /></button>
        </div>
        <div className="bulle-tableau__choix">
          {reglage("Ligne de total", t.totaux, () => s.totaliser())}
          {reglage("Boutons de tri et de filtre", Boolean(t.filtre), () => s.basculerFiltre())}
          {allureDuStyle(t.style)?.bande && reglage("Une ligne sur deux en couleur", Boolean(t.lignesAlternees), () => s.reglerTableau({ lignesAlternees: !t.lignesAlternees }, "Lignes alternées"))}
          {reglage("Première colonne en gras", Boolean(t.premiere), () => s.reglerTableau({ premiere: !t.premiere }, "Première colonne en gras"))}
        </div>
        <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline" title="Les valeurs, les formules et les couleurs restent" onClick={() => { onFermer(); s.defaireTableau(); }}>Redevenir une plage ordinaire</button>
      </div>
    </BulleFlottante>
  );
}
