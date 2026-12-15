/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §SIGNATURE-VUE — 0.72.0 : signer un document de sa main (§SIGNATURE-POSTE).
 *   - « Ma signature » : la dessiner (souris, stylet, doigt) ou importer une photo ou un scan ; le
 *     papier devient transparent, le trait est recadré. Elle reste sur ce poste.
 *   - « Signer » (ruban) : pose la signature au curseur, décalée à droite comme un bloc de signature,
 *     avec le jour. Seul le signataire voit l'image ; les autres voient « Signé par … le … ».
 *   - 0.74.0 (souhait de Clément, « comme dans Adobe ») : « Tracer la zone » ; on dessine à la souris le
 *     cadre où va la signature, n'importe où sur la page. Elle passe par-dessus le texte ; on la déplace
 *     ensuite en la faisant glisser, et on change sa taille par son coin.
 */
import { NodeViewProps, NodeViewWrapper } from "@tiptap/react";
import type { Editor } from "@tiptap/core";
import { PointerEvent as EvtPointeur, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { useMagasin } from "../donnees/magasin";
import { nomAgent } from "../lib/agents";
import { aujourdhuiIso, dateEnLettres } from "../lib/papierEnTete";
import { abonnerSignature, AttrsSignature, detourer, ecrireOptionsSignature, ecrireSignature, lireOptionsSignature, lireSignature, OptionsSignature, PlaceDuNom, Signature, texteHorodatage, texteSignature } from "../lib/signature";
import { BulleFlottante } from "./BulleFlottante";
import { Fenetre } from "./Fenetre";

/** La signature de cet agent sur ce poste, tenue à jour. */
export function useMaSignature(email: string): Signature | null {
  const brut = useSyncExternalStore(abonnerSignature, () => (email ? localStorage.getItem(`pilotage-dpm:signature:${email.trim().toLowerCase()}`) : null));
  return brut ? lireSignature(email) : null;
}

/**
 * Une image (fichier ou dessin) ramenée à une signature détourée, au plus 900 px de large.
 * 0.74.0 : un fichier est détouré à sa pleine taille (jusqu'à 2 400 px), puis seulement réduit : sur une
 * page A4 scannée, la signature n'occupe qu'un coin, et elle restait floue une fois toute la page réduite.
 */
async function versSignature(source: CanvasImageSource, largeur: number, hauteur: number, nettoyer = false): Promise<Signature | null> {
  const k = Math.min(1, (nettoyer ? 2400 : 900) / largeur);
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(largeur * k));
  c.height = Math.max(1, Math.round(hauteur * k));
  const g = c.getContext("2d")!;
  g.drawImage(source, 0, 0, c.width, c.height);
  const donnees = g.getImageData(0, 0, c.width, c.height);
  const d = detourer(donnees.data, c.width, c.height, nettoyer);
  if (!d) return null;
  const r = Math.min(1, 900 / d.largeur);
  const sortie = document.createElement("canvas");
  sortie.width = Math.max(1, Math.round(d.largeur * r));
  sortie.height = Math.max(1, Math.round(d.hauteur * r));
  const plein = new ImageData(d.pixels as Uint8ClampedArray<ArrayBuffer>, c.width, c.height);
  g.putImageData(plein, 0, 0);
  const gs = sortie.getContext("2d")!;
  gs.imageSmoothingQuality = "high";
  gs.drawImage(c, d.x, d.y, d.largeur, d.hauteur, 0, 0, sortie.width, sortie.height);
  return { png: sortie.toDataURL("image/png"), largeurPx: sortie.width, hauteurPx: sortie.height };
}

