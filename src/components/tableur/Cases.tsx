/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §GRILLE-CASES — Version 0.111.0 : le dessin des cases d'un volet de la grille. Seules les cases visibles, et
 * remplies ou habillées, existent dans la page : une feuille de 50 000 cases en montre quelques centaines.
 */
import { CSSProperties, memo } from "react";
import { Echelle } from "../../lib/classeur/axes";
import { Forme, formeEn } from "../../lib/classeur/cocher";
import type { Conditionnel } from "../../lib/classeur/conditionnel";
import { erreurFr } from "../../lib/classeur/jetons";
import { general, montrer } from "../../lib/classeur/formats";
import { Classeur, estErreur, Feuille, Style, TableauNomme, Trait, Valeur } from "../../lib/classeur/modele";
import { traitCss } from "../../lib/classeur/pressePapiers";
import { cle, dansPlage, Plage, seCroisent } from "../../lib/classeur/refs";
import { famille, mesurer, pixels, policeCss } from "./mesure";

export interface Volet {
  l1: number;
  l2: number;
  c1: number;
  c2: number;
}
/** Un nombre trop large pour sa colonne : moins de décimales s'il n'a pas de format, des « # » sinon. */
function tenir(v: number, t: string, fmt: string | undefined, police: string, w: number): string {
  if (mesurer(t, police) <= w) return t;
  if (!fmt) for (let d = 8; d >= 0; d--) {
    const x = general(Number(v.toFixed(d)));
    if ((Math.abs(v) >= 0.5 || d > 2) && mesurer(x, police) <= w) return x;
  }
  return "#".repeat(Math.max(1, Math.floor(w / mesurer("#", police))));
}
/** Un tableau nommé d'Excel garde ses titres et ses lignes alternées, dans une teinte voisine de la sienne. */
function allureTableau(ts: TableauNomme[], l: number, c: number): Style | undefined {
  const t = ts.find((x) => dansPlage(x.plage, l, c));
  if (!t?.style) return undefined;
  const fort = /Medium|Dark/.test(t.style);
  if (t.titres && l === t.plage.l1) return fort ? { fond: "4472C4", coul: "FFFFFF", gras: true } : { gras: true, bb: { g: "thin", c: "4472C4" } };
  if (t.totaux && l === t.plage.l2) return { gras: true, bh: { g: "double", c: "4472C4" } };
  return t.lignesAlternees && (l - t.plage.l1) % 2 === 1 ? { fond: fort ? "D9E2F3" : "F2F2F2" } : undefined;
}
const cotes = (b: (Trait | undefined)[]): CSSProperties => {
  const [h, d, bas, g] = b.map((t) => t && traitCss(t));
  return { borderTop: h, borderRight: d, borderBottom: bas, borderLeft: g };
};

