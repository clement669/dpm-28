/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §TABLEUR-ECOLES — Version 0.115.0 : l'annuaire à droite de la grille : une liste d'établissements selon des
 * critères, des colonnes à compléter d'après les UAI, ou une seule école dont on prend les données d'un clic ; et
 * l'aperçu d'une école quand la souris s'arrête sur son UAI. Les règles sont dans §CLASSEUR-ECOLES.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { useMagasin } from "../../donnees/magasin";
import { Categorie, CATEGORIES, Fiche, rechercher } from "../../lib/annuaire";
import { UAI } from "../../lib/annuaireOutils";
import { ChampEcole, champEcole, champsPour, choisirEcoles, cleDe, comparer, COMPARAISONS, Comparaison, Critere, critereActif, direSource, reconnaitre, reunir, sansValeur, Savoir, valeursPossibles } from "../../lib/classeur/ecoles";
import { valeurDe } from "../../lib/classeur/parcourir";
import { adresse } from "../../lib/classeur/refs";
import type { Session } from "../../lib/classeur/session";
import { AttenteAnnuaire, useAnnuaireOutils } from "../../outils/annuaire";
import { VoletTableur } from "./Volets";
import type { PriseGrille } from "./Grille";

function useSavoir(): { savoir: Savoir; chargement: boolean } {
  const { fiches, zones, chargement } = useAnnuaireOutils();
  const m = useMagasin();
  return { savoir: useMemo(() => reunir(fiches, m.constats, zones), [fiches, zones, m.constats]), chargement };
}
const nombre = (n: number, un: string, plusieurs = `${un}s`) => `${n.toLocaleString("fr-FR")} ${n > 1 ? plusieurs : un}`;
const dire = (v: string | number | null) => (typeof v === "number" ? v.toLocaleString("fr-FR", { maximumFractionDigits: 2 }) : (v ?? ""));
const NOMS: Record<Categorie, [string, string]> = { ecole: ["école", "écoles"], college: ["collège", "collèges"], lycee: ["lycée", "lycées"], autre: ["service", "services"], mairie: ["mairie", "mairies"] };
const GROUPES: ChampEcole["groupe"][] = ["Établissement", "Effectifs", "Contexte", "Mairie"];
const DEPART: Record<Categorie, string[]> = {
  ecole: ["uai", "nom", "commune", "effTotal", "clTotal"], college: ["uai", "nom", "commune"], lycee: ["uai", "nom", "commune"], autre: ["uai", "nom", "commune"], mairie: ["codeCommune", "nom", "responsable", "telephone", "courriel"],
};
/** Les critères de départ, déjà en place : on n'a plus qu'à les remplir. */
const PREMIERS: Critere[] = [{ champ: "commune", op: "est", valeur: "" }, { champ: "circonscription", op: "est", valeur: "" }];

function LigneCritere({ x, rang, categorie, savoir, onChange, onRetirer }: { x: Critere; rang: number; categorie: Categorie; savoir: Savoir; onChange: (x: Critere) => void; onRetirer: () => void }) {
  const c = champEcole(x.champ)!;
  const valeurs = useMemo(() => valeursPossibles(savoir, categorie, x.champ), [savoir, categorie, x.champ]);
  const liste = `critere-${rang}-valeurs`;
  return (
    <li className="critere-ecole">
      <select className="fr-select" aria-label="Critère" value={x.champ} onChange={(e) => onChange({ champ: e.target.value, op: champEcole(e.target.value)!.nombre ? "plus" : "est", valeur: "" })}>
        {GROUPES.map((g) => ((l) => l.length > 0 && <optgroup key={g} label={g}>{l.map((y) => <option key={y.id} value={y.id}>{y.libelle}</option>)}</optgroup>)(champsPour(categorie).filter((y) => y.groupe === g)))}
      </select>
      <button type="button" className="ruban__bouton fr-icon-close-line fr-icon--sm" title="Retirer ce critère" aria-label={`Retirer le critère ${c.libelle}`} onClick={onRetirer} />
      <div>
        <select className="fr-select" aria-label="Comparaison" value={x.op} onChange={(e) => onChange({ ...x, op: e.target.value as Comparaison })}>
          {COMPARAISONS.filter((y) => y.pour === "tous" || (y.pour === "nombre") === Boolean(c.nombre)).map((y) => <option key={y.id} value={y.id}>{y.libelle}</option>)}
        </select>
        {!sansValeur(x.op) && (valeurs.length > 0 && valeurs.length <= 30 && x.op === "est"
          ? <select className="fr-select" aria-label={c.libelle} value={x.valeur} onChange={(e) => onChange({ ...x, valeur: e.target.value })}><option value="">Peu importe</option>{valeurs.map((v) => <option key={v}>{v}</option>)}</select>
          : <><input className="fr-input" aria-label={c.libelle} inputMode={c.nombre ? "decimal" : undefined} placeholder={c.nombre ? "Un nombre" : "Peu importe"} list={valeurs.length ? liste : undefined} value={x.valeur} onChange={(e) => onChange({ ...x, valeur: e.target.value })} />{valeurs.length > 0 && <datalist id={liste}>{valeurs.slice(0, 1000).map((v) => <option key={v} value={v} />)}</datalist>}</>)}
      </div>
    </li>
  );
}

