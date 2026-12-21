/*
 * Pilotage DPM — conçu et développé par Clément Gagnot.
 *
 * §PANNEAU-DEPLACABLE — 0.79.0 (souhait de Clément) : les outils de Rédiger et le bandeau des champs à
 * remplir se déplacent et se redimensionnent à la souris. Je les laisse à leur place d'origine tant
 * qu'on n'y touche pas ; dès qu'on tire leur poignée, ils flottent au-dessus de la page, là où on les
 * pose. Le coin en bas à droite change leur taille. « Remettre à sa place » (ou un double-clic sur la
 * poignée) les ramène dans la page. Position et taille sont retenues sur ce poste.
 *
 * §PANNEAU-PETIT-ECRAN — 0.93.0 (remarque de Clément : sur petit écran, les panneaux « se font la malle »).
 * Une place retenue en pixels sur un grand écran ne veut plus rien dire sur un petit : un panneau posé à
 * droite finissait en travers de la page, ou en bas, réduit à sa poignée. Désormais :
 *  - la place est retenue en proportion de l'espace libre (fx, fy) : un panneau rangé contre le bord droit
 *    reste contre le bord droit, quelle que soit la largeur de la fenêtre ;
 *  - le panneau entier reste dans la fenêtre (sa vraie hauteur, pas seulement sa poignée) ;
 *  - sous PETIT_ECRAN, il reprend sa place dans la page, sans oublier celle qu'il avait : elle revient
 *    quand la fenêtre redevient assez grande.
 */
