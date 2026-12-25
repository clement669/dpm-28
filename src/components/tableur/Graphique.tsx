/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §TABLEUR-GRAPHIQUE — Version 0.119.0 : les graphiques posés sur la feuille. Le dessin (colonnes, barres, courbe,
 * secteurs), la couche qui les porte au-dessus des cases (choisir, déplacer, redimensionner), et le volet de réglages.
 * Les chiffres viennent de §CLASSEUR-GRAPHIQUE.
 */
import { Fragment, PointerEvent as PE, useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import type { Echelle } from "../../lib/classeur/axes";
import { montrer } from "../../lib/classeur/formats";
import { colonnesAutour, donneesGraphique, DonneesGraphique, graduer, SERIES_GRAPHIQUE, TEINTES } from "../../lib/classeur/graphique";
import type { Feuille, Graphique } from "../../lib/classeur/modele";
import type { Session } from "../../lib/classeur/session";
import { telecharger } from "../../technique/xlsx";
import { mesurer } from "./mesure";
import type { PriseGrille } from "./Grille";
import { VoletTableur } from "./Volets";

// La feuille reste blanche dans les deux thèmes, comme du papier : ses graphiques aussi.
const ENCRE = { texte: "#3A3A3A", discret: "#666666", trait: "#DDDDDD", base: "#929292", fond: "#FFFFFF" };
const LETTRE = "Marianne, Arial, sans-serif";
const police = (n: number, gras = false) => `${gras ? "700 " : ""}${n}px ${LETTRE}`;
const teinte = (i: number) => `#${TEINTES[i % TEINTES.length]}`;
const nombre = (v: number) => (Math.abs(v) >= 1e6 ? `${(v / 1e6).toLocaleString("fr-FR", { maximumFractionDigits: 2 })} M` : v.toLocaleString("fr-FR", { maximumFractionDigits: 4 }));
const dire = (v: number | null, fmt?: string) => (v === null ? "—" : fmt && fmt !== "General" ? montrer(v, fmt).t : (Math.round(v * 100) / 100).toLocaleString("fr-FR"));
/** Un texte raccourci pour tenir dans `w` pixels. */
function couper(t: string, w: number, p: string): string {
  if (mesurer(t, p) <= w) return t;
  let n = t.length;
  while (n > 1 && mesurer(`${t.slice(0, n)}…`, p) > w) n--;
  return n > 1 ? `${t.slice(0, n).trimEnd()}…` : "";
}
/** Un bâton arrondi du côté de sa valeur, droit à la base. */
function baton(x: number, y: number, w: number, h: number, vers: "h" | "b" | "d" | "g"): string {
  const r = Math.min(4, w / 2, h / 2);
  if (w <= 0 || h <= 0) return "";
  const c = { h: [r, r, 0, 0], d: [0, r, r, 0], b: [0, 0, r, r], g: [r, 0, 0, r] }[vers];
  return `M${x + c[0]} ${y}H${x + w - c[1]}Q${x + w} ${y} ${x + w} ${y + c[1]}V${y + h - c[2]}Q${x + w} ${y + h} ${x + w - c[2]} ${y + h}H${x + c[3]}Q${x} ${y + h} ${x} ${y + h - c[3]}V${y + c[0]}Q${x} ${y} ${x + c[0]} ${y}Z`;
}

/** §TABLEUR-GRAPHIQUE-DESSIN — Le graphique en SVG. `vise` : l'étiquette sous la souris. */
export function DessinGraphique({ d, g, w, h, vise = null, onVise }: { d: DonneesGraphique; g: Graphique; w: number; h: number; vise?: number | null; onVise?: (i: number | null) => void }) {
  const e = ENCRE;
  const n = d.etiquettes.length;
  const petit = police(11);
  const parts = g.genre === "secteurs";
  const legende = !parts && d.series.length > 1;
  // La légende, sur autant de rangs qu'il faut.
  const rangs: { i: number; x: number; t: string }[][] = [[]];
  if (legende) {
    let x = 0;
    d.series.forEach((s, i) => {
      const t = couper(s.nom, w - 60, petit);
      const l = 16 + mesurer(t, petit) + 16;
      if (x + l > w - 24 && x) (rangs.push([]), (x = 0));
      rangs[rangs.length - 1].push({ i, x, t });
      x += l;
    });
  }
  const haut = 34 + (legende ? rangs.length * 18 + 4 : 0);
  const corps: React.ReactNode[] = [];
  const tous = d.series.flatMap((s) => s.v.filter((v): v is number => v !== null));
  const zones: React.ReactNode[] = [];
  const zone = (i: number, x: number, y: number, W: number, H: number) => onVise && zones.push(<rect key={i} x={x} y={y} width={Math.max(1, W)} height={Math.max(1, H)} fill="transparent" onPointerEnter={() => onVise(i)} />);
  const axe = d.series[0]?.fmt;
  const pourcent = axe?.includes("%");
  const graduation = (v: number) => (pourcent ? montrer(v, Math.abs(v * 100 % 1) > 1e-6 ? "0.0%" : "0%").t : nombre(v));

  if (!n || !tous.length) corps.push(<text key="rien" x={w / 2} y={h / 2} textAnchor="middle" fontSize={12} fill={e.discret}>Pas de nombres à montrer dans ces lignes.</text>);
  else if (parts) {
    const v = d.series[0].v.map((x) => x ?? 0);
    const total = v.reduce((a, b) => a + b, 0);
    const cote = w > h * 1.25;
    const H = h - haut - 14;
    const r = Math.max(20, cote ? Math.min(H / 2, w * 0.26) : Math.min(w / 2 - 20, (H - n * 18) / 2));
    const [cx, cy] = cote ? [24 + r, haut + H / 2] : [w / 2, haut + r];
    let a = -Math.PI / 2;
    const pt = (t: number, k: number) => `${cx + Math.cos(t) * k} ${cy + Math.sin(t) * k}`;
    v.forEach((x, i) => {
      const b = a + (x / total) * 2 * Math.PI;
      const plein = x / total > 0.9999;
      corps.push(<path key={i} d={plein ? `M${pt(-Math.PI / 2, r)}A${r} ${r} 0 1 1 ${pt(Math.PI / 2, r)}A${r} ${r} 0 1 1 ${pt(-Math.PI / 2, r)}Z` : `M${cx} ${cy}L${pt(a, r)}A${r} ${r} 0 ${b - a > Math.PI ? 1 : 0} 1 ${pt(b, r)}Z`} fill={teinte(i)} stroke={e.fond} strokeWidth={2} opacity={vise === null || vise === i ? 1 : 0.45} onPointerEnter={onVise && (() => onVise(i))} />);
      a = b;
    });
    const [lx, ly] = cote ? [cx + r + 28, haut + H / 2 - (n * 22) / 2 + 11] : [24, cy + r + 20];
    v.forEach((x, i) => {
      const y = ly + i * (cote ? 22 : 18);
      const p = (x / total).toLocaleString("fr-FR", { style: "percent", maximumFractionDigits: 1 });
      corps.push(
        <g key={`l${i}`} onPointerEnter={onVise && (() => onVise(i))}>
          <rect x={lx} y={y - 8} width={10} height={10} rx={2} fill={teinte(i)} />
          <text x={lx + 16} y={y + 1} fontSize={11} fill={e.texte}>{couper(d.etiquettes[i], w - lx - 16 - 56, petit)}</text>
          <text x={w - 14} y={y + 1} textAnchor="end" fontSize={11} fontWeight={700} fill={e.texte}>{p}</text>
        </g>,
      );
    });
  } else {
    const sommes = g.empile && g.genre !== "courbe" ? d.etiquettes.flatMap((_, i) => [d.series.reduce((a, s) => a + Math.max(0, s.v[i] ?? 0), 0), d.series.reduce((a, s) => a + Math.min(0, s.v[i] ?? 0), 0)]) : tous;
    const [min, max] = [Math.min(...sommes), Math.max(...sommes)];
    const couche = g.genre === "barres";
    // Une courbe loin de zéro se lit mieux sur sa propre étendue ; un bâton part toujours de zéro.
    const zero = g.genre !== "courbe" || min < 0 || max - min > max * 0.35;
    const traits = graduer(min, max, Math.max(2, Math.floor((couche ? w * 0.6 : h - haut - 40) / (couche ? 80 : 44))), zero);
    const [t0, t1] = [traits[0], traits[traits.length - 1]];
    const ecrites = g.valeurs || (d.series.length === 1 && n <= 12 && g.genre !== "courbe");
    if (couche) {
      const lar = Math.min(w * 0.38, Math.max(...d.etiquettes.map((t) => mesurer(t, petit))) + 4);
      const x0 = 14 + lar + 8;
      const bout = 18 + (ecrites ? Math.max(...tous.map((v) => mesurer(dire(v, axe), petit))) : 0);
      const [y0, y1] = [haut, h - 28];
      const X = (v: number) => x0 + ((v - t0) / (t1 - t0)) * (w - bout - x0);
      const pas = (y1 - y0) / n;
      traits.forEach((v) => corps.push(<g key={`t${v}`}><line x1={X(v)} x2={X(v)} y1={y0} y2={y1} stroke={v === 0 ? e.base : e.trait} /><text x={X(v)} y={y1 + 14} textAnchor="middle" fontSize={10} fill={e.discret}>{graduation(v)}</text></g>));
      const saut = Math.max(1, Math.ceil(12 / pas));
      d.etiquettes.forEach((t, i) => {
        const y = y0 + pas * i;
        zone(i, 0, y, w, pas);
        if (i % saut === 0) corps.push(<text key={`e${i}`} x={x0 - 8} y={y + pas / 2 + 4} textAnchor="end" fontSize={11} fill={e.texte}>{couper(t, lar, petit)}</text>);
        const k = g.empile ? 1 : d.series.length;
        const ep = Math.max(2, Math.min(24, (pas * 0.76) / k - (k > 1 ? 2 : 0)));
        let [pos, neg] = [0, 0];
        d.series.forEach((s, j) => {
          const v = s.v[i];
          if (v === null) return;
          const de = g.empile ? (v >= 0 ? pos : neg) : 0;
          if (v >= 0) pos = de + v;
          else neg = de + v;
          const [a, b] = [X(de), X(de + v)];
          const yy = y + pas / 2 - (k * (ep + (k > 1 ? 2 : 0))) / 2 + (g.empile ? 0 : j * (ep + 2));
          corps.push(<path key={`b${i}-${j}`} d={baton(Math.min(a, b) + (g.empile && de ? 2 : 0), yy, Math.abs(b - a) - (g.empile && de ? 2 : 0), ep, v >= 0 ? "d" : "g")} fill={teinte(s.teinte)} opacity={vise === null || vise === i ? 1 : 0.5} />);
          if (ecrites && !g.empile && ep >= 8) corps.push(<text key={`v${i}-${j}`} x={v >= 0 ? b + 5 : a + 5} y={yy + ep / 2 + 4} fontSize={11} fill={e.texte}>{dire(v, s.fmt)}</text>);
        });
        if (ecrites && g.empile) corps.push(<text key={`v${i}`} x={X(pos) + 5} y={y + pas / 2 + 4} fontSize={11} fill={e.texte}>{dire(pos + neg, axe)}</text>);
      });
    } else {
      const lar = Math.max(...traits.map((v) => mesurer(graduation(v), police(10)))) + 8;
      const x0 = 12 + lar;
      const x1 = w - 16;
      const pas = (x1 - x0) / n;
      const long = Math.max(...d.etiquettes.map((t) => mesurer(t, petit)));
      // Trop serrées, les étiquettes penchent ; trop nombreuses, on en saute.
      const court = long <= 60;
      const penche = long > pas - 6 && !(court && n > 12) && pas >= 14;
      const saut = penche ? 1 : Math.max(1, Math.ceil(Math.min(long, 90) + 8 > pas ? (Math.min(long, 90) + 8) / pas : 1));
      const bas = penche ? Math.min(h * 0.32, long * 0.71 + 18) : 24;
      const [y0, y1] = [haut + (ecrites ? 12 : 4), h - bas - 6];
      const Y = (v: number) => y1 - ((v - t0) / (t1 - t0)) * (y1 - y0);
      traits.forEach((v) => corps.push(<g key={`t${v}`}><line x1={x0} x2={x1} y1={Y(v)} y2={Y(v)} stroke={v === 0 ? e.base : e.trait} /><text x={x0 - 6} y={Y(v) + 3.5} textAnchor="end" fontSize={10} fill={e.discret}>{graduation(v)}</text></g>));
      d.etiquettes.forEach((t, i) => {
        const x = x0 + pas * (i + 0.5);
        zone(i, x0 + pas * i, y0 - 10, pas, y1 - y0 + bas);
        if (i % saut) return;
        corps.push(penche
          ? <text key={`e${i}`} transform={`translate(${x + 3} ${y1 + 13}) rotate(-45)`} textAnchor="end" fontSize={11} fill={e.texte}>{couper(t, Math.min((bas - 16) / 0.71, (x - 4) / 0.71), petit)}</text>
          : <text key={`e${i}`} x={x} y={y1 + 17} textAnchor="middle" fontSize={11} fill={e.texte}>{couper(t, pas * saut - 6, petit)}</text>);
      });
      if (g.genre === "courbe") {
        if (vise !== null) corps.push(<line key="vise" x1={x0 + pas * (vise + 0.5)} x2={x0 + pas * (vise + 0.5)} y1={y0} y2={y1} stroke={e.base} />);
        d.series.forEach((s, j) => {
          let trace = "";
          let leve = true;
          s.v.forEach((v, i) => {
            if (v === null) return void (leve = true);
            trace += `${leve ? "M" : "L"}${(x0 + pas * (i + 0.5)).toFixed(1)} ${Y(v).toFixed(1)}`;
            leve = false;
          });
          corps.push(<path key={`c${j}`} d={trace} fill="none" stroke={teinte(s.teinte)} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />);
          const dernier = s.v.reduce<number>((a, v, i) => (v === null ? a : i), -1);
          s.v.forEach((v, i) => {
            if (v === null || (i !== vise && i !== dernier && n > 12)) return;
            corps.push(<circle key={`p${j}-${i}`} cx={x0 + pas * (i + 0.5)} cy={Y(v)} r={i === vise ? 5 : 4} fill={teinte(s.teinte)} stroke={e.fond} strokeWidth={2} />);
            if ((g.valeurs && (n <= 12 || i === dernier)) || (d.series.length === 1 && i === dernier)) corps.push(<text key={`v${j}-${i}`} x={Math.min(x0 + pas * (i + 0.5), x1 - mesurer(dire(v, s.fmt), petit) / 2)} y={Y(v) - 9} textAnchor="middle" fontSize={11} fill={e.texte}>{dire(v, s.fmt)}</text>);
          });
        });
      } else {
        const k = g.empile ? 1 : d.series.length;
        const ep = Math.max(2, Math.min(28, (pas * 0.72) / k - (k > 1 ? 2 : 0)));
        d.etiquettes.forEach((_, i) => {
          let [pos, neg] = [0, 0];
          const x = x0 + pas * (i + 0.5) - (k * (ep + (k > 1 ? 2 : 0))) / 2;
          d.series.forEach((s, j) => {
            const v = s.v[i];
            if (v === null) return;
            const de = g.empile ? (v >= 0 ? pos : neg) : 0;
            if (v >= 0) pos = de + v;
            else neg = de + v;
            const [a, b] = [Y(de), Y(de + v)];
            const xx = x + (g.empile ? 0 : j * (ep + 2));
            corps.push(<path key={`b${i}-${j}`} d={baton(xx, Math.min(a, b), ep, Math.abs(b - a) - (g.empile && de ? 2 : 0), v >= 0 ? "h" : "b")} fill={teinte(s.teinte)} opacity={vise === null || vise === i ? 1 : 0.5} />);
            if (ecrites && !g.empile && mesurer(dire(v, s.fmt), petit) < pas / k + 4) corps.push(<text key={`v${i}-${j}`} x={xx + ep / 2} y={(v >= 0 ? b : a) - 5} textAnchor="middle" fontSize={11} fill={e.texte}>{dire(v, s.fmt)}</text>);
          });
          if (ecrites && g.empile && mesurer(dire(pos + neg, axe), petit) < pas + 4) corps.push(<text key={`v${i}`} x={x + ep / 2} y={Y(pos) - 5} textAnchor="middle" fontSize={11} fill={e.texte}>{dire(pos + neg, axe)}</text>);
        });
      }
    }
  }
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width={w} height={h} viewBox={`0 0 ${w} ${h}`} fontFamily={LETTRE} role="img" aria-label={`Graphique : ${d.titre}. ${n} valeurs.`}>
      <rect width={w} height={h} fill={e.fond} />
      <text x={14} y={22} fontSize={14} fontWeight={700} fill={e.texte}>{couper(d.titre, w - 28, police(14, true))}</text>
      {legende && rangs.map((r, k) => r.map((x) => <Fragment key={x.i}><rect x={14 + x.x} y={33 + k * 18} width={10} height={10} rx={2} fill={teinte(d.series[x.i].teinte)} /><text x={30 + x.x} y={42 + k * 18} fontSize={11} fill={e.texte}>{x.t}</text></Fragment>))}
      {corps}
      {zones}
    </svg>
  );
}