/** La fenêtre « Ma signature » : dessiner, importer, garder ou effacer. */
export function FenetreSignature({ email, onFermer, onEnregistree }: { email: string; onFermer: () => void; onEnregistree?: () => void }) {
  const actuelle = useMaSignature(email);
  const toile = useRef<HTMLCanvasElement>(null);
  const [mode, setMode] = useState<"dessin" | "import">("dessin");
  const [proposee, setProposee] = useState<Signature | null>(null);
  const [traits, setTraits] = useState(0);
  const [erreur, setErreur] = useState("");
  const dernier = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    const c = toile.current;
    if (!c) return;
    const g = c.getContext("2d")!;
    g.fillStyle = "#fff";
    g.fillRect(0, 0, c.width, c.height);
  }, [mode]);

  const point = (e: EvtPointeur<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: ((e.clientX - r.left) * e.currentTarget.width) / r.width, y: ((e.clientY - r.top) * e.currentTarget.height) / r.height };
  };
  const tracer = (e: EvtPointeur<HTMLCanvasElement>) => {
    if (!dernier.current) return;
    const p = point(e);
    const g = e.currentTarget.getContext("2d")!;
    // L'épaisseur suit un peu la pression du stylet (2,5 à 4,5 px), comme une plume.
    g.lineWidth = 2.5 + 2 * (e.pressure || 0.5);
    g.lineCap = "round";
    g.lineJoin = "round";
    g.strokeStyle = "#1b1b5e";
    g.beginPath();
    g.moveTo(dernier.current.x, dernier.current.y);
    g.lineTo(p.x, p.y);
    g.stroke();
    dernier.current = p;
  };
  const effacer = () => {
    const c = toile.current;
    if (!c) return;
    const g = c.getContext("2d")!;
    g.fillStyle = "#fff";
    g.fillRect(0, 0, c.width, c.height);
    setTraits(0);
    setProposee(null);
  };
  const importer = async (fichier: File | undefined) => {
    setErreur("");
    if (!fichier) return;
    try {
      // 0.73.2 : un scan en PDF aussi ; sa première page est dessinée en image (200 points par pouce).
      let image: CanvasImageSource & { width: number; height: number };
      if (fichier.type === "application/pdf" || /\.pdf$/i.test(fichier.name)) {
        const { ouvrirPdf, dessinerPage } = await import("../technique/numerisation");
        const doc = await ouvrirPdf(new Uint8Array(await fichier.arrayBuffer()));
        try {
          image = await dessinerPage(await doc.getPage(1), 200);
        } finally {
          void doc.fermer();
        }
      } else image = await createImageBitmap(fichier);
      const s = await versSignature(image, image.width, image.height, true);
      if (!s) setErreur("Je ne trouve pas de trait sur cette image : essayez une photo plus contrastée, sur papier blanc.");
      setProposee(s);
    } catch {
      setErreur("Ce fichier n'a pas pu être lu (formats acceptés : PNG, JPEG, PDF).");
    }
  };
  const garder = async () => {
    let s = proposee;
    if (mode === "dessin" && toile.current) s = await versSignature(toile.current, toile.current.width, toile.current.height);
    if (!s) return setErreur("La signature est vide.");
    ecrireSignature(email, s);
    onEnregistree?.();
    onFermer();
  };

  return (
    <Fenetre titre="Ma signature" onFermer={onFermer}>
      <p className="fr-text--sm">
        Elle reste <strong>sur ce poste</strong>, jamais dans Grist : vos collègues ne peuvent pas la copier. Dans un document signé, eux voient « Signé par … » à sa place ; c'est vous qui téléchargez le PDF ou le Word signé.
      </p>
      {actuelle && !proposee && traits === 0 && (
        <div className="signature__actuelle">
          <span className="fr-text--xs texte-discret">Signature actuelle</span>
          <img src={actuelle.png} alt="Votre signature actuelle" />
        </div>
      )}
      <div className="fr-segmented fr-segmented--sm fr-mb-2w">
        <div className="fr-segmented__elements">
          {(["dessin", "import"] as const).map((m) => (
            <div key={m} className="fr-segmented__element">
              <input type="radio" id={`signature-${m}`} name="signature-mode" checked={mode === m} onChange={() => { setMode(m); setProposee(null); setTraits(0); setErreur(""); }} />
              <label className={`fr-label ${m === "dessin" ? "fr-icon-ball-pen-line" : "fr-icon-image-line"}`} htmlFor={`signature-${m}`}>{m === "dessin" ? "La dessiner" : "Importer un fichier"}</label>
            </div>
          ))}
        </div>
      </div>
      {mode === "dessin" ? (
        <div className="signature__zone">
          <canvas
            ref={toile}
            width={900}
            height={300}
            className="signature__toile"
            aria-label="Zone de signature : signez avec la souris, un stylet ou le doigt"
            onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); dernier.current = point(e); setTraits((t) => t + 1); }}
            onPointerMove={tracer}
            onPointerUp={() => (dernier.current = null)}
            onPointerCancel={() => (dernier.current = null)}
          />
          <span className="signature__ligne" aria-hidden="true" />
          {traits === 0 && <span className="signature__invite" aria-hidden="true">Signez ici</span>}
        </div>
      ) : (
        <div className="fr-upload-group fr-mb-2w">
          <label className="fr-label" htmlFor="signature-fichier">
            Une photo ou un scan de votre signature, sur papier blanc (PNG, JPEG ou PDF)
            <span className="fr-hint-text">Le papier devient transparent et l'image est recadrée sur le trait. Pour un PDF, la première page est prise : qu'elle ne porte que la signature.</span>
          </label>
          <input className="fr-upload" type="file" id="signature-fichier" accept="image/png,image/jpeg,application/pdf,.pdf" onChange={(e) => void importer(e.target.files?.[0])} />
          {proposee && <div className="signature__actuelle signature__actuelle--nouvelle"><img src={proposee.png} alt="Aperçu de la signature importée" /></div>}
        </div>
      )}
      {erreur && <p className="fr-error-text">{erreur}</p>}
      <ul className="fr-btns-group fr-btns-group--inline-md fr-btns-group--right fr-mt-2w">
        {actuelle && (
          <li>
            <button type="button" className="fr-btn fr-btn--tertiary-no-outline fr-icon-delete-line fr-btn--icon-left" onClick={() => { ecrireSignature(email, null); onFermer(); }}>
              Effacer de ce poste
            </button>
          </li>
        )}
        {mode === "dessin" && <li><button type="button" className="fr-btn fr-btn--secondary" disabled={traits === 0} onClick={effacer}>Recommencer</button></li>}
        <li><button type="button" className="fr-btn" disabled={mode === "dessin" ? traits === 0 : !proposee} onClick={() => void garder()}>Garder cette signature</button></li>
      </ul>
    </Fenetre>
  );
}

