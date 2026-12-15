/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §AIDE-VISITE — La visite guidée : l'écran s'assombrit, sauf l'élément présenté, et une bulle l'explique.
 *
 * Les étapes sont listées plus bas ; chacune vise un élément marqué data-visite="…" dans les pages.
 * Si un élément disparaît, l'étape s'affiche simplement au centre : la visite ne casse jamais.
 */
import { CSSProperties, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useMagasin } from "../donnees/magasin";
import { nomOutil } from "../lib/marque";

const EVENEMENT = "dpm:visite";

/** Lance (ou relance) la visite guidée, depuis n'importe quelle page. */
export function lancerVisite() {
  window.dispatchEvent(new Event(EVENEMENT));
}

interface Etape {
  /** Élément à mettre en lumière (attribut data-visite) ; sans cible, la bulle est centrée. */
  cible?: string;
  titre: string;
  texte: string;
}

export const ETAPES: Etape[] = [
  { get titre() { return `Bienvenue dans ${nomOutil()} 👋`; }, texte: "En une minute, voici l'essentiel. Vous pourrez rejouer cette visite quand vous voulez, depuis le menu." },
  { cible: "menu", titre: "Le menu", texte: "Toutes les pages, rangées par familles : les dossiers, la division, écrire, ranger, l'aide. La page où vous êtes y est mise en couleur." },
  { cible: "accueil", titre: "Votre accueil", texte: "Chaque jour, un petit mot pour bien commencer, ce qui vous attend au plus court terme et vos victoires du jour." },
  { cible: "tuiles", titre: "Tout en un clic", texte: "Vos dossiers et ceux de votre bureau, le calendrier, les congés, l'annuaire, la carte, l'état de la division et les indicateurs. « Personnaliser l'accueil », juste dessous, les range à votre goût." },
  { cible: "a-faire", titre: "À faire pour moi", texte: "Les demandes de vos collègues : une signature, une validation, une relecture. Un bouton suffit pour répondre." },
  { cible: "semaine", titre: "Ma semaine", texte: "Ce qui est en retard, les échéances et les jalons des 7 prochains jours." },
  { cible: "pause", titre: "Une pause ?", texte: "Une blague sur la vie administrative pour souffler une minute. Personne ne sait qui fait une pause." },
  { cible: "cloche", titre: "Vos notifications", texte: "Affectations, demandes, échéances proches, messages non lus. Vous choisissez ce que vous recevez." },
  { cible: "parametres", titre: "Les paramètres", texte: "Le thème clair ou sombre et votre couleur en un clic, puis vos réglages, l'installation comme application et le diagnostic." },
  { cible: "profil", titre: "Votre profil", texte: "Votre nom, l'accord de votre titre, votre anniversaire (facultatif)." },
  { titre: "C'est parti ! 🚀", texte: "Un « ? » à côté d'un titre explique chaque fonction. Et pas d'inquiétude : un mauvais clic s'annule dans les 3 secondes." },
];

const MARGE = 8;

/**
 * Visite guidée : l'écran s'assombrit sauf l'élément présenté, une bulle courte l'explique.
 * Elle se lance d'elle-même à la première visite et se rejoue depuis le menu ou l'aide.
 * Échap la ferme, les flèches du clavier naviguent.
 */
