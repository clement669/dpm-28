/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §MESSAGERIE-BANDEAU-DIRECT — Version 0.28.1 (lot 17c) : le bandeau d'un partage en direct.
 *
 * Décision du 5 décembre 2026 : un partage en direct n'est jamais discret. Tant qu'il dure, un
 * bandeau reste en haut de l'écran, chez celui qui partage (« Vous partagez où vous en êtes »,
 * avec qui le suit) comme chez celui qui suit (« Vous suivez … »), avec « Arrêter » à portée de clic.
 */
import { useEffect, useState } from "react";
import { useMagasin } from "../../donnees/magasin";
import { useMessagerie } from "../../hooks/useMessagerie";
import { directVivant, messagesDe, suiveurs, titreConversation } from "../../lib/tchat";

export function BandeauDirect() {
  const m = useMagasin();
  const t = useMessagerie();
  const [instant, setInstant] = useState(Math.floor(Date.now() / 1000));
  useEffect(() => {
    const i = window.setInterval(() => setInstant(Math.floor(Date.now() / 1000)), 5000);
    return () => window.clearInterval(i);
  }, []);
  if (!t || !m.moi || (!t.direct && !t.suivi)) return null;
  const id = t.direct ?? t.suivi!;
  const x = m.messagesTchat.find((y) => y.id === id);
  const c = t.contenus.get(id);
  const conv = x && m.conversations.find((y) => y.id === x.conversation);
  if (!x || !conv || c?.t !== "repere") return null;
  if (t.direct) {
    const qui = suiveurs(id, messagesDe(m.messagesTchat, conv.id, m.moi.email, instant), t.contenus).filter((e) => e !== m.moi!.email.toLowerCase());
    const noms = qui.map((e) => m.agents.find((a) => a.email.toLowerCase() === e)?.prenom || e);
    return (
      <div className="bandeau-direct" role="status">
        <span className="bandeau-direct__pouls" aria-hidden="true" />
        <span className="bandeau-direct__texte">
          Vous partagez où vous en êtes avec <strong>{titreConversation(conv, m.agents, m.moi.id, t.noms.get(conv.id))}</strong>
          {noms.length > 0 && <> · suivi par {noms.join(", ")}</>}
        </span>
        <button type="button" className="fr-btn fr-btn--sm fr-btn--secondary fr-icon-stop-circle-line fr-btn--icon-left" onClick={() => void t.arreterDirect()}>Arrêter</button>
      </div>
    );
  }
  const auteur = m.agents.find((a) => a.email.toLowerCase() === x.auteur.toLowerCase());
  const vivant = directVivant(c, instant);
  return (
    <div className="bandeau-direct bandeau-direct--suivi" role="status">
      <span className="fr-icon-eye-line" aria-hidden="true" />
      <span className="bandeau-direct__texte">
        {vivant ? (
          <>
            Vous suivez <strong>{auteur?.prenom || x.auteur}</strong> · {c.repere.titre}
          </>
        ) : (
          <>
            <strong>{auteur?.prenom || x.auteur}</strong> ne donne plus de nouvelles (outil fermé ?)
          </>
        )}
      </span>
      <button type="button" className="fr-btn fr-btn--sm fr-btn--secondary fr-icon-close-line fr-btn--icon-left" onClick={() => void t.nePlusSuivre()}>Arrêter</button>
    </div>
  );
}
