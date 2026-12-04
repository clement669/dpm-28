/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §ECRITS-IMAGES-VUE — Version 0.21.0 : une image dans un écrit.
 *
 *  - Déplacer : on attrape l'image et on la glisse ailleurs dans le texte ;
 *  - Redimensionner : les quatre poignées d'angle, proportions gardées ; la largeur ne dépasse
 *    jamais celle du texte (marges comprises) ;
 *  - Recadrer : une fenêtre montre l'image entière et le cadre gardé, à tirer par ses bords ou à
 *    déplacer ; des proportions toutes faites (carré, 4:3, 16:9) ;
 *  - Placer : à gauche, au centre, à droite, ou dans le texte (habillage : le texte coule à côté) ;
 *  - Décrire : un texte de remplacement, lu par les lecteurs d'écran et repris dans Word.
 *
 * L'image n'est pas modifiée : la taille et le recadrage sont des réglages, toujours réversibles,
 * partagés en direct comme le texte. Le fichier d'origine reste dans Grist.
 */
import { NodeViewProps, NodeViewWrapper } from "@tiptap/react";
import { PointerEvent as EvPointeur, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { adresseImage } from "../technique/images";
import { AttrsImage, PositionImage, Recadrage, reglagesDe } from "../lib/editeurProcedure";
import { BulleFlottante } from "./BulleFlottante";
import { Fenetre } from "./Fenetre";

const LIBELLES_POSITION: { p: PositionImage; libelle: string; icone: string }[] = [
  { p: "gauche", libelle: "Aligner à gauche", icone: "fr-icon-align-left" },
  { p: "centre", libelle: "Centrer", icone: "fr-icon-align-center" },
  { p: "droite", libelle: "Aligner à droite", icone: "fr-icon-align-right" },
];

/** Hauteur affichée d'une image d'une largeur donnée, recadrage compris. */
export function hauteurImage(a: Pick<AttrsImage, "largeurPx" | "hauteurPx" | "recadrage" | "largeur">): number {
  const r = a.recadrage ?? { x: 0, y: 0, l: 1, h: 1 };
  if (!a.largeurPx || !a.hauteurPx) return a.largeur * 0.66;
  return (a.largeur * (r.h * a.hauteurPx)) / (r.l * a.largeurPx);
}

/** L'image elle-même, recadrée (utilisée aussi dans la fenêtre de lecture de l'historique). */
export function ImageRecadree({ a, src, largeur }: { a: AttrsImage; src: string | null; largeur: number }) {
  const r = a.recadrage ?? { x: 0, y: 0, l: 1, h: 1 };
  const hauteur = hauteurImage({ ...a, largeur });
  const largeurImg = largeur / r.l;
  const hauteurImg = a.largeurPx ? (largeurImg * a.hauteurPx) / a.largeurPx : hauteur / r.h;
  return (
    <span className="image-ecrit__cadre" style={{ width: `${largeur}cm`, height: `${hauteur}cm` }}>
      {src ? (
        <img
          src={src}
          alt={a.alt}
          draggable={false}
          style={{ width: `${largeurImg}cm`, height: `${hauteurImg}cm`, marginLeft: `${-r.x * largeurImg}cm`, marginTop: `${-r.y * hauteurImg}cm` }}
        />
      ) : (
        <span className="image-ecrit__attente" aria-busy="true"><span className="fr-icon-image-line" aria-hidden="true" /></span>
      )}
    </span>
  );
}

export function useAdresseImage(piece: number): string | null {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    let vivant = true;
    if (piece) void adresseImage(piece).then((u) => vivant && setSrc(u)).catch(() => undefined);
    return () => {
      vivant = false;
    };
  }, [piece]);
  return src;
}