/** Les données à cocher, par groupe. */
function ChoixChamps({ categorie, champs, exclus = [], ouverts, onChange }: { categorie: Categorie; champs: string[]; exclus?: string[]; ouverts: boolean; onChange: (x: string[]) => void }) {
  return (
    <div className="choix-champs">
      {GROUPES.map((g) => {
        const l = champsPour(categorie).filter((c) => c.groupe === g && !exclus.includes(c.id));
        const n = l.filter((c) => champs.includes(c.id)).length;
        return l.length > 0 && (
          <details key={g} open={(ouverts && g === "Établissement") || undefined}>
            <summary>{g}{n > 0 && <span className="choix-champs__nombre">{n}</span>}</summary>
            {l.map((c) => (
              <label key={c.id}><input type="checkbox" checked={champs.includes(c.id)} onChange={(e) => onChange(e.target.checked ? champsPour(categorie).map((y) => y.id).filter((id) => id === c.id || champs.includes(id)) : champs.filter((y) => y !== c.id))} /> <span>{c.libelle}</span></label>
            ))}
          </details>
        );
      })}
    </div>
  );
}

function UneListe({ s, savoir }: { s: Session; savoir: Savoir }) {
  const [categorie, setCategorie] = useState<Categorie>("ecole");
  const [criteres, setCriteres] = useState(PREMIERS);
  const [champs, setChamps] = useState(DEPART.ecole);
  const src = { categorie, criteres };
  const trouvees = useMemo(() => choisirEcoles(savoir, src), [savoir, categorie, criteres]); // eslint-disable-line react-hooks/exhaustive-deps
  const changer = (c: Categorie) => {
    setCategorie(c);
    setChamps(DEPART[c]);
    setCriteres(criteres.filter((x) => champsPour(c).some((y) => y.id === x.champ)));
  };
  const { l, c } = s.ancre;
  const obstacle = trouvees.length && champs.length ? s.occupe({ l1: l, c1: c, l2: l + trouvees.length, c2: c + champs.length - 1 }) : "";
  const pret = trouvees.length > 0 && champs.length > 0;
  const poser = (ailleurs: boolean) => () => s.insererEcoles(trouvees, champs, src, savoir, ailleurs);
  return (
    <>
      <select className="fr-select" aria-label="Quels établissements ?" value={categorie} onChange={(e) => changer(e.target.value as Categorie)}>
        {CATEGORIES.map((x) => <option key={x.id} value={x.id}>{x.libelle}</option>)}
      </select>
      <h3>Critères</h3>
      <ul className="criteres-ecole">
        {criteres.map((x, i) => <LigneCritere key={i} x={x} rang={i} categorie={categorie} savoir={savoir} onChange={(y) => setCriteres(criteres.map((z, j) => (j === i ? y : z)))} onRetirer={() => setCriteres(criteres.filter((_, j) => j !== i))} />)}
      </ul>
      <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline fr-btn--icon-left fr-icon-add-line" onClick={() => setCriteres([...criteres, categorie === "ecole" && savoir.rentree ? { champ: "effTotal", op: "plus", valeur: "" } : { champ: "nature", op: "est", valeur: "" }])}>Ajouter un critère</button>
      <h3>Colonnes</h3>
      <ChoixChamps categorie={categorie} champs={champs} ouverts={false} onChange={setChamps} />
      {!champs.includes(cleDe(categorie)) && <p className="fr-text--xs texte-discret">Gardez la colonne « {champEcole(cleDe(categorie))!.libelle} » pour pouvoir actualiser le tableau plus tard.</p>}
      <div className="volet-ecoles__pied">
        <p role="status"><strong>{nombre(trouvees.length, ...NOMS[categorie])}</strong>{trouvees.length > 0 && ` : ${trouvees.slice(0, 2).map((x) => x.nom).join(", ")}${trouvees.length > 2 ? "…" : ""}`}</p>
        <button type="button" className="fr-btn fr-btn--sm" disabled={!pret || Boolean(obstacle)} onClick={poser(false)}>Insérer en {adresse(l, c)}</button>
        <button type="button" className={`fr-btn fr-btn--sm${obstacle ? "" : " fr-btn--tertiary"}`} disabled={!pret} onClick={poser(true)}>Sur une nouvelle feuille</button>
        {pret && obstacle && <p className="fr-text--xs texte-discret">Impossible en {adresse(l, c)} : {obstacle}.</p>}
      </div>
    </>
  );
}

