/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §BOITE-RETOUCHER — Version 0.100.0 : retoucher un PDF (§RETOUCHE-PDF). On clique sur un mot (Maj +
 * clic pour aller jusqu'à un autre, double-clic pour toute la ligne), ou on cherche le texte à
 * corriger ; on retape. L'aperçu montre aussitôt le résultat sur la page, dans une police proche, à
 * la même taille et dans la même encre. Une zone sans texte reconnu se trace à la main.
 */
import { CSSProperties, KeyboardEvent as EvenementClavier, PointerEvent as EvenementPointeur, useEffect, useMemo, useRef, useState } from "react";
import { depassement, idRetouche, ligneDe, MotRetouche, motsEntre, ordreDeLecture, Retouche, selection, Style } from "../lib/retouchePdf";
import type { PageLue } from "../technique/retouchePdf";
import { Avance, Depot, FichierChoisi, ProprietesOutil, Resultat, useTravail } from "./commun";

/** Les polices de l'écran qui ressemblent à celles du PDF (Helvetica, Times, Courier). */
const POLICES_ECRAN: Record<Style["famille"], string> = { sans: "Arial, 'Liberation Sans', Helvetica, sans-serif", serif: "'Times New Roman', 'Liberation Serif', Times, serif", mono: "'Courier New', 'Liberation Mono', Courier, monospace" };
const FAMILLES: { id: Style["famille"]; libelle: string }[] = [
  { id: "sans", libelle: "Sans empattement" },
  { id: "serif", libelle: "À empattements" },
  { id: "mono", libelle: "Machine à écrire" },
];

interface Brouillon {
  mots: MotRetouche[];
  zone: { x: number; y: number; l: number; h: number };
  tx: number;
  base: number;
  ancien: string;
  texte: string;
  taille: number;
  style: Style;
  encre: [number, number, number];
  fond: [number, number, number];
  /** La retouche qu'on modifie (sinon, une nouvelle). */
  id?: string;
}

let mesure: CanvasRenderingContext2D | null = null;
/** La largeur d'un texte, en points, dans la police de l'écran la plus proche. */
function largeurPt(texte: string, taille: number, s: Style): number {
  mesure ??= document.createElement("canvas").getContext("2d");
  if (!mesure) return 0;
  mesure.font = `${s.italique ? "italic " : ""}${s.gras ? "bold " : ""}100px ${POLICES_ECRAN[s.famille]}`;
  return (mesure.measureText(texte).width / 100) * taille;
}

export default function Retoucher({ fichiers }: ProprietesOutil) {
  const [fichier, setFichier] = useState<File | null>(fichiers[0] ?? null);
  const [octets, setOctets] = useState<Uint8Array | null>(null);
  const [page, setPage] = useState(1);
  const [lue, setLue] = useState<PageLue | null>(null);
  const [retouches, setRetouches] = useState<Retouche[]>([]);
  const [brouillon, setBrouillon] = useState<Brouillon | null>(null);
  const [ancre, setAncre] = useState<MotRetouche | null>(null);
  const [cherche, setCherche] = useState("");
  const [trace, setTrace] = useState<{ x: number; y: number; l: number; h: number } | null>(null);
  const [pourDeBon, setPourDeBon] = useState(true);
  const [sortie, setSortie] = useState<Uint8Array | null>(null);
  const lecture = useTravail();
  const ecriture = useTravail();
  const surface = useRef<HTMLDivElement>(null);
  const champ = useRef<HTMLInputElement>(null);
  const geste = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    setOctets(null);
    setRetouches([]);
    setBrouillon(null);
    setSortie(null);
    setPage(1);
    if (fichier) void fichier.arrayBuffer().then((b) => setOctets(new Uint8Array(b)));
  }, [fichier]);

  useEffect(() => {
    if (!octets) return;
    setLue(null);
    setBrouillon(null);
    void lecture.lancer(async (surAvance) => {
      const { lirePage } = await import("../technique/retouchePdf");
      setLue(await lirePage(octets, page, surAvance));
    });
  }, [octets, page]); // eslint-disable-line react-hooks/exhaustive-deps

  const image = useMemo(() => (lue ? lue.image.toDataURL("image/jpeg", 0.88) : ""), [lue]);

  // La recherche : les suites de mots d'une même ligne qui contiennent le texte cherché.
  const trouves = useMemo(() => {
    const q = cherche.trim().toLocaleLowerCase("fr");
    if (!lue || q.length < 2) return [] as MotRetouche[][];
    const vus = new Set<MotRetouche>();
    const r: MotRetouche[][] = [];
    for (const m of ordreDeLecture(lue.mots)) {
      if (vus.has(m)) continue;
      const ligne = ligneDe(lue.mots, m);
      ligne.forEach((x) => vus.add(x));
      let texte = "";
      const debuts = ligne.map((x) => {
        const d = texte.length;
        texte += (texte ? " " : "") + x.texte;
        return d + (d ? 1 : 0);
      });
      const bas = texte.toLocaleLowerCase("fr");
      for (let i = bas.indexOf(q); i >= 0; i = bas.indexOf(q, i + 1)) {
        const fin = i + q.length;
        r.push(ligne.filter((_, k) => debuts[k] < fin && debuts[k] + ligne[k].texte.length > i));
      }
    }
    return r;
  }, [cherche, lue]);

  async function choisir(mots: MotRetouche[]) {
    if (!lue || !mots.length) return;
    const s = selection(mots);
    // Un peu d'air autour des lettres (leurs bords adoucis), sans toucher les mots voisins.
    const zone = { x: s.x0 - 0.0015, y: s.y0 - 0.001, l: s.x1 - s.x0 + 0.003, h: s.y1 - s.y0 + 0.002 };
    const { couleursDe } = await import("../technique/retouchePdf");
    const c = await couleursDe(lue.image, zone);
    setBrouillon({ mots, zone, tx: s.x0, base: s.base, ancien: s.texte, texte: s.texte, taille: s.taille, style: s.style, encre: c.encre, fond: c.fond });
    setSortie(null);
    window.setTimeout(() => champ.current?.select(), 30);
  }

  async function choisirZone(z: { x: number; y: number; l: number; h: number }) {
    if (!lue) return;
    const { couleursDe } = await import("../technique/retouchePdf");
    const c = await couleursDe(lue.image, z);
    const taille = Math.max(6, Math.round(z.h * lue.hauteur * 0.75 * 2) / 2);
    setBrouillon({ mots: [], zone: z, tx: z.x + 0.002, base: z.y + z.h * 0.8, ancien: "", texte: "", taille, style: { famille: "sans", gras: false, italique: false }, encre: [0, 0, 0], fond: c.fond });
    setSortie(null);
    window.setTimeout(() => champ.current?.focus(), 30);
  }

  const position = (e: EvenementPointeur) => {
    const r = surface.current!.getBoundingClientRect();
    return { x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) };
  };
  const motSous = (p: { x: number; y: number }) => lue?.mots.find((m) => p.x >= m.x0 && p.x <= m.x1 && p.y >= m.y0 && p.y <= m.y1);
  const appui = (e: EvenementPointeur<HTMLDivElement>) => {
    const p = position(e);
    const m = motSous(p);
    if (m) {
      if (e.detail === 2) void choisir(ligneDe(lue!.mots, m));
      else if (e.shiftKey && ancre) void choisir(motsEntre(lue!.mots, ancre, m));
      else {
        setAncre(m);
        void choisir([m]);
      }
      return;
    }
    e.currentTarget.setPointerCapture(e.pointerId);
    geste.current = p;
    setTrace({ x: p.x, y: p.y, l: 0, h: 0 });
  };
  const glisse = (e: EvenementPointeur) => {
    const g = geste.current;
    if (!g) return;
    const p = position(e);
    setTrace({ x: Math.min(g.x, p.x), y: Math.min(g.y, p.y), l: Math.abs(p.x - g.x), h: Math.abs(p.y - g.y) });
  };
  const lache = () => {
    geste.current = null;
    if (trace && trace.l > 0.008 && trace.h > 0.004) void choisirZone(trace);
    setTrace(null);
  };

  function valider() {
    const b = brouillon;
    if (!b) return;
    const r: Retouche = { id: b.id ?? idRetouche(), page, tx: b.tx, x: b.zone.x, y: b.zone.y, l: b.zone.l, h: b.zone.h, base: b.base, ancien: b.ancien, texte: b.texte, taille: b.taille, style: b.style, encre: b.encre, fond: b.fond };
    setRetouches((l) => [...l.filter((x) => x.id !== r.id), r]);
    setBrouillon(null);
    setSortie(null);
  }
  const clavierChamp = (e: EvenementClavier) => {
    if (e.key === "Enter") {
      e.preventDefault();
      valider();
    } else if (e.key === "Escape") setBrouillon(null);
  };

  function enregistrer() {
    if (!octets || !retouches.length) return;
    void ecriture.lancer(async (surAvance) => {
      const { ecrireRetouches } = await import("../technique/retouchePdf");
      setSortie(await ecrireRetouches(octets, retouches, pourDeBon, surAvance));
    });
  }

  if (!fichier) return <Depot accepte={["pdf"]} onFichiers={(f) => setFichier(f[0])} />;
  const ici = retouches.filter((r) => r.page === page && r.id !== brouillon?.id);
  const ratio = lue ? lue.largeur / lue.hauteur : 0.707;
  // Le texte d'une retouche sur l'aperçu : taille en part de la largeur de la page (unités du conteneur).
  const styleTexte = (r: { tx: number; base: number; taille: number; style: Style; encre: number[] }): CSSProperties =>
    lue
      ? {
          left: `${r.tx * 100}%`,
          top: `${(r.base - (r.taille * 0.8) / lue.hauteur) * 100}%`,
          fontSize: `${(r.taille / lue.largeur) * 100}cqw`,
          fontFamily: POLICES_ECRAN[r.style.famille],
          fontWeight: r.style.gras ? 700 : 400,
          fontStyle: r.style.italique ? "italic" : "normal",
          color: `rgb(${r.encre.join(",")})`,
        }
      : {};
  const zoneStyle = (z: { x: number; y: number; l: number; h: number }, fond?: number[]): CSSProperties => ({ left: `${z.x * 100}%`, top: `${z.y * 100}%`, width: `${z.l * 100}%`, height: `${z.h * 100}%`, background: fond ? `rgb(${fond.join(",")})` : undefined });
  const ecart = brouillon && lue ? depassement(largeurPt(brouillon.texte, brouillon.taille, brouillon.style), largeurPt(brouillon.ancien || " ", brouillon.taille, brouillon.style) + (brouillon.ancien ? 0 : brouillon.zone.l * lue.largeur)) : 0;
  const choisis = new Set(brouillon?.mots ?? []);
  return (
    <>
      <FichierChoisi fichier={fichier} onChanger={() => setFichier(null)} details={lue && lue.total > 1 ? `${lue.total} pages` : undefined} />
      <div className="fr-notice fr-notice--info fr-mb-2w retoucher-avis">
        <div className="fr-container">
          <div className="fr-notice__body">
            <p className="fr-notice__title fr-text--sm">Pour vos propres documents ou une copie de travail : un document signé ou reçu ne se retouche pas.</p>
          </div>
        </div>
      </div>
      {lue && lue.total > 1 && (
        <div className="masquer-pages">
          <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary fr-icon-arrow-left-s-line" aria-label="Page précédente" disabled={page === 1} onClick={() => setPage(page - 1)} />
          <span>
            Page {page} sur {lue.total}
            {retouches.some((r) => r.page === page) ? ` · ${retouches.filter((r) => r.page === page).length} retouche${retouches.filter((r) => r.page === page).length > 1 ? "s" : ""}` : ""}
          </span>
          <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary fr-icon-arrow-right-s-line" aria-label="Page suivante" disabled={page === lue.total} onClick={() => setPage(page + 1)} />
        </div>
      )}
      {!lue && lecture.avance && <Avance {...lecture.avance} />}
      {lecture.erreur && <p className="fr-error-text">{lecture.erreur}</p>}
      {lue && (
        <div className="formulaire-atelier retoucher-atelier">
          <div>
            <div className="fr-input-group fr-mb-1w retoucher-cherche">
              <label className="fr-label fr-sr-only" htmlFor="retoucher-cherche">
                Chercher le texte à corriger
              </label>
              <input
                id="retoucher-cherche"
                className="fr-input"
                type="search"
                placeholder="Chercher le texte à corriger (une date, un nom…)"
                value={cherche}
                onChange={(e) => setCherche(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && trouves[0]) {
                    e.preventDefault();
                    void choisir(trouves[0]);
                  }
                }}
              />
              {cherche.trim().length >= 2 && (
                <p className="fr-hint-text fr-mt-1v" role="status">
                  {trouves.length ? `${trouves.length} endroit${trouves.length > 1 ? "s" : ""} sur cette page, encadré${trouves.length > 1 ? "s" : ""} en jaune : cliquez-en un (Entrée : le premier).` : "Introuvable sur cette page."}
                </p>
              )}
            </div>
            <p className="fr-text--xs texte-discret fr-mb-1w">
              {lue.mots.length
                ? `Cliquez sur un mot pour le corriger ; Maj + clic pour aller jusqu'à un autre ; double-clic pour toute la ligne.${lue.numerique ? "" : " Ce scan a été lu par la reconnaissance de texte."} Ailleurs, tracez une zone pour y écrire.`
                : "Aucun texte n'a été reconnu sur cette page : tracez la zone à recouvrir, puis tapez le nouveau texte."}
            </p>
            <div ref={surface} className="masquer-page formulaire-page retoucher-page" style={{ aspectRatio: String(ratio) }} onPointerDown={appui} onPointerMove={glisse} onPointerUp={lache} onPointerCancel={lache}>
              <img src={image} alt={`Page ${page}`} draggable={false} />
              {lue.mots.map((m, i) => (
                <span key={i} className={`retoucher-mot${choisis.has(m) ? " retoucher-mot--choisi" : ""}`} style={zoneStyle({ x: m.x0, y: m.y0, l: m.x1 - m.x0, h: m.y1 - m.y0 })} aria-hidden="true" />
              ))}
              {trouves.flat().map((m, i) => (
                <span key={`t${i}`} className="retoucher-mot retoucher-mot--trouve" style={zoneStyle({ x: m.x0, y: m.y0, l: m.x1 - m.x0, h: m.y1 - m.y0 })} aria-hidden="true" />
              ))}
              {ici.map((r) => (
                <span key={r.id} className="retoucher-apercu" aria-hidden="true">
                  <span className="retoucher-apercu__fond" style={zoneStyle(r, r.fond)} />
                  <span className="retoucher-apercu__texte" style={styleTexte(r)}>
                    {r.texte}
                  </span>
                </span>
              ))}
              {brouillon && (
                <span className="retoucher-apercu retoucher-apercu--brouillon" aria-hidden="true">
                  <span className="retoucher-apercu__fond" style={zoneStyle(brouillon.zone, brouillon.fond)} />
                  <span className="retoucher-apercu__texte" style={styleTexte(brouillon)}>
                    {brouillon.texte}
                  </span>
                </span>
              )}
              {trace && <span className="drapeau-cadre drapeau-cadre--trace" style={zoneStyle(trace)} />}
            </div>
          </div>
          <aside className="formulaire-reglages" aria-label="La retouche">
            {brouillon ? (
              <>
                {brouillon.ancien && (
                  <p className="fr-text--sm fr-mb-1w">
                    Avant : <span className="retoucher-ancien">« {brouillon.ancien} »</span>
                  </p>
                )}
                <div className="fr-input-group fr-mb-1w">
                  <label className="fr-label" htmlFor="retoucher-texte">
                    Nouveau texte
                  </label>
                  <input ref={champ} id="retoucher-texte" className="fr-input" value={brouillon.texte} onChange={(e) => setBrouillon({ ...brouillon, texte: e.target.value })} onKeyDown={clavierChamp} />
                  {ecart > 0 && <p className="fr-hint-text retoucher-depasse">Il dépasse l'ancien d'environ {ecart} mm : vérifiez qu'il ne touche pas le mot suivant.</p>}
                </div>
                <div className="retoucher-taille fr-mb-1w">
                  <span className="fr-text--sm">Taille</span>
                  <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary fr-icon-subtract-line" aria-label="Plus petit" onClick={() => setBrouillon({ ...brouillon, taille: Math.max(4, brouillon.taille - 0.5) })} />
                  <strong aria-live="polite">{String(brouillon.taille).replace(".", ",")} pt</strong>
                  <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary fr-icon-add-line" aria-label="Plus grand" onClick={() => setBrouillon({ ...brouillon, taille: Math.min(72, brouillon.taille + 0.5) })} />
                </div>
                <fieldset className="fr-fieldset fr-mb-1w">
                  <legend className="fr-fieldset__legend fr-text--sm fr-mb-1v">Police</legend>
                  <div className="formulaire-genres retoucher-polices">
                    {FAMILLES.map((f) => (
                      <button key={f.id} type="button" className={`formulaire-genre${brouillon.style.famille === f.id ? " formulaire-genre--choisi" : ""}`} style={{ fontFamily: POLICES_ECRAN[f.id] }} aria-pressed={brouillon.style.famille === f.id} onClick={() => setBrouillon({ ...brouillon, style: { ...brouillon.style, famille: f.id } })}>
                        {f.libelle}
                      </button>
                    ))}
                    <button type="button" className={`formulaire-genre${brouillon.style.gras ? " formulaire-genre--choisi" : ""}`} aria-pressed={brouillon.style.gras} onClick={() => setBrouillon({ ...brouillon, style: { ...brouillon.style, gras: !brouillon.style.gras } })}>
                      <strong>Gras</strong>
                    </button>
                    <button type="button" className={`formulaire-genre${brouillon.style.italique ? " formulaire-genre--choisi" : ""}`} aria-pressed={brouillon.style.italique} onClick={() => setBrouillon({ ...brouillon, style: { ...brouillon.style, italique: !brouillon.style.italique } })}>
                      <em>Italique</em>
                    </button>
                  </div>
                </fieldset>
                <p className="fr-hint-text fr-mb-2w">
                  <span className="retoucher-pastille" style={{ background: `rgb(${brouillon.encre.join(",")})` }} aria-hidden="true" /> Encre reprise de l'original ; le fond prend la couleur du papier.
                </p>
                <div className="formulaire-boutons">
                  <button type="button" className="fr-btn fr-btn--sm fr-icon-check-line fr-btn--icon-left" onClick={valider}>
                    Valider
                  </button>
                  <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary" onClick={() => setBrouillon(null)}>
                    Annuler
                  </button>
                </div>
              </>
            ) : (
              <p className="fr-text--sm">Choisissez sur la page le texte à corriger.</p>
            )}
            {retouches.length > 0 && (
              <>
                <h3 className="fr-text--sm fr-text--bold fr-mt-2w fr-mb-1v">
                  {retouches.length} retouche{retouches.length > 1 ? "s" : ""}
                </h3>
                <ul className="formulaire-liste">
                  {retouches.map((r) => (
                    <li key={r.id} className="retoucher-ligne">
                      <button
                        type="button"
                        className="formulaire-liste__champ"
                        onClick={() => {
                          setPage(r.page);
                          setBrouillon({ id: r.id, mots: [], zone: { x: r.x, y: r.y, l: r.l, h: r.h }, tx: r.tx, base: r.base, ancien: r.ancien, texte: r.texte, taille: r.taille, style: r.style, encre: r.encre, fond: r.fond });
                        }}
                      >
                        <span>
                          {lue.total > 1 && <span className="texte-discret">p. {r.page} · </span>}
                          {r.ancien ? <s>{r.ancien}</s> : <em>zone</em>} → {r.texte || <em>effacé</em>}
                        </span>
                      </button>
                      <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline fr-icon-delete-line" aria-label={`Retirer la retouche « ${r.texte} »`} onClick={() => setRetouches(retouches.filter((x) => x.id !== r.id))} />
                    </li>
                  ))}
                </ul>
              </>
            )}
          </aside>
        </div>
      )}
      {retouches.length > 0 && (
        <>
          <div className="fr-checkbox-group fr-mb-2w">
            <input type="checkbox" id="retoucher-pour-de-bon" checked={pourDeBon} onChange={(e) => { setPourDeBon(e.target.checked); setSortie(null); }} />
            <label className="fr-label" htmlFor="retoucher-pour-de-bon">
              Effacer l'ancien texte pour de bon
              <span className="fr-hint-text">
                {pourDeBon
                  ? "Les pages retouchées sont redessinées en image : l'ancien texte ne se retrouve plus, ni en copiant ni en cherchant. Le nouveau texte reste un vrai texte."
                  : "Le reste de la page reste intact, mais l'ancien texte est seulement caché : il se retrouve en copiant ou en cherchant."}
              </span>
            </label>
          </div>
          <div className="outil-actions">
            <button type="button" className="fr-btn fr-icon-edit-line fr-btn--icon-left" disabled={ecriture.occupe || Boolean(brouillon)} onClick={enregistrer} title={brouillon ? "Validez d'abord la retouche en cours" : undefined}>
              Enregistrer le PDF retouché
            </button>
          </div>
        </>
      )}
      {ecriture.avance && <Avance {...ecriture.avance} />}
      {ecriture.erreur && <p className="fr-error-text">{ecriture.erreur}</p>}
      {sortie && <Resultat octets={sortie} nom={fichier.name.replace(/\.pdf$/i, "") + " (retouché).pdf"} />}
    </>
  );
}
