/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §POSTE-COPIES — Lot D du logiciel pour Windows : modifier une pièce jointe dans Word ou Excel.
 *
 * « Modifier dans Word » copie la pièce sur le poste (§POSTE-PILOTAGE-EDITION) et l'ouvre. Je retiens
 * ici, sur le poste, les copies en cours (stockage local) et je demande leur date de modification
 * toutes les trois secondes. Dès que l'agent a enregistré dans Word, la pièce le dit et propose
 * « Envoyer la version modifiée » : la pièce jointe est alors remplacée dans le document, pour tous.
 * Si quelqu'un d'autre l'a remplacée entre-temps, rien n'est écrasé sans le demander : on peut
 * remplacer quand même, ou joindre sa version à côté.
 */
import { useEffect, useState } from "react";
import { useMagasin } from "../donnees/magasin";
import { Dossier, PieceJointe } from "../donnees/modele";
import { transport } from "../donnees/transport";
import { applicationBureautique, celluleVersions, nomAutreVersion } from "../lib/documents";
import { versionsGardees } from "./liaisons";
import { pieceDate, pieceLire, pieceModifier, pieceOublier, pieceRouvrir } from "./pont";

interface Copie {
  chemin: string;
  /** La date du fichier à l'ouverture, ou au dernier envoi. */
  date: number;
  /** La pièce jointe (numéro du fichier dans Grist) d'où vient la copie. */
  fichier: number;
}

const CLE = "dpm-poste-copies";
const abonnes = new Set<() => void>();
let copies: Record<number, Copie> = (() => {
  try {
    return JSON.parse(localStorage.getItem(CLE) ?? "{}") as Record<number, Copie>;
  } catch {
    return {};
  }
})();
/** La dernière date lue sur le poste, par pièce (null : la copie a disparu). */
const dates = new Map<number, number | null>();

function changer(piece: number, c: Copie | null) {
  copies = { ...copies };
  if (c) copies[piece] = c;
  else {
    delete copies[piece];
    dates.delete(piece);
  }
  try {
    localStorage.setItem(CLE, JSON.stringify(copies));
  } catch {
    /* rien à retenir : la copie vaut pour cette séance */
  }
  for (const f of abonnes) f();
}

let minuteur = 0;
async function relever() {
  const ids = Object.keys(copies).map(Number);
  if (!ids.length) return;
  let change = false;
  for (const id of ids) {
    const d = await pieceDate(copies[id].chemin).catch(() => null);
    if (dates.get(id) !== d) {
      dates.set(id, d);
      change = true;
    }
  }
  if (change) for (const f of abonnes) f();
}

/** Les copies en cours sur ce poste, tenues à jour. */
function useCopies() {
  const [, rafraichir] = useState(0);
  useEffect(() => {
    const f = () => rafraichir((n) => n + 1);
    abonnes.add(f);
    if (!minuteur) {
      void relever();
      minuteur = window.setInterval(() => void relever(), 3000);
    }
    return () => {
      abonnes.delete(f);
      if (!abonnes.size) {
        window.clearInterval(minuteur);
        minuteur = 0;
      }
    };
  }, []);
  return copies;
}

type Etat = "ouverture" | "envoi" | "conflit" | "abandon" | null;

/**
 * Le bouton « Modifier dans Word » d'une pièce, et, quand une copie est en cours, son état et ses
 * gestes. onEnvoye : tracer et prévenir (le bloc Documents s'en charge, comme pour un ajout).
 */