function Completer({ s, savoir, version }: { s: Session; savoir: Savoir; version: number }) {
  const [champs, setChamps] = useState<string[]>([]);
  const a = useMemo(() => reconnaitre(s.f, s.ancre.l, s.ancre.c, savoir), [savoir, version]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!a) return <p className="fr-text--sm texte-discret">Placez-vous dans un tableau qui contient des UAI, ou une colonne « École » et une colonne « Commune ».</p>;
  const n = a.fiches.filter(Boolean).length;
  const genre = a.fiches.find(Boolean)!.categorie;
  const poser = () => {
    s.completerEcoles(champs, savoir);
    setChamps([]);
  };
  return (
    <>
      <p className="fr-text--sm fr-mb-1w" role="status">
        <strong>{nombre(n, "établissement reconnu", "établissements reconnus")}</strong>
        {a.uai < 0 ? " par le nom : vérifiez-les, deux écoles peuvent se ressembler." : a.parNom ? `, dont ${a.parNom} par le nom.` : " par leur UAI."}
        {a.inconnues > 0 && ` ${nombre(a.inconnues, "ligne reste sans réponse", "lignes restent sans réponse")}.`}
      </p>
      <ChoixChamps categorie={genre} champs={champs} exclus={a.uai >= 0 ? ["uai"] : []} ouverts onChange={setChamps} />
      <div className="volet-ecoles__pied">
        <button type="button" className="fr-btn fr-btn--sm" disabled={!champs.length} onClick={poser}>{champs.length ? `Ajouter ${nombre(champs.length, "colonne")} à droite` : "Cochez ce qu'il faut ajouter"}</button>
      </div>
    </>
  );
}

function UneEcole({ s, savoir, prise }: { s: Session; savoir: Savoir; prise: React.RefObject<PriseGrille | null> }) {
  const active = valeurDe(s.f, s.ancre.l, s.ancre.c);
  const deLaCase = typeof active === "string" && UAI.test(active.trim()) ? savoir.uai.get(active.trim().toUpperCase()) : undefined;
  const [mots, setMots] = useState("");
  const [choisie, setChoisie] = useState<Fiche | undefined>(deLaCase);
  const trouvees = useMemo(() => (mots.trim() ? rechercher(savoir.fiches, mots).slice(0, 12) : []), [mots, savoir]);
  const f = choisie;
  const ecrire = (v: string | number) => {
    const { l, c } = s.ancre;
    s.faire([{ o: "cel", f: s.feuille, d: [[l, c, { v }]] }], `Saisie en ${adresse(l, c)}`);
    s.choisir({ l, c: c + 1 });
    prise.current?.montrer(l, c + 1);
  };
  return (
    <>
      <input className="fr-input" type="search" autoFocus aria-label="Chercher un établissement" placeholder="Nom, commune ou UAI" value={mots} onChange={(e) => { setMots(e.target.value); setChoisie(undefined); }} />
      {!f && (
        <ul className="liste-fonctions fr-mt-1w">
          {trouvees.map((x) => <li key={x.cle}><button type="button" onClick={() => setChoisie(x)}><strong>{x.nom}</strong><span>{[x.commune, x.uai].filter(Boolean).join(" · ")}</span></button></li>)}
          {mots.trim() && !trouvees.length && <li className="texte-discret fr-text--sm">Aucun établissement ne correspond.</li>}
        </ul>
      )}
      {!f && deLaCase && !mots && <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary fr-mt-1w" onClick={() => setChoisie(deLaCase)}>{deLaCase.nom}</button>}
      {f && (
        <>
          <h3>{f.nom}</h3>
          <p className="fr-text--xs texte-discret fr-mb-1w">Cliquez sur une donnée : elle s'écrit en {adresse(s.ancre.l, s.ancre.c)}, et la case suivante est prête.</p>
          <ul className="donnees-ecole">
            {champsPour(f.categorie).map((c) => ((v) => v !== null && v !== "" && <li key={c.id}><button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => ecrire(v)}><span>{c.libelle}</span><strong>{dire(v)}</strong></button></li>)(c.valeur(f, savoir)))}
          </ul>
        </>
      )}
    </>
  );
}

