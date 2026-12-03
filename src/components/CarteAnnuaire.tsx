import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { CATEGORIES, Categorie, etablissementsDe, Fiche, mairieDe } from "../lib/annuaire";
import { centreCommune, Commune, plusProches, ResultatAdresse, texteDistance, voisinages } from "../lib/geo";
import { cleCollege, colorierZones, Secteur, ZoneCommune, zonesDepuisAnnuaire, zonesSecteurs } from "../lib/secteurs";
import { actualiserCommunes, chercherAdresse, useCommunes } from "../technique/geo";
import { tuileIGN } from "./CarteIGN";

/**
 * Lot 15 : carte de l'annuaire. Fond « Plan IGN » (Géoplateforme), contours des communes
 * (geo.api.gouv.fr), établissements et mairies en points de couleur, recherche d'adresse (Base
 * Adresse Nationale), et une couche de zones au choix : secteurs de collège (fichier importé),
 * circonscriptions et bassins de formation (déduits de l'annuaire). La vue Liste donne les mêmes
 * informations sans carte.
 */
const LIMITES_28: L.LatLngBoundsExpression = [[47.95, 0.75], [48.95, 1.99]];
const RAYONS: Record<Categorie, number> = { ecole: 5, college: 7, lycee: 8, autre: 5, mairie: 4.5 };
const NB_COULEURS = 10;

export type Couche = "aucune" | "secteurs" | "circonscriptions" | "bassins";
const COUCHES: { id: Couche; libelle: string }[] = [
  { id: "aucune", libelle: "Communes" },
  { id: "secteurs", libelle: "Secteurs de collège" },
  { id: "circonscriptions", libelle: "Circonscriptions" },
  { id: "bassins", libelle: "Bassins de formation" },
];
const CLE_COUCHE = "dpm-carte-couche";
const CLE_POINTS = "dpm-carte-points";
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

type Encart = { type: "commune"; code: string } | { type: "zone"; cle: string } | null;

