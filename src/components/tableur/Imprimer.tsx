/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §TABLEUR-IMPRIMER — Version 0.113.0 : l'aperçu avant impression du tableur. Les pages montrées sont celles qui
 * sortiront : même découpage (§CLASSEUR-PAGES), mêmes cases dessinées (§GRILLE-CASES). La boîte d'impression du
 * navigateur, ou d'Edge dans le logiciel, permet aussi d'« imprimer » dans un fichier PDF.
 */
import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { Fenetre } from "../Fenetre";
import { echelleDe } from "../../lib/classeur/axes";
import { Conditionnel } from "../../lib/classeur/conditionnel";
import { Feuille } from "../../lib/classeur/modele";
import { Ajustement, decouper, lignesTitres, PageTableur, zoneImpression } from "../../lib/classeur/pages";
import { etendueDessinee, utile, valeurDe } from "../../lib/classeur/parcourir";
import { ecrirePlage, Plage } from "../../lib/classeur/refs";
import type { Session } from "../../lib/classeur/session";
import { Cases, Quadrillage } from "./Cases";
import { GraphiquesImprimes } from "./Graphique";
import { hauteursAuto, mesurer, policeCss } from "./mesure";

const MM = 96 / 25.4;
const MARGE = 10;
const PIED = 6;
const PAGES_MAX = 300;
const SANS_FILTRE: Plage[] = [];
type Quoi = "selection" | "feuille" | "classeur";

/** Ce qu'il y a à imprimer dans une feuille : la zone choisie dans Excel, sinon tout ce qui est rempli, texte qui dépasse compris. */
function zoneDe(s: Session, f: Feuille): Plage | null {
  const zone = zoneImpression(s.a.cl, f);
  if (zone) return zone;
  const p = etendueDessinee(f);
  if (!p) return null;
  const ec = echelleDe(f, "c", undefined, 1, f.rabats?.filter(s.estPlie));
  let c2 = p.c2;
  for (const [k, x] of f.cel) {
    const v = valeurDe(f, Math.floor(k / 16384), k % 16384);
    if (typeof v !== "string" || x.s?.renvoi || (x.s?.h && x.s.h !== "left")) continue;
    const bord = ec.debut(k % 16384) + mesurer(v, policeCss(x.s, s.a.cl.defaut)) + 6;
    while (bord > ec.debut(c2 + 1) && c2 < p.c2 + 12) c2++;
  }
  // Un graphique posé plus loin que les données s'imprime aussi.
  let l2 = p.l2;
  if (f.graphiques?.length) {
    const el = echelleDe(f, "l", hauteursAuto(f, s.a.cl.defaut));
    for (const g of f.graphiques) {
      l2 = Math.max(l2, el.a(el.debut(g.l) + g.dy + g.h));
      c2 = Math.max(c2, ec.a(ec.debut(g.c) + g.dx + g.w));
    }
  }
  return { ...p, l2, c2 };
}

interface Feuillet extends PageTableur {
  f: Feuille;
  echelle: number;
}

