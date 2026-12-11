/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §POSTE-LIAISONS — Lot E du logiciel pour Windows : les fichiers liés synchronisés.
 *
 * « Lier un fichier de mon poste » joint un fichier choisi dans la boîte « Ouvrir » de Windows, et s'en
 * souvient (sur ce poste). Ensuite, tant que le logiciel tourne (même rangé près de l'horloge), je relève
 * sa date toutes les quatre secondes ; quand elle a changé et qu'elle ne bouge plus d'un relevé à l'autre
 * (Word a fini d'enregistrer), j'envoie la nouvelle version. La précédente est gardée (§PIECES-VERSIONS),
 * dans la limite réglée sur le poste (3 par défaut).
 *
 * Limites, annoncées à l'agent : rien ne part quand le logiciel est fermé (l'envoi se fait au lancement
 * suivant) ; si Word refuse la lecture, on réessaie au relevé suivant (au plus tard à la fermeture du
 * document) ; si quelqu'un a remplacé la pièce dans l'outil entre-temps, rien n'est écrasé : la version
 * du poste est jointe à côté, la liaison se met en pause, et l'agent est prévenu.
 */
import { useEffect, useRef, useState } from "react";
import { useMagasin } from "../donnees/magasin";
import { Dossier, PieceJointe } from "../donnees/modele";
import { actionHistorique } from "../donnees/actions";
import { transport } from "../donnees/transport";
import { celluleVersions, nomAutreVersion } from "../lib/documents";
import { nomAgent } from "../lib/agents";
import { lienChoisir, lienDate, lienLire, lienOublier, lienOuvrir, notifierWindows } from "./pont";

interface Liaison {
  chemin: string;
  /** La date du fichier au dernier envoi. */
  date: number;
  /** La pièce jointe (numéro du fichier dans Grist) envoyée en dernier : sert à voir un conflit. */
  fichier: number;
  pause?: "conflit";
  envoiLe?: number;
}

const CLE = "dpm-poste-liaisons";
const CLE_VERSIONS = "dpm-poste-versions";
const INTERVALLE_MS = 4000;

/** Le nombre de versions précédentes gardées pour une pièce (réglage du poste, 3 par défaut). */
export function versionsGardees(): number {
  try {
    const n = Number(localStorage.getItem(CLE_VERSIONS) ?? "3");
    return Number.isFinite(n) ? Math.min(10, Math.max(0, Math.round(n))) : 3;
  } catch {
    return 3;
  }
}
export function changerVersionsGardees(n: number) {
  try {
    localStorage.setItem(CLE_VERSIONS, String(n));
  } catch {
    /* rien à retenir */
  }
}

let liaisons: Record<number, Liaison> = (() => {
  try {
    return JSON.parse(localStorage.getItem(CLE) ?? "{}") as Record<number, Liaison>;
  } catch {
    return {};
  }
})();
/** Ce qui se passe en ce moment pour chaque pièce liée (non retenu) : relevé en cours, attente de Word… */
const etats = new Map<number, { vue?: number; message?: string; introuvable?: boolean }>();
const abonnes = new Set<() => void>();
const prevenir = () => abonnes.forEach((f) => f());

function changer(piece: number, l: Liaison | null) {
  liaisons = { ...liaisons };
  if (l) liaisons[piece] = l;
  else {
    delete liaisons[piece];
    etats.delete(piece);
  }
  try {
    localStorage.setItem(CLE, JSON.stringify(liaisons));
  } catch {
    /* la liaison vaut pour cette séance */
  }
  prevenir();
}
const noter = (piece: number, e: { vue?: number; message?: string; introuvable?: boolean }) => {
  etats.set(piece, e);
  prevenir();
};

function useLiaisons() {
  const [, rafraichir] = useState(0);
  useEffect(() => {
    const f = () => rafraichir((n) => n + 1);
    abonnes.add(f);
    return () => void abonnes.delete(f);
  }, []);
  return liaisons;
}

export const nomDuChemin = (chemin: string) => chemin.split(/[\\/]/).pop() ?? chemin;

/** §POSTE-LIAISONS-SYNCHRO — Le relevé régulier et les envois ; monté une fois, dans la coquille de l'outil. */
export function SynchroLiaisons() {
  const m = useMagasin();
  const ref = useRef(m);
  ref.current = m;
  useEffect(() => {
    let enCours = false;
    const releve = async () => {
      if (enCours || !Object.keys(liaisons).length) return;
      enCours = true;
      try {
        for (const [cle, l] of Object.entries(liaisons)) {
          const id = Number(cle);
          if (l.pause) continue;
          const d = await lienDate(l.chemin).catch(() => null);
          if (d === null) {
            if (!etats.get(id)?.introuvable) noter(id, { introuvable: true });
            continue;
          }
          if (d <= l.date) {
            if (etats.get(id)?.introuvable || etats.get(id)?.message) noter(id, {});
            continue;
          }
          // Une date neuve : on attend qu'elle ne bouge plus d'un relevé à l'autre (enregistrement fini).
          if (etats.get(id)?.vue !== d) {
            noter(id, { vue: d, message: "Enregistrement repéré…" });
            continue;
          }
          await envoyer(id, l, d, ref.current);
        }
      } finally {
        enCours = false;
      }
    };
    const t = window.setInterval(() => void releve(), INTERVALLE_MS);
    void releve();
    return () => window.clearInterval(t);
  }, []);
  return null;
}

async function envoyer(id: number, l: Liaison, d: number, m: ReturnType<typeof useMagasin>) {
  const p = m.piecesJointes.find((x) => x.id === id);
  if (!p) {
    // La pièce a été retirée du dossier : la liaison n'a plus d'objet.
    await lienOublier(l.chemin).catch(() => undefined);
    changer(id, null);
    return;
  }
  let octets: Uint8Array<ArrayBuffer>;
  try {
    octets = await lienLire(l.chemin);
  } catch {
    noter(id, { vue: d, message: "Le fichier est encore tenu par son application : nouvel essai dans un instant." });
    return;
  }
  noter(id, { vue: d, message: "Envoi de la nouvelle version…" });
  const quand = Math.floor(Date.now() / 1000);
  try {
    if (p.fichier !== l.fichier) {
      // §POSTE-LIAISONS-CONFLIT — Quelqu'un a remplacé la pièce dans l'outil : on garde les deux.
      const nom = nomAutreVersion(p.nom, m.moi?.prenom || "moi");
      const nouveau = await transport.envoyerFichier(new File([octets], nom, { type: p.typeMime }));
      await m.ecrireAvecSignal([
        ["AddRecord", "PiecesJointes", null, { Dossier: p.dossier, Tache: p.tache || null, Fichier: ["L", nouveau], Nom: nom, Taille: octets.length, TypeMime: p.typeMime, AjouteLe: quand }],
        actionHistorique("PiecesJointes", p.id, "conflit de synchronisation", "", nom, quand, p.dossier),
      ]);
      changer(id, { ...l, date: d, pause: "conflit" });
      noter(id, {});
      void notifierWindows(`Conflit sur « ${p.nom} »`, "La pièce a été remplacée dans l'outil depuis votre dernier envoi. Votre version est jointe à côté ; la synchronisation est en pause.").catch(() => undefined);
      return;
    }
    const nouveau = await transport.envoyerFichier(new File([octets], p.nom, { type: p.typeMime }));
    await m.ecrireAvecSignal([
      ["UpdateRecord", "PiecesJointes", p.id, { Fichier: celluleVersions(nouveau, p, versionsGardees()), Taille: octets.length }],
      actionHistorique("PiecesJointes", p.id, "nouvelle version", "", `${p.nom} (fichier lié, ${nomAgent(m.moi)})`, quand, p.dossier),
    ]);
    changer(id, { ...l, date: d, fichier: nouveau, envoiLe: Date.now() });
    noter(id, {});
  } catch (e) {
    noter(id, { vue: d, message: `Envoi impossible pour l'instant (${e instanceof Error ? e.message : String(e)}) : nouvel essai dans un instant.` });
    // Le relevé suivant verra la même date « stable » et réessaiera.
  }
}

/** §POSTE-LIAISONS-LIER — « Lier un fichier de mon poste » : choisir, joindre, se souvenir. */
export async function lierUnFichier(d: Dossier, m: ReturnType<typeof useMagasin>): Promise<{ nom: string; id: number } | null> {
  const c = await lienChoisir();
  if (!c) return null;
  const octets = await lienLire(c.chemin);
  const id = await transport.envoyerFichier(new File([octets], c.nom));
  const r = await m.ecrireAvecSignal([
    ["AddRecord", "PiecesJointes", null, { Dossier: d.id, Fichier: ["L", id], Nom: c.nom, Taille: octets.length, TypeMime: "", AjouteLe: Math.floor(Date.now() / 1000), Traitement: "Fichier lié" }],
  ]);
  changer(Number(r[0]), { chemin: c.chemin, date: c.date, fichier: id, envoiLe: Date.now() });
  return { nom: c.nom, id: Number(r[0]) };
}

/** Une pièce liée a-t-elle sa liaison sur ce poste ? (le bouton « Modifier dans Word » se retire alors). */
export const estLiee = (piece: number) => Boolean(liaisons[piece]);

const heure = (ms: number) => new Date(ms).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });

/** L'état d'une pièce liée, sous sa ligne, et ses gestes. */
export function LiaisonPiece({ piece: p, onErreur }: { piece: PieceJointe; onErreur: (e: unknown) => void }) {
  const toutes = useLiaisons();
  const l = toutes[p.id];
  const [delier, setDelier] = useState(false);
  if (!l) return null;
  const e = etats.get(p.id) ?? {};
  const fichier = nomDuChemin(l.chemin);
  const texte = l.pause
    ? "Synchronisation en pause : la pièce a été remplacée dans l'outil depuis votre dernier envoi. Votre version a été jointe à côté."
    : e.introuvable
      ? `Le fichier lié « ${fichier} » est introuvable (déplacé, renommé ou effacé ?).`
      : e.message
        ? e.message
        : `Lié à « ${fichier} » sur ce poste${l.envoiLe ? ` · dernier envoi à ${heure(l.envoiLe)}` : ""}. Chaque enregistrement est envoyé de lui-même.`;
  return (
    <span className={`copie-travail ${l.pause || e.introuvable ? "copie-travail--alerte" : "copie-travail--liee"}`} role="status" title={l.chemin}>
      <span className="copie-travail__texte"><span className="fr-icon-links-line fr-icon--xs" aria-hidden="true" /> {texte}</span>
      {delier ? (
        <span className="copie-travail__boutons">
          <span className="copie-travail__texte">Ne plus synchroniser ? Le fichier reste sur votre poste, la pièce reste dans le dossier.</span>
          <button type="button" className="fr-btn fr-btn--sm fr-btn--secondary" onClick={() => void lienOublier(l.chemin).then(() => changer(p.id, null), onErreur)}>Délier</button>
          <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline" onClick={() => setDelier(false)}>Garder</button>
        </span>
      ) : (
        <span className="copie-travail__boutons">
          {l.pause && (
            <button type="button" className="fr-btn fr-btn--sm" title="Votre fichier remplacera la pièce de l'outil, qui sera gardée parmi les versions précédentes" onClick={() => changer(p.id, { ...l, pause: undefined, fichier: p.fichier, date: 0 })}>
              Reprendre (ma version remplace)
            </button>
          )}
          {!e.introuvable && <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary" onClick={() => void lienOuvrir(l.chemin).catch(onErreur)}>Ouvrir le fichier</button>}
          <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline" onClick={() => setDelier(true)}>Délier</button>
        </span>
      )}
    </span>
  );
}
