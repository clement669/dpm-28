/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §TABLEUR-BULLES — Version 0.111.0 : les petites fenêtres accrochées à une case : le filtre d'une colonne, les
 * choix d'une liste déroulante, la note, et le tri sur plusieurs colonnes.
 */
import { FormEvent, useMemo, useState } from "react";
import { CONDITIONS, depuisCondition, GenreCondition, valeursDuFiltre, versCondition, zonesFiltre } from "../../lib/classeur/trierFiltrer";
import { totalDe, TOTAUX } from "../../lib/classeur/objetTableau";
import { aDesTitres, valeurDe } from "../../lib/classeur/parcourir";
import { montrer } from "../../lib/classeur/formats";
import { ecrirePlage, lettres } from "../../lib/classeur/refs";
import type { Session } from "../../lib/classeur/session";
import { BulleFlottante } from "../BulleFlottante";
import { Fenetre } from "../Fenetre";

const nu = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
/** Au-delà, la liste ne se lit plus : on cherche. */
const MONTREES = 300;

/** §TABLEUR-FILTRE — Trier la colonne, cocher les valeurs à garder, ou poser une condition. */
export function FiltreColonne({ s, c, tableau, ancre, onFermer }: { s: Session; c: number; tableau?: string; ancre: HTMLElement; onFermer: () => void }) {
  const f = s.f;
  const x = zonesFiltre(f).find((z) => z.tableau === tableau)!;
  const t = tableau === undefined ? undefined : f.tableaux.find((y) => y.nom === tableau);
  const rang = c - x.plage.c1;
  const avant = x.criteres.find((y) => y.c === rang);
  const { valeurs, vides } = useMemo(() => valeursDuFiltre(f, x, rang), []); // eslint-disable-line react-hooks/exhaustive-deps
  const parValeurs = Boolean(avant?.valeurs || avant?.vides !== undefined);
  const [gardees, setGardees] = useState(() => new Set(parValeurs ? avant!.valeurs : valeurs.map((v) => v.t)));
  const [avecVides, setAvecVides] = useState(parValeurs ? Boolean(avant!.vides) : true);
  const [mots, setMots] = useState("");
  const cond = avant?.conditions?.[0] && depuisCondition(avant.conditions[0]);
  const cond2 = avant?.conditions?.[1] && depuisCondition(avant.conditions[1]);
  const [genre, setGenre] = useState<GenreCondition | "">(cond ? cond.g : "");
  const [texte, setTexte] = useState(cond ? cond.t : "");
  const [genre2, setGenre2] = useState<GenreCondition | "">(cond2 ? cond2.g : "");
  const [texte2, setTexte2] = useState(cond2 ? cond2.t : "");
  const [et, setEt] = useState(avant?.et ?? true);
  const trouvees = valeurs.filter((v) => nu(v.t).includes(nu(mots.trim())));
  const toutes = trouvees.every((v) => gardees.has(v.t)) && (mots || !vides || avecVides);
  const poserFiltre = (y: Parameters<Session["filtrerColonne"]>[1]) => s.filtrerColonne(rang, y, tableau);
  const deplacer = (vers: number) => () => {
    onFermer();
    s.deplacerColonne(c, vers, x.plage.l1);
  };
  const cocher = (t: string, oui: boolean) => setGardees((g) => { const n = new Set(g); if (oui) n.add(t); else n.delete(t); return n; });

  const appliquer = (e: FormEvent) => {
    e.preventDefault();
    onFermer();
    if (genre && texte.trim()) return poserFiltre({ conditions: [versCondition(genre, texte.trim()), ...(genre2 && texte2.trim() ? [versCondition(genre2, texte2.trim())] : [])], ...(et && genre2 && texte2.trim() ? { et: true } : {}) });
    // Une recherche en cours : on garde ce qui est trouvé (et coché), rien d'autre.
    const vues = mots.trim() ? trouvees.filter((v) => gardees.has(v.t)) : valeurs.filter((v) => gardees.has(v.t));
    const garderVides = mots.trim() ? false : avecVides;
    if (vues.length === valeurs.length && (garderVides || !vides)) return poserFiltre(null);
    poserFiltre({ valeurs: vues.map((v) => v.t), vides: garderVides });
  };
  const trier = (sens: 1 | -1) => () => {
    onFermer();
    s.trierPlage(x.plage, true, [{ c, sens }]);
  };
  const rien = !genre && (mots.trim() ? !trouvees.some((v) => gardees.has(v.t)) : !gardees.size && !avecVides);
  return (
    <BulleFlottante ancre={ancre} titre={t ? t.colonnes[rang].nom.replace(/\s+/g, " ") : `Colonne ${lettres(c)}`} largeur={19} alignement="droite" onFermer={onFermer}>
      <form className="filtre-colonne" onSubmit={appliquer}>
        <div className="filtre-colonne__tri">
          <button type="button" className="ruban__bouton ruban__bouton--texte" onClick={trier(1)}><span className="fr-icon-sort-asc fr-icon--sm" aria-hidden="true" /> Croissant</button>
          <button type="button" className="ruban__bouton ruban__bouton--texte" onClick={trier(-1)}><span className="fr-icon-sort-desc fr-icon--sm" aria-hidden="true" /> Décroissant</button>
        </div>
        {t && !s.lectureSeule && (
          <div className="filtre-colonne__objet">
            <label>Total <select className="ruban__liste" aria-label="Total de la colonne" value={(t.totaux && totalDe(f, t, rang)) || ""} onChange={(e) => { onFermer(); s.totalColonne(t.nom, rang, e.target.value || null); }}>
              <option value="">Aucun</option>
              {TOTAUX.map(([g, n]) => <option key={g} value={g}>{n}</option>)}
              {t.totaux && totalDe(f, t, rang) === "autre" && <option value="autre" disabled>Une autre formule</option>}
            </select></label>
            <button type="button" className="ruban__bouton fr-icon-arrow-left-line fr-icon--sm" title="Déplacer la colonne à gauche" aria-label="Déplacer la colonne à gauche" disabled={c === t.plage.c1} onClick={deplacer(c - 1)} />
            <button type="button" className="ruban__bouton fr-icon-arrow-right-line fr-icon--sm" title="Déplacer la colonne à droite" aria-label="Déplacer la colonne à droite" disabled={c === t.plage.c2} onClick={deplacer(c + 1)} />
          </div>
        )}
        <input className="fr-input" type="search" aria-label="Chercher une valeur" placeholder="Chercher une valeur" value={mots} onChange={(e) => setMots(e.target.value)} />
        <div className="filtre-colonne__liste" role="group" aria-label="Valeurs à garder">
          <label><input type="checkbox" checked={Boolean(toutes)} onChange={(e) => { const oui = e.target.checked; setGardees((g) => { const n = new Set(g); trouvees.forEach((v) => (oui ? n.add(v.t) : n.delete(v.t))); return n; }); if (!mots) setAvecVides(oui); }} /> <em>{mots ? "Tout ce qui est trouvé" : "Tout"}</em></label>
          {trouvees.slice(0, MONTREES).map((v) => (
            <label key={v.t}><input type="checkbox" checked={gardees.has(v.t)} onChange={(e) => cocher(v.t, e.target.checked)} /> <span>{v.t}</span><small>{v.n}</small></label>
          ))}
          {!mots && vides > 0 && <label><input type="checkbox" checked={avecVides} onChange={(e) => setAvecVides(e.target.checked)} /> <em>Cases vides</em><small>{vides}</small></label>}
          {trouvees.length > MONTREES && <p className="texte-discret fr-text--xs fr-mb-0">{trouvees.length - MONTREES} autres valeurs : cherchez-les ci-dessus.</p>}
          {!trouvees.length && <p className="texte-discret fr-text--sm fr-mb-0">Aucune valeur ne correspond.</p>}
        </div>
        <details open={Boolean(cond)}>
          <summary>Ou une condition</summary>
          {([[genre, setGenre, texte, setTexte], [genre2, setGenre2, texte2, setTexte2]] as const).map(([g, sg, t, st], i) => (i === 0 || (genre && texte.trim())) && (
            <div key={i}>
              {i === 1 && <select className="ruban__liste" aria-label="Et, ou" value={et ? "et" : "ou"} onChange={(e) => setEt(e.target.value === "et")}><option value="et">et</option><option value="ou">ou</option></select>}
              <div className="filtre-colonne__condition">
                <select className="fr-select" aria-label="Condition" value={g} onChange={(e) => sg(e.target.value as GenreCondition | "")}>
                  <option value="">Aucune</option>
                  {CONDITIONS.map(([k, n]) => <option key={k} value={k}>{n}</option>)}
                </select>
                <input className="fr-input" aria-label="Valeur" disabled={!g} value={t} onChange={(e) => st(e.target.value)} />
              </div>
            </div>
          ))}
        </details>
        <div className="filtre-colonne__pied">
          <button type="submit" className="fr-btn fr-btn--sm" disabled={rien}>Filtrer</button>
          {avant && <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline" onClick={() => { onFermer(); poserFiltre(null); }}>Tout montrer</button>}
        </div>
      </form>
    </BulleFlottante>
  );
}

/** Les choix d'une liste déroulante. */
export function ChoixListe({ s, ancre, onFermer }: { s: Session; ancre: HTMLElement; onFermer: () => void }) {
  const choix = useMemo(() => s.choix ?? [], []); // eslint-disable-line react-hooks/exhaustive-deps
  const [mots, setMots] = useState("");
  const [rang, setRang] = useState(() => Math.max(0, choix.indexOf(s.texteBarre)));
  const vus = choix.filter((x) => nu(x).includes(nu(mots.trim())));
  const prendre = (t: string) => {
    onFermer();
    s.ecrire(t);
  };
  return (
    <BulleFlottante ancre={ancre} titre="Choisir" largeur={16} alignement="droite" onFermer={onFermer}>
      <div className="choix-liste" onKeyDown={(e) => {
        if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); if (vus.length) setRang((rang + (e.key === "ArrowDown" ? 1 : vus.length - 1)) % vus.length); }
        if (e.key === "Enter" && vus[rang] !== undefined) { e.preventDefault(); prendre(vus[rang]); }
      }}>
        <input className="fr-input" autoFocus aria-label="Chercher un choix" placeholder="Chercher ou choisir" value={mots} onChange={(e) => { setMots(e.target.value); setRang(0); }} />
        <ul role="listbox" aria-label="Choix">
          {vus.slice(0, MONTREES).map((x, i) => <li key={x} role="option" aria-selected={i === rang} ref={i === rang ? (e) => { e?.scrollIntoView({ block: "nearest" }); } : undefined} className={i === rang ? "est-choisi" : undefined} onMouseEnter={() => setRang(i)} onClick={() => prendre(x)}>{x}</li>)}
          {!vus.length && <li className="texte-discret">Aucun choix ne correspond.</li>}
        </ul>
      </div>
    </BulleFlottante>
  );
}

