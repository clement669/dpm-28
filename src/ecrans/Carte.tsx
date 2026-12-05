/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §CARTE-PAGE — L'outil Carte (lot 15 bis) : la carte pleine page et son panneau.
 *
 * Le panneau de gauche porte la recherche unique, le détail de la sélection, le choix des zones et des
 * catégories d'établissements. La carte, à droite, est une carte Leaflet sur le Plan IGN.
 *
 * Trois remarques, fruits de l'expérience, pour qui reprendra ce fichier :
 *   - la div qui accueille la carte appartient à Leaflet, qui y pose ses propres classes ; React ne
 *     doit jamais en changer le className, sous peine de voir la carte déborder de son cadre (bogue
 *     constaté puis corrigé en version 0.16.0). Les classes qui changent vont donc sur le conteneur ;
 *   - l'aspect des communes (couleur de zone, survol, sélection) se règle par des classes CSS posées
 *     directement sur les tracés SVG : c'est bien plus rapide que de redessiner 363 communes ;
 *   - les gestionnaires d'événements de Leaflet lisent les données par une référence (etat.current),
 *     pour toujours voir les dernières valeurs sans réinstaller les écouteurs.
 * Les règles sans interface sont dans lib/carte.ts (§CARTE-REGLES), lib/geo.ts (§CARTE-CALCULS) et
 * lib/secteurs.ts (§SECTEURS-REGLES).
 */
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { KeyboardEvent, useEffect, useId, useMemo, useRef, useState } from "react";
import { BoutonAide } from "../components/Aide";
import { tuileIGN } from "../components/CarteIGN";
import { ImportSecteurs } from "../components/ImportSecteurs";
import { useMagasin } from "../donnees/magasin";
import { estAdministrateur } from "../lib/agents";
import { CATEGORIES, Categorie, etablissementsDe, Fiche, formuleAppel, lienAppel, mairieDe, normaliser, rechercher } from "../lib/annuaire";
import { centreCommune, Commune, plusProches, ResultatAdresse, texteDistance, voisinages } from "../lib/geo";
import { COUCHES, Couche, estCouche, lireCible, ressembleAUneAdresse, Selection } from "../lib/carte";
import { cleCollege, colorierZones, Secteur, ZoneCommune, zonesDepuisAnnuaire, zonesSecteurs } from "../lib/secteurs";
import { useAnnuaireOfficiel } from "../technique/annuaire";
import { actualiserCommunes, chercherAdresse, useCommunes } from "../technique/geo";
import { usePrefixeSortie } from "../technique/telephone";
import { FicheAnnuaire, icone, useFichesAnnuaire } from "./Annuaire";
import { BoutonsRepere } from "../components/Reperes";
import { Repere, repereCommune, repereFiche, reperePoint, repereVue } from "../lib/reperes";

/**
 * Lot 15 bis : la carte, outil à part entière. Fond « Plan IGN » (Géoplateforme), contours des
 * communes (geo.api.gouv.fr), établissements et mairies de l'annuaire, recherche unique
 * (établissement, commune ou adresse de la Base Adresse Nationale) et une couche de zones au choix :
 * secteurs de collège (fichier importé), circonscriptions et bassins de formation (déduits de
 * l'annuaire). Le panneau de gauche porte la recherche, les réglages et le détail de la sélection.
 */
const LIMITES_28: L.LatLngBoundsExpression = [[47.95, 0.75], [48.95, 1.99]];
const RAYONS: Record<Categorie, number> = { ecole: 5, college: 7, lycee: 8, autre: 5, mairie: 4.5 };
const NB_COULEURS = 10;

const TITRE_ZONE: Record<Couche, string> = { aucune: "", secteurs: "Collège de secteur", circonscriptions: "Circonscription", bassins: "Bassin de formation" };
const TITRES_ZONES: Record<Couche, string> = { aucune: "", secteurs: "Collèges de secteur", circonscriptions: "Circonscriptions", bassins: "Bassins de formation" };

const CLE_COUCHE = "dpm-carte-couche";
const CLE_CATEGORIES = "dpm-carte-categories";
const lireReglage = (cle: string, defaut: string) => {
  try {
    return localStorage.getItem(cle) ?? defaut;
  } catch {
    return defaut;
  }
};
const ecrireReglage = (cle: string, valeur: string) => {
  try {
    localStorage.setItem(cle, valeur);
  } catch {
    /* sans stockage : réglage pour la session */
  }
};