/** §TABLEUR-ECOLES-ACTUALISER — Ce que l'annuaire dit de neuf sur le tableau où l'on est. */
function Actualiser({ s, savoir, version }: { s: Session; savoir: Savoir; version: number }) {
  const [ajouter, setAjouter] = useState(true);
  const t = s.objet;
  const r = useMemo(() => (t ? comparer(s.f, t, savoir) : null), [savoir, version]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!t || !r) return null;
  const n = r.neuves.length;
  const criteres = t.source ? direSource(t.source) : "";
  return (
    <section className="actualiser-ecoles" aria-label={`Tableau ${t.nom}`}>
      <h3>« {t.nom} » vient de l'annuaire</h3>
      {criteres && <p className="fr-text--xs texte-discret">{criteres}</p>}
      <p>{r.d.length ? `${nombre(r.d.length, "case diffère", "cases diffèrent")} de l'annuaire.` : "Ses valeurs sont à jour."}{r.sorties > 0 && ` ${nombre(r.sorties, "ligne ne répond", "lignes ne répondent")} plus aux critères : ${r.sorties > 1 ? "elles restent" : "elle reste"} dans le tableau.`}</p>
      {n > 0 && <label><input type="checkbox" checked={ajouter} onChange={(e) => setAjouter(e.target.checked)} /> <span>Ajouter {nombre(n, "établissement qui y répond aussi", "établissements qui y répondent aussi")}</span></label>}
      {(r.d.length > 0 || n > 0) && <button type="button" className="fr-btn fr-btn--sm fr-btn--icon-left fr-icon-refresh-line" disabled={!r.d.length && !ajouter} title="Les valeurs retapées à la main dans ces colonnes redeviennent celles de l'annuaire" onClick={() => s.actualiserEcoles(savoir, ajouter)}>Actualiser</button>}
    </section>
  );
}

const ONGLETS = [["liste", "Une liste"], ["completer", "Compléter"], ["une", "Une école"]] as const;
export type OngletEcoles = (typeof ONGLETS)[number][0];
export function VoletEcoles({ s, version, prise, depart, onFermer }: { s: Session; version: number; prise: React.RefObject<PriseGrille | null>; depart: OngletEcoles | null; onFermer: () => void }) {
  const { savoir, chargement } = useSavoir();
  const [onglet, setOnglet] = useState<OngletEcoles | null>(depart);
  // Dans des données où l'on reconnaît des écoles, on vient sans doute les compléter.
  useEffect(() => {
    if (!onglet && savoir.fiches.length) setOnglet(reconnaitre(s.f, s.ancre.l, s.ancre.c, savoir) ? "completer" : "liste");
  }, [onglet, savoir, s]);
  return (
    <VoletTableur titre="Annuaire des écoles" onFermer={onFermer}>
      {chargement || !savoir.fiches.length ? <AttenteAnnuaire /> : (
        <div className="volet-ecoles">
          <Actualiser s={s} savoir={savoir} version={version} />
          <div className="volet-ecoles__onglets" role="group" aria-label="Que faire ?">
            {ONGLETS.map(([id, nom]) => <button key={id} type="button" aria-pressed={onglet === id} onClick={() => setOnglet(id)}>{nom}</button>)}
          </div>
          {onglet === "liste" && <UneListe s={s} savoir={savoir} />}
          {onglet === "completer" && <Completer s={s} savoir={savoir} version={version} />}
          {onglet === "une" && <UneEcole s={s} savoir={savoir} prise={prise} />}
          <p className="fr-text--xs texte-discret fr-mt-2w fr-mb-0">{savoir.rentree ? `Effectifs : constat ${savoir.rentree}.` : "Effectifs : aucun constat n'est importé."}</p>
        </div>
      )}
    </VoletTableur>
  );
}