export function NoteCase({ s, ancre, nom, onFermer }: { s: Session; ancre: HTMLElement; nom: string; onFermer: () => void }) {
  const note = s.active?.note;
  const [t, setT] = useState(note?.t ?? "");
  const finir = () => {
    onFermer();
    if (t.trim() !== (note?.t ?? "")) s.noter(t, nom);
  };
  return (
    <BulleFlottante ancre={ancre} titre={note?.par ? `Note de ${note.par}` : "Note"} largeur={18} onFermer={finir}>
      {s.lectureSeule ? <p className="fr-mb-0" style={{ whiteSpace: "pre-wrap" }}>{note?.t || "Aucune note."}</p> : (
        <div className="note-case">
          <textarea className="fr-input" autoFocus rows={4} aria-label="Texte de la note" value={t} onChange={(e) => setT(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); finir(); } }} />
          <div className="filtre-colonne__pied">
            <button type="button" className="fr-btn fr-btn--sm" onClick={finir}>Enregistrer</button>
            {note && <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline" onClick={() => { onFermer(); s.noter("", nom); }}>Retirer</button>}
          </div>
        </div>
      )}
    </BulleFlottante>
  );
}

/** §TABLEUR-TRI — Trier sur plusieurs colonnes, dans l'ordre qu'on veut. */
export function FenetreTri({ s, onFermer }: { s: Session; onFermer: () => void }) {
  const f = s.f;
  const zone = useMemo(() => s.filtreIci, []); // eslint-disable-line react-hooks/exhaustive-deps
  const p = useMemo(() => zone?.plage ?? s.tableau(), []); // eslint-disable-line react-hooks/exhaustive-deps
  const [titres, setTitres] = useState(() => Boolean(zone) || aDesTitres(f, p));
  const [cles, setCles] = useState<{ c: number; sens: 1 | -1 }[]>([{ c: Math.min(p.c2, Math.max(p.c1, s.ancre.c)), sens: 1 }]);
  const cols = Array.from({ length: p.c2 - p.c1 + 1 }, (_, i) => p.c1 + i);
  const nom = (c: number) => (titres && montrer(valeurDe(f, p.l1, c)).t.replace(/\s+/g, " ").slice(0, 50)) || `Colonne ${lettres(c)}`;
  const libre = cols.find((c) => !cles.some((k) => k.c === c));
  return (
    <Fenetre titre="Trier" onFermer={onFermer}>
      <form className="fenetre-tri" onSubmit={(e) => { e.preventDefault(); onFermer(); s.trierPlage(p, titres, cles); }}>
        <p className="texte-discret fr-text--sm">Tableau {ecrirePlage(p)}. Les lignes entières se déplacent, avec leurs formules et leurs couleurs.</p>
        {cles.map((k, i) => (
          <div key={i} className="fenetre-tri__cle">
            <span>{i ? "puis par" : "Trier par"}</span>
            <select className="fr-select" aria-label="Colonne" value={k.c} onChange={(e) => setCles(cles.map((x, j) => (j === i ? { ...x, c: Number(e.target.value) } : x)))}>
              {cols.filter((c) => c === k.c || !cles.some((x) => x.c === c)).map((c) => <option key={c} value={c}>{nom(c)}</option>)}
            </select>
            <select className="fr-select" aria-label="Sens" value={k.sens} onChange={(e) => setCles(cles.map((x, j) => (j === i ? { ...x, sens: Number(e.target.value) as 1 | -1 } : x)))}>
              <option value={1}>croissant (A à Z, 0 à 9)</option>
              <option value={-1}>décroissant</option>
            </select>
            <button type="button" className="ruban__bouton fr-icon-close-line fr-icon--sm" title="Retirer" aria-label="Retirer cette colonne du tri" disabled={cles.length === 1} onClick={() => setCles(cles.filter((_, j) => j !== i))} />
          </div>
        ))}
        {libre !== undefined && <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline fr-icon-add-line fr-btn--icon-left" onClick={() => setCles([...cles, { c: libre, sens: 1 }])}>Ajouter une colonne</button>}
        <div className="fr-checkbox-group fr-checkbox-group--sm fr-my-2w">
          <input type="checkbox" id="tri-titres" checked={titres} onChange={(e) => setTitres(e.target.checked)} />
          <label className="fr-label" htmlFor="tri-titres">La première ligne contient les titres : elle reste en haut</label>
        </div>
        <button type="submit" className="fr-btn">Trier</button>
      </form>
    </Fenetre>
  );
}