export function VueImage({ node, updateAttributes, deleteNode, selected, editor }: NodeViewProps) {
  const a = node.attrs as AttrsImage;
  const src = useAdresseImage(a.piece);
  const [largeur, setLargeur] = useState<number | null>(null);
  const [recadrer, setRecadrer] = useState(false);
  const [alt, setAlt] = useState<HTMLElement | null>(null);
  const cadre = useRef<HTMLSpanElement>(null);
  const modifiable = editor.isEditable;
  const marges = reglagesDe(editor.state.doc.attrs).marges;
  const largeurMax = Math.max(2, 21 - marges.gauche - marges.droite);
  const l = Math.min(largeur ?? a.largeur, largeurMax);

  // Redimensionner : la poignée suit la souris, l'écrit n'est modifié qu'au lâcher.
  const tirer = (sens: 1 | -1) => (e: EvPointeur) => {
    e.preventDefault();
    e.stopPropagation();
    const depart = e.clientX;
    const pxParCm = (cadre.current?.getBoundingClientRect().width ?? 1) / l;
    const lDepart = l;
    const cible = e.currentTarget as HTMLElement;
    cible.setPointerCapture(e.pointerId);
    let derniere = lDepart;
    const bouger = (ev: PointerEvent) => {
      derniere = Math.round(Math.max(1, Math.min(largeurMax, lDepart + ((ev.clientX - depart) * sens * (a.position === "centre" ? 2 : 1)) / pxParCm)) * 10) / 10;
      setLargeur(derniere);
    };
    const lacher = () => {
      cible.removeEventListener("pointermove", bouger);
      cible.removeEventListener("pointerup", lacher);
      setLargeur(null);
      if (derniere !== a.largeur) updateAttributes({ largeur: derniere });
    };
    cible.addEventListener("pointermove", bouger);
    cible.addEventListener("pointerup", lacher);
  };

  return (
    <NodeViewWrapper as="figure" className={`image-ecrit image-ecrit--${a.position}${selected ? " est-choisie" : ""}`} style={{ width: `${l}cm` }} data-drag-handle="">
      <span ref={cadre} className="image-ecrit__zone">
        <ImageRecadree a={a} src={src} largeur={l} />
        {selected && modifiable && (
          <>
            {(["nw", "ne", "sw", "se"] as const).map((c) => (
              <span key={c} className={`image-ecrit__poignee image-ecrit__poignee--${c}`} onPointerDown={tirer(c.endsWith("e") ? 1 : -1)} aria-hidden="true" />
            ))}
            {largeur !== null && <span className="image-ecrit__mesure">{l.toLocaleString("fr-FR")} cm</span>}
          </>
        )}
      </span>
      {selected && modifiable && (
        <span className="image-ecrit__outils" contentEditable={false} role="toolbar" aria-label="Réglages de l'image" onMouseDown={(e) => e.preventDefault()}>
          {LIBELLES_POSITION.map((x) => (
            <button key={x.p} type="button" className={`ruban__bouton${a.position === x.p ? " est-actif" : ""}`} aria-pressed={a.position === x.p} title={x.libelle} aria-label={x.libelle} onClick={() => updateAttributes({ position: x.p })}>
              <span className={`${x.icone} fr-icon--sm`} aria-hidden="true" />
            </button>
          ))}
          <span className="ruban__separateur" aria-hidden="true" />
          <button type="button" className={`ruban__bouton ruban__bouton--texte${a.position === "habillage-gauche" ? " est-actif" : ""}`} aria-pressed={a.position === "habillage-gauche"} title="L'image à gauche, le texte coule à sa droite" onClick={() => updateAttributes({ position: "habillage-gauche" })}>
            Texte à droite
          </button>
          <button type="button" className={`ruban__bouton ruban__bouton--texte${a.position === "habillage-droite" ? " est-actif" : ""}`} aria-pressed={a.position === "habillage-droite"} title="L'image à droite, le texte coule à sa gauche" onClick={() => updateAttributes({ position: "habillage-droite" })}>
            Texte à gauche
          </button>
          <span className="ruban__separateur" aria-hidden="true" />
          <button type="button" className="ruban__bouton" title="Recadrer" aria-label="Recadrer" onClick={() => setRecadrer(true)}>
            <span className="fr-icon-crop-line fr-icon--sm" aria-hidden="true" />
          </button>
          <button type="button" className={`ruban__bouton ruban__bouton--texte${a.alt ? "" : " ruban__bouton--a-faire"}`} title="Texte de remplacement (lu par les lecteurs d'écran)" onClick={(e) => setAlt(e.currentTarget)}>
            Alt
          </button>
          <button type="button" className="ruban__bouton" title="Supprimer l'image" aria-label="Supprimer l'image" onClick={() => deleteNode()}>
            <span className="fr-icon-delete-line fr-icon--sm" aria-hidden="true" />
          </button>
        </span>
      )}
      {alt && (
        <BulleFlottante ancre={alt} titre="Texte de remplacement" onFermer={() => setAlt(null)} largeur={20}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              updateAttributes({ alt: String(new FormData(e.currentTarget).get("alt") ?? "").trim() });
              setAlt(null);
            }}
          >
            <label className="fr-label" htmlFor="alt-image">
              Ce que montre l'image
              <span className="fr-hint-text">Lu par les lecteurs d'écran, et repris dans Word. Laissez vide pour une image décorative.</span>
            </label>
            <input id="alt-image" name="alt" className="fr-input fr-input--sm" defaultValue={a.alt} />
            <div className="bulle-flottante__actions">
              <button type="submit" className="fr-btn fr-btn--sm">Enregistrer</button>
            </div>
          </form>
        </BulleFlottante>
      )}
      {/* Hors du texte (portail) : l'éditeur ne doit pas capter les gestes de la fenêtre. */}
      {recadrer && src && createPortal(
        <FenetreRecadrage
          src={src}
          a={a}
          onAnnuler={() => setRecadrer(false)}
          onValider={(r) => {
            // La surface gardée change : on garde la même largeur affichée de l'image entière, à peu près.
            updateAttributes({ recadrage: r, largeur: Math.min(largeurMax, Math.max(1, Math.round(((a.largeur / (a.recadrage?.l ?? 1)) * (r?.l ?? 1)) * 10) / 10)) });
            setRecadrer(false);
          }}
        />,
        document.body,
      )}
    </NodeViewWrapper>
  );
}