/** §TABLEUR-ECOLES-APERCU — La souris s'arrête sur un UAI : l'école, en quelques lignes. */
export function ApercuEcole({ s, prise, zone }: { s: Session; prise: React.RefObject<PriseGrille | null>; zone: React.RefObject<HTMLDivElement | null> }) {
  const [vue, setVue] = useState<{ uai: string; x: number; y: number; haut: boolean } | null>(null);
  const carte = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const e = zone.current;
    if (!e) return;
    let attente = 0;
    let ici = "";
    const cacher = (ev?: Event) => {
      if (ev?.type === "pointerdown" && carte.current?.contains(ev.target as Node)) return;
      window.clearTimeout(attente);
      ici = "";
      setVue(null);
    };
    const bouger = (ev: PointerEvent) => {
      if (carte.current?.contains(ev.target as Node)) return window.clearTimeout(attente);
      const x = ev.pointerType === "mouse" && !ev.buttons && !s.saisie && (ev.target as HTMLElement).closest(".grille") ? prise.current?.caseSous(ev.clientX, ev.clientY) : null;
      const v = x && valeurDe(s.f, x.l, x.c);
      const uai = typeof v === "string" && UAI.test(v.trim()) ? v.trim().toUpperCase() : "";
      const k = uai && x ? `${x.l}:${x.c}` : "";
      if (k === ici) return;
      ici = k;
      window.clearTimeout(attente);
      // On laisse le temps de rejoindre la carte, ou de traverser la colonne sans rien ouvrir.
      attente = window.setTimeout(() => {
        const r = k && x ? prise.current?.rectangle(x.l, x.c) : null;
        setVue(r ? { uai, x: Math.min(r.left + 12, window.innerWidth - 340), y: r.bottom + 220 > window.innerHeight ? window.innerHeight - r.top + 2 : r.bottom + 2, haut: r.bottom + 220 > window.innerHeight } : null);
      }, k ? 550 : 250);
    };
    e.addEventListener("pointermove", bouger);
    e.addEventListener("pointerleave", cacher);
    e.addEventListener("pointerdown", cacher);
    e.addEventListener("wheel", cacher, { passive: true });
    window.addEventListener("keydown", cacher);
    return () => {
      window.clearTimeout(attente);
      e.removeEventListener("pointermove", bouger);
      e.removeEventListener("pointerleave", cacher);
      e.removeEventListener("pointerdown", cacher);
      e.removeEventListener("wheel", cacher);
      window.removeEventListener("keydown", cacher);
    };
  }, [s, prise, zone]);
  return vue && <div ref={carte} className="apercu-ecole" role="tooltip" style={{ left: vue.x, ...(vue.haut ? { bottom: vue.y } : { top: vue.y }) }}><Carte uai={vue.uai} /></div>;
}
function Carte({ uai }: { uai: string }) {
  const { savoir, chargement } = useSavoir();
  const f = savoir.uai.get(uai);
  if (!f) return <p>{chargement || !savoir.fiches.length ? "Lecture de l'annuaire…" : `${uai} n'est pas dans l'annuaire.`}</p>;
  const c = savoir.constats.get(uai);
  return (
    <>
      <strong>{f.nom}</strong>
      <p>{[f.commune, f.circonscription].filter(Boolean).join(" · ")}</p>
      {c && c.effTotal !== null && <p><b>{nombre(c.effTotal, "élève")}</b>{c.clTotal ? `, ${nombre(c.clTotal, "classe")}` : ""}{c.moyEcole !== null ? `, ${dire(c.moyEcole)} par classe` : ""}</p>}
      {f.responsable?.nom && <p>{f.responsable.fonction} : {f.responsable.nom}</p>}
      {f.telephone && <p>{f.telephone}</p>}
      <a href={`#/annuaire/${encodeURIComponent(f.cle)}`}>Voir la fiche</a>
    </>
  );
}
