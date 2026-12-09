/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §COURBES-VUE — Version 0.36.0 (lot 22) : la vue en courbes plein écran de la carte scolaire.
 *
 * Toute la largeur de l'écran pour une ou plusieurs courbes (six au plus) : l'ensemble filtré, des
 * circonscriptions, des communes ou des écoles, comparées pour une mesure (élèves, classes, élèves
 * par classe, un niveau), depuis 2009 et jusqu'à la rentrée projetée. Les filtres de la page
 * s'appliquent : la vue montre ce que la page montre.
 *
 *  - Le passé en trait plein, la projection en pointillés avec sa fourchette en bande claire.
 *  - « Base 100 » ramène chaque courbe à 100 pour sa première rentrée : on compare des évolutions,
 *    pas des tailles.
 *  - Un réticule suit le pointeur (ou les flèches du clavier) et donne, pour la rentrée visée, la
 *    valeur de chaque courbe ; « Voir le tableau » donne tous les chiffres.
 *  - Les courbes glissent d'une mesure à l'autre (transition des tracés).
 *  - Les choix sont retenus sur le poste (`dpm-courbes`).
 */
import { CurseurAnnees, fenetreAnnees, useZoom, versZoom } from "./CurseurAnnees";
import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useVerrouDefilement } from "../hooks/useVerrouDefilement";
import type { Naissances } from "../lib/naissances";
import { caler, CONTEXTES, Contexte, decalageNaissances, serieContexte } from "../lib/superposition";
import { useLogementsSitadel } from "../technique/logements";
import type { EcoleCS } from "../lib/carteScolaire";
import { COULEURS_SERIES, enBase100, MESURES_COURBES, MesureCourbe, PointSerie, serieEnsemble, SERIES_MAX } from "../lib/courbes";
import { AnneeCollege, College, LIBELLES_COLLEGE, NIVEAUX_COLLEGE, NiveauCollege, totalCollege } from "../lib/colleges";
import { Controle, LigneProj } from "../lib/projections";
import type { ProjectionsColleges } from "./CollegesCS";

type Dimension = "ensemble" | "circonscription" | "commune" | "ecole" | "college";
type Degre = "ecoles" | "colleges";
const DIMENSIONS: { cle: Dimension; libelle: string; degres: Degre[] }[] = [
  { cle: "ensemble", libelle: "L'ensemble", degres: ["ecoles", "colleges"] },
  { cle: "circonscription", libelle: "Circonscriptions", degres: ["ecoles"] },
  { cle: "commune", libelle: "Communes", degres: ["ecoles", "colleges"] },
  { cle: "ecole", libelle: "Écoles", degres: ["ecoles"] },
  { cle: "college", libelle: "Collèges", degres: ["colleges"] },
];
/** 0.36.1 : les mesures des collèges. */
type MesureCollege = "total" | NiveauCollege | "segpa" | "ulis";
const MESURES_COLLEGES: { cle: MesureCollege; libelle: string }[] = [
  { cle: "total", libelle: "Élèves" },
  ...NIVEAUX_COLLEGE.map((n) => ({ cle: n as MesureCollege, libelle: LIBELLES_COLLEGE[n] })),
  { cle: "segpa", libelle: "SEGPA" },
  { cle: "ulis", libelle: "ULIS" },
];
const valeurCollege = (a: AnneeCollege, m: MesureCollege) => (m === "total" ? totalCollege(a) : m === "segpa" ? a.segpa : m === "ulis" ? a.ulis : a.niveaux[m]);

interface Reglages {
  degre: Degre;
  mesureCollege: MesureCollege;
  mesure: MesureCourbe;
  dimension: Dimension;
  choix: Partial<Record<Dimension, string[]>>;
  projection: boolean;
  fourchette: boolean;
  base100: boolean;
  depuis: number;
  /** 0.43.0 : la courbe de contexte superposée (§SUPERPOSITION). */
  superposer: Contexte;
}
const CLE = "dpm-courbes";
const DEFAUT: Reglages = { degre: "ecoles", mesureCollege: "total", mesure: "eleves", dimension: "ensemble", choix: {}, projection: true, fourchette: true, base100: false, depuis: 0, superposer: "" };

function useReglages(): [Reglages, (r: Partial<Reglages>) => void] {
  const [r, setR] = useState<Reglages>(() => {
    try {
      return { ...DEFAUT, ...(JSON.parse(localStorage.getItem(CLE) ?? "{}") as Partial<Reglages>) };
    } catch {
      return DEFAUT;
    }
  });
  const changer = (x: Partial<Reglages>) =>
    setR((v) => {
      const n = { ...v, ...x };
      try {
        localStorage.setItem(CLE, JSON.stringify(n));
      } catch {
        /* stockage indisponible */
      }
      return n;
    });
  return [r, changer];
}