/** Le dessin et sa bulle : la valeur exacte sous la souris. */
function Vivant({ f, g, w, h, version }: { f: Feuille; g: Graphique; w: number; h: number; version: number }) {
  const d = useMemo(() => donneesGraphique(f, g), [f, g, version]); // eslint-disable-line react-hooks/exhaustive-deps
  const [vise, setVise] = useState<number | null>(null);
  const [ou, setOu] = useState({ x: 0, y: 0 });
  const i = vise !== null && vise < d.etiquettes.length ? vise : null;
  const total = g.genre === "secteurs" ? d.series[0]?.v.reduce<number>((a, v) => a + (v ?? 0), 0) : 0;
  return (
    <div className="graphique__dessin" onPointerLeave={() => setVise(null)} onPointerMove={(e) => { const r = e.currentTarget.getBoundingClientRect(); setOu({ x: e.clientX - r.left, y: e.clientY - r.top }); }}>
      <DessinGraphique d={d} g={g} w={w} h={h} vise={i} onVise={setVise} />
      {i !== null && (
        <div className="graphique__bulle" style={{ top: Math.max(4, Math.min(ou.y + 12, h - 30 - 20 * d.series.length)), ...(ou.x > w / 2 ? { right: w - ou.x + 12 } : { left: ou.x + 12 }) }}>
          <b>{d.etiquettes[i]}</b>
          {d.series.map((s, j) => <span key={j}><i style={{ background: teinte(g.genre === "secteurs" ? i : s.teinte) }} />{s.nom} : <b>{dire(s.v[i], s.fmt)}</b>{total ? ` (${((s.v[i] ?? 0) / total).toLocaleString("fr-FR", { style: "percent", maximumFractionDigits: 1 })})` : ""}</span>)}
        </div>
      )}
      {d.note && <p className="graphique__note">{d.note}</p>}
    </div>
  );
}

