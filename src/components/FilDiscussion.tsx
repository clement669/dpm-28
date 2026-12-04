/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §DISCUSSIONS-FIL — Le mini-tchat d'un dossier, d'une tâche ou d'un jalon.
 */
import { Fragment, KeyboardEvent, useEffect, useMemo, useRef, useState } from "react";
import { useMagasin } from "../donnees/magasin";
import { Dossier, Tache } from "../donnees/modele";
import { Agent, nomAgent, normaliserEmail, trouverAgent } from "../lib/agents";
import { derniereLecture, luPar, maLecture, messagesDuFil, participants } from "../lib/discussions";
import { decouperLiens, libelleJour } from "../lib/texte";
import { Avatar } from "./Avatar";
import { ZoneCorrigee } from "./Correcteur";

interface Props {
  fil: string;
  /** Le dossier du fil ; absent pour une procédure (0.20.2), ouverte à toute la division. */
  dossier?: Dossier;
  tache?: Tache;
  /** 0.20.2 : qui voit le fil, quand il n'est pas celui d'un dossier. */
  personnes?: Agent[];
  /** 0.20.2 : un début de message proposé (« À propos du paragraphe… »). */
  brouillon?: string;
  /** Hauteur limitée (discussion du dossier dans la fiche) ou pleine (panneau latéral). */
  compact?: boolean;
}

function heure(secondes: number): string {
  return new Date(secondes * 1000).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
}

/**
 * Mini-tchat d'un dossier, d'une tâche ou d'un jalon. Messages horodatés, auteur identifié par Grist,
 * mention « Lu » sous mon dernier message. Ouvrir le fil le marque comme lu.
 */
