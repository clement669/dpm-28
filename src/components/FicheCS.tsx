/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §FICHES — Version 0.38.0 (lot 22) : les fiches de la carte scolaire, en PDF.
 *
 * Une fiche d'une page ou deux, pour le département, une circonscription ou une école : les
 * chiffres clés, la courbe dans le temps prolongée par la projection, le détail utile (niveaux pour
 * une école, écoles d'une circonscription, circonscriptions du département). Elle ne dépend pas
 * des filtres de la page.
 *
 * La fiche est composée à l'écran, à la largeur d'une page A4 et toujours en clair (thème sombre ou
 * non) ; le PDF est fait à partir d'elle par l'export des écrits (§ECRITS-PDF) : vrai texte,
 * polices intégrées. Les courbes, dessinées en SVG, y passent en images nettes (300 points par
 * pouce). La mention de diffusion (« Document de travail — diffusion restreinte » par défaut) se
 * règle dans les réglages de la page ; vide, elle disparaît.
 */
import { useMemo, useRef, useState } from "react";
import { useMagasin } from "../donnees/magasin";
import type { EcoleCS, ReglagesCS } from "../lib/carteScolaire";
import { totaux } from "../lib/carteScolaire";
import { College, totalCollege } from "../lib/colleges";
import { LIBELLES_NIVEAUX, NIVEAUX_HISTORIQUE, pourcentage } from "../lib/historique";
import { biaisMoyen, edDe, elevesDe, Etat, etatDepuisAnnee, LigneProj, lignesProjection, Mesures } from "../lib/projections";
import type { Prevision } from "../lib/previsions";
import { seuilDe, texteDiagnostic } from "../lib/seuils";
import { CourbeProjection } from "./CourbeProjection";
import { courbeEnsemble, courbeLigne, OptionsProjection } from "./ProjectionsCS";
import { Fenetre } from "./Fenetre";
import type { ProjectionsColleges } from "./CollegesCS";
import type { useProjections } from "./ProjectionsCS";

type Projections = ReturnType<typeof useProjections>;
export type CibleFiche = { type: "departement" } | { type: "circonscription"; nom: string } | { type: "ecole"; uai: string };


const nf = (n: number | null | undefined, d = 0) => (n === null || n === undefined ? "—" : n.toLocaleString("fr-FR", { maximumFractionDigits: d }));
const signe = (n: number, d = 0) => (n === 0 ? "=" : `${n > 0 ? "+" : "−"}${nf(Math.abs(n), d)}`);
const aujourdhui = () => new Date().toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });

interface Donnees {
  ecoles: EcoleCS[];
  ecolesHisto: EcoleCS[];
  lignes: LigneProj[];
  completes: number[];
  pr: Projections;
  options: OptionsProjection;
  reglages: ReglagesCS;
  previsions: Prevision[];
  colleges: College[];
  pc: ProjectionsColleges;
}

// ---------------------------------------------------------------------------
// Les morceaux d'une fiche

function EnTete({ titre, sousTitre, mention }: { titre: string; sousTitre: string; mention: string }) {
  return (
    <header className="fiche-cs__tete">
      <div className="fiche-cs__institution">
        <span>Direction des services départementaux</span>
        <span>de l'Éducation nationale d'Eure-et-Loir</span>
        <span className="fiche-cs__division">Division de la prospective et des moyens</span>
      </div>
      <div className="fiche-cs__date">
        <span>{aujourdhui()}</span>
        {mention && <span className="fiche-cs__mention">{mention}</span>}
      </div>
      <h1 className="fiche-cs__titre">{titre}</h1>
      <p className="fiche-cs__sous-titre">{sousTitre}</p>
    </header>
  );
}

function Chiffre({ titre, valeur, detail }: { titre: string; valeur: string; detail?: string }) {
  return (
    <div className="fiche-cs__chiffre">
      <span className="fiche-cs__chiffre-titre">{titre}</span>
      <span className="fiche-cs__chiffre-valeur">{valeur}</span>
      {detail && <span className="fiche-cs__chiffre-detail">{detail}</span>}
    </div>
  );
}

