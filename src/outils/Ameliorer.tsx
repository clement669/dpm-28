/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §BOITE-AMELIORER — Version 0.97.0 : améliorer un scan ou une photo de document. À l'ouverture,
 * l'outil choisit seul ses réglages pour la page (§AMELIORER-AUTO) et montre l'avant et l'après côte
 * à côte. Les curseurs affinent (fond blanc, luminosité, contraste, netteté, rendu, poids) ; l'aperçu
 * suit aussitôt. « Automatique » rend la main à l'outil, page par page. Les derniers réglages faits à
 * la main sont retenus sur le poste, et se reprennent d'un clic.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { decrireReglages, lireReglages, POIDS, Poids, Reglages, RenduImage } from "../lib/amelioration";
import { genreFichier } from "../lib/boiteOutils";
import { Avance, Depot, FichierChoisi, ProprietesOutil, Resultat, useTravail } from "./commun";

const CLE = "dpm.ameliorer.reglages";
const RENDUS: { id: RenduImage; libelle: string; icone: string }[] = [
  { id: "couleur", libelle: "Couleur", icone: "fr-icon-palette-line" },
  { id: "gris", libelle: "Niveaux de gris", icone: "fr-icon-contrast-line" },
  { id: "noir-et-blanc", libelle: "Noir et blanc", icone: "fr-icon-file-text-line" },
];

function lireMemoire(): Reglages | null {
  try {
    return lireReglages(JSON.parse(localStorage.getItem(CLE) ?? "null"));
  } catch {
    return null;
  }
}

