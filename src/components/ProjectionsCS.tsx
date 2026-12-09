/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §PROJECTIONS-ONGLET — Version 0.35.0 : l'onglet « Projections » de la carte scolaire.
 *
 * Les écoles filtrées, projetées jusqu'à la rentrée choisie (§PROJECTIONS) : la dernière rentrée
 * connue, la projection (avec, au choix, sa fourchette ou sa correction du biais passé), l'écart et
 * les élèves par classe à classes constantes. Un clic sur une école ouvre le détail : niveau par
 * niveau, les taux appliqués et leur origine, d'où viennent les futurs CP (camembert), et la
 * simulation d'une classe de plus ou de moins. Le bouton « Méthode et paramètres » ouvre le tiroir
 * qui explique tout le calcul, avec les taux du département et le contrôle a posteriori.
 */
import { Fragilite, seuilAssoupli, texteCriteres } from "../lib/fragilite";
import { classesNecessaires, effectifsStructure, LIBELLES_STRUCTURE, raisonStructure, repartir, Structure } from "../lib/structures";
import { BandeauClasses, calculerEnveloppe } from "./EnveloppeCS";
import { FenetreListeMesures } from "./ListeMesuresCS";
import type { Naissances, Rapport } from "../lib/naissances";
import { BlocLogements } from "./LogementsCS";
import { BlocNaissances } from "./NaissancesCS";
import { CalculScenario, PanneauScenarios } from "./ScenariosCS";
import { useCallback, useMemo, useState } from "react";
import { useTablesCS } from "../hooks/useTablesCS";
import { contenuPhoto, Photo, totalPhoto } from "../lib/photos";
import { ecartNotable, Prevision, SeuilEcart } from "../lib/previsions";
import type { Mesures } from "../lib/projections";
import { Series } from "../hooks/useSeries";
import { EcoleCS, ReglagesCS, totaux } from "../lib/carteScolaire";
import { Constat } from "../lib/constat";
import { LIBELLES_NIVEAUX, NIVEAUX_HISTORIQUE, pourcentage } from "../lib/historique";
import {
  biaisMoyen, CLES_TAUX, construireLigne, contexte, controler, Controle, corriger, edDe, elevesDe, EFFECTIF_MIN_TAUX, LIBELLES_TAUX, LigneProj, originesCP, projeter, ProjectionEcole,
  TAUX_MAX, TAUX_MIN, tauxDepartement, TENDANCE_MAX, justesseEcole, lignesProjection,
} from "../lib/projections";
import { aDesSeuils, CATEGORIES_SEUIL, Diagnostic, seuilDe, texteDiagnostic } from "../lib/seuils";
import { CourbeProjection, PointCourbe } from "./CourbeProjection";
import { Fenetre } from "./Fenetre";
import { ImportPrevisions } from "./ImportPrevisions";
import { PanneauPhotos } from "./PhotosCS";
import { PanneauLateral } from "./PanneauLateral";

const nf = (n: number | null | undefined, d = 0) => (n === null || n === undefined ? "—" : n.toLocaleString("fr-FR", { maximumFractionDigits: d }));
const signe = (n: number | null, d = 0) => (n === null ? "—" : n === 0 ? "=" : `${n > 0 ? "+" : "−"}${nf(Math.abs(n), d)}`);
const taux = (x: number) => x.toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export interface OptionsProjection {
  horizon: number;
  fourchette: boolean;
  corriger: boolean;
  /** 0.35.1 : un RPI compté comme une seule école ; seulement les écoles à un seuil. */
  rpi: boolean;
  seuilsSeuls: boolean;
  /** 0.35.3 : les mesures simulées (classes ouvertes ou fermées, par UAI), l'ajustement global, et le filtre « seulement les mesures ». */
  mesures: Mesures;
  reserve: number;
  mesuresSeules: boolean;
  /** 0.35.2 : la photo à laquelle comparer (son id), et seulement les écarts notables avec les prévisions. */
  photo: number | null;
  ecartsSeuls: boolean;
  /** 0.39.0 : seulement les écoles fragiles (§FRAGILITE). */
  fragilesSeules?: boolean;
}

/**
 * La courbe d'un ensemble de lignes : les rentrées publiées (totaux des écoles), la dernière rentrée
 * connue si elle est plus récente, puis chaque rentrée projetée, avec la fourchette si demandée.
 */
export function courbeEnsemble(lignes: LigneProj[], completes: number[], pr: { cible: number; controles: Controle[] }, options: { fourchette: boolean; corriger: boolean }, biais: number, ecolesHisto?: EcoleCS[]): PointCourbe[] {
  if (!lignes.length) return [];
  const ecoles = ecolesHisto ?? lignes.flatMap((l) => l.ecoles);
  const points: PointCourbe[] = completes.map((an) => ({ an, valeur: totaux(ecoles, an).eleves, nature: "publiee" }));
  let base = 0;
  let connus = 0;
  for (const l of lignes)
    for (const p of l.projections) {
      base = Math.max(base, p.base);
      connus += elevesDe(p.annees.get(p.base)!);
    }
  if (!completes.includes(base)) points.push({ an: base, valeur: connus, nature: "connue" });
  const ecartTotal = pr.controles.length ? pr.controles.reduce((s, c) => s + Math.abs(c.biais), 0) / pr.controles.length : 0.02;
  for (let an = base + 1; an <= pr.cible; an++) {
    const brut = lignes.reduce((s, l) => s + elevesDe(l.annees.get(an) ?? l.annees.get(pr.cible)!), 0);
    const valeur = options.corriger ? corriger(brut, biais) : brut;
    const m = Math.round(valeur * ecartTotal * (an - base));
    points.push({ an, valeur, nature: "projetee", ...(options.fourchette ? { bas: valeur - m, haut: valeur + m } : {}) });
  }
  return points;
}

/** La courbe d'une ligne (une école, ou les écoles d'un RPI additionnées). */
export function courbeLigne(l: LigneProj, pr: { cible: number }, options: { fourchette: boolean; corriger: boolean }, biais: number): PointCourbe[] {
  const parAn = new Map<number, { valeur: number; constat: boolean; n: number }>();
  for (const e of l.ecoles)
    for (const a of e.serie) {
      const x = parAn.get(a.an) ?? { valeur: 0, constat: false, n: 0 };
      parAn.set(a.an, { valeur: x.valeur + a.eleves, constat: x.constat || a.source === "constat", n: x.n + 1 });
    }
  const points: PointCourbe[] = [...parAn]
    .filter(([an, x]) => x.n === l.ecoles.length && an <= l.base)
    .sort((a, b) => a[0] - b[0])
    .map(([an, x]) => ({ an, valeur: x.valeur, nature: x.constat ? "connue" : "publiee" }));
  for (const [an, e] of [...l.annees].sort((a, b) => a[0] - b[0])) {
    if (!e.projete || an <= l.base) continue;
    const brut = elevesDe(e);
    const valeur = options.corriger ? corriger(brut, biais) : brut;
    const m = Math.round(l.marge * ((an - l.base) / Math.max(1, pr.cible - l.base)));
    points.push({ an, valeur, nature: "projetee", ...(options.fourchette ? { bas: valeur - m, haut: valeur + m } : {}) });
  }
  return points;
}

/** La prévision d'une ligne : celle de l'école, ou la somme de celles des écoles du RPI (si toutes en ont une). */
function previsionDe(l: LigneProj, parUai: Map<string, Prevision>): number | null {
  let t = 0;
  for (const e of l.ecoles) {
    const p = parUai.get(e.uai);
    if (!p) return null;
    t += p.total;
  }
  return t;
}

/** Une valeur rapprochée d'une autre : « 131 » et, dessous, l'écart, mis en avant s'il est notable. */
function Rapprochement({ valeur, reference, ecart, libelle }: { valeur: number | null; reference: number; ecart: SeuilEcart; libelle: string }) {
  if (valeur === null) return <span className="texte-discret">—</span>;
  const d = reference - valeur;
  const notable = ecartNotable(reference, valeur, ecart);
  return (
    <>
      {nf(valeur)}
      {d !== 0 && (
        <span className={`pj-ecart${notable ? " pj-ecart--notable" : ""}`} title={`La projection compte ${nf(Math.abs(d))} élève${Math.abs(d) > 1 ? "s" : ""} de ${d > 0 ? "plus" : "moins"} que ${libelle}${notable ? " : écart notable" : ""}.`}>
          {notable && <span className="fr-icon-warning-fill fr-icon--xs" aria-hidden="true" />} projection {signe(d)}
        </span>
      )}
    </>
  );
}