/* ------------------------------------------------------------------------------------------------
 * §ECRITS-RECADRAGE — La fenêtre de recadrage.
 * --------------------------------------------------------------------------------------------- */

const PROPORTIONS: { nom: string; ratio: number | null }[] = [
  { nom: "Libre", ratio: null },
  { nom: "Carré", ratio: 1 },
  { nom: "4:3", ratio: 4 / 3 },
  { nom: "16:9", ratio: 16 / 9 },
];

function FenetreRecadrage({ src, a, onAnnuler, onValider }: { src: string; a: AttrsImage; onAnnuler: () => void; onValider: (r: Recadrage | null) => void }) {
  const [r, setR] = useState<Recadrage>(a.recadrage ?? { x: 0, y: 0, l: 1, h: 1 });
  const [ratio, setRatio] = useState<number | null>(null);
  const zone = useRef<HTMLDivElement>(null);
  const rapport = a.largeurPx && a.hauteurPx ? a.largeurPx / a.hauteurPx : 1;
  const borner = (x: Recadrage): Recadrage => {
    const l = Math.max(0.05, Math.min(1, x.l));
    const h = Math.max(0.05, Math.min(1, x.h));
    return { l, h, x: Math.max(0, Math.min(1 - l, x.x)), y: Math.max(0, Math.min(1 - h, x.y)) };
  };
  /** Impose des proportions (largeur / hauteur réelles) au cadre, centré sur l'actuel. */
  const imposer = (x: Recadrage, q: number | null): Recadrage => {
    if (!q) return borner(x);
    let l = x.l;
    let h = (l * rapport) / q;
    if (h > 1) {
      h = 1;
      l = (q * h) / rapport;
    }
    return borner({ l, h, x: x.x + (x.l - l) / 2, y: x.y + (x.h - h) / 2 });
  };

  const tirer = (mode: "deplacer" | "n" | "s" | "e" | "o" | "ne" | "no" | "se" | "so") => (e: EvPointeur) => {
    e.preventDefault();
    const boite = zone.current!.getBoundingClientRect();
    const depart = { x: e.clientX, y: e.clientY, r };
    const cible = e.currentTarget as HTMLElement;
    cible.setPointerCapture(e.pointerId);
    const bouger = (ev: PointerEvent) => {
      const dx = (ev.clientX - depart.x) / boite.width;
      const dy = (ev.clientY - depart.y) / boite.height;
      const o = depart.r;
      let n = { ...o };
      if (mode === "deplacer") n = { ...o, x: o.x + dx, y: o.y + dy };
      else {
        if (mode.includes("o")) n = { ...n, x: o.x + dx, l: o.l - dx };
        if (mode.includes("e")) n = { ...n, l: o.l + dx };
        if (mode.includes("n")) n = { ...n, y: o.y + dy, h: o.h - dy };
        if (mode.includes("s")) n = { ...n, h: o.h + dy };
        if (ratio) {
          // Les proportions imposées suivent le côté tiré.
          const h = (n.l * rapport) / ratio;
          n = { ...n, h, y: mode.includes("n") ? o.y + o.h - h : n.y };
        }
      }
      setR(mode === "deplacer" ? borner({ ...n, l: o.l, h: o.h }) : borner(n));
    };
    const lacher = () => {
      cible.removeEventListener("pointermove", bouger);
      cible.removeEventListener("pointerup", lacher);
    };
    cible.addEventListener("pointermove", bouger);
    cible.addEventListener("pointerup", lacher);
  };

  const pourcent = (v: number) => `${v * 100}%`;
  const entier = r.x === 0 && r.y === 0 && r.l === 1 && r.h === 1;
  return (
    <Fenetre titre="Recadrer l'image" onFermer={onAnnuler} large>
      <p className="fr-text--sm texte-discret">Tirez les bords ou les angles du cadre, ou déplacez-le. L'image d'origine est gardée : vous pourrez toujours revenir en arrière.</p>
      <div className="recadrage__proportions" role="group" aria-label="Proportions">
        {PROPORTIONS.map((p) => (
          <button key={p.nom} type="button" className="fr-tag fr-tag--sm" aria-pressed={ratio === p.ratio} onClick={() => { setRatio(p.ratio); setR(imposer(r, p.ratio)); }}>{p.nom}</button>
        ))}
      </div>
      <div className="recadrage">
        <div className="recadrage__zone" ref={zone} style={{ aspectRatio: String(rapport), ["--rapport" as string]: String(rapport) }}>
          <img src={src} alt="" draggable={false} />
          {/* Ce qui sera coupé, assombri. */}
          <span className="recadrage__cache" style={{ left: 0, top: 0, width: "100%", height: pourcent(r.y) }} />
          <span className="recadrage__cache" style={{ left: 0, top: pourcent(r.y + r.h), width: "100%", bottom: 0 }} />
          <span className="recadrage__cache" style={{ left: 0, top: pourcent(r.y), width: pourcent(r.x), height: pourcent(r.h) }} />
          <span className="recadrage__cache" style={{ left: pourcent(r.x + r.l), top: pourcent(r.y), right: 0, height: pourcent(r.h) }} />
          <div className="recadrage__cadre" style={{ left: pourcent(r.x), top: pourcent(r.y), width: pourcent(r.l), height: pourcent(r.h) }} onPointerDown={tirer("deplacer")}>
            {(["n", "s", "e", "o", "ne", "no", "se", "so"] as const).map((c) => (
              <span key={c} className={`recadrage__poignee recadrage__poignee--${c}`} onPointerDown={(e) => { e.stopPropagation(); tirer(c)(e); }} />
            ))}
          </div>
        </div>
      </div>
      <div className="fenetre__actions">
        <button type="button" className="fr-btn fr-btn--tertiary fr-icon-refresh-line fr-btn--icon-left" disabled={entier} onClick={() => { setRatio(null); setR({ x: 0, y: 0, l: 1, h: 1 }); }}>Image entière</button>
        <button type="button" className="fr-btn fr-btn--secondary" onClick={onAnnuler}>Annuler</button>
        <button type="button" className="fr-btn" onClick={() => onValider(entier ? null : r)}>Recadrer</button>
      </div>
    </Fenetre>
  );
}
