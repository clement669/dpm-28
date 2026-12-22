/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §BOITE-DRAPEAU — Version 0.98.0 : rendre ses couleurs au drapeau du bloc-marque d'un document
 * en noir et blanc (§DRAPEAU). L'outil cherche le drapeau sur chaque page et l'encadre ; on voit
 * aussitôt, en grand, l'avant et l'après. Si le cadre tombe à côté, on le glisse, on tire son coin,
 * ou on le trace soi-même ; « Pas de drapeau ici » laisse une page telle quelle.
 */
import { KeyboardEvent as EvenementClavier, PointerEvent as EvenementPointeur, useEffect, useMemo, useRef, useState } from "react";
import type { CadreDrapeau } from "../lib/drapeau";
import type { PageAnalysee } from "../technique/drapeau";
import { Avance, Depot, FichierChoisi, ProprietesOutil, Resultat, useTravail } from "./commun";

type Geste = { mode: "deplacer" | "agrandir" | "tracer"; x: number; y: number; cadre?: CadreDrapeau };

/** Le drapeau et ses abords, agrandis (avant, après) : on juge la teinte de près. */
function zoom(toile: HTMLCanvasElement, cadre: CadreDrapeau, teinter: (c: HTMLCanvasElement, k: CadreDrapeau) => HTMLCanvasElement) {
  const marge = 0.35;
  const x = Math.max(0, Math.floor((cadre.x - cadre.l * marge) * toile.width));
  const y = Math.max(0, Math.floor((cadre.y - cadre.h * marge) * toile.height));
  const l = Math.min(toile.width - x, Math.ceil(cadre.l * (1 + 2 * marge) * toile.width));
  const h = Math.min(toile.height - y, Math.ceil(cadre.h * (1 + 2 * marge) * toile.height));
  const avant = document.createElement("canvas");
  avant.width = l;
  avant.height = h;
  avant.getContext("2d")!.drawImage(toile, x, y, l, h, 0, 0, l, h);
  const apres = teinter(avant, { x: (cadre.x * toile.width - x) / l, y: (cadre.y * toile.height - y) / h, l: (cadre.l * toile.width) / l, h: (cadre.h * toile.height) / h });
  return { avant: avant.toDataURL("image/png"), apres: apres.toDataURL("image/png") };
}