export function Carte({ cible }: { cible?: string }) {
  const m = useMagasin();
  const fiches = useFichesAnnuaire();
  const officiel = useAnnuaireOfficiel();
  const { communes, erreur: erreurCommunes } = useCommunes();
  const admin = estAdministrateur(m.moiReel) && !m.enTantQue;
  const depart = useMemo(() => lireCible(cible), []); // eslint-disable-line react-hooks/exhaustive-deps
  const idPanneau = useId();

  const [couche, setCouche] = useState<Couche>(() => depart.couche ?? (estCouche(lireReglage(CLE_COUCHE, "aucune")) ? (lireReglage(CLE_COUCHE, "aucune") as Couche) : "aucune"));
  const [visibles, setVisibles] = useState<Set<Categorie>>(() => {
    // 0.26.0 : une vue enregistrée impose ses catégories (vide : toutes).
    if (depart.vue) {
      const cats = depart.vue.categories.filter((c): c is Categorie => CATEGORIES.some((x) => x.id === c));
      return new Set(cats.length ? cats : CATEGORIES.map((c) => c.id));
    }
    const lu = lireReglage(CLE_CATEGORIES, "").split(",").filter((c): c is Categorie => CATEGORIES.some((x) => x.id === c));
    return new Set(lireReglage(CLE_CATEGORIES, "*") === "*" ? CATEGORIES.map((c) => c.id) : lu);
  });
  const annees = useMemo(() => [...new Set(m.secteurs.map((s) => s.annee))].sort().reverse(), [m.secteurs]);
  const [anneeChoisie, setAnnee] = useState("");
  const annee = annees.includes(anneeChoisie) ? anneeChoisie : annees[0] ?? "";
  const [selection, setSelection] = useState<Selection | null>(depart.selection);
  const [ficheComplete, setFicheComplete] = useState(false);
  const [importer, setImporter] = useState(false);

  const cadre = useRef<HTMLDivElement>(null);
  const panneau = useRef<HTMLDivElement>(null);
  const carte = useRef<L.Map | null>(null);
  const couchePoints = useRef<L.LayerGroup | null>(null);
  const coucheEtiquettes = useRef<L.LayerGroup | null>(null);
  const repereAdresse = useRef<L.Marker | null>(null);
  const points = useRef(new Map<string, L.CircleMarker>());
  const contours = useRef(new Map<string, L.Path>());

  const parCode = useMemo(() => new Map(communes.map((c) => [c.code, c])), [communes]);
  const voisines = useMemo(() => voisinages(communes), [communes]);
  const zones = useMemo(() => {
    if (couche === "secteurs") return zonesSecteurs(m.secteurs, annee, fiches);
    if (couche === "circonscriptions") return zonesDepuisAnnuaire(fiches, "circonscription");
    if (couche === "bassins") return zonesDepuisAnnuaire(fiches, "bassin");
    return new Map<string, ZoneCommune[]>();
  }, [couche, m.secteurs, annee, fiches]);
  const couleurs = useMemo(() => colorierZones(zones, voisines, NB_COULEURS), [zones, voisines]);
  /** Pour chaque zone : ses communes. */
  const membres = useMemo(() => {
    const r = new Map<string, { zone: ZoneCommune; codes: string[] }>();
    for (const [code, zs] of zones) for (const z of zs) {
      const x = r.get(z.cle) ?? { zone: z, codes: [] };
      x.codes.push(code);
      r.set(z.cle, x);
    }
    return r;
  }, [zones]);
  // Les gestionnaires d'événements de Leaflet lisent toujours les dernières valeurs.
  const etat = useRef({ zones, membres, couche });
  etat.current = { zones, membres, couche };

  const choisir = (s: Selection | null) => {
    setSelection(s);
    setFicheComplete(false);
  };
  const changerCouche = (c: Couche) => {
    setCouche(c);
    ecrireReglage(CLE_COUCHE, c);
    if (selection?.type === "zone") setSelection(null);
  };
  const basculerCategorie = (c: Categorie) => {
    const n = new Set(visibles);
    if (n.has(c)) n.delete(c);
    else n.add(c);
    setVisibles(n);
    ecrireReglage(CLE_CATEGORIES, n.size === CATEGORIES.length ? "*" : [...n].join(","));
  };

  // La carte elle-même, une fois.
  useEffect(() => {
    if (!cadre.current || carte.current) return;
    const c = L.map(cadre.current, { minZoom: 8, maxZoom: 18, zoomSnap: 0.5 });
    c.attributionControl.setPrefix(false);
    L.tileLayer(tuileIGN(0, 0, 0).replace("TILEMATRIX=0&TILEROW=0&TILECOL=0", "TILEMATRIX={z}&TILEROW={y}&TILECOL={x}"), {
      maxZoom: 18,
      attribution: '© <a href="https://www.ign.fr/" target="_blank" rel="noopener noreferrer">IGN</a> – Plan IGN · communes : geo.api.gouv.fr',
    }).addTo(c);
    if (depart.vue) c.setView([depart.vue.lat, depart.vue.lon], depart.vue.zoom);
    else c.fitBounds(LIMITES_28);
    coucheEtiquettes.current = L.layerGroup().addTo(c);
    couchePoints.current = L.layerGroup().addTo(c);
    // Les classes qui changent vont sur ce conteneur : Leaflet pose les siennes et React n'y touche pas.
    const zoom = () => cadre.current?.classList.toggle("carte-outil__carte--proche", c.getZoom() >= 10);
    c.on("zoomend", zoom);
    zoom();
    carte.current = c;
    void actualiserCommunes();
    const redimension = new ResizeObserver(() => c.invalidateSize());
    redimension.observe(cadre.current);
    return () => {
      redimension.disconnect();
      c.remove();
      carte.current = null;
    };
  }, []);

  // Contours des communes : créés une fois ; leur aspect suit la couche choisie (classes CSS).
  useEffect(() => {
    const c = carte.current;
    if (!c || !communes.length) return;
    const groupe = L.layerGroup().addTo(c);
    contours.current.clear();
    const survol = (code: string, actif: boolean) => {
      const zs = etat.current.zones.get(code) ?? [];
      const codes = zs.length === 1 ? etat.current.membres.get(zs[0].cle)?.codes ?? [code] : [code];
      for (const k of codes) contours.current.get(k)?.getElement()?.classList.toggle("zone--survol", actif);
    };
    for (const x of communes) {
      const calque = L.geoJSON({ type: "Feature", properties: {}, geometry: { type: "MultiPolygon", coordinates: x.polygones } } as GeoJSON.Feature, {
        style: () => ({ className: "contour-commune", weight: 0.8, fillOpacity: 1 }),
      }).getLayers()[0] as L.Path;
      calque.bindTooltip(() => infobulle(x, etat.current.zones.get(x.code) ?? [], etat.current.couche), { sticky: true, direction: "top", className: "infobulle-carte" });
      calque.on("mouseover", () => survol(x.code, true));
      calque.on("mouseout", () => survol(x.code, false));
      calque.on("click", () => {
        const zs = etat.current.zones.get(x.code) ?? [];
        choisir(zs.length === 1 ? { type: "zone", cle: zs[0].cle } : { type: "commune", code: x.code });
      });
      calque.addTo(groupe);
      contours.current.set(x.code, calque);
    }
    groupe.eachLayer((l) => (l as L.Path).bringToBack());
    return () => {
      groupe.remove();
      contours.current.clear();
    };
  }, [communes]);

  // Aspect des communes et étiquettes des zones.
  const fiche = selection?.type === "fiche" ? fiches.find((f) => f.cle === selection.cle) : undefined;
  useEffect(() => {
    const codeChoisi = selection?.type === "commune" ? selection.code : selection?.type === "adresse" ? selection.adresse.codeCommune : "";
    const choisies = new Set(selection?.type === "zone" ? membres.get(selection.cle)?.codes ?? [] : codeChoisi ? [codeChoisi] : []);
    for (const [code, calque] of contours.current) {
      const el = calque.getElement();
      if (!el) continue;
      const zs = zones.get(code) ?? [];
      el.setAttribute("class", [
        "contour-commune leaflet-interactive",
        couche === "aucune" ? "" : zs.length === 0 ? "zone zone--sans" : zs.length > 1 ? "zone zone--partagee" : `zone zone--c${couleurs.get(zs[0].cle) ?? 0}`,
        choisies.has(code) ? "zone--choisie" : "",
      ].filter(Boolean).join(" "));
    }
    const etiquettes = coucheEtiquettes.current;
    if (!etiquettes) return;
    etiquettes.clearLayers();
    if (couche === "aucune") return;
    const poser = (lat: number, lon: number, texte: string, classe = "") =>
      L.marker([lat, lon], { icon: L.divIcon({ className: `etiquette-zone ${classe}`, html: `<span>${echapper(texte)}</span>`, iconSize: undefined }), interactive: false, keyboard: false }).addTo(etiquettes);
    for (const { zone, codes } of membres.values()) {
      // L'étiquette va au centre des communes propres à la zone (pas sur une ville partagée).
      const centres = codes.filter((k) => (zones.get(k) ?? []).length === 1).map((k) => parCode.get(k)).map((x) => (x ? centreCommune(x) : null)).filter((x): x is { lat: number; lon: number } => Boolean(x));
      if (!centres.length) continue;
      poser(centres.reduce((s, p) => s + p.lat, 0) / centres.length, centres.reduce((s, p) => s + p.lon, 0) / centres.length, zone.court);
    }
    for (const [code, zs] of zones) {
      if (zs.length < 2) continue;
      const x = parCode.get(code);
      const p = x ? centreCommune(x) : null;
      if (p) poser(p.lat, p.lon, `${x!.nom} : ${zs.length} ${couche === "secteurs" ? "collèges" : "zones"}`, "etiquette-zone--partagee");
    }
  }, [zones, couleurs, membres, couche, parCode, selection, communes]);

  // Les points des catégories affichées.
  useEffect(() => {
    const groupe = couchePoints.current;
    if (!groupe) return;
    groupe.clearLayers();
    points.current.clear();
    for (const f of fiches) {
      if (f.lat === null || f.lon === null || !visibles.has(f.categorie)) continue;
      const p = L.circleMarker([f.lat, f.lon], { radius: RAYONS[f.categorie], className: `point-carte point-carte--${f.categorie}`, weight: 1.5, fillOpacity: 0.9 });
      p.bindTooltip(`<strong>${echapper(f.nom)}</strong><br>${echapper(f.commune)}`, { direction: "top", offset: [0, -4], className: "infobulle-carte" });
      p.on("click", () => choisir({ type: "fiche", cle: f.cle }));
      p.addTo(groupe);
      points.current.set(f.cle, p);
    }
  }, [fiches, visibles]);

  // Point de la fiche choisie mis en avant.
  useEffect(() => {
    points.current.forEach((p, cle) => {
      const choisi = selection?.type === "fiche" && cle === selection.cle;
      p.getElement()?.classList.toggle("point-carte--choisi", choisi);
      if (choisi) p.bringToFront();
    });
  }, [selection, fiches, visibles]);

  // Repère de l'adresse cherchée.
  useEffect(() => {
    repereAdresse.current?.remove();
    repereAdresse.current = null;
    const c = carte.current;
    if (!c || selection?.type !== "adresse") return;
    const a = selection.adresse;
    repereAdresse.current = L.marker([a.lat, a.lon], {
      icon: L.divIcon({ className: "repere-adresse", html: '<span class="fr-icon-map-pin-2-fill" aria-hidden="true"></span>', iconSize: [32, 32], iconAnchor: [16, 30] }),
      keyboard: false,
      title: a.libelle,
    }).addTo(c);
  }, [selection]);

  // La carte se rend à la sélection quand elle vient du panneau ou d'un lien (pas d'un clic sur la carte).
  const dejaVu = useRef<Selection | null>(null);
  useEffect(() => {
    const c = carte.current;
    if (!c || !selection?.deplacer || dejaVu.current === selection) return;
    const allerA = (bornes: L.LatLngBounds) => c.flyToBounds(bornes, { padding: [32, 32], maxZoom: 14, duration: 0.6 });
    const bornesDe = (codes: string[]) => {
      const pts = codes.flatMap((k) => parCode.get(k)?.polygones.flatMap((p) => p[0] ?? []) ?? []).map(([lon, lat]) => L.latLng(lat, lon));
      return pts.length ? L.latLngBounds(pts) : null;
    };
    if (selection.type === "fiche") {
      if (!fiche || fiche.lat === null || fiche.lon === null) return; // annuaire pas encore chargé
      c.flyTo([fiche.lat, fiche.lon], Math.max(c.getZoom(), 14), { duration: 0.6 });
    } else if (selection.type === "adresse") {
      c.flyTo([selection.adresse.lat, selection.adresse.lon], 15, { duration: 0.6 });
    } else {
      const b = bornesDe(selection.type === "commune" ? [selection.code] : membres.get(selection.cle)?.codes ?? []);
      if (!b) return; // contours ou zones pas encore prêts
      allerA(b);
    }
    dejaVu.current = selection;
  }, [selection, fiche, parCode, membres]);

  // Une nouvelle sélection : le panneau remonte pour en montrer le détail.
  useEffect(() => {
    if (selection && panneau.current && panneau.current.scrollHeight > panneau.current.clientHeight) panneau.current.scrollTo({ top: 0, behavior: "smooth" });
  }, [selection]);

  const comptes = useMemo(() => {
    const r = new Map<Categorie, number>();
    for (const f of fiches) if (f.lat !== null) r.set(f.categorie, (r.get(f.categorie) ?? 0) + 1);
    return r;
  }, [fiches]);
  const secteursAnnee = useMemo(() => m.secteurs.filter((s) => s.annee === annee), [m.secteurs, annee]);

  /** §CARTE-REPERE-VUE — La vue du moment, comme repère : centre, zoom, zones, catégories, sélection. */
  const repereDeLaVue = (): Repere => {
    const c = carte.current;
    const centre = c?.getCenter() ?? L.latLng(48.45, 1.4);
    const s = selection;
    const sel = s?.type === "fiche" ? { type: "fiche" as const, cle: s.cle } : s?.type === "commune" ? { type: "commune" as const, cle: s.code } : s?.type === "zone" ? { type: "zone" as const, cle: s.cle } : undefined;
    const nomSel = s?.type === "fiche" ? fiche?.nom : s?.type === "commune" ? parCode.get(s.code)?.nom : s?.type === "zone" ? membres.get(s.cle)?.zone.libelle : s?.type === "adresse" ? s.adresse.libelle : "";
    const toutes = visibles.size === CATEGORIES.length;
    const cats = toutes ? "tous les établissements" : visibles.size ? CATEGORIES.filter((x) => visibles.has(x.id)).map((x) => x.libelle.toLowerCase()).join(", ") : "sans établissements";
    return repereVue(
      { lat: centre.lat, lon: centre.lng, zoom: c?.getZoom() ?? 9, couche, categories: toutes ? [] : [...visibles], selection: sel },
      `Carte${nomSel ? ` : ${nomSel}` : couche !== "aucune" ? ` : ${COUCHES.find((x) => x.id === couche)?.libelle}` : ""}`,
      `${COUCHES.find((x) => x.id === couche)?.libelle ?? "Communes"} · ${cats}`,
    );
  };
  const repereSelection: Repere | null =
    selection?.type === "fiche" && fiche
      ? repereFiche(fiche)
      : selection?.type === "commune" && parCode.get(selection.code)
        ? repereCommune(selection.code, parCode.get(selection.code)!.nom)
        : selection?.type === "adresse"
          ? reperePoint(selection.adresse.lat, selection.adresse.lon, selection.adresse.libelle)
          : null;

  const detail = (() => {
    if (!selection) return null;
    const fermer = () => choisir(null);
    const sur = (s: Selection) => choisir({ ...s, deplacer: true });
    if (selection.type === "fiche") return fiche ? <DetailFiche fiche={fiche} zones={zones.get(fiche.codeCommune) ?? []} couche={couche} aSonSecteur={membres.has(fiche.uai)} onZone={(cle) => sur({ type: "zone", cle })} onComplete={() => setFicheComplete(true)} onFermer={fermer} /> : null;
    if (selection.type === "adresse")
      return <DetailAdresse adresse={selection.adresse} toutes={fiches} zones={zones.get(selection.adresse.codeCommune) ?? []} couche={couche} onZone={(cle) => sur({ type: "zone", cle })} onFiche={(f) => sur({ type: "fiche", cle: f.cle })} onFermer={fermer} />;
    if (selection.type === "zone") {
      const x = membres.get(selection.cle);
      return x ? <DetailZone zone={x.zone} codes={x.codes} couche={couche} zones={zones} parCode={parCode} secteurs={secteursAnnee} annee={annee} toutes={fiches} onCommune={(code) => sur({ type: "commune", code })} onFiche={(f) => sur({ type: "fiche", cle: f.cle })} onFermer={fermer} /> : null;
    }
    const x = parCode.get(selection.code);
    return x ? <DetailCommune commune={x} toutes={fiches} zones={zones.get(x.code) ?? []} couche={couche} onZone={(cle) => sur({ type: "zone", cle })} onFiche={(f) => sur({ type: "fiche", cle: f.cle })} onFermer={fermer} /> : null;
  })();

  return (
    <div className={`carte-outil carte-outil--${couche}`}>
      <div className="carte-outil__recherche">
        <h1 className="titre-page fr-mb-1w">Carte <BoutonAide cible="carte" /></h1>
        <RechercheCarte fiches={fiches} communes={communes} onChoisir={(s) => choisir({ ...s, deplacer: true })} />
      </div>

      <div className="carte-outil__cadre">
        <div ref={cadre} className="carte-outil__carte" role="region" aria-label="Carte des établissements, des mairies et des zones d'Eure-et-Loir" />
        {!communes.length && erreurCommunes && (
          <p className="carte-outil__avertissement fr-text--sm" role="status">Les contours des communes ne répondent pas pour l'instant : la carte s'affiche sans les communes ni les zones.</p>
        )}
      </div>

      <div className="carte-outil__panneau" id={idPanneau} ref={panneau}>
        {detail && (
          <section className="detail-carte" aria-live="polite">
            {detail}
            {repereSelection && (
              <div className="detail-carte__reperes">
                <BoutonsRepere repere={repereSelection} ici={false} />
              </div>
            )}
          </section>
        )}
        <div className="carte-outil__vue">
          <span className="fr-text--sm">
            <span className="fr-icon-road-map-line fr-icon--sm" aria-hidden="true" /> Cette vue
          </span>
          <BoutonsRepere repere={repereDeLaVue} />
        </div>

        <fieldset className="fr-fieldset carte-outil__bloc" aria-labelledby={`${idPanneau}-zones`}>
          <legend className="fr-fieldset__legend fr-text--md fr-mb-1w" id={`${idPanneau}-zones`}>Zones</legend>
          {COUCHES.map((c) => (
            <div className="fr-fieldset__element fr-mb-1v" key={c.id}>
              <div className="fr-radio-group fr-radio-group--sm">
                <input type="radio" id={`${idPanneau}-${c.id}`} name={`${idPanneau}-couche`} checked={couche === c.id} onChange={() => changerCouche(c.id)} />
                <label className="fr-label" htmlFor={`${idPanneau}-${c.id}`}>{c.libelle}<span className="fr-hint-text">{c.aide}</span></label>
              </div>
            </div>
          ))}
          {couche === "secteurs" && annees.length > 1 && (
            <div className="fr-select-group fr-mt-1w fr-mb-0">
              <label className="fr-label" htmlFor={`${idPanneau}-annee`}>Rentrée</label>
              <select className="fr-select" id={`${idPanneau}-annee`} value={annee} onChange={(e) => { setAnnee(e.target.value); if (selection?.type === "zone") choisir(null); }}>
                {annees.map((a) => <option key={a} value={a}>{a}</option>)}
              </select>
            </div>
          )}
          {couche === "secteurs" && !m.secteurs.length && (
            <div className="fr-alert fr-alert--info fr-alert--sm fr-mt-1w">
              <p>
                Aucun secteur n'est encore enregistré.{" "}
                {admin ? <button type="button" className="fr-link" onClick={() => setImporter(true)}>Importer le fichier « Montants CM2 par secteur de CLG »</button> : "Un administrateur peut importer le fichier « Montants CM2 par secteur de CLG »."}
              </p>
            </div>
          )}
        </fieldset>

        <fieldset className="fr-fieldset carte-outil__bloc" aria-labelledby={`${idPanneau}-points`}>
          <legend className="fr-fieldset__legend fr-text--md fr-mb-1w" id={`${idPanneau}-points`}>Établissements et mairies</legend>
          {CATEGORIES.map((c) => (
            <div className="fr-fieldset__element fr-mb-1v" key={c.id}>
              <div className="fr-checkbox-group fr-checkbox-group--sm">
                <input type="checkbox" id={`${idPanneau}-cat-${c.id}`} checked={visibles.has(c.id)} onChange={() => basculerCategorie(c.id)} />
                <label className="fr-label" htmlFor={`${idPanneau}-cat-${c.id}`}>
                  <span className={`pastille-point pastille-point--${c.id}`} aria-hidden="true" />&nbsp;{c.libelle}{comptes.get(c.id) ? ` (${comptes.get(c.id)})` : ""}
                </label>
              </div>
            </div>
          ))}
          {!fiches.length && officiel.enCours && <p className="fr-text--xs texte-discret fr-mb-0">Chargement de l'annuaire…</p>}
        </fieldset>

        <p className="fr-text--xs texte-discret carte-outil__sources">
          Plan IGN, communes de geo.api.gouv.fr, établissements et mairies de l'annuaire
          {m.secteurs.length ? `, secteurs importés (rentrée${annees.length > 1 ? "s" : ""} ${[...annees].reverse().join(", ")})` : ""}.{" "}
          <a href="#/annuaire">Ouvrir l'annuaire</a>
        </p>
        {admin && (
          <button type="button" className="fr-btn fr-btn--tertiary fr-btn--sm fr-icon-upload-line fr-btn--icon-left" disabled={!fiches.length} onClick={() => setImporter(true)}>
            Importer les secteurs de collège
          </button>
        )}
      </div>

      {ficheComplete && fiche && <FicheAnnuaire fiche={fiche} fiches={fiches} onFermer={() => setFicheComplete(false)} />}
      {importer && <ImportSecteurs fiches={fiches} onFermer={() => setImporter(false)} />}
    </div>
  );
}

const echapper = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

function infobulle(x: Commune, zs: ZoneCommune[], couche: Couche): string {
  const nom = `<strong>${echapper(x.nom)}</strong>`;
  if (couche === "aucune") return `${nom}${x.population ? ` · ${x.population.toLocaleString("fr-FR")} hab.` : ""}`;
  if (!zs.length) return `${nom}<br>${couche === "circonscriptions" ? "Pas d'école publique : circonscription non déduite" : couche === "bassins" ? "Pas d'établissement : bassin non déduit" : "Pas de collège de secteur connu"}`;
  return `${nom}<br>${zs.map((z) => echapper(z.libelle)).join("<br>")}`;
}

// ---------------------------------------------------------------------------
// Recherche unique : établissements et mairies, communes, adresses

type Suggestion =
  | { type: "commune"; commune: Commune }
  | { type: "fiche"; fiche: Fiche }
  | { type: "adresse"; adresse: ResultatAdresse };

function RechercheCarte({ fiches, communes, onChoisir }: { fiches: Fiche[]; communes: Commune[]; onChoisir: (s: Selection) => void }) {
  const id = useId();
  const [texte, setTexte] = useState("");
  const [adresses, setAdresses] = useState<ResultatAdresse[]>([]);
  const [etatBan, setEtatBan] = useState<"" | "recherche" | "erreur">("");
  const [actif, setActif] = useState(-1);
  const [ouvert, setOuvert] = useState(false);
  const choisi = useRef("");
  const q = texte.trim();
  const libre = q.length >= 2 && texte !== choisi.current;

  const trouvees = useMemo(() => {
    if (!libre) return { communes: [] as Commune[], fiches: [] as Fiche[] };
    const n = normaliser(q);
    const cs = communes
      .map((c) => ({ c, n: normaliser(c.nom) }))
      .filter((x) => x.n.includes(n) || x.n.replace(/ /g, "").includes(n.replace(/ /g, "")))
      .sort((a, b) => Number(!a.n.startsWith(n)) - Number(!b.n.startsWith(n)) || a.n.length - b.n.length)
      .slice(0, 3)
      .map((x) => x.c);
    return { communes: cs, fiches: rechercher(fiches, q).filter((f) => f.lat !== null).slice(0, 5) };
  }, [q, libre, communes, fiches]);

  useEffect(() => {
    setActif(-1);
    if (!libre || q.length < 3 || !ressembleAUneAdresse(q)) {
      setAdresses([]);
      setEtatBan("");
      return;
    }
    const controle = new AbortController();
    const minuteur = window.setTimeout(() => {
      setEtatBan("recherche");
      chercherAdresse(q, communes, controle.signal)
        .then((r) => {
          setAdresses(r);
          setEtatBan("");
        })
        .catch((e: unknown) => {
          if (!(e instanceof DOMException && e.name === "AbortError")) setEtatBan("erreur");
        });
    }, 250);
    return () => {
      controle.abort();
      window.clearTimeout(minuteur);
    };
  }, [q, libre, communes]);

  const liste: Suggestion[] = [
    ...trouvees.communes.map((commune) => ({ type: "commune" as const, commune })),
    ...trouvees.fiches.map((fiche) => ({ type: "fiche" as const, fiche })),
    ...adresses.map((adresse) => ({ type: "adresse" as const, adresse })),
  ];
  const visible = ouvert && liste.length > 0;
  const choisir = (s: Suggestion) => {
    const libelle = s.type === "commune" ? s.commune.nom : s.type === "fiche" ? s.fiche.nom : s.adresse.libelle;
    choisi.current = libelle;
    setTexte(libelle);
    setOuvert(false);
    onChoisir(s.type === "commune" ? { type: "commune", code: s.commune.code } : s.type === "fiche" ? { type: "fiche", cle: s.fiche.cle } : { type: "adresse", adresse: s.adresse });
  };
  const clavier = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown" && liste.length) {
      e.preventDefault();
      setOuvert(true);
      setActif((actif + 1) % liste.length);
    } else if (e.key === "ArrowUp" && liste.length) {
      e.preventDefault();
      setActif(actif <= 0 ? liste.length - 1 : actif - 1);
    } else if (e.key === "Enter" && visible) {
      e.preventDefault();
      choisir(liste[Math.max(0, actif)]);
    } else if (e.key === "Escape") {
      if (visible) setOuvert(false);
      else setTexte("");
    }
  };
  let i = -1;
  const groupe = (titre: string, type: Suggestion["type"]) => {
    const elements = liste.filter((s) => s.type === type);
    if (!elements.length) return null;
    return (
      <>
        <li role="presentation" className="recherche-carte__groupe">{titre}</li>
        {elements.map((s) => {
          i += 1;
          const n = i;
          const [icon, nom, sous] =
            s.type === "commune" ? ["fr-icon-community-line", s.commune.nom, s.commune.codesPostaux[0] ?? ""]
            : s.type === "fiche" ? [icone(s.fiche.categorie), s.fiche.nom, s.fiche.commune]
            : ["fr-icon-map-pin-2-line", s.adresse.libelle, ""];
          return (
            <li key={`${type}-${n}`} id={`${id}-s${n}`} role="option" aria-selected={n === actif} className={n === actif ? "recherche-annuaire__suggestion--active" : ""}
              onMouseDown={(e) => { e.preventDefault(); choisir(s); }} onMouseEnter={() => setActif(n)}>
              <span className={`${icon} fr-icon--sm`} aria-hidden="true" />
              <span className="recherche-annuaire__nom">{nom}</span>
              <span className="texte-discret fr-text--xs">{sous}</span>
            </li>
          );
        })}
      </>
    );
  };
  return (
    <div className="recherche-carte" role="search">
      <label className="fr-label fr-sr-only" htmlFor={`${id}-champ`}>Chercher un établissement, une commune ou une adresse</label>
      <div className="recherche-carte__champ">
        <span className="recherche-annuaire__icone fr-icon-search-line" aria-hidden="true" />
        <input
          id={`${id}-champ`}
          className="fr-input recherche-annuaire__champ"
          type="search"
          role="combobox"
          aria-expanded={visible}
          aria-controls={`${id}-liste`}
          aria-autocomplete="list"
          aria-activedescendant={visible && actif >= 0 ? `${id}-s${actif}` : undefined}
          aria-describedby={`${id}-aide`}
          autoComplete="off"
          placeholder="École, commune, adresse…"
          value={texte}
          onChange={(e) => {
            setTexte(e.target.value);
            setOuvert(true);
          }}
          onFocus={() => setOuvert(true)}
          onBlur={() => window.setTimeout(() => setOuvert(false), 150)}
          onKeyDown={clavier}
        />
        {etatBan === "recherche" && <span className="recherche-carte__etat texte-discret fr-text--xs">Adresses…</span>}
        {visible && (
          <ul className="recherche-annuaire__suggestions" id={`${id}-liste`} role="listbox" aria-label="Suggestions">
            {groupe("Communes", "commune")}
            {groupe("Établissements et mairies", "fiche")}
            {groupe("Adresses", "adresse")}
          </ul>
        )}
      </div>
      <p className="fr-text--xs texte-discret fr-mt-1v fr-mb-0" id={`${id}-aide`}>
        {etatBan === "erreur" ? "La Base Adresse Nationale ne répond pas ; établissements et communes restent cherchables." : "Une adresse avec sa commune (« 12 rue Jean Moulin Lucé ») : seule l'adresse part vers la Base Adresse Nationale."}
      </p>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Détail de la sélection (dans le panneau)

function Entete({ surtitre, titre, onFermer }: { surtitre: string; titre: string; onFermer: () => void }) {
  return (
    <>
      <button type="button" className="detail-carte__fermer fr-icon-close-line" aria-label="Fermer le détail" title="Fermer" onClick={onFermer} />
      {surtitre && <p className="detail-carte__surtitre">{surtitre}</p>}
      <h2 className="detail-carte__titre">{titre}</h2>
    </>
  );
}

function Lien({ children, onClick }: { children: React.ReactNode; onClick: () => void }) {
  return <button type="button" className="detail-carte__lien" onClick={onClick}>{children}</button>;
}

function ListeProches({ titre, elements, onFiche }: { titre: string; elements: { fiche: Fiche; km: number }[]; onFiche: (f: Fiche) => void }) {
  if (!elements.length) return null;
  return (
    <>
      <p className="detail-carte__sous-titre">{titre}</p>
      <ul className="detail-carte__liste">
        {elements.map(({ fiche, km }) => (
          <li key={fiche.cle}><Lien onClick={() => onFiche(fiche)}>{fiche.nom}</Lien><span className="texte-discret">{texteDistance(km)}</span></li>
        ))}
      </ul>
    </>
  );
}

function LignesZones({ zones, couche, onZone }: { zones: ZoneCommune[]; couche: Couche; onZone: (cle: string) => void }) {
  if (couche === "aucune" || !zones.length) return null;
  return (
    <>
      <p className="detail-carte__sous-titre">{zones.length > 1 ? `${TITRES_ZONES[couche]} (${zones.length})` : TITRE_ZONE[couche]}</p>
      <ul className="detail-carte__liste">
        {zones.map((z) => <li key={z.cle}><Lien onClick={() => onZone(z.cle)}>{z.libelle}</Lien></li>)}
      </ul>
      {couche === "secteurs" && zones.length > 1 && <p className="fr-text--xs texte-discret fr-mb-1w">Commune partagée : le collège dépend de l'adresse (voir la Base de sectorisation).</p>}
    </>
  );
}

function DetailFiche({ fiche: f, zones, couche, aSonSecteur, onZone, onComplete, onFermer }: {
  fiche: Fiche; zones: ZoneCommune[]; couche: Couche; aSonSecteur: boolean; onZone: (cle: string) => void; onComplete: () => void; onFermer: () => void;
}) {
  const prefixe = usePrefixeSortie();
  const r = f.responsable;
  return (
    <>
      <Entete surtitre={`${f.nature}${f.statut === "Privé" ? " (privé)" : ""}`} titre={f.nom} onFermer={onFermer} />
      <p className="fr-text--sm fr-mb-1w">{f.adresse.join(", ")}{f.adresse.length ? ", " : ""}{f.codePostal} {f.commune}</p>
      {r && (r.civilite || r.nom) && <p className="fr-text--sm fr-mb-1w"><span className="texte-discret">{r.civilite ? formuleAppel(f, r.civilite) : r.fonction}</span>{r.nom ? ` · ${r.nom}` : ""}</p>}
      <ul className="detail-carte__actions">
        {f.telephone && <li><a className="fr-link fr-icon-phone-line fr-link--icon-left fr-text--sm" href={lienAppel(f.telephone, prefixe)}>{f.telephone}</a></li>}
        {f.courriel && <li><a className="fr-link fr-icon-mail-line fr-link--icon-left fr-text--sm" href={`mailto:${f.courriel}`}>{f.courriel}</a></li>}
      </ul>
      {/* Pour un collège, en couche « Secteurs », son propre secteur plutôt que ceux de sa commune. */}
      {couche === "secteurs" && f.categorie === "college" ? (
        aSonSecteur && <p className="fr-text--sm fr-mt-1w fr-mb-0"><Lien onClick={() => onZone(f.uai)}>Voir son secteur</Lien></p>
      ) : (
        <LignesZones zones={zones} couche={couche} onZone={onZone} />
      )}
      <button type="button" className="fr-btn fr-btn--secondary fr-btn--sm fr-icon-file-text-line fr-btn--icon-left fr-mt-1w" onClick={onComplete}>Ouvrir la fiche complète</button>
    </>
  );
}

/** Une adresse : sa zone, et les établissements les plus proches (à vol d'oiseau). */
function DetailAdresse({ adresse, toutes, zones, couche, onZone, onFiche, onFermer }: {
  adresse: ResultatAdresse; toutes: Fiche[]; zones: ZoneCommune[]; couche: Couche; onZone: (cle: string) => void; onFiche: (f: Fiche) => void; onFermer: () => void;
}) {
  const mairie = mairieDe(toutes, adresse.codeCommune);
  return (
    <>
      <Entete surtitre="Adresse" titre={adresse.libelle} onFermer={onFermer} />
      {mairie && <p className="fr-text--sm fr-mb-1w"><Lien onClick={() => onFiche(mairie)}>{mairie.nom}</Lien></p>}
      <LignesZones zones={zones} couche={couche} onZone={onZone} />
      <ListeProches titre="Écoles les plus proches" elements={plusProches(toutes, adresse.lat, adresse.lon, ["ecole"], 4)} onFiche={onFiche} />
      <ListeProches titre="Collèges les plus proches" elements={plusProches(toutes, adresse.lat, adresse.lon, ["college"], 2)} onFiche={onFiche} />
      <p className="fr-text--xs texte-discret fr-mb-0">Distances à vol d'oiseau. L'école et le collège de secteur dépendent de la carte scolaire, pas de la distance.</p>
    </>
  );
}

/** Une commune : population, mairie, zone(s), établissements. */
function DetailCommune({ commune, toutes, zones, couche, onZone, onFiche, onFermer }: {
  commune: Commune; toutes: Fiche[]; zones: ZoneCommune[]; couche: Couche; onZone: (cle: string) => void; onFiche: (f: Fiche) => void; onFermer: () => void;
}) {
  const mairie = mairieDe(toutes, commune.code);
  const etablissements = etablissementsDe(toutes, commune.code).filter((f) => f.categorie !== "autre");
  return (
    <>
      <Entete surtitre="Commune" titre={commune.nom} onFermer={onFermer} />
      <p className="fr-text--sm texte-discret fr-mb-1w">
        {commune.population ? `${commune.population.toLocaleString("fr-FR")} habitants` : "Population inconnue"}
        {commune.codesPostaux.length ? ` · ${commune.codesPostaux.join(", ")}` : ""}
      </p>
      {mairie && <p className="fr-text--sm fr-mb-1w"><Lien onClick={() => onFiche(mairie)}>{mairie.nom}</Lien>{mairie.responsable?.nom ? <span className="texte-discret"> · {mairie.responsable.nom}</span> : null}</p>}
      <LignesZones zones={zones} couche={couche} onZone={onZone} />
      {etablissements.length ? (
        <>
          <p className="detail-carte__sous-titre">Établissements</p>
          <ul className="detail-carte__liste">
            {etablissements.map((f) => <li key={f.cle}><Lien onClick={() => onFiche(f)}>{f.nom}</Lien></li>)}
          </ul>
        </>
      ) : (
        <p className="fr-text--sm texte-discret fr-mb-0">Pas d'établissement scolaire dans la commune.</p>
      )}
    </>
  );
}

/** Une zone : ses communes ; pour un secteur de collège, le collège et les effectifs de CM2. */
function DetailZone({ zone, codes, couche, zones, parCode, secteurs, annee, toutes, onCommune, onFiche, onFermer }: {
  zone: ZoneCommune; codes: string[]; couche: Couche; zones: Map<string, ZoneCommune[]>; parCode: Map<string, Commune>; secteurs: Secteur[]; annee: string; toutes: Fiche[];
  onCommune: (code: string) => void; onFiche: (f: Fiche) => void; onFermer: () => void;
}) {
  const fiche = couche === "secteurs" && /^\d{7}[A-Z]$/.test(zone.cle) ? toutes.find((f) => f.uai === zone.cle) : undefined;
  const lignes = couche === "secteurs" ? secteurs.filter((s) => (s.uai || cleCollege(s.college)) === zone.cle) : [];
  const effectif = new Map<string, number>();
  for (const s of lignes) if (s.codeCommune && s.origine === "secteur" && s.effectif !== null) effectif.set(s.codeCommune, (effectif.get(s.codeCommune) ?? 0) + s.effectif);
  const total = lignes.some((s) => s.effectif !== null) ? lignes.reduce((t, s) => t + (s.effectif ?? 0), 0) : null;
  const horsSecteur = lignes.filter((s) => s.origine === "hors-secteur" || !s.codeCommune).reduce((t, s) => t + (s.effectif ?? 0), 0);
  const ecoles = couche !== "secteurs" ? toutes.filter((f) => f.categorie === "ecole" && (couche === "circonscriptions" ? f.circonscription : f.bassin) === zone.cle).length : 0;
  const triees = [...codes].sort((a, b) => (effectif.get(b) ?? 0) - (effectif.get(a) ?? 0) || (parCode.get(a)?.nom ?? "").localeCompare(parCode.get(b)?.nom ?? "", "fr"));
  const habitants = codes.reduce((t, k) => t + (parCode.get(k)?.population ?? 0), 0);
  return (
    <>
      <Entete surtitre={couche === "secteurs" ? `Secteur de collège · rentrée ${annee}` : TITRE_ZONE[couche]} titre={zone.libelle} onFermer={onFermer} />
      {fiche && <p className="fr-text--sm fr-mb-1w"><Lien onClick={() => onFiche(fiche)}>Voir le collège</Lien></p>}
      <p className="fr-text--sm fr-mb-1w">
        {codes.length} commune{codes.length > 1 ? "s" : ""}{habitants ? ` · ${habitants.toLocaleString("fr-FR")} habitants` : ""}
        {couche !== "secteurs" ? ` · ${ecoles} école${ecoles > 1 ? "s" : ""}${couche === "circonscriptions" ? ` publique${ecoles > 1 ? "s" : ""}` : ""}` : ""}
      </p>
      {total !== null && (
        <p className="fr-text--sm fr-mb-1w">
          <strong>{total.toLocaleString("fr-FR")} élèves de CM2</strong>{horsSecteur ? <span className="texte-discret"> dont {horsSecteur} d'écoles hors secteur ou d'autres communes</span> : null}
        </p>
      )}
      <ul className="detail-carte__liste">
        {triees.map((k) => (
          <li key={k}>
            <Lien onClick={() => onCommune(k)}>{parCode.get(k)?.nom ?? k}</Lien>
            <span className="texte-discret">
              {(zones.get(k) ?? []).length > 1 ? "partagée" : ""}{effectif.has(k) ? `${(zones.get(k) ?? []).length > 1 ? " · " : ""}${effectif.get(k)} CM2` : ""}
            </span>
          </li>
        ))}
      </ul>
    </>
  );
}
