/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §MAIL-PIECES — Version 0.103.0 : les pièces jointes d'un courriel, au-dessus du message. Chacune se regarde
 * sur place, s'ouvre, s'enregistre, se joint à un dossier, ou part dans la boîte à outils (améliorer un scan,
 * découper un PDF, convertir un document…), qui propose les outils faits pour elle.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { ouvrirBoite } from "../../components/BoiteAOutils";
import { Fenetre } from "../../components/Fenetre";
import { Fantome } from "../../components/Matiere";
import { outilsPourFichiers } from "../../lib/boiteOutils";
import { PieceCourriel } from "../../lib/courrielLu";
import { genreFichier, iconeFichier, tailleLisible } from "../../lib/documents";
import { enregistrerFichier, ouvrirChemin, ouvrirFichier } from "../pont";
import { dire } from "./magasin";
import { MenuMail } from "./MenuMail";

export const versFichier = (p: PieceCourriel) => new File([new Uint8Array(p.octets)], p.nom || "piece-jointe", { type: p.type });
const estImage = (p: PieceCourriel) => /^image\/(png|jpe?g|gif|webp|bmp)/i.test(p.type) || /\.(png|jpe?g|gif|webp|bmp)$/i.test(p.nom);
const estPdf = (p: PieceCourriel) => /pdf/i.test(p.type) || /\.pdf$/i.test(p.nom);
const estTexte = (p: PieceCourriel) => /\.(txt|csv|ics|md|log)$/i.test(p.nom) || /^text\/(plain|csv|calendar)/i.test(p.type);
const visible = (p: PieceCourriel) => estImage(p) || estPdf(p) || estTexte(p);
/** Un programme ou un script : jamais ouvert d'un clic. */
const dangereux = (p: PieceCourriel) => /\.(exe|msi|bat|cmd|com|scr|ps1|vbs?|jse?|wsf|hta|lnk|jar|iso|img|reg|chm|url)$/i.test(p.nom);

export function PiecesMail({ pieces, onJoindre }: { pieces: PieceCourriel[]; onJoindre?: (fichiers: File[]) => void }) {
  const [apercu, setApercu] = useState<number | null>(null);
  if (!pieces.length) return null;
  const echec = (e: unknown) => dire(`La pièce jointe n'a pas pu être traitée : ${e instanceof Error ? e.message : String(e)}`, { erreur: true });
  const ouvrir = (p: PieceCourriel) => void ouvrirFichier(versFichier(p), p.nom).catch(echec);
  const enregistrer = async (l: PieceCourriel[]) => {
    try {
      let dernier = "";
      for (const p of l) dernier = await enregistrerFichier(versFichier(p), p.nom);
      dire(l.length > 1 ? `${l.length} pièces enregistrées dans vos Téléchargements` : "Enregistré dans vos Téléchargements", l.length === 1 && !dangereux(l[0]) ? { action: { libelle: "Ouvrir", faire: () => void ouvrirChemin(dernier).catch(echec) } } : {});
    } catch (e) {
      echec(e);
    }
  };
  const outiller = (l: PieceCourriel[]) => ouvrirBoite({ fichiers: l.map(versFichier) });
  return (
    <section className="mail-pieces" aria-label="Pièces jointes">
      <ul>
        {pieces.map((p, i) => {
          const outils = outilsPourFichiers([versFichier(p)]);
          return (
            <li key={i} className="mail-piece">
              <button type="button" className="mail-piece__voir" onClick={() => (visible(p) ? setApercu(i) : dangereux(p) ? void enregistrer([p]) : ouvrir(p))} title={visible(p) ? "Aperçu" : dangereux(p) ? "Enregistrer (ce type de fichier ne s'ouvre pas d'ici)" : "Ouvrir"}>
                <span className={`mail-piece__icone ${iconeFichier(p.nom, p.type)}`} aria-hidden="true" />
                <span className="mail-piece__nom">{p.nom}</span>
                <span className="mail-piece__taille">{dangereux(p) ? "Programme : méfiance" : genreFichier(p.nom)} · {tailleLisible(p.octets.length)}</span>
              </button>
              <MenuMail
                libelle={`Actions sur ${p.nom}`}
                entrees={[
                  ...(visible(p) ? [{ libelle: "Aperçu", icone: "fr-icon-eye-line", faire: () => setApercu(i) }] : []),
                  ...(dangereux(p) ? [] : [{ libelle: "Ouvrir", icone: "fr-icon-external-link-line", faire: () => ouvrir(p) }]),
                  { libelle: "Enregistrer", icone: "fr-icon-download-line", faire: () => void enregistrer([p]) },
                  ...(onJoindre && !dangereux(p) ? [{ libelle: "Joindre à un dossier", icone: "fr-icon-folder-2-line", faire: () => onJoindre([versFichier(p)]) }] : []),
                  ...(outils.length ? [{ libelle: "Améliorer ou modifier", icone: "fr-icon-tools-line", aide: outils.slice(0, 2).map((o) => o.titre).join(", "), faire: () => outiller([p]) }] : []),
                ]}
              />
            </li>
          );
        })}
      </ul>
      {pieces.length > 1 && (
        <p className="mail-pieces__tout">
          <button type="button" className="fr-link fr-text--sm" onClick={() => void enregistrer(pieces)}>Tout enregistrer</button>
          {onJoindre && !pieces.some(dangereux) && <button type="button" className="fr-link fr-text--sm" onClick={() => onJoindre(pieces.map(versFichier))}>Tout joindre à un dossier</button>}
        </p>
      )}
      {apercu !== null && (
        <Apercu
          pieces={pieces}
          rang={apercu}
          onRang={setApercu}
          onFermer={() => setApercu(null)}
          actions={(p) => (
            <>
              <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary fr-btn--icon-left fr-icon-external-link-line" onClick={() => ouvrir(p)}>Ouvrir</button>
              <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary fr-btn--icon-left fr-icon-download-line" onClick={() => void enregistrer([p])}>Enregistrer</button>
              {outilsPourFichiers([versFichier(p)]).length > 0 && (
                <button type="button" className="fr-btn fr-btn--sm fr-btn--secondary fr-btn--icon-left fr-icon-tools-line" onClick={() => { setApercu(null); outiller([p]); }}>Améliorer ou modifier</button>
              )}
              {onJoindre && <button type="button" className="fr-btn fr-btn--sm fr-btn--icon-left fr-icon-folder-2-line" onClick={() => { setApercu(null); onJoindre([versFichier(p)]); }}>Joindre à un dossier</button>}
            </>
          )}
        />
      )}
    </section>
  );
}