export function Visite() {
  const m = useMagasin();
  const [etape, setEtape] = useState<number | null>(null);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const bulle = useRef<HTMLDivElement>(null);
  const [placement, setPlacement] = useState<CSSProperties>({});

  const demarrer = useCallback(() => {
    if (window.location.hash && window.location.hash !== "#/") {
      window.location.hash = "#/";
      window.setTimeout(() => setEtape(0), 450);
    } else setEtape(0);
  }, []);

  // Relance à la demande, et première visite automatique sur l'accueil.
  useEffect(() => {
    window.addEventListener(EVENEMENT, demarrer);
    return () => window.removeEventListener(EVENEMENT, demarrer);
  }, [demarrer]);
  useEffect(() => {
    // Le banc d'essai désactive le lancement automatique (sauf « visite=oui »).
    if (m.parametres.visite || !m.moi || window.name === "banc-sans-visite") return;
    const t = window.setTimeout(() => {
      if (!window.location.hash || window.location.hash === "#/") setEtape(0);
    }, 1200);
    return () => window.clearTimeout(t);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const terminer = useCallback(() => {
    setEtape(null);
    if (!m.parametres.visite) void m.enregistrerParametres({ ...m.parametres, visite: true }).catch(() => undefined);
  }, [m]);

  const def = etape !== null ? ETAPES[etape] : null;
  const element = def?.cible ? document.querySelector<HTMLElement>(`[data-visite="${def.cible}"]`) : null;

  // Étape sans élément visible (ex. pas de tuile « À faire ») : on passe à la suivante.
  useEffect(() => {
    if (etape === null || !def?.cible || element) return;
    setEtape((e) => (e === null ? null : e + 1 < ETAPES.length ? e + 1 : null));
  }, [etape, def, element]);

  const mesurer = useCallback(() => setRect(element ? element.getBoundingClientRect() : null), [element]);

  useLayoutEffect(() => {
    if (etape === null) return;
    element?.scrollIntoView({ block: "center", behavior: window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    mesurer();
    const t = window.setTimeout(mesurer, 380);
    window.addEventListener("resize", mesurer);
    window.addEventListener("scroll", mesurer, true);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener("resize", mesurer);
      window.removeEventListener("scroll", mesurer, true);
    };
  }, [etape, element, mesurer]);

  // Position de la bulle : sous l'élément s'il y a la place, sinon au-dessus ; jamais hors écran.
  useLayoutEffect(() => {
    const b = bulle.current;
    if (!b || etape === null) return;
    if (!rect || window.innerWidth < 576) {
      setPlacement(rect && window.innerWidth < 576 ? { left: 12, right: 12, bottom: 12 } : { left: "50%", top: "50%", transform: "translate(-50%, -50%)" });
      return;
    }
    const h = b.offsetHeight;
    const w = b.offsetWidth;
    const dessous = rect.bottom + MARGE + 12 + h < window.innerHeight;
    const top = dessous ? rect.bottom + MARGE + 12 : Math.max(12, rect.top - MARGE - 12 - h);
    const left = Math.min(Math.max(12, rect.left + rect.width / 2 - w / 2), window.innerWidth - w - 12);
    setPlacement({ top, left });
  }, [rect, etape]);

  useEffect(() => {
    if (etape === null) return;
    bulle.current?.focus();
    const touche = (e: KeyboardEvent) => {
      if (e.key === "Escape") terminer();
      if (e.key === "ArrowRight") setEtape((x) => (x !== null && x + 1 < ETAPES.length ? x + 1 : x));
      if (e.key === "ArrowLeft") setEtape((x) => (x ? x - 1 : x));
    };
    document.addEventListener("keydown", touche);
    return () => document.removeEventListener("keydown", touche);
  }, [etape, terminer]);

  if (etape === null || !def) return null;
  const derniere = etape === ETAPES.length - 1;
  const trou = rect
    ? { top: rect.top - MARGE, left: rect.left - MARGE, width: rect.width + 2 * MARGE, height: rect.height + 2 * MARGE }
    : { top: window.innerHeight / 2, left: window.innerWidth / 2, width: 0, height: 0 };

  return (
    <div className="visite" role="dialog" aria-modal="true" aria-labelledby="visite-titre">
      <div className="visite__trou" style={trou} />
      <div className="visite__bulle" ref={bulle} style={placement} tabIndex={-1} key={etape}>
        <p className="visite__progression">{etape + 1} / {ETAPES.length}</p>
        <h2 id="visite-titre" className="visite__titre">{def.titre}</h2>
        <p className="visite__texte">{def.texte}</p>
        <div className="visite__boutons">
          {!derniere && <button type="button" className="fr-btn fr-btn--tertiary-no-outline fr-btn--sm" onClick={terminer}>Passer la visite</button>}
          <span className="visite__espace" />
          {etape > 0 && <button type="button" className="fr-btn fr-btn--secondary fr-btn--sm" onClick={() => setEtape(etape - 1)}>Précédent</button>}
          <button type="button" className="fr-btn fr-btn--sm" onClick={() => (derniere ? terminer() : setEtape(etape + 1))}>
            {derniere ? "Terminer" : "Suivant"}
          </button>
        </div>
      </div>
    </div>
  );
}
