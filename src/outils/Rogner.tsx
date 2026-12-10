/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §BOITE-ROGNER — Version 0.44.0 : rogner un PDF. Un cadre se pose sur l'aperçu de la page (ses
 * coins se tirent, le cadre entier se déplace), pour toutes les pages à la fois ou page par page ;
 * « Retirer les marges blanches » le trouve tout seul. Le rognage ne redessine rien (§BOITE-PDF-ROGNER) :
 * le texte reste sélectionnable et la qualité intacte. Les calculs sont dans §ROGNAGE.
 */
import { KeyboardEvent as EvenementClavier, PointerEvent as EvenementPointeur, useEffect, useRef, useState } from "react";
import { nomDerive } from "../lib/pages";
import { Cadre, cadreValide, coinsDuCadre, deplacerCadre, deplacerCoin, estPageEntiere, PAGE_ENTIERE, union } from "../lib/rognage";
import { Avance, Depot, FichierChoisi, ProprietesOutil, Resultat, useTravail } from "./commun";

type Mode = "toutes" | "chaque";
/** Ce que l'on tire : un coin (0 à 3), ou le cadre entier (depuis le point où on l'a pris). */
type Prise = { coin: number } | { depart: { x: number; y: number }; cadre: Cadre };

const NOMS_COINS = ["Coin haut gauche", "Coin haut droit", "Coin bas droit", "Coin bas gauche"];