const PX_CM = 96 / 2.54;

/** L'échelle d'affichage de la feuille (1 à 100 %), pour passer des pixels de l'écran aux centimètres. */
function echelleDe(el: HTMLElement) {
  return el.offsetWidth ? el.getBoundingClientRect().width / el.offsetWidth : 1;
}

/**
 * Le tracé du cadre : un voile sur tout l'écran, une croix pour curseur, le cadre qui suit la souris.
 * Au lâcher, la signature est accrochée au bloc du document qui se trouve à la hauteur du cadre, puis
 * placée exactement dans le cadre (centrée, sans être déformée).
 */
function TracerZone({ editeur, attrs, ratio, onFin }: { editeur: Editor; attrs: AttrsSignature; ratio: number; onFin: () => void }) {
  const [cadre, setCadre] = useState<{ x0: number; y0: number; x1: number; y1: number } | null>(null);
  useEffect(() => {
    const clavier = (e: KeyboardEvent) => e.key === "Escape" && onFin();
    window.addEventListener("keydown", clavier);
    return () => window.removeEventListener("keydown", clavier);
  }, [onFin]);

  const poser = (c: { x0: number; y0: number; x1: number; y1: number }) => {
    const vue = editeur.view;
    const page = vue.dom as HTMLElement;
    const zone = page.getBoundingClientRect();
    const echelle = echelleDe(page);
    let gauche = Math.min(c.x0, c.x1), haut = Math.min(c.y0, c.y1);
    let l = Math.abs(c.x1 - c.x0), h = Math.abs(c.y1 - c.y0);
    // Un simple clic : un cadre de 4,5 cm, là où on a cliqué.
    if (l < 12 && h < 12) { l = 4.5 * PX_CM * echelle; h = l / ratio; }
    // L'image tient dans le cadre, sans être déformée, centrée.
    const largeur = Math.min(l, h * ratio);
    gauche += (l - largeur) / 2;
    haut += (h - largeur / ratio) / 2;
    // Le bloc du document à cette hauteur (jamais avant l'en-tête).
    const fin = vue.state.doc.content.size;
    let pos = fin;
    vue.state.doc.forEach((n, p) => {
      const dom = vue.nodeDOM(p) as HTMLElement | null;
      if (pos !== fin || !dom?.getBoundingClientRect) return;
      if (dom.getBoundingClientRect().bottom > haut) pos = n.type.name === "enTete" ? p + n.nodeSize : p;
    });
    const cm = (px: number) => Math.round((px / echelle / PX_CM) * 100) / 100;
    editeur.chain().insertContentAt(pos, { type: "signature", attrs: { ...attrs, largeur: cm(largeur), gauche: cm(gauche - zone.left - parseFloat(getComputedStyle(page).paddingLeft) * echelle), haut: 0 } }).setNodeSelection(pos).run();
    // La hauteur exacte se mesure une fois la signature dans la page : depuis sa propre place.
    requestAnimationFrame(() => {
      const dom = editeur.view.nodeDOM(pos) as HTMLElement | null;
      if (!dom) return;
      const top = dom.getBoundingClientRect().top;
      const tr = editeur.state.tr.setNodeMarkup(pos, undefined, { ...editeur.state.doc.nodeAt(pos)?.attrs, haut: cm(haut - top) });
      editeur.view.dispatch(tr);
    });
  };

  return createPortal(
    <div
      className="signature-trace"
      role="application"
      aria-label="Tracez le cadre de la signature sur la page. Échap pour annuler."
      onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); setCadre({ x0: e.clientX, y0: e.clientY, x1: e.clientX, y1: e.clientY }); }}
      onPointerMove={(e) => cadre && setCadre({ ...cadre, x1: e.clientX, y1: e.clientY })}
      onPointerUp={() => { if (cadre) poser(cadre); onFin(); }}
    >
      <p className="signature-trace__consigne" aria-hidden="true">
        <span className="fr-icon-quill-pen-line fr-icon--sm" /> Tracez le cadre de la signature sur la page <kbd>Échap</kbd> pour annuler
      </p>
      {cadre && (
        <div
          className="signature-trace__cadre"
          style={{ left: Math.min(cadre.x0, cadre.x1), top: Math.min(cadre.y0, cadre.y1), width: Math.abs(cadre.x1 - cadre.x0), height: Math.abs(cadre.y1 - cadre.y0) }}
        />
      )}
    </div>,
    document.body,
  );
}

