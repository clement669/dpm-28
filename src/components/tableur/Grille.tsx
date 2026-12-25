/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §GRILLE — Version 0.111.0 : la grille du tableur : défilement, sélection à la souris et au clavier, saisie,
 * tailles des lignes et des colonnes, poignée de recopie, volets figés.
 *
 * Le cadre défile vraiment (sa barre et la molette sont celles du navigateur), mais ce qu'on voit est une
 * vitre collée dessus, où l'on ne dessine que la partie visible. Quatre volets au plus : celui qui défile, les
 * lignes figées, les colonnes figées, et leur coin.
 *
 * Le clavier parle toujours à un champ de texte, invisible tant qu'on ne tape pas : les accents, le collage et
 * les lecteurs d'écran marchent ainsi comme partout ailleurs.
 */
import { CSSProperties, forwardRef, KeyboardEvent, PointerEvent as PE, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from "react";
import { echelleDe, hauteurDe, largeurDe, voisinVisible } from "../../lib/classeur/axes";
import { formeEn } from "../../lib/classeur/cocher";
import { Conditionnel } from "../../lib/classeur/conditionnel";
import { etendue } from "../../lib/classeur/modele";
import { fusionEn, utile } from "../../lib/classeur/parcourir";
import { depuisTexte, lireHtml, marqueDe } from "../../lib/classeur/pressePapiers";
import { adresse, Axe, COLONNES_MAX, dansPlage, decalerIndice, ecrirePlage, lettres, LIGNES_MAX, Plage } from "../../lib/classeur/refs";
import type { Case, Session } from "../../lib/classeur/session";
import { titresAuDessus } from "../../lib/classeur/objetTableau";
import { zonesFiltre } from "../../lib/classeur/trierFiltrer";
import { Graphiques } from "./Graphique";
import { Rabats } from "./Rabats";
import { Cases, Quadrillage, Volet } from "./Cases";
import { ChampFormule, COULEURS_REF } from "./ChampFormule";
import { famille, hauteursAuto, largeurAuContenu, mesurer, pixels, policeCss } from "./mesure";

export interface PriseGrille {
  focus(): void;
  /** Amène une case à l'écran. */
  montrer(l: number, c: number): void;
  /** Règle la largeur des colonnes choisies (ou la hauteur des lignes) sur leur contenu. */
  ajuster(axe: Axe): void;
  /** L'emplacement d'une case à l'écran, pour y accrocher un menu. */
  rectangle(l: number, c: number): DOMRect | null;
  copier(coupe: boolean): void;
  /** La case sous ce point de l'écran ; null sur les en-têtes et les boutons. */
  caseSous(x: number, y: number): Case | null;
}
export interface Curseur {
  cle: string;
  nom: string;
  couleur: string;
  plage: Plage;
}
type Geste =
  | { t: "choix" }
  | { t: "entier"; axe: Axe }
  | { t: "pointer"; ancre: Case; axe: Axe | null }
  | { t: "taille"; axe: Axe; i: number; de: number; px: number }
  | { t: "remplir"; vers: Plage | null }
  | { t: "colonne"; de: number; vers: number | null };

const LETTRES = 22;
const BANDE = 26;

export const Grille = forwardRef<PriseGrille, {
  s: Session;
  version: number;
  zoom: number;
  curseurs?: Curseur[];
  eclairs?: { cle: string; plage: Plage; couleur: string }[];
  onMenu: (e: { x: number; y: number; axe: Axe | null }) => void;
  onFiltre: (c: number, ancre: HTMLElement, tableau?: string) => void;
  onChoix: (ancre: HTMLElement) => void;
  onNote: () => void;
  onRecherche: () => void;
  onImprimer: () => void;
  onGraphique: () => void;
}>(function Grille({ s, version, zoom, curseurs = [], eclairs = [], onMenu, onFiltre, onChoix, onNote, onRecherche, onImprimer, onGraphique }, prise) {
  const cadre = useRef<HTMLDivElement>(null);
  const champ = useRef<HTMLTextAreaElement>(null);
  const [vue, setVue] = useState({ w: 900, h: 500 });
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const [geste, setGeste] = useState<Geste | null>(null);
  const gesteRef = useRef<Geste | null>(null);
  const souris = useRef({ x: 0, y: 0 });
  const majuscule = useRef(false);
  const f = s.f;
  const { cl } = s.a;

  const auto = useMemo(() => hauteursAuto(f, cl.defaut), [f, cl, version]); // eslint-disable-line react-hooks/exhaustive-deps
  const el = useMemo(() => echelleDe(f, "l", auto, zoom), [f, auto, zoom, version]); // eslint-disable-line react-hooks/exhaustive-deps
  const ec = useMemo(() => echelleDe(f, "c", undefined, zoom, s.replies), [f, zoom, version]); // eslint-disable-line react-hooks/exhaustive-deps
  const cond = useMemo(() => (f.mfc.length ? new Conditionnel(s.a.moteur, f) : null), [f, version]); // eslint-disable-line react-hooks/exhaustive-deps
  const voisin = useCallback((axe: Axe, i: number, sens: 1 | -1) => voisinVisible(axe === "l" ? el : ec, axe, i, sens), [el, ec]);
  s.mesurer = (t, a) => mesurer(t, policeCss(a, cl.defaut));
  s.largeur = (c) => ec.taille(c) / zoom;

  // L'étendue montrée : le contenu, un peu plus loin, et toujours au-delà de la case active.
  const fin = useMemo(() => etendue(f), [f, version]); // eslint-disable-line react-hooks/exhaustive-deps
  const nl = Math.min(LIGNES_MAX, Math.max(200, fin.l + 101, s.ancre.l + 51, s.entier ? 0 : s.tete.l + 51));
  const nc = Math.min(COLONNES_MAX, Math.max(30, fin.c + 11, s.ancre.c + 11, s.entier ? 0 : s.tete.c + 11));
  // Les rabats tiennent dans une bande au-dessus des lettres.
  const bande = f.rabats?.length ? BANDE : 0;
  const TETE_L = LETTRES + bande;
  const filtres = useMemo(() => zonesFiltre(f), [f, version]); // eslint-disable-line react-hooks/exhaustive-deps
  const plagesFiltrees = useMemo(() => filtres.map((z) => z.plage), [filtres]);
  const TETE_C = Math.max(40, 16 + 8 * String(nl).length);

  const fig = f.figer && { l: Math.min(f.figer.l, nl), c: Math.min(f.figer.c, nc) };
  const fh = fig ? el.debut(fig.l) : 0;
  const fw = fig ? ec.debut(fig.c) : 0;
  // Des volets figés plus grands que l'écran rendraient la feuille inaccessible : on ne les fige alors pas.
  const figeL = fig && fh < vue.h - TETE_L - 60 ? fig.l : 0;
  const figeC = fig && fw < vue.w - TETE_C - 80 ? fig.c : 0;
  const hF = figeL ? fh : 0;
  const wF = figeC ? fw : 0;
  const largeur = vue.w - TETE_C;
  const hauteur = vue.h - TETE_L;

  const l1 = Math.max(figeL, el.a(hF + pos.y) - 3);
  const l2 = Math.min(nl - 1, el.a(pos.y + hauteur) + 3);
  const c1 = Math.max(figeC, ec.a(wF + pos.x) - 1);
  const c2 = Math.min(nc - 1, ec.a(pos.x + largeur) + 1);
  const vPrincipal = useMemo<Volet>(() => ({ l1, l2, c1, c2 }), [l1, l2, c1, c2]);
  const vHaut = useMemo<Volet | null>(() => (figeL ? { l1: 0, l2: figeL - 1, c1, c2 } : null), [figeL, c1, c2]);
  const vGauche = useMemo<Volet | null>(() => (figeC ? { l1, l2, c1: 0, c2: figeC - 1 } : null), [figeC, l1, l2]);
  const vCoin = useMemo<Volet | null>(() => (figeL && figeC ? { l1: 0, l2: figeL - 1, c1: 0, c2: figeC - 1 } : null), [figeL, figeC]);

  useLayoutEffect(() => {
    const e = cadre.current;
    if (!e) return;
    const lire = () => setVue({ w: e.clientWidth, h: e.clientHeight });
    lire();
    const o = new ResizeObserver(lire);
    o.observe(e);
    return () => o.disconnect();
  }, []);
  const focus = useCallback(() => champ.current?.focus({ preventScroll: true }), []);
  useEffect(focus, [focus, s.feuille]);

  const montrer = useCallback((l: number, c: number) => {
    const e = cadre.current;
    if (!e) return;
    let { scrollLeft: x, scrollTop: y } = e;
    if (l >= figeL) {
      const [a, b] = [el.debut(l), el.debut(l + 1)];
      if (a < y + hF) y = a - hF;
      else if (b > y + e.clientHeight - TETE_L) y = Math.min(a - hF, b - e.clientHeight + TETE_L + 2);
    }
    if (c >= figeC) {
      const [a, b] = [ec.debut(c), ec.debut(c + 1)];
      if (a < x + wF) x = a - wF;
      else if (b > x + e.clientWidth - TETE_C) x = Math.min(a - wF, b - e.clientWidth + TETE_C + 2);
    }
    if (x !== e.scrollLeft || y !== e.scrollTop) e.scrollTo(Math.max(0, x), Math.max(0, y));
  }, [el, ec, figeL, figeC, hF, wF, TETE_C, TETE_L]);

  // La proposition attend qu'on s'arrête : elle ne clignote pas pendant qu'on circule ou qu'on tape.
  const [propose, setPropose] = useState<Plage | null>(null);
  useEffect(() => {
    const p = propose;
    if (p && !(s.proposition && ecrirePlage(s.proposition) === ecrirePlage(p))) setPropose(null);
    const t = window.setTimeout(() => setPropose(s.proposition), 500);
    return () => window.clearTimeout(t);
  }, [version, s]); // eslint-disable-line react-hooks/exhaustive-deps

  // La case active (ou l'autre bout de la sélection) reste à l'écran.
  const cible = s.saisie?.pointee?.f === s.feuille ? s.saisie.pointee.tete : s.tete;
  const montrerRef = useRef(montrer);
  montrerRef.current = montrer;
  // §GRILLE-VUE-STABLE — Version 0.112.0 : un collègue insère des lignes plus haut ? Ce que je lis ne bouge pas.
  const haut = useRef({ l: 0, dy: 0, c: 0, dx: 0 });
  const bouge = useRef(s.bouge);
  const recu = useRef(false);
  useLayoutEffect(() => {
    const e = cadre.current;
    if (!e) return;
    recu.current = bouge.current !== s.bouge && s.bouge.n > 0;
    if (recu.current) {
      let { l, c } = haut.current;
      for (const g of s.bouge.gestes) {
        const i = decalerIndice(g.axe === "l" ? l : c, g);
        if (g.axe === "l") l = i < 0 ? g.a : i;
        else c = i < 0 ? g.a : i;
      }
      // Tout en haut, on y reste : la ligne ajoutée en tête doit se voir.
      if (l !== haut.current.l && e.scrollTop > 0) e.scrollTop = el.debut(l) - hF + haut.current.dy;
      if (c !== haut.current.c && e.scrollLeft > 0) e.scrollLeft = ec.debut(c) - wF + haut.current.dx;
    }
    bouge.current = s.bouge;
  }, [s, s.bouge]); // eslint-disable-line react-hooks/exhaustive-deps
  useLayoutEffect(() => {
    if (recu.current) return;
    if (gesteRef.current?.t === "remplir") return;
    montrerRef.current(s.entier === "c" || s.entier === "tout" ? -1 : cible.l, s.entier === "l" || s.entier === "tout" ? -1 : cible.c);
  }, [cible.l, cible.c, s.feuille, s.entier]);
  useLayoutEffect(() => {
    const e = cadre.current;
    recu.current = false;
    if (!e) return;
    const l = el.a(hF + e.scrollTop);
    const c = ec.a(wF + e.scrollLeft);
    haut.current = { l, dy: hF + e.scrollTop - el.debut(l), c, dx: wF + e.scrollLeft - ec.debut(c) };
  });
  // Changer de feuille repart de l'endroit où l'on était : le défilement suit la case.
  useLayoutEffect(() => {
    const e = cadre.current;
    if (e) setPos({ x: e.scrollLeft, y: e.scrollTop });
  }, [s.feuille]);

  /** La case sous un point de l'écran. */
  const caseA = useCallback((x: number, y: number): Case & { dansL: boolean; dansC: boolean; px: number; py: number } => {
    const r = cadre.current!.getBoundingClientRect();
    const px = x - r.left - TETE_C;
    const py = y - r.top - TETE_L;
    return { c: Math.min(nc - 1, ec.a(px < wF ? Math.max(0, px) : px + cadre.current!.scrollLeft)), l: Math.min(nl - 1, el.a(py < hF ? Math.max(0, py) : py + cadre.current!.scrollTop)), dansL: px < 0, dansC: py < 0, px, py };
  }, [ec, el, wF, hF, nc, nl, TETE_C, TETE_L]);
  /** Un bord d'en-tête sous la souris : l'indice de la ligne ou colonne qu'il règle. */
  const bordA = (axe: Axe, p: { px: number; py: number }): number | null => {
    const e = axe === "l" ? el : ec;
    const v = axe === "l" ? p.py : p.px;
    const x = v < (axe === "l" ? hF : wF) ? v : v + (axe === "l" ? cadre.current!.scrollTop : cadre.current!.scrollLeft);
    const i = e.a(x);
    if (e.debut(i + 1) - x <= 4) return i;
    if (i > 0 && x - e.debut(i) <= 3) {
      // Juste après une ligne cachée, on tire sur la dernière visible.
      let j = i - 1;
      while (j > 0 && e.taille(j) === 0) j--;
      return j;
    }
    return null;
  };

  const zonePourRemplir = (p: { l: number; c: number }): Plage | null => {
    const de = utile(f, s.plage);
    if (dansPlage(de, p.l, p.c)) return null;
    const dl = p.l > de.l2 ? p.l - de.l2 : p.l < de.l1 ? p.l - de.l1 : 0;
    const dc = p.c > de.c2 ? p.c - de.c2 : p.c < de.c1 ? p.c - de.c1 : 0;
    // On n'étend que dans un sens : celui où l'on est allé le plus loin.
    const vertical = Math.abs(dl) * el.defaut >= Math.abs(dc) * ec.defaut;
    return vertical ? { ...de, l1: Math.min(de.l1, p.l), l2: Math.max(de.l2, p.l) } : { ...de, c1: Math.min(de.c1, p.c), c2: Math.max(de.c2, p.c) };
  };
  const suivre = useRef<(x: number, y: number) => void>(() => undefined);
  suivre.current = (x, y) => {
    const g = gesteRef.current;
    if (!g) return;
    const p = caseA(x, y);
    if (g.t === "taille") {
      const n = { ...g, px: Math.max(0, (g.axe === "l" ? el : ec).taille(g.i) + (g.axe === "l" ? y : x) - g.de) };
      gesteRef.current = n;
      setGeste(n);
    } else if (g.t === "colonne") {
      const n = { ...g, vers: p.c === g.de || p.dansL ? null : p.c };
      gesteRef.current = n;
      setGeste(n);
    } else if (g.t === "remplir") {
      const n = { ...g, vers: zonePourRemplir(p) };
      gesteRef.current = n;
      setGeste(n);
    } else if (g.t === "pointer") s.pointer(g.ancre, p, g.axe);
    else if (g.t === "entier") {
      const i = g.axe === "l" ? p.l : p.c;
      if (i !== (g.axe === "l" ? s.tete.l : s.tete.c)) s.choisirEntier(g.axe, i, true);
    } else if (p.l !== s.tete.l || p.c !== s.tete.c) s.choisir(p, true);
  };
  const finir = useRef<() => void>(() => undefined);
  finir.current = () => {
    const g = gesteRef.current;
    gesteRef.current = null;
    setGeste(null);
    if (!g) return;
    if (g.t === "taille") {
      const px = g.px / zoom;
      const m = g.axe === "l" ? f.ligs : f.cols;
      // Une colonne prise dans une sélection de colonnes entières : toutes prennent la même largeur.
      const p = s.plage;
      const groupe = s.entier === g.axe && (g.axe === "l" ? g.i >= p.l1 && g.i <= p.l2 : g.i >= p.c1 && g.i <= p.c2);
      const [a, b] = g.axe === "l" ? [p.l1, p.l2] : [p.c1, p.c2];
      const rangs = (groupe ? Array.from({ length: Math.min(b - a + 1, 5000) }, (_, i) => a + i) : [g.i]).filter((i) => i === g.i || !m.get(i)?.cache);
      if (Math.abs(px - (g.axe === "l" ? el : ec).taille(g.i) / zoom) >= 1) s.taille(g.axe, rangs, g.axe === "l" ? hauteurDe(px) : largeurDe(px));
    } else if (g.t === "remplir" && g.vers) s.remplirJusqua(g.vers, majuscule.current);
    else if (g.t === "colonne") {
      if (g.vers === null) s.choisirEntier("c", g.de);
      else s.deplacerColonne(g.de, g.vers, el.a(hF + pos.y));
    } else if (g.t === "choix" && s.pinceau) s.poserPinceau();
  };
  const demarrer = (g: Geste, e: { clientX: number; clientY: number }) => {
    gesteRef.current = g;
    setGeste(g);
    souris.current = { x: e.clientX, y: e.clientY };
    const bouger = (x: PointerEvent) => {
      souris.current = { x: x.clientX, y: x.clientY };
      majuscule.current = x.ctrlKey;
      suivre.current(x.clientX, x.clientY);
    };
    // Au bord du cadre, la feuille défile toute seule tant qu'on tire.
    const defiler = window.setInterval(() => {
      const c = cadre.current;
      if (!c || gesteRef.current?.t === "taille") return;
      const r = c.getBoundingClientRect();
      const { x, y } = souris.current;
      const dx = x > r.left + c.clientWidth ? x - r.left - c.clientWidth : x < r.left + TETE_C + wF && c.scrollLeft > 0 && x < r.left + TETE_C ? x - r.left - TETE_C : 0;
      const dy = y > r.top + c.clientHeight ? y - r.top - c.clientHeight : y < r.top + TETE_L && c.scrollTop > 0 ? y - r.top - TETE_L : 0;
      if (!dx && !dy) return;
      c.scrollBy(Math.sign(dx) * Math.min(60, 8 + Math.abs(dx) / 2), Math.sign(dy) * Math.min(60, 8 + Math.abs(dy) / 2));
      suivre.current(x, y);
    }, 40);
    const lacher = () => {
      window.clearInterval(defiler);
      window.removeEventListener("pointermove", bouger);
      window.removeEventListener("pointerup", lacher);
      window.removeEventListener("pointercancel", lacher);
      finir.current();
    };
    window.addEventListener("pointermove", bouger);
    window.addEventListener("pointerup", lacher);
    window.addEventListener("pointercancel", lacher);
  };

  const appuyer = (e: PE<HTMLDivElement>) => {
    const c = cadre.current!;
    const r = c.getBoundingClientRect();
    // La barre de défilement n'est pas la grille.
    if (e.clientX > r.left + c.clientWidth || e.clientY > r.top + c.clientHeight) return;
    if ((e.target as HTMLElement).closest("[data-grille-bouton], .champ-formule--ouvert")) return;
    s.choisirGraphique(null);
    const doigt = e.pointerType === "touch";
    if (!doigt) e.preventDefault();
    const p = caseA(e.clientX, e.clientY);
    const axe: Axe | null = p.dansL ? "l" : p.dansC ? "c" : null;
    if (e.clientY < r.top + bande) return;
    if (e.button === 2) {
      if (s.saisie && !s.valider()) return;
      const dedans = axe ? s.entier === axe && (axe === "l" ? p.l >= s.plage.l1 && p.l <= s.plage.l2 : p.c >= s.plage.c1 && p.c <= s.plage.c2) : s.plages.some((x) => dansPlage(x, p.l, p.c));
      if (!dedans) {
        if (axe && !(p.dansL && p.dansC)) s.choisirEntier(axe, axe === "l" ? p.l : p.c);
        else s.choisir(p);
      }
      focus();
      return;
    }
    if (e.button !== 0) return;
    if (p.dansL && p.dansC) {
      if (s.saisie && !s.valider()) return;
      s.toutChoisir();
      if (s.entier !== "tout") s.toutChoisir();
      return focus();
    }
    if (axe && !doigt) {
      const i = bordA(axe, p);
      if (i !== null && !s.lectureSeule) return demarrer({ t: "taille", axe, i, de: axe === "l" ? e.clientY : e.clientX, px: (axe === "l" ? el : ec).taille(i) }, e);
    }
    // En pleine formule, un clic écrit l'adresse au lieu de quitter la saisie.
    if (s.saisie && s.pointable) {
      const ancre = e.shiftKey && s.saisie.pointee ? s.saisie.pointee.ancre : { l: p.l, c: p.c };
      s.pointer(ancre, p, axe);
      return demarrer({ t: "pointer", ancre, axe }, e);
    }
    if (s.saisie && !s.valider()) return focus();
    const poignee = !doigt && (e.target as HTMLElement).closest(".poignee-recopie");
    if (poignee) {
      majuscule.current = e.ctrlKey;
      return demarrer({ t: "remplir", vers: null }, e);
    }
    const ajouter = e.ctrlKey || e.metaKey;
    // §GRILLE-COLONNE — Version 0.114.0 : une colonne déjà choisie se prend par sa lettre et se dépose ailleurs.
    if (axe === "c" && !doigt && !s.lectureSeule && !e.shiftKey && !ajouter && s.entier === "c" && !s.autres.length && s.plage.c1 === p.c && s.plage.c2 === p.c) {
      focus();
      return demarrer({ t: "colonne", de: p.c, vers: null }, e);
    }
    if (axe) s.choisirEntier(axe, axe === "l" ? p.l : p.c, e.shiftKey, ajouter);
    else {
      const x = f.cel.get(p.l * COLONNES_MAX + p.c);
      if (ajouter && x?.lien && /^(https?|mailto):/i.test(x.lien)) {
        window.open(x.lien, "_blank", "noopener");
        return;
      }
      // Un clic sur le carré coche ; à côté du carré, il choisit la case comme partout.
      if (!e.shiftKey && !ajouter && (e.target as HTMLElement).closest("[data-coche]")) {
        s.choisir(p);
        s.cocher();
        return focus();
      }
      s.choisir(p, e.shiftKey, ajouter);
    }
    focus();
    if (!doigt) demarrer(axe ? { t: "entier", axe } : { t: "choix" }, e);
  };
  const doubleClic = (e: React.MouseEvent) => {
    if ((e.target as HTMLElement).closest("[data-grille-bouton], .champ-formule--ouvert, [data-coche]")) return;
    if ((e.target as HTMLElement).closest(".poignee-recopie")) return s.remplirVersLeBas();
    const p = caseA(e.clientX, e.clientY);
    const axe: Axe | null = p.dansL ? "l" : p.dansC ? "c" : null;
    if (axe && !(p.dansL && p.dansC)) {
      const i = bordA(axe, p);
      if (i !== null && !s.lectureSeule) ajuster(axe, i);
      return;
    }
    if (!axe && !s.saisie) s.commencer(null);
  };
  const ajuster = (axe: Axe, seul?: number) => {
    const p = utile(f, s.plage);
    const [a, b] = axe === "l" ? [p.l1, p.l2] : [p.c1, p.c2];
    const groupe = seul === undefined || (s.entier === axe && seul >= a && seul <= b);
    const rangs = groupe ? Array.from({ length: Math.min(2000, b - a + 1) }, (_, i) => a + i) : [seul];
    if (axe === "l") return s.taille("l", rangs, null);
    const d = rangs.map((c) => [c, largeurAuContenu(f, c, cl.defaut)] as const).filter((x) => x[1] !== null);
    if (d.length) s.faire([{ o: "dims", f: f.id, axe: "c", d: d.map(([c, w]) => [c, { ...f.cols.get(c), t: largeurDe(w!) }]) }], "Largeur ajustée au contenu");
  };
  const rectangle = (l: number, c: number): DOMRect | null => {
    const e = cadre.current;
    if (!e) return null;
    const r = e.getBoundingClientRect();
    const u = fusionEn(f, l, c) ?? { l1: l, c1: c, l2: l, c2: c };
    return new DOMRect(r.left + TETE_C + ec.debut(u.c1) - (u.c1 < figeC ? 0 : pos.x), r.top + TETE_L + el.debut(u.l1) - (u.l1 < figeL ? 0 : pos.y), ec.debut(u.c2 + 1) - ec.debut(u.c1), el.debut(u.l2 + 1) - el.debut(u.l1));
  };

  // ————— Presse-papiers
  const deposer = (e: React.ClipboardEvent, coupe: boolean) => {
    if (s.saisie) return;
    e.preventDefault();
    const x = s.copier(coupe);
    if (!x) return;
    e.clipboardData.setData("text/plain", x.texte);
    e.clipboardData.setData("text/html", x.html);
  };
  const recevoir = (e: React.ClipboardEvent) => {
    if (s.saisie || s.lectureSeule) return;
    e.preventDefault();
    const html = e.clipboardData.getData("text/html");
    const marque = marqueDe(html);
    const facon = majuscule.current ? "valeurs" : "tout";
    if (marque && s.copie?.marque === marque) return s.coller(s.copie, facon);
    const texte = e.clipboardData.getData("text/plain");
    // Ctrl + Maj + V : le navigateur ne donne que le texte ; si c'est le nôtre, on en a les valeurs.
    if (majuscule.current && s.copie && s.copie.texte === texte) return s.coller(s.copie, "valeurs");
    const x = (!majuscule.current && lireHtml(html, cl.defaut)) || (texte ? depuisTexte(texte) : null);
    if (x) s.coller(x, facon);
    else s.dire("Le presse-papiers ne contient ni texte ni tableau.", "info");
  };
  useImperativeHandle(prise, () => ({
    focus,
    montrer,
    ajuster,
    rectangle,
    copier(coupe) {
      focus();
      document.execCommand(coupe ? "cut" : "copy");
    },
    caseSous(x, y) {
      const p = caseA(x, y);
      return p.dansL || p.dansC ? null : { l: p.l, c: p.c };
    },
  }));

  // ————— Clavier
  const page = () => Math.max(1, Math.floor((hauteur - hF) / el.defaut) - 1);
  const toucheSaisie = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    const x = s.saisie!;
    const ctrl = e.ctrlKey || e.metaKey;
    const fleche: [Axe, 1 | -1] | null = e.key === "ArrowDown" ? ["l", 1] : e.key === "ArrowUp" ? ["l", -1] : e.key === "ArrowRight" ? ["c", 1] : e.key === "ArrowLeft" ? ["c", -1] : null;
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      s.abandonner();
      return focus();
    }
    if (e.key === "Enter" && e.altKey) {
      e.preventDefault();
      const c = e.currentTarget;
      return s.taper(`${x.texte.slice(0, c.selectionStart)}\n${x.texte.slice(c.selectionEnd)}`, c.selectionStart + 1);
    }
    if (e.key === "Enter" || e.key === "Tab") {
      e.preventDefault();
      if (s.valider(e.key === "Enter" && ctrl)) {
        if (!ctrl) s.avancer(e.key === "Tab" ? (e.shiftKey ? "gauche" : "droite") : e.shiftKey ? "haut" : "bas", voisin);
        focus();
      }
      return;
    }
    if (e.key === "F4") {
      e.preventDefault();
      return s.figerReference();
    }
    if (e.key === "F2") {
      e.preventDefault();
      s.saisie = { ...x, tapee: !x.tapee, pointee: undefined };
      return s.changer();
    }
    if (fleche && x.dans === "case" && !ctrl) {
      if (s.pointable && (x.tapee || x.pointee)) {
        e.preventDefault();
        const p = x.pointee ?? { ancre: { l: x.l, c: x.c }, tete: { l: x.l, c: x.c } };
        const de = e.shiftKey ? p.tete : p.ancre;
        const n = fleche[0] === "l" ? { l: voisin("l", de.l, fleche[1]), c: de.c } : { l: de.l, c: voisin("c", de.c, fleche[1]) };
        return s.pointer(e.shiftKey ? p.ancre : n, n);
      }
      if (x.tapee && !e.shiftKey) {
        e.preventDefault();
        if (s.valider()) s.deplacer(fleche[0], fleche[1], voisin);
        return focus();
      }
    }
  };
  const touche = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    majuscule.current = e.shiftKey;
    if (s.saisie) return toucheSaisie(e);
    const ctrl = e.ctrlKey || e.metaKey;
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    const agir = (fn: () => void) => {
      e.preventDefault();
      fn();
    };
    const o = { etendre: e.shiftKey, saut: ctrl };
    // Alt + ↓ ouvre la liste de la case, ou le filtre de sa colonne.
    if (e.key === "ArrowDown" && e.altKey) return agir(() => {
      const b = cadre.current?.querySelector<HTMLElement>(`.grille-volet [data-filtre="${s.ancre.l}:${s.ancre.c}"]`);
      const choix = cadre.current?.querySelector<HTMLElement>(".bouton-choix");
      if (choix) onChoix(choix);
      else if (b) b.click();
    });
    switch (e.key) {
      case "ArrowDown": return agir(() => s.deplacer("l", 1, voisin, o));
      case "ArrowUp": return agir(() => s.deplacer("l", -1, voisin, o));
      case "ArrowRight": return agir(() => s.deplacer("c", 1, voisin, o));
      case "ArrowLeft": return agir(() => s.deplacer("c", -1, voisin, o));
      case "PageDown": return ctrl ? agir(() => feuilleVoisine(1)) : agir(() => s.deplacer("l", 1, voisin, { etendre: e.shiftKey, pas: page() }));
      case "PageUp": return ctrl ? agir(() => feuilleVoisine(-1)) : agir(() => s.deplacer("l", -1, voisin, { etendre: e.shiftKey, pas: page() }));
      case "Home": return agir(() => s.choisir({ l: ctrl ? 0 : e.shiftKey ? s.tete.l : s.ancre.l, c: 0 }, e.shiftKey));
      case "End": return agir(() => {
        const x = etendue(f);
        s.choisir({ l: ctrl ? Math.max(0, x.l) : e.shiftKey ? s.tete.l : s.ancre.l, c: Math.max(0, x.c) }, e.shiftKey);
      });
      case "Enter": return agir(() => s.avancer(e.shiftKey ? "haut" : "bas", voisin));
      // Tab circule dans la feuille ; Échap puis Tab en sort (§GRILLE-SORTIR).
      case "Tab": return sortie.current ? undefined : agir(() => s.avancer(e.shiftKey ? "gauche" : "droite", voisin));
      case "F2": return e.shiftKey ? agir(onNote) : agir(() => s.commencer(null));
      case "Delete": return s.lectureSeule ? undefined : agir(() => s.effacer());
      case "Backspace": return s.lectureSeule ? undefined : agir(() => s.commencer(""));
      case "Escape":
        if (s.copie || s.pinceau || s.message) {
          e.preventDefault();
          s.copie = s.pinceau = s.message = null;
          s.changer();
        } else sortie.current = true;
        return;
      case "ContextMenu":
      case "F10": {
        if (e.key === "F10" && !e.shiftKey) return;
        const r = rectangle(s.ancre.l, s.ancre.c);
        return agir(() => r && onMenu({ x: r.left + 12, y: r.bottom, axe: s.entier === "tout" ? null : s.entier }));
      }
      case " ":
        if (ctrl) return agir(() => s.choisirPlage({ ...s.plage, l1: 0, l2: LIGNES_MAX - 1 }));
        if (e.shiftKey) return agir(() => s.choisirPlage({ ...s.plage, c1: 0, c2: COLONNES_MAX - 1 }));
        return !s.lectureSeule && formeEn(f, s.ancre.l, s.ancre.c) ? agir(() => s.cocher()) : undefined;
    }
    if (ctrl && !e.altKey) {
      if (k === "a") return agir(() => s.toutChoisir());
      if (k === "f") return agir(onRecherche);
      if (k === "p") return agir(onImprimer);
      if (s.lectureSeule) return;
      if (k === "z") return agir(() => (e.shiftKey ? s.retablir() : s.annuler()));
      if (k === "y") return agir(() => s.retablir());
      if (k === "g" || k === "b") return agir(() => s.basculer("gras", "Gras"));
      if (k === "i") return agir(() => s.basculer("ital", "Italique"));
      if (k === "u") return agir(() => s.allure({ soul: s.allureActive?.soul ? null : "single" }, "Souligné"));
      if (k === "d") return agir(() => s.recopier("l"));
      if (k === "r") return agir(() => s.recopier("c"));
      if (k === "l") return agir(() => s.basculerFiltre());
      if (k === ";") return agir(() => s.commencer(new Date().toLocaleDateString("fr-FR")));
      if (e.key === "+" || (e.key === "=" && e.shiftKey)) return agir(() => s.entier && s.entier !== "tout" ? s.inserer(s.entier) : onMenu({ ...coin(), axe: null }));
      if (e.key === "-") return agir(() => s.entier && s.entier !== "tout" ? s.supprimer(s.entier) : onMenu({ ...coin(), axe: null }));
    }
    if (e.altKey && e.key === "=") return s.lectureSeule ? undefined : agir(() => s.somme());
  };
  /** §GRILLE-SORTIR — Après Échap, Tab quitte la grille : on n'y est jamais prisonnier au clavier. */
  const sortie = useRef(false);
  useEffect(() => void (sortie.current = false), [s.ancre.l, s.ancre.c, s.feuille]);
  const coin = () => {
    const r = rectangle(s.ancre.l, s.ancre.c);
    return { x: (r?.left ?? 100) + 12, y: r?.bottom ?? 100 };
  };
  const feuilleVoisine = (pas: 1 | -1) => {
    const v = cl.feuilles.filter((x) => !x.etat);
    const n = v[v.indexOf(f) + pas];
    if (n) s.aller(n.id);
  };

  /** Le graphique qu'on vient d'ajouter ou de choisir se montre en entier, même quand le volet réduit la grille. */
  useEffect(() => {
    const g = s.graphique;
    const e = cadre.current;
    if (!g || !e) return;
    const [x, y] = [ec.debut(g.c) + g.dx * zoom, el.debut(g.l) + g.dy * zoom];
    if (g.c >= figeC) e.scrollLeft = Math.min(x - wF - 8, Math.max(e.scrollLeft, x + g.w * zoom + 16 - largeur));
    if (g.l >= figeL) e.scrollTop = Math.min(y - hF - 8, Math.max(e.scrollTop, y + g.h * zoom + 16 - hauteur));
  }, [s.graphiqueChoisi, vue.w]); // eslint-disable-line react-hooks/exhaustive-deps

  // ————— Dessiner
  const plages = s.plages;
  const dedansL = (l: number) => plages.some((p) => l >= p.l1 && l <= p.l2);
  const dedansC = (c: number) => plages.some((p) => c >= p.c1 && c <= p.c2);
  const guide = s.saisie ? s.guide : null;
  /** Le rectangle d'une plage dans un volet, borné à un peu plus que ce qu'on voit (une colonne entière fait 20 millions de pixels). */
  const rect = (p: Plage, v: Volet): CSSProperties | null => {
    const [a, b] = [Math.max(p.l1, v.l1 - 1), Math.min(p.l2, v.l2 + 1)];
    const [c, d] = [Math.max(p.c1, v.c1 - 1), Math.min(p.c2, v.c2 + 1)];
    if (a > b || c > d) return null;
    const x = ec.debut(Math.max(0, c)) - ec.debut(v.c1);
    const y = el.debut(Math.max(0, a)) - el.debut(v.l1);
    return { left: x - 1, top: y - 1, width: ec.debut(d + 1) - ec.debut(v.c1) - x + 1, height: el.debut(b + 1) - el.debut(v.l1) - y + 1 };
  };
  const boutonFiltre = (c: number, tableau: string | undefined, l: number, actif: boolean, style?: CSSProperties) => (
    <button key={`${l}:${c}`} type="button" data-grille-bouton="" data-filtre={`${l}:${c}`} tabIndex={-1} className={`bouton-filtre ${actif ? "est-actif fr-icon-filter-fill" : "fr-icon-arrow-down-s-line"}`} title={actif ? "Colonne filtrée : changer le filtre" : "Trier ou filtrer cette colonne"} aria-label={`Trier ou filtrer la colonne ${lettres(c)}`}
      style={style} onClick={(e) => (!s.saisie || s.valider()) && onFiltre(c, e.currentTarget, tableau)} />
  );
  const dessus = (v: Volet) => {
    const active = fusionEn(f, s.ancre.l, s.ancre.c) ?? { l1: s.ancre.l, c1: s.ancre.c, l2: s.ancre.l, c2: s.ancre.c };
    const p = s.plage;
    const seule = !s.autres.length;
    const coinBas = seule && !s.saisie && !s.lectureSeule && !s.entier && v.l1 <= p.l2 && v.l2 >= p.l2 && v.c1 <= p.c2 && v.c2 >= p.c2;
    const u = rect(p, v);
    const pointee = s.saisie?.pointee?.f === s.feuille;
    return (
      <>
        {eclairs.map((x) => { const r = rect(x.plage, v); return r && <div key={x.cle} className="grille-eclair" style={{ ...r, background: x.couleur }} />; })}
        {!s.saisie && plages.map((q, i) => { const r = rect(q, v); return r && (q.l1 !== q.l2 || q.c1 !== q.c2 || plages.length > 1) && <div key={i} className="grille-choix" style={r} />; })}
        {curseurs.map((x) => { const r = rect(x.plage, v); return r && <div key={x.cle} className="grille-collegue" style={{ ...r, borderColor: x.couleur }}><span style={{ background: x.couleur }} className={x.plage.l1 === 0 ? "est-dessous" : undefined}>{x.nom}</span></div>; })}
        {!guide && (() => { const r = rect(active, v); return r && <div className={`grille-active${s.lectureSeule ? " grille-active--lecture" : ""}`} style={r} />; })()}
        {s.copie?.feuille === f.id && (() => { const r = rect(s.copie.plage, v); return r && <div className="grille-copie" style={r} />; })()}
        {guide?.refs.filter((x) => x.feuille === f.id).map((x, i) => { const r = rect(x.p, v); return r && <div key={i} className={`grille-ref${pointee && s.saisie!.pointee!.de === x.de ? " grille-ref--pointee" : ""}`} style={{ ...r, borderColor: COULEURS_REF[x.teinte], background: `${COULEURS_REF[x.teinte]}14` }} />; })}
        {geste?.t === "remplir" && geste.vers && (() => { const r = rect(geste.vers, v); return r && <div className="grille-recopie" style={r} />; })()}
        {coinBas && u && <span className="poignee-recopie" title="Tirez pour recopier ou continuer la série ; double-clic : jusqu'en bas" style={{ left: (u.left as number) + (u.width as number) - 5, top: (u.top as number) + (u.height as number) - 5 }} />}
        {filtres.filter((z) => z.plage.l1 >= v.l1 && z.plage.l1 <= v.l2).flatMap((z) =>
          Array.from({ length: z.plage.c2 - z.plage.c1 + 1 }, (_, i) => z.plage.c1 + i).filter((c) => c >= v.c1 && c <= v.c2 && ec.taille(c) > 18).map((c) =>
            boutonFiltre(c, z.tableau, z.plage.l1, z.criteres.some((x) => x.c === c - z.plage.c1), { left: ec.debut(c + 1) - ec.debut(v.c1) - 19, top: el.debut(z.plage.l1 + 1) - el.debut(v.l1) - 20 })))}
        {!s.saisie && !s.lectureSeule && s.choix && dansPlage({ l1: v.l1, l2: v.l2, c1: v.c1, c2: v.c2 }, active.l1, active.c1) && (() => { const r = rect(active, v)!; return <button type="button" data-grille-bouton="" tabIndex={-1} className="bouton-choix fr-icon-arrow-down-s-line" title="Choisir dans la liste (Alt + ↓)" aria-label="Choisir dans la liste" style={{ left: (r.left as number) + (r.width as number) + 1, top: (r.top as number) + (r.height as number) / 2 - 10 }} onClick={(e) => onChoix(e.currentTarget)} />; })()}
      </>
    );
  };
  const volet = (v: Volet, cle: string, x: number, y: number, w: number, h: number, dx: number, dy: number) => (
    <div key={cle} className="grille-volet" style={{ left: TETE_C + x, top: TETE_L + y, width: Math.max(0, w), height: Math.max(0, h) }}>
      <div className="grille-volet__feuille" style={{ transform: `translate(${ec.debut(v.c1) - dx}px, ${el.debut(v.l1) - dy}px)` }}>
        {!f.sansQuadrillage && <Quadrillage volet={v} el={el} ec={ec} />}
        <Cases f={f} defaut={cl.defaut} volet={v} el={el} ec={ec} zoom={zoom} cond={cond} filtres={plagesFiltrees} version={version} />
        {dessus(v)}
      </div>
    </div>
  );
  // §GRILLE-TITRES — Version 0.114.0 : plus bas que ses titres, un tableau montre le nom de ses colonnes à la place des lettres.
  const titresVus = titresAuDessus(f, el.a(hF + pos.y), figeL);
  const entetes = (axe: Axe, a: number, b: number, decal: number) => {
    const e = axe === "l" ? el : ec;
    const r: React.ReactNode[] = [];
    for (let i = a; i <= b; i++) {
      const t = e.taille(i);
      if (!t) continue;
      const dedans = axe === "l" ? dedansL(i) : dedansC(i);
      const entiere = dedans && (s.entier === axe || s.entier === "tout");
      const cachee = i > 0 && e.taille(i - 1) === 0;
      const titre = axe === "c" ? titresVus.get(i) : undefined;
      r.push(
        <div key={i} className={`grille-tete${dedans ? " est-dedans" : ""}${entiere ? " est-entiere" : ""}${cachee ? " apres-cachee" : ""}${axe === "l" && filtres.some((z) => z.criteres.length && i > z.plage.l1 && i <= z.plage.l2) ? " est-filtree" : ""}${titre ? " est-titre" : ""}`} title={titre && `Colonne ${lettres(i)} : ${titre.nom}`} style={axe === "l" ? { top: e.debut(i) - decal, height: t, width: TETE_C } : { left: e.debut(i) - decal, width: t, height: LETTRES }}>
          {axe === "l" ? i + 1 : titre ? <span>{titre.nom}</span> : lettres(i)}
          {titre?.t.filtre && t > 36 && boutonFiltre(i, titre.t.nom, titre.t.plage.l1, titre.t.filtre.some((x) => x.c === i - titre.t.plage.c1))}
        </div>,
      );
    }
    return r;
  };
  const enCase = s.saisie && s.saisie.f === s.feuille && s.saisie.dans === "case" ? s.saisie : null;
  const lieu = enCase ?? s.ancre;
  const zone = fusionEn(f, lieu.l, lieu.c) ?? { l1: lieu.l, c1: lieu.c, l2: lieu.l, c2: lieu.c };
  const st = enCase ? f.cel.get(lieu.l * COLONNES_MAX + lieu.c)?.s : undefined;
  const gx = TETE_C + ec.debut(zone.c1) - (zone.c1 < figeC ? 0 : pos.x);
  const gy = TETE_L + el.debut(zone.l1) - (zone.l1 < figeL ? 0 : pos.y);
  const gw = ec.debut(zone.c2 + 1) - ec.debut(zone.c1);
  const gh = el.debut(zone.l2 + 1) - el.debut(zone.l1);
  const formule = enCase?.texte.startsWith("=");
  const lue = s.texteBarre;
  const etiquette = s.entier || plages.length > 1 || (s.plage.l1 !== s.plage.l2 || s.plage.c1 !== s.plage.c2) ? `Sélection ${s.ou}, case active ${adresse(s.ancre.l, s.ancre.c)}, ${lue || "vide"}` : `${adresse(s.ancre.l, s.ancre.c)}, ${lue || "vide"}`;
  const reglage = geste?.t === "taille" ? geste : null;
  const glisse = geste?.t === "colonne" && geste.vers !== null ? geste : null;

  return (
    <div
      ref={cadre}
      className={`grille${s.pinceau ? " grille--pinceau" : ""}${s.pointable ? " grille--pointer" : ""}`}
      onScroll={(e) => setPos({ x: Math.round(e.currentTarget.scrollLeft), y: Math.round(e.currentTarget.scrollTop) })}
      onPointerDown={appuyer}
      onPointerMove={(e) => {
        if (gesteRef.current) return;
        const p = caseA(e.clientX, e.clientY);
        const axe: Axe | null = p.dansL && p.dansC ? null : p.dansL ? "l" : p.dansC ? "c" : null;
        const b = axe && !s.lectureSeule ? bordA(axe, p) : null;
        cadre.current!.style.cursor = b !== null ? (axe === "l" ? "row-resize" : "col-resize") : axe === "c" && !s.lectureSeule && s.entier === "c" && !s.autres.length && s.plage.c1 === p.c && s.plage.c2 === p.c ? "grab" : axe ? "default" : "";
      }}
      onDoubleClick={doubleClic}
      onContextMenu={(e) => {
        if ((e.target as HTMLElement).closest(".champ-formule--ouvert")) return;
        e.preventDefault();
        if (e.clientY < cadre.current!.getBoundingClientRect().top + bande) return;
        const p = caseA(e.clientX, e.clientY);
        if (!s.saisie) onMenu({ x: e.clientX, y: e.clientY, axe: p.dansL && p.dansC ? null : p.dansL ? "l" : p.dansC ? "c" : null });
      }}
    >
      <div className="grille__etendue" style={{ width: TETE_C + ec.debut(nc) + 40, height: TETE_L + el.debut(nl) + 20 }} />
      <div className="grille__vue" style={{ width: vue.w, height: vue.h }}>
        {volet(vPrincipal, "p", wF, hF, largeur - wF, hauteur - hF, pos.x + wF, pos.y + hF)}
        {vHaut && volet(vHaut, "h", wF, 0, largeur - wF, hF, pos.x + wF, 0)}
        {vGauche && volet(vGauche, "g", 0, hF, wF, hauteur - hF, 0, pos.y + hF)}
        {vCoin && volet(vCoin, "c", 0, 0, wF, hF, 0, 0)}
        {hF > 0 && <div className="grille-fige grille-fige--l" style={{ top: TETE_L + hF - 1, width: Math.min(vue.w, TETE_C + ec.debut(nc) - pos.x) }} />}
        {wF > 0 && <div className="grille-fige grille-fige--c" style={{ left: TETE_C + wF - 1, height: vue.h }} />}
        <Graphiques s={s} version={version} zoom={zoom} el={el} ec={ec} tete={{ x: TETE_C, y: TETE_L }} fige={{ l: figeL, c: figeC, w: wF, h: hF }} pos={pos} vue={vue} onRegler={onGraphique} rendre={focus} />
        <div className="grille-tetes grille-tetes--c" style={{ left: TETE_C, top: bande, height: LETTRES, width: largeur }} aria-hidden="true">
          <div style={{ left: wF, width: largeur - wF }}>{entetes("c", c1, c2, pos.x + wF)}</div>
          {figeC > 0 && <div style={{ left: 0, width: wF }}>{entetes("c", 0, figeC - 1, 0)}</div>}
        </div>
        {bande > 0 && <Rabats s={s} ec={ec} gauche={TETE_C} largeur={largeur} figee={wF} colonnesFigees={figeC} x={pos.x} hauteur={BANDE} rendre={focus} />}
        <div className="grille-tetes grille-tetes--l" style={{ top: TETE_L, width: TETE_C, height: hauteur }} aria-hidden="true">
          <div style={{ top: hF, height: hauteur - hF }}>{entetes("l", l1, l2, pos.y + hF)}</div>
          {figeL > 0 && <div style={{ top: 0, height: hF }}>{entetes("l", 0, figeL - 1, 0)}</div>}
        </div>
        <div className={`grille-coin${s.entier === "tout" ? " est-entiere" : ""}`} style={{ width: TETE_C, height: TETE_L }} title="Choisir toute la feuille" />
        {glisse && <div className="grille-reglage grille-reglage--c grille-reglage--glisse" style={{ top: bande, left: TETE_C + ec.debut(glisse.vers! > glisse.de ? glisse.vers! + 1 : glisse.vers!) - (glisse.vers! < figeC ? 0 : pos.x) - 1 }}><span>Déplacer ici</span></div>}
        {propose && !geste && !s.saisie && !s.graphiqueChoisi && (() => {
          const x = TETE_C + ec.debut(propose.c2 + 1) - (propose.c2 < figeC ? 0 : pos.x) + 10;
          const y = TETE_L + el.debut(propose.l1) - (propose.l1 < figeL ? 0 : pos.y);
          const pres = x > TETE_C && x + 220 < vue.w && y >= TETE_L && y < vue.h - 40;
          return (
            <div className="grille-propose" data-grille-bouton="" style={pres ? { left: x, top: y } : { right: 16, bottom: 14 }}>
              <button type="button" tabIndex={-1} className="fr-icon-table-2 fr-btn--icon-left" title={`${ecrirePlage(propose)} : titres nommés, tri, filtres, lignes qui s'ajoutent toutes seules`} onClick={() => { s.creerTableau(propose); focus(); }}>Mettre en tableau</button>
              <button type="button" tabIndex={-1} className="fr-icon-close-line" title="Ne plus le proposer ici" aria-label="Ne plus proposer de tableau ici" onClick={() => { s.ecarterProposition(propose); setPropose(null); focus(); }} />
            </div>
          );
        })()}
        {reglage && <div className={`grille-reglage grille-reglage--${reglage.axe}`} style={reglage.axe === "l" ? { top: TETE_L + el.debut(reglage.i) - (reglage.i < figeL ? 0 : pos.y) + reglage.px } : { left: TETE_C + ec.debut(reglage.i) - (reglage.i < figeC ? 0 : pos.x) + reglage.px }}><span>{reglage.axe === "l" ? `Hauteur : ${Math.round(reglage.px / zoom)} px` : `Largeur : ${Math.round(reglage.px / zoom)} px`}</span></div>}
        <ChampFormule
          s={s}
          ou="case"
          champ={champ}
          className={enCase ? "champ-formule--ouvert" : "champ-formule--discret"}
          etiquette={etiquette}
          bulle
          onTouche={touche}
          onCopy={(e) => deposer(e, false)}
          onCut={(e) => deposer(e, true)}
          onPaste={recevoir}
          style={{
            left: Math.max(0, Math.min(gx, vue.w - (enCase ? Math.max(gw + 12, formule ? 300 : 160) : 40))) - 1, top: Math.max(0, Math.min(gy, vue.h - 20)) - 1, minWidth: gw + 1, minHeight: gh + 1, maxWidth: Math.max(gw + 1, vue.w - Math.max(TETE_C, Math.min(gx, vue.w - Math.max(gw + 12, formule ? 300 : 160))) - 8),
            fontFamily: formule ? undefined : famille(st?.police ?? cl.defaut.police), fontSize: (formule ? 14 : pixels(st?.taille ?? cl.defaut.taille)) * zoom,
            fontWeight: st?.gras && !formule ? 700 : undefined, textAlign: !formule && (st?.h === "right" || st?.h === "center") ? st.h : undefined, color: st?.coul && !formule ? `#${st.coul}` : undefined, backgroundColor: st?.fond && !formule ? `#${st.fond}` : undefined,
          }}
        />
      </div>
      <p className="fr-sr-only" role="status">{s.message ? "" : ecrirePlage(s.plage) === adresse(s.ancre.l, s.ancre.c) ? etiquette : ""}</p>
    </div>
  );
});
