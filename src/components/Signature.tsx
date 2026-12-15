/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §SIGNATURE-VUE — 0.72.0 : signer un document de sa main (§SIGNATURE-POSTE).
 *   - « Ma signature » : la dessiner (souris, stylet, doigt) ou importer une photo ou un scan ; le
 *     papier devient transparent, le trait est recadré. Elle reste sur ce poste.
 *   - « Signer » (ruban) : pose la signature au curseur, décalée à droite comme un bloc de signature,
 *     avec le jour. Seul le signataire voit l'image ; les autres voient « Signé par … le … ».
 */
import { NodeViewProps, NodeViewWrapper } from "@tiptap/react";
import type { Editor } from "@tiptap/core";
import { PointerEvent as EvtPointeur, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { useMagasin } from "../donnees/magasin";
import { nomAgent } from "../lib/agents";
import { aujourdhuiIso, dateEnLettres } from "../lib/papierEnTete";
import { abonnerSignature, AttrsSignature, detourer, ecrireSignature, lireSignature, Signature, texteSignature } from "../lib/signature";
import { BulleFlottante } from "./BulleFlottante";
import { Fenetre } from "./Fenetre";

/** La signature de cet agent sur ce poste, tenue à jour. */
export function useMaSignature(email: string): Signature | null {
  const brut = useSyncExternalStore(abonnerSignature, () => (email ? localStorage.getItem(`pilotage-dpm:signature:${email.trim().toLowerCase()}`) : null));
  return brut ? lireSignature(email) : null;
}

/** Une image (fichier ou dessin) ramenée à une signature détourée, au plus 900 px de large. */
async function versSignature(source: CanvasImageSource, largeur: number, hauteur: number): Promise<Signature | null> {
  const k = Math.min(1, 900 / largeur);
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(largeur * k));
  c.height = Math.max(1, Math.round(hauteur * k));
  const g = c.getContext("2d")!;
  g.drawImage(source, 0, 0, c.width, c.height);
  const donnees = g.getImageData(0, 0, c.width, c.height);
  const d = detourer(donnees.data, c.width, c.height);
  if (!d) return null;
  const sortie = document.createElement("canvas");
  sortie.width = d.largeur;
  sortie.height = d.hauteur;
  const plein = new ImageData(d.pixels as Uint8ClampedArray<ArrayBuffer>, c.width, c.height);
  g.putImageData(plein, 0, 0);
  sortie.getContext("2d")!.drawImage(c, d.x, d.y, d.largeur, d.hauteur, 0, 0, d.largeur, d.hauteur);
  return { png: sortie.toDataURL("image/png"), largeurPx: d.largeur, hauteurPx: d.hauteur };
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
      const s = await versSignature(image, image.width, image.height);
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

/** Le bouton « Signer » du ruban. */
export function BoutonSigner({ editeur }: { editeur: Editor | null }) {
  const m = useMagasin();
  const email = m.moi?.email ?? m.session.email;
  const signature = useMaSignature(email);
  const [ancre, setAncre] = useState<HTMLElement | null>(null);
  const [fenetre, setFenetre] = useState(false);
  const poser = () => {
    if (!editeur) return;
    const attrs: AttrsSignature = { email, nom: nomAgent(m.moi) || email, le: aujourdhuiIso(), largeur: 4.5 };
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
        onClick={(e) => (signature ? setAncre(ancre ? null : e.currentTarget) : setFenetre(true))}
      >
        <span className="fr-icon-quill-pen-line fr-icon--sm" aria-hidden="true" />
        <span className="ruban__texte">Signer</span>
      </button>
      {ancre && signature && (
        <BulleFlottante ancre={ancre} titre="Signer" onFermer={() => setAncre(null)} largeur={18}>
          <p className="bulle-flottante__titre">Signer de votre main</p>
          <img className="signature__apercu" src={signature.png} alt="Votre signature" />
          <p className="fr-text--xs texte-discret fr-mb-1w">Posée au curseur, avec la date du jour. Vos collègues verront « Signé par {nomAgent(m.moi) || "vous"} ».</p>
          <div className="signature__boutons">
            <button type="button" className="fr-btn fr-btn--sm" onClick={poser}>Signer ici</button>
            <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline" onClick={() => { setAncre(null); setFenetre(true); }}>Changer</button>
          </div>
        </BulleFlottante>
      )}
      {/* Hors du ruban (collé en haut, il enfermerait la fenêtre) : posée sur la page entière. */}
      {fenetre && createPortal(<FenetreSignature email={email} onFermer={() => setFenetre(false)} onEnregistree={() => window.setTimeout(poser, 0)} />, document.body)}
    </>
  );
}

/** La signature dans la page : l'image chez le signataire, « Signé par … » chez les autres. */
export function VueSignature({ node, selected }: NodeViewProps) {
  const a = node.attrs as AttrsSignature;
  const m = useMagasin();
  const moi = (m.moi?.email ?? m.session.email).trim().toLowerCase() === a.email.trim().toLowerCase();
  const s = useMaSignature(moi ? a.email : "");
  return (
    <NodeViewWrapper as="div" className={`signature-ecrit${selected ? " est-choisie" : ""}`} data-drag-handle="">
      {s ? (
        <img src={s.png} alt={`Signature de ${a.nom}`} style={{ width: `${a.largeur || 4.5}cm` }} draggable={false} />
      ) : (
        <span className="signature-ecrit__texte" title={moi ? "Votre signature n'est pas sur ce poste : « Signer » dans le ruban pour la dessiner." : "L'image de la signature n'est visible que sur le poste du signataire."}>
          {texteSignature(a, dateEnLettres)}
        </span>
      )}
    </NodeViewWrapper>
  );
}