/** Le bouton « Signer » du ruban. */
export function BoutonSigner({ editeur }: { editeur: Editor | null }) {
  const m = useMagasin();
  const email = m.moi?.email ?? m.session.email;
  const signature = useMaSignature(email);
  const [ancre, setAncre] = useState<HTMLElement | null>(null);
  const [fenetre, setFenetre] = useState(false);
  const [trace, setTrace] = useState<false | "moi" | "zone">(false);
  const [options, setOptions] = useState<OptionsSignature>(lireOptionsSignature);
  const choisir = (o: Partial<OptionsSignature>) => setOptions((v) => { const n = { ...v, ...o }; ecrireOptionsSignature(n); return n; });
  // 0.75.0 : le jour et l'heure de la signature, le nom et l'horodatage selon les choix de l'agent.
  const attrsDuJour = (): AttrsSignature => {
    const t = new Date();
    return { email, nom: nomEnToutesLettres(m.moi) || email, le: aujourdhuiIso(), heure: `${String(t.getHours()).padStart(2, "0")}:${String(t.getMinutes()).padStart(2, "0")}`, largeur: 4.5, ...options };
  };
  const poser = () => {
    if (!editeur) return;
    const attrs = attrsDuJour();
    editeur.chain().focus().insertContent({ type: "signature", attrs }).run();
    setAncre(null);
  };
  return (
    <>
      <button
        type="button"
        className="ruban__bouton ruban__bouton--texte"
        aria-haspopup="dialog"
        disabled={!editeur}
        title="Signer ce document de votre main (signature gardée sur ce poste)"
        onMouseDown={(e) => e.preventDefault()}
        onClick={(e) => setAncre(ancre ? null : e.currentTarget)}
      >
        <span className="fr-icon-quill-pen-line fr-icon--sm" aria-hidden="true" />
        <span className="ruban__texte">Signer</span>
      </button>
      {ancre && (
        <BulleFlottante ancre={ancre} titre="Signer" onFermer={() => setAncre(null)} largeur={19}>
          <p className="bulle-flottante__titre">Signer de votre main</p>
          {signature ? (
            <>
              <img className="signature__apercu" src={signature.png} alt="Votre signature" />
              <ChoixMentions options={options} onChoix={choisir} />
              <p className="fr-text--xs texte-discret fr-mb-1w">Tracez son cadre sur la page, ou posez-la au curseur. Vos collègues verront « Signé par {nomAgent(m.moi) || "vous"} ».</p>
              <div className="signature__boutons">
                <button type="button" className="fr-btn fr-btn--sm fr-icon-crop-line fr-btn--icon-left" onClick={() => { setAncre(null); setTrace("moi"); }}>Tracer la zone</button>
                <button type="button" className="fr-btn fr-btn--sm fr-btn--secondary" onClick={poser}>Au curseur</button>
                <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline" onClick={() => { setAncre(null); setFenetre(true); }}>Changer</button>
              </div>
            </>
          ) : (
            <div className="signature__boutons fr-mb-1w">
              <button type="button" className="fr-btn fr-btn--sm fr-icon-ball-pen-line fr-btn--icon-left" onClick={() => { setAncre(null); setFenetre(true); }}>Créer ma signature</button>
            </div>
          )}
          {/* la zone (§SIGNATURE-ZONE) qui prend la signature de qui ouvre le document. */}
          <div className="signature__zone-reactive">
            <p className="bulle-flottante__titre">Zone de signature</p>
            <p className="fr-text--xs texte-discret fr-mb-1w">Pour un modèle ou un document que plusieurs agents signent : la signature de qui l'ouvre s'y pose d'elle-même, avec son nom et l'heure. S'ils sont plusieurs à l'avoir ouvert en même temps, elle attend.</p>
            <button type="button" className="fr-btn fr-btn--sm fr-btn--secondary fr-icon-crop-line fr-btn--icon-left" onClick={() => { setAncre(null); setTrace("zone"); }}>Tracer une zone de signature</button>
          </div>
        </BulleFlottante>
      )}
      {/* Hors du ruban (collé en haut, il enfermerait la fenêtre) : posée sur la page entière. */}
      {trace && editeur && (trace === "zone" || signature) && (
        <TracerZone
          editeur={editeur}
          attrs={trace === "zone" ? { ...attrsDuJour(), email: "", nom: "", le: "", heure: "" } : attrsDuJour()}
          ratio={signature ? signature.largeurPx / Math.max(1, signature.hauteurPx) : 3}
          onFin={() => setTrace(false)}
        />
      )}
      {fenetre && createPortal(<FenetreSignature email={email} onFermer={() => setFenetre(false)} onEnregistree={() => window.setTimeout(() => setTrace("moi"), 0)} />, document.body)}
    </>
  );
}