function Pied({ pr }: { pr: Projections }) {
  const c = pr.controles[0];
  return (
    <footer className="fiche-cs__pied">
      Sources : effectifs publiés par le ministère (data.education.gouv.fr), depuis 2009 ; constats et prévisions importés dans Pilotage DPM.
      Projection : glissement des cohortes avec les taux de passage de chaque école lissés sur trois ans
      {c ? ` ; vérifiée sur ${c.an}, ± ${nf(c.erreurMoyenne)} élèves par école, ${nf(Math.abs(c.biais * 100), 1)} % ${c.biais < 0 ? "trop bas" : "trop haut"} sur le total` : ""}.
      Élèves par classe : sans les élèves d'ULIS ni d'UEMA, sur les classes ordinaires.
    </footer>
  );
}

/** Les chiffres d'un ensemble d'écoles : rentrée de référence, évolution sur trois ans, projection. */
function chiffresEnsemble(d: Donnees, ecolesHisto: EcoleCS[], lignes: LigneProj[]) {
  const ref = d.completes[d.completes.length - 1];
  const t = totaux(ecolesHisto, ref);
  const t3 = totaux(ecolesHisto, ref - 3);
  const projete = lignes.reduce((s, l) => s + l.projete, 0);
  const classes = lignes.reduce((s, l) => s + (l.divisions ?? 0), 0);
  const ordinaires = lignes.reduce((s, l) => s + l.ordinaires, 0);
  const depart = lignes.reduce((s, l) => s + l.depart, 0);
  return { ref, t, t3, projete, depart, classes, ed: classes ? ordinaires / classes : null, mesures: lignes.reduce((s, l) => s + l.mesure, 0) };
}