export default function Ameliorer({ fichiers, automatique }: ProprietesOutil) {
  const [fichier, setFichier] = useState<File | null>(fichiers[0] ?? null);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [avant, setAvant] = useState<HTMLCanvasElement | null>(null);
  const [apres, setApres] = useState("");
  // null : automatique (l'outil choisit pour chaque page) ; sinon, les réglages faits à la main.
  const [mains, setMains] = useState<Reglages | null>(null);
  const [auto, setAuto] = useState<Reglages | null>(null);
  const [poids, setPoids] = useState<Poids>("standard");
  const [memoire, setMemoire] = useState(lireMemoire);
  const [sortie, setSortie] = useState<{ octets: Uint8Array; nom: string; type: string } | null>(null);
  const lecture = useTravail();
  const travail = useTravail();
  const minuterie = useRef(0);
  // La loupe : les deux vues agrandies, qui défilent ensemble (on compare le même endroit).
  const [loupe, setLoupe] = useState(false);
  const vues = [useRef<HTMLDivElement>(null), useRef<HTMLDivElement>(null)];
  const suivre = (i: number) => {
    const a = vues[i].current;
    const b = vues[1 - i].current;
    if (a && b && (b.scrollLeft !== a.scrollLeft || b.scrollTop !== a.scrollTop)) {
      b.scrollLeft = a.scrollLeft;
      b.scrollTop = a.scrollTop;
    }
  };
  const avantUrl = useMemo(() => (avant ? avant.toDataURL("image/jpeg", 0.9) : ""), [avant]);
  const reglages: Reglages | null = mains ?? (auto ? { ...auto, poids } : null);

  // La page à l'écran (1 400 points de grand côté : assez fin pour la loupe).
  useEffect(() => {
    if (!fichier) return;
    setAvant(null);
    void lecture.lancer(async () => {
      const p = await import("../technique/pdfOutils");
      if (genreFichier(fichier) === "image") {
        setTotal(1);
        setAvant((await p.apercuImage(fichier, 1400)).toile);
        return;
      }
      await p.pagesEnToiles(new Uint8Array(await fichier.arrayBuffer()), 1400, (_, c, n) => {
        setTotal(n);
        setAvant(c);
      }, [page]);
    });
  }, [fichier, page]); // eslint-disable-line react-hooks/exhaustive-deps

  // Les réglages automatiques de la page.
  useEffect(() => {
    if (!avant) return;
    void import("../technique/amelioration").then((a) => setAuto(a.reglagesDe(avant)));
  }, [avant]);

  // L'aperçu « après » suit les réglages (un court délai : le curseur reste fluide).
  useEffect(() => {
    if (!avant || !reglages) return;
    window.clearTimeout(minuterie.current);
    minuterie.current = window.setTimeout(() => {
      void import("../technique/amelioration").then((a) => setApres(a.ameliorerToile(avant, reglages).toDataURL("image/jpeg", 0.9)));
    }, 90);
    return () => window.clearTimeout(minuterie.current);
  }, [avant, JSON.stringify(reglages)]); // eslint-disable-line react-hooks/exhaustive-deps

  // §BOITE-RECETTES : étape d'une recette, on améliore tout de suite, en automatique.
  const lance = useRef(false);
  useEffect(() => {
    if (automatique && fichier && auto && !lance.current) {
      lance.current = true;
      creer();
    }
  }, [auto]); // eslint-disable-line react-hooks/exhaustive-deps

  const regler = (m: Partial<Reglages>) => {
    setMains({ ...(reglages ?? (auto as Reglages)), ...m });
    setSortie(null);
  };

  function creer() {
    if (!fichier) return;
    const r = mains;
    if (r) {
      localStorage.setItem(CLE, JSON.stringify(r));
      setMemoire(r);
    }
    setSortie(null);
    void travail.lancer(async (surAvance) => {
      const { ameliorerFichier } = await import("../technique/amelioration");
      const a = await ameliorerFichier(fichier, r, poids, surAvance);
      setSortie({ octets: new Uint8Array(await a.fichier.arrayBuffer()), nom: a.fichier.name, type: a.fichier.type });
    });
  }

  if (!fichier) return <Depot accepte={["pdf", "image"]} onFichiers={(f) => setFichier(f[0])} />;
  const memoireDifferente = memoire && JSON.stringify(memoire) !== JSON.stringify(mains);
  return (
    <>
      <FichierChoisi fichier={fichier} onChanger={() => setFichier(null)} details={total > 1 ? `${total} pages` : undefined} />
      {total > 1 && (
        <div className="masquer-pages">
          <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary fr-icon-arrow-left-s-line" aria-label="Page précédente" disabled={page === 1} onClick={() => setPage(page - 1)} />
          <span>
            Aperçu de la page {page} sur {total}
          </span>
          <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary fr-icon-arrow-right-s-line" aria-label="Page suivante" disabled={page === total} onClick={() => setPage(page + 1)} />
        </div>
      )}
      {!avant && lecture.avance && <Avance {...lecture.avance} />}
      {lecture.erreur && <p className="fr-error-text">{lecture.erreur}</p>}
      <div className="ameliorer">
        <div>
          <div className={`ameliorer__comparaison${loupe ? " ameliorer__comparaison--loupe" : ""}`}>
            {[
              { titre: "Avant", url: avantUrl, alt: `Page ${page}, avant` },
              { titre: "Après", url: apres, alt: `Page ${page}, après amélioration` },
            ].map((v, i) => (
              <figure key={v.titre} className={`ameliorer__vue${i ? " ameliorer__vue--apres" : ""}`}>
                <div ref={vues[i]} className="ameliorer__defile" onScroll={() => suivre(i)} tabIndex={loupe ? 0 : undefined} aria-label={loupe ? `${v.titre}, agrandi : faites défiler` : undefined}>
                  {v.url && <img src={v.url} alt={v.alt} onClick={() => setLoupe(!loupe)} />}
                </div>
                <figcaption>{v.titre}</figcaption>
              </figure>
            ))}
          </div>
          <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline fr-icon-zoom-in-line fr-btn--icon-left fr-mt-1w" aria-pressed={loupe} onClick={() => setLoupe(!loupe)}>
            {loupe ? "Voir la page entière" : "Loupe : comparer de près"}
          </button>
        </div>
        <div className="ameliorer__reglages">
          <div className="ameliorer__mode">
            <button type="button" className={`fr-btn fr-btn--sm fr-icon-magic-line fr-btn--icon-left${mains ? " fr-btn--secondary" : ""}`} aria-pressed={!mains} onClick={() => { setMains(null); setSortie(null); }}>
              Automatique
            </button>
            {memoireDifferente && (
              <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary fr-icon-restart-line fr-btn--icon-left" title={decrireReglages(memoire!)} onClick={() => { setMains(memoire); setPoids(memoire!.poids); setSortie(null); }}>
                Mes derniers réglages
              </button>
            )}
          </div>
          <p className="fr-text--xs texte-discret fr-mb-2w" role="status">
            {mains ? "Réglé à la main : ces réglages valent pour toutes les pages." : "L'outil choisit pour chaque page ; touchez un curseur pour régler vous-même."}
          </p>
          {reglages && (
            <>
              <fieldset className="fr-fieldset fr-mb-1w">
                <legend className="fr-fieldset__legend fr-text--sm fr-mb-1v">Rendu</legend>
                <div className="ameliorer__rendus">
                  {RENDUS.map((x) => (
                    <button key={x.id} type="button" className={`formulaire-genre${x.id === reglages.rendu ? " formulaire-genre--choisi" : ""}`} aria-pressed={x.id === reglages.rendu} onClick={() => regler({ rendu: x.id })}>
                      <span className={`${x.icone} fr-icon--sm`} aria-hidden="true" />
                      {x.libelle}
                    </button>
                  ))}
                </div>
              </fieldset>
              <Curseur id="fond" libelle="Fond blanc" aide="Ombres, lampe et papier jauni effacés" min={0} max={100} valeur={reglages.fond} onChange={(v) => regler({ fond: v })} texte={(v) => (v ? `${v} %` : "aucun")} />
              <Curseur id="luminosite" libelle="Luminosité" min={-50} max={50} valeur={reglages.luminosite} onChange={(v) => regler({ luminosite: v })} texte={signe} />
              <Curseur id="contraste" libelle="Contraste" aide="L'encre plus franche" min={-50} max={50} valeur={reglages.contraste} onChange={(v) => regler({ contraste: v })} texte={signe} />
              <Curseur
                id="nettete"
                libelle="Netteté"
                aide={reglages.rendu === "noir-et-blanc" ? "Sans effet en noir et blanc, déjà tranché" : "Le contour des lettres ; un texte illisible le reste"}
                min={0}
                max={100}
                valeur={reglages.nettete}
                desactive={reglages.rendu === "noir-et-blanc"}
                onChange={(v) => regler({ nettete: v })}
                texte={(v) => (v === 0 ? "aucune" : v <= 40 ? "légère" : v <= 60 ? "moyenne" : "forte")}
              />
              <fieldset className="fr-fieldset fr-mb-0">
                <legend className="fr-fieldset__legend fr-text--sm fr-mb-1v">Poids du fichier</legend>
                <div className="ameliorer__rendus">
                  {(Object.keys(POIDS) as Poids[]).map((p) => (
                    <button
                      key={p}
                      type="button"
                      className={`formulaire-genre${p === (mains?.poids ?? poids) ? " formulaire-genre--choisi" : ""}`}
                      aria-pressed={p === (mains?.poids ?? poids)}
                      title={POIDS[p].aide}
                      onClick={() => {
                        setPoids(p);
                        if (mains) setMains({ ...mains, poids: p });
                        setSortie(null);
                      }}
                    >
                      {POIDS[p].libelle}
                    </button>
                  ))}
                </div>
                <p className="fr-hint-text fr-mt-1v">{POIDS[mains?.poids ?? poids].aide}</p>
              </fieldset>
            </>
          )}
        </div>
      </div>
      <div className="outil-actions">
        <button type="button" className="fr-btn fr-icon-magic-line fr-btn--icon-left" disabled={travail.occupe || !reglages} onClick={creer}>
          {total > 1 ? `Améliorer les ${total} pages` : "Améliorer"}
        </button>
      </div>
      {travail.avance && <Avance {...travail.avance} />}
      {travail.erreur && <p className="fr-error-text">{travail.erreur}</p>}
      {sortie && <Resultat octets={sortie.octets} nom={sortie.nom} type={sortie.type} avant={fichier.size} />}
    </>
  );
}