/** « Prénom NOM », comme sous une signature administrative. */
function nomEnToutesLettres(a: { prenom?: string; nom?: string } | undefined) {
  return a ? `${a.prenom ?? ""} ${(a.nom ?? "").toLocaleUpperCase("fr")}`.trim() : "";
}

const PLACES: [PlaceDuNom, string][] = [["aucun", "Aucun"], ["dessus", "Au-dessus"], ["dessous", "En dessous"], ["centre", "Sur la signature"]];

/** 0.75.0 — Le nom en toutes lettres (où ?) et l'horodatage (oui ou non) : dans la bulle « Signer » et sur une signature posée. */
function ChoixMentions({ options, onChoix, compact }: { options: OptionsSignature; onChoix: (o: Partial<OptionsSignature>) => void; compact?: boolean }) {
  const id = useRef(`mentions-${Math.random().toString(36).slice(2, 8)}`).current;
  return (
    <div className={`signature-mentions${compact ? " signature-mentions--compact" : ""}`} onPointerDown={(e) => e.stopPropagation()} onMouseDown={(e) => e.preventDefault()}>
      <span className="signature-mentions__libelle">Nom en toutes lettres</span>
      <div className="signature-mentions__places" role="radiogroup" aria-label="Le nom en toutes lettres">
        {PLACES.map(([v, l]) => (
          <button key={v} type="button" role="radio" aria-checked={options.nomPlace === v} className={`signature-mentions__place${options.nomPlace === v ? " est-actif" : ""}`} onClick={() => onChoix({ nomPlace: v })}>
            {l}
          </button>
        ))}
      </div>
      <div className="fr-checkbox-group fr-checkbox-group--sm signature-mentions__horo">
        <input type="checkbox" id={id} checked={options.horodatage} onChange={(e) => onChoix({ horodatage: e.target.checked })} />
        <label className="fr-label" htmlFor={id}>Horodatage (le JJ/MM/AAAA à HHhMM)</label>
      </div>
    </div>
  );
}