import { CSSProperties, ReactNode, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

/** x, y, l, h en pixels ; fx, fy : la même place en proportion de l'espace libre (0 : à gauche / en haut, 1 : à droite / en bas). */
interface Place { x: number; y: number; l: number; h?: number; fx?: number; fy?: number }
/** En dessous, les panneaux restent dans la page : il n'y a pas la place de les faire flotter. */
export const PETIT_ECRAN = { largeur: 1100, hauteur: 640 };
export const estPetitEcran = (largeur: number, hauteur: number) => largeur < PETIT_ECRAN.largeur || hauteur < PETIT_ECRAN.hauteur;
const CLE = "pilotage-dpm:panneaux";
/** Le dernier panneau touché passe devant les autres. */
let devant = 60;

function lirePlaces(): Record<string, Place> {
  try {
    return JSON.parse(localStorage.getItem(CLE) ?? "{}") ?? {};
  } catch {
    return {};
  }
}
function ecrirePlace(cle: string, p: Place | null) {
  const toutes = lirePlaces();
  if (p) toutes[cle] = p;
  else delete toutes[cle];
  try {
    localStorage.setItem(CLE, JSON.stringify(toutes));
  } catch {
    /* stockage plein ou refusé : la place ne sera pas retenue, rien de plus. */
  }
}

const borne = (v: number, min: number, max: number) => Math.min(Math.max(v, min), Math.max(min, max));

/**
 * La place à l'écran, dans une fenêtre de cette taille : le panneau entier y tient (« haut » : sa hauteur
 * réelle, mesurée, quand elle n'est pas réglée). Une place qui connaît ses proportions (fx, fy) les suit.
 */
export function dansLaFenetre(p: Place, largeur = window.innerWidth, hauteur = window.innerHeight, haut?: number): Place {
  const l = borne(p.l, 200, largeur - 16);
  const h = p.h === undefined ? undefined : borne(p.h, 120, hauteur - 16);
  const hReelle = Math.min(h ?? haut ?? 48, hauteur - 16);
  const libreX = largeur - l - 16, libreY = hauteur - hReelle - 16;
  const x = borne(p.fx !== undefined ? 8 + p.fx * libreX : p.x, 8, 8 + libreX);
  const y = borne(p.fy !== undefined ? 8 + p.fy * libreY : p.y, 8, 8 + libreY);
  return { x, y, l, h, fx: p.fx, fy: p.fy };
}

/** La place à retenir : en pixels, et en proportion de l'espace libre de la fenêtre d'aujourd'hui. */
export function aRetenir(p: Place, largeur = window.innerWidth, hauteur = window.innerHeight, haut?: number): Place {
  const hReelle = Math.min(p.h ?? haut ?? 48, hauteur - 16);
  const libreX = largeur - p.l - 16, libreY = hauteur - hReelle - 16;
  const part = (v: number, libre: number) => (libre > 0 ? Math.round(borne((v - 8) / libre, 0, 1) * 1000) / 1000 : 0);
  return { x: p.x, y: p.y, l: p.l, h: p.h, fx: part(p.x, libreX), fy: part(p.y, libreY) };
}

export function PanneauDeplacable({ cle, nom, hauteurLibre = false, className, children }: {
  /** Le nom sous lequel la place est retenue. */
  cle: string;
  /** Ce que la poignée annonce : « Déplacer les outils ». */
  nom: string;
  /** Vrai si la hauteur se règle aussi (le bandeau) ; sinon, seule la largeur (les outils, dont les menus débordent). */
  hauteurLibre?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const boite = useRef<HTMLDivElement>(null);
  /** La place retenue (celle du grand écran) ; « place » est celle qu'on voit, recalée sur la fenêtre. */
  const retenue = useRef<Place | null>(lirePlaces()[cle] ?? null);
  const [fenetre, setFenetre] = useState(() => ({ l: window.innerWidth, h: window.innerHeight }));
  const petit = estPetitEcran(fenetre.l, fenetre.h);
  const [place, setPlace] = useState<Place | null>(() => (retenue.current ? dansLaFenetre(retenue.current) : null));

  useEffect(() => {
    const recaler = () => {
      setFenetre({ l: window.innerWidth, h: window.innerHeight });
      setPlace(retenue.current ? dansLaFenetre(retenue.current, window.innerWidth, window.innerHeight, boite.current?.offsetHeight) : null);
    };
    window.addEventListener("resize", recaler);
    return () => window.removeEventListener("resize", recaler);
  }, []);

  // Le panneau entier dans la fenêtre : sa hauteur réelle ne se connaît qu'une fois affiché.
  useLayoutEffect(() => {
    if (!place || petit || !boite.current) return;
    const juste = dansLaFenetre(place, window.innerWidth, window.innerHeight, boite.current.offsetHeight);
    if (Math.abs(juste.y - place.y) > 1 || Math.abs(juste.x - place.x) > 1) setPlace(juste);
  }, [place, petit]);

  /** Un geste à la souris (déplacer ou redimensionner), retenu quand on lâche. */
  const [souleve, setSouleve] = useState<"" | "souleve" | "pose">("");
  const geste = useCallback((e: React.PointerEvent, faire: (depart: Place, dx: number, dy: number) => Place, soulever = false) => {
    if (e.button !== 0 || !boite.current) return;
    e.preventDefault();
    const r = boite.current.getBoundingClientRect();
    const depart: Place = place ?? { x: r.left, y: r.top, l: r.width, h: hauteurLibre ? Math.min(r.height, window.innerHeight - r.top - 8) : undefined };
    const x0 = e.clientX, y0 = e.clientY;
    let derniere = depart;
    const bouger = (m: PointerEvent) => {
      // Pendant le geste, la place suit la souris (les proportions se calculent en lâchant).
      derniere = dansLaFenetre({ ...faire(depart, m.clientX - x0, m.clientY - y0), fx: undefined, fy: undefined }, window.innerWidth, window.innerHeight, boite.current?.offsetHeight);
      setPlace(derniere);
    };
    const lacher = () => {
      const r = aRetenir(derniere, window.innerWidth, window.innerHeight, boite.current?.offsetHeight);
      retenue.current = r;
      // 0.81.0 : un panneau rigide qu'on repose, avec un léger amorti (§GLISSER-MATIERE).
      if (soulever) {
        setSouleve("pose");
        window.setTimeout(() => setSouleve(""), 320);
      }
      window.removeEventListener("pointermove", bouger);
      window.removeEventListener("pointerup", lacher);
      document.body.classList.remove("panneau-en-geste");
      ecrirePlace(cle, r);
    };
    document.body.classList.add("panneau-en-geste");
    if (soulever) setSouleve("souleve");
    window.addEventListener("pointermove", bouger);
    window.addEventListener("pointerup", lacher);
  }, [place, cle, hauteurLibre]); // eslint-disable-line react-hooks/exhaustive-deps

  const [ordre, setOrdre] = useState(0);
  const passerDevant = () => {
    if (place) setOrdre(++devant);
  };

  const remettre = () => {
    setPlace(null);
    retenue.current = null;
    ecrirePlace(cle, null);
  };

  /** Au clavier aussi : les flèches déplacent le panneau (Maj : plus vite), Échap le remet en place. */
  const clavier = (e: React.KeyboardEvent) => {
    const pas = e.shiftKey ? 40 : 10;
    const d: Record<string, [number, number]> = { ArrowLeft: [-pas, 0], ArrowRight: [pas, 0], ArrowUp: [0, -pas], ArrowDown: [0, pas] };
    if (d[e.key] && boite.current) {
      e.preventDefault();
      const r = boite.current.getBoundingClientRect();
      const p = dansLaFenetre({ ...(place ?? { x: r.left, y: r.top, l: r.width, h: hauteurLibre ? r.height : undefined }), x: (place?.x ?? r.left) + d[e.key][0], y: (place?.y ?? r.top) + d[e.key][1], fx: undefined, fy: undefined }, window.innerWidth, window.innerHeight, r.height);
      setPlace(p);
      retenue.current = aRetenir(p, window.innerWidth, window.innerHeight, r.height);
      ecrirePlace(cle, retenue.current);
    } else if (e.key === "Escape" && place) {
      e.preventDefault();
      remettre();
    }
  };

  // Sur petit écran, le panneau reste dans la page (et ne se prend pas) ; sa place flottante l'attend.
  const vue = petit ? null : place;
  const style: CSSProperties | undefined = vue ? { left: vue.x, top: vue.y, width: vue.l, height: vue.h, zIndex: ordre || 60 } : undefined;
  return (
    <div ref={boite} className={`panneau-mobile${vue ? " est-flottant" : ""}${petit ? " panneau-mobile--fixe" : ""}${souleve ? ` est-${souleve}` : ""}${hauteurLibre ? " panneau-mobile--haut" : ""}${className ? ` ${className}` : ""}`} style={style} onPointerDownCapture={passerDevant}>
      {!petit && <div className="panneau-mobile__poignee">
        <button
          type="button"
          className="panneau-mobile__prise"
          title={`${nom} : faites glisser (ou flèches du clavier). Double-clic : remettre à sa place.`}
          aria-label={nom}
          onPointerDown={(e) => geste(e, (p, dx, dy) => ({ ...p, x: p.x + dx, y: p.y + dy }), true)}
          onDoubleClick={remettre}
          onKeyDown={clavier}
        >
          <span className="fr-icon-drag-move-2-line fr-icon--sm" aria-hidden="true" />
        </button>
        {vue && (
          <button type="button" className="panneau-mobile__remettre" title="Remettre à sa place dans la page" onClick={remettre}>
            <span className="fr-icon-arrow-go-back-line fr-icon--sm" aria-hidden="true" /> À sa place
          </button>
        )}
      </div>}
      <div className="panneau-mobile__corps">{children}</div>
      {!petit && <span
        className="panneau-mobile__coin"
        aria-hidden="true"
        title="Tirer pour changer la taille"
        onPointerDown={(e) => geste(e, (p, dx, dy) => ({ ...p, l: p.l + dx, h: p.h === undefined ? undefined : p.h + dy }))}
      />}
    </div>
  );
}