export function Imprimer({ s, titre, onFermer }: { s: Session; titre: string; onFermer: () => void }) {
  const [quoi, setQuoi] = useState<Quoi>(() => (s.plage.l1 !== s.plage.l2 || s.plage.c1 !== s.plage.c2) && !s.entier ? "selection" : "feuille");
  const i = s.f.impression;
  const [sens, setSens] = useState<"auto" | "portrait" | "paysage">(i?.page?.orientation === "landscape" ? "paysage" : i?.page?.orientation === "portrait" ? "portrait" : "auto");
  const [ajuster, setAjuster] = useState<Ajustement>("largeur");
  const [titres, setTitres] = useState(true);
  const [traits, setTraits] = useState(i?.options?.gridLines === "1");
  const [pied, setPied] = useState(true);
  const [enCours, setEnCours] = useState(false);

  const feuilles = useMemo(() => (quoi === "classeur" ? s.a.cl.feuilles.filter((f) => !f.etat) : [s.f]), [quoi, s]);
  const prepares = useMemo(() => feuilles.flatMap((f) => {
    const p = quoi === "selection" ? utile(f, s.plage) : zoneDe(s, f);
    if (!p) return [];
    const el = echelleDe(f, "l", hauteursAuto(f, s.a.cl.defaut));
    const ec = echelleDe(f, "c", undefined, 1, f.rabats?.filter(s.estPlie));
    return [{ f, p, el, ec, cond: f.mfc.length ? new Conditionnel(s.a.moteur, f) : null }];
  }), [feuilles, quoi, s]);
  /** « Au mieux » : paysage si la première feuille est plus large que haute, ou trop large pour rester lisible debout. */
  const paysage = sens === "paysage" || (sens === "auto" && prepares.length > 0 && (() => {
    const { p, ec } = prepares[0];
    return ec.debut(p.c2 + 1) - ec.debut(p.c1) > (210 - 2 * MARGE) * MM * 1.15;
  })());
  const [pw, ph] = paysage ? [297, 210] : [210, 297];
  const w = (pw - 2 * MARGE) * MM;
  const h = (ph - 2 * MARGE - (pied ? PIED : 0)) * MM;
  const pages = useMemo<Feuillet[]>(() => prepares.flatMap(({ f, p, el, ec }) => {
    const d = decouper({ el, ec, plage: p, w: w - 3, h: h - 3, ajuster, titres: titres ? lignesTitres(s.a.cl, f, p) : null, sautsLignes: f.impression?.sautsLignes, sautsColonnes: f.impression?.sautsColonnes });
    return d.pages.map((x) => ({ ...x, f, echelle: d.echelle }));
  }), [prepares, w, h, ajuster, titres, s]);
  const petite = Math.min(1, ...pages.map((x) => x.echelle));

  useEffect(() => {
    if (!enCours) return;
    const racine = document.documentElement;
    const fin = () => {
      racine.classList.remove("impression-tableur");
      setEnCours(false);
    };
    window.addEventListener("afterprint", fin, { once: true });
    racine.classList.add("impression-tableur");
    // Deux images : le temps que toutes les pages soient en place.
    requestAnimationFrame(() => requestAnimationFrame(() => window.print()));
    return () => {
      window.removeEventListener("afterprint", fin);
      racine.classList.remove("impression-tableur");
    };
  }, [enCours]);

  const page = (x: Feuillet, n: number) => {
    const { el, ec, cond } = prepares.find((y) => y.f === x.f)!;
    const bloc = (l1: number, l2: number, cle: string) => {
      const v = { l1, l2, c1: x.p.c1, c2: x.p.c2 };
      const [W, H] = [ec.debut(v.c2 + 1) - ec.debut(v.c1), el.debut(l2 + 1) - el.debut(l1)];
      return (
        <div key={cle} className="page-tableur__bloc" style={{ width: W + 1, height: H }}>
          <div className="page-tableur__cases" style={{ width: W + 1, height: H + 1 }}>
            <div style={{ position: "absolute", left: 1, top: 1 }}>
              {traits && <Quadrillage volet={v} el={el} ec={ec} />}
              <Cases f={x.f} defaut={s.a.cl.defaut} volet={v} el={el} ec={ec} zoom={1} cond={cond} filtres={SANS_FILTRE} version={s.version} />
              {cle === "c" && <GraphiquesImprimes f={x.f} el={el} ec={ec} l1={l1} c1={v.c1} />}
            </div>
          </div>
        </div>
      );
    };
    return (
      <div key={n} className="page-tableur" style={{ width: `${pw}mm`, height: `${ph}mm`, padding: `${MARGE}mm` }}>
        <div className="page-tableur__contenu" style={{ transform: `scale(${x.echelle})` }}>
          {x.titres && bloc(x.titres.l1, x.titres.l2, "t")}
          {bloc(x.p.l1, x.p.l2, "c")}
        </div>
        {pied && <p className="page-tableur__pied" style={{ left: `${MARGE}mm`, right: `${MARGE}mm`, bottom: `${MARGE - 3}mm` }}><span>{titre}{s.a.cl.feuilles.length > 1 ? ` · ${x.f.nom}` : ""}</span><span>{n + 1} / {pages.length}</span></p>}
      </div>
    );
  };
  const choix = <T extends string>(nom: string, valeur: T, poser: (v: T) => void, xs: [T, string][]) => (
    <label className="fr-label">{nom}<select className="fr-select" value={valeur} onChange={(e) => poser(e.target.value as T)}>{xs.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
  );
  const caseA = (id: string, nom: string, oui: boolean, poser: (v: boolean) => void) => (
    <div className="fr-checkbox-group fr-checkbox-group--sm"><input type="checkbox" id={id} checked={oui} onChange={(e) => poser(e.target.checked)} /><label className="fr-label" htmlFor={id}>{nom}</label></div>
  );
  const montrees = pages.slice(0, 8);
  const reduit = pages.length === 1 ? (paysage ? 0.66 : 0.58) : paysage ? 0.44 : 0.5;
  return (
    <Fenetre titre="Imprimer" onFermer={onFermer} large>
      <div className="imprimer-tableur">
        <div className="imprimer-tableur__reglages">
          {choix<Quoi>("Imprimer", quoi, setQuoi, [["selection", `La sélection (${s.entier ? s.ou : ecrirePlage(s.plage)})`], ["feuille", `La feuille « ${s.f.nom} »`], ...(s.a.cl.feuilles.filter((f) => !f.etat).length > 1 ? [["classeur", "Toutes les feuilles"] as [Quoi, string]] : [])])}
          {choix("Orientation", sens, setSens, [["auto", `Au mieux (${paysage ? "paysage" : "portrait"})`], ["portrait", "Portrait"], ["paysage", "Paysage"]])}
          {choix("Taille", ajuster, setAjuster, [["largeur", "Une page en largeur"], ["page", "Tout sur une page"], ["reelle", "Taille réelle"]])}
          {caseA("it-titres", "Répéter les titres sur chaque page", titres, setTitres)}
          {caseA("it-traits", "Imprimer le quadrillage", traits, setTraits)}
          {caseA("it-pied", "Titre et numéros de page", pied, setPied)}
          {petite < 0.5 && <p className="fr-hint-text">Le texte sera très petit ({Math.round(petite * 100)} % de sa taille). {paysage ? "Choisissez « Taille réelle » pour répartir les colonnes sur plusieurs pages." : "Essayez le paysage."}</p>}
          {pages.length > PAGES_MAX && <p className="fr-error-text">Plus de {PAGES_MAX} pages : imprimez une sélection, ou téléchargez le classeur en Excel.</p>}
          <button type="button" className="fr-btn fr-icon-printer-line fr-btn--icon-left" disabled={!pages.length || pages.length > PAGES_MAX || enCours} onClick={() => setEnCours(true)}>{enCours ? "Préparation…" : pages.length > 1 ? `Imprimer ${pages.length} pages` : "Imprimer"}</button>
          <p className="fr-hint-text">Pour un fichier PDF, choisissez « Enregistrer au format PDF » comme imprimante.</p>
        </div>
        <div className="imprimer-tableur__apercu" tabIndex={0} aria-label="Aperçu des pages">
          {montrees.map((x, n) => <div key={n} className="imprimer-tableur__page" style={{ width: `${pw * reduit}mm`, height: `${ph * reduit}mm` }}><div style={{ transform: `scale(${reduit})`, transformOrigin: "0 0" }}>{page(x, n)}</div></div>)}
          {pages.length > montrees.length && <p className="fr-hint-text">Et {pages.length - montrees.length} autre{pages.length - montrees.length > 1 ? "s" : ""} page{pages.length - montrees.length > 1 ? "s" : ""}.</p>}
          {!pages.length && <p>Il n'y a rien à imprimer ici : la feuille est vide.</p>}
        </div>
      </div>
      {enCours && createPortal(<div id="impression-tableur" aria-hidden="true"><style>{`@media print { @page { size: A4 ${paysage ? "landscape" : "portrait"}; margin: 0; } }`}</style>{pages.map(page)}</div>, document.body)}
    </Fenetre>
  );
}