function FicheEnsemble({ d, titre, sousTitre, mention, ecolesHisto, lignes, detail }: { d: Donnees; titre: string; sousTitre: string; mention: string; ecolesHisto: EcoleCS[]; lignes: LigneProj[]; detail: "circonscriptions" | "ecoles" }) {
  const c = chiffresEnsemble(d, ecolesHisto, lignes);
  const biais = biaisMoyen(d.pr.controles);
  const courbe = courbeEnsemble(lignes, d.completes, d.pr, d.options, biais, ecolesHisto);
  const signales = lignes.filter((l) => l.diag);
  // Le détail : une ligne par circonscription (département) ou par école (circonscription).
  const groupes =
    detail === "circonscriptions"
      ? [...new Set(ecolesHisto.map((e) => e.circonscription).filter(Boolean))].sort((a, b) => a.localeCompare(b, "fr")).map((nom) => ({
          nom,
          histo: ecolesHisto.filter((e) => e.circonscription === nom),
          lignes: lignes.filter((l) => l.ecoles[0].circonscription === nom),
        }))
      : lignes
          .slice()
          .sort((a, b) => a.commune.localeCompare(b.commune, "fr") || a.nom.localeCompare(b.nom, "fr"))
          .map((l) => ({ nom: l.nom, histo: l.ecoles, lignes: [l] }));
  return (
    <article className="fiche-cs">
      <EnTete titre={titre} sousTitre={sousTitre} mention={mention} />
      <section className="fiche-cs__chiffres">
        <Chiffre titre={`Élèves, rentrée ${c.ref}`} valeur={nf(c.t.eleves)} detail={c.t3.eleves ? `${pourcentage((c.t.eleves - c.t3.eleves) / c.t3.eleves)} sur 3 ans (${signe(c.t.eleves - c.t3.eleves)})` : undefined} />
        <Chiffre titre={`Classes, rentrée ${c.ref}`} valeur={nf(c.t.divisions)} detail={`${signe(c.t.divisions - c.t3.divisions)} sur 3 ans`} />
        <Chiffre titre="Élèves par classe" valeur={nf(c.t.ed, 1)} detail={c.t3.ed !== null && c.t.ed !== null ? `${signe(Math.round((c.t.ed - c.t3.ed) * 10) / 10, 1)} sur 3 ans` : undefined} />
        <Chiffre titre={`Élèves projetés en ${d.pr.cible}`} valeur={nf(c.projete)} detail={`${signe(c.projete - c.depart)} par rapport à la dernière rentrée connue`} />
        <Chiffre titre={`Classes en ${d.pr.cible}`} valeur={nf(c.classes)} detail={c.mesures ? `dont ${signe(c.mesures)} de mesures simulées · ${nf(c.ed, 1)} élèves par classe` : `${nf(c.ed, 1)} élèves par classe`} />
        <Chiffre titre="Écoles" valeur={nf(c.t.ecoles)} detail={signales.length ? `${signales.length} à un seuil d'ouverture ou de fermeture` : undefined} />
      </section>
      <section className="fiche-cs__bloc">
        <h2 className="fiche-cs__h2">Élèves depuis {d.completes[0]}, projetés jusqu'à {d.pr.cible}</h2>
        <CourbeProjection titre={`Élèves : ${titre}`} unite="élèves" points={courbe} hauteur={170} largeur={700} />
        <p className="fiche-cs__legende">Trait plein : rentrées publiées ; pointillés : projection{d.options.fourchette ? ", avec sa fourchette en bande claire" : ""}.</p>
      </section>
      <section className="fiche-cs__bloc">
        <h2 className="fiche-cs__h2">{detail === "circonscriptions" ? "Par circonscription" : "Par école"}</h2>
        <table className="fiche-cs__table">
          <thead>
            <tr>
              <th scope="col">{detail === "circonscriptions" ? "Circonscription" : "École"}</th>
              <th scope="col">Élèves {c.ref}</th>
              <th scope="col">Sur 3 ans</th>
              <th scope="col">Projection {d.pr.cible}</th>
              <th scope="col">Classes</th>
              <th scope="col">E/D</th>
              {detail === "ecoles" && <th scope="col">Seuil</th>}
            </tr>
          </thead>
          <tbody>
            {groupes.map((g) => {
              const x = chiffresEnsemble(d, g.histo, g.lignes);
              const l = g.lignes[0];
              return (
                <tr key={g.nom}>
                  <th scope="row">
                    {g.nom}
                    {detail === "ecoles" && l && <span className="fiche-cs__commune">{l.commune}</span>}
                  </th>
                  <td>{nf(x.t.eleves)}</td>
                  <td>{x.t3.eleves ? pourcentage((x.t.eleves - x.t3.eleves) / x.t3.eleves) : "—"}</td>
                  <td>{nf(x.projete)}</td>
                  <td>{nf(x.classes)}{x.mesures ? ` (${signe(x.mesures)})` : ""}</td>
                  <td>{nf(x.ed, 1)}</td>
                  {detail === "ecoles" && <td>{l?.diag ? texteDiagnostic(l.diag).court : ""}</td>}
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>
      {detail === "circonscriptions" && d.colleges.length > 0 && <BlocColleges d={d} />}
      <Pied pr={d.pr} />
    </article>
  );
}

function BlocColleges({ d }: { d: Donnees }) {
  const base = Math.max(...d.colleges.map((c) => c.serie[c.serie.length - 1]?.an ?? 0));
  const t = d.colleges.reduce((s, c) => s + (c.serie.length ? totalCollege(c.serie[c.serie.length - 1]) : 0), 0);
  const p = d.colleges.reduce((s, c) => s + (d.pc.projections.get(c.uai)?.annees.get(d.pr.cible) ? totalCollege(d.pc.projections.get(c.uai)!.annees.get(d.pr.cible)!) : 0), 0);
  const six = d.colleges.reduce((s, c) => s + (d.pc.projections.get(c.uai)?.annees.get(d.pr.cible)?.niveaux.n6 ?? 0), 0);
  return (
    <section className="fiche-cs__bloc fiche-cs__chiffres">
      <Chiffre titre={`Collégiens, rentrée ${base}`} valeur={nf(t)} detail={`${d.colleges.length} collèges`} />
      <Chiffre titre={`Collégiens projetés en ${d.pr.cible}`} valeur={nf(p)} detail={`${signe(p - t)} par rapport à ${base}`} />
      <Chiffre titre={`Élèves de 6e en ${d.pr.cible}`} valeur={nf(six)} detail="d'après les CM2 des secteurs" />
    </section>
  );
}

function FicheEcole({ d, e, l, mention }: { d: Donnees; e: EcoleCS; l: LigneProj | undefined; mention: string }) {
  const ref = d.completes[d.completes.length - 1];
  const a = e.serie.find((x) => x.an === ref) ?? e.serie[e.serie.length - 1];
  const a3 = e.serie.find((x) => x.an === (a?.an ?? ref) - 3);
  const prev = d.previsions.find((p) => p.uai === e.uai && p.rentree === d.pr.cible);
  const biais = biaisMoyen(d.pr.controles);
  const s = l ? seuilDe(d.reglages.seuils, l.type, l.ep) : null;
  // Les trois rentrées connues d'avant la dernière, puis la dernière et les rentrées projetées.
  const rangees = new Map<number, Etat>();
  if (l) {
    for (const x of e.serie.filter((x) => x.an < l.base).slice(-3)) {
      const et = etatDepuisAnnee(x);
      if (et) rangees.set(x.an, et);
    }
    for (const [an, x] of l.annees) rangees.set(an, x);
  }
  const ans = [...rangees.keys()].sort((x, y) => x - y).slice(-7);
  const niveaux = NIVEAUX_HISTORIQUE.filter((n) => ans.some((an) => (rangees.get(an)!.niveaux[n] ?? 0) > 0));
  return (
    <article className="fiche-cs">
      <EnTete titre={e.nom} sousTitre={[e.commune, `UAI ${e.uai}`, e.circonscription, e.statut === "Privé" ? "privée" : "", e.ep, e.rpi ? `RPI ${e.rpi}` : ""].filter(Boolean).join(" · ")} mention={mention} />
      <section className="fiche-cs__chiffres">
        <Chiffre titre={`Élèves, rentrée ${a?.an ?? ref}`} valeur={nf(a?.eleves)} detail={a && a3 ? `${pourcentage((a.eleves - a3.eleves) / a3.eleves)} sur 3 ans (${signe(a.eleves - a3.eleves)})` : undefined} />
        <Chiffre titre="Classes" valeur={nf(a?.divisions)} detail={a && a.classes !== null && a.divisions !== null && a.classes > a.divisions ? `et ${a.classes - a.divisions} dispositif ULIS` : undefined} />
        <Chiffre titre="Élèves par classe" valeur={nf(a?.ed, 1)} />
        {l && <Chiffre titre={`Projection ${d.pr.cible}`} valeur={nf(l.projete)} detail={`± ${nf(l.marge)} · ${signe(l.projete - l.depart)} par rapport à ${l.baseTexte}`} />}
        {l && <Chiffre titre={`Classes en ${d.pr.cible}`} valeur={nf(l.divisions)} detail={`${nf(l.ed, 1)} élèves par classe${l.mesure ? ` (mesure simulée : ${signe(l.mesure)})` : ""}`} />}
        {prev && <Chiffre titre={`Prévision du directeur ${d.pr.cible}`} valeur={nf(prev.total)} detail={l ? `projection ${signe(l.projete - prev.total)}` : undefined} />}
      </section>
      {l?.diag && s && (
        <p className="fiche-cs__alerte">
          <strong>{texteDiagnostic(l.diag).court}</strong> — {texteDiagnostic(l.diag).long}
        </p>
      )}
      {l && (
        <section className="fiche-cs__bloc">
          <h2 className="fiche-cs__h2">Élèves dans le temps</h2>
          <CourbeProjection titre={`Élèves de ${e.nom}`} unite="élèves" points={courbeLigne(l, d.pr, d.options, biais)} hauteur={160} largeur={700} />
          <p className="fiche-cs__legende">Trait plein : rentrées connues (points creux : constat) ; pointillés : projection{d.options.fourchette ? ", avec sa fourchette en bande claire" : ""}.</p>
        </section>
      )}
      {l && (
        <section className="fiche-cs__bloc">
          <h2 className="fiche-cs__h2">Par niveau</h2>
          <table className="fiche-cs__table">
            <thead>
              <tr>
                <th scope="col">Rentrée</th>
                {niveaux.map((n) => <th key={n} scope="col">{LIBELLES_NIVEAUX[n]}</th>)}
                <th scope="col">ULIS</th>
                <th scope="col">Total</th>
                <th scope="col">Classes</th>
                <th scope="col">E/D</th>
              </tr>
            </thead>
            <tbody>
              {ans.map((an) => {
                const x = rangees.get(an)!;
                return (
                  <tr key={an} className={x.projete ? "fiche-cs__projete" : ""}>
                    <th scope="row">{an}{x.projete ? " (projetée)" : ""}</th>
                    {niveaux.map((n) => <td key={n}>{nf(x.niveaux[n])}</td>)}
                    <td>{nf(x.ulis + x.uema)}</td>
                    <td><strong>{nf(elevesDe(x))}</strong></td>
                    <td>{nf(x.divisions)}</td>
                    <td>{nf(edDe(x), 1)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {l.estime && <p className="fiche-cs__note">Maternelle estimée (sans constat) : son effectif est réparti également entre PS, MS et GS.</p>}
        </section>
      )}
      <Pied pr={d.pr} />
    </article>
  );
}

// ---------------------------------------------------------------------------
// Les courbes en images, pour le PDF

const PROPRIETES = ["fill", "fill-opacity", "stroke", "stroke-width", "stroke-dasharray", "stroke-linejoin", "stroke-linecap", "opacity", "font-size", "font-weight", "font-family"];

/** Un SVG de la page, avec ses styles calculés recopiés, en image (data URL). */
function svgEnImage(svg: SVGSVGElement): HTMLImageElement {
  const copie = svg.cloneNode(true) as SVGSVGElement;
  const sources = [svg, ...svg.querySelectorAll("*")];
  const cibles = [copie, ...copie.querySelectorAll("*")];
  sources.forEach((el, i) => {
    const s = getComputedStyle(el);
    const c = cibles[i] as SVGElement;
    c.removeAttribute("class");
    const style = PROPRIETES.map((p) => `${p}:${s.getPropertyValue(p)}`).join(";");
    c.setAttribute("style", style);
  });
  const r = svg.getBoundingClientRect();
  copie.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  copie.setAttribute("width", String(Math.round(r.width)));
  copie.setAttribute("height", String(Math.round(r.height)));
  const img = document.createElement("img");
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(copie))}`;
  img.width = Math.round(r.width);
  img.height = Math.round(r.height);
  img.alt = svg.getAttribute("aria-label") ?? "";
  img.style.display = "block";
  return img;
}

/** Le PDF de la fiche affichée. */
async function telecharger(fiche: HTMLElement, titre: string, auteur: string) {
  const copie = fiche.cloneNode(true) as HTMLElement;
  const originaux = [...fiche.querySelectorAll("svg")].filter((s) => s.getBoundingClientRect().width > 40);
  const copies = [...copie.querySelectorAll("svg")].filter((_, i) => fiche.querySelectorAll("svg")[i].getBoundingClientRect().width > 40);
  copies.forEach((s, i) => s.replaceWith(svgEnImage(originaux[i] as SVGSVGElement)));
  const { exporterPdf } = await import("../lib/exportPdf");
  const octets = await exporterPdf(copie, { titre, auteur, sujet: "Carte scolaire" });
  const url = URL.createObjectURL(new Blob([new Uint8Array(octets)], { type: "application/pdf" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `${titre.replace(/[\\/:*?"<>|]+/g, " ").replace(/\s+/g, " ").trim()}.pdf`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

// ---------------------------------------------------------------------------
// La fenêtre des fiches

export function FenetreFiches({ cibleInitiale, ecoles, ecolesHisto, completes, pr, options, reglages, previsions, mesures, colleges, pc, onFermer }: {
  cibleInitiale: CibleFiche;
  /** Toutes les écoles (sans les filtres de la page), et avec les écoles fermées. */
  ecoles: EcoleCS[];
  ecolesHisto: EcoleCS[];
  completes: number[];
  pr: Projections;
  options: OptionsProjection;
  reglages: ReglagesCS;
  previsions: Prevision[];
  mesures: Mesures;
  colleges: College[];
  pc: ProjectionsColleges;
  onFermer: () => void;
}) {
  const m = useMagasin();
  const [cible, setCible] = useState<CibleFiche>(cibleInitiale);
  const [recherche, setRecherche] = useState("");
  const [etat, setEtat] = useState("");
  const [envoi, setEnvoi] = useState(false);
  const page = useRef<HTMLDivElement>(null);
  const ouvertes = useMemo(() => ecoles.filter((e) => e.ouverte), [ecoles]);
  const lignes = useMemo(() => lignesProjection(ouvertes, pr, biaisMoyen(pr.controles), { corriger: options.corriger, rpi: false }, reglages, mesures), [ouvertes, pr, options.corriger, reglages, mesures]);
  const circonscriptions = useMemo(() => [...new Set(ouvertes.map((e) => e.circonscription).filter(Boolean))].sort((a, b) => a.localeCompare(b, "fr")), [ouvertes]);
  const mention = reglages.mention;
  const d: Donnees = { ecoles: ouvertes, ecolesHisto, lignes, completes, pr, options, reglages, previsions, colleges, pc };
  const ecoleChoisie = cible.type === "ecole" ? ecoles.find((e) => e.uai === cible.uai) : undefined;
  const titre = cible.type === "departement" ? "Le département d'Eure-et-Loir" : cible.type === "circonscription" ? `Circonscription ${cible.nom}` : ecoleChoisie?.nom ?? "École";
  const trouvees = recherche.trim()
    ? ouvertes.filter((e) => `${e.nom} ${e.commune} ${e.uai}`.toLocaleLowerCase("fr").normalize("NFD").replace(/\p{M}/gu, "").includes(recherche.trim().toLocaleLowerCase("fr").normalize("NFD").replace(/\p{M}/gu, ""))).slice(0, 8)
    : [];

  const exporter = async () => {
    const fiche = page.current?.querySelector<HTMLElement>(".fiche-cs");
    if (!fiche) return;
    setEnvoi(true);
    setEtat("");
    try {
      await telecharger(fiche, `Fiche carte scolaire - ${titre}`, m.session.nom || m.session.email);
      setEtat("Le PDF est téléchargé.");
    } catch (x) {
      setEtat(`Le PDF n'a pas pu être fait : ${x instanceof Error ? x.message : String(x)}.`);
    } finally {
      setEnvoi(false);
    }
  };

  return (
    <Fenetre titre="Fiches de la carte scolaire" onFermer={onFermer} large>
      <div className="fiches-choix">
        <div className="cs-barre__periode" role="group" aria-label="Fiche de">
          <button type="button" aria-pressed={cible.type === "departement"} onClick={() => setCible({ type: "departement" })}>Département</button>
          <button type="button" aria-pressed={cible.type === "circonscription"} onClick={() => setCible({ type: "circonscription", nom: cible.type === "circonscription" ? cible.nom : circonscriptions[0] ?? "" })} disabled={!circonscriptions.length}>Circonscription</button>
          <button type="button" aria-pressed={cible.type === "ecole"} onClick={() => setCible({ type: "ecole", uai: cible.type === "ecole" ? cible.uai : "" })}>École</button>
        </div>
        {cible.type === "circonscription" && (
          <select className="fr-select fiches-choix__liste" aria-label="Circonscription" value={cible.nom} onChange={(e) => setCible({ type: "circonscription", nom: e.target.value })}>
            {circonscriptions.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        )}
        {cible.type === "ecole" && (
          <div className="courbes__ajout">
            <input className="fr-input" type="search" placeholder={ecoleChoisie ? ecoleChoisie.nom : "Chercher une école (nom, commune ou UAI)"} aria-label="Chercher une école" value={recherche} onChange={(e) => setRecherche(e.target.value)} />
            {trouvees.length > 0 && (
              <ul className="courbes__suggestions" role="listbox">
                {trouvees.map((e) => (
                  <li key={e.uai}>
                    <button type="button" onClick={() => {
                      setCible({ type: "ecole", uai: e.uai });
                      setRecherche("");
                    }}>
                      {e.nom} <span className="texte-discret">{e.commune}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
        <button type="button" className="fr-btn fr-btn--icon-left fr-icon-download-line fiches-choix__pdf" disabled={envoi || (cible.type === "ecole" && !ecoleChoisie)} onClick={() => void exporter()}>
          {envoi ? "Fabrication du PDF…" : "Télécharger le PDF"}
        </button>
      </div>
      {etat && <p className="fr-text--sm" role="status">{etat}</p>}
      <p className="fr-text--xs texte-discret">
        La fiche ne dépend pas des filtres de la page ; elle reprend la rentrée projetée et les mesures simulées de l'onglet Projections. {mention ? `Mention : « ${mention} » (réglages de la page).` : "Sans mention de diffusion (réglages de la page)."}
      </p>
      <div className="fiches-apercu" ref={page}>
        {cible.type === "departement" && <FicheEnsemble d={d} titre="Le département d'Eure-et-Loir" sousTitre={`${ouvertes.length} écoles ouvertes · ${circonscriptions.length} circonscriptions`} mention={mention} ecolesHisto={ecolesHisto} lignes={lignes} detail="circonscriptions" />}
        {cible.type === "circonscription" && cible.nom && (
          <FicheEnsemble
            d={d}
            titre={`Circonscription ${cible.nom}`}
            sousTitre={`${ouvertes.filter((e) => e.circonscription === cible.nom).length} écoles ouvertes`}
            mention={mention}
            ecolesHisto={ecolesHisto.filter((e) => e.circonscription === cible.nom)}
            lignes={lignes.filter((l) => l.ecoles[0].circonscription === cible.nom)}
            detail="ecoles"
          />
        )}
        {cible.type === "ecole" && ecoleChoisie && <FicheEcole d={d} e={ecoleChoisie} l={lignes.find((l) => l.ecoles[0].uai === ecoleChoisie.uai)} mention={mention} />}
        {cible.type === "ecole" && !ecoleChoisie && <p className="etat-vide">Cherchez l'école dont vous voulez la fiche.</p>}
      </div>
    </Fenetre>
  );
}
