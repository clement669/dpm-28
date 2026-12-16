/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §MESSAGERIE-FENETRE — Version 0.27.0 (lot 17b) : la fenêtre flottante de la messagerie.
 *
 * Un bouton rond en bas à droite (avec le nombre de messages non lus) ouvre une petite fenêtre.
 * Sur ordinateur, on la déplace par son bandeau : lâchée, elle file se ranger dans le coin le plus
 * proche, où elle restera d'une visite à l'autre. Un bouton l'agrandit en plein écran. Sur un écran
 * de téléphone, elle prend tout l'écran.
 *
 * Deux zones (décision du 5 décembre 2026) :
 *  - « Conversations » : les échanges privés, chiffrés de bout en bout (§MESSAGERIE-ETAT) ;
 *  - « Discussions des dossiers » : les fils des dossiers, tâches et jalons (§DISCUSSIONS-FIL), non
 *    chiffrés car visibles de l'encadrement, avec « Ouvrir le dossier » dans leur bandeau et au survol.
 *
 * Pour ouvrir la messagerie ailleurs dans l'outil : ouvrirMessagerie({ agent }) ou ({ fil }).
 */
import { useStatuts } from "../../hooks/useStatut";
import { PointerEvent as EvPointeur, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useMagasin } from "../../donnees/magasin";
import { Dossier, Tache } from "../../donnees/modele";
import { useEcranEtroit } from "../../hooks/useEcranEtroit";
import { usePiegeFocus } from "../../hooks/usePiegeFocus";
import { useSortie } from "../../hooks/useSortie";
import { useMessagerie } from "../../hooks/useMessagerie";
import { Agent, nomAgent, normaliserEmail, trouverAgent } from "../../lib/agents";
import { lireCleFil, nonLus as nonLusFil, peutVoirFil } from "../../lib/discussions";
import { apercu, Contenu, Conversation, estCache, mentionne, postesEnAttente, postesFiables, secoursDe, titreConversation } from "../../lib/tchat";
import { Avatar } from "../Avatar";
import { FilDiscussion } from "../FilDiscussion";
import { ConversationTchat } from "./ConversationTchat";
import { MesPostes, PosteEnAttente } from "./Postes";
import { REDUIRE_MESSAGERIE } from "./ObjetRepere";
import { statutLisible } from "../../lib/statut";
import { BandeauDirect } from "./Direct";
import { Annonces } from "./Annonces";
import { glissePortable, repereGlisse } from "../../lib/ici";
import { Repere } from "../../lib/reperes";

type Coin = "bd" | "bg" | "hd" | "hg";
type Vue = { v: "liste" } | { v: "conv"; id: number } | { v: "nouvelle" } | { v: "postes" } | { v: "fil"; fil: string } | { v: "membres"; id: number };
const CLE_COIN = "dpm-tchat-coin";
const CLE_OUVERTE = "dpm-tchat-ouverte";
const EVENEMENT = "dpm:messagerie";

/** Ouvre la messagerie, sur la conversation avec un agent ou sur un fil de dossier. */
export function ouvrirMessagerie(detail: { agent?: number; fil?: string; conversation?: number } = {}) {
  window.dispatchEvent(new CustomEvent(EVENEMENT, { detail }));
}

const lire = (cle: string, defaut: string) => {
  try {
    return localStorage.getItem(cle) ?? defaut;
  } catch {
    return defaut;
  }
};
const ecrire = (cle: string, valeur: string) => {
  try {
    localStorage.setItem(cle, valeur);
  } catch {
    /* stockage indisponible : la fenêtre reprend sa place par défaut */
  }
};
function heureCourte(s: number) {
  if (!s) return "";
  const d = new Date(s * 1000);
  const auj = new Date();
  if (d.toDateString() === auj.toDateString()) return d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
  const ecart = (auj.getTime() - d.getTime()) / 86400000;
  return ecart < 6 ? d.toLocaleDateString("fr-FR", { weekday: "short" }) : d.toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
}

interface FilDossier {
  fil: string;
  dossier: Dossier;
  tache?: Tache;
  sous: string;
  dernier: { auteur: string; texte: string; quand: number };
  nonLus: number;
}