/** §TABLEUR-GRAPHIQUE-IMAGE — Le graphique en image nette, sur fond blanc quel que soit le thème. */
async function enImage(f: Feuille, g: Graphique): Promise<Blob> {
  const hote = document.createElement("div");
  const racine = createRoot(hote);
  flushSync(() => racine.render(<DessinGraphique d={donneesGraphique(f, g)} g={g} w={g.w} h={g.h} />));
  const svg = new XMLSerializer().serializeToString(hote.querySelector("svg")!);
  racine.unmount();
  const img = new Image();
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  await img.decode();
  const t = document.createElement("canvas");
  [t.width, t.height] = [g.w * 3, g.h * 3];
  t.getContext("2d")!.drawImage(img, 0, 0, t.width, t.height);
  return new Promise((ok, non) => t.toBlob((b) => (b ? ok(b) : non(new Error("Image impossible"))), "image/png"));
}
async function copier(s: Session, g: Graphique) {
  try {
    await navigator.clipboard.write([new ClipboardItem({ "image/png": enImage(s.f, g) })]);
    s.dire("Graphique copié : collez-le dans un document ou un courriel (Ctrl V).", "info");
  } catch {
    s.dire("La copie n'est pas permise ici : téléchargez l'image.", "info");
  }
}

/** §TABLEUR-GRAPHIQUE-COUCHE — Les graphiques au-dessus des cases. Ceux des lignes figées ne défilent pas. */
export function Graphiques({ s, version, zoom, el, ec, tete, fige, pos, vue, onRegler, rendre }: {
  s: Session; version: number; zoom: number; el: Echelle; ec: Echelle;
  tete: { x: number; y: number }; fige: { l: number; c: number; w: number; h: number }; pos: { x: number; y: number }; vue: { w: number; h: number };
  onRegler: () => void; rendre: () => void;
}) {
  const [geste, setGeste] = useState<{ id: string; x: number; y: number; dx: number; dy: number; taille: boolean } | null>(null);
  const { f } = s;
  if (!f.graphiques?.length) return null;
  const debut = (e: PE<HTMLElement>, g: Graphique, taille: boolean) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    if (s.saisie && !s.valider()) return;
    s.choisirGraphique(g.id);
    if (s.lectureSeule) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setGeste({ id: g.id, x: e.clientX, y: e.clientY, dx: 0, dy: 0, taille });
  };
  const suivre = (e: PE<HTMLElement>) => geste && setGeste({ ...geste, dx: e.clientX - geste.x, dy: e.clientY - geste.y });
  const finir = (g: Graphique) => {
    if (!geste) return;
    setGeste(null);
    const [dx, dy] = [geste.dx / zoom, geste.dy / zoom];
    if (Math.abs(dx) + Math.abs(dy) < 3) return;
    if (geste.taille) return s.reglerGraphique(g.id, { w: Math.round(Math.max(220, g.w + dx)), h: Math.round(Math.max(150, g.h + dy)) }, "Taille du graphique");
    // Le coin se range dans la case où il tombe : il suivra ses lignes et ses colonnes.
    const x = Math.max(0, ec.debut(g.c) + (g.dx + dx) * zoom);
    const y = Math.max(0, el.debut(g.l) + (g.dy + dy) * zoom);
    const [l, c] = [el.a(y), ec.a(x)];
    s.reglerGraphique(g.id, { l, c, dx: Math.round((x - ec.debut(c)) / zoom), dy: Math.round((y - el.debut(l)) / zoom) }, "Graphique déplacé");
  };
  return (
    <>
      {f.graphiques.map((g) => {
        const [enC, enL] = [g.c < fige.c, g.l < fige.l];
        const [X, Y] = [enC ? 0 : fige.w, enL ? 0 : fige.h];
        const a = geste?.id === g.id ? geste : null;
        const w = Math.max(220, g.w + (a?.taille ? a.dx / zoom : 0));
        const h = Math.max(150, g.h + (a?.taille ? a.dy / zoom : 0));
        const left = ec.debut(g.c) + g.dx * zoom - (enC ? 0 : pos.x) - X + (a && !a.taille ? a.dx : 0);
        const top = el.debut(g.l) + g.dy * zoom - (enL ? 0 : pos.y) - Y + (a && !a.taille ? a.dy : 0);
        const [W, H] = [vue.w - tete.x - X, vue.h - tete.y - Y];
        if (left > W || top > H || left + w * zoom < 0 || top + h * zoom < 0) return null;
        const choisi = s.graphiqueChoisi === g.id;
        return (
          <div key={g.id} className="graphiques" style={{ left: tete.x + X, top: tete.y + Y, width: W, height: H }}>
            <div className={`graphique${choisi ? " est-choisi" : ""}${a ? " est-tenu" : ""}`} data-grille-bouton="" data-graphique={g.id} tabIndex={0} role="group" aria-label={`Graphique ${g.titre ?? ""}`} style={{ left, top, width: w, height: h, transform: zoom === 1 ? undefined : `scale(${zoom})` }}
              onPointerDown={(e) => debut(e, g, false)} onPointerMove={suivre} onPointerUp={() => finir(g)} onPointerCancel={() => setGeste(null)}
              onFocus={() => s.choisirGraphique(g.id)}
              onDoubleClick={(e) => { e.stopPropagation(); onRegler(); }}
              onContextMenu={(e) => { e.preventDefault(); e.stopPropagation(); }}
              onKeyDown={(e) => {
                if (e.target !== e.currentTarget) return;
                if (e.key === "Escape") (s.choisirGraphique(null), rendre());
                else if (e.key === "Enter") onRegler();
                else if ((e.key === "Delete" || e.key === "Backspace") && !s.lectureSeule) (s.retirerGraphique(g.id), rendre());
                else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "c") void copier(s, g);
                else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") s.annuler();
                else return;
                e.preventDefault();
                e.stopPropagation();
              }}>
              <Vivant f={f} g={g} w={w} h={h} version={version} />
              {choisi && !a && (
                <div className="graphique__outils" onPointerDown={(e) => e.stopPropagation()}>
                  {!s.lectureSeule && <button type="button" className="fr-icon-equalizer-line fr-icon--sm" title="Régler le graphique (double-clic)" aria-label="Régler le graphique" onClick={onRegler} />}
                  <button type="button" className="fr-icon-clipboard-line fr-icon--sm" title="Copier l'image (Ctrl C)" aria-label="Copier l'image" onClick={() => void copier(s, g)} />
                  <button type="button" className="fr-icon-download-line fr-icon--sm" title="Télécharger l'image" aria-label="Télécharger l'image" onClick={() => void enImage(f, g).then(async (b) => telecharger(new Uint8Array(await b.arrayBuffer()), `${donneesGraphique(f, g).titre.replace(/[\\/:*?"<>|]/g, " ").slice(0, 80)}.png`, "image/png"))} />
                  {!s.lectureSeule && <button type="button" className="fr-icon-delete-bin-line fr-icon--sm" title="Supprimer (Suppr)" aria-label="Supprimer le graphique" onClick={() => { s.retirerGraphique(g.id); rendre(); }} />}
                </div>
              )}
              {choisi && !s.lectureSeule && <span className="graphique__coin" title="Tirez pour changer la taille" onPointerDown={(e) => debut(e, g, true)} onPointerMove={suivre} onPointerUp={() => finir(g)} />}
            </div>
          </div>
        );
      })}
    </>
  );
}

