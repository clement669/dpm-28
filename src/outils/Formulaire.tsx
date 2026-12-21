/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §BOITE-FORMULAIRE — Version 0.96.0 : faire d'un PDF ordinaire un formulaire à remplir.
 * À l'ouverture, l'outil repère seul les endroits à remplir (§FORMULAIRE-REPERER) et les propose
 * en bleu sur la page. On les vérifie : un clic sur un champ le sélectionne (son nom, son genre,
 * ses choix se règlent à droite) ; on le déplace en le glissant, on l'agrandit par son coin ; on
 * trace un rectangle là où il en manque un. Le PDF produit garde sa page intacte (§FORMULAIRE-PDF-ECRIRE).
 */
import { KeyboardEvent as EvenementClavier, PointerEvent as EvenementPointeur, useEffect, useMemo, useRef, useState } from "react";
import { ChampFormulaire, idChamp, lireOptions, nomUnique, problemes, TypeChamp, typeDeTrace, TYPES_CHAMP } from "../lib/formulairePdf";
import { nomDerive } from "../lib/pages";
import { Avance, Depot, FichierChoisi, ProprietesOutil, Resultat, useTravail } from "./commun";

type Geste = { mode: "tracer" | "deplacer" | "agrandir"; x: number; y: number; champ?: ChampFormulaire };