const signe = (v: number) => (v > 0 ? `+${v}` : v < 0 ? `−${-v}` : "0");

/** Un curseur, sa valeur dite en clair ; un double-clic le remet à zéro. */
function Curseur({ id, libelle, aide, min, max, valeur, onChange, texte, desactive }: { id: string; libelle: string; aide?: string; min: number; max: number; valeur: number; onChange: (v: number) => void; texte: (v: number) => string; desactive?: boolean }) {
  const part = ((valeur - min) / (max - min)) * 100;
  const zero = ((0 - min) / (max - min)) * 100;
  return (
    <div className={`curseur-reglage${desactive ? " curseur-reglage--inactif" : ""}`}>
      <label className="fr-label" htmlFor={`ameliorer-${id}`}>
        <span>{libelle}</span>
        <strong>{texte(valeur)}</strong>
      </label>
      <input
        id={`ameliorer-${id}`}
        type="range"
        min={min}
        max={max}
        step={1}
        value={valeur}
        disabled={desactive}
        aria-valuetext={texte(valeur)}
        aria-describedby={aide ? `ameliorer-${id}-aide` : undefined}
        title="Double-clic : revenir à zéro"
        onChange={(e) => onChange(Number(e.target.value))}
        onDoubleClick={() => onChange(0)}
        style={{ ["--de" as string]: `${Math.min(part, zero)}%`, ["--a" as string]: `${Math.max(part, zero)}%` }}
      />
      {aide && (
        <p className="fr-hint-text fr-mb-0" id={`ameliorer-${id}-aide`}>
          {aide}
        </p>
      )}
    </div>
  );
}