/** Le nom et l'horodatage autour de la signature, à l'écran comme au PDF (§SIGNATURE-POSTE). */
function Mentions({ a, ou }: { a: AttrsSignature; ou: "dessus" | "dessous" | "centre" }) {
  const place = a.nomPlace ?? "aucun";
  const horo = a.horodatage ? texteHorodatage(a) : "";
  if (ou === "dessus") {
    if (!horo && place !== "dessus") return null;
    return (
      <span className="signature-ecrit__dessus">
        {horo && <span className="signature-ecrit__horo">{horo}</span>}
        {place === "dessus" && <span className="signature-ecrit__nom">{a.nom}</span>}
      </span>
    );
  }
  if (place !== ou) return null;
  return <span className={`signature-ecrit__${ou}`}><span className="signature-ecrit__nom">{a.nom}</span></span>;
}

/**
 * §SIGNATURE-ZONE — 0.78.0 (souhait de Clément) : qui, sur ce document, ouvre aussi le document en ce moment
 * (les autres agents, pas mes autres fenêtres). L'éditeur le dit à chaque relevé des présences.
 */
let autresPresents: string[] = [];
const abonnesPresents = new Set<() => void>();
export function signalerPresents(emails: string[], moi: string) {
  const l = [...new Set(emails.map((e) => e.trim().toLowerCase()))].filter((e) => e && e !== moi.trim().toLowerCase()).sort();
  if (l.join() === autresPresents.join()) return;
  autresPresents = l;
  abonnesPresents.forEach((f) => f());
}
/** Pour le Word : personne d'autre sur le document ? */
export const seulSurLeDocument = () => autresPresents.length === 0;
function useAutresPresents(): string[] {
  return useSyncExternalStore((f) => (abonnesPresents.add(f), () => void abonnesPresents.delete(f)), () => autresPresents);
}
const heureMaintenant = () => {
  const t = new Date();
  return `${String(t.getHours()).padStart(2, "0")}:${String(t.getMinutes()).padStart(2, "0")}`;
};

