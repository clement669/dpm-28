/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §BOITE-ANNOTER-IMAGE — Version 0.101.0 : « Annoter une image » (§IMAGE-ANNOTER). On colle une capture
 * (Ctrl + V) ou on la dépose, on choisit un tracé dans la barre, on tire sur l'image. Un clic sur une
 * forme la choisit : on la déplace, on change sa couleur, on l'efface (Suppr). Ctrl + Z annule.
 * Raccourcis : F flèche, C cadre, N numéro, T texte, B flou, Échap pour choisir.
 */
import { PointerEvent as PE, useEffect, useMemo, useRef, useState } from "react";
import { assezGrande, COULEURS, deplacee, encreSur, Epaisseur, Forme, formeSous, numeroSuivant, pointe, rect, tailles, Trace } from "../lib/annotation";
import { Avance, Depot, ProprietesOutil, Resultat, useAdresseFichier, useCollerImages, useTravail } from "./commun";

type Outil = Trace | "choisir";

const OUTILS: { id: Outil; nom: string; icone: string; touche: string }[] = [
  { id: "choisir", nom: "Choisir, déplacer", icone: "fr-icon-cursor-line", touche: "Échap" },
  { id: "fleche", nom: "Flèche", icone: "fr-icon-arrow-right-up-line", touche: "F" },
  { id: "cadre", nom: "Encadré", icone: "fr-icon-rectangle-line", touche: "C" },
  { id: "numero", nom: "Numéro", icone: "fr-icon-list-ordered", touche: "N" },
  { id: "texte", nom: "Texte", icone: "fr-icon-font-size", touche: "T" },
  { id: "flou", nom: "Flouter", icone: "fr-icon-eye-off-line", touche: "B" },
];
const TOUCHES: Record<string, Outil> = { f: "fleche", c: "cadre", n: "numero", t: "texte", b: "flou", escape: "choisir" };

/** Une forme, à l'écran (§IMAGE-ANNOTER-DESSIN dessine la même chose dans le fichier). */
function Dessin({ f, l, h, choisie, pavés }: { f: Forme; l: number; h: number; choisie: boolean; pavés: string }) {
  const t = tailles(l, h, f.epaisseur);
  const halo = choisie ? <Halo f={f} l={l} h={h} /> : null;
  if (f.trace === "flou") {
    const r = rect(f);
    return (
      <g>
        <clipPath id={`flou-${f.id}`}>
          <rect x={r.x} y={r.y} width={r.l} height={r.h} />
        </clipPath>
        {pavés && <image href={pavés} width={l} height={h} clipPath={`url(#flou-${f.id})`} style={{ imageRendering: "pixelated" }} />}
        {halo}
      </g>
    );
  }
  if (f.trace === "cadre") {
    const r = rect(f);
    return (
      <g>
        {halo}
        <rect x={r.x} y={r.y} width={r.l} height={r.h} rx={t.trait * 1.5} fill="none" stroke={f.couleur} strokeWidth={t.trait} />
      </g>
    );
  }
  if (f.trace === "fleche") {
    const p = pointe(f, t.trait);
    return (
      <g>
        {halo}
        <line x1={f.x1} y1={f.y1} x2={p.fin[0]} y2={p.fin[1]} stroke={f.couleur} strokeWidth={t.trait} strokeLinecap="round" />
        <polygon points={p.coins.map((c) => c.join(",")).join(" ")} fill={f.couleur} stroke={f.couleur} strokeWidth={t.trait / 2} strokeLinejoin="round" />
      </g>
    );
  }
  if (f.trace === "numero")
    return (
      <g>
        {halo}
        <circle cx={f.x1} cy={f.y1} r={t.rayon} fill={f.couleur} stroke="#fff" strokeWidth={Math.max(1.5, t.trait / 2)} />
        <text x={f.x1} y={f.y1 + t.rayon * 0.06} textAnchor="middle" dominantBaseline="central" fill={encreSur(f.couleur)} fontWeight={700} fontSize={Math.round(t.rayon * 1.15)} fontFamily="Marianne, Arial, sans-serif">
          {f.numero}
        </text>
      </g>
    );
  const blanc = f.couleur.toLowerCase() === "#ffffff";
  return (
    <g>
      {halo}
      <text x={f.x1} y={f.y1} fill={f.couleur} stroke={blanc ? "#161616" : "#fff"} strokeWidth={Math.max(2, t.police / 5)} paintOrder="stroke" strokeLinejoin="round" fontWeight={700} fontSize={t.police} fontFamily="Marianne, Arial, sans-serif" style={{ whiteSpace: "pre" }}>
        {f.texte || "Texte"}
      </text>
    </g>
  );
}

