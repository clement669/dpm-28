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
 *  - 0.49.0 : des couches superposées — plusieurs mesures, plusieurs contextes, deux axes, une
 *    légende qui masque ou met en avant, dix territoires (§COURBES-COUCHES).
 */
import { CurseurAnnees, fenetreAnnees, useZoom, versZoom } from "./CurseurAnnees";
import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useVerrouDefilement } from "../hooks/useVerrouDefilement";
import type { Naissances } from "../lib/naissances";
import { caler, CONTEXTES, Contexte, decalageNaissances, PointContexte, serieContexte } from "../lib/superposition";
import { Axe, axesDesMesures, enAvant, MESURES_MAX, reprendreReglages, titreAxe, TRAITS_CONTEXTES, TRAITS_MESURES } from "../lib/couches";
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

type CleContexte = Exclude<Contexte, "">;

interface Reglages {
  degre: Degre;
  /** 0.49.0 : les mesures superposées (§COURBES-COUCHES), écoles et collèges. */
  mesures: MesureCourbe[];
  mesuresColleges: MesureCollege[];
  dimension: Dimension;
  choix: Partial<Record<Dimension, string[]>>;
  projection: boolean;
  fourchette: boolean;
  base100: boolean;
  depuis: number;
  /** 0.49.0 : les courbes de contexte superposées, autant qu'on veut (§SUPERPOSITION). */
  contextes: CleContexte[];
}
const CLE = "dpm-courbes";
const DEFAUT: Reglages = { degre: "ecoles", mesures: ["eleves"], mesuresColleges: ["total"], dimension: "ensemble", choix: {}, projection: true, fourchette: true, base100: false, depuis: 0, contextes: [] };

