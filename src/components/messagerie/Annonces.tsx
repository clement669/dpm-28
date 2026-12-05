/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §MESSAGERIE-ANNONCES — Version 0.28.4 : prévenir de l'arrivée d'un message.
 *
 * Décisions du 5 décembre 2026. Quand un message arrive dans une conversation qui n'est pas sous
 * vos yeux :
 *  - un petit encadré apparaît près du bouton de la messagerie, quelques secondes : qui écrit, et le
 *    début du message. Un clic ouvre la conversation ; le survol le retient ; la croix le ferme ;
 *  - le carillon sonne, si vous l'avez activé (Mes réglages, propre à chaque appareil) ;
 *  - si l'outil est en arrière-plan et que vous l'avez autorisé, une notification du système.
 * Le message est déchiffré sur votre poste : rien de tout cela n'est enregistré ni envoyé ailleurs.
 * Les messages déjà là à l'ouverture de l'outil ne sont pas annoncés (le compteur suffit).
 */
import { useEffect, useRef, useState } from "react";
import { useMagasin } from "../../donnees/magasin";
import { useMessagerie } from "../../hooks/useMessagerie";
import { nomAgent } from "../../lib/agents";
import { apercu, estCache, mentionne } from "../../lib/tchat";
import { jouerCarillon, notifierSysteme, useAlertesTchat } from "../../technique/alertesTchat";
import { Avatar } from "../Avatar";

interface Annonce {
  id: number;
  conversation: number;
  qui: string;
  email: string;
  ou: string;
  texte: string;
  mention: boolean;
}

const DUREE = 7000;

export function Annonces({ ouverte, place, onOuvrir }: { ouverte: number | null; place: string; onOuvrir: (conversation: number) => void }) {
  const m = useMagasin();
  const t = useMessagerie();
  const alertes = useAlertesTchat();
  const [annonces, setAnnonces] = useState<Annonce[]>([]);
  const base = useRef<number | null>(null);
  const traites = useRef(new Set<number>());
  const [instant, setInstant] = useState(0);
  useEffect(() => {
    const i = window.setInterval(() => setInstant(Date.now()), 30000);
    return () => window.clearInterval(i);
  }, []);
  const ouverteRef = useRef(ouverte);
  ouverteRef.current = ouverte;

  useEffect(() => {
    const moi = m.moi;
    if (!t || !moi || t.statut !== "pret") return;
    if (base.current === null) {
      base.current = Math.max(0, ...m.messagesTchat.map((x) => x.id));
      return;
    }
    const maintenant = Math.floor(Date.now() / 1000);
    const nouvelles: Annonce[] = [];
    for (const x of m.messagesTchat) {
      if (x.id <= base.current || traites.current.has(x.id) || x.auteur.toLowerCase() === moi.email.toLowerCase() || x.supprime) continue;
      if (x.visibleLe && x.visibleLe > maintenant) continue;
      const c = t.contenus.get(x.id);
      if (c === undefined) continue; // pas encore déchiffré : on y reviendra
      traites.current.add(x.id);
      if (c === null || estCache(c)) continue;
      const conv = m.conversations.find((y) => y.id === x.conversation);
      if (!conv?.membres.includes(moi.id)) continue;
      if (ouverteRef.current === conv.id && document.visibilityState === "visible") continue;
      const auteur = m.agents.find((a) => a.email.toLowerCase() === x.auteur.toLowerCase());
      nouvelles.push({
        id: x.id,
        conversation: conv.id,
        qui: nomAgent(auteur) || x.auteur,
        email: x.auteur,
        ou: conv.nature === "groupe" ? t.noms.get(conv.id) || "Groupe" : "",
        texte: apercu(c, (id) => m.agents.find((a) => a.id === id)?.prenom ?? "quelqu'un"),
        mention: mentionne(c, moi.id),
      });
    }
    if (!nouvelles.length) return;
    setAnnonces((avant) => [...avant, ...nouvelles].slice(-3));
    if (alertes.son) jouerCarillon();
    if (alertes.systeme && (document.visibilityState !== "visible" || !document.hasFocus())) {
      for (const a of nouvelles.slice(-2))
        notifierSysteme(a.ou ? `${a.qui} · ${a.ou}` : a.qui, `${a.mention ? "Vous mentionne : " : ""}${a.texte}`, () => onOuvrir(a.conversation), `dpm-tchat-${a.conversation}`);
    }
  }, [m.messagesTchat, t?.contenus, t?.statut, instant]); // eslint-disable-line react-hooks/exhaustive-deps

  // Une conversation ouverte efface ses annonces.
  useEffect(() => {
    if (ouverte) setAnnonces((avant) => avant.filter((a) => a.conversation !== ouverte));
  }, [ouverte]);

  if (!annonces.length) return null;
  return (
    <div className={`tchat-annonces tchat-annonces--${place}`} aria-live="polite">
      {annonces.map((a) => (
        <CarteAnnonce
          key={a.id}
          a={a}
          onFermer={() => setAnnonces((avant) => avant.filter((x) => x.id !== a.id))}
          onOuvrir={() => {
            setAnnonces((avant) => avant.filter((x) => x.conversation !== a.conversation));
            onOuvrir(a.conversation);
          }}
        />
      ))}
    </div>
  );
}

function CarteAnnonce({ a, onFermer, onOuvrir }: { a: Annonce; onFermer: () => void; onOuvrir: () => void }) {
  const minuteur = useRef(0);
  const lancer = () => {
    window.clearTimeout(minuteur.current);
    minuteur.current = window.setTimeout(onFermer, DUREE);
  };
  useEffect(() => {
    lancer();
    return () => window.clearTimeout(minuteur.current);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className={`tchat-annonce${a.mention ? " tchat-annonce--mention" : ""}`} onMouseEnter={() => window.clearTimeout(minuteur.current)} onMouseLeave={lancer} onFocus={() => window.clearTimeout(minuteur.current)}>
      <button type="button" className="tchat-annonce__corps" onClick={onOuvrir}>
        <Avatar nom={a.qui} email={a.email} taille="md" />
        <span className="tchat-annonce__textes">
          <span className="tchat-annonce__qui">
            {a.qui}
            {a.ou && <span className="tchat-annonce__ou"> · {a.ou}</span>}
          </span>
          <span className="tchat-annonce__texte">
            {a.mention && <strong>Vous mentionne : </strong>}
            {a.texte}
          </span>
        </span>
      </button>
      <button type="button" className="tchat-annonce__fermer fr-icon-close-line" aria-label="Fermer" title="Fermer" onClick={onFermer} />
    </div>
  );
}
