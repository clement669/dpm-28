/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §PRESENTATION — Version 0.38.1 (lot 22) : la carte scolaire à présenter.
 *
 * Le mode présentation montre, en grand et une à une, les vues clés de l'ensemble de la page
 * (filtres compris) : le titre, les chiffres clés, les élèves dans le temps, les classes du premier
 * degré, les circonscriptions, les écoles à un seuil, les collèges. Les flèches du clavier (ou les
 * boutons) passent d'une vue à l'autre ; Échap quitte.
 *
 * « Emporter pour présenter » enregistre un fichier HTML autonome : les mêmes diapositives, avec la
 * même feuille de style (§STYLE-PRESENTATION), les polices Marianne et les courbes dessinées, sans
 * aucun appel au réseau : il s'ouvre dans n'importe quel navigateur, hors ligne, sur un autre poste
 * (salle de réunion, ordinateur portable). Il ne contient que des chiffres agrégés et des noms
 * d'écoles publics, rien des dossiers ni de la messagerie.
 */
import { ReactNode, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import marianneRegulier from "@gouvfr/dsfr/dist/fonts/Marianne-Regular.woff2?url";
import marianneGras from "@gouvfr/dsfr/dist/fonts/Marianne-Bold.woff2?url";
import cssPresentation from "../styles/presentation.css?raw";
import "../styles/presentation.css";
import { useVerrouDefilement } from "../hooks/useVerrouDefilement";
import { EcoleCS, ReglagesCS, totaux } from "../lib/carteScolaire";
import { College, totalCollege } from "../lib/colleges";
import { couleurEvolution } from "../lib/evolutionCarte";
import { pourcentage } from "../lib/historique";
import { biaisMoyen, LigneProj } from "../lib/projections";
import { aDesSeuils, texteDiagnostic } from "../lib/seuils";
import { svgAutonome } from "../lib/svgStyles";
import { courbeColleges, ProjectionsColleges } from "./CollegesCS";
import { CourbeProjection } from "./CourbeProjection";
import { useZoom } from "./CurseurAnnees";
import { calculerEnveloppe } from "./EnveloppeCS";
import { courbeEnsemble, OptionsProjection, useProjections } from "./ProjectionsCS";

type Projections = ReturnType<typeof useProjections>;
const nf = (n: number | null | undefined, d = 0) => (n === null || n === undefined ? "—" : n.toLocaleString("fr-FR", { maximumFractionDigits: d }));
const signe = (n: number, d = 0) => (n === 0 ? "stable" : `${n > 0 ? "+" : "−"}${nf(Math.abs(n), d)}`);
const sens = (n: number) => (n > 0 ? "pres__hausse" : n < 0 ? "pres__baisse" : "");

interface Diapo {
  cle: string;
  titre: string;
  sousTitre?: string;
  contenu: ReactNode;
}

export function PresentationCS({ titreEnsemble, ecolesHisto, lignes, completes, pr, options, reglages, colleges, pc, avecColleges, onFermer }: {
  /** « Le département d'Eure-et-Loir », ou ce que montrent les filtres. */
  titreEnsemble: string;
  ecolesHisto: EcoleCS[];
  /** Les lignes projetées de l'ensemble (une par école, mesures comprises). */
  lignes: LigneProj[];
  completes: number[];
  pr: Projections;
  options: OptionsProjection;
  reglages: ReglagesCS;
  colleges: College[];
  pc: ProjectionsColleges;
  /** Les collèges ne concernent que le département entier (pas un ensemble filtré). */
  avecColleges: boolean;
  onFermer: () => void;
}) {
  useVerrouDefilement();
  // 0.42.0 : les courbes reprennent le zoom choisi dans l'outil (§ZOOM-ANNEES).
  const [zoom] = useZoom("projections");
  const [i, setI] = useState(0);
  const [etat, setEtat] = useState("");
  const racine = useRef<HTMLDivElement>(null);
  const scene = useRef<HTMLDivElement>(null);
  const [echelle, setEchelle] = useState(1);
  const debut = useRef<number | null>(null);
  const date = new Date().toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
  const ref = completes[completes.length - 1];
  const biais = biaisMoyen(pr.controles);

  const diapos: Diapo[] = useMemo(() => {
    const t = totaux(ecolesHisto, ref);
    const t3 = totaux(ecolesHisto, ref - 3);
    const projete = lignes.reduce((s, l) => s + l.projete, 0);
    const depart = lignes.reduce((s, l) => s + l.depart, 0);
    const marge = Math.round(projete * (pr.controles.length ? pr.controles.reduce((s, c) => s + Math.abs(c.biais), 0) / pr.controles.length : 0.02) * (pr.cible - pr.derniere));
    const env = calculerEnveloppe(ecolesHisto, completes, lignes, pr.cible, options.reserve);
    const r: Diapo[] = [
      {
        cle: "titre",
        titre: "",
        contenu: (
          <>
            <p className="pres__grand-titre">La carte scolaire</p>
            <p className="pres__grand-sous-titre">{titreEnsemble} · rentrée {pr.cible}</p>
            <div className="pres__filet" />
            <p className="pres__date">{date}</p>
          </>
        ),
      },
      {
        cle: "chiffres",
        titre: "Les chiffres clés",
        sousTitre: `Rentrée ${ref}, et son évolution sur trois ans`,
        contenu: (
          <div className="pres__chiffres">
            <Chiffre titre="Élèves" valeur={nf(t.eleves)} detail={<><span className={sens(t.eleves - t3.eleves)}>{t3.eleves ? pourcentage((t.eleves - t3.eleves) / t3.eleves) : ""}</span> sur 3 ans ({signe(t.eleves - t3.eleves)})</>} />
            <Chiffre titre="Classes" valeur={nf(t.divisions)} detail={<>{signe(t.divisions - t3.divisions)} sur 3 ans</>} />
            <Chiffre titre="Élèves par classe" valeur={nf(t.ed, 1)} detail={t.ed !== null && t3.ed !== null ? <>{signe(Math.round((t.ed - t3.ed) * 10) / 10, 1)} sur 3 ans</> : undefined} />
            <Chiffre titre={`Élèves projetés en ${pr.cible}`} valeur={nf(projete)} detail={<>± {nf(marge)} · <span className={sens(projete - depart)}>{signe(projete - depart)}</span> par rapport à la dernière rentrée connue</>} />
          </div>
        ),
      },
      {
        cle: "eleves",
        titre: "Les élèves dans le temps",
        sousTitre: `De ${Math.max(completes[0], zoom.debut ?? 0)} à ${ref}, puis la projection jusqu'à ${pr.cible}`,
        contenu: <CourbeProjection titre="Élèves dans le temps" unite="élèves" largeur={1150} hauteur={400} points={courbeEnsemble(lignes, completes, pr, options, biais, ecolesHisto)} fixe />,
      },
      {
        cle: "classes",
        titre: "Les classes du premier degré",
        sousTitre: "Maternelle et élémentaire, sans les dispositifs ULIS ou UEMA : l'ordre de grandeur des postes",
        contenu: (
          <div className="pres__courbe-cote">
            <CourbeProjection titre="Classes du premier degré" unite="classes" largeur={820} hauteur={380} points={env.points.map((p) => ({ an: p.an, valeur: p.classes, nature: p.nature }))} fixe />
            <div className="pres__chiffres">
              <Chiffre titre={`Rentrée ${ref}`} valeur={nf(t.divisions)} />
              <Chiffre titre={`Projection ${pr.cible}`} valeur={nf(env.projetees)} detail={<>{signe(env.projetees - env.connues)} · {nf(env.ed, 1)} élèves par classe</>} />
              {(env.mesures !== 0 || options.reserve !== 0) && <Chiffre titre="Mesures simulées" valeur={env.ouvertures - env.fermetures + options.reserve === 0 ? "0" : signe(env.ouvertures - env.fermetures + options.reserve)} detail={<>{env.ouvertures} ouverture{env.ouvertures > 1 ? "s" : ""}, {env.fermetures} fermeture{env.fermetures > 1 ? "s" : ""}{options.reserve ? `, ajustement ${signe(options.reserve)}` : ""}</>} />}
            </div>
          </div>
        ),
      },
    ];
    // Les circonscriptions : leur évolution sur trois ans, en barres.
    const circos = [...new Set(ecolesHisto.map((e) => e.circonscription).filter(Boolean))].sort((a, b) => a.localeCompare(b, "fr"));
    if (circos.length > 1) {
      const lignesC = circos.map((c) => {
        const es = ecolesHisto.filter((e) => e.circonscription === c);
        const a = totaux(es, ref);
        const b = totaux(es, ref - 3);
        return { c, eleves: a.eleves, taux: b.eleves ? (a.eleves - b.eleves) / b.eleves : 0 };
      });
      const max = Math.max(0.05, ...lignesC.map((x) => Math.abs(x.taux)));
      r.push({
        cle: "circonscriptions",
        titre: "Les circonscriptions",
        sousTitre: `Élèves en ${ref}, et leur évolution depuis ${ref - 3}`,
        contenu: (
          <>
            <ul className="pres__barres">
              {lignesC.slice(0, 14).map((x) => (
                <li key={x.c} className="pres__barre">
                  <span className="pres__barre-nom">{x.c}</span>
                  <span className="pres__barre-eleves">{nf(x.eleves)}</span>
                  <span className="pres__barre-axe">
                    <span className="pres__barre-trait" style={{ left: x.taux < 0 ? `${50 - (Math.abs(x.taux) / max) * 50}%` : "50%", width: `${(Math.abs(x.taux) / max) * 50}%`, background: couleurEvolution(Math.sign(x.taux), 1) }} />
                  </span>
                  <span className="pres__barre-valeur">{pourcentage(x.taux)}</span>
                </li>
              ))}
            </ul>
            {lignesC.length > 14 && <p className="pres__note">Et {lignesC.length - 14} autres circonscriptions.</p>}
          </>
        ),
      });
    }
    // Les écoles à un seuil.
    const signales = lignes.filter((l) => l.diag);
    if (aDesSeuils(reglages.seuils) && signales.length) {
      const liste = (sig: string[]) => signales.filter((l) => sig.includes(l.diag!.signal)).sort((a, b) => b.diag!.eleves - a.diag!.eleves);
      const ouv = liste(["ouverture", "procheOuverture"]);
      const fer = liste(["fermeture", "procheFermeture"]);
      r.push({
        cle: "seuils",
        titre: "Les écoles à un seuil",
        sousTitre: `Rentrée ${pr.cible}, d'après la projection et les seuils saisis`,
        contenu: (
          <div className="pres__colonnes">
            {[["Vers une ouverture", ouv], ["Vers une fermeture", fer]].map(([t, ls]) => (
              <div key={t as string} className="pres__colonne">
                <h3>{t as string} ({(ls as LigneProj[]).length})</h3>
                <ul className="pres__liste">
                  {(ls as LigneProj[]).slice(0, 10).map((l) => (
                    <li key={l.cle}>
                      <span>{l.nom} <span style={{ color: "#666" }}>· {l.commune}</span></span>
                      <span>{texteDiagnostic(l.diag!).court}</span>
                    </li>
                  ))}
                </ul>
                {(ls as LigneProj[]).length > 10 && <p className="pres__note">Et {(ls as LigneProj[]).length - 10} autres.</p>}
              </div>
            ))}
          </div>
        ),
      });
    }
    if (avecColleges && colleges.length) {
      const base = Math.max(...colleges.map((c) => c.serie[c.serie.length - 1]?.an ?? 0));
      const tc = colleges.reduce((s, c) => s + (c.serie.length ? totalCollege(c.serie[c.serie.length - 1]) : 0), 0);
      const pcib = colleges.reduce((s, c) => s + (pc.projections.get(c.uai)?.annees.get(pr.cible) ? totalCollege(pc.projections.get(c.uai)!.annees.get(pr.cible)!) : 0), 0);
      const six = colleges.reduce((s, c) => s + (pc.projections.get(c.uai)?.annees.get(pr.cible)?.niveaux.n6 ?? 0), 0);
      r.push({
        cle: "colleges",
        titre: "Les collèges",
        sousTitre: `Collégiens depuis ${colleges[0]?.serie[0]?.an ?? 2019}, et la projection jusqu'à ${pr.cible}`,
        contenu: (
          <div className="pres__courbe-cote">
            <CourbeProjection titre="Collégiens dans le temps" unite="élèves" largeur={820} hauteur={380} points={courbeColleges(colleges, pc, pr.cible)} fixe usage="colleges" />
            <div className="pres__chiffres">
              <Chiffre titre={`Collégiens ${base}`} valeur={nf(tc)} detail={<>{colleges.length} collèges</>} />
              <Chiffre titre={`Projection ${pr.cible}`} valeur={nf(pcib)} detail={<><span className={sens(pcib - tc)}>{signe(pcib - tc)}</span> par rapport à {base}</>} />
              <Chiffre titre={`Élèves de 6e ${pr.cible}`} valeur={nf(six)} detail={<>d'après les CM2 des secteurs</>} />
            </div>
          </div>
        ),
      });
    }
    return r;
  }, [ecolesHisto, lignes, completes, pr, options, reglages, colleges, pc, avecColleges, ref, biais, titreEnsemble, date, zoom]);

  const n = diapos.length;
  const aller = useCallback((k: number) => setI(Math.max(0, Math.min(n - 1, k))), [n]);
  useEffect(() => {
    const touche = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !document.fullscreenElement) onFermer();
      else if (["ArrowRight", "PageDown", " "].includes(e.key)) aller(i + 1);
      else if (["ArrowLeft", "PageUp"].includes(e.key)) aller(i - 1);
      else if (e.key === "Home") aller(0);
      else if (e.key === "End") aller(n - 1);
      else return;
      e.preventDefault();
    };
    document.addEventListener("keydown", touche);
    return () => document.removeEventListener("keydown", touche);
  }, [i, n, aller, onFermer]);
  // La diapositive (1280 × 720) remplit la scène.
  useLayoutEffect(() => {
    const el = scene.current;
    if (!el) return;
    const mesurer = () => setEchelle(Math.min(el.clientWidth / 1280, el.clientHeight / 720) * 0.96);
    mesurer();
    const o = new ResizeObserver(mesurer);
    o.observe(el);
    return () => o.disconnect();
  }, []);

  const pleinEcran = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await racine.current?.requestFullscreen();
    } catch {
      setEtat("Le plein écran n'est pas permis ici : utilisez « Emporter pour présenter » pour l'avoir.");
      window.setTimeout(() => setEtat(""), 5000);
    }
  };

  const emporter = async () => {
    setEtat("Préparation du fichier…");
    try {
      const html = await fichierAutonome(racine.current!, `Carte scolaire - rentrée ${pr.cible}`);
      const url = URL.createObjectURL(new Blob([html], { type: "text/html;charset=utf-8" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = `Carte scolaire - ${titreEnsemble.replace(/[\\/:*?"<>|]+/g, " ")} - rentrée ${pr.cible}.html`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
      setEtat("Fichier enregistré : ouvrez-le dans un navigateur, même sans réseau.");
    } catch (x) {
      setEtat(`Le fichier n'a pas pu être fait : ${x instanceof Error ? x.message : String(x)}.`);
    }
    window.setTimeout(() => setEtat(""), 6000);
  };

  return (
    <div className="pres" ref={racine} role="dialog" aria-modal="true" aria-label="Présentation de la carte scolaire">
      <div
        className="pres__scene"
        ref={scene}
        onTouchStart={(e) => (debut.current = e.touches[0].clientX)}
        onTouchEnd={(e) => {
          // Sur un téléphone ou une tablette : glisser vers la gauche ou la droite.
          const dx = e.changedTouches[0].clientX - (debut.current ?? e.changedTouches[0].clientX);
          if (Math.abs(dx) > 50) aller(i + (dx < 0 ? 1 : -1));
          debut.current = null;
        }}
      >
        <div className="pres__diapos" style={{ transform: `translate(-50%, -50%) scale(${echelle})` }}>
          {diapos.map((d, k) => (
            <section key={d.cle} className={`pres__diapo pres__diapo--${d.cle}${k === i ? " pres__diapo--active" : k < i ? " pres__diapo--avant" : ""}`} aria-hidden={k !== i} aria-label={d.titre || "La carte scolaire"}>
              <div className="pres__bandeau">
                <span className="pres__institution">
                  <span>Direction des services départementaux de l'Éducation nationale d'Eure-et-Loir</span>
                  <span>Division de la prospective et des moyens</span>
                </span>
                {reglages.mention && <span className="pres__mention">{reglages.mention}</span>}
              </div>
              {d.titre && <h2 className="pres__titre">{d.titre}</h2>}
              {d.sousTitre && <p className="pres__sous-titre">{d.sousTitre}</p>}
              <div className="pres__corps">{d.contenu}</div>
              <footer className="pres__pied">
                <span>Carte scolaire · {titreEnsemble} · {date}</span>
                <span>{k + 1} / {n}</span>
              </footer>
            </section>
          ))}
        </div>
      </div>
      <div className="pres__commandes">
        <button type="button" onClick={() => aller(i - 1)} disabled={i === 0} aria-label="Vue précédente">← Précédente</button>
        <span className="pres__compteur" aria-live="polite">{i + 1} / {n}</span>
        <button type="button" onClick={() => aller(i + 1)} disabled={i === n - 1} aria-label="Vue suivante">Suivante →</button>
        <span className="pres__points">
          {diapos.map((d, k) => <button key={d.cle} type="button" aria-label={`Aller à la vue ${k + 1} : ${d.titre || "titre"}`} aria-current={k === i} onClick={() => aller(k)} />)}
        </span>
        <span className="pres__espace">{etat}</span>
        <button type="button" onClick={() => void pleinEcran()}>Plein écran</button>
        <button type="button" onClick={() => void emporter()}>Emporter pour présenter</button>
        <button type="button" onClick={onFermer}>Quitter (Échap)</button>
      </div>
    </div>
  );
}

function Chiffre({ titre, valeur, detail }: { titre: string; valeur: string; detail?: ReactNode }) {
  return (
    <div className="pres__chiffre">
      <span className="pres__chiffre-titre">{titre}</span>
      <span className="pres__chiffre-valeur">{valeur}</span>
      {detail && <span className="pres__chiffre-detail">{detail}</span>}
    </div>
  );
}

// ---------------------------------------------------------------------------
// §PRESENTATION-AUTONOME — Le fichier « Emporter pour présenter ».

const enBase64 = async (url: string) => {
  const octets = new Uint8Array(await (await fetch(url)).arrayBuffer());
  let s = "";
  for (let k = 0; k < octets.length; k += 0x8000) s += String.fromCharCode(...octets.subarray(k, k + 0x8000));
  return btoa(s);
};
const echapper = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

/** Le script du fichier autonome : la même navigation que dans l'outil. */
const SCRIPT = `
(function () {
  var diapos = [].slice.call(document.querySelectorAll(".pres__diapo"));
  var points = [].slice.call(document.querySelectorAll(".pres__points button"));
  var compteur = document.querySelector(".pres__compteur");
  var prec = document.getElementById("prec"), suiv = document.getElementById("suiv");
  var i = 0;
  function montrer(k) {
    i = Math.max(0, Math.min(diapos.length - 1, k));
    diapos.forEach(function (d, j) {
      d.classList.toggle("pres__diapo--active", j === i);
      d.classList.toggle("pres__diapo--avant", j < i);
      d.setAttribute("aria-hidden", j === i ? "false" : "true");
    });
    points.forEach(function (p, j) { p.setAttribute("aria-current", j === i ? "true" : "false"); });
    compteur.textContent = (i + 1) + " / " + diapos.length;
    prec.disabled = i === 0;
    suiv.disabled = i === diapos.length - 1;
  }
  function echelle() {
    var s = document.querySelector(".pres__scene");
    var e = Math.min(s.clientWidth / 1280, s.clientHeight / 720) * 0.96;
    document.querySelector(".pres__diapos").style.transform = "translate(-50%, -50%) scale(" + e + ")";
  }
  prec.onclick = function () { montrer(i - 1); };
  suiv.onclick = function () { montrer(i + 1); };
  points.forEach(function (p, j) { p.onclick = function () { montrer(j); }; });
  document.getElementById("plein").onclick = function () {
    if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen();
  };
  document.addEventListener("keydown", function (e) {
    if (["ArrowRight", "PageDown", " "].indexOf(e.key) >= 0) montrer(i + 1);
    else if (["ArrowLeft", "PageUp"].indexOf(e.key) >= 0) montrer(i - 1);
    else if (e.key === "Home") montrer(0);
    else if (e.key === "End") montrer(diapos.length - 1);
    else if (e.key === "f" || e.key === "F") document.getElementById("plein").click();
    else return;
    e.preventDefault();
  });
  var scene = document.querySelector(".pres__scene"), x0 = null;
  scene.addEventListener("touchstart", function (e) { x0 = e.touches[0].clientX; });
  scene.addEventListener("touchend", function (e) {
    var dx = e.changedTouches[0].clientX - (x0 === null ? e.changedTouches[0].clientX : x0);
    if (Math.abs(dx) > 50) montrer(i + (dx < 0 ? 1 : -1));
    x0 = null;
  });
  window.addEventListener("resize", echelle);
  echelle();
  montrer(0);
})();
`;

/** Le fichier HTML autonome : les diapositives telles qu'à l'écran, la feuille de style, les polices, la navigation. */
async function fichierAutonome(racine: HTMLElement, titre: string): Promise<string> {
  const diapos = racine.querySelector<HTMLElement>(".pres__diapos")!;
  const copie = diapos.cloneNode(true) as HTMLElement;
  copie.removeAttribute("style");
  // Les courbes : leurs styles calculés en ligne, à leur taille de dessin (la diapositive fait 1280 × 720).
  const originaux = [...diapos.querySelectorAll("svg")];
  [...copie.querySelectorAll("svg")].forEach((s, k) => {
    const o = originaux[k] as SVGSVGElement;
    const vb = o.viewBox.baseVal;
    const autonome = svgAutonome(o, vb && vb.width ? { l: vb.width, h: vb.height } : undefined);
    autonome.removeAttribute("width");
    autonome.removeAttribute("height");
    autonome.setAttribute("style", `${autonome.getAttribute("style") ?? ""};display:block;width:100%;height:auto;overflow:visible`);
    s.replaceWith(autonome);
  });
  copie.querySelectorAll(".pres__diapo").forEach((d, k) => {
    d.classList.toggle("pres__diapo--active", k === 0);
    d.classList.remove("pres__diapo--avant");
  });
  const [regulier, gras] = await Promise.all([enBase64(marianneRegulier), enBase64(marianneGras)]);
  const points = [...copie.querySelectorAll(".pres__diapo")].map((d, k) => `<button type="button" aria-label="Aller à la vue ${k + 1}"></button>`).join("");
  return `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="generator" content="Pilotage DPM">
<title>${echapper(titre)}</title>
<style>
@font-face { font-family: Marianne; font-weight: 400; font-style: normal; src: url(data:font/woff2;base64,${regulier}) format("woff2"); }
@font-face { font-family: Marianne; font-weight: 700; font-style: normal; src: url(data:font/woff2;base64,${gras}) format("woff2"); }
html, body { margin: 0; height: 100%; background: #1e1e1e; }
${cssPresentation}
</style>
</head>
<body>
<div class="pres" role="application" aria-label="${echapper(titre)}">
<div class="pres__scene">${copie.outerHTML}</div>
<div class="pres__commandes">
<button type="button" id="prec">← Précédente</button>
<span class="pres__compteur" aria-live="polite"></span>
<button type="button" id="suiv">Suivante →</button>
<span class="pres__points">${points}</span>
<span class="pres__espace"></span>
<button type="button" id="plein">Plein écran (F)</button>
</div>
</div>
<script>${SCRIPT}</script>
</body>
</html>`;
}