/** Les projections et le contrôle a posteriori, calculés une fois pour la page. */
export function useProjections(s: Series, constats: Constat[], horizon: number, naissances?: Naissances) {
  return useMemo(() => {
    // 0.41.0 : les naissances par commune, pour la PS et la TPS (§PROJECTIONS-NAISSANCES).
    const nais = naissances && naissances.size ? { n: naissances, communeDe: s.communeDe } : undefined;
    const ctx = contexte(s.parEcole, constats, Infinity, nais);
    const bases = [...ctx.etats.values()].map((m) => Math.max(...m.keys()));
    const derniere = bases.length ? Math.max(...bases) : 0;
    const cible = derniere + horizon;
    return {
      ctx,
      cible,
      derniere,
      projections: derniere ? projeter(ctx, cible) : new Map<string, ProjectionEcole>(),
      departement: tauxDepartement(ctx),
      controles: derniere ? controler(s.parEcole, constats, derniere, 5, nais) : [],
      naissances: naissances ?? new Map(),
    };
  }, [s, constats, horizon, naissances]);
}

type Projections = ReturnType<typeof useProjections>;

/** Le badge d'un diagnostic de seuil. */
function BadgeSeuil({ d, muet = false }: { d: Diagnostic | null; muet?: boolean }) {
  if (!d) return null;
  const t = texteDiagnostic(d);
  return (
    <span className={`fr-badge fr-badge--sm fr-badge--no-icon ${t.classe}`} title={muet ? undefined : t.long} aria-hidden={muet || undefined}>
      {t.court}
      {!muet && <span className="fr-sr-only"> : {t.long}</span>}
    </span>
  );
}