export default function Recolorer({ fichiers, automatique }: ProprietesOutil) {
  const [fichier, setFichier] = useState<File | null>(fichiers[0] ?? null);
  const [pages, setPages] = useState<PageAnalysee[]>([]);
  const [total, setTotal] = useState(0);
  const [cadres, setCadres] = useState<(CadreDrapeau | null)[]>([]);
  const [page, setPage] = useState(1);
  const [fini, setFini] = useState(false);
  const [trace, setTrace] = useState<CadreDrapeau | null>(null);
  const [vues, setVues] = useState<{ avant: string; apres: string } | null>(null);
  const [sortie, setSortie] = useState<{ octets: Uint8Array; nom: string; type: string; pages: number[] } | null>(null);
  const analyse = useTravail();
  const travail = useTravail();
  const surface = useRef<HTMLDivElement>(null);
  const geste = useRef<Geste | null>(null);

  // Chaque page est cherchée ; la première s'affiche dès qu'elle est prête.
  useEffect(() => {
    if (!fichier) return;
    setPages([]);
    setCadres([]);
    setFini(false);
    setSortie(null);
    setPage(1);
    void analyse.lancer(async (surAvance) => {
      const { analyser } = await import("../technique/drapeau");
      await analyser(
        fichier,
        (p, n) => {
          setTotal(n);
          setPages((l) => [...l, p]);
          setCadres((l) => {
            const c = [...l];
            c[p.n - 1] = p.cadre;
            return c;
          });
        },
        surAvance,
      );
      setFini(true);
    });
  }, [fichier]); // eslint-disable-line react-hooks/exhaustive-deps

  const ici = pages.find((p) => p.n === page);
  const cadre = cadres[page - 1] ?? null;
  const image = useMemo(() => (ici ? ici.toile.toDataURL("image/jpeg", 0.85) : ""), [ici]);
  const trouves = cadres.filter(Boolean).length;

  // L'avant et l'après, en grand, suivent le cadre (un court délai : le geste reste fluide).
  useEffect(() => {
    if (!ici || !cadre) return setVues(null);
    const t = window.setTimeout(() => {
      void import("../technique/drapeau").then((d) => setVues(zoom(ici.toile, cadre, d.teinterToile)));
    }, 60);
    return () => window.clearTimeout(t);
  }, [ici, cadre]);

  // §BOITE-RECETTES : étape d'une recette, on teinte tout de suite ce qui a été trouvé.
  const lance = useRef(false);
  useEffect(() => {
    if (automatique && fini && !lance.current) {
      lance.current = true;
      creer();
    }
  }, [fini]); // eslint-disable-line react-hooks/exhaustive-deps

  const changer = (c: CadreDrapeau | null) => {
    setCadres((l) => {
      const n = [...l];
      n[page - 1] = c;
      return n;
    });
    setSortie(null);
  };

  const position = (e: EvenementPointeur) => {
    const r = surface.current!.getBoundingClientRect();
    return { x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) };
  };
  const appui = (e: EvenementPointeur<HTMLDivElement>) => {
    const cible = e.target as HTMLElement;
    const p = position(e);
    e.currentTarget.setPointerCapture(e.pointerId);
    if (cadre && cible.closest(".drapeau-cadre")) {
      geste.current = { mode: cible.classList.contains("drapeau-cadre__coin") ? "agrandir" : "deplacer", x: p.x, y: p.y, cadre };
      return;
    }
    geste.current = { mode: "tracer", x: p.x, y: p.y };
    setTrace({ x: p.x, y: p.y, l: 0, h: 0 });
  };
  const glisse = (e: EvenementPointeur) => {
    const g = geste.current;
    if (!g) return;
    const p = position(e);
    if (g.mode === "tracer") return setTrace({ x: Math.min(g.x, p.x), y: Math.min(g.y, p.y), l: Math.abs(p.x - g.x), h: Math.abs(p.y - g.y) });
    const c = g.cadre!;
    if (g.mode === "deplacer") changer({ ...c, x: Math.min(1 - c.l, Math.max(0, c.x + p.x - g.x)), y: Math.min(1 - c.h, Math.max(0, c.y + p.y - g.y)) });
    else changer({ ...c, l: Math.max(0.01, Math.min(1 - c.x, c.l + p.x - g.x)), h: Math.max(0.006, Math.min(1 - c.y, c.h + p.y - g.y)) });
  };
  const lache = () => {
    const g = geste.current;
    geste.current = null;
    if (g?.mode !== "tracer" || !trace) return setTrace(null);
    setTrace(null);
    if (trace.l >= 0.01 && trace.h >= 0.006) changer(trace);
  };
  // Au clavier : flèches pour déplacer le cadre (Maj : plus vite), Alt + flèches pour l'agrandir.
  const clavier = (e: EvenementClavier) => {
    if (!cadre) return;
    const pas = e.shiftKey ? 0.01 : 0.002;
    const d = { ArrowLeft: [-pas, 0], ArrowRight: [pas, 0], ArrowUp: [0, -pas], ArrowDown: [0, pas] }[e.key];
    if (!d) return;
    e.preventDefault();
    if (e.altKey) changer({ ...cadre, l: Math.max(0.01, Math.min(1 - cadre.x, cadre.l + d[0])), h: Math.max(0.006, Math.min(1 - cadre.y, cadre.h + d[1])) });
    else changer({ ...cadre, x: Math.min(1 - cadre.l, Math.max(0, cadre.x + d[0])), y: Math.min(1 - cadre.h, Math.max(0, cadre.y + d[1])) });
  };

  function creer() {
    if (!fichier) return;
    const liste = [...cadres];
    setSortie(null);
    void travail.lancer(async (surAvance) => {
      const { recolorerFichier } = await import("../technique/drapeau");
      const r = await recolorerFichier(fichier, liste, surAvance);
      setSortie({ octets: new Uint8Array(await r.fichier.arrayBuffer()), nom: r.fichier.name, type: r.fichier.type, pages: r.pages });
    });
  }

  if (!fichier) return <Depot accepte={["pdf", "image"]} onFichiers={(f) => setFichier(f[0])} />;
  const ratio = ici ? ici.toile.width / ici.toile.height : 0.707;
  const pagesTrouvees = cadres.map((c, i) => (c ? i + 1 : 0)).filter(Boolean);
  return (
    <>
      <FichierChoisi fichier={fichier} onChanger={() => setFichier(null)} details={total > 1 ? `${total} pages` : undefined} />
      {!fini && analyse.avance && <Avance {...analyse.avance} />}
      {analyse.erreur && <p className="fr-error-text">{analyse.erreur}</p>}
      {fini && (
        <p className="fr-text--sm texte-discret" role="status">
          {trouves
            ? `${total > 1 ? `Drapeau trouvé sur ${pagesTrouvees.length > 3 ? `${trouves} pages` : `la page ${pagesTrouvees.join(", ")}`}` : "Drapeau trouvé"}, encadré en bleu. S'il tombe à côté, glissez le cadre ou tirez son coin ; vous pouvez aussi le tracer vous-même.`
            : "Aucun drapeau n'a été reconnu. Tracez un cadre autour de ses deux bandes grises : l'aperçu vous montre aussitôt le résultat."}
        </p>
      )}
      {total > 1 && (
        <div className="masquer-pages">
          <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary fr-icon-arrow-left-s-line" aria-label="Page précédente" disabled={page === 1} onClick={() => setPage(page - 1)} />
          <span>
            Page {page} sur {total}
            {cadres[page - 1] ? " · drapeau" : ""}
          </span>
          <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary fr-icon-arrow-right-s-line" aria-label="Page suivante" disabled={page === total || page >= pages.length} onClick={() => setPage(page + 1)} />
        </div>
      )}
      {ici && (
        <div className="formulaire-atelier drapeau-atelier">
          <div>
            <div ref={surface} className="masquer-page formulaire-page" style={{ aspectRatio: String(ratio) }} onPointerDown={appui} onPointerMove={glisse} onPointerUp={lache} onPointerCancel={lache}>
              <img src={image} alt={`Page ${page}`} draggable={false} />
              {cadre && (
                <button
                  type="button"
                  className="drapeau-cadre"
                  style={{ left: `${cadre.x * 100}%`, top: `${cadre.y * 100}%`, width: `${cadre.l * 100}%`, height: `${cadre.h * 100}%` }}
                  aria-label="Cadre du drapeau : flèches pour le déplacer, Alt et flèches pour l'agrandir"
                  onKeyDown={clavier}
                >
                  <span className="drapeau-cadre__coin" aria-hidden="true" title="Tirer pour agrandir" />
                </button>
              )}
              {trace && <span className="drapeau-cadre drapeau-cadre--trace" style={{ left: `${trace.x * 100}%`, top: `${trace.y * 100}%`, width: `${trace.l * 100}%`, height: `${trace.h * 100}%` }} />}
            </div>
          </div>
          <aside className="formulaire-reglages" aria-label="Le drapeau de près">
            {cadre && vues ? (
              <>
                <div className="drapeau-zoom">
                  <figure>
                    <img src={vues.avant} alt="Le drapeau, avant" />
                    <figcaption>Avant</figcaption>
                  </figure>
                  <figure>
                    <img src={vues.apres} alt="Le drapeau, en couleurs" />
                    <figcaption>Après</figcaption>
                  </figure>
                </div>
                <p className="fr-hint-text fr-mb-2w">À gauche, bleu France ; à droite, rouge Marianne. Le grain du scan est gardé : rien n'est collé par-dessus.</p>
                <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary fr-icon-close-line fr-btn--icon-left" onClick={() => changer(null)}>
                  Pas de drapeau ici
                </button>
              </>
            ) : (
              <>
                <p className="fr-text--sm fr-mb-2w">Pas de drapeau sur cette page.</p>
                <p className="fr-hint-text fr-mb-2w">Il y en a un ? Tracez un cadre autour de ses deux bandes, sur la page.</p>
                {ici.cadre && (
                  <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary fr-icon-refresh-line fr-btn--icon-left" onClick={() => changer(ici.cadre)}>
                    Reprendre le cadre trouvé
                  </button>
                )}
              </>
            )}
          </aside>
        </div>
      )}
      <div className="outil-actions">
        <button type="button" className="fr-btn fr-icon-palette-line fr-btn--icon-left" disabled={travail.occupe || !fini || !trouves} onClick={creer}>
          {trouves > 1 ? `Mettre en couleurs les ${trouves} drapeaux` : "Mettre le drapeau en couleurs"}
        </button>
      </div>
      {travail.avance && <Avance {...travail.avance} />}
      {travail.erreur && <p className="fr-error-text">{travail.erreur}</p>}
      {sortie &&
        (sortie.pages.length ? (
          <Resultat octets={sortie.octets} nom={sortie.nom} type={sortie.type} avant={fichier.size} />
        ) : (
          <p className="fr-text--sm">Rien n'a changé : les cadres ne contiennent pas de gris à teinter.</p>
        ))}
    </>
  );
}