/** La signature dans la page : l'image chez le signataire, « Signé par … » chez les autres. */
export function VueSignature({ node, selected, editor, updateAttributes, getPos }: NodeViewProps) {
  const brut = node.attrs as AttrsSignature;
  const m = useMagasin();
  const monEmail = m.moi?.email ?? m.session.email;
  const maSignature = useMaSignature(brut.email ? "" : monEmail);
  const autres = useAutresPresents();
  // Une zone de signature (sans signataire) prend la signature de qui ouvre le document, s'il est seul.
  const zone = !brut.email;
  const reactive = zone && Boolean(maSignature) && autres.length === 0;
  const a: AttrsSignature = reactive ? { ...brut, email: monEmail, nom: nomEnToutesLettres(m.moi) || monEmail, le: aujourdhuiIso(), heure: heureMaintenant() } : brut;
  const moi = monEmail.trim().toLowerCase() === a.email.trim().toLowerCase();
  const s = useMaSignature(moi && !zone ? a.email : "") ?? (reactive ? maSignature : null);
  const [fenetre, setFenetre] = useState(false);
  // Pendant un glisser : la place et la taille suivent la souris ; le document n'est changé qu'au lâcher.
  const [vol, setVol] = useState<{ gauche: number; haut: number; largeur: number } | null>(null);
  const depart = useRef<{ x: number; y: number; gauche: number; haut: number; largeur: number; coin: boolean; echelle: number } | null>(null);
  // 0.76.0 (§MODELE-AUTEUR), 0.78.0 (§SIGNATURE-ZONE) : la zone de signature, quand elle ne peut pas montrer la
  // signature de qui l'ouvre : pas encore de signature sur ce poste, ou plusieurs personnes sur le document.
  if (zone && !reactive) {
    const nomsAutres = autres.map((e) => nomEnToutesLettres(m.agents.find((x) => x.email.trim().toLowerCase() === e)) || e).join(", ");
    const bouton = maSignature ? (
      <span className="signature-ecrit__emplacement signature-ecrit__emplacement--attente" title={`Aussi sur le document : ${nomsAutres}`}>
        <span className="fr-icon-quill-pen-line fr-icon--sm" aria-hidden="true" />
        <span>Zone de signature<small>Plusieurs personnes ont ouvert le document : la signature de chacun s'y pose quand il est seul.</small></span>
      </span>
    ) : (
      <button
        type="button"
        className="signature-ecrit__emplacement"
        disabled={!editor.isEditable && !m.moi}
        onPointerDown={(e) => e.stopPropagation()}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => setFenetre(true)}
      >
        <span className="fr-icon-quill-pen-line fr-icon--sm" aria-hidden="true" />
        <span>Zone de signature<small>Créez votre signature : elle s'y posera d'elle-même.</small></span>
      </button>
    );
    return (
      <NodeViewWrapper as="div" className={`signature-ecrit signature-ecrit--vide${a.gauche != null ? " signature-ecrit--posee" : ""}${selected ? " est-choisie" : ""}`}>
        {a.gauche != null ? <div className="signature-ecrit__place" style={{ left: `${a.gauche}cm`, top: `${a.haut ?? 0}cm`, width: `${a.largeur || 4.5}cm` }}>{bouton}</div> : bouton}
        {fenetre && createPortal(<FenetreSignature email={monEmail} onFermer={() => setFenetre(false)} />, document.body)}
      </NodeViewWrapper>
    );
  }
  if (a.gauche != null) {
    const place = vol ?? { gauche: Number(a.gauche) || 0, haut: Number(a.haut) || 0, largeur: Number(a.largeur) || 4.5 };
    const modifiable = editor.isEditable;
    const saisir = (coin: boolean) => (e: EvtPointeur<HTMLElement>) => {
      if (!modifiable || e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();
      e.currentTarget.setPointerCapture(e.pointerId);
      const pos = typeof getPos === "function" ? getPos() : undefined;
      if (typeof pos === "number") editor.commands.setNodeSelection(pos);
      depart.current = { x: e.clientX, y: e.clientY, ...place, coin, echelle: echelleDe(editor.view.dom as HTMLElement) * PX_CM };
    };
    const bouger = (e: EvtPointeur<HTMLElement>) => {
      const d = depart.current;
      if (!d) return;
      const dx = (e.clientX - d.x) / d.echelle, dy = (e.clientY - d.y) / d.echelle;
      setVol(d.coin ? { gauche: d.gauche, haut: d.haut, largeur: Math.max(1.5, Math.round((d.largeur + dx) * 100) / 100) } : { gauche: Math.round((d.gauche + dx) * 100) / 100, haut: Math.round((d.haut + dy) * 100) / 100, largeur: d.largeur });
    };
    const lacher = () => {
      if (!depart.current) return;
      depart.current = null;
      if (vol) updateAttributes(vol);
      setVol(null);
    };
    return (
      <NodeViewWrapper as="div" className={`signature-ecrit signature-ecrit--posee${reactive ? " signature-ecrit--zone" : ""}${selected ? " est-choisie" : ""}`} title={reactive ? "Zone de signature : la vôtre, tant que vous êtes seul sur le document. Un collègue qui l'ouvre seul y verra la sienne." : undefined}>
        <div
          className="signature-ecrit__place"
          style={{ left: `${place.gauche}cm`, top: `${place.haut}cm`, width: `${place.largeur}cm` }}
          title={modifiable ? "Faites glisser pour déplacer la signature ; son coin change sa taille. Suppr pour la retirer." : undefined}
          onPointerDown={saisir(false)}
          onPointerMove={bouger}
          onPointerUp={lacher}
          onPointerCancel={lacher}
        >
          <Mentions a={a} ou="dessus" />
          {s ? (
            <img src={s.png} alt={`Signature de ${a.nom}`} draggable={false} />
          ) : (
            <span className="signature-ecrit__texte" title={moi ? "Votre signature n'est pas sur ce poste : « Signer » dans le ruban pour la dessiner." : "L'image de la signature n'est visible que sur le poste du signataire."}>
              {texteSignature(a, dateEnLettres)}
            </span>
          )}
          <Mentions a={a} ou="centre" />
          <Mentions a={a} ou="dessous" />
          {modifiable && <span className="signature-ecrit__coin" aria-hidden="true" onPointerDown={saisir(true)} onPointerMove={bouger} onPointerUp={lacher} onPointerCancel={lacher} />}
          {modifiable && selected && moi && (
            <div className="signature-ecrit__barre">
              <ChoixMentions compact options={{ nomPlace: a.nomPlace ?? "aucun", horodatage: Boolean(a.horodatage) }} onChoix={(o) => updateAttributes(o)} />
            </div>
          )}
        </div>
      </NodeViewWrapper>
    );
  }
  return (
    <NodeViewWrapper as="div" className={`signature-ecrit signature-ecrit--fil${reactive ? " signature-ecrit--zone" : ""}${selected ? " est-choisie" : ""}`} data-drag-handle="" title={reactive ? "Zone de signature : la vôtre, tant que vous êtes seul sur le document." : undefined}>
      <Mentions a={a} ou="dessus" />
      {s ? (
        <span className="signature-ecrit__image">
          <img src={s.png} alt={`Signature de ${a.nom}`} style={{ width: `${a.largeur || 4.5}cm` }} draggable={false} />
          <Mentions a={a} ou="centre" />
        </span>
      ) : (
        <span className="signature-ecrit__texte" title={moi ? "Votre signature n'est pas sur ce poste : « Signer » dans le ruban pour la dessiner." : "L'image de la signature n'est visible que sur le poste du signataire."}>
          {texteSignature(a, dateEnLettres)}
        </span>
      )}
      <Mentions a={a} ou="dessous" />
    </NodeViewWrapper>
  );
}