export default function Rogner({ fichiers }: ProprietesOutil) {
  const [fichier, setFichier] = useState<File | null>(fichiers[0] ?? null);
  const [octets, setOctets] = useState<Uint8Array | null>(null);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [image, setImage] = useState<{ url: string; ratio: number } | null>(null);
  const [mode, setMode] = useState<Mode>("toutes");
  const [commun, setCommun] = useState<Cadre>(PAGE_ENTIERE);
  const [parPage, setParPage] = useState<Map<number, Cadre>>(new Map());
  const [sortie, setSortie] = useState<Uint8Array | null>(null);
  const prise = useRef<Prise | null>(null);
  const zone = useRef<HTMLDivElement>(null);
  const t = useTravail();

  // Le fichier choisi : ses octets et son nombre de pages ; tout cadre précédent est oublié.
  useEffect(() => {
    setOctets(null);
    setTotal(0);
    setPage(1);
    setImage(null);
    setCommun(PAGE_ENTIERE);
    setParPage(new Map());
    setSortie(null);
    if (!fichier) return;
    void t.lancer(async () => {
      const p = await import("../technique/pdfOutils");
      const o = await p.lireOctets(fichier);
      setTotal(await p.nombrePages(o));
      setOctets(o);
    });
  }, [fichier]); // eslint-disable-line react-hooks/exhaustive-deps

  // L'aperçu de la page affichée.
  useEffect(() => {
    if (!octets) return;
    let vivant = true;
    void (async () => {
      const { imagePage } = await import("../technique/pdfOutils");
      const r = await imagePage(octets, page, 1100);
      if (vivant) setImage({ url: r.url, ratio: r.ratio });
    })();
    return () => {
      vivant = false;
    };
  }, [octets, page]);

  const cadre = mode === "toutes" ? commun : parPage.get(page) ?? PAGE_ENTIERE;
  const changerCadre = (c: Cadre) => {
    if (mode === "toutes") setCommun(c);
    else setParPage(new Map(parPage).set(page, c));
    setSortie(null);
  };
  const pagesRognees = mode === "toutes" ? (estPageEntiere(commun) ? 0 : total) : [...parPage.values()].filter((c) => !estPageEntiere(c)).length;

  const position = (e: EvenementPointeur) => {
    const r = zone.current!.getBoundingClientRect();
    return { x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) };
  };
  const bouger = (e: EvenementPointeur) => {
    const p = prise.current;
    if (!p || !zone.current) return;
    const { x, y } = position(e);
    changerCadre("coin" in p ? deplacerCoin(cadre, p.coin, x, y) : deplacerCadre(p.cadre, x - p.depart.x, y - p.depart.y));
  };
  const lacher = () => (prise.current = null);
  /** Les flèches déplacent un coin (ou le cadre) ; Maj + flèche, par grands pas. */
  const clavier = (e: EvenementClavier, coin: number | null) => {
    const pas = e.shiftKey ? 0.02 : 0.004;
    const d = ({ ArrowLeft: [-pas, 0], ArrowRight: [pas, 0], ArrowUp: [0, -pas], ArrowDown: [0, pas] } as Record<string, number[]>)[e.key];
    if (!d) return;
    e.preventDefault();
    if (coin === null) return changerCadre(deplacerCadre(cadre, d[0], d[1]));
    const k = coinsDuCadre(cadre)[coin];
    changerCadre(deplacerCoin(cadre, coin, k.x + d[0], k.y + d[1]));
  };

  const margesBlanches = () =>
    void t.lancer(async (surAvance) => {
      if (!octets) return;
      const p = await import("../technique/pdfOutils");
      const cadres = await p.margesDesPages(octets, surAvance);
      if (mode === "toutes") setCommun(cadreValide(union(cadres)));
      else setParPage(new Map(cadres.map((c, i) => [i + 1, c])));
      setSortie(null);
    });

  const pageEntiere = () => {
    if (mode === "toutes") setCommun(PAGE_ENTIERE);
    else setParPage(new Map());
    setSortie(null);
  };

  const lancer = () =>
    void t.lancer(async () => {
      if (!octets) return;
      const p = await import("../technique/pdfOutils");
      setSortie(await p.rogner(octets, (n) => (mode === "toutes" ? commun : parPage.get(n) ?? null)));
    });

  if (!fichier) return <Depot accepte={["pdf"]} onFichiers={(f) => setFichier(f[0])} />;
  const coins = coinsDuCadre(cadre);
  return (
    <>
      <FichierChoisi fichier={fichier} onChanger={() => setFichier(null)} details={total ? `${total} page${total > 1 ? "s" : ""}` : undefined} />
      {total > 0 && (
        <>
          {total > 1 && (
            <fieldset className="fr-fieldset">
              <legend className="fr-fieldset__legend fr-text--regular">Quel cadre ?</legend>
              {(
                [
                  ["toutes", "Le même cadre pour toutes les pages"],
                  ["chaque", "Un cadre par page (les pages non retouchées restent entières)"],
                ] as [Mode, string][]
              ).map(([id, libelle]) => (
                <div key={id} className="fr-fieldset__element">
                  <div className="fr-radio-group fr-radio-group--sm">
                    <input type="radio" id={`rogner-${id}`} name="rogner-mode" checked={mode === id} onChange={() => { setMode(id); setSortie(null); }} />
                    <label className="fr-label" htmlFor={`rogner-${id}`}>{libelle}</label>
                  </div>
                </div>
              ))}
            </fieldset>
          )}
          <div className="outil-actions">
            <button type="button" className="fr-btn fr-btn--sm fr-btn--secondary fr-icon-magic-line fr-btn--icon-left" disabled={t.occupe} onClick={margesBlanches}>
              Retirer les marges blanches
            </button>
            <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary fr-icon-fullscreen-line fr-btn--icon-left" disabled={estPageEntiere(cadre) && pagesRognees === 0} onClick={pageEntiere}>
              {mode === "chaque" ? "Toutes les pages entières" : "Page entière"}
            </button>
          </div>
          <figure className="rogner-apercu">
            {image ? (
              <div
                ref={zone}
                className="photos-cadre rogner-cadre"
                style={{ aspectRatio: `${image.ratio}` }}
                onPointerMove={bouger}
                onPointerUp={lacher}
                onPointerCancel={lacher}
              >
                <img src={image.url} alt={`Page ${page}`} draggable={false} />
                <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
                  <path className="rogner-cadre__voile" fillRule="evenodd" d={`M0 0H100V100H0Z M${cadre.g * 100} ${cadre.h * 100}H${cadre.d * 100}V${cadre.b * 100}H${cadre.g * 100}Z`} />
                  <rect className="rogner-cadre__bord" x={cadre.g * 100} y={cadre.h * 100} width={(cadre.d - cadre.g) * 100} height={(cadre.b - cadre.h) * 100} />
                </svg>
                <button
                  type="button"
                  className="rogner-cadre__deplacer"
                  style={{ left: `${cadre.g * 100}%`, top: `${cadre.h * 100}%`, width: `${(cadre.d - cadre.g) * 100}%`, height: `${(cadre.b - cadre.h) * 100}%` }}
                  aria-label="Déplacer le cadre"
                  title="Faites glisser pour déplacer le cadre"
                  onPointerDown={(e) => {
                    zone.current!.setPointerCapture(e.pointerId);
                    prise.current = { depart: position(e), cadre };
                  }}
                  onKeyDown={(e) => clavier(e, null)}
                />
                {coins.map((k, j) => (
                  <button
                    key={j}
                    type="button"
                    className="photos-coin"
                    style={{ left: `${k.x * 100}%`, top: `${k.y * 100}%` }}
                    aria-label={NOMS_COINS[j]}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      zone.current!.setPointerCapture(e.pointerId);
                      prise.current = { coin: j };
                    }}
                    onKeyDown={(e) => clavier(e, j)}
                  />
                ))}
              </div>
            ) : (
              <span className="texte-discret">…</span>
            )}
            <figcaption className="fr-text--xs texte-discret">
              Tirez les coins du cadre (ou flèches du clavier) ; la partie voilée sera retirée.
            </figcaption>
          </figure>
          {total > 1 && (
            <nav className="rogner-pages" aria-label="Pages du document">
              <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary fr-icon-arrow-left-s-line fr-btn--icon-left" disabled={page <= 1} onClick={() => setPage(page - 1)}>
                Page précédente
              </button>
              <span className="fr-text--sm fr-mb-0" aria-live="polite">
                Page {page} sur {total}
                {mode === "chaque" && !estPageEntiere(cadre) ? " · rognée" : ""}
              </span>
              <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary fr-icon-arrow-right-s-line fr-btn--icon-right" disabled={page >= total} onClick={() => setPage(page + 1)}>
                Page suivante
              </button>
            </nav>
          )}
          <div className="outil-actions">
            <button type="button" className="fr-btn" disabled={t.occupe || pagesRognees === 0} onClick={lancer}>
              {pagesRognees === 0 ? "Rogner" : `Rogner ${pagesRognees > 1 ? `${pagesRognees} pages` : total > 1 ? "1 page" : "la page"}`}
            </button>
          </div>
          <p className="fr-hint-text">
            Le rognage cache la partie retirée sans l'effacer du fichier. Pour supprimer pour de bon un nom ou un numéro, utilisez plutôt « Masquer des données ».
          </p>
        </>
      )}
      {t.avance && <Avance {...t.avance} />}
      {t.erreur && <p className="fr-error-text">{t.erreur}</p>}
      {sortie && <Resultat octets={sortie} nom={nomDerive(fichier.name, "rogné")} />}
    </>
  );
}
