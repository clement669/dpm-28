/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §POSTE-RESUME — « Résumer avec Albert » : le résumé d'une pièce jointe, dans le logiciel pour Windows.
 *
 * Le texte du document (déjà lu par l'outil à l'envoi, sinon lu ici) part vers Albert avec une consigne
 * (§ALBERT-CONSIGNE) ; la réponse s'affiche en quatre parties. Rien n'est écrit dans le dossier : l'agent
 * copie ce qui lui sert, ou place les dates en jalons avec l'outil habituel, qui lui fait tout vérifier.
 */
import { useEffect, useState } from "react";
import { Fenetre } from "../components/Fenetre";
import { Avance, estImage, estPdf, source } from "../components/Numerisation";
import { PieceJointe } from "../donnees/modele";
import { choisirModele, lireResume, messagesResume, Resume, resumeEnTexte } from "../lib/albert";
import { albertDiscuter, albertModeles, lireReglages } from "./pont";

/** Le modèle retenu, demandé une fois par ouverture du logiciel. */
let modeleRetenu: Promise<string> | null = null;
function modele(): Promise<string> {
  modeleRetenu ??= albertModeles().then((liste) => {
    const m = choisirModele(liste);
    if (!m) throw new Error("Albert ne propose aucun modèle de conversation en ce moment.");
    return m;
  });
  modeleRetenu.catch(() => (modeleRetenu = null));
  return modeleRetenu;
}

/** Une pièce que l'on sait lire : texte déjà connu, PDF ou image. */
export const resumable = (p: PieceJointe) => Boolean(p.fichier) && (Boolean(p.texte?.trim()) || estPdf(p) || estImage(p));

type Etat =
  | { phase: "lecture"; message: string; part?: number }
  | { phase: "sans-cle" }
  | { phase: "erreur"; message: string }
  | { phase: "fait"; resume: Resume; modele: string; coupe: boolean };

function Liste({ titre, elements }: { titre: string; elements: string[] }) {
  if (!elements.length) return null;
  return (
    <>
      <h3 className="fr-h6 fr-mt-3w fr-mb-1w">{titre}</h3>
      <ul className="resume-albert__liste">
        {elements.map((x, i) => <li key={i}>{x}</li>)}
      </ul>
    </>
  );
}

export function FenetreResume({ piece, onFermer, onDates }: { piece: PieceJointe; onFermer: () => void; onDates?: () => void }) {
  const [etat, setEtat] = useState<Etat>({ phase: "lecture", message: "Lecture du document…" });
  const [essai, setEssai] = useState(0);
  const [copie, setCopie] = useState(false);

  useEffect(() => {
    let vivant = true;
    void (async () => {
      try {
        setEtat({ phase: "lecture", message: "Lecture du document…" });
        if (!(await lireReglages()).cle_albert) return vivant && setEtat({ phase: "sans-cle" });
        let texte = piece.texte?.trim() ?? "";
        if (!texte) {
          const n = await import("../technique/numerisation");
          texte = (await n.texteDocument(await source(piece), (message, part) => vivant && setEtat({ phase: "lecture", message, part }))).trim();
        }
        if (!texte) throw new Error("ce document ne contient pas de texte lisible.");
        if (!vivant) return;
        setEtat({ phase: "lecture", message: "Albert lit le document… (cela peut prendre une minute)", part: 0.6 });
        const m = await modele();
        const { messages, coupe } = messagesResume(piece.nom, texte);
        const reponse = await albertDiscuter(m, messages);
        if (vivant) setEtat({ phase: "fait", resume: lireResume(reponse), modele: m, coupe });
      } catch (e) {
        if (vivant) setEtat({ phase: "erreur", message: e instanceof Error ? e.message : String(e) });
      }
    })();
    return () => {
      vivant = false;
    };
  }, [piece, essai]);

  const copier = async (r: Resume) => {
    await navigator.clipboard.writeText(resumeEnTexte(piece.nom, r));
    setCopie(true);
    window.setTimeout(() => setCopie(false), 2500);
  };

  return (
    <Fenetre titre={`Résumé de « ${piece.nom} »`} onFermer={onFermer} large>
      {etat.phase === "lecture" && <Avance message={etat.message} part={etat.part} />}
      {etat.phase === "sans-cle" && (
        <div className="fr-alert fr-alert--info fr-alert--sm">
          <p>
            Pour résumer avec Albert, ajoutez votre clé Albert dans les <a href="#/reglages-poste" onClick={onFermer}>réglages du poste</a>.
          </p>
        </div>
      )}
      {etat.phase === "erreur" && (
        <>
          <div className="fr-alert fr-alert--error fr-alert--sm">
            <p>Le résumé n'a pas pu être fait : {etat.message}</p>
          </div>
          <ul className="fr-btns-group fr-btns-group--inline fr-btns-group--right fr-mt-2w">
            <li><button type="button" className="fr-btn fr-btn--secondary" onClick={onFermer}>Fermer</button></li>
            <li><button type="button" className="fr-btn" onClick={() => setEssai(essai + 1)}>Réessayer</button></li>
          </ul>
        </>
      )}
      {etat.phase === "fait" && (
        <div className="resume-albert">
          {etat.resume.brut ? <p className="resume-albert__texte">{etat.resume.resume}</p> : <p className="resume-albert__chapo">{etat.resume.resume}</p>}
          <Liste titre="Points essentiels" elements={etat.resume.points} />
          <Liste titre="Demandes et échéances" elements={etat.resume.demandes} />
          <Liste titre="Cités dans le document" elements={etat.resume.cites} />
          <p className="fr-text--xs texte-discret fr-mt-3w fr-mb-2w">
            <span className="fr-icon-sparkling-2-line fr-icon--xs" aria-hidden="true" /> Résumé fait par Albert, l'IA de l'État (modèle {etat.modele}), à partir du texte du document
            {etat.coupe ? ", dont seul le début a été lu (document long)" : ""}. Une IA peut se tromper : vérifiez dans le document avant de vous en servir.
          </p>
          <ul className="fr-btns-group fr-btns-group--inline fr-btns-group--right">
            {onDates && (
              <li><button type="button" className="fr-btn fr-btn--tertiary fr-btn--icon-left fr-icon-calendar-event-line" onClick={onDates}>Placer les dates en jalons</button></li>
            )}
            <li>
              <button type="button" className="fr-btn fr-btn--secondary fr-btn--icon-left fr-icon-clipboard-line" onClick={() => void copier(etat.resume)}>
                {copie ? "Copié !" : "Copier le résumé"}
              </button>
            </li>
            <li><button type="button" className="fr-btn" onClick={onFermer}>Fermer</button></li>
          </ul>
        </div>
      )}
    </Fenetre>
  );
}