/** §MAIL-APERCU — Une pièce sous les yeux, sans la télécharger ; les flèches passent à la suivante. */
function Apercu({ pieces, rang, onRang, onFermer, actions }: { pieces: PieceCourriel[]; rang: number; onRang: (i: number) => void; onFermer: () => void; actions: (p: PieceCourriel) => React.ReactNode }) {
  const p = pieces[rang];
  const montrables = pieces.map((_, i) => i).filter((i) => visible(pieces[i]));
  const ici = montrables.indexOf(rang);
  useEffect(() => {
    const touche = (e: KeyboardEvent) => {
      const pas = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
      if (pas && montrables[ici + pas] !== undefined) onRang(montrables[ici + pas]);
    };
    window.addEventListener("keydown", touche);
    return () => window.removeEventListener("keydown", touche);
  });
  return (
    <Fenetre titre={p.nom} onFermer={onFermer} large>
      <div className="mail-apercu__barre">
        {montrables.length > 1 && (
          <span className="mail-apercu__rang">
            <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline fr-icon-arrow-left-s-line" disabled={ici <= 0} onClick={() => onRang(montrables[ici - 1])}>Pièce précédente</button>
            {ici + 1} / {montrables.length}
            <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline fr-icon-arrow-right-s-line" disabled={ici >= montrables.length - 1} onClick={() => onRang(montrables[ici + 1])}>Pièce suivante</button>
          </span>
        )}
        <span className="mail-apercu__actions">{actions(p)}</span>
      </div>
      <div className="mail-apercu" key={rang}>{estImage(p) ? <ApercuImage p={p} /> : estPdf(p) ? <ApercuPdf p={p} /> : <pre>{new TextDecoder().decode(p.octets).slice(0, 200_000)}</pre>}</div>
    </Fenetre>
  );
}

function ApercuImage({ p }: { p: PieceCourriel }) {
  const url = useMemo(() => URL.createObjectURL(versFichier(p)), [p]);
  const [rate, setRate] = useState(false);
  return rate ? <p>Cette image n'a pas pu être affichée. Ouvrez-la dans l'application habituelle.</p> : <img src={url} alt={p.nom} onLoad={() => URL.revokeObjectURL(url)} onError={() => setRate(true)} />;
}

const PAGES_APERCU = 30;
function ApercuPdf({ p }: { p: PieceCourriel }) {
  const boite = useRef<HTMLDivElement>(null);
  const [etat, setEtat] = useState<{ faites: number; total: number; erreur: string }>({ faites: 0, total: 0, erreur: "" });
  useEffect(() => {
    let vivant = true;
    const arret = new Error("fermé");
    void (async () => {
      const { pagesEnToiles } = await import("../../technique/pdfOutils");
      await pagesEnToiles(new Uint8Array(p.octets), 1500, (n, toile, total) => {
        if (!vivant || n > PAGES_APERCU) throw arret;
        toile.setAttribute("role", "img");
        toile.setAttribute("aria-label", `Page ${n} sur ${total}`);
        boite.current?.append(toile);
        setEtat({ faites: n, total, erreur: "" });
      });
    })().catch((e) => vivant && e !== arret && setEtat((x) => ({ ...x, erreur: "Ce PDF n'a pas pu être affiché ici. Ouvrez-le dans l'application habituelle." })));
    const b = boite.current;
    return () => {
      vivant = false;
      b?.replaceChildren();
    };
  }, [p]);
  return (
    <>
      {etat.erreur && <p>{etat.erreur}</p>}
      <div ref={boite} className="mail-apercu__pages" />
      {!etat.erreur && !etat.faites && <Fantome hauteur="24rem" rayon="0.5rem" />}
      {etat.total > PAGES_APERCU && etat.faites >= PAGES_APERCU && <p className="texte-discret">Les {PAGES_APERCU} premières pages sur {etat.total}. Ouvrez le fichier pour lire la suite.</p>}
    </>
  );
}