/** Le contour pointillé de la forme choisie. */
function Halo({ f, l, h }: { f: Forme; l: number; h: number }) {
  const t = tailles(l, h, f.epaisseur);
  const m = t.trait * 2 + 4;
  let r = rect(f);
  if (f.trace === "numero") r = { x: f.x1 - t.rayon, y: f.y1 - t.rayon, l: t.rayon * 2, h: t.rayon * 2 };
  if (f.trace === "texte") r = { x: f.x1, y: f.y1 - t.police, l: Math.max(1, (f.texte || "Texte").length) * t.police * 0.6, h: t.police * 1.2 };
  const trait = Math.max(1.5, Math.min(l, h) / 500);
  return <rect className="annoter-halo" x={r.x - m} y={r.y - m} width={r.l + 2 * m} height={r.h + 2 * m} rx={m / 2} fill="none" strokeWidth={trait} strokeDasharray={`${trait * 4} ${trait * 3}`} />;
}

function Atelier({ fichier, onNouvelle }: { fichier: File; onNouvelle: () => void }) {
  const url = useAdresseFichier(fichier);
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [pavés, setPavés] = useState("");
  const [formes, setFormesBrut] = useState<Forme[]>([]);
  const historique = useRef<Forme[][]>([]);
  const [outil, setOutil] = useState<Outil>("fleche");
  const [couleur, setCouleur] = useState(COULEURS[0].valeur);
  const [epaisseur, setEpaisseur] = useState<Epaisseur>(2);
  const [choisie, setChoisie] = useState<number | null>(null);
  const [geste, setGeste] = useState<{ forme: Forme; depart?: [number, number]; neuve: boolean } | null>(null);
  const [format, setFormat] = useState<"image/png" | "image/jpeg">(/jpe?g$/i.test(fichier.type) ? "image/jpeg" : "image/png");
  const [sortie, setSortie] = useState<Uint8Array | null>(null);
  const [copie, setCopie] = useState("");
  const svg = useRef<SVGSVGElement>(null);
  const champTexte = useRef<HTMLInputElement>(null);
  const t = useTravail();
  const l = img?.naturalWidth ?? 0;
  const h = img?.naturalHeight ?? 0;

  useEffect(() => {
    if (!url) return;
    const i = new Image();
    i.onload = () => {
      setImg(i);
      void import("../technique/annotation").then(({ pixellisee }) => setPavés(pixellisee(i, i.naturalWidth, i.naturalHeight).toDataURL("image/png")));
    };
    i.src = url;
  }, [url]);

  /** Chaque changement s'empile : Ctrl + Z revient en arrière. */
  const setFormes = (f: Forme[]) => {
    historique.current = [...historique.current.slice(-60), formes];
    setFormesBrut(f);
    setSortie(null);
  };
  const annuler = () => {
    const avant = historique.current.pop();
    if (avant) {
      setFormesBrut(avant);
      setChoisie(null);
      setSortie(null);
    }
  };
  const forme = formes.find((f) => f.id === choisie);
  const modifier = (m: Partial<Forme>) => forme && setFormes(formes.map((f) => (f.id === forme.id ? { ...f, ...m } : f)));
  const effacer = () => {
    if (!forme) return;
    setFormes(formes.filter((f) => f.id !== forme.id));
    setChoisie(null);
  };

  useEffect(() => {
    const touche = (e: KeyboardEvent) => {
      const cible = e.target as HTMLElement;
      if (cible.closest("input, textarea, select, [contenteditable=true]")) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        annuler();
      } else if ((e.key === "Delete" || e.key === "Backspace") && forme) {
        e.preventDefault();
        effacer();
      } else if (!e.ctrlKey && !e.metaKey && !e.altKey && TOUCHES[e.key.toLowerCase()]) {
        setOutil(TOUCHES[e.key.toLowerCase()]);
        if (e.key === "Escape") setChoisie(null);
      }
    };
    window.addEventListener("keydown", touche);
    return () => window.removeEventListener("keydown", touche);
  });

  const point = (e: PE): [number, number] => {
    const m = svg.current!.getScreenCTM()!.inverse();
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m);
    return [Math.max(0, Math.min(l, p.x)), Math.max(0, Math.min(h, p.y))];
  };
  const appui = (e: PE<SVGSVGElement>) => {
    if (!img || e.button !== 0) return;
    const [x, y] = point(e);
    const sous = formeSous(formes, x, y, l, h);
    if (outil === "choisir" || (sous && sous.id === choisie)) {
      setChoisie(sous?.id ?? null);
      if (sous) {
        e.currentTarget.setPointerCapture(e.pointerId);
        setGeste({ forme: sous, depart: [x, y], neuve: false });
      }
      return;
    }
    e.currentTarget.setPointerCapture(e.pointerId);
    const id = Math.max(0, ...formes.map((f) => f.id)) + 1;
    const f: Forme = { id, trace: outil, x1: x, y1: y, x2: x, y2: y, couleur, epaisseur };
    if (outil === "numero") f.numero = numeroSuivant(formes);
    if (outil === "texte") f.texte = "";
    setGeste({ forme: f, neuve: true });
  };
  const glisse = (e: PE<SVGSVGElement>) => {
    if (!geste) return;
    const [x, y] = point(e);
    if (geste.neuve) {
      if (geste.forme.trace === "numero" || geste.forme.trace === "texte") setGeste({ ...geste, forme: { ...geste.forme, x1: x, y1: y, x2: x, y2: y } });
      else setGeste({ ...geste, forme: { ...geste.forme, x2: x, y2: y } });
    } else if (geste.depart) {
      const base = formes.find((f) => f.id === geste.forme.id)!;
      setGeste({ ...geste, forme: deplacee(base, x - geste.depart[0], y - geste.depart[1]) });
    }
  };
  const lache = () => {
    if (!geste) return;
    const f = geste.forme;
    setGeste(null);
    if (geste.neuve) {
      if (!assezGrande(f, tailles(l, h, f.epaisseur).trait)) return;
      setFormes([...formes, f]);
      setChoisie(f.id);
      if (f.trace === "texte") window.setTimeout(() => champTexte.current?.focus(), 0);
    } else if (f.x1 !== formes.find((g) => g.id === f.id)?.x1 || f.y1 !== formes.find((g) => g.id === f.id)?.y1) {
      setFormes(formes.map((g) => (g.id === f.id ? f : g)));
    }
  };
  const affichees = useMemo(() => {
    if (!geste) return formes;
    return geste.neuve ? [...formes, geste.forme] : formes.map((f) => (f.id === geste.forme.id ? geste.forme : f));
  }, [formes, geste]);

  const exporter = () =>
    void t.lancer(async () => {
      const { imageAnnotee } = await import("../technique/annotation");
      setSortie(await imageAnnotee(img!, formes.filter((f) => f.trace !== "texte" || f.texte), format));
    });
  const copier = async () => {
    try {
      const { imageAnnotee } = await import("../technique/annotation");
      const png = await imageAnnotee(img!, formes.filter((f) => f.trace !== "texte" || f.texte), "image/png");
      await navigator.clipboard.write([new ClipboardItem({ "image/png": new Blob([png as BlobPart], { type: "image/png" }) })]);
      setCopie("Image copiée : collez-la dans un courriel ou un document (Ctrl + V).");
    } catch {
      setCopie("La copie n'est pas permise ici : téléchargez l'image.");
    }
  };

  const couleurActive = forme ? forme.couleur : couleur;
  const epaisseurActive = forme ? forme.epaisseur : epaisseur;
  const nom = fichier.name.replace(/\.[^.]+$/, "");
  return (
    <>
      <div className="annoter-barre" role="toolbar" aria-label="Tracés">
        <div className="annoter-groupe">
          {OUTILS.map((o) => (
            <button key={o.id} type="button" className={`annoter-outil ${o.icone}${outil === o.id ? " annoter-outil--choisi" : ""}`} aria-pressed={outil === o.id} title={`${o.nom} (${o.touche})`} onClick={() => setOutil(o.id)}>
              <span className="annoter-outil__nom">{o.nom}</span>
            </button>
          ))}
        </div>
        <div className="annoter-groupe" role="group" aria-label="Couleur">
          {COULEURS.map((c) => (
            <button key={c.valeur} type="button" className={`annoter-couleur${couleurActive === c.valeur ? " annoter-couleur--choisie" : ""}`} style={{ background: c.valeur }} aria-pressed={couleurActive === c.valeur} title={c.nom} aria-label={c.nom} onClick={() => { setCouleur(c.valeur); modifier({ couleur: c.valeur }); }} />
          ))}
        </div>
        <div className="annoter-groupe" role="group" aria-label="Épaisseur">
          {([1, 2, 3] as Epaisseur[]).map((e) => (
            <button key={e} type="button" className={`annoter-epaisseur${epaisseurActive === e ? " annoter-outil--choisi" : ""}`} aria-pressed={epaisseurActive === e} title={["", "Fin", "Moyen", "Épais"][e]} aria-label={["", "Fin", "Moyen", "Épais"][e]} onClick={() => { setEpaisseur(e); modifier({ epaisseur: e }); }}>
              <span style={{ height: e * 2 + 1 }} />
            </button>
          ))}
        </div>
        <div className="annoter-groupe">
          <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline fr-icon-arrow-go-back-line fr-btn--icon-left" disabled={!historique.current.length} onClick={annuler} title="Annuler (Ctrl + Z)">
            Annuler
          </button>
          <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline fr-icon-delete-line fr-btn--icon-left" disabled={!forme} onClick={effacer} title="Effacer la forme choisie (Suppr)">
            Effacer
          </button>
        </div>
      </div>
      <div className="annoter-toile">
        {img ? (
          <div className="annoter-cadre" style={{ maxWidth: l }}>
          <svg ref={svg} viewBox={`0 0 ${l} ${h}`} style={{ aspectRatio: `${l} / ${h}` }} className={`annoter-svg annoter-svg--${outil}`} onPointerDown={appui} onPointerMove={glisse} onPointerUp={lache} onPointerCancel={lache} role="img" aria-label={`${fichier.name}, ${formes.length} annotation${formes.length > 1 ? "s" : ""}`} onDoubleClick={() => forme?.trace === "texte" && champTexte.current?.focus()}>
            <image href={url} width={l} height={h} />
            {affichees.map((f) => (
              <Dessin key={f.id} f={f} l={l} h={h} choisie={f.id === choisie && !geste?.neuve} pavés={pavés} />
            ))}
          </svg>
          {forme?.trace === "texte" && !geste && (
            // Le texte se tape sur l'image, juste sous l'endroit où il s'affiche (la page ne bouge pas).
            <input
              ref={champTexte}
              className="fr-input annoter-saisie"
              style={{ left: `${Math.min(70, (forme.x1 / l) * 100)}%`, top: `${Math.min(92, (forme.y1 / h) * 100)}%` }}
              aria-label="Texte à afficher"
              value={forme.texte ?? ""}
              placeholder="Tapez le texte, puis Entrée"
              onFocus={() => (historique.current = [...historique.current.slice(-60), formes])}
              onChange={(e) => {
                setFormesBrut(formes.map((f) => (f.id === forme.id ? { ...f, texte: e.target.value } : f)));
                setSortie(null);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === "Escape") {
                  e.currentTarget.blur();
                  setOutil("choisir");
                  setChoisie(null);
                }
              }}
            />
          )}
          </div>
        ) : (
          <p className="fr-hint-text">Ouverture de l'image…</p>
        )}
      </div>
      <p className="fr-hint-text fr-mt-1w">
        Tirez sur l'image pour tracer ; un clic sur une forme la choisit (on la déplace, on change sa couleur, Suppr l'efface). Le flou est définitif dans l'image enregistrée.
      </p>
      <div className="outil-actions">
        <div className="fr-select-group fr-mb-0 annoter-format">
          <label className="fr-label fr-sr-only" htmlFor="annoter-format">Format</label>
          <select id="annoter-format" className="fr-select" value={format} onChange={(e) => { setFormat(e.target.value as typeof format); setSortie(null); }}>
            <option value="image/png">PNG (net, pour une capture)</option>
            <option value="image/jpeg">JPEG (plus léger, pour une photo)</option>
          </select>
        </div>
        <button type="button" className="fr-btn fr-icon-download-line fr-btn--icon-left" disabled={!img || t.occupe} onClick={exporter}>
          Enregistrer l'image
        </button>
        <button type="button" className="fr-btn fr-btn--secondary fr-icon-clipboard-line fr-btn--icon-left" disabled={!img} onClick={() => void copier()}>
          Copier l'image
        </button>
        <button type="button" className="fr-btn fr-btn--tertiary fr-icon-image-add-line fr-btn--icon-left" onClick={onNouvelle}>
          Autre image
        </button>
      </div>
      {copie && <p className="fr-text--sm fr-mt-1w" role="status">{copie}</p>}
      {t.avance && <Avance {...t.avance} />}
      {t.erreur && <p className="fr-error-text">{t.erreur}</p>}
      {sortie && <Resultat octets={sortie} nom={`${nom} annotée.${format === "image/png" ? "png" : "jpg"}`} type={format} />}
    </>
  );
}

export default function AnnoterImage({ fichiers }: ProprietesOutil) {
  const [fichier, setFichier] = useState<File | null>(fichiers[0] ?? null);
  useCollerImages((f) => setFichier(f[0]), !fichier);
  if (!fichier)
    return (
      <>
        <Depot accepte={["image"]} onFichiers={(f) => setFichier(f[0])} />
        <p className="fr-hint-text fr-mt-1w">
          Le plus simple : faites votre capture (touches Windows + Maj + S), revenez ici et collez-la avec <kbd>Ctrl</kbd> + <kbd>V</kbd>.
        </p>
      </>
    );
  return <Atelier key={`${fichier.name}-${fichier.size}-${fichier.lastModified}`} fichier={fichier} onNouvelle={() => setFichier(null)} />;
}