export function OngletProjections({ ecoles, ecolesHisto, toutes, completes, pr, options, reglages, onOptions, onMesure, onMethode, onReglages, onFiche, titreEnsemble = "Eure-et-Loir" }: {
  ecoles: EcoleCS[];
  /** Les mêmes écoles, avec celles fermées depuis (pour le passé de la courbe). */
  ecolesHisto: EcoleCS[];
  /** Les rentrées publiées pour toutes les écoles (pour la courbe de l'ensemble). */
  completes: number[];
  /** Les lignes de toutes les écoles filtrées projetées, mesures comprises (§PROJECTIONS-LIGNES-TOUTES). */
  toutes: LigneProj[];
  pr: Projections;
  options: OptionsProjection;
  reglages: ReglagesCS;
  onOptions: (o: Partial<OptionsProjection>) => void;
  /** Ouvre (+1) ou ferme (−1) une classe dans une ligne (mesure simulée). */
  onMesure: (l: LigneProj, delta: number) => void;
  onMethode: () => void;
  onReglages: () => void;
  /** 0.38.0 : la fiche PDF d'une école. */
  onFiche: (uai: string) => void;
  /** 0.40.0 : ce que montrent les filtres (« Eure-et-Loir », « Circonscription de… »), pour la liste des mesures. */
  titreEnsemble?: string;
}) {
  const avecSeuils = aDesSeuils(reglages.seuils);
  const [detail, setDetail] = useState<string | null>(null);
  const [nombre, setNombre] = useState(50);
  const [importer, setImporter] = useState(false);
  const [panneauPhotos, setPanneauPhotos] = useState(false);
  const [retourOuvert, setRetourOuvert] = useState(false);
  const [listeMesures, setListeMesures] = useState(false);
  const [panneauScenarios, setPanneauScenarios] = useState(false);
  const tables = useTablesCS();
  const biais = biaisMoyen(pr.controles);
  // 0.40.0 : un jeu de mesures recalculé sur la projection du jour (comparaison des scénarios).
  const calculerScenario = useCallback<CalculScenario>(
    (mesures, reserve) => {
      const ls = lignesProjection(ecoles, pr, biais, options, reglages, mesures);
      const env = calculerEnveloppe(ecolesHisto, completes, ls, pr.cible, reserve);
      return { lignes: ls, classes: env.projetees, ed: env.ed };
    },
    [ecoles, ecolesHisto, completes, pr, biais, options, reglages],
  );
  // Les prévisions des directeurs pour la rentrée projetée, et la photo comparée.
  const prevCible = useMemo(() => new Map(tables.previsions.filter((p) => p.rentree === pr.cible).map((p) => [p.uai, p])), [tables.previsions, pr.cible]);
  const avecPrev = prevCible.size > 0;
  const photo: Photo | undefined = tables.photos.find((p) => p.id === options.photo && p.rentree === pr.cible);
  const photosCible = tables.photos.filter((p) => p.rentree === pr.cible);
  const triees = useMemo(() => [...toutes].sort((a, b) => a.projete - a.depart - (b.projete - b.depart)), [toutes]);
  const lignes = triees.filter(
    (l) => (!options.fragilesSeules || l.fragilite.criteres.length > 0) && (!options.mesuresSeules || l.mesure) && (!options.seuilsSeuls || !avecSeuils || l.diag) && (!options.ecartsSeuls || !avecPrev || ((x) => x !== null && ecartNotable(l.projete, x, reglages.ecart))(previsionDe(l, prevCible))),
  );
  const ecartsPrev = toutes.filter((l) => ((x) => x !== null && ecartNotable(l.projete, x, reglages.ecart))(previsionDe(l, prevCible))).length;
  // Les prévisions d'une rentrée déjà connue, face au réel (la plus récente).
  const retour = useMemo(() => {
    const ans = [...new Set(tables.previsions.map((p) => p.rentree))].filter((a) => a <= pr.derniere).sort((a, b) => b - a);
    const an = ans[0];
    if (!an) return null;
    const visibles = new Set(ecoles.map((e) => e.uai));
    const controle = pr.controles.find((c) => c.an === an);
    const lignesR = tables.previsions
      .filter((p) => p.rentree === an && visibles.has(p.uai))
      .flatMap((p) => {
        const e = ecoles.find((x) => x.uai === p.uai)!;
        const reel = e.serie.find((a) => a.an === an)?.eleves;
        if (reel === undefined) return [];
        const erreurProjection = controle?.parEcole.get(p.uai);
        return [{ ecole: e, prevu: p.total, reel, projete: erreurProjection === undefined ? null : reel + erreurProjection }];
      })
      .sort((a, b) => Math.abs(b.prevu - b.reel) - Math.abs(a.prevu - a.reel));
    if (!lignesR.length) return null;
    const moyenne = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / xs.length;
    const avecProj = lignesR.filter((l) => l.projete !== null);
    return {
      an,
      lignes: lignesR,
      erreurPrev: moyenne(lignesR.map((l) => Math.abs(l.prevu - l.reel))),
      erreurProj: avecProj.length ? moyenne(avecProj.map((l) => Math.abs(l.projete! - l.reel))) : null,
      notables: lignesR.filter((l) => ecartNotable(l.prevu, l.reel, reglages.ecart)).length,
    };
  }, [tables.previsions, ecoles, pr.derniere, pr.controles, reglages.ecart]);
  const total = lignes.reduce((s, l) => s + l.projete, 0);
  const totalDepart = lignes.reduce((s, l) => s + l.depart, 0);
  const margeTotale = Math.round(total * (pr.controles.length ? pr.controles.reduce((s, c) => s + Math.abs(c.biais), 0) / pr.controles.length : 0.02) * options.horizon);
  const estimees = lignes.filter((l) => l.estime).length;
  // 0.35.4 : la courbe de l'ensemble (lignes affichées), passé publié puis projection et fourchette.
  const courbe = useMemo(() => courbeEnsemble(lignes, completes, pr, options, biais, lignes.length === toutes.length ? ecolesHisto : undefined), [lignes, toutes.length, ecolesHisto, completes, pr, options, biais]);
  const signales = toutes.filter((l) => l.diag);
  const franchis = signales.filter((l) => l.diag!.signal === "ouverture" || l.diag!.signal === "fermeture").length;
  const enRpi = ecoles.some((e) => e.rpi);
  const ouverte = detail ? (toutes.find((l) => l.cle === detail) ?? (() => {
    // Une école d'un RPI ouverte depuis le détail du RPI.
    const e = ecoles.find((x) => x.uai === detail);
    const p = e && pr.projections.get(e.uai);
    return e && p ? construireLigne([e], [p], pr, biais, options, reglages, "", options.mesures[e.uai] ?? 0) : null;
  })()) : null;

  return (
    <section aria-label="Projections">
      <div className="pj-barre">
        <div className="cs-barre__periode" role="group" aria-label="Projeter jusqu'à">
          <span className="cs-barre__libelle">Projeter jusqu'à</span>
          {[1, 2, 3].map((h) => (
            <button key={h} type="button" aria-pressed={options.horizon === h} onClick={() => onOptions({ horizon: h })}>
              {pr.derniere + h}
            </button>
          ))}
        </div>
        <div className="fr-toggle fr-toggle--label-left pj-interrupteur">
          <input type="checkbox" className="fr-toggle__input" id="pj-fourchette" checked={options.fourchette} onChange={(e) => onOptions({ fourchette: e.target.checked })} />
          <label className="fr-toggle__label" htmlFor="pj-fourchette">Fourchette</label>
        </div>
        <div className="fr-toggle fr-toggle--label-left pj-interrupteur">
          <input type="checkbox" className="fr-toggle__input" id="pj-corriger" checked={options.corriger} onChange={(e) => onOptions({ corriger: e.target.checked })} disabled={!pr.controles.length} />
          <label className="fr-toggle__label" htmlFor="pj-corriger">Corriger du biais passé</label>
        </div>
        {enRpi && (
          <div className="fr-toggle fr-toggle--label-left pj-interrupteur">
            <input type="checkbox" className="fr-toggle__input" id="pj-rpi" checked={options.rpi} onChange={(e) => onOptions({ rpi: e.target.checked })} />
            <label className="fr-toggle__label" htmlFor="pj-rpi">RPI comme un tout</label>
          </div>
        )}
      </div>

      <div className="pj-outils">
        <button type="button" className="fr-btn fr-btn--sm fr-btn--secondary fr-btn--icon-left fr-icon-stack-line" onClick={() => setPanneauScenarios(true)}>
          Scénarios{tables.scenarios.filter((x) => x.rentree === pr.cible).length ? ` (${tables.scenarios.filter((x) => x.rentree === pr.cible).length})` : ""}
        </button>
        <button type="button" className="fr-btn fr-btn--sm fr-btn--secondary fr-btn--icon-left fr-icon-list-ordered" onClick={() => setListeMesures(true)}>
          Liste des mesures{toutes.some((l) => l.mesure) ? ` (${toutes.filter((l) => l.mesure).length})` : ""}
        </button>
        <button type="button" className="fr-btn fr-btn--sm fr-btn--secondary fr-btn--icon-left fr-icon-upload-line" disabled={tables.manquantes} title={tables.manquantes ? "Mettez d'abord à jour le document Grist (tables Previsions et PhotosCarteScolaire)" : undefined} onClick={() => setImporter(true)}>
          Importer des prévisions
        </button>
        <button type="button" className="fr-btn fr-btn--sm fr-btn--secondary fr-btn--icon-left fr-icon-camera-line" disabled={tables.manquantes} onClick={() => setPanneauPhotos(true)}>
          Photos{tables.photos.length ? ` (${tables.photos.length})` : ""}
        </button>
        {photosCible.length > 0 && (
          <div className="fr-select-group">
            <label className="fr-label fr-text--sm" htmlFor="pj-photo">Comparer à une photo</label>
            <select className="fr-select" id="pj-photo" value={photo?.id ?? ""} onChange={(e) => onOptions({ photo: e.target.value ? Number(e.target.value) : null })}>
              <option value="">Aucune</option>
              {photosCible.map((p) => <option key={p.id} value={p.id}>{p.nom} ({new Date(p.creeLe * 1000).toLocaleDateString("fr-FR")})</option>)}
            </select>
          </div>
        )}
        <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary fr-btn--icon-left fr-icon-information-line pj-outils__methode" onClick={onMethode}>Méthode et paramètres</button>
      </div>

      {(avecSeuils || avecPrev || toutes.some((l) => l.mesure || l.fragilite.criteres.length) || options.mesuresSeules) && (
        <div className="pj-seulement" role="group" aria-label="Afficher seulement">
          <span className="cs-barre__libelle">Afficher seulement</span>
          <ul className="fr-tags-group">
            {avecSeuils && (
              <li><button type="button" className="fr-tag fr-tag--sm" aria-pressed={options.seuilsSeuls} onClick={() => onOptions({ seuilsSeuls: !options.seuilsSeuls })}>les écoles à un seuil</button></li>
            )}
            {(toutes.some((l) => l.mesure) || options.mesuresSeules) && (
              <li><button type="button" className="fr-tag fr-tag--sm" aria-pressed={options.mesuresSeules} onClick={() => onOptions({ mesuresSeules: !options.mesuresSeules })}>les mesures simulées</button></li>
            )}
            {avecPrev && (
              <li><button type="button" className="fr-tag fr-tag--sm" aria-pressed={options.ecartsSeuls} onClick={() => onOptions({ ecartsSeuls: !options.ecartsSeuls })}>les écarts avec les prévisions</button></li>
            )}
            {(toutes.some((l) => l.fragilite.criteres.length) || options.fragilesSeules) && (
              <li><button type="button" className="fr-tag fr-tag--sm" aria-pressed={!!options.fragilesSeules} onClick={() => onOptions({ fragilesSeules: !options.fragilesSeules })}>les écoles fragiles</button></li>
            )}
          </ul>
        </div>
      )}

      {retour && (
        <div className="pj-retour fr-text--sm">
          <span className="fr-icon-arrow-go-back-line fr-icon--sm" aria-hidden="true" />
          <span>
            <strong>Prévisions {retour.an} face au constat</strong> : écart moyen de {nf(retour.erreurPrev, 1)} élève{retour.erreurPrev >= 2 ? "s" : ""} par école
            {retour.erreurProj !== null ? ` (la projection : ${nf(retour.erreurProj, 1)})` : ""}, {retour.notables} écart{retour.notables > 1 ? "s" : ""} notable{retour.notables > 1 ? "s" : ""} sur {retour.lignes.length} école{retour.lignes.length > 1 ? "s" : ""}.
          </span>
          <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary" onClick={() => setRetourOuvert(true)}>Voir le détail</button>
        </div>
      )}

      <div className="cs-chiffres pj-chiffres">
        <div className="cs-chiffre pj-chiffre">
          <span className="cs-chiffre__titre">Élèves projetés en {pr.cible}</span>
          <span className="cs-chiffre__valeur">
            {nf(total)}
            {options.fourchette && <span className="pj-marge"> ± {nf(margeTotale)}</span>}
          </span>
          <span className={`cs-chiffre__ecart${total - totalDepart > 0 ? " cs-chiffre__ecart--hausse" : total - totalDepart < 0 ? " cs-chiffre__ecart--baisse" : ""}`}>
            <strong>{totalDepart ? pourcentage((total - totalDepart) / totalDepart) : ""}</strong> {signe(total - totalDepart)} par rapport à la dernière rentrée connue
          </span>
          {avecPrev && (
            <span className="cs-chiffre__ecart">
              Prévisions des directeurs : {nf(lignes.reduce((s, l) => s + (previsionDe(l, prevCible) ?? 0), 0))} ({lignes.filter((l) => previsionDe(l, prevCible) !== null).length} école{lignes.filter((l) => previsionDe(l, prevCible) !== null).length > 1 ? "s" : ""}), {ecartsPrev} écart{ecartsPrev > 1 ? "s" : ""} notable{ecartsPrev > 1 ? "s" : ""}
            </span>
          )}
          {photo && (
            <span className="cs-chiffre__ecart">
              Photo « {photo.nom} » : {nf(lignes.reduce((s, l) => s + (totalPhoto(photo, l.ecoles.map((e) => e.uai)) ?? 0), 0))}
            </span>
          )}
        </div>
        {(() => {
          // 0.35.4 : la justesse du calcul, dite en clair. Le calcul est rejoué sur la dernière
          // rentrée connue à partir des seules données d'avant, puis comparé au réel : ce n'est pas
          // la comparaison avec les prévisions des directeurs.
          const c = pr.controles[0];
          if (!c) {
            return (
              <div className="cs-chiffre">
                <span className="cs-chiffre__titre">Justesse du calcul</span>
                <span className="cs-chiffre__valeur">—</span>
                <span className="cs-chiffre__ecart">pas encore de rentrée sur laquelle le vérifier</span>
              </div>
            );
          }
          const b = Math.round(c.biais * 1000) / 10;
          return (
            <div className="cs-chiffre">
              <span className="cs-chiffre__titre">Justesse du calcul, vérifiée sur {c.an}</span>
              <span className="cs-chiffre__valeur">
                ± {nf(c.erreurMoyenne, 0)}<span className="pj-marge"> élèves par école</span>
              </span>
              <span className="cs-chiffre__ecart">
                Sur le total : {b === 0 ? "juste" : `${nf(Math.abs(b), 1)} % ${b > 0 ? "trop haut" : "trop bas"}`}.{" "}
                <button type="button" className="lien-bouton pj-comment" onClick={onMethode}>Comment c'est vérifié ?</button>
              </span>
            </div>
          );
        })()}
        {avecSeuils ? (
          <div className="cs-chiffre">
            <span className="cs-chiffre__titre">À un seuil en {pr.cible}</span>
            <span className="cs-chiffre__valeur">{nf(signales.length)}</span>
            <span className="cs-chiffre__ecart">{signales.length ? `${franchis} au-delà d'un seuil, ${signales.length - franchis} proche${signales.length - franchis > 1 ? "s" : ""} (sur ${toutes.length})` : `sur ${toutes.length} ${options.rpi ? "écoles ou RPI" : "écoles"} projeté${toutes.length > 1 ? "s" : ""}`}</span>
          </div>
        ) : (
          <div className="cs-chiffre">
            <span className="cs-chiffre__titre">{options.rpi ? "Écoles ou RPI projetés" : "Écoles projetées"}</span>
            <span className="cs-chiffre__valeur">{nf(lignes.length)}</span>
            <span className="cs-chiffre__ecart">{estimees ? `dont ${estimees} à maternelle estimée (sans constat)` : "toutes à partir d'un détail par niveau"}</span>
          </div>
        )}
      </div>

      <section className="bloc pj-courbe" aria-label="Élèves dans le temps">
        <h3 className="fr-h6 fr-mb-1w">Élèves {lignes.length === toutes.length ? "de l'ensemble" : "des écoles affichées"}, jusqu'à {pr.cible}</h3>
        <CourbeProjection titre="Élèves dans le temps" unite="élèves" points={courbe} />
      </section>

      {!avecSeuils && (
        <p className="pj-invite fr-text--sm">
          <span className="fr-icon-equalizer-line fr-icon--sm" aria-hidden="true" /> Pour repérer les écoles proches d'une ouverture ou d'une fermeture de classe, saisissez vos seuils dans les réglages de la page.
          <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline fr-ml-1w" onClick={onReglages}>Saisir les seuils</button>
        </p>
      )}

      {lignes.length === 0 ? (
        <p className="etat-vide">{options.seuilsSeuls && avecSeuils ? "Aucune école proche d'un seuil pour ces filtres." : options.ecartsSeuls && avecPrev ? "Aucun écart notable avec les prévisions pour ces filtres." : "Aucune école à projeter pour ces filtres."}</p>
      ) : (
        <div className="fr-table fr-table--sm fr-table--no-caption cs-tableau">
          <div className="fr-table__wrapper">
            <div className="fr-table__container">
              <div className="fr-table__content">
                <table>
                  <caption>Projection des écoles jusqu'à la rentrée {pr.cible}</caption>
                  <thead>
                    <tr>
                      <th scope="col">École</th>
                      <th scope="col">Dernière rentrée</th>
                      <th scope="col">Projection {pr.cible}</th>
                      <th scope="col">Écart</th>
                      {avecPrev && <th scope="col" title="Le total prévu par le directeur, et l'écart de la projection">Prévision</th>}
                      {photo && <th scope="col" title={`La photo « ${photo.nom} », et l'écart de la projection du jour`}>Photo</th>}
                      <th scope="col" title="Classes ordinaires (sans les dispositifs ULIS et UEMA), avec la mesure simulée : ouvrez ou fermez une classe avec − et +">Classes</th>
                      <th scope="col" title="Élèves par classe, avec la mesure simulée, sans les élèves d'ULIS et d'UEMA">E/D projeté</th>
                      {avecSeuils && <th scope="col">Seuil</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {lignes.slice(0, nombre).map((l) => {
                      const d = l.projete - l.depart;
                      const prev = avecPrev ? previsionDe(l, prevCible) : null;
                      return (
                        <tr key={l.cle} className={prev !== null && ecartNotable(l.projete, prev, reglages.ecart) ? "pj-alerte" : undefined}>
                          <th scope="row">
                            <button type="button" className="cs-tableau__ecole" onClick={() => setDetail(l.cle)} title="Voir le détail de la projection">{l.nom}</button>
                            <span className="cs-tableau__commune">
                              {l.rpi ? `${l.ecoles.length} écoles · ${l.commune}` : l.commune}
                              {l.estime ? " · maternelle estimée" : ""}
                            </span>
                            {l.fragilite.criteres.length > 0 && <MarqueFragilite f={l.fragilite} />}
                          </th>
                          <td className="cs-nombre">
                            {nf(l.depart)} <span className="texte-discret">({l.baseTexte})</span>
                          </td>
                          <td className="cs-nombre">
                            <strong>{nf(l.projete)}</strong>
                            {options.fourchette && <span className="pj-marge"> ± {nf(l.marge)}</span>}
                          </td>
                          <td className={`cs-nombre${d > 0 ? " cs-hausse" : d < 0 ? " cs-baisse" : ""}`}>{signe(d)}</td>
                          {avecPrev && <td className="cs-nombre"><Rapprochement valeur={prev} reference={l.projete} ecart={reglages.ecart} libelle="la prévision du directeur" /></td>}
                          {photo && <td className="cs-nombre"><Rapprochement valeur={totalPhoto(photo, l.ecoles.map((e) => e.uai))} reference={l.projete} ecart={reglages.ecart} libelle="la photo" /></td>}
                          <td className="cs-nombre">
                            <span className="pj-mesure">
                              <button type="button" className="pj-mesure__bouton fr-icon-subtract-line" aria-label={`Fermer une classe : ${l.nom}`} title="Simuler une fermeture" disabled={(l.divisions ?? 0) <= 1} onClick={() => onMesure(l, -1)} />
                              <span className={`pj-mesure__valeur${l.mesure > 0 ? " pj-mesure__valeur--plus" : l.mesure < 0 ? " pj-mesure__valeur--moins" : ""}`}>
                                {nf(l.divisions)}
                                {l.mesure !== 0 && <span className="pj-mesure__ecart">{l.mesure > 0 ? "+" : "−"}{Math.abs(l.mesure)}</span>}
                              </span>
                              <button type="button" className="pj-mesure__bouton fr-icon-add-line" aria-label={`Ouvrir une classe : ${l.nom}`} title="Simuler une ouverture" onClick={() => onMesure(l, 1)} />
                            </span>
                          </td>
                          <td className="cs-nombre">
                            {nf(l.ed, 1)}
                            {l.mesure !== 0 && <span className="pj-ecart">au lieu de {nf(l.edAvant, 1)}</span>}
                          </td>
                          {avecSeuils && <td><BadgeSeuil d={l.diag} /></td>}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}
      {lignes.length > nombre && (
        <button type="button" className="fr-btn fr-btn--tertiary fr-mt-2w" onClick={() => setNombre(nombre + 50)}>
          Afficher les {Math.min(50, lignes.length - nombre)} suivantes ({lignes.length - nombre} restantes)
        </button>
      )}
      <p className="fr-text--xs texte-discret fr-mt-2w">
        Une projection est un calcul, pas une prévision : elle prolonge les passages d'un niveau à l'autre observés ces trois dernières années. Les écoles qui baissent le plus viennent en premier.
      </p>
      {ouverte && <DetailProjection ligne={ouverte} pr={pr} ecoles={ecoles} options={options} reglages={reglages} previsions={tables.previsions} onMesure={onMesure} onEcole={setDetail} onFiche={(uai) => {
        setDetail(null);
        onFiche(uai);
      }} onFermer={() => setDetail(null)} />}
      {importer && <ImportPrevisions ecoles={ecoles} existantes={tables.previsions} rentreeParDefaut={pr.derniere + 1} onFait={tables.recharger} onFermer={() => setImporter(false)} />}
      {panneauPhotos && (
        <PanneauPhotos
          photos={tables.photos}
          cible={pr.cible}
          corrigee={options.corriger}
          contenu={() => contenuPhoto(pr.projections, pr.cible, options.corriger, biais, options.mesures, options.reserve)}
          comparee={photo?.id ?? null}
          onComparer={(id) => onOptions({ photo: id })}
          onReprendre={(p) => onOptions({ mesures: { ...p.mesures }, reserve: p.reserve })}
          onFait={tables.recharger}
          onFermer={() => setPanneauPhotos(false)}
        />
      )}
      {retourOuvert && retour && (
        <Fenetre titre={`Prévisions ${retour.an} face au constat`} onFermer={() => setRetourOuvert(false)} large>
          <p className="fr-text--sm">
            Pour chaque école des filtres : ce que prévoyait le directeur, ce qui a été constaté, et ce qu'aurait donné la projection à partir de la rentrée précédente. Les plus grands écarts d'abord ; un écart notable atteint {reglages.ecart.eleves} élèves et {nf(reglages.ecart.part * 100, 1)} % de l'effectif.
          </p>
          <div className="fr-table fr-table--sm fr-table--no-caption dans-le-temps__tableau">
            <div className="fr-table__wrapper">
              <div className="fr-table__container">
                <div className="fr-table__content">
                  <table>
                    <caption>Prévisions {retour.an} et constat</caption>
                    <thead>
                      <tr>
                        <th scope="col">École</th>
                        <th scope="col">Prévu</th>
                        <th scope="col">Constaté</th>
                        <th scope="col">Écart</th>
                        <th scope="col">Projection</th>
                      </tr>
                    </thead>
                    <tbody>
                      {retour.lignes.map((l) => {
                        const notable = ecartNotable(l.prevu, l.reel, reglages.ecart);
                        return (
                          <tr key={l.ecole.uai} className={notable ? "pj-alerte" : undefined}>
                            <th scope="row">{l.ecole.nom}<span className="cs-tableau__commune">{l.ecole.commune}</span></th>
                            <td className="cs-nombre">{nf(l.prevu)}</td>
                            <td className="cs-nombre"><strong>{nf(l.reel)}</strong></td>
                            <td className={`cs-nombre${notable ? " pj-ecart--notable" : ""}`}>{signe(l.prevu - l.reel)}</td>
                            <td className="cs-nombre">{l.projete === null ? "—" : <>{nf(l.projete)} <span className="texte-discret">({signe(l.projete - l.reel)})</span></>}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        </Fenetre>
      )}
      {panneauScenarios && (
        <PanneauScenarios
          scenarios={tables.scenarios}
          cible={pr.cible}
          mesures={options.mesures}
          reserve={options.reserve}
          manquante={tables.sansScenarios}
          calculer={calculerScenario}
          onCharger={(x) => onOptions({ mesures: { ...x.mesures }, reserve: x.reserve })}
          onFait={tables.recharger}
          onFermer={() => setPanneauScenarios(false)}
        />
      )}
      {listeMesures && (
        <FenetreListeMesures
          lignes={toutes}
          cible={pr.cible}
          reserve={options.reserve}
          mention={reglages.mention}
          ensemble={titreEnsemble}
          prevision={(l) => previsionDe(l, prevCible)}
          onFermer={() => setListeMesures(false)}
        />
      )}
      <BandeauClasses ensemble={ecolesHisto} completes={completes} lignes={toutes} cible={pr.cible} reserve={options.reserve} />
    </section>
  );
}

// ---------------------------------------------------------------------------
// Le détail d'une école

const COULEURS = ["var(--background-action-high-blue-france)", "var(--background-flat-green-emeraude)", "var(--background-flat-orange-terre-battue)", "var(--background-flat-purple-glycine)", "var(--background-flat-yellow-moutarde)", "var(--background-flat-pink-tuile)"];

/** Un camembert (anneau) en SVG : les parts, dans l'ordre. */
export function Camembert({ parts, titre, unite = "GS" }: { parts: { libelle: string; valeur: number }[]; titre: string; unite?: string }) {
  const total = parts.reduce((s, p) => s + p.valeur, 0);
  if (!total) return null;
  let angle = -Math.PI / 2;
  const R = 52;
  const r = 30;
  const arcs = parts.map((p, i) => {
    const a = (p.valeur / total) * Math.PI * 2;
    const [a0, a1] = [angle, angle + a];
    angle = a1;
    const grand = a > Math.PI ? 1 : 0;
    const pt = (rr: number, t: number) => `${(60 + rr * Math.cos(t)).toFixed(2)},${(60 + rr * Math.sin(t)).toFixed(2)}`;
    const d = parts.length === 1 ? `M60,8 A52,52 0 1 1 59.99,8 L59.99,30 A30,30 0 1 0 60,30 Z` : `M${pt(R, a0)} A${R},${R} 0 ${grand} 1 ${pt(R, a1)} L${pt(r, a1)} A${r},${r} 0 ${grand} 0 ${pt(r, a0)} Z`;
    return <path key={i} d={d} fill={COULEURS[i % COULEURS.length]} stroke="var(--background-default-grey)" strokeWidth={2} />;
  });
  return (
    <figure className="camembert">
      <svg viewBox="0 0 120 120" role="img" aria-label={`${titre} : ${parts.map((p) => `${p.libelle} ${Math.round((p.valeur / total) * 100)} %`).join(", ")}`}>
        {arcs}
        <text x="60" y="58" textAnchor="middle" className="camembert__total">{nf(total)}</text>
        <text x="60" y="72" textAnchor="middle" className="camembert__unite">{unite}</text>
      </svg>
      <figcaption>
        <ul className="camembert__legende">
          {parts.map((p, i) => (
            <li key={p.libelle}>
              <span className="camembert__pastille" style={{ background: COULEURS[i % COULEURS.length] }} aria-hidden="true" />
              {p.libelle} <strong>{nf(p.valeur)}</strong> <span className="texte-discret">({Math.round((p.valeur / total) * 100)} %)</span>
            </li>
          ))}
        </ul>
      </figcaption>
    </figure>
  );
}

function DetailProjection({ ligne: l, pr, ecoles, options, reglages, previsions, onMesure, onEcole, onFiche, onFermer }: { ligne: LigneProj; pr: Projections; ecoles: EcoleCS[]; options: OptionsProjection; reglages: ReglagesCS; previsions: Prevision[]; onMesure: (l: LigneProj, delta: number) => void; onEcole: (cle: string) => void; onFiche: (uai: string) => void; onFermer: () => void }) {
  // 0.35.3 : la simulation est la mesure de l'école, partagée avec le tableau et l'enveloppe de classes.
  const ecart = l.mesure;
  const seule = l.projections.length === 1 ? l.projections[0] : null;
  const ans = [...l.annees.keys()].sort((a, b) => a - b);
  const niveaux = NIVEAUX_HISTORIQUE.filter((n) => ans.some((a) => (l.annees.get(a)!.niveaux[n] ?? 0) > 0));
  // L'origine des futurs CP : les grandes sections qui arrivent dans les écoles du groupe.
  const parOrigine = new Map<string, number>();
  for (const p of l.projections) for (const o of originesCP(pr.ctx, pr.projections, p.uai, pr.cible)) parOrigine.set(o.uai, (parOrigine.get(o.uai) ?? 0) + o.gs);
  const origines = [...parOrigine].map(([uai, gs]) => ({ uai, gs })).sort((a, b) => b.gs - a.gs);
  const nom = (uai: string) => ecoles.find((e) => e.uai === uai)?.nom ?? uai;
  const fin = l.annees.get(pr.cible)!;
  const divisions = l.divisions ?? 0;
  const dispositifs = (fin.classes ?? 0) - (fin.divisions ?? 0);
  const edSimule = divisions > 0 ? l.ordinaires / divisions : null;
  const s = seuilDe(reglages.seuils, l.type, l.ep);
  const diagSimule = l.diag;
  const libelleSeuil = s ? CATEGORIES_SEUIL.find((c) => c.cle === s.categorie)!.libelle : "";
  const t = seule?.tendance;
  return (
    <Fenetre titre={`${l.nom} : projection jusqu'à ${pr.cible}`} onFermer={onFermer} large>
      {!l.rpi && (
        <button type="button" className="fr-btn fr-btn--sm fr-btn--secondary fr-btn--icon-left fr-icon-file-pdf-line pj-fiche" onClick={() => onFiche(l.ecoles[0].uai)}>Fiche PDF</button>
      )}
      <p className="fr-text--sm texte-discret">
        {l.rpi ? <>Les {l.ecoles.length} écoles du RPI, additionnées. </> : null}
        Départ : rentrée {l.baseTexte} ({l.estime ? "maternelle estimée, faute de constat" : "connue niveau par niveau"}).
        {options.corriger && l.projete !== l.brut ? ` Projection corrigée du biais passé : ${nf(l.projete)} élèves au lieu de ${nf(l.brut)} ; le tableau ci-dessous montre le calcul brut.` : ""}
      </p>
      {!l.rpi && <JustesseDetail l={l} pr={pr} />}
      {(() => {
        // Les prévisions du directeur : celle de la rentrée projetée, et les passées face au constat.
        const uais = new Set(l.ecoles.map((e) => e.uai));
        const parAn = new Map<number, Prevision[]>();
        for (const p of previsions) if (uais.has(p.uai)) parAn.set(p.rentree, [...(parAn.get(p.rentree) ?? []), p]);
        const ans = [...parAn.keys()].filter((a) => parAn.get(a)!.length === uais.size).sort((a, b) => b - a);
        if (!ans.length) return null;
        return (
          <ul className="fr-text--sm pj-previsions">
            {ans.map((a) => {
              const prevu = parAn.get(a)!.reduce((s, p) => s + p.total, 0);
              const reels = l.ecoles.map((e) => e.serie.find((x) => x.an === a)?.eleves);
              const reel = reels.every((x) => x !== undefined) ? reels.reduce((s, x) => s! + x!, 0)! : null;
              const ref = a === pr.cible ? l.projete : reel;
              const notable = ref !== null && ecartNotable(prevu, ref, reglages.ecart);
              return (
                <li key={a}>
                  {notable && <span className="fr-icon-warning-fill fr-icon--xs pj-ecart--notable" aria-hidden="true" />} Prévision {l.rpi ? "des directeurs" : "du directeur"} pour {a} : <strong>{nf(prevu)}</strong> élèves
                  {a === pr.cible ? <> ; la projection en compte {nf(l.projete)} ({signe(l.projete - prevu)} par rapport à la prévision){notable ? " : écart notable" : ""}.</> : reel !== null ? <> ; constaté : {nf(reel)} ({signe(reel - prevu)} par rapport à la prévision){notable ? " : écart notable" : ""}.</> : "."}
                </li>
              );
            })}
          </ul>
        );
      })()}
      <div className="fr-table fr-table--sm fr-table--no-caption dans-le-temps__tableau">
        <div className="fr-table__wrapper">
          <div className="fr-table__container">
            <div className="fr-table__content">
              <table>
                <caption>Élèves par niveau, de {ans[0]} à {pr.cible}</caption>
                <thead>
                  <tr>
                    <th scope="col">Rentrée</th>
                    {niveaux.map((n) => <th key={n} scope="col">{LIBELLES_NIVEAUX[n]}</th>)}
                    <th scope="col">ULIS</th>
                    <th scope="col">Total</th>
                    <th scope="col" title="Classes ordinaires, plus les dispositifs ULIS ou UEMA">Classes</th>
                    <th scope="col">E/D</th>
                  </tr>
                </thead>
                <tbody>
                  {ans.map((a) => {
                    const e = l.annees.get(a)!;
                    return (
                      <tr key={a} className={e.projete ? "pj-projete" : ""}>
                        <th scope="row">{a}{e.projete ? " (projetée)" : ""}</th>
                        {niveaux.map((n) => <td key={n} className="cs-nombre">{nf(e.niveaux[n])}</td>)}
                        <td className="cs-nombre">{nf(e.ulis + e.uema)}</td>
                        <td className="cs-nombre"><strong>{nf(elevesDe(e))}</strong></td>
                        <td className="cs-nombre">{nf(e.divisions)}{e.classes !== null && e.divisions !== null && e.classes > e.divisions ? <span className="texte-discret"> + {e.classes - e.divisions}</span> : null}</td>
                        <td className="cs-nombre">{nf(edDe(e), 1)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>

      <CourbeProjection titre={`Élèves de ${l.nom}`} unite="élèves" hauteur={170} largeur={840} points={courbeLigne(l, pr, options, biaisMoyen(pr.controles))} />

      <div className="pj-detail">
        <section className="pj-detail__bloc">
          <h3 className="fr-h6 fr-mb-1w">Simuler une classe de plus ou de moins</h3>
          <div className="pj-simulation">
            <button type="button" className="fr-btn fr-btn--sm fr-btn--secondary fr-icon-subtract-line" aria-label="Une classe de moins" disabled={divisions <= 1} onClick={() => onMesure(l, -1)} />
            <span className="pj-simulation__valeur" aria-live="polite">
              <strong>{nf(divisions)}</strong> classe{divisions > 1 ? "s" : ""}
              {ecart !== 0 && <span className="texte-discret"> ({ecart > 0 ? "ouverture" : "fermeture"}{Math.abs(ecart) > 1 ? ` de ${Math.abs(ecart)}` : ""})</span>}
            </span>
            <button type="button" className="fr-btn fr-btn--sm fr-btn--secondary fr-icon-add-line" aria-label="Une classe de plus" onClick={() => onMesure(l, 1)} />
          </div>
          <p className="fr-text--xs texte-discret fr-mb-1w">La mesure est reprise dans le tableau et dans le total des classes du premier degré, en haut de la page.</p>
          {dispositifs > 0 && <p className="fr-text--xs texte-discret fr-mb-1w">Classes ordinaires, sans {dispositifs > 1 ? `les ${dispositifs} dispositifs` : "le dispositif"} ULIS ou UEMA.</p>}
          <p className="fr-mb-1w">
            En {pr.cible} : <strong>{nf(edSimule, 1)}</strong> élèves par classe
            {ecart !== 0 && <span className="texte-discret"> (au lieu de {nf(l.edAvant, 1)})</span>}.
          </p>
          {s ? (
            <>
              <p className="fr-text--sm fr-mb-1w">
                {diagSimule ? <BadgeSeuil d={diagSimule} muet /> : <span className="fr-badge fr-badge--sm fr-badge--no-icon fr-badge--success">Entre les seuils</span>}{" "}
                {diagSimule ? texteDiagnostic(diagSimule).long : null}
              </p>
              <p className="fr-text--xs texte-discret fr-mb-0">
                Seuils ({libelleSeuil}) : {s.seuil.ouverture !== null ? `ouverture au-delà de ${nf(s.seuil.ouverture, 1)}` : "pas de seuil d'ouverture"}, {s.seuil.fermeture !== null ? `fermeture en deçà de ${nf(s.seuil.fermeture, 1)}` : "pas de seuil de fermeture"} élèves par classe.
              </p>
            </>
          ) : (
            <p className="fr-text--xs texte-discret fr-mb-0">Pas de seuil saisi pour ce genre d'école (réglages de la page).</p>
          )}
          {l.fragilite.criteres.length > 0 && (
            <p className="fr-text--xs fr-mb-0 fr-mt-1w">
              <MarqueFragilite f={l.fragilite} />{" "}
              {l.fragilite.tolerance > 0 && s
                ? `Tolérance de ${nf(l.fragilite.tolerance, 1)} élève${l.fragilite.tolerance > 1 ? "s" : ""} par classe : ${(() => {
                    const a = seuilAssoupli(s.seuil, l.fragilite, reglages.fragilite);
                    return [a.ouverture !== null && a.ouverture !== s.seuil.ouverture ? `ouverture au-delà de ${nf(a.ouverture, 1)}` : "", a.fermeture !== null ? `fermeture en deçà de ${nf(a.fermeture, 1)}` : ""].filter(Boolean).join(", ");
                  })()}.`
                : l.fragilite.tolerance > 0
                  ? `Tolérance de ${nf(l.fragilite.tolerance, 1)} élève${l.fragilite.tolerance > 1 ? "s" : ""} par classe sur les seuils, quand ils seront saisis.`
                  : "Repérée, sans tolérance sur les seuils (réglages de la page)."}
            </p>
          )}
        </section>
        {origines.length > 0 && (
          <section className="pj-detail__bloc">
            <h3 className="fr-h6 fr-mb-1w">D'où viennent les CP de {pr.cible}</h3>
            <Camembert titre="Grandes sections qui arrivent au CP" parts={origines.map((o) => ({ libelle: l.ecoles.length === 1 && o.uai === l.ecoles[0].uai ? "Ses propres GS" : nom(o.uai), valeur: o.gs }))} />
            <p className="fr-text--xs texte-discret fr-mb-0">
              Grandes sections de {pr.cible - 1} (connues ou projetées){seule ? `, multipliées par le taux GS → CP de l'école (${taux(seule.taux["gs>cp"].valeur)})` : ", qui passent au CP de l'une des écoles du RPI"}.
            </p>
          </section>
        )}
      </div>

      <StructureClasses l={l} cible={pr.cible} reglages={reglages} />

      {l.rpi ? (
        <section className="pj-tiroir">
          <h3 className="fr-h6 fr-mb-1w">Les écoles du RPI</h3>
          <ul className="pj-rpi">
            {l.projections.map((p) => {
              const e = l.ecoles.find((x) => x.uai === p.uai)!;
              const fe = p.annees.get(pr.cible)!;
              return (
                <li key={p.uai}>
                  <button type="button" className="cs-tableau__ecole" onClick={() => onEcole(p.uai)}>{e.nom}</button>
                  <span className="texte-discret"> ({e.commune})</span> : {nf(elevesDe(p.annees.get(p.base)!))} → <strong>{nf(elevesDe(fe))}</strong> élèves, {nf(fe.divisions)} classe{(fe.divisions ?? 0) > 1 ? "s" : ""}
                </li>
              );
            })}
          </ul>
        </section>
      ) : seule && t ? (
        <details className="pj-tiroir" open>
          <summary>Les taux appliqués à cette école</summary>
          <table className="pj-taux">
            <thead>
              <tr>
                <th scope="col">Passage</th>
                <th scope="col">Taux</th>
                <th scope="col">D'où il vient</th>
              </tr>
            </thead>
            <tbody>
              {CLES_TAUX.filter((c) => niveaux.includes(c.split(">")[1] as never) || niveaux.includes(c.split(">")[0] as never)).map((c) => {
                const x = seule.taux[c];
                return (
                  <tr key={c}>
                    <th scope="row">{LIBELLES_TAUX[c]}</th>
                    <td className="cs-nombre">{taux(x.valeur)}</td>
                    <td className="fr-text--sm">
                      {x.source === "école"
                        ? `de l'école : ${nf(x.arrivee)} élèves arrivés pour ${nf(x.depart)} au départ (rentrées ${x.rentrees.join(", ")})`
                        : x.source === "département"
                          ? `du département (l'école n'a pas ${EFFECTIF_MIN_TAUX} élèves au départ sur ses trois derniers passages)`
                          : "par défaut : 1 (pas assez de données)"}
                    </td>
                  </tr>
                );
              })}
              {[...(seule?.naissancesPS ?? new Map<number, Rapport>())].map(([an, r]) => (
                <tr key={`n${an}`}>
                  <th scope="row">PS {an}</th>
                  <td className="cs-nombre">{taux(r.valeur)}</td>
                  <td className="fr-text--sm">
                    naissances de {l.commune} : {nf(r.de)} en {an - 4}, {nf(r.a)} en {an - 3}
                    {r.de < 40 ? `, tempérées par le département (${taux(r.departement)})` : ""}
                  </td>
                </tr>
              ))}
              <tr>
                <th scope="row">{seule?.naissancesPS.size ? "Sinon, TPS et PS" : "TPS et PS"}</th>
                <td className="cs-nombre">{signe(Math.round(t.valeur * 1000) / 10, 1)} %/an</td>
                <td className="fr-text--sm">{t.base === "aucune" ? "pas de tendance connue : effectif reconduit" : `tendance de ${t.base === "maternelle" ? "sa maternelle" : "ses élèves"} de ${t.de} à ${t.a}`}{seule?.naissancesPS.size ? " (rentrées sans naissances connues)" : ""}</td>
              </tr>
            </tbody>
          </table>
        </details>
      ) : null}
    </Fenetre>
  );
}

// ---------------------------------------------------------------------------
// Le tiroir « Méthode et paramètres »

export function MethodeProjections({ pr, onFermer }: { pr: Projections; onFermer: () => void }) {
  const biais = biaisMoyen(pr.controles);
  return (
    <PanneauLateral titre="Méthode et paramètres" sousTitre="Comment la projection est calculée" onFermer={onFermer} large>
      <div className="pj-methode">
        <h3 className="fr-h6">Le calcul</h3>
        <ol className="fr-text--sm">
          <li><strong>Glissement des cohortes</strong> : les élèves d'un niveau passent au suivant, multipliés par le <strong>taux de passage</strong> de l'école, calculé sur ses trois derniers passages additionnés (élèves arrivés au niveau suivant ÷ élèves au départ).</li>
          <li>Un taux qui repose sur moins de {EFFECTIF_MIN_TAUX} élèves n'est pas fiable : on prend celui du <strong>département</strong> (ci-dessous), et à défaut 1. Un taux est tenu entre {taux(TAUX_MIN)} et {taux(TAUX_MAX)}.</li>
          <li><strong>GS → CP</strong> : le CP d'une école vient de ses propres grandes sections et de celles des <strong>maternelles qui l'alimentent</strong> (colonne « ALIMENTE » du dernier constat).</li>
          <li><strong>TPS et PS</strong> suivent les <strong>naissances de la commune</strong> de l'école, trois ans plus tôt pour la PS, deux pour la TPS (voir ci-dessous). Faute de naissances connues, elles prolongent la tendance annuelle de la maternelle de l'école (à défaut, de tous ses élèves) sur ses trois dernières rentrées, tenue entre −{TENDANCE_MAX * 100} % et +{TENDANCE_MAX * 100} % par an.</li>
          <li><strong>ULIS, UEMA et classes</strong> restent à leur niveau de la dernière rentrée.</li>
          <li>Une école sans constat (privée, par exemple) n'a pas sa maternelle détaillée dans les données publiées : son total est réparti également entre PS, MS et GS (« maternelle estimée »). Une élémentaire dont on ne sait pas qui l'alimente garde la moyenne de ses trois derniers CP, prolongée par sa tendance.</li>
        </ol>

        <BlocNaissances utilisees={pr.naissances} />
        <BlocLogements />

        <h3 className="fr-h6">Les taux du département</h3>
        <table className="pj-taux">
          <thead>
            <tr>
              <th scope="col">Passage</th>
              <th scope="col">Taux</th>
              <th scope="col">Élèves (départ → arrivée)</th>
            </tr>
          </thead>
          <tbody>
            {CLES_TAUX.map((c) => {
              const x = pr.departement[c];
              return (
                <tr key={c}>
                  <th scope="row">{LIBELLES_TAUX[c]}</th>
                  <td className="cs-nombre">{taux(x.valeur)}</td>
                  <td className="fr-text--sm">{x.source === "défaut" ? "pas encore assez de rentrées détaillées (constats) : 1 par défaut" : `${nf(x.depart)} → ${nf(x.arrivee)}`}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <p className="fr-text--xs texte-discret">PS → MS, MS → GS et GS → CP demandent le détail de la maternelle : ils se calculent dès que deux constats successifs ont été importés.</p>

        <h3 className="fr-h6">La justesse du calcul</h3>
        <p className="fr-text--sm">
          Pour savoir ce que vaut le calcul, je le <strong>rejoue sur le passé</strong> : je me place à la rentrée précédente, je ne garde que les données connues à ce moment-là, je projette la rentrée suivante, et je compare ce résultat aux effectifs réellement constatés. Ce n'est pas la comparaison avec les prévisions des directeurs (elle a son propre bandeau, une fois les prévisions importées) : c'est le calcul jugé sur pièces.
        </p>
        <ul className="fr-text--sm">
          <li><strong>Erreur par école</strong> : l'écart moyen, en valeur absolue, entre l'effectif projeté et l'effectif réel de chaque école. Les écarts des écoles ne se compensent pas : c'est la précision à attendre pour <em>une</em> école.</li>
          <li><strong>Écart sur le total</strong> : l'écart du total projeté avec le total réel. Là, les écarts se compensent : le total est bien plus juste que chaque école prise seule. Un écart négatif veut dire que le calcul prévoyait un peu trop bas.</li>
        </ul>
        {pr.controles.length ? (
          <table className="pj-taux">
            <thead>
              <tr>
                <th scope="col">Rentrée</th>
                <th scope="col">Projeté</th>
                <th scope="col">Réel</th>
                <th scope="col">Écart sur le total</th>
                <th scope="col">Erreur par école</th>
              </tr>
            </thead>
            <tbody>
              {pr.controles.map((c: Controle) => (
                <tr key={c.an}>
                  <th scope="row">{c.an}</th>
                  <td className="cs-nombre">{nf(c.projete)}</td>
                  <td className="cs-nombre">{nf(c.reel)}</td>
                  <td className="cs-nombre">{signe(Math.round(c.biais * 1000) / 10, 1)} %</td>
                  <td className="cs-nombre">{nf(c.erreurMoyenne, 1)} élèves ({nf(c.erreurRelative * 100, 1)} %)</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="fr-text--sm texte-discret">Pas encore de rentrée à comparer.</p>
        )}
        <ul className="fr-text--sm">
          <li><strong>Fourchette</strong> : chaque projection s'entoure de l'erreur passée de l'école (à défaut, de l'erreur moyenne du département), multipliée par le nombre de rentrées projetées. Pour le total, c'est l'écart moyen passé sur le total, en valeur absolue.</li>
          <li><strong>Corriger du biais passé</strong> : si le calcul prévoyait en moyenne trop bas (ou trop haut), la projection est relevée (ou abaissée) d'autant. Avec un écart moyen de {signe(Math.round(biais * 1000) / 10, 1)} % sur le total, une projection de 100 élèves devient {nf(corriger(100, biais))}.</li>
        </ul>
      </div>
    </PanneauLateral>
  );
}

/** §FRAGILITE-MARQUE — 0.39.0 : les critères de fragilité d'une école, en une étiquette discrète. */
export function MarqueFragilite({ f }: { f: Fragilite }) {
  const t = texteCriteres(f.criteres);
  return (
    <span className="pj-fragile" title={`École fragile : ${t}${f.tolerance ? ` (tolérance de ${f.tolerance.toLocaleString("fr-FR")} élève${f.tolerance > 1 ? "s" : ""} par classe)` : ""}`}>
      <span className="fr-icon-shield-line fr-icon--xs" aria-hidden="true" />
      {t}
      {f.tolerance > 0 && <span className="pj-fragile__tol"> · −{f.tolerance.toLocaleString("fr-FR")}</span>}
    </span>
  );
}

/**
 * §STRUCTURES-DETAIL — 0.39.0 : la structure pédagogique d'une école dans le détail de sa projection :
 * la répartition proposée avec ses classes (mesure comprise), puis avec une classe de moins et une de
 * plus, et le nombre de classes que demandent les règles (§STRUCTURES).
 */
function StructureClasses({ l, cible, reglages }: { l: LigneProj; cible: number; reglages: ReglagesCS }) {
  const fin = l.annees.get(cible);
  const nb = l.divisions ?? 0;
  const calc = useMemo(() => {
    if (!fin || nb <= 0) return null;
    const eff = effectifsStructure(fin.niveaux);
    const prio = l.ep !== "";
    return {
      eff,
      moins: nb > 1 ? repartir(eff, nb - 1, reglages.structures, prio) : null,
      plus: repartir(eff, nb + 1, reglages.structures, prio),
      necessaires: classesNecessaires(eff, reglages.structures, prio),
    };
  }, [fin, nb, l.ep, reglages.structures]);
  if (!calc || !fin) return null;
  const ligne = (titre: string, n: number, st: Structure | null) => (
    <div className="pj-structure__ligne">
      <span className="pj-structure__titre">
        {titre} <span className="texte-discret">({n} classe{n > 1 ? "s" : ""})</span>
      </span>
      {st ? (
        <ol className="pj-structure__classes">
          {st.classes.map((c, k) => {
            const charge = c.eleves >= (c.parts.length >= 3 ? reglages.structures.effectifMaxMulti : reglages.structures.effectifMax) - 1;
            return (
              <li key={k} className={`pj-structure__classe${charge ? " pj-structure__classe--charge" : ""}${c.parts.length > reglages.structures.niveauxMax ? " pj-structure__classe--large" : ""}`} title={c.parts.map((p) => `${LIBELLES_STRUCTURE[p.niveau]} : ${p.eleves}`).join(", ")}>
                <span className="pj-structure__niveaux">{c.parts.map((p) => LIBELLES_STRUCTURE[p.niveau]).join("-")}</span>
                <strong>{c.eleves}</strong>
              </li>
            );
          })}
        </ol>
      ) : (
        <span className="pj-structure__impossible">Impossible : {raisonStructure(st, n, reglages.structures)}.</span>
      )}
      {st && !st.tient && <span className="pj-structure__impossible">À revoir : {raisonStructure(st, n, reglages.structures)}.</span>}
    </div>
  );
  return (
    <section className="pj-structure" aria-label="Structure des classes">
      <h3 className="fr-h6 fr-mb-1w">Structure des classes en {cible}</h3>
      <p className="fr-text--xs texte-discret fr-mb-1w">
        Les élèves projetés répartis en classes de niveaux voisins ({reglages.structures.niveauxMax} niveaux au plus, sauf classe unique ; {reglages.structures.effectifMax} élèves au plus, {reglages.structures.effectifMaxMulti} en cours à trois niveaux
        {l.ep && reglages.structures.dedoublement ? ` ; GS, CP et CE1 dédoublés à ${reglages.structures.effectifDedouble}` : ""}). Un niveau peut se partager entre deux classes. Les règles se changent dans les réglages de la page.
      </p>
      {ligne(l.mesure ? "Avec la mesure" : "Telle quelle", nb, l.structure)}
      {nb > 1 && ligne("Avec une classe de moins", nb - 1, calc.moins)}
      {ligne("Avec une classe de plus", nb + 1, calc.plus)}
      <p className="fr-text--sm fr-mb-0 fr-mt-1w">
        {calc.necessaires === null ? "Aucune répartition ne respecte ces règles." : (
          <>
            Selon ces règles, il faut au moins <strong>{calc.necessaires} classe{calc.necessaires > 1 ? "s" : ""}</strong>
            {calc.necessaires < nb ? ` : ${nb - calc.necessaires} de moins que prévu.` : calc.necessaires > nb ? ` : ${calc.necessaires - nb} de plus que prévu.` : ", autant que prévu."}
          </>
        )}
      </p>
    </section>
  );
}

/**
 * §PROJECTIONS-JUSTESSE-ECOLE — 0.39.1 : la justesse passée de l'école dans son détail : ses écarts
 * rentrée par rentrée et la marge qui en découle (§PROJECTIONS-MARGE-ECOLE).
 */
function JustesseDetail({ l, pr }: { l: LigneProj; pr: Projections }) {
  const j = justesseEcole(pr.controles, l.ecoles[0].uai, elevesDe(l.annees.get(pr.cible)!));
  const h = pr.cible - l.base;
  if (!j.ecarts.length)
    return <p className="fr-text--sm pj-justesse">Pas encore de rentrée passée pour vérifier cette école : sa marge est celle d'une école de cette taille, <strong>± {nf(j.commune)}</strong> élèves par an.</p>;
  return (
    <p className="fr-text--sm pj-justesse">
      <strong>Justesse passée de l'école</strong> : rejouée sur {j.ecarts.length} rentrée{j.ecarts.length > 1 ? "s" : ""}, la projection s'écartait du réel de{" "}
      {j.ecarts.map((x, k) => (
        <span key={x.an}>
          {k ? ", " : ""}
          <strong>{signe(x.ecart)}</strong> en {x.an}
        </span>
      ))}
      <span className="texte-discret"> (+ : projection trop haute)</span>
      . Marge retenue : <strong>± {nf(j.marge)}</strong> élève{j.marge > 1 ? "s" : ""} par an{h > 1 ? `, soit ± ${nf(j.marge * h)} à ${h} ans` : ""}
      <span className="texte-discret"> (± {nf(j.commune)} pour une école de cette taille)</span>.
      {j.sens && <> Toujours <strong>{j.sens === "dessous" ? "en dessous" : "au-dessus"}</strong> du réel : à garder en tête.</>}
    </p>
  );
}