export function CopiePiece({ piece: p, dossier: d, onEnvoye, onErreur }: { piece: PieceJointe; dossier: Dossier; onEnvoye: (piece: PieceJointe, aCote: boolean) => Promise<void>; onErreur: (e: unknown) => void }) {
  const m = useMagasin();
  const toutes = useCopies();
  const [etat, setEtat] = useState<Etat>(null);
  const copie = toutes[p.id];
  const appli = applicationBureautique(p.nom);
  if (!appli || !p.fichier) return null;
  const date = dates.get(p.id);
  const modifiee = copie && typeof date === "number" && date > copie.date;
  const disparue = copie && date === null;

  const modifier = async () => {
    setEtat("ouverture");
    try {
      if (copie && (modifiee || copie.fichier === p.fichier)) {
        // Des modifications pas encore envoyées, ou rien de neuf dans l'outil : on rouvre la copie.
        await pieceRouvrir(copie.chemin).catch(async () => {
          const r = await pieceModifier(await transport.lireFichier(p.fichier), p.nom, p.id, false);
          changer(p.id, { ...copie, chemin: r.chemin });
        });
      } else {
        const r = await pieceModifier(await transport.lireFichier(p.fichier), p.nom, p.id, true);
        dates.set(p.id, r.date);
        changer(p.id, { chemin: r.chemin, date: r.date, fichier: p.fichier });
      }
    } catch (e) {
      onErreur(e);
    } finally {
      setEtat(null);
    }
  };

  const envoyer = async (choix?: "remplacer" | "a-cote") => {
    if (!copie) return;
    if (!choix && copie.fichier !== p.fichier) return setEtat("conflit");
    setEtat("envoi");
    try {
      const dateEnvoyee = (await pieceDate(copie.chemin)) ?? copie.date;
      const octets = await pieceLire(copie.chemin);
      const aCote = choix === "a-cote";
      const nom = aCote ? nomAutreVersion(p.nom, m.moi?.prenom || "moi") : p.nom;
      const id = await transport.envoyerFichier(new File([octets], nom, { type: p.typeMime }));
      if (aCote) {
        await m.ecrireAvecSignal([
          ["AddRecord", "PiecesJointes", null, { Dossier: d.id, Tache: p.tache || null, Fichier: ["L", id], Nom: nom, Taille: octets.length, TypeMime: p.typeMime, AjouteLe: Math.floor(Date.now() / 1000) }],
        ]);
      } else {
        await m.ecrireAvecSignal([["UpdateRecord", "PiecesJointes", p.id, { Fichier: celluleVersions(id, p, versionsGardees()), Taille: octets.length }]]);
      }
      // La copie reste ouverte : on peut continuer à modifier et renvoyer. Elle suit désormais la
      // version envoyée (pour une version jointe à côté, elle reste rattachée à la pièce d'origine).
      changer(p.id, { ...copie, date: dateEnvoyee, fichier: aCote ? p.fichier : id });
      await onEnvoye(p, aCote);
      setEtat(null);
    } catch (e) {
      setEtat(null);
      onErreur(e);
    }
  };

  const terminer = async () => {
    if (!copie) return;
    try {
      await pieceOublier(copie.chemin);
      changer(p.id, null);
    } catch (e) {
      onErreur(e);
    }
  };

  if (!copie) {
    return (
      <button type="button" className="bouton-icone fr-icon-edit-line" aria-label={`Modifier « ${p.nom} » dans ${appli}`} title={`Modifier dans ${appli}`} disabled={etat === "ouverture"} onClick={() => void modifier()} />
    );
  }
  return (
    <span className={`copie-travail ${modifiee ? "copie-travail--modifiee" : ""}`} role="status">
      <span className="copie-travail__texte">
        {etat === "ouverture"
          ? `Ouverture dans ${appli}…`
          : etat === "envoi"
            ? "Envoi de la version modifiée…"
            : disparue
              ? "La copie de travail a été déplacée ou effacée."
              : modifiee
                ? "Modifié sur ce poste, pas encore envoyé."
                : `Ouvert dans ${appli} sur ce poste. Enregistrez dans ${appli}, puis revenez ici.`}
      </span>
      {etat === "abandon" ? (
        <span className="copie-travail__boutons">
          <span className="copie-travail__texte">Abandonner les modifications faites sur ce poste ? Elles seront perdues.</span>
          <button type="button" className="fr-btn fr-btn--sm bouton-danger" onClick={() => { setEtat(null); void terminer(); }}>Abandonner</button>
          <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline" onClick={() => setEtat(null)}>Garder</button>
        </span>
      ) : etat === "conflit" ? (
        <span className="copie-travail__boutons">
          <span className="copie-travail__texte">Ce fichier a été remplacé dans l'outil depuis que vous l'avez ouvert.</span>
          <button type="button" className="fr-btn fr-btn--sm" onClick={() => void envoyer("remplacer")}>Remplacer quand même</button>
          <button type="button" className="fr-btn fr-btn--sm fr-btn--secondary" onClick={() => void envoyer("a-cote")}>Joindre ma version à côté</button>
          <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline" onClick={() => setEtat(null)}>Annuler</button>
        </span>
      ) : (
        <span className="copie-travail__boutons">
          {modifiee && <button type="button" className="fr-btn fr-btn--sm fr-icon-upload-line fr-btn--icon-left" disabled={etat === "envoi"} onClick={() => void envoyer()}>Envoyer la version modifiée</button>}
          {!disparue && <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary" disabled={etat !== null} onClick={() => void modifier()}>Rouvrir dans {appli === "l'application habituelle" ? "son application" : appli}</button>}
          <button
            type="button"
            className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline"
            disabled={etat !== null}
            title={modifiee ? "Les modifications non envoyées seront perdues" : "Efface la copie de travail de ce poste"}
            onClick={() => (modifiee ? setEtat("abandon") : void terminer())}
          >
            {modifiee ? "Abandonner mes modifications" : "Terminer"}
          </button>
        </span>
      )}
    </span>
  );
}