const nf = (n: number, d = 0) => n.toLocaleString("fr-FR", { maximumFractionDigits: d });

/** Des graduations lisibles qui couvrent [min, max]. */
function graduer(min: number, max: number): number[] {
  const etendue = Math.max(1e-6, max - min);
  const brut = etendue / 5;
  const p = 10 ** Math.floor(Math.log10(brut));
  const pas = [1, 2, 2.5, 5, 10].map((x) => x * p).find((x) => x >= brut) ?? 10 * p;
  const r: number[] = [];
  for (let v = Math.floor(min / pas) * pas; v < max + pas; v += pas) r.push(Math.round(v * 1000) / 1000);
  return r;
}

interface Serie {
  cle: string;
  libelle: string;
  couleur: string;
  points: PointSerie[];
  /** Les communes de la courbe et leur poids (null : tout le département), pour la superposition. */
  communes?: Map<string, number> | null;
}

export function VueCourbes({ ecoles, lignes, completes, pr, corriger, biais, filtre, colleges, pc, naissances, onFermer }: {
  /** Les écoles de la page (filtres appliqués), fermées depuis comprises. */
  ecoles: EcoleCS[];
  /** Les lignes projetées des écoles ouvertes, une par école (mesures simulées comprises). */
  lignes: LigneProj[];
  completes: number[];
  pr: { cible: number; controles: Controle[] };
  corriger: boolean;
  biais: number;
  filtre: boolean;
  /** 0.36.1 : les collèges (tout le département) et leurs projections. */
  colleges: College[];
  pc: ProjectionsColleges;
  /** 0.43.0 : les naissances par commune (Insee, importées), pour la superposition. */
  naissances: Naissances;
  onFermer: () => void;
}) {
  useVerrouDefilement();
  const [r, changer] = useReglages();
  const [tableau, setTableau] = useState(false);
  const [recherche, setRecherche] = useState("");
  useEffect(() => {
    const touche = (e: KeyboardEvent) => e.key === "Escape" && onFermer();
    document.addEventListener("keydown", touche);
    return () => document.removeEventListener("keydown", touche);
  }, [onFermer]);

  // Les entités de chaque dimension, de la plus grande à la plus petite (élèves de la dernière rentrée publiée).
  const derniere = completes[completes.length - 1];
  const entites = useMemo(() => {
    const taille = (es: EcoleCS[]) => es.reduce((s, e) => s + (e.serie.find((a) => a.an === derniere)?.eleves ?? 0), 0);
    const grouper = (cle: (e: EcoleCS) => string, libelle: (e: EcoleCS) => string) => {
      const m = new Map<string, { libelle: string; ecoles: EcoleCS[] }>();
      for (const e of ecoles) {
        const k = cle(e);
        if (!k) continue;
        const x = m.get(k) ?? { libelle: libelle(e), ecoles: [] };
        x.ecoles.push(e);
        m.set(k, x);
      }
      return [...m].map(([k, x]) => ({ cle: k, libelle: x.libelle, ecoles: x.ecoles, taille: taille(x.ecoles) })).sort((a, b) => b.taille - a.taille);
    };
    const tailleC = (cs: College[]) => cs.reduce((s, c) => s + (c.serie.length ? totalCollege(c.serie[c.serie.length - 1]) : 0), 0);
    const grouperC = (cle: (c: College) => string, libelle: (c: College) => string) => {
      const m = new Map<string, { libelle: string; colleges: College[] }>();
      for (const c of colleges) {
        const k = cle(c);
        const x = m.get(k) ?? { libelle: libelle(c), colleges: [] };
        x.colleges.push(c);
        m.set(k, x);
      }
      return [...m].map(([k, x]) => ({ cle: k, libelle: x.libelle, ecoles: [] as EcoleCS[], colleges: x.colleges, taille: tailleC(x.colleges) })).sort((a, b) => b.taille - a.taille);
    };
    if (r.degre === "colleges")
      return {
        ensemble: [{ cle: "ensemble", libelle: "Collèges du département", ecoles: [] as EcoleCS[], colleges, taille: tailleC(colleges) }],
        commune: grouperC((c) => c.commune.toLocaleLowerCase("fr"), (c) => c.commune),
        college: grouperC((c) => c.uai, (c) => `${c.nom} (${c.commune})`),
        circonscription: [],
        ecole: [],
      };
    return {
      college: [],
      ensemble: [{ cle: "ensemble", libelle: filtre ? "Écoles filtrées" : "Département", ecoles, taille: taille(ecoles) }],
      circonscription: grouper((e) => e.circonscription, (e) => e.circonscription),
      // Par le nom de la commune (l'école fermée et l'école ouverte d'une même commune n'ont pas toujours le même code).
      commune: grouper((e) => (e.commune || e.codeCommune).toLocaleLowerCase("fr"), (e) => e.commune || e.codeCommune),
      ecole: grouper((e) => e.uai, (e) => `${e.nom}${e.commune ? ` (${e.commune})` : ""}`),
    };
  }, [ecoles, filtre, derniere, colleges, r.degre]);

  const dimension: Dimension = DIMENSIONS.find((d) => d.cle === r.dimension)?.degres.includes(r.degre) ? r.dimension : "ensemble";
  const liste = (entites as Record<Dimension, { cle: string; libelle: string; ecoles: EcoleCS[]; colleges?: College[]; taille: number }[]>)[dimension];
  const choisis = (() => {
    if (dimension === "ensemble") return ["ensemble"];
    const c = (r.choix[dimension] ?? []).filter((k) => liste.some((x) => x.cle === k));
    if (c.length || r.choix[dimension]) return c;
    // Par défaut : les plus grandes circonscriptions ou communes ; aucune école ni aucun collège.
    return dimension === "ecole" || dimension === "college" ? [] : liste.slice(0, dimension === "circonscription" ? SERIES_MAX : 4).map((x) => x.cle);
  })();
  const choisir = (c: string[]) => changer({ choix: { ...r.choix, [dimension]: c } });

  // La couleur suit l'entité (sa place dans le choix), jamais son rang de taille.
  const seriesToutes: Serie[] = useMemo(() => {
    const parUai = new Map(lignes.map((l) => [l.ecoles[0].uai, l]));
    return choisis.map((k, i) => {
      const x = liste.find((y) => y.cle === k)!;
      if (r.degre === "colleges") {
        // Les collèges : rentrées publiées (depuis 2019), puis leurs projections.
        const cs = x.colleges ?? [];
        const ans = [...new Set(cs.flatMap((c) => c.serie.map((a) => a.an)))].sort((a, b) => a - b);
        const pts: PointSerie[] = ans.map((an) => ({ an, valeur: cs.reduce((s, c) => s + (c.serie.find((a) => a.an === an) ? valeurCollege(c.serie.find((a) => a.an === an)!, r.mesureCollege) : 0), 0), nature: "publiee" as const }));
        if (r.projection && ans.length)
          for (let an = ans[ans.length - 1] + 1; an <= pr.cible; an++) {
            const etats = cs.map((c) => pc.projections.get(c.uai)?.annees.get(an));
            if (etats.every((e): e is AnneeCollege => !!e)) pts.push({ an, valeur: etats.reduce((s, e) => s + valeurCollege(e, r.mesureCollege), 0), nature: "projetee" });
          }
        // Les communes du secteur de chaque collège (avec leur part), à défaut celle du collège.
        const communes = dimension === "ensemble" ? null : new Map<string, number>();
        if (communes)
          for (const c of cs) {
            const parts = pc.parts.get(c.uai) ?? [];
            if (parts.length) for (const p of parts) communes.set(p.codeCommune, (communes.get(p.codeCommune) ?? 0) + p.part);
            else if (c.codeCommune) communes.set(c.codeCommune, 1);
          }
        return { cle: k, libelle: x.libelle, couleur: COULEURS_SERIES[i % COULEURS_SERIES.length], points: pts, communes };
      }
      const ls = x.ecoles.map((e) => parUai.get(e.uai)).filter((l): l is LigneProj => !!l);
      const pts = serieEnsemble(x.ecoles, ls, completes, pr, { projection: r.projection, fourchette: r.fourchette, corriger }, biais, r.mesure);
      const communes = dimension === "ensemble" && !filtre ? null : new Map(x.ecoles.filter((e) => e.codeCommune).map((e) => [e.codeCommune, 1]));
      return { cle: k, libelle: x.libelle, couleur: COULEURS_SERIES[i % COULEURS_SERIES.length], points: pts, communes };
    });
  }, [choisis.join("|"), liste, lignes, completes, pr, r.projection, r.fourchette, r.mesure, corriger, biais, r.degre, r.mesureCollege, pc, dimension, filtre]);

  // 0.42.0 : les rentrées affichées, choisies sur l'axe (§ZOOM-ANNEES) ; la base 100 part de la première.
  const [zoom, setZoom] = useZoom(`courbes-${r.degre}`);
  // 0.43.0 : la courbe de contexte (naissances, logements) impose la base 100 (§SUPERPOSITION).
  const logements = useLogementsSitadel();
  const contexte = CONTEXTES.find((c) => c.cle === r.superposer) ?? null;
  const sourceContexte = !contexte ? null : contexte.cle === "naissances" ? naissances : contexte.cle === "autorises" ? logements.logements.autorises : logements.logements.commences;
  const decalage = contexte?.cle === "naissances" ? decalageNaissances(r.degre) : 0;
  const base100 = r.base100 || !!contexte;
  const tousAns = [...new Set(seriesToutes.flatMap((x) => x.points.map((p) => p.an)))].sort((a, b) => a - b);
  const fenetre = tousAns.length ? fenetreAnnees(tousAns, zoom) : null;
  const series: Serie[] = seriesToutes.map((x) => {
    const vus = fenetre ? x.points.filter((p) => p.an >= fenetre.debut && p.an <= fenetre.fin) : x.points;
    return { ...x, points: base100 ? enBase100(vus) : vus };
  });
  const superposees = new Map(series.map((x) => [x.cle, contexte && sourceContexte?.size ? caler(serieContexte(sourceContexte, x.communes ?? null, x.points.map((p) => p.an), decalage), x.points) : []]));
  const contexteVide = !!contexte && ![...superposees.values()].some((x) => x.length > 1);

  const mesure = r.degre === "colleges" ? { ...MESURES_COLLEGES.find((m) => m.cle === r.mesureCollege)!, unite: "élèves" } : MESURES_COURBES.find((m) => m.cle === r.mesure)!;
  const unite = base100 ? "(base 100)" : mesure.unite;
  const decimales = (r.degre === "ecoles" && r.mesure === "ed") || base100 ? 1 : 0;
  const ans = [...new Set(series.flatMap((s) => s.points.map((p) => p.an)))].sort((a, b) => a - b);

  // Le dessin s'ajuste à la largeur réelle : les textes gardent leur taille.
  const cadre = useRef<HTMLDivElement>(null);
  const [taille, setTaille] = useState({ l: 1000, h: 480 });
  useLayoutEffect(() => {
    const el = cadre.current;
    if (!el) return;
    const mesurer = () => setTaille({ l: Math.max(320, el.clientWidth), h: Math.max(260, Math.min(620, window.innerHeight - 330)) });
    mesurer();
    const o = new ResizeObserver(mesurer);
    o.observe(el);
    return () => o.disconnect();
  }, []);
  const [vise, setVise] = useState<number | null>(null);

  const etroit = taille.l < 640;
  const m = { g: etroit ? 44 : 64, d: series.length <= 4 && !etroit ? 170 : 48, h: 16, b: 52 };
  const valeurs = [...series.flatMap((s) => s.points.flatMap((p) => [p.valeur, p.bas ?? p.valeur, p.haut ?? p.valeur])), ...[...superposees.values()].flat().map((p) => p.indice)];
  const graduations = valeurs.length ? graduer(Math.min(...valeurs), Math.max(...valeurs)) : [0, 1];
  const yBas = graduations[0];
  const yHaut = graduations[graduations.length - 1];
  const x0 = ans[0] ?? 0;
  const x1 = ans[ans.length - 1] ?? 1;
  const X = (an: number) => m.g + ((an - x0) / Math.max(1, x1 - x0)) * (taille.l - m.g - m.d);
  const Y = (v: number) => taille.h - m.b - ((v - yBas) / Math.max(1e-9, yHaut - yBas)) * (taille.h - m.h - m.b);
  const chemin = (ps: PointSerie[]) => ps.map((p, i) => `${i ? "L" : "M"}${X(p.an).toFixed(1)},${Y(p.valeur).toFixed(1)}`).join(" ");
  const pasX = Math.ceil(ans.length / Math.max(2, Math.floor((taille.l - m.g - m.d) / 64)));

  // Étiquettes directes en bout de courbe (quatre courbes au plus), écartées pour ne pas se chevaucher.
  const etiquettes = (() => {
    if (series.length > 4 || etroit) return [];
    const e = series
      .filter((s) => s.points.length)
      .map((s) => ({ s, y: Y(s.points[s.points.length - 1].valeur) }))
      .sort((a, b) => a.y - b.y);
    for (let i = 1; i < e.length; i++) if (e[i].y - e[i - 1].y < 16) e[i].y = e[i - 1].y + 16;
    return e;
  })();

  const pointer = (clientX: number, svg: SVGSVGElement) => {
    const b = svg.getBoundingClientRect();
    const x = clientX - b.left;
    let meilleur = ans[0];
    for (const a of ans) if (Math.abs(X(a) - x) < Math.abs(X(meilleur) - x)) meilleur = a;
    setVise(meilleur ?? null);
  };
  const clavier = (e: React.KeyboardEvent) => {
    if (!ans.length) return;
    const i = vise === null ? ans.length - 1 : ans.indexOf(vise);
    if (e.key === "ArrowLeft") setVise(ans[Math.max(0, i - 1)]);
    else if (e.key === "ArrowRight") setVise(ans[Math.min(ans.length - 1, i + 1)]);
    else return;
    e.preventDefault();
  };
  const lecture = vise === null ? [] : series.map((s) => ({ s, p: s.points.find((p) => p.an === vise) })).filter((x) => x.p).sort((a, b) => b.p!.valeur - a.p!.valeur);
  const disponibles = liste.filter((x) => !choisis.includes(x.cle));
  const trouves = recherche.trim()
    ? disponibles.filter((x) => x.libelle.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").includes(recherche.trim().toLowerCase().normalize("NFD").replace(/\p{M}/gu, ""))).slice(0, 8)
    : [];

  return (
    <div className="courbes" role="dialog" aria-modal="true" aria-labelledby="courbes-titre">
      <header className="courbes__tete">
        <div>
          <h2 id="courbes-titre" className="fr-h4 fr-mb-0">Courbes de la carte scolaire</h2>
          <p className="fr-text--sm texte-discret fr-mb-0">{r.degre === "colleges" ? "Les collèges du département" : filtre ? "Les écoles filtrées sur la page" : "Toutes les écoles du département"}, depuis {x0 || "2009"}{r.projection ? `, projetés jusqu'à ${pr.cible}` : ""}.</p>
        </div>
        <button type="button" className="fr-btn fr-btn--tertiary-no-outline fr-icon-close-line" title="Fermer (Échap)" aria-label="Fermer" onClick={onFermer} />
      </header>

      <div className="courbes__reglages">
        <div className="courbes__champ">
          <span className="fr-label">Établissements</span>
          <div className="cs-barre__periode courbes__segments" role="group" aria-label="Établissements">
            <button type="button" aria-pressed={r.degre === "ecoles"} onClick={() => changer({ degre: "ecoles" })}>Écoles</button>
            <button type="button" aria-pressed={r.degre === "colleges"} onClick={() => changer({ degre: "colleges" })} disabled={!colleges.length} title={colleges.length ? undefined : "Les effectifs des collèges ne sont pas encore lus"}>Collèges</button>
          </div>
        </div>
        <div className="fr-select-group courbes__champ">
          <label className="fr-label" htmlFor="courbes-mesure">Mesure</label>
          {r.degre === "colleges" ? (
            <select className="fr-select" id="courbes-mesure" value={r.mesureCollege} onChange={(e) => changer({ mesureCollege: e.target.value as MesureCollege })}>
              {MESURES_COLLEGES.map((x) => <option key={x.cle} value={x.cle}>{x.libelle}</option>)}
            </select>
          ) : (
            <select className="fr-select" id="courbes-mesure" value={r.mesure} onChange={(e) => changer({ mesure: e.target.value as MesureCourbe })}>
              <optgroup label="Ensemble">
                {MESURES_COURBES.filter((x) => x.groupe === "principal").map((x) => <option key={x.cle} value={x.cle}>{x.libelle}</option>)}
              </optgroup>
              <optgroup label="Par niveau">
                {MESURES_COURBES.filter((x) => x.groupe === "niveau").map((x) => <option key={x.cle} value={x.cle}>{x.libelle}</option>)}
              </optgroup>
            </select>
          )}
        </div>
        <div className="courbes__champ">
          <span className="fr-label">Comparer</span>
          <div className="cs-barre__periode courbes__segments" role="group" aria-label="Comparer">
            {DIMENSIONS.filter((d) => d.degres.includes(r.degre)).map((d) => (
              <button key={d.cle} type="button" aria-pressed={dimension === d.cle} onClick={() => changer({ dimension: d.cle })}>{d.libelle}</button>
            ))}
          </div>
        </div>
        <div className="courbes__champ">
          <span className="fr-label">Depuis</span>
          <div className="cs-barre__periode courbes__segments" role="group" aria-label="Depuis">
            {[[0, tousAns[0] ? String(tousAns[0]) : "Tout"], [10, "10 ans"], [5, "5 ans"]].map(([v, l]) => {
              const debut = v ? derniere - (v as number) : null;
              return (
                <button key={v} type="button" aria-pressed={(zoom.debut ?? null) === debut && zoom.fin === null} onClick={() => setZoom({ debut, fin: null })}>{l}</button>
              );
            })}
          </div>
        </div>
        <div className="courbes__champ">
          <span className="fr-label">Superposer</span>
          <div className="cs-barre__periode courbes__segments" role="group" aria-label="Superposer">
            <button type="button" aria-pressed={!contexte} onClick={() => changer({ superposer: "" })}>Rien</button>
            {CONTEXTES.map((c) => (
              <button key={c.cle} type="button" aria-pressed={contexte?.cle === c.cle} onClick={() => changer({ superposer: c.cle })}>{c.libelle}</button>
            ))}
          </div>
        </div>
        <div className="courbes__interrupteurs">
          {(
            [
              ["projection", "Projection"],
              ["fourchette", "Fourchette"],
              ["base100", "Base 100"],
            ] as const
          ).map(([k, l]) => (
            <div key={k} className="fr-toggle fr-toggle--label-left pj-interrupteur">
              <input type="checkbox" className="fr-toggle__input" id={`courbes-${k}`} checked={k === "base100" ? base100 : r[k]} disabled={(k === "fourchette" && !r.projection) || (k === "base100" && !!contexte)} title={k === "base100" && contexte ? "Une courbe superposée se lit en base 100" : undefined} onChange={(e) => changer({ [k]: e.target.checked })} />
              <label className="fr-toggle__label" htmlFor={`courbes-${k}`}>{l}</label>
            </div>
          ))}
        </div>
      </div>

      {contexte && contexteVide && (
        <p className="fr-text--sm courbes__note" role="status">
          {contexte.cle === "naissances"
            ? "Les naissances ne sont pas connues pour ces communes et ces années : elles se lisent auprès de l'Insee, ou s'importent, dans « Méthode et paramètres » (onglet Projections)."
            : logements.enCours
              ? "Lecture des logements neufs auprès du SDES…"
              : `Les logements neufs ne sont pas connus pour ces communes et ces années${logements.erreur ? ` (${logements.erreur})` : ""} : ils se lisent auprès du SDES, ou s'importent, dans « Méthode et paramètres » (onglet Projections).`}
        </p>
      )}

      {dimension !== "ensemble" && (
        <div className="courbes__choix">
          <ul className="courbes__puces" aria-label="Courbes affichées">
            {choisis.map((k, i) => (
              <li key={k}>
                <span className="courbes__trait" style={{ background: COULEURS_SERIES[i] }} aria-hidden="true" />
                {liste.find((x) => x.cle === k)?.libelle}
                <button type="button" className="courbes__retirer fr-icon-close-line" aria-label={`Retirer ${liste.find((x) => x.cle === k)?.libelle}`} onClick={() => choisir(choisis.filter((x) => x !== k))} />
              </li>
            ))}
          </ul>
          {choisis.length < SERIES_MAX ? (
            <div className="courbes__ajout">
              <input
                className="fr-input"
                type="search"
                placeholder={dimension === "ecole" ? "Ajouter une école (nom, commune ou UAI)" : dimension === "college" ? "Ajouter un collège" : dimension === "commune" ? "Ajouter une commune" : "Ajouter une circonscription"}
                aria-label="Ajouter une courbe"
                value={recherche}
                onChange={(e) => setRecherche(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && trouves[0]) {
                    choisir([...choisis, trouves[0].cle]);
                    setRecherche("");
                  }
                }}
              />
              {trouves.length > 0 && (
                <ul className="courbes__suggestions" role="listbox">
                  {trouves.map((x) => (
                    <li key={x.cle}>
                      <button type="button" onClick={() => {
                        choisir([...choisis, x.cle]);
                        setRecherche("");
                      }}>
                        {x.libelle} <span className="texte-discret">{nf(x.taille)} élèves</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ) : (
            <span className="fr-text--sm texte-discret">Six courbes au plus : retirez-en une pour en ajouter une autre.</span>
          )}
          {choisis.length > 0 && <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline" onClick={() => choisir([])}>Tout retirer</button>}
        </div>
      )}

      <div className="courbes__graphique" ref={cadre}>
        {series.length === 0 || !ans.length ? (
          <p className="etat-vide">{dimension === "ecole" ? "Ajoutez une ou plusieurs écoles pour les voir dans le temps." : dimension === "college" ? "Ajoutez un ou plusieurs collèges pour les voir dans le temps." : "Rien à montrer pour ces choix."}</p>
        ) : (
          <>
            <svg
              width={taille.l}
              height={taille.h}
              viewBox={`0 0 ${taille.l} ${taille.h}`}
              role="img"
              tabIndex={0}
              aria-label={`${mesure.libelle} ${base100 ? "en base 100 " : ""}: ${series.map((s) => `${s.libelle}, de ${nf(s.points[0]?.valeur ?? 0, decimales)} en ${s.points[0]?.an} à ${nf(s.points[s.points.length - 1]?.valeur ?? 0, decimales)} en ${s.points[s.points.length - 1]?.an}`).join(" ; ")}. Flèches gauche et droite pour lire une rentrée.`}
              onPointerMove={(e) => pointer(e.clientX, e.currentTarget)}
              onPointerLeave={() => setVise(null)}
              onKeyDown={clavier}
              onBlur={() => setVise(null)}
            >
              {graduations.map((v) => (
                <g key={v}>
                  <line x1={m.g} x2={taille.l - m.d} y1={Y(v)} y2={Y(v)} className={`courbes__grille${base100 && v === 100 ? " courbes__grille--repere" : ""}`} />
                  <text x={m.g - 8} y={Y(v) + 4} textAnchor="end" className="courbes__axe">{nf(v, decimales && v % 1 ? 1 : 0)}</text>
                </g>
              ))}
              {ans.filter((_, i) => i % pasX === (ans.length - 1) % pasX).map((a) => (
                <text key={a} x={X(a)} y={taille.h - 28} textAnchor="middle" className="courbes__axe">{a}</text>
              ))}
              {fenetre && tousAns.length > 2 && <CurseurAnnees ans={tousAns} fenetre={fenetre} x={X} gauche={m.g} droite={taille.l - m.d} y={taille.h - 10} onChange={(d, f) => setZoom(versZoom(tousAns, d, f))} classe="zoom" />}
              {r.projection && (() => {
                // La zone projetée, à peine teintée.
                const debut = Math.min(...series.flatMap((s) => s.points.filter((p) => p.nature === "projetee").map((p) => p.an)));
                return Number.isFinite(debut) ? <rect x={X(debut - 0.5)} y={m.h} width={taille.l - m.d - X(debut - 0.5)} height={taille.h - m.h - m.b} className="courbes__avenir" /> : null;
              })()}
              {series.map((s) => {
                const passe = s.points.filter((p) => p.nature !== "projetee");
                const suite = s.points.slice(Math.max(0, passe.length - 1));
                const proj = s.points.filter((p) => p.nature === "projetee" && p.bas !== undefined);
                const ancre = passe[passe.length - 1];
                const bande = proj.length && ancre
                  ? `M${X(ancre.an)},${Y(ancre.valeur)} ${proj.map((p) => `L${X(p.an)},${Y(p.haut!)}`).join(" ")} ${[...proj].reverse().map((p) => `L${X(p.an)},${Y(p.bas!)}`).join(" ")} Z`
                  : "";
                return (
                  // Le zoom redessine la courbe d'un coup (pas de glissement des points, qui décrocheraient du trait).
                  <g key={`${s.cle}:${fenetre?.debut}-${fenetre?.fin}`} style={{ color: s.couleur }}>
                    {bande && <path d={bande} className="courbes__bande" />}
                    <path d={chemin(passe)} className="courbes__ligne" />
                    {suite.length > 1 && <path d={chemin(suite)} className="courbes__ligne courbes__ligne--suite" />}
                    {(superposees.get(s.cle)?.length ?? 0) > 1 && <path d={chemin(superposees.get(s.cle)!.map((p) => ({ an: p.an, valeur: p.indice, nature: "publiee" as const })))} className="courbes__contexte" />}
                    {s.points.map((p) => (
                      <circle key={p.an} cx={X(p.an)} cy={Y(p.valeur)} r={vise === p.an ? 5.5 : 4} className={`courbes__point courbes__point--${p.nature}`} />
                    ))}
                  </g>
                );
              })}
              {etiquettes.map(({ s, y }) => (
                <text key={s.cle} x={taille.l - m.d + 10} y={y + 4} className="courbes__etiquette">
                  <tspan style={{ fill: s.couleur }}>●</tspan> {s.libelle.length > 22 ? `${s.libelle.slice(0, 21)}…` : s.libelle}
                </text>
              ))}
              {vise !== null && <line x1={X(vise)} x2={X(vise)} y1={m.h} y2={taille.h - m.b} className="courbes__reticule" />}
            </svg>
            {vise !== null && lecture.length > 0 && (
              <div className="courbes__bulle" style={{ left: Math.min(X(vise) + 14, taille.l - 240), top: 12 }} aria-live="polite">
                <strong className="courbes__bulle-titre">
                  Rentrée {vise}
                  {lecture[0].p!.nature === "projetee" ? " (projetée)" : lecture[0].p!.nature === "connue" ? " (constat)" : ""}
                </strong>
                <ul>
                  {lecture.map(({ s, p }) => (
                    <li key={s.cle}>
                      <span className="courbes__trait" style={{ background: s.couleur }} aria-hidden="true" />
                      <strong>{nf(p!.valeur, decimales)}</strong>
                      {p!.bas !== undefined && <span className="texte-discret"> ({nf(p!.bas, decimales)} – {nf(p!.haut!, decimales)})</span>}
                      <span className="courbes__bulle-nom">
                        {s.libelle}
                        {(() => {
                          const c = contexte && superposees.get(s.cle)?.find((p) => p.an === vise);
                          return c ? <span className="courbes__bulle-contexte"> · {contexte!.court} {c.source} : {nf(c.valeur)}</span> : null;
                        })()}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </>
        )}
      </div>

      {(series.length > 1 || (contexte && !contexteVide)) && (
        <ul className="courbes__legende" aria-label="Légende">
          {series.map((s) => (
            <li key={s.cle}>
              <span className="courbes__trait" style={{ background: s.couleur }} aria-hidden="true" />
              {s.libelle}
            </li>
          ))}
          {r.projection && <li className="texte-discret"><span className="courbes__tirets" aria-hidden="true" /> projection</li>}
          {contexte && !contexteVide && <li className="texte-discret"><span className="courbes__pointilles" aria-hidden="true" /> {contexte.court}{decalage ? ` (${decalage} ans plus tôt)` : ""}</li>}
        </ul>
      )}

      <div className="courbes__pied">
        <p className="fr-text--xs texte-discret fr-mb-0">
          {mesure.libelle} {base100 ? "ramenés à 100 pour la première rentrée affichée" : `en ${unite}`}.{" "}
          {contexte && !contexteVide && (
            <>
              En pointillés fins, les {contexte.court}{" "}
              {decalage ? `${decalage} ans avant la rentrée (l'âge d'entrée en ${r.degre === "colleges" ? "6e" : "petite section"})` : "de l'année civile de la rentrée"}
              , dans les mêmes communes{r.degre === "colleges" ? " (celles du secteur, pour la part qui va au collège)" : ""} ; chaque courbe part du même point que celle des élèves à leur première rentrée commune.{" "}
              {contexte.cle === "naissances" ? "Source : Insee (naissances domiciliées)." : "Source : SDES, Sitadel."}{" "}
            </>
          )}
          {r.degre === "colleges"
            ? "Rentrées publiées par le ministère depuis 2019, puis la projection (6e d'après les CM2 des communes du secteur, glissement des cohortes)."
            : `Rentrées publiées par le ministère (écoles fermées depuis comprises), puis la dernière rentrée connue (constat) et la projection${corriger ? " corrigée du biais passé" : ""}, mesures simulées comprises.`}
        </p>
        <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary fr-btn--icon-left fr-icon-table-line" aria-expanded={tableau} onClick={() => setTableau(!tableau)}>
          {tableau ? "Masquer le tableau" : "Voir le tableau"}
        </button>
      </div>
      {tableau && series.length > 0 && (
        <div className="fr-table fr-table--sm fr-table--no-caption courbes__tableau">
          <div className="fr-table__wrapper">
            <div className="fr-table__container">
              <div className="fr-table__content">
                <table>
                  <caption>{mesure.libelle} par rentrée</caption>
                  <thead>
                    <tr>
                      <th scope="col">Rentrée</th>
                      {series.map((s) => (
                        <Fragment key={s.cle}>
                          <th scope="col">{s.libelle}</th>
                          {contexte && !contexteVide && <th scope="col">{contexte.libelle}{decalage ? ` (${decalage} ans avant)` : ""}{series.length > 1 ? ` — ${s.libelle}` : ""}</th>}
                        </Fragment>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {ans.map((a) => (
                      <tr key={a} className={series.some((s) => s.points.find((p) => p.an === a)?.nature === "projetee") ? "pj-projete" : undefined}>
                        <th scope="row">{a}</th>
                        {series.map((s) => {
                          const p = s.points.find((x) => x.an === a);
                          const c = contexte && !contexteVide ? superposees.get(s.cle)?.find((x) => x.an === a) : undefined;
                          return (
                            <Fragment key={s.cle}>
                              <td className="cs-nombre">{p ? nf(p.valeur, decimales) : "—"}{p?.bas !== undefined ? <span className="texte-discret"> ({nf(p.bas, decimales)} – {nf(p.haut!, decimales)})</span> : null}</td>
                              {contexte && !contexteVide && <td className="cs-nombre">{c ? <>{nf(c.valeur)} <span className="texte-discret">({c.source})</span></> : "—"}</td>}
                            </Fragment>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