export default function Formulaire({ fichiers, automatique }: ProprietesOutil) {
  const [fichier, setFichier] = useState<File | null>(fichiers[0] ?? null);
  const [octets, setOctets] = useState<Uint8Array | null>(null);
  const [page, setPage] = useState(1);
  const [image, setImage] = useState<{ url: string; total: number; ratio: number } | null>(null);
  const [champs, setChamps] = useState<ChampFormulaire[] | null>(null);
  const [existants, setExistants] = useState<string[]>([]);
  const [choisi, setChoisi] = useState<string | null>(null);
  const [trace, setTrace] = useState<{ x: number; y: number; l: number; h: number } | null>(null);
  const [nouveau, setNouveau] = useState(false);
  const geste = useRef<Geste | null>(null);
  const cadre = useRef<HTMLDivElement>(null);
  const [sortie, setSortie] = useState<Uint8Array | null>(null);
  const reperage = useTravail();
  const apercu = useTravail();
  const ecriture = useTravail();

  // Un nouveau fichier : on le lit, puis on repère ses champs.
  useEffect(() => {
    if (!fichier) return;
    setChamps(null);
    setChoisi(null);
    setPage(1);
    setSortie(null);
    void reperage.lancer(async (surAvance) => {
      const o = new Uint8Array(await fichier.arrayBuffer());
      setOctets(o);
      const { champsExistants, repererChamps } = await import("../technique/formulairePdf");
      setExistants(await champsExistants(o));
      setChamps(await repererChamps(o, surAvance));
    });
  }, [fichier]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!octets) return;
    setImage(null);
    void apercu.lancer(async () => {
      const { imagePage } = await import("../technique/pdfOutils");
      setImage(await imagePage(octets, page, 1400));
    });
  }, [octets, page]); // eslint-disable-line react-hooks/exhaustive-deps

  // 0.96.0 (§BOITE-RECETTES) : étape d'une recette : les champs repérés sont écrits tout de suite.
  const dejaLance = useRef(false);
  useEffect(() => {
    if (automatique && champs && champs.length && !dejaLance.current) {
      dejaLance.current = true;
      creer();
    }
  }, [champs]); // eslint-disable-line react-hooks/exhaustive-deps

  const tous = champs ?? [];
  const ici = tous.filter((c) => c.page === page);
  const champ = tous.find((c) => c.id === choisi) ?? null;
  const alertes = useMemo(() => problemes(tous), [tous]);

  const modifier = (id: string, m: Partial<ChampFormulaire>) => {
    setChamps(tous.map((c) => (c.id === id ? { ...c, ...m } : c)));
    setSortie(null);
  };
  const retirer = (id: string) => {
    setChamps(tous.filter((c) => c.id !== id));
    setChoisi(null);
    setSortie(null);
  };

  const position = (e: EvenementPointeur) => {
    const r = cadre.current!.getBoundingClientRect();
    return { x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) };
  };

  const appui = (e: EvenementPointeur<HTMLDivElement>) => {
    const cible = e.target as HTMLElement;
    const p = position(e);
    const id = cible.closest<HTMLElement>("[data-champ]")?.dataset.champ;
    const c = id ? tous.find((x) => x.id === id) : undefined;
    e.currentTarget.setPointerCapture(e.pointerId);
    if (c) {
      setChoisi(c.id);
      geste.current = { mode: cible.classList.contains("formulaire-champ__coin") ? "agrandir" : "deplacer", x: p.x, y: p.y, champ: c };
      return;
    }
    setChoisi(null);
    geste.current = { mode: "tracer", x: p.x, y: p.y };
    setTrace({ x: p.x, y: p.y, l: 0, h: 0 });
  };
  const glisse = (e: EvenementPointeur) => {
    const g = geste.current;
    if (!g) return;
    const p = position(e);
    if (g.mode === "tracer") {
      setTrace({ x: Math.min(g.x, p.x), y: Math.min(g.y, p.y), l: Math.abs(p.x - g.x), h: Math.abs(p.y - g.y) });
      return;
    }
    const c = g.champ!;
    if (g.mode === "deplacer") {
      modifier(c.id, { x: Math.min(1 - c.l, Math.max(0, c.x + p.x - g.x)), y: Math.min(1 - c.h, Math.max(0, c.y + p.y - g.y)) });
    } else {
      modifier(c.id, { l: Math.max(0.01, Math.min(1 - c.x, c.l + p.x - g.x)), h: Math.max(0.008, Math.min(1 - c.y, c.h + p.y - g.y)) });
    }
  };
  const lache = () => {
    const g = geste.current;
    geste.current = null;
    if (g?.mode !== "tracer" || !trace || !image) return setTrace(null);
    setTrace(null);
    if (trace.l < 0.01 || trace.h < 0.006) return;
    const type = typeDeTrace(trace.l, trace.h, image.ratio);
    const c: ChampFormulaire = { id: idChamp(), page, ...trace, nom: nomUnique(type === "case" ? "Case" : "Champ", tous.map((x) => x.nom)), type };
    setChamps([...tous, c]);
    setChoisi(c.id);
    setNouveau(true);
    setSortie(null);
  };

  // Au clavier : flèches pour déplacer le champ choisi (Maj : plus vite), Suppr pour le retirer.
  const clavier = (e: EvenementClavier) => {
    if (!champ || (e.target as HTMLElement).closest("input, textarea, select")) return;
    const pas = e.shiftKey ? 0.02 : 0.002;
    const d = { ArrowLeft: [-pas, 0], ArrowRight: [pas, 0], ArrowUp: [0, -pas], ArrowDown: [0, pas] }[e.key];
    if (d) {
      e.preventDefault();
      modifier(champ.id, { x: Math.min(1 - champ.l, Math.max(0, champ.x + d[0])), y: Math.min(1 - champ.h, Math.max(0, champ.y + d[1])) });
    } else if (e.key === "Delete" || e.key === "Backspace") {
      e.preventDefault();
      retirer(champ.id);
    } else if (e.key === "Escape") setChoisi(null);
  };

  function creer() {
    if (!octets) return;
    const liste = (champs ?? []).map((c, i) => ({ ...c, nom: c.nom.trim() || `Champ ${i + 1}` }));
    void ecriture.lancer(async (surAvance) => {
      surAvance("Écriture des champs");
      const { ecrireFormulaire } = await import("../technique/formulairePdf");
      setSortie(await ecrireFormulaire(octets, liste));
    });
  }

  if (!fichier) return <Depot accepte={["pdf"]} onFichiers={(f) => setFichier(f[0])} />;
  const parPage = (n: number) => tous.filter((c) => c.page === n).length;
  return (
    <>
      <FichierChoisi fichier={fichier} onChanger={() => setFichier(null)} details={image ? `${image.total} page${image.total > 1 ? "s" : ""}` : undefined} />
      {reperage.avance && <Avance {...reperage.avance} />}
      {reperage.erreur && <p className="fr-error-text">{reperage.erreur}</p>}
      {champs && (
        <p className="fr-text--sm texte-discret">
          {champs.length
            ? `${champs.length} endroit${champs.length > 1 ? "s" : ""} à remplir repéré${champs.length > 1 ? "s" : ""}, en bleu. Vérifiez-les : un clic sur un champ le nomme ou change son genre ; glissez-le pour le déplacer, tirez son coin pour l'agrandir. Tracez un rectangle là où il en manque un.`
            : "Aucun endroit à remplir n'a été repéré. Tracez un rectangle sur chaque endroit où l'on devra écrire ou cocher."}
          {existants.length > 0 && ` Ce PDF avait déjà ${existants.length} champ${existants.length > 1 ? "s" : ""} : ${existants.length > 1 ? "ils sont gardés" : "il est gardé"}.`}
        </p>
      )}
      {image && image.total > 1 && (
        <div className="masquer-pages">
          <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary fr-icon-arrow-left-s-line" aria-label="Page précédente" disabled={page === 1} onClick={() => setPage(page - 1)} />
          <span>
            Page {page} sur {image.total} · {parPage(page)} champ{parPage(page) > 1 ? "s" : ""}
          </span>
          <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary fr-icon-arrow-right-s-line" aria-label="Page suivante" disabled={page === image.total} onClick={() => setPage(page + 1)} />
        </div>
      )}
      {champs && (
        <div className="formulaire-atelier" onKeyDown={clavier}>
          <div>
            {!image && apercu.avance && <Avance {...apercu.avance} />}
            {image && (
              <div ref={cadre} className="masquer-page formulaire-page" style={{ aspectRatio: String(image.ratio) }} onPointerDown={appui} onPointerMove={glisse} onPointerUp={lache} onPointerCancel={lache}>
                <img src={image.url} alt={`Page ${page}`} draggable={false} />
                {ici.map((c) => {
                  const t = TYPES_CHAMP.find((x) => x.id === c.type)!;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      data-champ={c.id}
                      className={`formulaire-champ formulaire-champ--${c.type}${c.id === choisi ? " formulaire-champ--choisi" : ""}`}
                      style={{ left: `${c.x * 100}%`, top: `${c.y * 100}%`, width: `${c.l * 100}%`, height: `${c.h * 100}%` }}
                      aria-label={`${t.libelle} « ${c.nom || "sans nom"} »`}
                      aria-pressed={c.id === choisi}
                      onFocus={() => setChoisi(c.id)}
                    >
                      <span className="formulaire-champ__nom" aria-hidden="true">
                        <span className={`${t.icone} fr-icon--xs`} /> {c.nom || "sans nom"}
                      </span>
                      {c.id === choisi && <span className="formulaire-champ__coin" aria-hidden="true" title="Tirer pour agrandir" />}
                    </button>
                  );
                })}
                {trace && <span className="formulaire-champ formulaire-champ--trace" style={{ left: `${trace.x * 100}%`, top: `${trace.y * 100}%`, width: `${trace.l * 100}%`, height: `${trace.h * 100}%` }} />}
              </div>
            )}
          </div>
          <aside className="formulaire-reglages" aria-label="Réglages du champ">
            {champ ? (
              <ReglagesChamp
                key={champ.id}
                champ={champ}
                focaliser={nouveau}
                onModifier={(m) => modifier(champ.id, m)}
                onRetirer={() => retirer(champ.id)}
                onFermer={() => {
                  setChoisi(null);
                  setNouveau(false);
                }}
              />
            ) : (
              <>
                <p className="fr-text--sm fr-text--bold fr-mb-1w">Champs de cette page</p>
                {ici.length ? (
                  <ul className="formulaire-liste">
                    {ici.map((c) => (
                      <li key={c.id}>
                        <button type="button" className="formulaire-liste__champ" onClick={() => setChoisi(c.id)}>
                          <span className={`${TYPES_CHAMP.find((x) => x.id === c.type)!.icone} fr-icon--sm`} aria-hidden="true" />
                          {c.nom || "sans nom"}
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="fr-text--sm texte-discret">Aucun sur cette page. Tracez un rectangle pour en ajouter un.</p>
                )}
              </>
            )}
          </aside>
        </div>
      )}
      {alertes.length > 0 && (
        <div className="fr-alert fr-alert--warning fr-alert--sm fr-mb-2w">
          {alertes.map((a) => (
            <p key={a}>{a}</p>
          ))}
        </div>
      )}
      {champs && (
        <div className="outil-actions">
          <button type="button" className="fr-btn fr-icon-survey-line fr-btn--icon-left" disabled={ecriture.occupe || !tous.length} onClick={creer}>
            {tous.length ? `Créer le formulaire (${tous.length} champ${tous.length > 1 ? "s" : ""})` : "Tracez d'abord un champ"}
          </button>
        </div>
      )}
      {ecriture.avance && <Avance {...ecriture.avance} />}
      {ecriture.erreur && <p className="fr-error-text">{ecriture.erreur}</p>}
      {sortie && (
        <Resultat octets={sortie} nom={nomDerive(fichier.name, "à remplir")} texteAuto={false}>
          <p className="fr-text--xs texte-discret fr-mb-0 fr-mt-1v">Ouvrez-le dans Acrobat Reader, Edge ou Firefox : les champs se remplissent au clavier (Tab passe au suivant), puis s'enregistrent avec le fichier.</p>
        </Resultat>
      )}
    </>
  );
}

/** Le nom, le genre et les choix du champ sélectionné. */
function ReglagesChamp({ champ, focaliser, onModifier, onRetirer, onFermer }: { champ: ChampFormulaire; focaliser: boolean; onModifier: (m: Partial<ChampFormulaire>) => void; onRetirer: () => void; onFermer: () => void }) {
  const [options, setOptions] = useState((champ.options ?? []).join("\n"));
  const nom = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (focaliser) nom.current?.select();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <>
      <div className="fr-input-group fr-mb-2w">
        <label className="fr-label" htmlFor="formulaire-nom">
          Nom du champ
          <span className="fr-hint-text">Ce que l'on doit y écrire : il s'affiche au survol et sert au lecteur d'écran.</span>
        </label>
        <input ref={nom} id="formulaire-nom" className="fr-input" value={champ.nom} maxLength={60} onChange={(e) => onModifier({ nom: e.target.value })} onKeyDown={(e) => e.key === "Enter" && onFermer()} />
      </div>
      <fieldset className="fr-fieldset fr-mb-1w">
        <legend className="fr-fieldset__legend fr-text--sm fr-mb-1v">Genre</legend>
        <div className="formulaire-genres">
          {TYPES_CHAMP.map((t) => (
            <button key={t.id} type="button" className={`formulaire-genre${t.id === champ.type ? " formulaire-genre--choisi" : ""}`} aria-pressed={t.id === champ.type} title={t.aide} onClick={() => onModifier({ type: t.id as TypeChamp })}>
              <span className={`${t.icone} fr-icon--sm`} aria-hidden="true" />
              {t.libelle}
            </button>
          ))}
        </div>
        <p className="fr-hint-text fr-mt-1v">{TYPES_CHAMP.find((t) => t.id === champ.type)!.aide}</p>
      </fieldset>
      {champ.type === "liste" && (
        <div className="fr-input-group fr-mb-2w">
          <label className="fr-label" htmlFor="formulaire-options">
            Les choix
            <span className="fr-hint-text">Un par ligne, dans l'ordre de la liste.</span>
          </label>
          <textarea
            id="formulaire-options"
            className="fr-input"
            rows={4}
            value={options}
            placeholder={"Oui\nNon\nSans objet"}
            onChange={(e) => {
              setOptions(e.target.value);
              onModifier({ options: lireOptions(e.target.value) });
            }}
          />
        </div>
      )}
      <div className="formulaire-boutons">
        <button type="button" className="fr-btn fr-btn--sm" onClick={onFermer}>
          C'est bon
        </button>
        <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary fr-icon-delete-line fr-btn--icon-left" onClick={onRetirer}>
          Retirer
        </button>
      </div>
      <p className="fr-text--xs texte-discret fr-mb-0">Au clavier : les flèches déplacent le champ (Maj : plus vite), Suppr le retire.</p>
    </>
  );
}