function useReglages(): [Reglages, (r: Partial<Reglages>) => void] {
  const [r, setR] = useState<Reglages>(() => {
    try {
      const lus = reprendreReglages(JSON.parse(localStorage.getItem(CLE) ?? "{}") as Record<string, unknown>) as Partial<Reglages>;
      return { ...DEFAUT, ...lus };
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

interface MesureVue {
  cle: string;
  libelle: string;
  unite: string;
  groupe: "principal" | "niveau";
}

/** Une couche : une mesure pour un territoire. */
interface Serie {
  cle: string;
  territoire: string;
  libelle: string;
  mesure: string;
  libelleMesure: string;
  couleur: string;
  trait: string;
  decimales: number;
  axe: Axe;
  points: PointSerie[];
  /** Les communes du territoire et leur poids (null : tout le département), pour la superposition. */
  communes?: Map<string, number> | null;
}

interface CoucheContexte {
  cle: string;
  territoire: string;
  contexte: CleContexte;
  couleur: string;
  axe: Axe;
  points: (PointContexte & { indice: number })[];
}

/** L'échantillon d'un trait, pour la légende et la bulle. */
function Trait({ dash, epaisseur = 2, couleur }: { dash: string; epaisseur?: number; couleur?: string }) {
  return (
    <svg className="courbes__echantillon" width="28" height="10" viewBox="0 0 28 10" aria-hidden="true" style={couleur ? { color: couleur } : undefined}>
      <line x1="2" x2="26" y1="5" y2="5" stroke="currentColor" strokeWidth={epaisseur} strokeDasharray={dash || undefined} strokeLinecap="round" />
    </svg>
  );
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
  // 0.49.0 : ce que la légende masque (« t:… », « m:… », « c:… ») et ce qu'elle met en avant.
  const [masques, setMasques] = useState<Set<string>>(new Set());
  const [survol, setSurvol] = useState<string | null>(null);
  const [choixMesures, setChoixMesures] = useState(false);
  const boiteMesures = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const touche = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (choixMesures) setChoixMesures(false);
      else onFermer();
    };
    document.addEventListener("keydown", touche);
    return () => document.removeEventListener("keydown", touche);
  }, [onFermer, choixMesures]);
  useEffect(() => {
    if (!choixMesures) return;
    const dehors = (e: PointerEvent) => !boiteMesures.current?.contains(e.target as Node) && setChoixMesures(false);
    document.addEventListener("pointerdown", dehors);
    return () => document.removeEventListener("pointerdown", dehors);
  }, [choixMesures]);
  const basculer = (cle: string) => {
    const n = new Set(masques);
    if (n.has(cle)) n.delete(cle);
    else n.add(cle);
    setMasques(n);
  };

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
    const c = (r.choix[dimension] ?? []).filter((k) => liste.some((x) => x.cle === k)).slice(0, SERIES_MAX);
    if (c.length || r.choix[dimension]) return c;
    // Par défaut : les plus grandes circonscriptions ou communes ; aucune école ni aucun collège.
    return dimension === "ecole" || dimension === "college" ? [] : liste.slice(0, dimension === "circonscription" ? 6 : 4).map((x) => x.cle);
  })();
  const choisir = (c: string[]) => changer({ choix: { ...r.choix, [dimension]: c } });

  // Les mesures superposées (§COURBES-COUCHES) : six au plus, une au moins.
  const catalogue: MesureVue[] = r.degre === "colleges" ? MESURES_COLLEGES.map((x) => ({ cle: x.cle, libelle: x.libelle, unite: "élèves", groupe: x.cle === "total" ? "principal" : "niveau" })) : MESURES_COURBES;
  const mesuresChoisies = (() => {
    const l = ((r.degre === "colleges" ? r.mesuresColleges : r.mesures) as string[]).map((c) => catalogue.find((x) => x.cle === c)).filter((x): x is MesureVue => !!x).slice(0, MESURES_MAX);
    return l.length ? l : [catalogue[0]];
  })();
  const changerMesures = (l: string[]) => changer(r.degre === "colleges" ? { mesuresColleges: l as MesureCollege[] } : { mesures: l as MesureCourbe[] });
  const base100 = r.base100;
  const axes = axesDesMesures(mesuresChoisies, base100);

  // Une couche par territoire et par mesure. La couleur suit le territoire (sa place dans le choix),
  // jamais son rang de taille ; le trait suit la mesure.
  const seriesToutes: Serie[] = useMemo(() => {
    const parUai = new Map(lignes.map((l) => [l.ecoles[0].uai, l]));
    return choisis.flatMap((k, i) => {
      const x = liste.find((y) => y.cle === k)!;
      const couleur = COULEURS_SERIES[i % COULEURS_SERIES.length];
      if (r.degre === "colleges") {
        // Les collèges : rentrées publiées (depuis 2019), puis leurs projections.
        const cs = x.colleges ?? [];
        const ans = [...new Set(cs.flatMap((c) => c.serie.map((a) => a.an)))].sort((a, b) => a - b);
        // Les communes du secteur de chaque collège (avec leur part), à défaut celle du collège.
        const communes = dimension === "ensemble" ? null : new Map<string, number>();
        if (communes)
          for (const c of cs) {
            const parts = pc.parts.get(c.uai) ?? [];
            if (parts.length) for (const p of parts) communes.set(p.codeCommune, (communes.get(p.codeCommune) ?? 0) + p.part);
            else if (c.codeCommune) communes.set(c.codeCommune, 1);
          }
        return mesuresChoisies.map((mes, j) => {
          const mc = mes.cle as MesureCollege;
          const pts: PointSerie[] = ans.map((an) => ({ an, valeur: cs.reduce((s, c) => s + (c.serie.find((a) => a.an === an) ? valeurCollege(c.serie.find((a) => a.an === an)!, mc) : 0), 0), nature: "publiee" as const }));
          if (r.projection && ans.length)
            for (let an = ans[ans.length - 1] + 1; an <= pr.cible; an++) {
              const etats = cs.map((c) => pc.projections.get(c.uai)?.annees.get(an));
              if (etats.every((e): e is AnneeCollege => !!e)) pts.push({ an, valeur: etats.reduce((s, e) => s + valeurCollege(e, mc), 0), nature: "projetee" });
            }
          return { cle: `${k}|${mes.cle}`, territoire: k, libelle: x.libelle, mesure: mes.cle, libelleMesure: mes.libelle, couleur, trait: TRAITS_MESURES[j], decimales: 0, axe: "g" as Axe, points: pts, communes };
        });
      }
      const ls = x.ecoles.map((e) => parUai.get(e.uai)).filter((l): l is LigneProj => !!l);
      const communes = dimension === "ensemble" && !filtre ? null : new Map(x.ecoles.filter((e) => e.codeCommune).map((e) => [e.codeCommune, 1]));
      return mesuresChoisies.map((mes, j) => ({
        cle: `${k}|${mes.cle}`,
        territoire: k,
        libelle: x.libelle,
        mesure: mes.cle,
        libelleMesure: mes.libelle,
        couleur,
        trait: TRAITS_MESURES[j],
        decimales: mes.cle === "ed" ? 1 : 0,
        axe: "g" as Axe,
        points: serieEnsemble(x.ecoles, ls, completes, pr, { projection: r.projection, fourchette: r.fourchette, corriger }, biais, mes.cle as MesureCourbe),
        communes,
      }));
    });
  }, [choisis.join("|"), mesuresChoisies.map((x) => x.cle).join("|"), liste, lignes, completes, pr, r.projection, r.fourchette, corriger, biais, r.degre, pc, dimension, filtre]); // eslint-disable-line react-hooks/exhaustive-deps

  // 0.42.0 : les rentrées affichées, choisies sur l'axe (§ZOOM-ANNEES) ; la base 100 part de la première.
  const [zoom, setZoom] = useZoom(`courbes-${r.degre}`);
  const logements = useLogementsSitadel();
  const tousAns = [...new Set(seriesToutes.flatMap((x) => x.points.map((p) => p.an)))].sort((a, b) => a - b);
  const fenetre = tousAns.length ? fenetreAnnees(tousAns, zoom) : null;
  const plusieursMesures = mesuresChoisies.length > 1;
  const plusieursTerritoires = choisis.length > 1;
  const nomCouche = (s: { libelle: string; libelleMesure: string }) => (plusieursMesures && plusieursTerritoires ? `${s.libelle} — ${s.libelleMesure}` : plusieursMesures ? s.libelleMesure : s.libelle);
  const toutes: Serie[] = seriesToutes.map((x) => {
    const vus = fenetre ? x.points.filter((p) => p.an >= fenetre.debut && p.an <= fenetre.fin) : x.points;
    return { ...x, axe: axes.get(x.mesure) ?? "g", decimales: base100 ? 1 : x.decimales, points: base100 ? enBase100(vus) : vus };
  });
  const series = toutes.filter((x) => !masques.has(`t:${x.territoire}`) && !masques.has(`m:${x.mesure}`));

  // 0.43.0 puis 0.49.0 : les courbes de contexte (naissances, logements), autant qu'on veut. Chacune
  // part du même point que la première couche visible de son territoire (§SUPERPOSITION).
  const contextes = r.contextes.map((c) => CONTEXTES.find((x) => x.cle === c)).filter((x): x is (typeof CONTEXTES)[number] => !!x);
  const sourceDe = (c: CleContexte) => (c === "naissances" ? naissances : c === "autorises" ? logements.logements.autorises : logements.logements.commences);
  const decalageDe = (c: CleContexte) => (c === "naissances" ? decalageNaissances(r.degre) : 0);
  const contextesTous: CoucheContexte[] = contextes.flatMap((c) =>
    choisis.flatMap((t) => {
      const ref = series.find((x) => x.territoire === t) ?? toutes.find((x) => x.territoire === t);
      const source = sourceDe(c.cle);
      if (!ref || !source?.size) return [];
      const points = caler(serieContexte(source, ref.communes ?? null, ref.points.map((p) => p.an), decalageDe(c.cle)), ref.points);
      return points.length > 1 ? [{ cle: `${t}|c:${c.cle}`, territoire: t, contexte: c.cle, couleur: ref.couleur, axe: ref.axe, points }] : [];
    }),
  );
  const vides = contextes.filter((c) => !contextesTous.some((x) => x.contexte === c.cle));
  const superposees = contextesTous.filter((x) => !masques.has(`t:${x.territoire}`) && !masques.has(`c:${x.contexte}`));
  const nbCouches = series.length + superposees.length;
  const sources = [
    contextesTous.some((c) => c.contexte === "naissances") && "Insee (naissances domiciliées)",
    contextesTous.some((c) => c.contexte !== "naissances") && "SDES, Sitadel",
  ].filter((x): x is string => !!x);

  const ans = [...new Set(series.flatMap((s) => s.points.map((p) => p.an)))].sort((a, b) => a - b);

  // Le dessin s'ajuste à la largeur réelle : les textes gardent leur taille.
  const cadre = useRef<HTMLDivElement>(null);
  const [taille, setTaille] = useState({ l: 1000, h: 480 });
  useLayoutEffect(() => {
    const el = cadre.current;
    if (!el) return;
    const mesurer = () => setTaille({ l: Math.max(320, el.clientWidth), h: Math.max(260, Math.min(620, window.innerHeight - 360)) });
    mesurer();
    const o = new ResizeObserver(mesurer);
    o.observe(el);
    return () => o.disconnect();
  }, []);
  const [vise, setVise] = useState<number | null>(null);

  const etroit = taille.l < 640;
  // Les deux axes : chacun ses graduations, d'après ce qui y est visible.
  const valeursDe = (axe: Axe) => [
    ...series.filter((s) => s.axe === axe).flatMap((s) => s.points.flatMap((p) => [p.valeur, p.bas ?? p.valeur, p.haut ?? p.valeur])),
    ...superposees.filter((c) => c.axe === axe).flatMap((c) => c.points.map((p) => p.indice)),
  ];
  const vG = valeursDe("g");
  const vD = valeursDe("d");
  const gradG = vG.length ? graduer(Math.min(...vG), Math.max(...vG)) : vD.length ? [] : [0, 1];
  const gradD = vD.length ? graduer(Math.min(...vD), Math.max(...vD)) : [];
  const droite = gradD.length > 0;
  const avecEtiquettes = !droite && !etroit && series.length <= 4;
  const m = { g: etroit ? 44 : 64, d: droite ? (etroit ? 44 : 64) : avecEtiquettes ? 170 : 48, h: 26, b: 52 };
  const x0 = ans[0] ?? 0;
  const x1 = ans[ans.length - 1] ?? 1;
  const X = (an: number) => m.g + ((an - x0) / Math.max(1, x1 - x0)) * (taille.l - m.g - m.d);
  const echelle = (grad: number[]) => (v: number) => {
    const bas = grad[0] ?? 0;
    const haut = grad[grad.length - 1] ?? 1;
    return taille.h - m.b - ((v - bas) / Math.max(1e-9, haut - bas)) * (taille.h - m.h - m.b);
  };
  const YG = echelle(gradG.length ? gradG : gradD);
  const YD = echelle(gradD);
  const Y = (axe: Axe) => (axe === "d" ? YD : YG);
  const chemin = (ps: { an: number; valeur: number }[], axe: Axe) => ps.map((p, i) => `${i ? "L" : "M"}${X(p.an).toFixed(1)},${Y(axe)(p.valeur).toFixed(1)}`).join(" ");
  const pasX = Math.ceil(ans.length / Math.max(2, Math.floor((taille.l - m.g - m.d) / 64)));
  const decimalesAxe = (axe: Axe) => (base100 || series.some((s) => s.axe === axe && s.decimales) ? 1 : 0);
  const titreG = base100 ? "base 100" : titreAxe(mesuresChoisies, axes, gradG.length ? "g" : "d");
  const titreD = titreAxe(mesuresChoisies, axes, "d");

  // Étiquettes directes en bout de courbe (quatre couches au plus, un seul axe), écartées pour ne pas se chevaucher.
  const etiquettes = (() => {
    if (!avecEtiquettes) return [];
    const e = series
      .filter((s) => s.points.length)
      .map((s) => ({ s, y: Y(s.axe)(s.points[s.points.length - 1].valeur) }))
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
  // La bulle : les valeurs de la rentrée visée, rangées par territoire.
  const lecture =
    vise === null
      ? []
      : choisis
          .map((t) => ({
            t,
            couleur: toutes.find((x) => x.territoire === t)?.couleur ?? "",
            libelle: toutes.find((x) => x.territoire === t)?.libelle ?? t,
            valeurs: series.filter((s) => s.territoire === t).map((s) => ({ s, p: s.points.find((p) => p.an === vise) })).filter((x) => x.p),
            contextes: superposees.filter((c) => c.territoire === t).map((c) => ({ c, p: c.points.find((p) => p.an === vise) })).filter((x) => x.p),
          }))
          .filter((x) => x.valeurs.length || x.contextes.length);
  const natureVisee = vise === null ? null : series.map((s) => s.points.find((p) => p.an === vise)?.nature).find(Boolean);
  const disponibles = liste.filter((x) => !choisis.includes(x.cle));
  const trouves = recherche.trim()
    ? disponibles.filter((x) => x.libelle.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").includes(recherche.trim().toLowerCase().normalize("NFD").replace(/\p{M}/gu, ""))).slice(0, 8)
    : [];
  const resumeMesures = mesuresChoisies.length > 2 ? `${mesuresChoisies.slice(0, 2).map((x) => x.libelle).join(", ")} (+${mesuresChoisies.length - 2})` : mesuresChoisies.map((x) => x.libelle).join(", ");
  const survoler = (cle: string) => ({ onMouseEnter: () => setSurvol(cle), onMouseLeave: () => setSurvol(null), onFocus: () => setSurvol(cle), onBlur: () => setSurvol(null) });
  const territoiresLegende = choisis.map((t) => toutes.find((x) => x.territoire === t)).filter((x): x is Serie => !!x);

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
        <div className="courbes__champ courbes__mesures" ref={boiteMesures}>
          <span className="fr-label" id="courbes-mesures-titre">Mesures</span>
          <button type="button" className="fr-select courbes__mesures-bouton" id="courbes-mesure" aria-expanded={choixMesures} aria-haspopup="true" aria-labelledby="courbes-mesures-titre courbes-mesure" onClick={() => setChoixMesures(!choixMesures)}>
            {resumeMesures}
          </button>
          {choixMesures && (
            <div className="courbes__mesures-liste" role="group" aria-label="Mesures superposées">
              {(["principal", "niveau"] as const).map((g) => {
                const l = catalogue.filter((x) => x.groupe === g);
                if (!l.length) return null;
                return (
                  <fieldset key={g} className="courbes__mesures-groupe">
                    <legend className="fr-text--xs texte-discret">{g === "principal" ? "Ensemble" : "Par niveau"}</legend>
                    {l.map((x) => {
                      const rang = mesuresChoisies.findIndex((y) => y.cle === x.cle);
                      const coche = rang >= 0;
                      return (
                        <div key={x.cle} className="fr-checkbox-group fr-checkbox-group--sm">
                          <input
                            type="checkbox"
                            id={`courbes-m-${x.cle}`}
                            checked={coche}
                            disabled={(coche && mesuresChoisies.length === 1) || (!coche && mesuresChoisies.length >= MESURES_MAX)}
                            onChange={() => changerMesures(coche ? mesuresChoisies.filter((y) => y.cle !== x.cle).map((y) => y.cle) : [...mesuresChoisies.map((y) => y.cle), x.cle])}
                          />
                          <label className="fr-label" htmlFor={`courbes-m-${x.cle}`}>
                            {x.libelle}
                            {coche && plusieursMesures && <Trait dash={TRAITS_MESURES[rang]} />}
                          </label>
                        </div>
                      );
                    })}
                  </fieldset>
                );
              })}
              <p className="fr-text--xs texte-discret fr-mb-0">Six mesures au plus. La première fixe l'axe de gauche ; une mesure d'une autre unité passe à droite.</p>
            </div>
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
            <button type="button" aria-pressed={!contextes.length} onClick={() => changer({ contextes: [] })}>Rien</button>
            {CONTEXTES.map((c) => {
              const actif = r.contextes.includes(c.cle);
              return (
                <button key={c.cle} type="button" aria-pressed={actif} onClick={() => changer({ contextes: actif ? r.contextes.filter((x) => x !== c.cle) : [...r.contextes, c.cle] })}>{c.libelle}</button>
              );
            })}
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
              <input type="checkbox" className="fr-toggle__input" id={`courbes-${k}`} checked={r[k]} disabled={k === "fourchette" && !r.projection} title={k === "base100" ? "Toutes les couches ramenées à 100 pour la première rentrée affichée, sur un seul axe" : undefined} onChange={(e) => changer({ [k]: e.target.checked })} />
              <label className="fr-toggle__label" htmlFor={`courbes-${k}`}>{l}</label>
            </div>
          ))}
        </div>
      </div>

      {vides.map((c) => (
        <p key={c.cle} className="fr-text--sm courbes__note" role="status">
          {c.cle === "naissances"
            ? "Les naissances ne sont pas connues pour ces communes et ces années : elles se lisent auprès de l'Insee, ou s'importent, dans « Méthode et paramètres » (onglet Projections)."
            : logements.enCours
              ? `Lecture des ${c.court} auprès du SDES…`
              : `Les ${c.court} ne sont pas connus pour ces communes et ces années${logements.erreur ? ` (${logements.erreur})` : ""} : ils se lisent auprès du SDES, ou s'importent, dans « Méthode et paramètres » (onglet Projections).`}
        </p>
      ))}

      {dimension !== "ensemble" && (
        <div className="courbes__choix">
          <ul className="courbes__puces" aria-label="Territoires affichés">
            {choisis.map((k, i) => (
              <li key={k}>
                <span className="courbes__trait" style={{ background: COULEURS_SERIES[i % COULEURS_SERIES.length] }} aria-hidden="true" />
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
            <span className="fr-text--sm texte-discret">Dix territoires au plus : retirez-en un pour en ajouter un autre.</span>
          )}
          {choisis.length > 0 && <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline" onClick={() => choisir([])}>Tout retirer</button>}
        </div>
      )}

      <div className="courbes__graphique" ref={cadre}>
        {toutes.length === 0 || !tousAns.length ? (
          <p className="etat-vide">{dimension === "ecole" ? "Ajoutez une ou plusieurs écoles pour les voir dans le temps." : dimension === "college" ? "Ajoutez un ou plusieurs collèges pour les voir dans le temps." : "Rien à montrer pour ces choix."}</p>
        ) : series.length === 0 || !ans.length ? (
          <p className="etat-vide">Toutes les couches sont masquées : cliquez sur un territoire ou une mesure de la légende pour l'afficher.</p>
        ) : (
          <>
            <svg
              width={taille.l}
              height={taille.h}
              viewBox={`0 0 ${taille.l} ${taille.h}`}
              role="img"
              tabIndex={0}
              aria-label={`${base100 ? "En base 100 : " : ""}${series.map((s) => `${nomCouche(s)}, de ${nf(s.points[0]?.valeur ?? 0, s.decimales)} en ${s.points[0]?.an} à ${nf(s.points[s.points.length - 1]?.valeur ?? 0, s.decimales)} en ${s.points[s.points.length - 1]?.an}`).join(" ; ")}. Flèches gauche et droite pour lire une rentrée.`}
              onPointerMove={(e) => pointer(e.clientX, e.currentTarget)}
              onPointerLeave={() => setVise(null)}
              onKeyDown={clavier}
              onBlur={() => setVise(null)}
            >
              {(gradG.length ? gradG : gradD).map((v) => (
                <g key={`g${v}`}>
                  <line x1={m.g} x2={taille.l - m.d} y1={YG(v)} y2={YG(v)} className={`courbes__grille${base100 && v === 100 ? " courbes__grille--repere" : ""}`} />
                  <text x={m.g - 8} y={YG(v) + 4} textAnchor="end" className="courbes__axe">{nf(v, decimalesAxe(gradG.length ? "g" : "d") && v % 1 ? 1 : 0)}</text>
                </g>
              ))}
              {gradG.length > 0 && gradD.map((v) => (
                <text key={`d${v}`} x={taille.l - m.d + 8} y={YD(v) + 4} textAnchor="start" className="courbes__axe courbes__axe--droite">{nf(v, decimalesAxe("d") && v % 1 ? 1 : 0)}</text>
              ))}
              <text x={m.g - 8} y={12} textAnchor="start" className="courbes__titre-axe">{titreG}</text>
              {gradG.length > 0 && droite && <text x={taille.l - 4} y={12} textAnchor="end" className="courbes__titre-axe">{titreD} →</text>}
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
                const y = Y(s.axe);
                const passe = s.points.filter((p) => p.nature !== "projetee");
                const suite = s.points.slice(Math.max(0, passe.length - 1));
                const proj = s.points.filter((p) => p.nature === "projetee" && p.bas !== undefined);
                const ancre = passe[passe.length - 1];
                // Beaucoup de couches : ni bande ni points, sauf sur la rentrée visée.
                const bande = proj.length && ancre && series.length <= 6
                  ? `M${X(ancre.an)},${y(ancre.valeur)} ${proj.map((p) => `L${X(p.an)},${y(p.haut!)}`).join(" ")} ${[...proj].reverse().map((p) => `L${X(p.an)},${y(p.bas!)}`).join(" ")} Z`
                  : "";
                const trait = s.trait ? { strokeDasharray: s.trait } : undefined;
                return (
                  // Le zoom redessine la courbe d'un coup (pas de glissement des points, qui décrocheraient du trait).
                  <g key={`${s.cle}:${fenetre?.debut}-${fenetre?.fin}`} style={{ color: s.couleur }} className={enAvant(survol, s) ? undefined : "courbes__couche--estompee"}>
                    {bande && <path d={bande} className="courbes__bande" />}
                    <path d={chemin(passe, s.axe)} className="courbes__ligne" style={trait} />
                    {suite.length > 1 && <path d={chemin(suite, s.axe)} className={`courbes__ligne ${plusieursMesures ? "courbes__ligne--projetee" : "courbes__ligne--suite"}`} style={plusieursMesures ? trait : undefined} />}
                    {s.points.map((p) => {
                      const rayon = nbCouches > 12 ? (vise === p.an ? 4 : 0) : vise === p.an ? 5.5 : 4;
                      return rayon ? <circle key={p.an} cx={X(p.an)} cy={y(p.valeur)} r={rayon} className={`courbes__point courbes__point--${p.nature}`} /> : null;
                    })}
                  </g>
                );
              })}
              {superposees.map((c) => (
                <path
                  key={`${c.cle}:${fenetre?.debut}-${fenetre?.fin}`}
                  d={chemin(c.points.map((p) => ({ an: p.an, valeur: p.indice })), c.axe)}
                  className={`courbes__contexte${enAvant(survol, c) ? "" : " courbes__couche--estompee"}`}
                  style={{ color: c.couleur, strokeDasharray: TRAITS_CONTEXTES[c.contexte].dash, strokeWidth: TRAITS_CONTEXTES[c.contexte].epaisseur }}
                />
              ))}
              {etiquettes.map(({ s, y }) => {
                const nom = nomCouche(s);
                return (
                  <text key={s.cle} x={taille.l - m.d + 10} y={y + 4} className="courbes__etiquette">
                    <tspan style={{ fill: s.couleur }}>●</tspan> {nom.length > 22 ? `${nom.slice(0, 21)}…` : nom}
                  </text>
                );
              })}
              {vise !== null && <line x1={X(vise)} x2={X(vise)} y1={m.h} y2={taille.h - m.b} className="courbes__reticule" />}
            </svg>
            {vise !== null && lecture.length > 0 && (
              <div className="courbes__bulle" style={{ left: Math.min(X(vise) + 14, taille.l - 280), top: 12 }} aria-live="polite">
                <strong className="courbes__bulle-titre">
                  Rentrée {vise}
                  {natureVisee === "projetee" ? " (projetée)" : natureVisee === "connue" ? " (constat)" : ""}
                </strong>
                {lecture.map((x) => (
                  <div key={x.t} className="courbes__bulle-groupe">
                    {(plusieursTerritoires || !plusieursMesures) && (
                      <span className="courbes__bulle-territoire">
                        <span className="courbes__trait" style={{ background: x.couleur }} aria-hidden="true" /> {x.libelle}
                      </span>
                    )}
                    <ul>
                      {x.valeurs.map(({ s, p }) => (
                        <li key={s.cle}>
                          {plusieursMesures && <><Trait dash={s.trait} couleur={s.couleur} /> <span className="courbes__bulle-nom">{s.libelleMesure}</span></>}
                          <strong>{nf(p!.valeur, s.decimales)}</strong>
                          {p!.bas !== undefined && <span className="texte-discret"> ({nf(p!.bas, s.decimales)} – {nf(p!.haut!, s.decimales)})</span>}
                        </li>
                      ))}
                      {x.contextes.map(({ c, p }) => (
                        <li key={c.cle} className="courbes__bulle-contexte">
                          <Trait dash={TRAITS_CONTEXTES[c.contexte].dash} epaisseur={TRAITS_CONTEXTES[c.contexte].epaisseur} couleur={c.couleur} />
                          <span className="courbes__bulle-nom">{CONTEXTES.find((y) => y.cle === c.contexte)?.court} {p!.source}</span>
                          <strong>{nf(p!.valeur)}</strong>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>

      {toutes.length > 0 && (plusieursTerritoires || plusieursMesures || contextesTous.length > 0) && (
        <div className="courbes__legende" role="group" aria-label="Légende : un clic masque ou affiche, le survol met en avant">
          {plusieursTerritoires && (
            <ul aria-label="Territoires">
              {territoiresLegende.map((s) => (
                <li key={s.territoire}>
                  <button type="button" className="courbes__legende-bouton" aria-pressed={!masques.has(`t:${s.territoire}`)} onClick={() => basculer(`t:${s.territoire}`)} {...survoler(`t:${s.territoire}`)}>
                    <span className="courbes__trait" style={{ background: s.couleur }} aria-hidden="true" />
                    {s.libelle}
                  </button>
                </li>
              ))}
            </ul>
          )}
          {plusieursMesures && (
            <ul aria-label="Mesures">
              {mesuresChoisies.map((x, j) => (
                <li key={x.cle}>
                  <button type="button" className="courbes__legende-bouton" aria-pressed={!masques.has(`m:${x.cle}`)} onClick={() => basculer(`m:${x.cle}`)} {...survoler(`m:${x.cle}`)}>
                    <Trait dash={TRAITS_MESURES[j]} />
                    {x.libelle}
                    {axes.get(x.cle) === "d" && <span className="texte-discret"> (axe de droite)</span>}
                  </button>
                </li>
              ))}
            </ul>
          )}
          {contextes.length > 0 && (
            <ul aria-label="Contextes">
              {contextes.map((c) => (
                <li key={c.cle}>
                  <button type="button" className="courbes__legende-bouton" aria-pressed={!masques.has(`c:${c.cle}`)} disabled={vides.includes(c)} onClick={() => basculer(`c:${c.cle}`)} {...survoler(`c:${c.cle}`)}>
                    <Trait dash={TRAITS_CONTEXTES[c.cle].dash} epaisseur={TRAITS_CONTEXTES[c.cle].epaisseur} />
                    {c.court}{decalageDe(c.cle) ? ` (${decalageDe(c.cle)} ans plus tôt)` : ""}
                  </button>
                </li>
              ))}
            </ul>
          )}
          {r.projection && <span className="texte-discret courbes__legende-note"><span className="courbes__tirets" aria-hidden="true" /> {plusieursMesures ? "projection en plus clair" : "projection"}</span>}
        </div>
      )}

      <div className="courbes__pied">
        <p className="fr-text--xs texte-discret fr-mb-0">
          {mesuresChoisies.map((x) => x.libelle).join(", ")} {base100 ? "ramenés à 100 pour la première rentrée affichée" : droite ? `: à gauche en ${titreG}, à droite en ${titreD}` : `en ${titreG}`}.{" "}
          {contextesTous.length > 0 && (
            <>
              En pointillés, {contextes.filter((c) => !vides.includes(c)).map((c) => (c.cle === "naissances" ? `les naissances ${decalageDe(c.cle)} ans avant la rentrée (l'âge d'entrée en ${r.degre === "colleges" ? "6e" : "petite section"})` : `les ${c.court} de l'année civile de la rentrée`)).join(", ")}
              , dans les mêmes communes{r.degre === "colleges" ? " (celles du secteur, pour la part qui va au collège)" : ""} ; chaque courbe part du même point que la première couche de son territoire, puis suit ses propres variations.{" "}
              {`Source${sources.length > 1 ? "s" : ""} : ${sources.join(" ; ")}.`}{" "}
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
                  <caption>Les couches affichées, par rentrée</caption>
                  <thead>
                    <tr>
                      <th scope="col">Rentrée</th>
                      {choisis.map((t) => (
                        <Fragment key={t}>
                          {series.filter((s) => s.territoire === t).map((s) => <th key={s.cle} scope="col">{nomCouche(s)}{base100 ? " (base 100)" : ""}</th>)}
                          {superposees.filter((c) => c.territoire === t).map((c) => {
                            const ctx = CONTEXTES.find((y) => y.cle === c.contexte)!;
                            return <th key={c.cle} scope="col">{ctx.libelle}{decalageDe(c.contexte) ? ` (${decalageDe(c.contexte)} ans avant)` : ""}{plusieursTerritoires ? ` — ${toutes.find((y) => y.territoire === t)?.libelle}` : ""}</th>;
                          })}
                        </Fragment>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {ans.map((a) => (
                      <tr key={a} className={series.some((s) => s.points.find((p) => p.an === a)?.nature === "projetee") ? "pj-projete" : undefined}>
                        <th scope="row">{a}</th>
                        {choisis.map((t) => (
                          <Fragment key={t}>
                            {series.filter((s) => s.territoire === t).map((s) => {
                              const p = s.points.find((x) => x.an === a);
                              return <td key={s.cle} className="cs-nombre">{p ? nf(p.valeur, s.decimales) : "—"}{p?.bas !== undefined ? <span className="texte-discret"> ({nf(p.bas, s.decimales)} – {nf(p.haut!, s.decimales)})</span> : null}</td>;
                            })}
                            {superposees.filter((c) => c.territoire === t).map((c) => {
                              const x = c.points.find((y) => y.an === a);
                              return <td key={c.cle} className="cs-nombre">{x ? <>{nf(x.valeur)} <span className="texte-discret">({x.source})</span></> : "—"}</td>;
                            })}
                          </Fragment>
                        ))}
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