export function FilDiscussion({ fil, dossier, tache, personnes: visibles, brouillon = "", compact = false }: Props) {
  const m = useMagasin();
  const moi = m.moi!;
  const [texte, setTexte] = useState(brouillon);
  useEffect(() => {
    if (brouillon) setTexte(brouillon);
  }, [brouillon]);
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState("");
  const liste = useRef<HTMLDivElement>(null);
  const messages = useMemo(() => messagesDuFil(fil, m.messages), [fil, m.messages]);
  const personnes = visibles ?? (dossier ? participants(dossier, m.agents, tache) : []);
  const monEmail = normaliserEmail(moi.email);
  const dernierDeMoi = [...messages].reverse().find((x) => normaliserEmail(x.auteur) === monEmail);
  const dernier = messages[messages.length - 1];

  // Défilement en bas à chaque nouveau message.
  useEffect(() => {
    liste.current?.scrollTo({ top: liste.current.scrollHeight });
  }, [messages.length]);

  // Marque le fil comme lu quand il contient des messages plus récents que ma dernière lecture.
  useEffect(() => {
    if (!dernier || document.visibilityState !== "visible") return;
    if (derniereLecture(fil, moi.email, m.lectures) >= dernier.quand) return;
    const existante = maLecture(fil, moi.email, m.lectures);
    const action = existante
      ? ["UpdateRecord", "Lectures", existante.id, { DernierLu: dernier.quand }]
      : ["AddRecord", "Lectures", null, { Fil: fil, DernierLu: dernier.quand }];
    void m.ecrireAvecSignal([action]).catch(() => undefined);
  }, [dernier?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  async function envoyer() {
    const propre = texte.trim();
    if (!propre || envoi) return;
    setEnvoi(true);
    try {
      const quand = Math.floor(Date.now() / 1000);
      const existante = maLecture(fil, moi.email, m.lectures);
      await m.ecrireAvecSignal([
        ["AddRecord", "Messages", null, { Fil: fil, Dossier: dossier?.id ?? 0, Texte: propre, Quand: quand }],
        existante ? ["UpdateRecord", "Lectures", existante.id, { DernierLu: quand }] : ["AddRecord", "Lectures", null, { Fil: fil, DernierLu: quand }],
      ]);
      setTexte("");
      setErreur("");
    } catch (e) {
      setErreur(`Le message n'a pas pu être envoyé : ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setEnvoi(false);
    }
  }

  const touche = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void envoyer();
    }
  };

  const lecteurs = dernierDeMoi ? luPar(dernierDeMoi, personnes, m.lectures) : [];
  let jourPrecedent = "";

  return (
    <div className={`discussion ${compact ? "discussion--compacte" : ""}`}>
      <p className="discussion__participants texte-discret fr-text--xs">
        {visibles && !dossier ? "Visible de toute la division." : <>Visible de : {personnes.map((p) => (p.id === moi.id ? "vous" : nomAgent(p))).join(", ")}</>}
      </p>
      <div className="discussion__messages" ref={liste} aria-live="polite">
        {messages.length === 0 && <p className="etat-vide discussion__vide">Aucun message. Écrivez le premier : les personnes ci-dessus le verront aussitôt.</p>}
        {messages.map((msg) => {
          const auteur = trouverAgent(m.agents, msg.auteur);
          const deMoi = normaliserEmail(msg.auteur) === monEmail;
          const jour = libelleJour(msg.quand);
          const separateur = jour !== jourPrecedent;
          jourPrecedent = jour;
          return (
            <Fragment key={msg.id}>
              {separateur && <div className="discussion__jour"><span>{jour}</span></div>}
              <div className={`bulle-ligne ${deMoi ? "bulle-ligne--moi" : ""}`}>
                {!deMoi && <Avatar nom={nomAgent(auteur)} email={msg.auteur} taille="sm" />}
                <div className="bulle">
                  {!deMoi && <span className="bulle__auteur">{nomAgent(auteur) || msg.auteur}</span>}
                  <span className="bulle__texte">
                    {decouperLiens(msg.texte).map((morceau, i) =>
                      "lien" in morceau ? (
                        <a key={i} href={morceau.lien} target="_blank" rel="noopener noreferrer">{morceau.lien}</a>
                      ) : (
                        <Fragment key={i}>{morceau.texte}</Fragment>
                      ),
                    )}
                  </span>
                  <span className="bulle__heure">{heure(msg.quand)}</span>
                </div>
              </div>
              {msg.id === dernierDeMoi?.id && lecteurs.length > 0 && (
                <div className="bulle-lu" title={`Lu par ${lecteurs.map(nomAgent).join(", ")}`}>
                  <span className="fr-icon-check-line fr-icon--xs" aria-hidden="true" /> Lu{personnes.length > 2 ? ` par ${lecteurs.map((p) => p.prenom || nomAgent(p)).join(", ")}` : ""}
                </div>
              )}
            </Fragment>
          );
        })}
      </div>
      <div className="discussion__saisie">
        <ZoneCorrigee
          profil="message"
          className="fr-input"
          rows={1}
          aria-label="Votre message"
          placeholder="Écrire un message…"
          valeur={texte}
          onValeur={setTexte}
          onKeyDown={touche}
          disabled={envoi}
        />
        <button type="button" className="fr-btn fr-icon-send-plane-fill" title="Envoyer" aria-label="Envoyer" disabled={envoi || !texte.trim()} onClick={() => void envoyer()} />
      </div>
      <p className="discussion__aide texte-discret fr-text--xs">Entrée pour envoyer · Maj+Entrée pour aller à la ligne</p>
      {erreur && <p className="fr-error-text">{erreur}</p>}
    </div>
  );
}

/** Bouton qui ouvre une discussion, avec le nombre de messages non lus. */
export function BoutonDiscussion({ nonLus, total, onClick, libelle }: { nonLus: number; total: number; onClick: () => void; libelle: string }) {
  return (
    <button
      type="button"
      className={`bouton-discussion ${nonLus ? "bouton-discussion--nouveau" : ""}`}
      onClick={onClick}
      title={nonLus ? `${nonLus} message(s) non lu(s)` : total ? `${total} message(s)` : "Discussion"}
      aria-label={`${libelle}${nonLus ? ` : ${nonLus} non lu(s)` : ""}`}
    >
      <span className="fr-icon-chat-3-line fr-icon--sm" aria-hidden="true" />
      {(nonLus > 0 || total > 0) && <span className="bouton-discussion__nombre">{nonLus || total}</span>}
    </button>
  );
}