/** Les graphiques d'une page imprimée, au même endroit que sur la feuille. */
export function GraphiquesImprimes({ f, el, ec, l1, c1 }: { f: Feuille; el: Echelle; ec: Echelle; l1: number; c1: number }) {
  return <>{f.graphiques?.map((g) => <div key={g.id} style={{ position: "absolute", left: ec.debut(g.c) + g.dx - ec.debut(c1), top: el.debut(g.l) + g.dy - el.debut(l1) }}><DessinGraphique d={donneesGraphique(f, g)} g={g} w={g.w} h={g.h} /></div>)}</>;
}

const GENRES: [Graphique["genre"], string, string][] = [
  ["colonnes", "Colonnes", "M3 20h18M6 17v-6h3v6zM11 17V5h3v12zM16 17v-9h3v9z"],
  ["barres", "Barres", "M4 3v18M7 5h12v3H7zM7 10h7v3H7zM7 15h10v3H7z"],
  ["courbe", "Courbe", "M3 20h18M4 15l5-5 4 3 7-8"],
  ["secteurs", "Secteurs", "M12 3a9 9 0 1 0 9 9h-9zM15 2.5A8 8 0 0 1 21.500 9H15z"],
];
/** §TABLEUR-GRAPHIQUE-REGLER — Le volet : le genre, les colonnes, le regroupement. Chaque réglage se voit aussitôt. */
export function VoletGraphique({ s, version, prise, onFermer }: { s: Session; version: number; prise: React.RefObject<PriseGrille | null>; onFermer: () => void }) {
  const g = s.graphique;
  const { f } = s;
  const cols = useMemo(() => (g ? colonnesAutour(f, g) : []), [f, g, version]); // eslint-disable-line react-hooks/exhaustive-deps
  const auto = useMemo(() => (g ? donneesGraphique(f, { ...g, titre: undefined }).titre : ""), [f, g, version]); // eslint-disable-line react-hooks/exhaustive-deps
  const champ = useRef<HTMLInputElement>(null);
  useEffect(() => { if (champ.current && document.activeElement !== champ.current) champ.current.value = g?.titre ?? ""; }, [g?.id, g?.titre]);
  if (!g) return (
    <VoletTableur titre="Graphique" onFermer={onFermer}>
      <p className="volet-forme__ou">{f.graphiques?.length ? "Cliquez sur un graphique pour le régler." : "Placez-vous dans vos données : l'outil choisit les colonnes, vous corrigez ensuite."}</p>
      <button type="button" className="fr-btn fr-btn--sm fr-mt-2w" disabled={s.lectureSeule} onClick={() => s.creerGraphique()}>Ajouter un graphique</button>
    </VoletTableur>
  );
  const regler = (v: Partial<Graphique>, quoi?: string) => s.reglerGraphique(g.id, v, quoi);
  const compte = g.grouper === "nombre";
  const chiffres = cols.filter((x) => x.nombres > 0 && !x.date && x.c !== g.cat);
  const seule = g.genre === "secteurs";
  const cocher = (c: number, oui: boolean) => {
    if (seule) return regler({ series: [{ c, t: 0 }] });
    if (!oui) return regler({ series: g.series.filter((x) => x.c !== c) });
    const t = Array.from({ length: SERIES_GRAPHIQUE }, (_, i) => i).find((i) => !g.series.some((x) => x.t === i));
    if (t !== undefined) regler({ series: [...g.series, { c, t }] });
  };
  // Des ordres de grandeur trop éloignés : la plus petite série ne se verrait pas.
  const d = donneesGraphique(f, g);
  const maxs = d.series.map((x) => Math.max(...x.v.map((v) => Math.abs(v ?? 0))));
  const ecart = maxs.length > 1 && Math.min(...maxs) * 15 < Math.max(...maxs);
  const poserTitre = () => { const t = champ.current!.value.trim(); if (t !== (g.titre ?? "")) regler({ titre: t || undefined }, "Titre du graphique"); };
  return (
    <VoletTableur titre="Graphique" onFermer={onFermer}>
      <fieldset className="volet-graphique" disabled={s.lectureSeule}>
        <div className="volet-graphique__genres" role="group" aria-label="Genre">
          {GENRES.map(([k, nom, t]) => <button key={k} type="button" aria-pressed={g.genre === k} onClick={() => regler({ genre: k, ...(k === "secteurs" || k === "courbe" ? { empile: undefined } : {}), ...(k === "secteurs" ? { series: g.series.slice(0, 1) } : {}) }, `Graphique en ${nom.toLowerCase()}`)}><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.500" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true"><path d={t} /></svg>{nom}</button>)}
        </div>
        <label className="fr-label">Titre<input ref={champ} className="fr-input" defaultValue={g.titre ?? ""} placeholder={auto} maxLength={120} onBlur={poserTitre} onKeyDown={(e) => { if (e.key === "Enter") poserTitre(); }} /></label>
        <label className="fr-label">Une {g.genre === "courbe" ? "étape" : seule ? "part" : "barre"} par
          <select className="fr-select" value={g.cat} onChange={(e) => regler({ cat: Number(e.target.value), series: g.series.filter((x) => x.c !== Number(e.target.value)) })}>
            {cols.map((x) => <option key={x.c} value={x.c}>{x.nom}{x.differentes < x.nombres + x.textes ? ` (${x.differentes} différents)` : ""}</option>)}
            <option value={-1}>Ligne de la feuille</option>
          </select>
        </label>
        <label className="fr-label">Lignes qui portent le même nom
          <select className="fr-select" value={g.grouper ?? ""} onChange={(e) => { const v = (e.target.value || undefined) as Graphique["grouper"]; regler({ grouper: v, ...(v !== "nombre" && !g.series.length && chiffres[0] ? { series: [{ c: chiffres[0].c, t: 0 }] } : {}) }); }}>
            <option value="">Les montrer une par une</option>
            <option value="somme">Les additionner</option>
            <option value="moyenne">En faire la moyenne</option>
            <option value="nombre">Les compter</option>
          </select>
        </label>
        {!compte && (
          <div className="volet-graphique__valeurs" role="group" aria-label="Valeurs">
            <p className="fr-label">Valeurs</p>
            {chiffres.map((x) => {
              const y = g.series.find((z) => z.c === x.c);
              return <label key={x.c}><input type={seule ? "radio" : "checkbox"} name="graphique-valeur" checked={Boolean(y)} disabled={!y && !seule && g.series.length >= SERIES_GRAPHIQUE} onChange={(e) => cocher(x.c, e.target.checked)} />{y && !seule && <i style={{ background: teinte(y.t) }} />}<span>{x.nom}</span></label>;
            })}
            {!chiffres.length && <p className="volet-forme__ou">Aucune colonne de nombres ici : choisissez « Les compter ».</p>}
          </div>
        )}
        {ecart && <p className="volet-albert__prudence volet-forme__ou"><span className="fr-icon-warning-line fr-icon--sm" aria-hidden="true" /> Ces valeurs n'ont pas le même ordre de grandeur. Deux graphiques se liront mieux.</p>}
        {g.genre !== "courbe" && (
          <label className="fr-label">Ordre
            <select className="fr-select" value={g.tri ?? ""} onChange={(e) => regler({ tri: (e.target.value || undefined) as Graphique["tri"] })}>
              <option value="">Celui de la feuille</option>
              <option value="desc">Du plus grand au plus petit</option>
              <option value="asc">Du plus petit au plus grand</option>
            </select>
          </label>
        )}
        {!seule && <div className="volet-graphique__valeurs">
          <label><input type="checkbox" checked={Boolean(g.valeurs)} onChange={(e) => regler({ valeurs: e.target.checked || undefined })} /><span>Écrire les nombres</span></label>
          {g.genre !== "courbe" && d.series.length > 1 && <label><input type="checkbox" checked={Boolean(g.empile)} onChange={(e) => regler({ empile: e.target.checked || undefined })} /><span>Empiler</span></label>}
        </div>}
      </fieldset>
      <div className="volet-graphique__pied">
        <button type="button" className="fr-btn fr-btn--sm fr-btn--secondary fr-icon-clipboard-line fr-btn--icon-left" onClick={() => void copier(s, g)}>Copier l'image</button>
        {!s.lectureSeule && <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline fr-icon-delete-bin-line fr-btn--icon-left" onClick={() => { s.retirerGraphique(g.id); prise.current?.focus(); }}>Supprimer</button>}
      </div>
    </VoletTableur>
  );
}