export function Messagerie() {
  const m = useMagasin();
  const statutDe = useStatuts();
  const t = useMessagerie();
  const etroit = useEcranEtroit();
  const [ouverte, setOuverte] = useState(() => lire(CLE_OUVERTE, "") === "1");
  const [coin, setCoin] = useState<Coin>(() => lire(CLE_COIN, "bd") as Coin);
  const coinRef = useRef(coin);
  coinRef.current = coin;
  const [plein, setPlein] = useState(false);
  const [vue, setVue] = useState<Vue>({ v: "liste" });
  const [recherche, setRecherche] = useState("");
  const [chercher, setChercher] = useState(false);
  useEffect(() => setChercher(false), [vue]);
  const fenetre = useRef<HTMLDivElement>(null);
  const glisse = useRef<{ x: number; y: number; id: number } | null>(null);
  const avantSaut = useRef<DOMRect | null>(null);
  const moi = m.moi;

  // §MESSAGERIE-CLAVIER — 0.86.0 : ouverte d'un geste, la fenêtre prend le focus ; rouverte au lancement
  // (elle était restée ouverte), elle ne le prend pas. Tab tourne dedans, F6 passe d'elle à la page
  // (§PIEGE-FOCUS, non modal : elle peut rester ouverte dans son coin) ; refermée, le focus revient sur la
  // bulle. Elle repart vers sa bulle en douceur (§SORTIE-ANIMEE).
  const parGeste = useRef(false);
  const ouvrir = (v?: Vue) => {
    if (!ouverte) parGeste.current = true;
    setOuverte(true);
    ecrire(CLE_OUVERTE, "1");
    if (v) setVue(v);
  };
  const fermerTout = () => {
    const rendre = Boolean(fenetre.current?.contains(document.activeElement));
    parGeste.current = false;
    setOuverte(false);
    ecrire(CLE_OUVERTE, "0");
    if (rendre) requestAnimationFrame(() => document.querySelector<HTMLElement>(".tchat-bouton")?.focus({ preventScroll: true }));
  };
  const [sortieTchat, fermer] = useSortie(fermerTout);
  usePiegeFocus(fenetre, { actif: ouverte && Boolean(t && moi && t.statut !== "lecture"), nonModal: true, initial: parGeste.current ? "champ-ou-conteneur" : "aucun" });

  // Ouverture depuis le reste de l'outil.
  useEffect(() => {
    const ecoute = (e: Event) => {
      const d = (e as CustomEvent<{ agent?: number; fil?: string; conversation?: number }>).detail ?? {};
      if (d.fil) ouvrir({ v: "fil", fil: d.fil });
      else if (d.conversation) ouvrir({ v: "conv", id: d.conversation });
      else if (d.agent && t?.statut === "pret") void t.creerConversation([d.agent]).then((id) => ouvrir({ v: "conv", id }));
      else ouvrir();
    };
    window.addEventListener(EVENEMENT, ecoute);
    return () => window.removeEventListener(EVENEMENT, ecoute);
  });

  // Un clic sur un repère partagé : en plein écran ou sur téléphone, la fenêtre s'efface pour laisser voir.
  useEffect(() => {
    const f = () => {
      if (etroit) fermer();
      else setPlein(false);
    };
    window.addEventListener(REDUIRE_MESSAGERIE, f);
    return () => window.removeEventListener(REDUIRE_MESSAGERIE, f);
  });
  // §MESSAGERIE-DEPOT — 0.28.0 : un repère lâché sur la liste attend qu'on choisisse sa conversation.
  const [aEnvoyer, setAEnvoyer] = useState<Repere | null>(null);
  const totalAvant = useRef(0);
  const rebond = useRef(0);
  const [survolDepot, setSurvolDepot] = useState(false);

  // Les discussions des dossiers que je peux voir, par dernier message.
  const fils = useMemo<FilDossier[]>(() => {
    if (!moi) return [];
    const derniers = new Map<string, (typeof m.messages)[number]>();
    for (const x of m.messages) {
      const d = derniers.get(x.fil);
      if (!d || x.quand > d.quand) derniers.set(x.fil, x);
    }
    const r: FilDossier[] = [];
    for (const [fil, dernier] of derniers) {
      const k = lireCleFil(fil);
      if (!k || k.type === "Procedures") continue;
      const tache = k.type === "Taches" ? m.taches.find((x) => x.id === k.id) : undefined;
      const jalon = k.type === "Jalons" ? m.jalons.find((x) => x.id === k.id) : undefined;
      const dossier = m.dossiers.find((d) => d.id === (k.type === "Dossiers" ? k.id : tache?.dossier ?? jalon?.dossier));
      if (!dossier || !peutVoirFil(moi, dossier, m.agents, tache)) continue;
      r.push({ fil, dossier, tache, sous: tache ? `Tâche · ${tache.titre}` : jalon ? `Jalon · ${jalon.titre}` : "Dossier", dernier, nonLus: nonLusFil(fil, moi.email, m.messages, m.lectures) });
    }
    return r.sort((a, b) => b.dernier.quand - a.dernier.quand);
  }, [m.messages, m.lectures, m.dossiers, m.taches, m.jalons, m.agents, moi]);

  const nouveauxPostes = t?.nouveauxPostes ?? [];
  const reconnaitre = () => t?.reconnaitrePostes();

  // §MESSAGERIE-GLISSER — Déplacer la fenêtre, puis la ranger dans le coin le plus proche.
  // Le suivi du pointeur passe par la fenêtre du navigateur (et non par la capture du pointeur, qui
  // échoue parfois dans le cadre de Grist) : la fenêtre suit même quand le pointeur file plus vite qu'elle.
  const debutGlisse = (e: EvPointeur<HTMLDivElement>) => {
    if (plein || etroit || e.button !== 0 || (e.target as HTMLElement).closest("button, a, input")) return;
    const f = fenetre.current;
    if (!f) return;
    e.preventDefault();
    const depart = { x: e.clientX, y: e.clientY, id: e.pointerId };
    glisse.current = depart;
    f.classList.add("tchat-fenetre--glisse");
    const bouge = (ev: PointerEvent) => {
      if (ev.pointerId !== depart.id) return;
      f.style.transform = `translate(${ev.clientX - depart.x}px, ${ev.clientY - depart.y}px)`;
    };
    const fin = (ev: PointerEvent) => {
      if (ev.pointerId !== depart.id) return;
      window.removeEventListener("pointermove", bouge);
      window.removeEventListener("pointerup", fin);
      window.removeEventListener("pointercancel", fin);
      glisse.current = null;
      const r = f.getBoundingClientRect();
      const n = `${r.top + r.height / 2 < window.innerHeight / 2 ? "h" : "b"}${r.left + r.width / 2 < window.innerWidth / 2 ? "g" : "d"}` as Coin;
      f.classList.remove("tchat-fenetre--glisse");
      if (n === coinRef.current) {
        // Même coin : retour en douceur.
        f.style.transform = "";
        return;
      }
      avantSaut.current = r;
      setCoin(n);
      ecrire(CLE_COIN, n);
    };
    window.addEventListener("pointermove", bouge);
    window.addEventListener("pointerup", fin);
    window.addEventListener("pointercancel", fin);
  };
  // Le saut vers le coin, animé : la fenêtre part d'où on l'a lâchée.
  useLayoutEffect(() => {
    const f = fenetre.current;
    const avant = avantSaut.current;
    if (!f || !avant) return;
    avantSaut.current = null;
    f.style.transition = "none";
    f.style.transform = "";
    const apres = f.getBoundingClientRect();
    f.style.transform = `translate(${avant.left - apres.left}px, ${avant.top - apres.top}px)`;
    void f.offsetWidth;
    f.style.transition = "";
    f.style.transform = "";
  }, [coin]);

  // Échap ferme la fenêtre (ou revient à la liste).
  useEffect(() => {
    if (!ouverte) return;
    const touche = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented || !fenetre.current?.contains(document.activeElement)) return;
      // Une bulle ouverte (réactions, tâche, partage…) se ferme d'abord, seule.
      if (document.querySelector(".bulle-flottante")) return;
      // Échap dans la messagerie ne ferme pas, en plus, le panneau ouvert dessous.
      e.stopPropagation();
      if (vue.v !== "liste") setVue({ v: "liste" });
      else fermer();
    };
    document.addEventListener("keydown", touche, true);
    return () => document.removeEventListener("keydown", touche, true);
  });

  if (!t || !moi || t.statut === "lecture") return null;
  const enAttente = t.statut === "pret" ? postesEnAttente(m.postes, moi) : [];
  const alertes = enAttente.length + nouveauxPostes.length;
  const filsNonLus = fils.reduce((s, f) => s + f.nonLus, 0);
  const total = t.nonLus;
  // Le nombre « rebondit » quand un message arrive (pas quand on en lit).
  if (total > totalAvant.current) rebond.current += 1;
  totalAvant.current = total;

  const bouton = (
    <button
      type="button"
      className={`tchat-bouton${total || alertes ? " tchat-bouton--signal" : ""}`}
      onClick={() => ouvrir()}
      onDragEnter={(e) => {
        if (glissePortable(e.dataTransfer)) ouvrir();
      }}
      aria-label={`Messagerie${total ? ` : ${total} message(s) non lu(s)` : ""}`}
      title="Messagerie"
    >
      <span key={`icone-${rebond.current}`} className="fr-icon-question-answer-line" aria-hidden="true" />
      {total > 0 ? (
        <span key={`nombre-${rebond.current}`} className="tchat-bouton__badge">
          {total > 99 ? "99+" : total}
        </span>
      ) : alertes || filsNonLus ? <span className="tchat-bouton__point" aria-hidden="true" /> : null}
    </button>
  );
  const annonces = (place: string, enCours: number | null) => (
    <Annonces
      ouverte={enCours}
      place={place}
      onOuvrir={(id) => {
        setPlein(false);
        ouvrir({ v: "conv", id });
      }}
    />
  );
  if (!ouverte)
    return (
      <>
        <BandeauDirect />
        {annonces("bouton", null)}
        {bouton}
      </>
    );

  const conv = vue.v === "conv" || vue.v === "membres" ? m.conversations.find((c) => c.id === vue.id) : undefined;
  const filOuvert = vue.v === "fil" ? fils.find((f) => f.fil === vue.fil) ?? filDepuisCle(vue.fil) : undefined;
  function filDepuisCle(fil: string): FilDossier | undefined {
    const k = lireCleFil(fil);
    if (!k) return undefined;
    const tache = k.type === "Taches" ? m.taches.find((x) => x.id === k.id) : undefined;
    const jalon = k.type === "Jalons" ? m.jalons.find((x) => x.id === k.id) : undefined;
    const dossier = m.dossiers.find((d) => d.id === (k.type === "Dossiers" ? k.id : tache?.dossier ?? jalon?.dossier));
    return dossier ? { fil, dossier, tache, sous: tache ? `Tâche · ${tache.titre}` : jalon ? `Jalon · ${jalon.titre}` : "Dossier", dernier: { auteur: "", texte: "", quand: 0 }, nonLus: 0 } : undefined;
  }
  const titre = (c: Conversation) => titreConversation(c, m.agents, moi.id, t.noms.get(c.id));
  const plein_ = plein || etroit;

  let tete: React.ReactNode;
  let corps: React.ReactNode;
  const retour = (
    <button type="button" className="tchat-fenetre__action fr-icon-arrow-left-line" aria-label="Retour aux conversations" title="Retour" onClick={() => setVue({ v: "liste" })} />
  );

  if (conv && vue.v === "conv") {
    const autres = conv.membres.filter((x) => x !== moi.id).map((x) => m.agents.find((a) => a.id === x)).filter((a): a is Agent => Boolean(a));
    tete = (
      <>
        {retour}
        <span className="tchat-fenetre__qui">
          {conv.nature === "directe" && autres[0] ? <Avatar nom={nomAgent(autres[0])} email={autres[0].email} taille="sm" statut /> : <span className="tchat-groupe-icone fr-icon-team-line" aria-hidden="true" />}
          <span className="tchat-fenetre__titres">
            <span className="tchat-fenetre__titre">{titre(conv)}</span>
            <span className="tchat-fenetre__sous" title={conv.nature === "directe" && statutDe(autres[0]) ? statutLisible(statutDe(autres[0])!) : undefined}>
              <span className="fr-icon-lock-line fr-icon--xs" aria-hidden="true" title="Chiffré de bout en bout" />{" "}
              {/* 0.29.1 : en tête-à-tête, le statut choisi par la personne prend la place de la mention. */}
              {conv.nature === "directe" && statutDe(autres[0]) ? statutLisible(statutDe(autres[0])!) : `Chiffré de bout en bout${conv.nature === "groupe" ? ` · ${conv.membres.length} membres` : ""}`}
            </span>
          </span>
        </span>
        <button type="button" className="tchat-fenetre__action fr-icon-search-line" aria-label="Chercher dans la conversation" title="Chercher" aria-pressed={chercher} onClick={() => setChercher(!chercher)} />
        <button type="button" className="tchat-fenetre__action fr-icon-team-line" aria-label="Membres de la conversation" title="Membres" onClick={() => setVue({ v: "membres", id: conv.id })} />
      </>
    );
    corps = <ConversationTchat key={conv.id} conversation={conv} visible={ouverte} recherche={chercher} onFermerRecherche={() => setChercher(false)} />;
  } else if (conv && vue.v === "membres") {
    tete = (
      <>
        <button type="button" className="tchat-fenetre__action fr-icon-arrow-left-line" aria-label="Retour à la conversation" title="Retour" onClick={() => setVue({ v: "conv", id: conv.id })} />
        <span className="tchat-fenetre__titre">Membres</span>
      </>
    );
    corps = <Membres conversation={conv} onQuitter={() => setVue({ v: "liste" })} />;
  } else if (filOuvert) {
    tete = (
      <>
        {retour}
        <span className="tchat-fenetre__titres">
          <span className="tchat-fenetre__titre">{filOuvert.dossier.titre}</span>
          <span className="tchat-fenetre__sous">{filOuvert.sous}</span>
        </span>
        <a className="tchat-fenetre__action fr-icon-folder-2-line" href={`#/dossiers/${filOuvert.dossier.id}`} title="Ouvrir le dossier" aria-label={`Ouvrir le dossier ${filOuvert.dossier.titre}`} onClick={() => !plein_ || setPlein(false)} />
      </>
    );
    corps = (
      <div className="tchat-fil">
        <p className="tchat-fil__avertissement">
          <span className="fr-icon-lock-unlock-line fr-icon--xs" aria-hidden="true" /> Discussion du dossier : non chiffrée, visible des personnes du dossier et de leur encadrement.
        </p>
        <FilDiscussion key={filOuvert.fil} fil={filOuvert.fil} dossier={filOuvert.dossier} tache={filOuvert.tache} />
      </div>
    );
  } else if (vue.v === "nouvelle") {
    tete = (
      <>
        {retour}
        <span className="tchat-fenetre__titre">Nouvelle conversation</span>
      </>
    );
    corps = <NouvelleConversation onCree={(id) => setVue({ v: "conv", id })} />;
  } else if (vue.v === "postes") {
    tete = (
      <>
        {retour}
        <span className="tchat-fenetre__titre">Mes postes et ma clé de secours</span>
      </>
    );
    corps = (
      <div className="tchat-defile">
        <MesPostes />
      </div>
    );
  } else {
    const q = normaliserEmail(recherche);
    const convs = t.mesConversations.filter((c) => !q || titre(c).toLowerCase().includes(q));
    const filsVus = fils.filter((f) => !q || `${f.dossier.titre} ${f.sous}`.toLowerCase().includes(q));
    tete = (
      <>
        <span className="tchat-fenetre__titre tchat-fenetre__titre--principal">Messagerie</span>
        <button type="button" className="tchat-fenetre__action fr-icon-chat-new-line" aria-label="Nouvelle conversation" title="Nouvelle conversation" disabled={t.statut !== "pret"} onClick={() => setVue({ v: "nouvelle" })} />
        <button type="button" className={`tchat-fenetre__action fr-icon-computer-line${enAttente.length ? " tchat-fenetre__action--signal" : ""}`} aria-label="Mes postes et ma clé de secours" title="Mes postes et ma clé de secours" onClick={() => setVue({ v: "postes" })} />
      </>
    );
    corps = (
      <div
        className={`tchat-defile${survolDepot ? " tchat-defile--depot" : ""}`}
        onDragOver={(e) => {
          if (t.statut !== "pret" || !glissePortable(e.dataTransfer)) return;
          e.preventDefault();
          e.dataTransfer.dropEffect = e.dataTransfer.effectAllowed === "move" ? "move" : "copy";
          setSurvolDepot(true);
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node)) setSurvolDepot(false);
        }}
        onDrop={(e) => {
          setSurvolDepot(false);
          const r = repereGlisse(e.dataTransfer);
          if (!r) return;
          e.preventDefault();
          setAEnvoyer(r);
        }}
      >
        {t.statut === "indisponible" && (
          <div className="tchat-panneau">
            <span className="tchat-panneau__icone fr-icon-lock-line" aria-hidden="true" />
            <p className="fr-text--sm fr-mb-0">Ce navigateur ne permet pas le chiffrement (navigation privée, ou navigateur trop ancien). Les discussions des dossiers restent accessibles ci-dessous.</p>
          </div>
        )}
        {t.erreur && <p className="fr-error-text fr-mx-2w">{t.erreur}</p>}
        {t.statut === "attente" && <PosteEnAttente />}
        {t.statut === "retire" && (
          <div className="tchat-panneau">
            <span className="tchat-panneau__icone fr-icon-lock-line" aria-hidden="true" />
            <h3 className="fr-h6 fr-mb-1w">Ce poste a été retiré</h3>
            <p className="fr-text--sm">Il ne reçoit plus les clés de vos conversations. Si vous l'utilisez à nouveau, recommencez : il devra être confirmé comme un nouveau poste.</p>
            <button type="button" className="fr-btn fr-btn--sm" onClick={() => void t.recommencerPoste()}>Recommencer sur ce poste</button>
          </div>
        )}
        {enAttente.length > 0 && (
          <button type="button" className="tchat-alerte" onClick={() => setVue({ v: "postes" })}>
            <span className="fr-icon-computer-line" aria-hidden="true" />
            <span>
              <strong>{enAttente.length > 1 ? `${enAttente.length} nouveaux postes attendent` : `« ${enAttente[0].nom} » attend`} votre confirmation.</strong> Est-ce bien vous ?
            </span>
            <span className="fr-icon-arrow-right-s-line" aria-hidden="true" />
          </button>
        )}
        {nouveauxPostes.length > 0 && (
          <div className="tchat-alerte tchat-alerte--info" role="status">
            <span className="fr-icon-info-line" aria-hidden="true" />
            <span>
              <strong>Un nouveau poste a été confirmé pour vous</strong> : {nouveauxPostes.map((p) => p.nom).join(", ")}.
              <span className="tchat-alerte__actions">
                <button type="button" className="fr-link fr-text--sm" onClick={reconnaitre}>C'était moi</button>
                <button type="button" className="fr-link fr-text--sm" onClick={() => { reconnaitre(); setVue({ v: "postes" }); }}>Ce n'était pas moi</button>
              </span>
            </span>
          </div>
        )}
        {t.statut === "pret" && !secoursDe(m.postes, moi) && t.mesConversations.length > 0 && (
          <button type="button" className="tchat-alerte tchat-alerte--discrete" onClick={() => setVue({ v: "postes" })}>
            <span className="fr-icon-lock-line" aria-hidden="true" />
            <span>Créez votre clé de secours, pour ne jamais perdre vos conversations.</span>
            <span className="fr-icon-arrow-right-s-line" aria-hidden="true" />
          </button>
        )}

        {(t.mesConversations.length > 4 || fils.length > 4) && (
          <div className="tchat-recherche">
            <span className="fr-icon-search-line fr-icon--sm" aria-hidden="true" />
            <input type="search" className="fr-input" placeholder="Rechercher une conversation…" aria-label="Rechercher une conversation" value={recherche} onChange={(e) => setRecherche(e.target.value)} />
          </div>
        )}

        {aEnvoyer && (
          <div className="tchat-alerte tchat-alerte--info" role="status">
            <span className="fr-icon-send-plane-line" aria-hidden="true" />
            <span>
              <strong>« {aEnvoyer.titre} »</strong> : choisissez la conversation où l'envoyer.
              <span className="tchat-alerte__actions">
                <button type="button" className="fr-link fr-text--sm" onClick={() => setAEnvoyer(null)}>Annuler</button>
              </span>
            </span>
          </div>
        )}
        <h3 className="tchat-zone">
          <span className="fr-icon-lock-line fr-icon--xs" aria-hidden="true" /> Conversations
        </h3>
        {convs.length === 0 ? (
          <p className="tchat-vide">
            {t.statut === "pret" ? (
              <>
                Aucune conversation pour l'instant.{" "}
                <button type="button" className="fr-link fr-text--sm" onClick={() => setVue({ v: "nouvelle" })}>Écrire à un collègue</button>
              </>
            ) : (
              "Vos conversations s'afficheront ici."
            )}
          </p>
        ) : (
          <ul className="tchat-liste">
            {convs.map((c) => (
              <LigneConversation
                key={c.id}
                c={c}
                titre={titre(c)}
                onOuvrir={() => {
                  if (aEnvoyer && t.aUneCle(c)) void t.envoyer(c, { t: "repere", repere: aEnvoyer });
                  setAEnvoyer(null);
                  setVue({ v: "conv", id: c.id });
                }}
              />
            ))}
          </ul>
        )}

        {fils.length > 0 && (
          <>
            <h3 className="tchat-zone">
              <span className="fr-icon-folder-2-line fr-icon--xs" aria-hidden="true" /> Discussions des dossiers
              {filsNonLus > 0 && <span className="tchat-zone__compte">{filsNonLus}</span>}
            </h3>
            <ul className="tchat-liste">
              {filsVus.slice(0, 30).map((f) => {
                const auteur = trouverAgent(m.agents, f.dernier.auteur);
                return (
                  <li key={f.fil} className={`tchat-ligne${f.nonLus ? " tchat-ligne--non-lu" : ""}`}>
                    <button type="button" className="tchat-ligne__bouton" onClick={() => setVue({ v: "fil", fil: f.fil })}>
                      <span className="tchat-groupe-icone tchat-groupe-icone--dossier fr-icon-folder-2-line" aria-hidden="true" />
                      <span className="tchat-ligne__textes">
                        <span className="tchat-ligne__titre">{f.dossier.titre}</span>
                        <span className="tchat-ligne__apercu">
                          {f.sous !== "Dossier" && <em>{f.sous} · </em>}
                          {normaliserEmail(f.dernier.auteur) === normaliserEmail(moi.email) ? "Vous" : auteur?.prenom || nomAgent(auteur)} : {f.dernier.texte}
                        </span>
                      </span>
                      <span className="tchat-ligne__meta">
                        <span className="tchat-ligne__heure">{heureCourte(f.dernier.quand)}</span>
                        {f.nonLus > 0 && <span className="tchat-ligne__badge">{f.nonLus}</span>}
                      </span>
                    </button>
                    <a className="tchat-ligne__dossier fr-icon-folder-2-line" href={`#/dossiers/${f.dossier.id}`} title="Ouvrir le dossier" aria-label={`Ouvrir le dossier ${f.dossier.titre}`} />
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </div>
    );
  }

  return (
    <>
      <BandeauDirect />
      {annonces(plein_ ? "haut" : coin, vue.v === "conv" ? vue.id : null)}
      <div
        ref={fenetre}
        className={`tchat-fenetre tchat-fenetre--${coin}${plein_ ? " tchat-fenetre--plein" : ""}${sortieTchat ? " tchat-fenetre--sortie" : ""}`}
        role="dialog"
        aria-label="Messagerie"
      >
        <div className="tchat-fenetre__tete" onPointerDown={debutGlisse} title={plein_ ? undefined : "Glissez pour déplacer la fenêtre"}>
          {tete}
          {!etroit && (
            <button type="button" className={`tchat-fenetre__action ${plein ? "fr-icon-arrow-down-s-line" : "fr-icon-fullscreen-line"}`} aria-pressed={plein} aria-label={plein ? "Revenir à la petite fenêtre" : "Plein écran"} title={plein ? "Petite fenêtre" : "Plein écran"} onClick={() => setPlein(!plein)} />
          )}
          <button type="button" className="tchat-fenetre__action fr-icon-subtract-line" aria-label="Réduire la messagerie" title="Réduire" onClick={fermer} />
        </div>
        <div className="tchat-fenetre__corps">{corps}</div>
      </div>
    </>
  );
}

function LigneConversation({ c, titre, onOuvrir }: { c: Conversation; titre: string; onOuvrir: () => void }) {
  const m = useMagasin();
  const t = useMessagerie()!;
  const moi = m.moi!;
  const n = t.nonLusDe(c);
  // 0.28.2 : une mention de moi parmi les non-lus, signalée d'un « @ ».
  const lu = Math.max(0, ...m.lecturesTchat.filter((l) => l.conversation === c.id && l.agent === moi.id).map((l) => l.dernierLu));
  const mentionNonLue = n > 0 && m.messagesTchat.some((x) => x.conversation === c.id && x.id > lu && mentionne(t.contenus.get(x.id), moi.id));
  const autre = c.nature === "directe" ? m.agents.find((a) => a.id === c.membres.find((x) => x !== moi.id)) : undefined;
  const maintenant = Math.floor(Date.now() / 1000);
  const dernier = [...m.messagesTchat]
    .filter((x) => x.conversation === c.id && (!x.visibleLe || x.visibleLe <= maintenant || normaliserEmail(x.auteur) === normaliserEmail(moi.email)))
    .sort((a, b) => b.quand - a.quand || b.id - a.id)
    .find((x) => x.supprime || (t.contenus.has(x.id) && !estCache(t.contenus.get(x.id))));
  const contenu = dernier ? (t.contenus.get(dernier.id) as Contenu | null | undefined) : undefined;
  const auteur = dernier && normaliserEmail(dernier.auteur) === normaliserEmail(moi.email) ? "Vous : " : c.nature === "groupe" && dernier ? `${trouverAgent(m.agents, dernier.auteur)?.prenom ?? ""} : ` : "";
  const resume = !t.aUneCle(c) ? "En attente de la clé…" : !dernier ? "Nouvelle conversation" : dernier.supprime ? "Message retiré" : apercu(contenu, (id) => m.agents.find((a) => a.id === id)?.prenom ?? "quelqu'un");
  return (
    <li className={`tchat-ligne${n ? " tchat-ligne--non-lu" : ""}`}>
      <button type="button" className="tchat-ligne__bouton" onClick={onOuvrir}>
        {autre ? <Avatar nom={nomAgent(autre)} email={autre.email} taille="md" statut /> : <span className="tchat-groupe-icone fr-icon-team-line" aria-hidden="true" />}
        <span className="tchat-ligne__textes">
          <span className="tchat-ligne__titre">{titre}</span>
          <span className="tchat-ligne__apercu">
            {auteur}
            {resume}
          </span>
        </span>
        <span className="tchat-ligne__meta">
          <span className="tchat-ligne__heure">{heureCourte(dernier?.quand ?? c.dernierMessage)}</span>
          <span className="tchat-ligne__badges">
            {mentionNonLue && <span className="tchat-ligne__badge tchat-ligne__badge--mention" title="Vous êtes mentionné">@</span>}
            {n > 0 && <span className="tchat-ligne__badge">{n}</span>}
          </span>
        </span>
      </button>
    </li>
  );
}

/** Choisir un ou plusieurs collègues. */
function ChoixAgents({ exclus, choisis, onChoisis }: { exclus: number[]; choisis: number[]; onChoisis: (ids: number[]) => void }) {
  const m = useMagasin();
  const [q, setQ] = useState("");
  const qn = q.trim().toLowerCase();
  const candidats = m.agents
    .filter((a) => a.actif && !exclus.includes(a.id) && (!qn || `${a.prenom} ${a.nom} ${a.email}`.toLowerCase().includes(qn)))
    .sort((a, b) => nomAgent(a).localeCompare(nomAgent(b), "fr"));
  const basculer = (id: number) => onChoisis(choisis.includes(id) ? choisis.filter((x) => x !== id) : [...choisis, id]);
  return (
    <>
      {choisis.length > 0 && (
        <ul className="tchat-choisis" aria-label="Personnes choisies">
          {choisis.map((id) => {
            const a = m.agents.find((x) => x.id === id);
            return (
              <li key={id}>
                <button type="button" className="fr-tag fr-tag--sm fr-tag--dismiss" aria-label={`Retirer ${nomAgent(a)}`} onClick={() => basculer(id)}>{nomAgent(a)}</button>
              </li>
            );
          })}
        </ul>
      )}
      <div className="tchat-recherche">
        <span className="fr-icon-search-line fr-icon--sm" aria-hidden="true" />
        <input type="search" className="fr-input" placeholder="Rechercher un collègue…" aria-label="Rechercher un collègue" value={q} onChange={(e) => setQ(e.target.value)} autoFocus />
      </div>
      <ul className="tchat-liste">
        {candidats.map((a) => {
          const pret = postesFiables(m.postes, a).length > 0;
          const choisi = choisis.includes(a.id);
          return (
            <li key={a.id} className="tchat-ligne">
              <button type="button" className={`tchat-ligne__bouton${choisi ? " est-choisi" : ""}`} aria-pressed={choisi} onClick={() => basculer(a.id)}>
                <Avatar nom={nomAgent(a)} email={a.email} taille="md" statut />
                <span className="tchat-ligne__textes">
                  <span className="tchat-ligne__titre">{nomAgent(a)}</span>
                  <span className="tchat-ligne__apercu">{pret ? a.bureaux.join(", ") || a.role : "N'a pas encore ouvert la messagerie : recevra vos messages à sa première visite"}</span>
                </span>
                <span className={`tchat-coche ${choisi ? "fr-icon-checkbox-circle-fill" : ""}`} aria-hidden="true" />
              </button>
            </li>
          );
        })}
      </ul>
    </>
  );
}

function NouvelleConversation({ onCree }: { onCree: (id: number) => void }) {
  const m = useMagasin();
  const t = useMessagerie()!;
  const [choisis, setChoisis] = useState<number[]>([]);
  const [nom, setNom] = useState("");
  const [encours, setEncours] = useState(false);
  const [erreur, setErreur] = useState("");
  const creer = async () => {
    setEncours(true);
    setErreur("");
    try {
      onCree(await t.creerConversation(choisis, choisis.length > 1 ? nom : undefined));
    } catch (e) {
      setErreur(e instanceof Error ? e.message : "La conversation n'a pas pu être créée.");
      setEncours(false);
    }
  };
  return (
    <div className="tchat-nouvelle">
      <div className="tchat-defile">
        <ChoixAgents exclus={[m.moi!.id]} choisis={choisis} onChoisis={setChoisis} />
      </div>
      <div className="tchat-nouvelle__pied">
        {choisis.length > 1 && <input className="fr-input fr-mb-1w" placeholder="Nom du groupe (facultatif)" aria-label="Nom du groupe" value={nom} onChange={(e) => setNom(e.target.value)} />}
        {erreur && <p className="fr-error-text fr-mt-0">{erreur}</p>}
        <button type="button" className="fr-btn fr-btn--sm fr-icon-chat-new-line fr-btn--icon-left" disabled={!choisis.length || encours} onClick={() => void creer()}>
          {choisis.length > 1 ? `Créer le groupe (${choisis.length + 1})` : "Écrire"}
        </button>
      </div>
    </div>
  );
}

function Membres({ conversation: c, onQuitter }: { conversation: Conversation; onQuitter: () => void }) {
  const m = useMagasin();
  const t = useMessagerie()!;
  const moi = m.moi!;
  const [ajout, setAjout] = useState<number[] | null>(null);
  const [nom, setNom] = useState(t.noms.get(c.id) ?? "");
  const [quitter, setQuitter] = useState(false);
  const [erreur, setErreur] = useState("");
  const faire = (f: () => Promise<unknown>) => f().catch((e) => setErreur(e instanceof Error ? e.message : "L'opération n'a pas abouti."));
  if (ajout)
    return (
      <div className="tchat-nouvelle">
        <div className="tchat-defile">
          <ChoixAgents exclus={c.membres} choisis={ajout} onChoisis={setAjout} />
        </div>
        <div className="tchat-nouvelle__pied">
          <p className="fr-text--xs texte-discret fr-mb-1w">Les personnes ajoutées pourront lire tout l'historique de la conversation.</p>
          <div className="fr-btns-group fr-btns-group--inline-sm fr-btns-group--sm">
            <button type="button" className="fr-btn" disabled={!ajout.length} onClick={() => void faire(async () => { await t.ajouterMembres(c, ajout); setAjout(null); })}>Ajouter</button>
            <button type="button" className="fr-btn fr-btn--secondary" onClick={() => setAjout(null)}>Annuler</button>
          </div>
        </div>
      </div>
    );
  return (
    <div className="tchat-defile tchat-membres">
      {erreur && <p className="fr-error-text">{erreur}</p>}
      {c.nature === "groupe" && (
        <form
          className="tchat-membres__nom"
          onSubmit={(e) => {
            e.preventDefault();
            void faire(() => t.renommer(c, nom));
          }}
        >
          <label className="fr-label" htmlFor="tchat-nom-groupe">Nom du groupe</label>
          <div className="tchat-conv__ligne">
            <input id="tchat-nom-groupe" className="fr-input" value={nom} onChange={(e) => setNom(e.target.value)} />
            <button type="submit" className="fr-btn fr-btn--sm fr-btn--secondary" disabled={nom === (t.noms.get(c.id) ?? "")}>Renommer</button>
          </div>
        </form>
      )}
      <ul className="tchat-liste">
        {c.membres.map((id) => {
          const a = m.agents.find((x) => x.id === id);
          return (
            <li key={id} className="tchat-ligne">
              <span className="tchat-ligne__bouton">
                <Avatar nom={nomAgent(a)} email={a?.email ?? ""} taille="md" statut />
                <span className="tchat-ligne__textes">
                  <span className="tchat-ligne__titre">{id === moi.id ? "Vous" : nomAgent(a)}</span>
                  <span className="tchat-ligne__apercu">{a && postesFiables(m.postes, a).length ? `${postesFiables(m.postes, a).filter((p) => p.nature === "poste").length} poste(s) confirmé(s)` : "Pas encore de poste confirmé"}</span>
                </span>
              </span>
            </li>
          );
        })}
      </ul>
      <div className="fr-btns-group fr-btns-group--sm fr-btns-group--icon-left fr-mt-2w">
        <button type="button" className="fr-btn fr-btn--secondary fr-icon-user-add-line" onClick={() => setAjout([])}>Ajouter des personnes</button>
        {c.nature === "groupe" && !quitter && (
          <button type="button" className="fr-btn fr-btn--tertiary fr-icon-logout-box-r-line" onClick={() => setQuitter(true)}>Quitter le groupe</button>
        )}
      </div>
      {quitter && (
        <div className="fr-alert fr-alert--warning fr-alert--sm">
          <p>Vous ne recevrez plus les messages de ce groupe ; la suite sera chiffrée avec une nouvelle clé, que vous n'aurez pas.</p>
          <div className="fr-btns-group fr-btns-group--inline-sm fr-btns-group--sm fr-mt-1w">
            <button type="button" className="fr-btn" onClick={() => void faire(async () => { await t.quitter(c); onQuitter(); })}>Quitter</button>
            <button type="button" className="fr-btn fr-btn--secondary" onClick={() => setQuitter(false)}>Rester</button>
          </div>
        </div>
      )}
    </div>
  );
}
