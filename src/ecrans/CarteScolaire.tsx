/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §CARTE-SCOLAIRE-PAGE — Version 0.34.0 (lot 22) : la page « Carte scolaire ».
 *
 * De haut en bas : la rentrée de référence et la période de comparaison ; les filtres, qui se
 * cumulent ; les chiffres clés de l'ensemble filtré et ses statistiques ; la courbe additionnée ;
 * puis deux onglets, les écoles (tableau trié d'un clic sur un en-tête) et les RPI (une ligne par
 * RPI, pour l'enquête CUE). Tout le réglage de la vue est retenu sur le poste.
 *
 * Le bouton à curseurs, en haut à droite, ouvre les réglages propres à la page (communs à toute
 * l'équipe).
 */
import { useCallback, ReactNode, useEffect, useMemo, useState } from "react";
import { BoutonAide } from "../components/Aide";
import { FenetreDansLeTemps, CourbeEcole } from "../components/HistoriqueEcole";
import { PanneauLateral } from "../components/PanneauLateral";
import { OngletColleges, useColleges } from "../components/CollegesCS";
import { OngletSecto } from "../components/SectoRuesCS";
import { OngletMesures } from "../components/MesuresDecideesCS";
import type { LigneSimulee } from "../lib/mesuresDecidees";
import { EnveloppeClasses } from "../components/EnveloppeCS";
import { Fenetre } from "../components/Fenetre";
import { VueCourbes } from "../components/VueCourbes";
import { CibleFiche, FenetreFiches } from "../components/FicheCS";
import { PresentationCS } from "../components/PresentationCS";
import { CRITERES_FRAGILITE, CritereFragilite, lireFragilite } from "../lib/fragilite";
import { lireStructures } from "../lib/structures";
import { fusionner } from "../lib/naissances";
import { useNaissancesInsee } from "../technique/naissances";
import { useTablesCS } from "../hooks/useTablesCS";
import { MethodeProjections, OngletProjections, OptionsProjection, useProjections } from "../components/ProjectionsCS";
import { useMagasin } from "../donnees/magasin";
import { useSeries } from "../hooks/useSeries";
import { estAdministrateur } from "../lib/agents";
import {
  CLE_REGLAGES_CS, construireEcoles, enTexteTabule, FILTRES_VIDES, filtrer, FiltresCS, ligne, LigneCS, lireReglagesCS, nombreFiltres, rentreeParDefaut,
  mouvements, rentreesDisponibles, rpis, serieAgregee, statistiques, Tendance, totaux, TypeEcole,
} from "../lib/carteScolaire";
import { Constat } from "../lib/constat";
import { LIBELLES_NIVEAUX, NIVEAUX_HISTORIQUE, pourcentage } from "../lib/historique";
import { biaisMoyen, changerMesure, LigneProj, lignesProjection } from "../lib/projections";
import { CATEGORIES_SEUIL, CategorieSeuil, incoherent, lireSeuils } from "../lib/seuils";
import { zonesSecteurs } from "../lib/secteurs";
import { actualiserHistorique } from "../technique/historique";
import { useFichesAnnuaire, BadgesEcole } from "./Annuaire";

const nf = (n: number | null | undefined, d = 0) => (n === null || n === undefined ? "—" : n.toLocaleString("fr-FR", { maximumFractionDigits: d }));
const signe = (n: number | null, d = 0) => (n === null ? "—" : n === 0 ? "=" : `${n > 0 ? "+" : "−"}${nf(Math.abs(n), d)}`);

const PERIODES: { ans: number; libelle: string }[] = [
  { ans: 1, libelle: "1 an" },
  { ans: 3, libelle: "3 ans" },
  { ans: 5, libelle: "5 ans" },
  { ans: 10, libelle: "10 ans" },
  { ans: 15, libelle: "15 ans" },
  { ans: 0, libelle: "Tout" },
];

type Colonne = "nom" | "circonscription" | "eleves" | "taux" | "delta" | "classes" | "ed" | "deltaEd";
type Onglet = "ecoles" | "rpi" | "projections" | "mesures" | "colleges" | "secto";

interface Vue {
  periode: number;
  ref: number;
  filtres: FiltresCS;
  tri: Colonne;
  croissant: boolean;
  onglet: Onglet;
  /** 0.35.0 : les options des projections. */
  projection: OptionsProjection;
}

const CLE_VUE = "dpm-carte-scolaire";
const VUE_DEFAUT: Vue = { periode: 3, ref: 0, filtres: FILTRES_VIDES, tri: "eleves", croissant: false, onglet: "ecoles", projection: { horizon: 1, fourchette: true, corriger: false, rpi: false, seuilsSeuls: false, photo: null, ecartsSeuls: false, mesures: {}, reserve: 0, mesuresSeules: false } };

/** La vue retenue sur le poste (période, rentrée, filtres, tri, onglet). */
function useVue(): [Vue, (m: Partial<Vue>) => void] {
  const [v, setV] = useState<Vue>(() => {
    try {
      const o = JSON.parse(localStorage.getItem(CLE_VUE) ?? "{}") as Partial<Vue>;
      return { ...VUE_DEFAUT, ...o, filtres: { ...FILTRES_VIDES, ...(o.filtres ?? {}) }, projection: { ...VUE_DEFAUT.projection, ...(o.projection ?? {}) } };
    } catch {
      return VUE_DEFAUT;
    }
  });
  const changer = (m: Partial<Vue>) =>
    setV((x) => {
      const n = { ...x, ...m };
      try {
        localStorage.setItem(CLE_VUE, JSON.stringify(n));
      } catch {
        /* sans stockage, la vue vaut pour la session */
      }
      return n;
    });
  return [v, changer];
}

/** Le dernier constat de chaque école. */
function derniersConstats(constats: Constat[]): Map<string, Constat> {
  const r = new Map<string, Constat>();
  for (const c of constats) {
    const x = r.get(c.uai);
    if (!x || c.rentree > x.rentree) r.set(c.uai, c);
  }
  return r;
}

export function CarteScolaire() {
  const m = useMagasin();
  const s = useSeries();
  const fiches = useFichesAnnuaire();
  const [vue, changer] = useVue();
  const [reglages, setReglages] = useState(false);
  const [dansLeTemps, setDansLeTemps] = useState<{ nom: string; uai: string } | null>(null);
  const [copie, setCopie] = useState("");
  const [nombre, setNombre] = useState(50);
  const [methode, setMethode] = useState(false);
  // 0.41.0 : les naissances par commune, lues auprès de l'Insee et, à défaut, importées (§NAISSANCES).
  const nInsee = useNaissancesInsee();
  const tablesCS = useTablesCS();
  const naissances = useMemo(() => fusionner(nInsee.naissances, tablesCS.naissances.n), [nInsee.naissances, tablesCS.naissances.n]);
  const pr = useProjections(s, m.constats, vue.projection.horizon, naissances);

  const secteursParCommune = useMemo(() => {
    const annee = m.secteurs.reduce((a, x) => (x.annee > a ? x.annee : a), "");
    const z = annee ? zonesSecteurs(m.secteurs, annee, fiches) : new Map();
    return new Map([...z].map(([commune, zs]) => [commune, zs.map((x: { court: string }) => x.court)]));
  }, [m.secteurs, fiches]);
  const ecoles = useMemo(() => construireEcoles(fiches, s.parEcole, derniersConstats(m.constats), secteursParCommune, s.derniere, { fermees: s.fermees, communeDe: s.communeDe, contexte: s.contexte }), [fiches, s, m.constats, secteursParCommune]);
  const rentrees = useMemo(() => rentreesDisponibles(ecoles), [ecoles]);
  const ref = rentrees.some((r) => r.an === vue.ref) ? vue.ref : rentreeParDefaut(rentrees);
  const premiere = rentrees.length ? rentrees[rentrees.length - 1].an : ref;
  const de = vue.periode ? Math.max(premiere, ref - vue.periode) : premiere;
  const partielle = rentrees.find((r) => r.an === ref)?.complete === false;

  const lignes = useMemo(() => ecoles.map((e) => ligne(e, ref, de)), [ecoles, ref, de]);
  const filtrees = useMemo(() => filtrer(lignes, vue.filtres), [lignes, vue.filtres]);
  const ensemble = useMemo(() => filtrees.map((l) => l.ecole), [filtrees]);
  // 0.35.4 : les totaux d'une rentrée passée et les courbes comptent aussi les écoles fermées
  // depuis (sinon le passé paraît plus petit qu'il n'était, et les évolutions sont faussées).
  const ensembleHisto = useMemo(() => filtrer(lignes, { ...vue.filtres, fermees: true }).map((l) => l.ecole), [lignes, vue.filtres]);
  const tRef = useMemo(() => totaux(ensembleHisto, ref), [ensembleHisto, ref]);
  const tDe = useMemo(() => totaux(ensembleHisto, de), [ensembleHisto, de]);
  const stats = useMemo(() => statistiques(filtrees, ref, de), [filtrees, ref, de]);
  // Les rentrées partielles (constat seul) ne sont pas additionnées dans la courbe : elles feraient croire à une chute.
  const courbe = useMemo(() => {
    const completes = new Set(rentrees.filter((r) => r.complete).map((r) => r.an));
    return serieAgregee(ensembleHisto).filter((a) => completes.has(a.an));
  }, [ensembleHisto, rentrees]);
  // 0.35.3 : les lignes projetées des écoles filtrées, mesures simulées comprises (onglet Projections et enveloppe de classes).
  const reglagesCS = lireReglagesCS(m.configuration[CLE_REGLAGES_CS]);
  const lignesPj = useMemo(
    () => lignesProjection(ensemble, pr, biaisMoyen(pr.controles), vue.projection, reglagesCS, vue.projection.mesures),
    [ensemble, pr, vue.projection.corriger, vue.projection.rpi, vue.projection.mesures, m.configuration[CLE_REGLAGES_CS]],
  );
  // 0.89.0 : la ligne projetée de chaque école pour un jeu de mesures (reprise des mesures simulées, §MESURES-REPRENDRE).
  const ligneDe = useCallback(
    (jeu: Record<string, number>) => {
      const ls = lignesProjection(ecoles.filter((e) => e.ouverte), pr, biaisMoyen(pr.controles), vue.projection, reglagesCS, jeu);
      return (uai: string): LigneSimulee | null => {
        const l = ls.find((x) => x.ecoles.some((e) => e.uai === uai));
        const e = l?.ecoles.find((x) => x.uai === uai);
        return l && e ? { uai, nom: e.nom, commune: e.commune, type: e.type || l.type, avant: l.divisionsAvant, apres: l.divisions } : null;
      };
    },
    [ecoles, pr, vue.projection, reglagesCS],
  );
  const completes = useMemo(() => rentrees.filter((r) => r.complete).map((r) => r.an).sort((a, b) => a - b), [rentrees]);
  const mvts = useMemo(() => mouvements(ensembleHisto, ecoles, completes, de, ref), [ensembleHisto, ecoles, completes, de, ref]);
  const [voirMouvements, setVoirMouvements] = useState(false);
  // 0.36.1 : les collèges, projetés jusqu'à la même rentrée que les écoles.
  const pc = useColleges(s.colleges, ecoles, pr.projections, m.secteurs, pr.cible, tablesCS.affectations);
  // 0.36.0 : la vue en courbes plein écran, avec une ligne projetée par école (sans regroupement des RPI).
  const [courbes, setCourbes] = useState(false);
  // 0.38.0 : les fiches PDF (département, circonscription, école).
  const [fiche, setFiche] = useState<CibleFiche | null>(null);
  // 0.38.1 : le mode présentation (et le fichier autonome « Emporter pour présenter »).
  const [presenter, setPresenter] = useState(false);
  const titreEnsemble = !nombreFiltres(vue.filtres)
    ? "Eure-et-Loir"
    : vue.filtres.circonscriptions.length === 1 && nombreFiltres(vue.filtres) === 1
      ? `Circonscription de ${vue.filtres.circonscriptions[0]}`
      : `Sélection de ${ensemble.length} école${ensemble.length > 1 ? "s" : ""}`;
  const lignesEcoles = useMemo(
    () => (courbes ? lignesProjection(ensemble, pr, biaisMoyen(pr.controles), { corriger: vue.projection.corriger, rpi: false }, reglagesCS, vue.projection.mesures) : []),
    [courbes, ensemble, pr, vue.projection.corriger, vue.projection.mesures, m.configuration[CLE_REGLAGES_CS]],
  );
  const projection = (o: Partial<OptionsProjection>) => changer({ projection: { ...vue.projection, ...o } });
  const mesurer = (l: LigneProj, delta: number) => projection({ mesures: changerMesure(vue.projection.mesures, l, delta) });
  const visibles = useMemo(() => trier(filtrees.filter((l) => l.a || vue.filtres.fermees), vue.tri, vue.croissant), [filtrees, vue.tri, vue.croissant, vue.filtres.fermees]);
  useEffect(() => setNombre(50), [vue.filtres, vue.tri, vue.croissant, ref, de]);

  const rentreeConstat = useMemo(() => m.constats.reduce((a, c) => (c.rentree > a ? c.rentree : a), ""), [m.constats]);
  const lignesRpi = useMemo(() => (rentreeConstat ? rpis(m.constats, rentreeConstat) : []), [m.constats, rentreeConstat]);
  const circonscriptions = useMemo(() => [...new Set(ecoles.filter((e) => e.ouverte && e.circonscription).map((e) => e.circonscription))].sort((a, b) => a.localeCompare(b, "fr")), [ecoles]);
  const secteurs = useMemo(() => [...new Set([...secteursParCommune.values()].flat())].sort((a, b) => a.localeCompare(b, "fr")), [secteursParCommune]);

  const filtre = (f: Partial<FiltresCS>) => changer({ filtres: { ...vue.filtres, ...f } });
  const basculer = <T,>(liste: T[], x: T) => (liste.includes(x) ? liste.filter((y) => y !== x) : [...liste, x]);
  const copier = async (texte: string, quoi: string) => {
    try {
      await navigator.clipboard.writeText(texte);
      setCopie(`${quoi} copié : collez-le dans un tableur.`);
    } catch {
      setCopie("La copie n'a pas été autorisée par le navigateur.");
    }
    window.setTimeout(() => setCopie(""), 3000);
  };
  const libellePeriode = vue.periode ? `sur ${vue.periode === 1 ? "un an" : `${vue.periode} ans`}` : `depuis ${de}`;

  return (
    <>
      <div className="entete-page entete-page--actions">
        <div>
          <h1 className="titre-page fr-mb-1w">Carte scolaire <BoutonAide cible="carte-scolaire" /></h1>
          <p className="texte-intro texte-discret fr-mb-0">Les écoles d'Eure-et-Loir dans le temps : effectifs, classes, élèves par classe, depuis la rentrée 2009.</p>
        </div>
        <div className="entete-page__boutons">
          <button type="button" className="fr-btn fr-btn--secondary fr-btn--icon-left fr-icon-line-chart-line" onClick={() => setCourbes(true)}>Courbes</button>
          <button type="button" className="fr-btn fr-btn--secondary fr-btn--icon-left fr-icon-file-pdf-line" onClick={() => setFiche({ type: vue.filtres.circonscriptions.length === 1 ? "circonscription" : "departement", nom: vue.filtres.circonscriptions[0] ?? "" } as CibleFiche)}>Fiches</button>
          <button type="button" className="fr-btn fr-btn--secondary fr-btn--icon-left fr-icon-slideshow-line" onClick={() => setPresenter(true)} disabled={!s.parEcole.size}>Présenter</button>
          <button type="button" className="fr-btn fr-btn--tertiary fr-btn--icon-left fr-icon-equalizer-line" onClick={() => setReglages(true)}>Réglages</button>
        </div>
      </div>

      {!s.parEcole.size ? (
        s.enCours ? (
          <p className="etat-vide" aria-busy="true">Lecture des effectifs publiés par le ministère…</p>
        ) : (
          <section className="bloc etat-vide-illustre">
            <span className="etat-vide-illustre__icone fr-icon-wifi-line" aria-hidden="true" />
            <p className="fr-mb-1w"><strong>Les effectifs n'ont pas pu être lus.</strong></p>
            <p className="texte-discret fr-mb-2w">{s.erreur ? `Le site du ministère : ${s.erreur}.` : "Le site du ministère ne répond pas depuis ce poste."} Réessayez dans un instant.</p>
            <button type="button" className="fr-btn fr-btn--secondary" onClick={() => void actualiserHistorique(true)}>Réessayer</button>
          </section>
        )
      ) : (
        <>
          <div className="cs-barre">
            <div className="cs-barre__rentree">
              <label className="fr-label" htmlFor="cs-rentree">Rentrée</label>
              <select id="cs-rentree" className="fr-select fr-select--sm" value={ref} onChange={(e) => changer({ ref: Number(e.target.value) })}>
                {rentrees.map((r) => (
                  <option key={r.an} value={r.an}>
                    {r.an}-{r.an + 1}{r.complete ? "" : " (partielle)"}
                  </option>
                ))}
              </select>
            </div>
            <div className="cs-barre__periode" role="group" aria-label="Comparer avec">
              <span className="cs-barre__libelle">Comparer</span>
              {PERIODES.map((p) => (
                <button key={p.ans} type="button" aria-pressed={vue.periode === p.ans} onClick={() => changer({ periode: p.ans })}>{p.libelle}</button>
              ))}
            </div>
          </div>
          {partielle && (
            <p className="fr-text--sm cs-avertissement">
              <span className="fr-icon-warning-line fr-icon--sm" aria-hidden="true" /> La rentrée {ref} n'est connue que par le constat importé (écoles publiques seulement) : les totaux ne se comparent pas aux autres rentrées.
            </p>
          )}

          <Filtres
            filtres={vue.filtres}
            circonscriptions={circonscriptions}
            secteurs={secteurs}
            onFiltre={filtre}
            onBasculer={basculer}
            onEffacer={() => changer({ filtres: FILTRES_VIDES })}
          />

          <section className="cs-chiffres" aria-label="Chiffres clés">
            <Chiffre titre="Élèves" valeur={nf(tRef.eleves)} ecart={tDe.eleves ? pourcentage((tRef.eleves - tDe.eleves) / tDe.eleves) : ""} detail={`${signe(tRef.eleves - tDe.eleves)} ${libellePeriode}`} sens={tRef.eleves - tDe.eleves} />
            <Chiffre titre="Classes" valeur={nf(tRef.divisions)} ecart={signe(tRef.divisions - tDe.divisions)} detail={`${libellePeriode}${tRef.classes > tRef.divisions ? ` · et ${nf(tRef.classes - tRef.divisions)} ULIS` : ""}`} sens={tRef.divisions - tDe.divisions} neutre />
            <Chiffre titre="Élèves par classe" valeur={nf(tRef.ed, 2)} ecart={tRef.ed !== null && tDe.ed !== null ? signe(Math.round((tRef.ed - tDe.ed) * 100) / 100, 2) : ""} detail={`${libellePeriode} · hors ULIS`} sens={0} neutre />
            {(() => {
              const f = mvts.filter((x) => x.sens === "fermeture");
              const o = mvts.filter((x) => x.sens === "ouverture");
              const reg = f.filter((x) => x.partenaire).length;
              const texte = [
                f.length ? `${f.length} fermeture${f.length > 1 ? "s" : ""}${reg ? ` (dont ${reg} regroupement${reg > 1 ? "s" : ""})` : ""}` : "",
                o.length ? `${o.length} ouverture${o.length > 1 ? "s" : ""}` : "",
              ].filter(Boolean).join(", ") || "ni fermeture ni ouverture";
              return (
                <Chiffre
                  titre="Écoles"
                  valeur={nf(tRef.ecoles)}
                  ecart={signe(tRef.ecoles - tDe.ecoles)}
                  detail={`${libellePeriode} : ${texte}`}
                  sens={0}
                  neutre
                  action={mvts.length ? <button type="button" className="lien-bouton pj-comment" onClick={() => setVoirMouvements(true)}>Voir lesquelles</button> : undefined}
                />
              );
            })()}
          </section>

          <section className="cs-stats" aria-label="Statistiques de l'ensemble">
            <Stat valeur={`${stats.hausses}`} libelle={`école${stats.hausses > 1 ? "s" : ""} en hausse`} icone="fr-icon-arrow-up-line" ton="hausse" />
            <Stat valeur={`${stats.baisses}`} libelle={`en baisse`} icone="fr-icon-arrow-down-line" ton="baisse" />
            <Stat valeur={`${stats.stables}`} libelle="stables (±2 %)" />
            <Stat valeur={part(stats.rep + stats.repPlus, stats.ecoles)} libelle={`en éducation prioritaire (${stats.repPlus} REP+, ${stats.rep} REP)`} />
            {stats.avecMilieu > 0 && <Stat valeur={part(stats.rurales, stats.avecMilieu)} libelle={`rurales (${stats.ter} en TER, ${stats.rpi} en RPI)`} titre="Parmi les écoles du dernier constat importé" />}
            <Stat valeur={`${stats.classesUniques}`} libelle={`classe${stats.classesUniques > 1 ? "s" : ""} unique${stats.classesUniques > 1 ? "s" : ""}`} />
            {stats.ipsMin !== null && <Stat valeur={`${nf(stats.ipsMin, 1)} – ${nf(stats.ipsMax, 1)}`} libelle={`IPS (écart ${nf((stats.ipsMax ?? 0) - stats.ipsMin, 1)}, médiane ${nf(stats.ipsMediane, 1)})`} titre="Indice de position sociale, d'après le dernier constat" />}
          </section>

          <EnveloppeClasses
            ensemble={ensembleHisto}
            completes={completes}
            ref={ref}
            de={de}
            libellePeriode={libellePeriode}
            lignes={lignesPj}
            cible={pr.cible}
            mesures={vue.projection.mesures}
            reserve={vue.projection.reserve}
            filtre={nombreFiltres(vue.filtres) > 0}
            onReserve={(reserve) => projection({ reserve })}
            onMesures={(mesures, reserve) => projection(reserve === undefined ? { mesures } : { mesures, reserve })}
            onVoirMesures={() => {
              changer({ onglet: "projections", projection: { ...vue.projection, mesuresSeules: true } });
              window.setTimeout(() => document.querySelector(".cs-onglets")?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
            }}
          />

          <section className="bloc cs-courbe" aria-label="Évolution de l'ensemble">
            <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline fr-btn--icon-left fr-icon-fullscreen-line cs-courbe__plein" onClick={() => setCourbes(true)}>Plein écran</button>
            <CourbeEcole serie={courbe} edDepartement={s.edDepartement} largeur={1100} />
          </section>

          <div className="cs-onglets" role="tablist" aria-label="Affichage">
            <button type="button" role="tab" aria-selected={vue.onglet === "ecoles"} onClick={() => changer({ onglet: "ecoles" })}>
              <span className="fr-icon-school-line fr-icon--sm" aria-hidden="true" /> Écoles <span className="cs-onglets__compte">{visibles.length}</span>
            </button>
            <button type="button" role="tab" aria-selected={vue.onglet === "rpi"} onClick={() => changer({ onglet: "rpi" })}>
              <span className="fr-icon-community-line fr-icon--sm" aria-hidden="true" /> RPI <span className="cs-onglets__compte">{lignesRpi.length}</span>
            </button>
            <button type="button" role="tab" aria-selected={vue.onglet === "projections"} onClick={() => changer({ onglet: "projections" })}>
              <span className="fr-icon-calendar-event-line fr-icon--sm" aria-hidden="true" /> Projections <span className="cs-onglets__compte">{pr.cible || "—"}</span>
            </button>
            <button type="button" role="tab" aria-selected={vue.onglet === "mesures"} onClick={() => changer({ onglet: "mesures" })}>
              <span className="fr-icon-survey-line fr-icon--sm" aria-hidden="true" /> Mesures
            </button>
            <button type="button" role="tab" aria-selected={vue.onglet === "colleges"} onClick={() => changer({ onglet: "colleges" })}>
              <span className="fr-icon-building-line fr-icon--sm" aria-hidden="true" /> Collèges <span className="cs-onglets__compte">{s.colleges.length || "—"}</span>
            </button>
            <button type="button" role="tab" aria-selected={vue.onglet === "secto"} onClick={() => changer({ onglet: "secto" })}>
              <span className="fr-icon-road-map-line fr-icon--sm" aria-hidden="true" /> Sectorisation
            </button>
            {vue.onglet !== "projections" && vue.onglet !== "mesures" && vue.onglet !== "colleges" && vue.onglet !== "secto" && <span className="cs-onglets__actions">
              {copie && <span className="fr-text--xs texte-discret" role="status">{copie}</span>}
              <button
                type="button"
                className="fr-btn fr-btn--sm fr-btn--tertiary fr-btn--icon-left fr-icon-clipboard-line"
                onClick={() => void (vue.onglet === "ecoles" ? copier(texteEcoles(visibles, ref, de), "Le tableau des écoles est") : copier(texteRpi(lignesRpi), "Le tableau des RPI est"))}
              >
                Copier le tableau
              </button>
            </span>}
          </div>

          {vue.onglet === "mesures" ? (
            <OngletMesures ecoles={ecoles} constats={m.constats} cible={pr.cible} simulees={vue.projection.mesures} scenarios={tablesCS.scenarios} ligneDe={ligneDe} />
          ) : vue.onglet === "secto" ? (
            <OngletSecto colleges={s.colleges} secteurs={m.secteurs} affectations={tablesCS.affectations} onAffecte={tablesCS.recharger} />
          ) : vue.onglet === "colleges" ? (
            <OngletColleges liste={s.colleges} pc={pc} cible={pr.cible} secteursImportes={m.secteurs.some((x) => x.uai)} affectations={tablesCS.affectations} sansSecto={tablesCS.sansSecto} onRecharger={tablesCS.recharger} />
          ) : vue.onglet === "projections" ? (
            <OngletProjections ecoles={ensemble} ecolesHisto={ensembleHisto} toutes={lignesPj} completes={completes} pr={pr} options={vue.projection} reglages={reglagesCS} onOptions={projection} onMesure={mesurer} onMethode={() => setMethode(true)} onReglages={() => setReglages(true)} onFiche={(uai) => setFiche({ type: "ecole", uai })} titreEnsemble={titreEnsemble} />
          ) : vue.onglet === "ecoles" ? (
            visibles.length === 0 ? (
              <p className="etat-vide">Aucune école ne passe ces filtres.</p>
            ) : (
              <>
                <TableauEcoles lignes={visibles.slice(0, nombre)} ref_={ref} de={de} tri={vue.tri} croissant={vue.croissant} onTri={(c) => changer(c === vue.tri ? { croissant: !vue.croissant } : { tri: c, croissant: c === "nom" || c === "circonscription" })} onOuvrir={(l) => setDansLeTemps({ nom: l.ecole.nom, uai: l.ecole.uai })} />
                {visibles.length > nombre && (
                  <button type="button" className="fr-btn fr-btn--tertiary fr-mt-2w" onClick={() => setNombre(nombre + 50)}>
                    Afficher les {Math.min(50, visibles.length - nombre)} suivantes ({visibles.length - nombre} restantes)
                  </button>
                )}
              </>
            )
          ) : (
            <TableauRpi lignes={lignesRpi} rentree={rentreeConstat} />
          )}

          <p className="fr-text--xs texte-discret fr-mt-2w">
            Sources : DEPP, « Effectifs d'élèves par niveau et nombre de classes par école » (data.education.gouv.fr, licence ouverte), relevé à la mi-septembre, rentrées 2009 à {s.parEcole.size ? s.derniere : ""} ; constats de rentrée importés, qui font foi pour leur rentrée. Élèves par classe : sans les élèves d'ULIS, d'UEEA ou d'UEMA, ni ces dispositifs dans les classes.
          </p>
        </>
      )}

      {reglages && <ReglagesCarteScolaire onFermer={() => setReglages(false)} />}
      {courbes && (
        <VueCourbes
          ecoles={ensembleHisto}
          lignes={lignesEcoles}
          completes={completes}
          pr={pr}
          corriger={vue.projection.corriger}
          biais={biaisMoyen(pr.controles)}
          filtre={nombreFiltres(vue.filtres) > 0}
          colleges={s.colleges}
          pc={pc}
          naissances={naissances}
          onFermer={() => setCourbes(false)}
        />
      )}
      {presenter && (
        <PresentationCS
          titreEnsemble={titreEnsemble}
          ecolesHisto={ensembleHisto}
          lignes={lignesPj}
          completes={completes}
          pr={pr}
          options={vue.projection}
          reglages={reglagesCS}
          colleges={s.colleges}
          pc={pc}
          avecColleges={!nombreFiltres(vue.filtres)}
          onFermer={() => setPresenter(false)}
        />
      )}
      {fiche && (
        <FenetreFiches
          cibleInitiale={fiche}
          ecoles={ecoles}
          ecolesHisto={filtrer(lignes, { ...FILTRES_VIDES, fermees: true }).map((l) => l.ecole)}
          completes={completes}
          pr={pr}
          options={vue.projection}
          reglages={reglagesCS}
          previsions={tablesCS.previsions}
          mesures={vue.projection.mesures}
          colleges={s.colleges}
          pc={pc}
          onFermer={() => setFiche(null)}
        />
      )}
      {voirMouvements && (
        <Fenetre titre={`Écoles fermées et ouvertes, ${libellePeriode}`} onFermer={() => setVoirMouvements(false)} large>
          <p className="fr-text--sm">
            École par école, d'après les effectifs publiés : une école est <strong>fermée</strong> à la première rentrée où elle n'apparaît plus, <strong>ouverte</strong> à la première où elle apparaît. Quand une autre école de la même commune reprend au moins la moitié de ses élèves la même rentrée, c'est très probablement un <strong>regroupement</strong> administratif (une maternelle et une élémentaire devenues une école primaire, par exemple) plutôt qu'une fermeture de locaux.
          </p>
          <div className="fr-table fr-table--sm fr-table--no-caption dans-le-temps__tableau">
            <div className="fr-table__wrapper">
              <div className="fr-table__container">
                <div className="fr-table__content">
                  <table>
                    <caption>Écoles fermées et ouvertes</caption>
                    <thead>
                      <tr>
                        <th scope="col">Rentrée</th>
                        <th scope="col">École</th>
                        <th scope="col">Élèves</th>
                        <th scope="col">Ce qui s'est passé</th>
                      </tr>
                    </thead>
                    <tbody>
                      {mvts.map((x) => (
                        <tr key={`${x.ecole.uai}-${x.sens}`}>
                          <th scope="row">{x.an}</th>
                          <td>
                            {x.ecole.nom}
                            <span className="cs-tableau__commune">{x.ecole.commune || "commune inconnue"} · {x.ecole.uai}</span>
                          </td>
                          <td className="cs-nombre">{nf(x.eleves)}</td>
                          <td className="fr-text--sm">
                            {x.sens === "fermeture"
                              ? x.partenaire
                                ? <><span className="fr-badge fr-badge--sm fr-badge--no-icon">Regroupement</span> élèves repris par {x.partenaire.nom}</>
                                : <span className="fr-badge fr-badge--sm fr-badge--no-icon fr-badge--warning">Fermeture</span>
                              : x.partenaire
                                ? <><span className="fr-badge fr-badge--sm fr-badge--no-icon">Scission</span> élèves venus de {x.partenaire.nom}</>
                                : <span className="fr-badge fr-badge--sm fr-badge--no-icon fr-badge--info">Ouverture</span>}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
          <p className="fr-text--xs texte-discret">Les écoles privées hors contrat n'apparaissent pas dans les effectifs publiés par le ministère : elles ne comptent ni ici, ni dans les autres chiffres de la page.</p>
        </Fenetre>
      )}
      {methode && <MethodeProjections pr={pr} onFermer={() => setMethode(false)} />}
      {dansLeTemps && <FenetreDansLeTemps nom={dansLeTemps.nom} uai={dansLeTemps.uai} series={s} onFermer={() => setDansLeTemps(null)} />}
    </>
  );
}

const part = (n: number, sur: number) => (sur ? `${Math.round((n / sur) * 100)} %` : "—");

function Chiffre({ titre, valeur, ecart, detail, sens, neutre = false, action }: { titre: string; valeur: string; ecart: string; detail: string; sens: number; neutre?: boolean; action?: ReactNode }) {
  const ton = neutre || !sens ? "" : sens > 0 ? " cs-chiffre__ecart--hausse" : " cs-chiffre__ecart--baisse";
  return (
    <div className="cs-chiffre">
      <span className="cs-chiffre__titre">{titre}</span>
      <span className="cs-chiffre__valeur">{valeur}</span>
      <span className={`cs-chiffre__ecart${ton}`}>
        {ecart && <strong>{ecart}</strong>} {detail}
        {action && <> {action}</>}
      </span>
    </div>
  );
}

function Stat({ valeur, libelle, icone, ton, titre }: { valeur: string; libelle: string; icone?: string; ton?: Tendance; titre?: string }) {
  return (
    <p className={`cs-stat${ton ? ` cs-stat--${ton}` : ""}`} title={titre}>
      {icone && <span className={`${icone} fr-icon--sm`} aria-hidden="true" />}
      <strong>{valeur}</strong> {libelle}
    </p>
  );
}

// ---------------------------------------------------------------------------
// Filtres

const TYPES: [Exclude<TypeEcole, "">, string][] = [
  ["maternelle", "Maternelles"],
  ["elementaire", "Élémentaires"],
  ["primaire", "Primaires"],
];
const EP: ["REP+" | "REP" | "hors", string][] = [
  ["REP+", "REP+"],
  ["REP", "REP"],
  ["hors", "Hors éducation prioritaire"],
];
const TERRITOIRES: ["rural" | "ter" | "rpi" | "unique", string][] = [
  ["rural", "Rurales"],
  ["ter", "TER"],
  ["rpi", "En RPI"],
  ["unique", "Classe unique"],
];
const TENDANCES: [Tendance, string, string][] = [
  ["hausse", "En hausse", "fr-icon-arrow-up-line"],
  ["baisse", "En baisse", "fr-icon-arrow-down-line"],
  ["stable", "Stables", "fr-icon-subtract-line"],
];

function Filtres({
  filtres: f, circonscriptions, secteurs, onFiltre, onBasculer, onEffacer,
}: {
  filtres: FiltresCS;
  circonscriptions: string[];
  secteurs: string[];
  onFiltre: (f: Partial<FiltresCS>) => void;
  onBasculer: <T>(liste: T[], x: T) => T[];
  onEffacer: () => void;
}) {
  // Fermés au départ pour ne pas charger la page, sauf s'il y a des filtres actifs (ils se voient alors).
  const n = nombreFiltres(f);
  const [ouvert, setOuvert] = useState(n > 0);
  const tag = (actif: boolean, libelle: string, action: () => void, icone?: string) => (
    <li key={libelle}>
      <button type="button" className={`fr-tag fr-tag--sm${icone ? ` ${icone} fr-tag--icon-left` : ""}`} aria-pressed={actif} onClick={action}>{libelle}</button>
    </li>
  );
  return (
    <section className="cs-filtres" aria-label="Filtres">
      <div className="cs-filtres__tete">
        <div className="fr-search-bar cs-filtres__recherche" role="search">
          <label className="fr-label" htmlFor="cs-recherche">Rechercher une école ou une commune</label>
          <input className="fr-input" id="cs-recherche" type="search" placeholder="École, commune ou UAI" value={f.recherche} onChange={(e) => onFiltre({ recherche: e.target.value })} />
        </div>
        <button type="button" className={`fr-btn fr-btn--sm fr-btn--tertiary fr-btn--icon-left fr-icon-filter-line`} aria-expanded={ouvert} onClick={() => setOuvert(!ouvert)}>
          Filtres{n ? ` (${n})` : ""}
        </button>
        {n > 0 && <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline fr-btn--icon-left fr-icon-close-circle-line" onClick={onEffacer}>Tout effacer</button>}
      </div>
      {ouvert && (
        <div className="cs-filtres__groupes">
          {circonscriptions.length > 0 && (
            <div className="cs-filtres__groupe">
              <span className="cs-filtres__titre">Circonscription</span>
              <ul className="fr-tags-group">{circonscriptions.map((c) => tag(f.circonscriptions.includes(c), c, () => onFiltre({ circonscriptions: onBasculer(f.circonscriptions, c) })))}</ul>
            </div>
          )}
          {secteurs.length > 0 && (
            <div className="cs-filtres__groupe">
              <label className="cs-filtres__titre" htmlFor="cs-secteur">Secteur de collège</label>
              <select id="cs-secteur" className="fr-select fr-select--sm cs-filtres__select" value={f.secteur} onChange={(e) => onFiltre({ secteur: e.target.value })}>
                <option value="">Tous les secteurs</option>
                {secteurs.map((x) => <option key={x} value={x}>{x}</option>)}
              </select>
            </div>
          )}
          <div className="cs-filtres__groupe">
            <span className="cs-filtres__titre">École</span>
            <ul className="fr-tags-group">
              {(["Public", "Privé"] as const).map((x) => tag(f.statuts.includes(x), x === "Public" ? "Publiques" : "Privées", () => onFiltre({ statuts: onBasculer(f.statuts, x) })))}
              {TYPES.map(([x, l]) => tag(f.types.includes(x), l, () => onFiltre({ types: onBasculer(f.types, x) })))}
            </ul>
          </div>
          <div className="cs-filtres__groupe">
            <span className="cs-filtres__titre">Territoire</span>
            <ul className="fr-tags-group">
              {EP.map(([x, l]) => tag(f.ep.includes(x), l, () => onFiltre({ ep: onBasculer(f.ep, x) })))}
              {TERRITOIRES.map(([x, l]) => tag(f.territoires.includes(x), l, () => onFiltre({ territoires: onBasculer(f.territoires, x) })))}
            </ul>
          </div>
          <div className="cs-filtres__groupe">
            <span className="cs-filtres__titre">Évolution</span>
            <ul className="fr-tags-group">
              {TENDANCES.map(([x, l, i]) => tag(f.tendances.includes(x), l, () => onFiltre({ tendances: onBasculer(f.tendances, x) }), i))}
              {tag(f.fermees, "Avec les écoles fermées", () => onFiltre({ fermees: !f.fermees }))}
            </ul>
          </div>
        </div>
      )}
    </section>
  );
}

// ---------------------------------------------------------------------------
// Tableaux

function valeurTri(l: LigneCS, c: Colonne): number | string | null {
  switch (c) {
    case "nom":
      return l.ecole.nom;
    case "circonscription":
      return l.ecole.circonscription;
    case "eleves":
      return l.a?.eleves ?? null;
    case "taux":
      return l.taux;
    case "delta":
      return l.delta;
    case "classes":
      return l.a?.classes ?? null;
    case "ed":
      return l.a?.ed ?? null;
    case "deltaEd":
      return l.deltaEd;
  }
}

function trier(lignes: LigneCS[], c: Colonne, croissant: boolean): LigneCS[] {
  const sens = croissant ? 1 : -1;
  return [...lignes].sort((a, b) => {
    const va = valeurTri(a, c);
    const vb = valeurTri(b, c);
    if (va === null || va === "" || vb === null || vb === "") return va === null || va === "" ? (vb === null || vb === "" ? 0 : 1) : -1;
    return sens * (typeof va === "string" ? va.localeCompare(vb as string, "fr") : va - (vb as number));
  });
}

const COLONNES: { id: Colonne; libelle: string; titre?: string }[] = [
  { id: "nom", libelle: "École" },
  { id: "circonscription", libelle: "Circonscription" },
  { id: "eleves", libelle: "Élèves" },
  { id: "taux", libelle: "Évolution" },
  { id: "delta", libelle: "Écart" },
  { id: "classes", libelle: "Classes" },
  { id: "ed", libelle: "E/D", titre: "Élèves par classe, hors ULIS" },
  { id: "deltaEd", libelle: "Écart E/D" },
];

function TableauEcoles({ lignes, ref_, de, tri, croissant, onTri, onOuvrir }: { lignes: LigneCS[]; ref_: number; de: number; tri: Colonne; croissant: boolean; onTri: (c: Colonne) => void; onOuvrir: (l: LigneCS) => void }) {
  return (
    <div className="fr-table fr-table--sm fr-table--no-caption cs-tableau">
      <div className="fr-table__wrapper">
        <div className="fr-table__container">
          <div className="fr-table__content">
            <table>
              <caption>Écoles, rentrée {ref_} comparée à {de}</caption>
              <thead>
                <tr>
                  {COLONNES.map((c) => (
                    <th key={c.id} scope="col" aria-sort={tri === c.id ? (croissant ? "ascending" : "descending") : undefined} title={c.titre}>
                      <button type="button" className="cs-tableau__tri" onClick={() => onTri(c.id)}>
                        {c.libelle}
                        <span className={`fr-icon--xs ${tri === c.id ? (croissant ? "fr-icon-arrow-up-s-line" : "fr-icon-arrow-down-s-line") : "fr-icon-arrow-up-down-line cs-tableau__tri-repos"}`} aria-hidden="true" />
                      </button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {lignes.map((l) => (
                  <tr key={l.ecole.uai} className={l.a ? "" : "cs-tableau__fermee"}>
                    <th scope="row">
                      <button type="button" className="cs-tableau__ecole" onClick={() => onOuvrir(l)} title="Voir dans le temps">
                        {l.ecole.nom}
                      </button>
                      <BadgesEcole badges={l.ecole.badges} />
                      <span className="cs-tableau__commune">
                        {l.ecole.commune}
                        {l.ecole.cle && (
                          <>
                            {" · "}
                            <a href={`#/annuaire/${encodeURIComponent(l.ecole.cle)}`}>fiche</a>
                          </>
                        )}
                      </span>
                    </th>
                    <td>{l.ecole.circonscription || "—"}</td>
                    <td className="cs-nombre">{nf(l.a?.eleves)}</td>
                    <td className={`cs-nombre${l.tendance && l.tendance !== "stable" ? ` cs-${l.tendance}` : ""}`}>{l.taux === null ? "—" : pourcentage(l.taux)}</td>
                    <td className="cs-nombre">{signe(l.delta)}</td>
                    <td className="cs-nombre">{nf(l.a?.classes)}</td>
                    <td className="cs-nombre">{nf(l.a?.ed, 1)}</td>
                    <td className="cs-nombre">{signe(l.deltaEd, 1)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}

function texteEcoles(lignes: LigneCS[], ref: number, de: number): string {
  return enTexteTabule(
    ["UAI", "École", "Commune", "Circonscription", "Statut", `Élèves ${ref}`, `Élèves ${de}`, "Écart", "Évolution (%)", `Classes ${ref}`, `E/D ${ref}`, `E/D ${de}`, "Marques"],
    lignes.map((l) => [
      l.ecole.uai, l.ecole.nom, l.ecole.commune, l.ecole.circonscription, l.ecole.statut, l.a?.eleves, l.de?.eleves, l.delta,
      l.taux === null ? null : Math.round(l.taux * 1000) / 10, l.a?.classes, l.a?.ed, l.de?.ed, l.ecole.badges.map((b) => b.libelle).join(" "),
    ]),
  );
}

function TableauRpi({ lignes, rentree }: { lignes: ReturnType<typeof rpis>; rentree: string }) {
  if (!rentree) return <p className="etat-vide">Les RPI viennent du constat de rentrée : importez-le depuis l'annuaire (bouton « Importer un constat »).</p>;
  if (!lignes.length) return <p className="etat-vide">Aucun RPI dans le constat {rentree}.</p>;
  const niveaux = NIVEAUX_HISTORIQUE.filter((n) => lignes.some((l) => l.niveaux[n] > 0));
  return (
    <>
      <p className="fr-text--sm texte-discret fr-mb-1w">Constat de la rentrée {rentree} : effectifs additionnés des écoles de chaque RPI.</p>
      <div className="fr-table fr-table--sm fr-table--no-caption cs-tableau">
        <div className="fr-table__wrapper">
          <div className="fr-table__container">
            <div className="fr-table__content">
              <table>
                <caption>RPI, constat {rentree}</caption>
                <thead>
                  <tr>
                    <th scope="col">RPI</th>
                    {niveaux.map((n) => <th key={n} scope="col">{LIBELLES_NIVEAUX[n]}</th>)}
                    <th scope="col">Maternelle</th>
                    <th scope="col">Élémentaire</th>
                    <th scope="col">ULIS</th>
                    <th scope="col">Total</th>
                    <th scope="col" title="Classes ordinaires, sans les regroupements ULIS">Classes</th>
                    <th scope="col" title="Élèves par classe, sans les élèves d'ULIS et d'UEMA">E/D</th>
                  </tr>
                </thead>
                <tbody>
                  {lignes.map((l) => (
                    <tr key={l.code}>
                      <th scope="row">
                        <strong>{l.code}</strong>
                        <span className="cs-tableau__commune">{l.ecoles.map((e) => `${e.nom} (${e.commune})`).join(" · ")}</span>
                      </th>
                      {niveaux.map((n) => <td key={n} className="cs-nombre">{nf(l.niveaux[n])}</td>)}
                      <td className="cs-nombre">{nf(l.maternelle)}</td>
                      <td className="cs-nombre">{nf(l.elementaire)}</td>
                      <td className="cs-nombre">{nf(l.ulis)}</td>
                      <td className="cs-nombre"><strong>{nf(l.eleves)}</strong></td>
                      <td className="cs-nombre">{nf(l.divisions)}{l.classes > l.divisions ? <span className="texte-discret"> + {l.classes - l.divisions}</span> : null}</td>
                      <td className="cs-nombre">{nf(l.ed, 2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}

function texteRpi(lignes: ReturnType<typeof rpis>): string {
  return enTexteTabule(
    ["RPI", "Écoles", ...NIVEAUX_HISTORIQUE.map((n) => LIBELLES_NIVEAUX[n]), "Maternelle", "Élémentaire", "ULIS", "UEMA", "Total", "Classes ordinaires", "Regroupements ULIS", "E/D"],
    lignes.map((l) => [l.code, l.ecoles.map((e) => `${e.nom} (${e.uai})`).join(" ; "), ...NIVEAUX_HISTORIQUE.map((n) => l.niveaux[n]), l.maternelle, l.elementaire, l.ulis, l.uema, l.eleves, l.divisions, l.classes - l.divisions, l.ed]),
  );
}

// ---------------------------------------------------------------------------
// Réglages

/** §CARTE-SCOLAIRE-REGLAGES — Les réglages de la page, communs à l'équipe (l'administrateur les modifie). */
function ReglagesCarteScolaire({ onFermer }: { onFermer: () => void }) {
  const m = useMagasin();
  const admin = estAdministrateur(m.moiReel) && !m.enTantQue;
  const actuels = lireReglagesCS(m.configuration[CLE_REGLAGES_CS]);
  const [seuil, setSeuil] = useState(String(actuels.seuilRangs));
  const texte = (n: number | null) => (n === null ? "" : String(n).replace(".", ","));
  const [seuils, setSeuils] = useState<Record<CategorieSeuil, { ouverture: string; fermeture: string }>>(
    () => Object.fromEntries(CATEGORIES_SEUIL.map((c) => [c.cle, { ouverture: texte(actuels.seuils[c.cle].ouverture), fermeture: texte(actuels.seuils[c.cle].fermeture) }])) as Record<CategorieSeuil, { ouverture: string; fermeture: string }>,
  );
  const [vigilance, setVigilance] = useState(texte(actuels.vigilance));
  const [ecartEleves, setEcartEleves] = useState(String(actuels.ecart.eleves));
  const [mention, setMention] = useState(actuels.mention);
  const [ecartPart, setEcartPart] = useState(texte(Math.round(actuels.ecart.part * 1000) / 10));
  // 0.39.0 : les écoles fragiles (§FRAGILITE).
  const [tolerances, setTolerances] = useState<Record<CritereFragilite, string>>(() => Object.fromEntries(CRITERES_FRAGILITE.map((c) => [c.cle, texte(actuels.fragilite.tolerances[c.cle])])) as Record<CritereFragilite, string>);
  const [ipsFaible, setIpsFaible] = useState(texte(actuels.fragilite.ipsFaible));
  const [plafond, setPlafond] = useState(texte(actuels.fragilite.plafond));
  const [fragOuvertures, setFragOuvertures] = useState(actuels.fragilite.ouvertures);
  // 0.39.0 : la structure pédagogique (§STRUCTURES).
  const [st, setSt] = useState(() => ({ niveauxMax: String(actuels.structures.niveauxMax), effectifMax: String(actuels.structures.effectifMax), effectifMaxMulti: String(actuels.structures.effectifMaxMulti), effectifDedouble: String(actuels.structures.effectifDedouble) }));
  const [dedoublement, setDedoublement] = useState(actuels.structures.dedoublement);
  const [etat, setEtat] = useState("");
  // Une valeur saisie mais illisible (hors de 1 à 50) est signalée plutôt qu'ignorée en silence.
  const lus = lireSeuils(seuils);
  const illisibles = CATEGORIES_SEUIL.flatMap((c) => (["ouverture", "fermeture"] as const).filter((k) => seuils[c.cle][k].trim() && lus[c.cle][k] === null).map((k) => `${c.cle}-${k}`));
  const incoherents = CATEGORIES_SEUIL.filter((c) => incoherent(lus[c.cle])).map((c) => c.cle);
  const enregistrer = async () => {
    const n = Math.round(Number(seuil));
    if (!Number.isFinite(n) || n < 0 || n > 500) return setEtat("La taille minimale doit être un nombre entre 0 et 500.");
    if (illisibles.length) return setEtat("Un seuil doit être un nombre d'élèves par classe entre 1 et 50 (par exemple 26 ou 25,5).");
    if (incoherents.length) return setEtat("Pour chaque ligne, le seuil de fermeture doit être inférieur au seuil d'ouverture.");
    const v = Number(vigilance.replace(",", "."));
    if (!Number.isFinite(v) || v < 0 || v > 5) return setEtat("La marge de vigilance doit être comprise entre 0 et 5 élèves par classe.");
    const ee = Number(ecartEleves.replace(",", "."));
    const ep = Number(ecartPart.replace(",", ".").replace("%", ""));
    if (!Number.isFinite(ee) || ee < 0 || ee > 100 || !Number.isFinite(ep) || ep < 0 || ep > 100) return setEtat("L'écart signalé se donne en élèves (0 à 100) et en pourcentage (0 à 100).");
    const nb = (x: string) => Number(x.replace(",", "."));
    if (CRITERES_FRAGILITE.some((c) => !(nb(tolerances[c.cle] || "0") >= 0 && nb(tolerances[c.cle] || "0") <= 5))) return setEtat("Une tolérance se donne en élèves par classe, de 0 à 5 (par exemple 1 ou 0,5).");
    if (!(nb(plafond) >= 0 && nb(plafond) <= 10)) return setEtat("Le plafond de la tolérance se donne en élèves par classe, de 0 à 10.");
    if (!(nb(ipsFaible) >= 40 && nb(ipsFaible) <= 160)) return setEtat("Le seuil d'IPS faible doit être compris entre 40 et 160.");
    const ent = (x: string, a: number, b: number) => Number.isInteger(Number(x)) && Number(x) >= a && Number(x) <= b;
    if (!ent(st.niveauxMax, 1, 9)) return setEtat("Le nombre de niveaux par classe doit être un entier de 1 à 9.");
    if (!ent(st.effectifMax, 5, 40) || !ent(st.effectifMaxMulti, 5, 40) || !ent(st.effectifDedouble, 5, 30)) return setEtat("Les effectifs maximaux d'une classe sont des nombres entiers d'élèves (5 à 40).");
    const structures = lireStructures({ ...st, dedoublement });
    const fragilite = lireFragilite({ tolerances: Object.fromEntries(CRITERES_FRAGILITE.map((c) => [c.cle, tolerances[c.cle] || "0"])), ipsFaible, plafond, ouvertures: fragOuvertures });
    try {
      await m.configurer(CLE_REGLAGES_CS, JSON.stringify({ ...actuels, seuilRangs: n, seuils: lus, vigilance: v, ecart: { eleves: Math.round(ee), part: ep / 100 }, mention: mention.trim(), fragilite, structures }));
      setEtat("Réglages enregistrés pour toute l'équipe.");
    } catch {
      setEtat("L'enregistrement a échoué. Réessayez.");
    }
  };
  const champ = (c: CategorieSeuil, k: "ouverture" | "fermeture", libelle: string) => (
    <input
      className={`fr-input${illisibles.includes(`${c}-${k}`) || (incoherents.includes(c) && k === "fermeture") ? " fr-input--error" : ""}`}
      inputMode="decimal"
      aria-label={`${libelle} : seuil ${k === "ouverture" ? "d'ouverture" : "de fermeture"}`}
      placeholder="—"
      value={seuils[c][k]}
      disabled={!admin}
      onChange={(e) => setSeuils({ ...seuils, [c]: { ...seuils[c], [k]: e.target.value } })}
    />
  );
  return (
    <PanneauLateral titre="Réglages de la carte scolaire" sousTitre="Communs à toute l'équipe" onFermer={onFermer} large>
      <div className="cs-reglages">
        <h3 className="fr-h6 fr-mb-1w">Seuils d'ouverture et de fermeture</h3>
        <p className="fr-text--sm">
          En <strong>élèves par classe</strong> (sans les élèves d'ULIS ni d'UEMA, sur les classes ordinaires). Une école <strong>au-delà</strong> du seuil d'ouverture, ou <strong>en deçà</strong> du seuil de fermeture, est signalée dans les projections. Laissez vide un seuil que vous n'appliquez pas.
        </p>
        <table className="pj-taux cs-seuils">
          <thead>
            <tr>
              <th scope="col">Écoles</th>
              <th scope="col">Ouverture au-delà de</th>
              <th scope="col">Fermeture en deçà de</th>
            </tr>
          </thead>
          <tbody>
            {CATEGORIES_SEUIL.map((c) => (
              <tr key={c.cle} className={c.cle === "rep" ? "cs-seuils__ep" : ""}>
                <th scope="row">
                  {c.libelle}
                  {c.cle === "rep" && <span className="fr-hint-text">Facultatif : l'emporte sur le genre d'école</span>}
                </th>
                <td>{champ(c.cle, "ouverture", c.libelle)}</td>
                <td>{champ(c.cle, "fermeture", c.libelle)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {incoherents.length > 0 && <p className="fr-error-text fr-mt-0">Le seuil de fermeture doit être inférieur au seuil d'ouverture ({incoherents.map((c) => CATEGORIES_SEUIL.find((x) => x.cle === c)!.libelle).join(", ")}).</p>}
        <div className="fr-input-group">
          <label className="fr-label" htmlFor="cs-vigilance">
            Marge de vigilance
            <span className="fr-hint-text">En élèves par classe : une école à moins de cette marge d'un seuil est signalée « proche ». 1 par défaut ; 0 pour ne signaler que les seuils franchis.</span>
          </label>
          <input className="fr-input cs-reglages__court" id="cs-vigilance" inputMode="decimal" value={vigilance} onChange={(e) => setVigilance(e.target.value)} disabled={!admin} />
        </div>

        <h3 className="fr-h6 fr-mb-1w fr-mt-3w">Écoles fragiles</h3>
        <p className="fr-text--sm fr-mb-1w">
          Une école fragile bénéficie d'une <strong>tolérance</strong> : ses seuils sont abaissés d'autant d'élèves par classe. Les tolérances de ses critères s'additionnent, jusqu'au plafond. Un critère à 0 reste repéré dans les projections, sans changer les seuils. Les critères viennent du constat importé, ou à défaut des données publiées (IPS, territoires éducatifs ruraux).
        </p>
        <table className="pj-taux cs-seuils">
          <thead>
            <tr>
              <th scope="col">Critère</th>
              <th scope="col">Tolérance (élèves par classe)</th>
            </tr>
          </thead>
          <tbody>
            {CRITERES_FRAGILITE.map((c) => (
              <tr key={c.cle}>
                <th scope="row">
                  {c.libelle}
                  {c.cle.startsWith("rep") && <span className="fr-hint-text">Déjà pris en compte si les seuils REP sont remplis</span>}
                  {c.cle === "rural" && <span className="fr-hint-text">S'ajoute au « rural éloigné »</span>}
                </th>
                <td>
                  <input className="fr-input" inputMode="decimal" aria-label={`Tolérance : ${c.libelle}`} value={tolerances[c.cle]} placeholder="0" disabled={!admin} onChange={(e) => setTolerances({ ...tolerances, [c.cle]: e.target.value })} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="cs-reglages__ligne">
          <div className="fr-input-group">
            <label className="fr-label" htmlFor="cs-ips-faible">IPS faible sous<span className="fr-hint-text">90 par défaut (IPS moyen du public : environ 100)</span></label>
            <input className="fr-input cs-reglages__court" id="cs-ips-faible" inputMode="decimal" value={ipsFaible} onChange={(e) => setIpsFaible(e.target.value)} disabled={!admin} />
          </div>
          <div className="fr-input-group">
            <label className="fr-label" htmlFor="cs-plafond">Tolérance au plus<span className="fr-hint-text">élèves par classe (2 par défaut)</span></label>
            <input className="fr-input cs-reglages__court" id="cs-plafond" inputMode="decimal" value={plafond} onChange={(e) => setPlafond(e.target.value)} disabled={!admin} />
          </div>
        </div>
        <div className="fr-toggle fr-toggle--label-left">
          <input type="checkbox" className="fr-toggle__input" id="cs-frag-ouvertures" checked={fragOuvertures} onChange={(e) => setFragOuvertures(e.target.checked)} disabled={!admin} />
          <label className="fr-toggle__label" htmlFor="cs-frag-ouvertures">Abaisser aussi le seuil d'ouverture</label>
          <p className="fr-hint-text">Sinon, la tolérance ne retarde que les fermetures.</p>
        </div>

        <h3 className="fr-h6 fr-mb-1w fr-mt-3w">Structure des classes</h3>
        <p className="fr-text--sm fr-mb-1w">
          La moyenne d'élèves par classe ne dit pas si une répartition réaliste existe : une classe ne réunit que des <strong>niveaux voisins</strong>, en nombre limité. Une fermeture que la moyenne appelle est dite « à revoir » si aucune répartition en une classe de moins ne respecte ces règles ; une ouverture est signalée si les classes actuelles ne suffisent pas.
        </p>
        <div className="cs-reglages__ligne">
          <div className="fr-input-group">
            <label className="fr-label" htmlFor="cs-niveaux-max">Niveaux par classe au plus<span className="fr-hint-text">3 par défaut ; davantage admis quand le nombre de classes l'impose (classe unique)</span></label>
            <input className="fr-input cs-reglages__court" id="cs-niveaux-max" inputMode="numeric" value={st.niveauxMax} onChange={(e) => setSt({ ...st, niveauxMax: e.target.value })} disabled={!admin} />
          </div>
          <div className="fr-input-group">
            <label className="fr-label" htmlFor="cs-effectif-max">Effectif maximal<span className="fr-hint-text">classe d'un ou deux niveaux (28 par défaut)</span></label>
            <input className="fr-input cs-reglages__court" id="cs-effectif-max" inputMode="numeric" value={st.effectifMax} onChange={(e) => setSt({ ...st, effectifMax: e.target.value })} disabled={!admin} />
          </div>
          <div className="fr-input-group">
            <label className="fr-label" htmlFor="cs-effectif-multi">et<span className="fr-hint-text">cours à trois niveaux ou plus (25 par défaut)</span></label>
            <input className="fr-input cs-reglages__court" id="cs-effectif-multi" inputMode="numeric" value={st.effectifMaxMulti} onChange={(e) => setSt({ ...st, effectifMaxMulti: e.target.value })} disabled={!admin} />
          </div>
        </div>
        <div className="cs-reglages__ligne">
          <div className="fr-toggle fr-toggle--label-left">
            <input type="checkbox" className="fr-toggle__input" id="cs-dedoublement" checked={dedoublement} onChange={(e) => setDedoublement(e.target.checked)} disabled={!admin} />
            <label className="fr-toggle__label" htmlFor="cs-dedoublement">Dédoublement en éducation prioritaire</label>
            <p className="fr-hint-text">GS, CP et CE1 en classes d'un seul niveau.</p>
          </div>
          <div className="fr-input-group">
            <label className="fr-label" htmlFor="cs-effectif-dedouble">de<span className="fr-hint-text">élèves au plus (12 par défaut)</span></label>
            <input className="fr-input cs-reglages__court" id="cs-effectif-dedouble" inputMode="numeric" value={st.effectifDedouble} onChange={(e) => setSt({ ...st, effectifDedouble: e.target.value })} disabled={!admin || !dedoublement} />
          </div>
        </div>

        <h3 className="fr-h6 fr-mb-1w fr-mt-3w">Prévisions des directeurs</h3>
        <p className="fr-text--sm fr-mb-1w">Un écart entre une prévision et la projection (ou le constat) est signalé s'il atteint ces deux valeurs à la fois : assez d'élèves, et une part assez grande de l'effectif.</p>
        <div className="cs-reglages__ligne">
          <div className="fr-input-group">
            <label className="fr-label" htmlFor="cs-ecart-eleves">Au moins<span className="fr-hint-text">élèves (5 par défaut)</span></label>
            <input className="fr-input cs-reglages__court" id="cs-ecart-eleves" inputMode="numeric" value={ecartEleves} onChange={(e) => setEcartEleves(e.target.value)} disabled={!admin} />
          </div>
          <div className="fr-input-group">
            <label className="fr-label" htmlFor="cs-ecart-part">et au moins<span className="fr-hint-text">% de l'effectif (5 par défaut)</span></label>
            <input className="fr-input cs-reglages__court" id="cs-ecart-part" inputMode="decimal" value={ecartPart} onChange={(e) => setEcartPart(e.target.value)} disabled={!admin} />
          </div>
        </div>

        <h3 className="fr-h6 fr-mb-1w fr-mt-3w">Fiches et exports</h3>
        <div className="fr-input-group">
          <label className="fr-label" htmlFor="cs-mention">
            Mention de diffusion
            <span className="fr-hint-text">En tête des fiches PDF et des présentations. Laissez vide pour n'en mettre aucune.</span>
          </label>
          <input className="fr-input" id="cs-mention" value={mention} maxLength={120} onChange={(e) => setMention(e.target.value)} disabled={!admin} />
          <div className="fiches-mentions">
            {["Document de travail — diffusion restreinte", "Document de travail", "Diffusion interne"].map((x) => (
              <button key={x} type="button" className="fr-tag fr-tag--sm" aria-pressed={mention === x} disabled={!admin} onClick={() => setMention(x)}>{x}</button>
            ))}
          </div>
        </div>

        <h3 className="fr-h6 fr-mb-1w fr-mt-3w">Classements</h3>
        <div className="fr-input-group">
          <label className="fr-label" htmlFor="cs-seuil-rangs">
            Taille minimale d'une école classée
            <span className="fr-hint-text">Seules les écoles d'au moins ce nombre d'élèves figurent parmi les 10 plus fortes hausses ou baisses : dans une très petite école, quelques élèves font un fort pourcentage.</span>
          </label>
          <input className="fr-input cs-reglages__court" id="cs-seuil-rangs" type="number" min={0} max={500} value={seuil} onChange={(e) => setSeuil(e.target.value)} disabled={!admin} />
        </div>
        {admin ? (
          <button type="button" className="fr-btn" onClick={() => void enregistrer()}>Enregistrer</button>
        ) : (
          <p className="fr-text--sm texte-discret">Seul l'administrateur de l'outil modifie ces réglages.</p>
        )}
        {etat && <p className="fr-text--sm fr-mt-1w" role="status">{etat}</p>}
      </div>
    </PanneauLateral>
  );
}