/** §GRILLE-CASES-COCHER — Version 0.113.0 : VRAI et FAUX dessinés en case à cocher ou en bascule, à la couleur du texte de la case. */
function Coche({ forme, oui, taille, couleur }: { forme: Forme; oui: boolean; taille: number; couleur?: string }) {
  const style = { "--coche": couleur ? `#${couleur}` : "#000091", height: taille, width: forme === "case" ? taille : taille * 1.8 } as CSSProperties;
  return (
    <span className={`coche coche--${forme}${oui ? " est-cochee" : ""}`} data-coche="" style={style}>
      {forme === "case" && oui && <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 8.3l3 3 6-6.5" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>}
    </span>
  );
}

export const Cases = memo(function Cases({ f, defaut, volet, el, ec, zoom, cond, filtreEn }: {
  f: Feuille;
  defaut: Classeur["defaut"];
  volet: Volet;
  el: Echelle;
  ec: Echelle;
  zoom: number;
  cond: Conditionnel | null;
  /** La ligne des titres d'un filtre : ses textes laissent la place du bouton. */
  filtreEn: Plage | null;
  /** Augmente à chaque changement du classeur : les cases se redessinent. */
  version: number;
}) {
  const ox = ec.debut(volet.c1);
  const oy = el.debut(volet.l1);
  const r: React.ReactNode[] = [];
  const zone = { l1: volet.l1, c1: volet.c1, l2: volet.l2, c2: volet.c2 };
  const fusions = f.fusions.filter((p) => seCroisent(p, zone));
  const aCocher = f.valid.filter((x) => x.forme).flatMap((x) => x.plages).filter((p) => seCroisent(p, zone));
  const forme = (l: number, c: number) => (aCocher.some((p) => dansPlage(p, l, c)) ? formeEn(f, l, c) : undefined);
  const vide = (l: number, c: number) => {
    const k = cle(l, c);
    const x = f.cel.get(k);
    const v = x?.f !== undefined ? x.v : (x?.v ?? f.repandu.get(k));
    return (v === undefined || v === null || v === "") && x?.f === undefined && !forme(l, c) && !fusions.some((p) => dansPlage(p, l, c));
  };

  const une = (l: number, c: number, u: Plage | null) => {
    const k = cle(l, c);
    const x = f.cel.get(k);
    const v: Valeur = (x?.f !== undefined ? x.v : (x?.v ?? f.repandu.get(k))) ?? null;
    let s = x?.s ?? (x ? undefined : (f.ligs.get(l)?.s ?? f.cols.get(c)?.s));
    const at = f.tableaux.length ? allureTableau(f.tableaux, l, c) : undefined;
    if (at) s = { ...at, ...s };
    const p = cond?.parure(l, c);
    if (p?.s) s = { ...s, ...p.s };
    const coche = forme(l, c);
    if (v === null && !s && !p && !x?.note && !u && !coche) return;
    const gauche = ec.debut(c) - ox;
    const haut = el.debut(l) - oy;
    const w = (u ? ec.debut(u.c2 + 1) : ec.debut(c + 1)) - ec.debut(c);
    const h = (u ? el.debut(u.l2 + 1) : el.debut(l + 1)) - el.debut(l);
    if (w <= 0 || h <= 0) return;
    // 0.112.1 : le quadrillage ne traverse pas une fusion. Ses bords extérieurs, eux, restent.
    if (u && !s?.fond) r.push(<div key={`u${k}`} className="case-fond case-fond--fusion" style={{ left: gauche, top: haut, width: w - 1, height: h - 1 }} />);
    if (s?.fond || p?.barre)
      r.push(
        <div key={`f${k}`} className="case-fond" style={{ left: gauche - 1, top: haut - 1, width: `calc(${w}px + var(--jointure, 0px))`, height: `calc(${h}px + var(--jointure, 0px))`, background: s?.fond ? `#${s.fond}` : undefined }}>
          {p?.barre && <span style={{ width: `${p.barre.part * 100}%`, background: `linear-gradient(90deg, #${p.barre.c}, #${p.barre.c}66)` }} />}
        </div>,
      );
    const droit = u ? f.cel.get(cle(l, u.c2))?.s?.bd : undefined;
    const bas = u ? f.cel.get(cle(u.l2, c))?.s?.bb : undefined;
    if (s && (s.bh || s.bb || s.bg || s.bd || droit || bas)) r.push(<div key={`b${k}`} className="case-bords" style={{ left: gauche - 1, top: haut - 1, width: w + 1, height: h + 1, ...cotes(u ? [s.bh, droit, bas, s.bg] : [s.bh, s.bd, s.bb, s.bg]) }} />);
    if (s?.dm || s?.dd)
      r.push(
        <svg key={`d${k}`} className="case-diagonale" style={{ left: gauche - 1, top: haut - 1 }} width={w} height={h} aria-hidden="true">
          {s.dd && <line x1="0" y1="0" x2={w} y2={h} stroke={`#${s.dd.c ?? "000000"}`} />}
          {s.dm && <line x1="0" y1={h} x2={w} y2="0" stroke={`#${s.dm.c ?? "000000"}`} />}
        </svg>,
      );
    if (x?.note) r.push(<span key={`n${k}`} className="case-note" style={{ left: gauche + w - 7, top: haut - 1 }} />);
    if (coche && (v === null || v === "" || typeof v === "boolean")) {
      r.push(
        <div key={k} className="case case--coche" style={{ left: gauche, top: haut, width: w - 1, height: h - 1, justifyContent: s?.h === "left" ? "flex-start" : s?.h === "right" ? "flex-end" : "center", paddingInline: 4 }}>
          <Coche forme={coche} oui={v === true} taille={Math.max(8, Math.min(h - 5, 15 * zoom))} couleur={s?.coul} />
        </div>,
      );
      return;
    }
    if (v === null || v === "") return;

    const m = montrer(v, s?.fmt);
    if (m.t === "") return;
    const nombre = typeof v === "number";
    const milieu = estErreur(v) || typeof v === "boolean";
    const h1 = s?.h === "centerContinuous" ? "center" : (s?.h ?? (nombre ? "right" : milieu ? "center" : "left"));
    const police = policeCss(s, defaut);
    const retrait = (s?.retrait ?? 0) * 9 * zoom;
    const place = (w - 5) / zoom;
    let t = nombre && !s?.renvoi ? tenir(v, m.t, s?.fmt, police, place) : estErreur(v) ? erreurFr(v.e) : m.t;
    let gauche2 = gauche;
    let w2 = w - 1;
    let debord = false;
    // Un texte trop long se prolonge sur les cases vides d'à côté, comme on en a l'habitude.
    if (!nombre && !milieu && !s?.renvoi && !u && !s?.reduit && !s?.rot && h1 !== "fill" && h1 !== "justify") {
      t = t.replace(/\n/g, " ");
      const besoin = mesurer(t, police) * zoom + retrait + 6;
      if (besoin > w) {
        let reste = besoin - w;
        if (h1 !== "right") for (let j = c + 1, z = h1 === "center" ? reste / 2 : reste; z > 0 && j < c + 60 && vide(l, j); j++) (w2 += ec.taille(j), (z -= ec.taille(j)), (debord = true));
        if (h1 !== "left") for (let j = c - 1, z = h1 === "center" ? reste / 2 : reste; z > 0 && j >= 0 && vide(l, j); j--) (gauche2 -= ec.taille(j), (w2 += ec.taille(j)), (z -= ec.taille(j)), (debord = true));
        reste = 0;
      }
    }
    const reduit = s?.reduit && !s.renvoi ? Math.min(1, place / Math.max(1, mesurer(t, police))) : 1;
    const cote = filtreEn && !s?.renvoi && h1 !== "center" && l === filtreEn.l1 && c >= filtreEn.c1 && c <= filtreEn.c2 ? 18 : 0;
    const rot = s?.rot ? (s.rot === 255 ? 0 : s.rot > 90 ? s.rot - 90 : -s.rot) : 0;
    const morceaux = x?.r && x.f === undefined ? x.r : null;
    r.push(
      <div
        key={k}
        className={`case${s?.renvoi ? " case--renvoi" : ""}${debord ? " case--debord" : ""}`}
        style={{
          left: gauche2, top: haut, width: w2, height: h - 1,
          fontFamily: s?.police || defaut.police !== "Arial" ? famille(s?.police ?? defaut.police) : undefined,
          fontSize: pixels(s?.taille ?? defaut.taille) * zoom * reduit,
          fontWeight: s?.gras ? 700 : undefined, fontStyle: s?.ital ? "italic" : undefined,
          color: m.c ? `#${m.c}` : s?.coul ? `#${s.coul}` : undefined,
          justifyContent: h1 === "center" || h1 === "distributed" ? "center" : h1 === "right" ? "flex-end" : "flex-start",
          textAlign: h1 === "center" ? "center" : h1 === "right" ? "right" : h1 === "justify" ? "justify" : "left",
          alignItems: s?.v === "top" ? "flex-start" : s?.v === "center" || rot ? "center" : "flex-end",
          paddingLeft: h1 === "right" ? undefined : 2 + retrait, paddingRight: (h1 === "right" ? 2 + retrait : 2) + cote,
        }}
      >
        <span
          className="case__texte"
          style={{
            textDecoration: s?.soul || s?.barre ? [s.soul && (/double/i.test(s.soul) ? "underline double" : "underline"), s.barre && "line-through"].filter(Boolean).join(" ") : undefined,
            transform: rot ? `rotate(${rot}deg)` : undefined, writingMode: s?.rot === 255 ? "vertical-lr" : undefined, textOrientation: s?.rot === 255 ? "upright" : undefined,
            verticalAlign: s?.indice === "superscript" ? "super" : s?.indice === "subscript" ? "sub" : undefined,
          }}
        >
          {morceaux
            ? morceaux.map((y, i) => (
                <span key={i} style={y.s && { fontWeight: y.s.gras ? 700 : 400, fontStyle: y.s.ital ? "italic" : undefined, color: y.s.coul ? `#${y.s.coul}` : undefined, fontSize: y.s.taille ? pixels(y.s.taille) * zoom : undefined, fontFamily: y.s.police ? famille(y.s.police) : undefined, textDecoration: y.s.soul ? "underline" : y.s.barre ? "line-through" : undefined }}>{y.t}</span>
              ))
            : t}
        </span>
      </div>,
    );
  };

  for (const p of fusions) une(p.l1, p.c1, p);
  // Un texte commencé plus à gauche peut déborder jusqu'ici : on regarde quelques colonnes avant le bord.
  const c0 = Math.max(0, volet.c1 - 12);
  for (let l = volet.l1; l <= volet.l2; l++) {
    if (el.taille(l) === 0) continue;
    for (let c = c0; c <= volet.c2; c++) {
      if (ec.taille(c) === 0 || (fusions.length && fusions.some((p) => dansPlage(p, l, c)))) continue;
      if (c < volet.c1 && typeof (f.cel.get(cle(l, c))?.v ?? null) !== "string") continue;
      une(l, c, null);
    }
  }
  return <>{r}</>;
});

/** Les traits fins du quadrillage : un par ligne et par colonne visibles, jamais un par case. */
export const Quadrillage = memo(function Quadrillage({ volet, el, ec }: { volet: Volet; el: Echelle; ec: Echelle }) {
  const ox = ec.debut(volet.c1);
  const oy = el.debut(volet.l1);
  const w = ec.debut(volet.c2 + 1) - ox;
  const h = el.debut(volet.l2 + 1) - oy;
  const r: React.ReactNode[] = [];
  for (let l = volet.l1; l <= volet.l2; l++) if (el.taille(l)) r.push(<i key={`l${l}`} style={{ left: 0, width: w, top: el.debut(l + 1) - oy - 1, height: 1 }} />);
  for (let c = volet.c1; c <= volet.c2; c++) if (ec.taille(c)) r.push(<i key={`c${c}`} style={{ top: 0, height: h, left: ec.debut(c + 1) - ox - 1, width: 1 }} />);
  return <div className="quadrillage">{r}</div>;
});