export function CarteAnnuaire({ fiches, toutes, secteurs, choisie, onOuvrir, onImporterSecteurs }: {
  fiches: Fiche[];
  toutes: Fiche[];
  secteurs: Secteur[];
  choisie?: string;
  onOuvrir: (f: Fiche) => void;
  /** Présent pour l'administrateur : import du fichier des secteurs. */
  onImporterSecteurs?: () => void;
}) {
  const idCouches = useId();
  const cadre = useRef<HTMLDivElement>(null);
  const carte = useRef<L.Map | null>(null);
  const couchePoints = useRef<L.LayerGroup | null>(null);
  const coucheEtiquettes = useRef<L.LayerGroup | null>(null);
  const repereAdresse = useRef<L.Marker | null>(null);
  const points = useRef(new Map<string, L.CircleMarker>());
  const contours = useRef(new Map<string, L.Path>());
  const { communes } = useCommunes();
  const [couche, setCouche] = useState<Couche>(() => {
    const c = lireReglage(CLE_COUCHE, "aucune");
    return COUCHES.some((x) => x.id === c) ? (c as Couche) : "aucune";
  });
  const [avecPoints, setAvecPoints] = useState(() => lireReglage(CLE_POINTS, "oui") === "oui");
  const annees = useMemo(() => [...new Set(secteurs.map((s) => s.annee))].sort().reverse(), [secteurs]);
  const [anneeChoisie, setAnnee] = useState("");
  const annee = annees.includes(anneeChoisie) ? anneeChoisie : annees[0] ?? "";
  const [encart, setEncart] = useState<Encart>(null);
  const [adresse, setAdresse] = useState<ResultatAdresse | null>(null);
  const ouvrir = useRef(onOuvrir);
  ouvrir.current = onOuvrir;

  const parCode = useMemo(() => new Map(communes.map((c) => [c.code, c])), [communes]);
  const voisines = useMemo(() => voisinages(communes), [communes]);
  const zones = useMemo(() => {
    if (couche === "secteurs") return zonesSecteurs(secteurs, annee, toutes);
    if (couche === "circonscriptions") return zonesDepuisAnnuaire(toutes, "circonscription");
    if (couche === "bassins") return zonesDepuisAnnuaire(toutes, "bassin");
    return new Map<string, ZoneCommune[]>();
  }, [couche, secteurs, annee, toutes]);
  const couleurs = useMemo(() => colorierZones(zones, voisines, NB_COULEURS), [zones, voisines]);
  /** Pour chaque zone : ses communes, et son libellé. */
  const membres = useMemo(() => {
    const r = new Map<string, { zone: ZoneCommune; codes: string[] }>();
    for (const [code, zs] of zones) for (const z of zs) {
      const m = r.get(z.cle) ?? { zone: z, codes: [] };
      m.codes.push(code);
      r.set(z.cle, m);
    }
    return r;
  }, [zones]);
  // Les gestionnaires d'événements de Leaflet lisent toujours les dernières valeurs.
  const etat = useRef({ zones, membres, parCode, couche });
  etat.current = { zones, membres, parCode, couche };

  // La carte elle-même, une fois.
  useEffect(() => {
    if (!cadre.current || carte.current) return;
    const c = L.map(cadre.current, { minZoom: 8, maxZoom: 18, zoomSnap: 0.5 });
    c.attributionControl.setPrefix(false);
    L.tileLayer(tuileIGN(0, 0, 0).replace("TILEMATRIX=0&TILEROW=0&TILECOL=0", "TILEMATRIX={z}&TILEROW={y}&TILECOL={x}"), {
      maxZoom: 18,
      attribution: '© <a href="https://www.ign.fr/" target="_blank" rel="noopener noreferrer">IGN</a> – Plan IGN · communes : geo.api.gouv.fr',
    }).addTo(c);
    c.fitBounds(LIMITES_28);
    coucheEtiquettes.current = L.layerGroup().addTo(c);
    couchePoints.current = L.layerGroup().addTo(c);
    const zoom = () => cadre.current?.classList.toggle("carte-annuaire__carte--proche", c.getZoom() >= 10);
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
        setAdresse(null);
        setEncart(zs.length === 1 ? { type: "zone", cle: zs[0].cle } : { type: "commune", code: x.code });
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
  useEffect(() => {
    const choisies = new Set(encart?.type === "zone" ? membres.get(encart.cle)?.codes ?? [] : encart?.type === "commune" ? [encart.code] : []);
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
  }, [zones, couleurs, membres, couche, parCode, encart, communes]);

  // Les points : refaits quand la recherche ou les filtres changent.
  useEffect(() => {
    const groupe = couchePoints.current;
    if (!groupe) return;
    groupe.clearLayers();
    points.current.clear();
    if (!avecPoints) return;
    for (const f of fiches) {
      if (f.lat === null || f.lon === null) continue;
      const p = L.circleMarker([f.lat, f.lon], { radius: RAYONS[f.categorie], className: `point-carte point-carte--${f.categorie}`, weight: 1.5, fillOpacity: 0.9 });
      p.bindTooltip(`<strong>${echapper(f.nom)}</strong><br>${echapper(f.commune)}`, { direction: "top", offset: [0, -4], className: "infobulle-carte" });
      p.on("click", () => ouvrir.current(f));
      p.addTo(groupe);
      points.current.set(f.cle, p);
    }
  }, [fiches, avecPoints]);

  // La fiche ouverte : la carte s'y rend et le point est mis en avant.
  useEffect(() => {
    const c = carte.current;
    points.current.forEach((p, cle) => {
      p.getElement()?.classList.toggle("point-carte--choisi", cle === choisie);
      if (cle === choisie) p.bringToFront();
    });
    const f = choisie ? toutes.find((x) => x.cle === choisie) : undefined;
    if (c && f && f.lat !== null && f.lon !== null) c.flyTo([f.lat, f.lon], Math.max(c.getZoom(), 14), { duration: 0.6 });
  }, [choisie, fiches, toutes, avecPoints]);

  // Le repère de l'adresse cherchée.
  useEffect(() => {
    const c = carte.current;
    repereAdresse.current?.remove();
    repereAdresse.current = null;
    if (!c || !adresse) return;
    repereAdresse.current = L.marker([adresse.lat, adresse.lon], {
      icon: L.divIcon({ className: "repere-adresse", html: '<span class="fr-icon-map-pin-2-fill" aria-hidden="true"></span>', iconSize: [32, 32], iconAnchor: [16, 30] }),
      keyboard: false,
      title: adresse.libelle,
    }).addTo(c);
    c.flyTo([adresse.lat, adresse.lon], 15, { duration: 0.6 });
  }, [adresse]);

  const comptes = useMemo(() => {
    const r = new Map<Categorie, number>();
    for (const f of fiches) if (f.lat !== null) r.set(f.categorie, (r.get(f.categorie) ?? 0) + 1);
    return r;
  }, [fiches]);
  const changerCouche = (c: Couche) => {
    setCouche(c);
    ecrireReglage(CLE_COUCHE, c);
    setEncart(null);
  };
  const zoneDeAdresse = adresse ? zones.get(adresse.codeCommune) ?? [] : [];

  return (
    <div className="carte-annuaire">
      <div className="carte-annuaire__outils">
        <fieldset className="fr-segmented fr-segmented--sm carte-annuaire__couches">
          <legend className="fr-segmented__legend">Zones affichées</legend>
          <div className="fr-segmented__elements">
            {COUCHES.map((c) => (
              <div className="fr-segmented__element" key={c.id}>
                <input type="radio" id={`${idCouches}-${c.id}`} name={`${idCouches}-couche`} value={c.id} checked={couche === c.id} onChange={() => changerCouche(c.id)} />
                <label className="fr-label" htmlFor={`${idCouches}-${c.id}`}>{c.libelle}</label>
              </div>
            ))}
          </div>
        </fieldset>
        <div className="carte-annuaire__options">
          {couche === "secteurs" && annees.length > 1 && (
            <div className="fr-select-group fr-mb-0">
              <label className="fr-label fr-text--sm" htmlFor={`${idCouches}-annee`}>Rentrée</label>
              <select className="fr-select" id={`${idCouches}-annee`} value={annee} onChange={(e) => { setAnnee(e.target.value); setEncart(null); }}>
                {annees.map((a) => <option key={a} value={a}>{a}</option>)}
              </select>
            </div>
          )}
          <div className="fr-checkbox-group fr-checkbox-group--sm">
            <input type="checkbox" id={`${idCouches}-points`} checked={avecPoints} onChange={(e) => { setAvecPoints(e.target.checked); ecrireReglage(CLE_POINTS, e.target.checked ? "oui" : "non"); }} />
            <label className="fr-label" htmlFor={`${idCouches}-points`}>Établissements et mairies</label>
          </div>
        </div>
      </div>
      {couche === "secteurs" && !secteurs.length && (
        <div className="fr-alert fr-alert--info fr-alert--sm fr-mb-2w">
          <p>
            Aucun secteur n'est encore enregistré.{" "}
            {onImporterSecteurs ? (
              <button type="button" className="fr-link" onClick={onImporterSecteurs}>Importer le fichier « Montants CM2 par secteur de CLG »</button>
            ) : "Un administrateur peut importer le fichier « Montants CM2 par secteur de CLG »."}
          </p>
        </div>
      )}
      <RechercheAdresse communes={communes} onChoisir={(a) => { setAdresse(a); setEncart(null); }} />
      {/* Les classes qui changent vont sur le cadre : la div de la carte appartient à Leaflet, qui y pose les siennes. */}
      <div className={`carte-annuaire__cadre carte-annuaire__cadre--${couche}`}>
        <div ref={cadre} className="carte-annuaire__carte" role="region" aria-label="Carte des établissements, des mairies et des zones d'Eure-et-Loir" />
        {avecPoints && (
          <div className="carte-annuaire__legende" aria-hidden="true">
            {CATEGORIES.filter((c) => comptes.get(c.id)).map((c) => (
              <span key={c.id}><span className={`pastille-point pastille-point--${c.id}`} /> {c.libelle} ({comptes.get(c.id)})</span>
            ))}
          </div>
        )}
        {adresse ? (
          <EncartAdresse adresse={adresse} toutes={toutes} zones={zoneDeAdresse} couche={couche} onZone={(cle) => { setAdresse(null); setEncart({ type: "zone", cle }); }} onOuvrir={onOuvrir} onFermer={() => setAdresse(null)} />
        ) : encart?.type === "zone" && membres.has(encart.cle) ? (
          <EncartZone zone={membres.get(encart.cle)!.zone} codes={membres.get(encart.cle)!.codes} couche={couche} zones={zones} parCode={parCode} secteurs={secteurs.filter((s) => s.annee === annee)} annee={annee} toutes={toutes}
            onCommune={(code) => setEncart({ type: "commune", code })} onOuvrir={onOuvrir} onFermer={() => setEncart(null)} />
        ) : encart?.type === "commune" && parCode.has(encart.code) ? (
          <EncartCommune commune={parCode.get(encart.code)!} toutes={toutes} zones={zones.get(encart.code) ?? []} couche={couche} onZone={(cle) => setEncart({ type: "zone", cle })} onOuvrir={onOuvrir} onFermer={() => setEncart(null)} />
        ) : null}
      </div>
      <p className="fr-text--xs texte-discret fr-mt-1w fr-mb-0">
        {couche === "aucune" ? "Survolez une commune ou un point pour son nom ; un clic ouvre la fiche." : "Survolez une commune : sa zone entière s'éclaire. Un clic en donne le détail."}{" "}
        La vue <strong>Liste</strong> donne les mêmes informations sans carte.
      </p>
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

/** Champ d'adresse avec suggestions de la Base Adresse Nationale. */
function RechercheAdresse({ communes, onChoisir }: { communes: Commune[]; onChoisir: (a: ResultatAdresse) => void }) {
  const id = useId();
  const [texte, setTexte] = useState("");
  const [resultats, setResultats] = useState<ResultatAdresse[]>([]);
  const [etat, setEtat] = useState<"" | "recherche" | "aucun" | "erreur">("");
  const [actif, setActif] = useState(-1);
  const [ouvert, setOuvert] = useState(false);
  const choisi = useRef("");
  useEffect(() => {
    if (texte.trim().length < 3 || texte === choisi.current) {
      setResultats([]);
      setEtat("");
      return;
    }
    const controle = new AbortController();
    const minuteur = window.setTimeout(() => {
      setEtat("recherche");
      chercherAdresse(texte, communes, controle.signal)
        .then((r) => {
          setResultats(r);
          setActif(-1);
          setEtat(r.length ? "" : "aucun");
        })
        .catch((e: unknown) => {
          if (!(e instanceof DOMException && e.name === "AbortError")) setEtat("erreur");
        });
    }, 250);
    return () => {
      controle.abort();
      window.clearTimeout(minuteur);
    };
  }, [texte, communes]);
  const choisir = (a: ResultatAdresse) => {
    choisi.current = a.libelle;
    setTexte(a.libelle);
    setOuvert(false);
    onChoisir(a);
  };
  const visible = ouvert && resultats.length > 0;
  return (
    <div className="recherche-adresse">
      <label className="fr-label" htmlFor={`${id}-adresse`}>
        Situer une adresse <span className="fr-hint-text">En Eure-et-Loir, avec la commune : « 12 rue Jean Moulin Lucé ». Seule l'adresse est envoyée à la Base Adresse Nationale.</span>
      </label>
      <div className="recherche-adresse__champ">
        <span className="fr-icon-map-pin-2-line" aria-hidden="true" />
        <input
          id={`${id}-adresse`}
          className="fr-input"
          type="search"
          role="combobox"
          aria-expanded={visible}
          aria-controls={`${id}-liste`}
          aria-autocomplete="list"
          aria-activedescendant={visible && actif >= 0 ? `${id}-a${actif}` : undefined}
          autoComplete="off"
          value={texte}
          onChange={(e) => {
            setTexte(e.target.value);
            setOuvert(true);
          }}
          onFocus={() => setOuvert(true)}
          onBlur={() => window.setTimeout(() => setOuvert(false), 150)}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown" && resultats.length) {
              e.preventDefault();
              setOuvert(true);
              setActif((actif + 1) % resultats.length);
            } else if (e.key === "ArrowUp" && resultats.length) {
              e.preventDefault();
              setActif(actif <= 0 ? resultats.length - 1 : actif - 1);
            } else if (e.key === "Enter" && resultats.length) {
              e.preventDefault();
              choisir(resultats[Math.max(0, actif)]);
            } else if (e.key === "Escape") setOuvert(false);
          }}
        />
        {etat === "recherche" && <span className="recherche-adresse__etat texte-discret fr-text--xs">Recherche…</span>}
      </div>
      {visible && (
        <ul className="recherche-annuaire__suggestions" id={`${id}-liste`} role="listbox" aria-label="Adresses trouvées">
          {resultats.map((a, i) => (
            <li key={`${a.libelle}-${i}`} id={`${id}-a${i}`} role="option" aria-selected={i === actif} className={i === actif ? "recherche-annuaire__suggestion--active" : ""}
              onMouseDown={(e) => { e.preventDefault(); choisir(a); }} onMouseEnter={() => setActif(i)}>
              <span className={`${a.type === "municipality" ? "fr-icon-community-line" : "fr-icon-map-pin-2-line"} fr-icon--sm`} aria-hidden="true" />
              <span className="recherche-annuaire__nom">{a.libelle}</span>
              <span />
            </li>
          ))}
        </ul>
      )}
      {etat === "aucun" && <p className="fr-text--xs texte-discret fr-mt-1v fr-mb-0" role="status">Aucune adresse trouvée en Eure-et-Loir. Ajoutez le nom de la commune.</p>}
      {etat === "erreur" && <p className="fr-text--xs fr-error-text fr-mt-1v fr-mb-0" role="status">La Base Adresse Nationale ne répond pas. Réessayez dans un instant.</p>}
    </div>
  );
}

function ListeProches({ titre, elements, onOuvrir }: { titre: string; elements: { fiche: Fiche; km: number }[]; onOuvrir: (f: Fiche) => void }) {
  if (!elements.length) return null;
  return (
    <>
      <p className="encart-carte__sous-titre">{titre}</p>
      <ul className="encart-carte__liste">
        {elements.map(({ fiche, km }) => (
          <li key={fiche.cle}>
            <button type="button" className="encart-carte__lien" onClick={() => onOuvrir(fiche)}>{fiche.nom}</button>
            <span className="texte-discret">{texteDistance(km)}</span>
          </li>
        ))}
      </ul>
    </>
  );
}

const TITRE_ZONE: Record<Couche, string> = { aucune: "", secteurs: "Collège de secteur", circonscriptions: "Circonscription", bassins: "Bassin de formation" };
const TITRES_ZONES: Record<Couche, string> = { aucune: "", secteurs: "Collèges de secteur", circonscriptions: "Circonscriptions", bassins: "Bassins de formation" };

function LignesZones({ zones, couche, onZone }: { zones: ZoneCommune[]; couche: Couche; onZone: (cle: string) => void }) {
  if (couche === "aucune" || !zones.length) return null;
  return (
    <>
      <p className="encart-carte__sous-titre">{zones.length > 1 ? `${TITRES_ZONES[couche]} (${zones.length})` : TITRE_ZONE[couche]}</p>
      <ul className="encart-carte__liste">
        {zones.map((z) => <li key={z.cle}><button type="button" className="encart-carte__lien" onClick={() => onZone(z.cle)}>{z.libelle}</button></li>)}
      </ul>
      {couche === "secteurs" && zones.length > 1 && <p className="fr-text--xs texte-discret fr-mb-1w">Commune partagée : le collège dépend de l'adresse (voir la Base de sectorisation).</p>}
    </>
  );
}

/** Une adresse : où elle est, sa zone, et les établissements les plus proches (à vol d'oiseau). */
function EncartAdresse({ adresse, toutes, zones, couche, onZone, onOuvrir, onFermer }: {
  adresse: ResultatAdresse; toutes: Fiche[]; zones: ZoneCommune[]; couche: Couche; onZone: (cle: string) => void; onOuvrir: (f: Fiche) => void; onFermer: () => void;
}) {
  const ecoles = plusProches(toutes, adresse.lat, adresse.lon, ["ecole"], 4);
  const colleges = plusProches(toutes, adresse.lat, adresse.lon, ["college"], 2);
  const mairie = mairieDe(toutes, adresse.codeCommune);
  return (
    <section className="encart-carte" aria-label={`Adresse : ${adresse.libelle}`}>
      <button type="button" className="encart-carte__fermer fr-icon-close-line" aria-label="Fermer" title="Fermer" onClick={onFermer} />
      <p className="encart-carte__titre"><span className="fr-icon-map-pin-2-fill fr-icon--sm" aria-hidden="true" /> {adresse.libelle}</p>
      {mairie && <p className="fr-text--sm fr-mb-1w"><button type="button" className="encart-carte__lien" onClick={() => onOuvrir(mairie)}>{mairie.nom}</button></p>}
      <LignesZones zones={zones} couche={couche} onZone={onZone} />
      <ListeProches titre="Écoles les plus proches" elements={ecoles} onOuvrir={onOuvrir} />
      <ListeProches titre="Collèges les plus proches" elements={colleges} onOuvrir={onOuvrir} />
      <p className="fr-text--xs texte-discret fr-mb-0">Distances à vol d'oiseau. L'école et le collège de secteur dépendent de la carte scolaire, pas de la distance.</p>
    </section>
  );
}

/** Une commune : population, mairie, zone(s), établissements. */
function EncartCommune({ commune, toutes, zones, couche, onZone, onOuvrir, onFermer }: {
  commune: Commune; toutes: Fiche[]; zones: ZoneCommune[]; couche: Couche; onZone: (cle: string) => void; onOuvrir: (f: Fiche) => void; onFermer: () => void;
}) {
  const mairie = mairieDe(toutes, commune.code);
  const etablissements = etablissementsDe(toutes, commune.code).filter((f) => f.categorie !== "autre");
  return (
    <section className="encart-carte" aria-label={`Commune : ${commune.nom}`}>
      <button type="button" className="encart-carte__fermer fr-icon-close-line" aria-label="Fermer" title="Fermer" onClick={onFermer} />
      <p className="encart-carte__titre">{commune.nom}</p>
      <p className="fr-text--sm texte-discret fr-mb-1w">
        {commune.population ? `${commune.population.toLocaleString("fr-FR")} habitants` : "Population inconnue"}
        {commune.codesPostaux.length ? ` · ${commune.codesPostaux.join(", ")}` : ""}
      </p>
      {mairie && <p className="fr-text--sm fr-mb-1w"><button type="button" className="encart-carte__lien" onClick={() => onOuvrir(mairie)}>{mairie.nom}</button>{mairie.responsable?.nom ? <span className="texte-discret"> · {mairie.responsable.nom}</span> : null}</p>}
      <LignesZones zones={zones} couche={couche} onZone={onZone} />
      {etablissements.length ? (
        <>
          <p className="encart-carte__sous-titre">Établissements</p>
          <ul className="encart-carte__liste">
            {etablissements.slice(0, 8).map((f) => (
              <li key={f.cle}><button type="button" className="encart-carte__lien" onClick={() => onOuvrir(f)}>{f.nom}</button></li>
            ))}
            {etablissements.length > 8 && <li className="texte-discret">et {etablissements.length - 8} autres</li>}
          </ul>
        </>
      ) : (
        <p className="fr-text--sm texte-discret fr-mb-0">Pas d'établissement scolaire dans la commune.</p>
      )}
    </section>
  );
}

/** Une zone : ses communes ; pour un secteur de collège, le collège et les effectifs de CM2. */
function EncartZone({ zone, codes, couche, zones, parCode, secteurs, annee, toutes, onCommune, onOuvrir, onFermer }: {
  zone: ZoneCommune; codes: string[]; couche: Couche; zones: Map<string, ZoneCommune[]>; parCode: Map<string, Commune>; secteurs: Secteur[]; annee: string; toutes: Fiche[];
  onCommune: (code: string) => void; onOuvrir: (f: Fiche) => void; onFermer: () => void;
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
    <section className="encart-carte" aria-label={`${TITRE_ZONE[couche]} : ${zone.libelle}`}>
      <button type="button" className="encart-carte__fermer fr-icon-close-line" aria-label="Fermer" title="Fermer" onClick={onFermer} />
      <p className="encart-carte__surtitre">{couche === "secteurs" ? `Secteur de collège · rentrée ${annee}` : TITRE_ZONE[couche]}</p>
      <p className="encart-carte__titre">{zone.libelle}</p>
      {fiche && <p className="fr-text--sm fr-mb-1w"><button type="button" className="encart-carte__lien" onClick={() => onOuvrir(fiche)}>Ouvrir la fiche du collège</button></p>}
      <p className="fr-text--sm fr-mb-1w">
        {codes.length} commune{codes.length > 1 ? "s" : ""}{habitants ? ` · ${habitants.toLocaleString("fr-FR")} habitants` : ""}
        {couche !== "secteurs" ? ` · ${ecoles} école${ecoles > 1 ? "s" : ""}${couche === "circonscriptions" ? " publiques" : ""}` : ""}
      </p>
      {total !== null && (
        <p className="fr-text--sm fr-mb-1w">
          <strong>{total.toLocaleString("fr-FR")} élèves de CM2</strong>{horsSecteur ? <span className="texte-discret"> dont {horsSecteur} d'écoles hors secteur ou d'autres communes</span> : null}
        </p>
      )}
      <ul className="encart-carte__liste encart-carte__liste--defilante">
        {triees.map((k) => (
          <li key={k}>
            <button type="button" className="encart-carte__lien" onClick={() => onCommune(k)}>{parCode.get(k)?.nom ?? k}</button>
            <span className="texte-discret">
              {(zones.get(k) ?? []).length > 1 ? "partagée" : ""}{effectif.has(k) ? `${(zones.get(k) ?? []).length > 1 ? " · " : ""}${effectif.get(k)} CM2` : ""}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
