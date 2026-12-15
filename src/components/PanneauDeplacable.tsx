/*
 * Pilotage DPM — conçu et développé par Clément Gagnot.
 *
 * §PANNEAU-DEPLACABLE — 0.79.0 (souhait de Clément) : les outils de Rédiger et le bandeau des champs à
 * remplir se déplacent et se redimensionnent à la souris. Je les laisse à leur place d'origine tant
 * qu'on n'y touche pas ; dès qu'on tire leur poignée, ils flottent au-dessus de la page, là où on les
 * pose. Le coin en bas à droite change leur taille. « Remettre à sa place » (ou un double-clic sur la
 * poignée) les ramène dans la page. Position et taille sont retenues sur ce poste.
 */
import { CSSProperties, ReactNode, useCallback, useEffect, useRef, useState } from "react";

interface Place { x: number; y: number; l: number; h?: number }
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

/** Je garde toujours la poignée à l'écran : un panneau ne se perd jamais hors de la fenêtre. */
function dansLaFenetre(p: Place): Place {
  const l = Math.min(Math.max(p.l, 200), window.innerWidth - 16);
  const x = Math.min(Math.max(p.x, 8), window.innerWidth - l - 8);
  const y = Math.min(Math.max(p.y, 8), window.innerHeight - 48);
  const h = p.h === undefined ? undefined : Math.min(Math.max(p.h, 120), window.innerHeight - y - 8);
  return { x, y, l, h };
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
  const [place, setPlace] = useState<Place | null>(() => {
    const p = lirePlaces()[cle];
    return p ? dansLaFenetre(p) : null;
  });

  useEffect(() => {
    if (!place) return;
    const recaler = () => setPlace((p) => (p ? dansLaFenetre(p) : p));
    window.addEventListener("resize", recaler);
    return () => window.removeEventListener("resize", recaler);
  }, [place !== null]); // eslint-disable-line react-hooks/exhaustive-deps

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
      derniere = dansLaFenetre(faire(depart, m.clientX - x0, m.clientY - y0));
      setPlace(derniere);
    };
    const lacher = () => {
      // 0.81.0 : un panneau rigide qu'on repose, avec un léger amorti (§GLISSER-MATIERE).
      if (soulever) {
        setSouleve("pose");
        window.setTimeout(() => setSouleve(""), 320);
      }
      window.removeEventListener("pointermove", bouger);
      window.removeEventListener("pointerup", lacher);
      document.body.classList.remove("panneau-en-geste");
      ecrirePlace(cle, derniere);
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
    ecrirePlace(cle, null);
  };

  /** Au clavier aussi : les flèches déplacent le panneau (Maj : plus vite), Échap le remet en place. */
  const clavier = (e: React.KeyboardEvent) => {
    const pas = e.shiftKey ? 40 : 10;
    const d: Record<string, [number, number]> = { ArrowLeft: [-pas, 0], ArrowRight: [pas, 0], ArrowUp: [0, -pas], ArrowDown: [0, pas] };
    if (d[e.key] && boite.current) {
      e.preventDefault();
      const r = boite.current.getBoundingClientRect();
      const p = dansLaFenetre({ ...(place ?? { x: r.left, y: r.top, l: r.width, h: hauteurLibre ? r.height : undefined }), x: (place?.x ?? r.left) + d[e.key][0], y: (place?.y ?? r.top) + d[e.key][1] });
      setPlace(p);
      ecrirePlace(cle, p);
    } else if (e.key === "Escape" && place) {
      e.preventDefault();
      remettre();
    }
  };

  const style: CSSProperties | undefined = place ? { left: place.x, top: place.y, width: place.l, height: place.h, zIndex: ordre || 60 } : undefined;
  return (
    <div ref={boite} className={`panneau-mobile${place ? " est-flottant" : ""}${souleve ? ` est-${souleve}` : ""}${hauteurLibre ? " panneau-mobile--haut" : ""}${className ? ` ${className}` : ""}`} style={style} onPointerDownCapture={passerDevant}>
      <div className="panneau-mobile__poignee">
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
        {place && (
          <button type="button" className="panneau-mobile__remettre" title="Remettre à sa place dans la page" onClick={remettre}>
            <span className="fr-icon-arrow-go-back-line fr-icon--sm" aria-hidden="true" /> À sa place
          </button>
        )}
      </div>
      <div className="panneau-mobile__corps">{children}</div>
      <span
        className="panneau-mobile__coin"
        aria-hidden="true"
        title="Tirer pour changer la taille"
        onPointerDown={(e) => geste(e, (p, dx, dy) => ({ ...p, l: p.l + dx, h: p.h === undefined ? undefined : p.h + dy }))}
      />
    </div>
  );
}
