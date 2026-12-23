/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §MAIL-PAGE — Version 0.103.0 : la boîte mail du logiciel pour Windows. Les boîtes et leurs dossiers à gauche,
 * la liste, le message, et le volet « Contexte » qui le relie au reste de l'outil. Des onglets gardent plusieurs
 * messages ouverts ; la page, ou un message, s'ouvre aussi dans une autre fenêtre.
 *
 * L'état vit dans §MAIL-MAGASIN : quitter la page et y revenir la retrouve telle quelle. Au clavier : ↑ ↓ (ou
 * j k) d'un message à l'autre, Entrée ouvre un onglet, Suppr, a (archiver), s (suivre), u (non lu), v (ranger),
 * c (volet « Contexte »), / (chercher), n (nouveau message), r (répondre), Maj r (à tous), f (transférer).
 */
import { useEffect, useState } from "react";
import { Fenetre } from "../../components/Fenetre";
import { Galet } from "../../components/Matiere";
import { useAuteurDocument } from "../../components/AuteurDocument";
import { useMagasin } from "../../donnees/magasin";
import { CLE_PAPIER, lirePapier } from "../../lib/papierEnTete";
import { Compte, DossierMail, identifiantPropose } from "../../lib/mail";
import { normaliser } from "../../lib/annuaire";
import { ouvrirDansUneFenetre } from "../fenetres";
import { FenetreAttentes } from "./AttentesMail";
import { ColonneDossiers, IconeDossier } from "./ColonneDossiers";
import { EcrireMail } from "./EcrireMail";
import { FenetreFiltres } from "./FiltresMail";
import { FormulaireCompte } from "./FormulaireCompte";
import { changerVolet, classer, lireVolet, ouvrirFiltre, Paquet, useARanger, useAttentesOuvertes, useFiltreOuvert, useVolet } from "./gestes";
import { ListeMail } from "./ListeMail";
import { activer, Annonce, choisir, cocher, compteDe, deplacer, dire, dossierDuRole, EtatMail, installerEcoute, Lieu, lireComptes, listeVue, marquer, ouvrirAdresse, ouvrirCompte, ouvrirOnglet, releverTout, Repere, resumeDe, taire, useMail } from "./magasin";
import { MessageMail } from "./MessageMail";
import { useTeintes } from "./regles";
import { definirAuteur, ecrire, fermer, repondreA } from "./redactions";

const dansUnChamp = (cible: EventTarget | null) => {
  const el = cible as HTMLElement | null;
  return Boolean(el && (el.isContentEditable || ["TEXTAREA", "SELECT"].includes(el.tagName) || (el.tagName === "INPUT" && (el as HTMLInputElement).type !== "checkbox")));
};

export function BoiteMail({ message }: { message?: Repere }) {
  const m = useMagasin();
  const e = useMail();
  const [volet] = useVolet();
  const [formulaire, setFormulaire] = useState<{ compte: Compte | null } | null>(null);
  const [releve, setReleve] = useState(false);
  const aRanger = useARanger();
  const filtre = useFiltreOuvert();
  const attentes = useAttentesOuvertes();
  const moi = m.moi;
  const suggestion = moi ? { identifiant: identifiantPropose(moi.email, moi.prenom, moi.nom), adresse: moi.email } : undefined;

  // La première signature proposée : ce que l'outil sait déjà de l'agent.
  const auteur = useAuteurDocument(null);
  const service = lirePapier(m.configuration[CLE_PAPIER]).service.replace(/\s*\n\s*/g, " ").trim();
  definirAuteur(auteur ? { nom: `${auteur.prenom} ${auteur.nom}`.trim(), adresse: auteur.courriel, signature: [`${auteur.prenom} ${auteur.nom}`.trim(), auteur.fonction === "Agent" ? "" : auteur.fonction, service, auteur.telephone].filter(Boolean).join("\n") } : { nom: "", adresse: "", signature: "" });

  // §MAIL-PAGE-DEPART — Les comptes, puis le dossier où l'on était, sinon la réception de la première boîte.
  useEffect(() => {
    installerEcoute();
    void (async () => {
      const comptes = e.comptes ?? (await lireComptes());
      if (message) ouvrirAdresse(message);
      if (e.ici || !comptes.length) return;
      let avant: Lieu | null = null;
      try {
        avant = JSON.parse(sessionStorage.getItem("dpm-mail-ici") ?? "null") as Lieu | null;
      } catch {
        /* on part de la réception */
      }
      await Promise.all(comptes.map((c) => ouvrirCompte(c.id, c === (comptes.find((x) => x.id === (message?.compte ?? avant?.compte)) ?? comptes[0]) ? (message ?? avant ?? undefined) : null)));
    })().catch((x) => dire(`Vos boîtes n'ont pas pu être lues : ${x instanceof Error ? x.message : String(x)}`, { erreur: true }));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useClavier(e);

  if (!e.comptes) return <div className="mail-page" aria-busy="true" />;
  if (!e.comptes.length) return <Accueil suggestion={suggestion} />;

  const onglet = e.onglets.find((o) => o.id === e.actif);
  const liste = listeVue(e);
  const repere: Repere | null = onglet ?? (e.ici && liste && e.choisi !== null ? { ...e.ici, generation: liste.generation, uid: e.choisi } : null);
  const resume = repere ? resumeDe(e, repere) : undefined;
  const relever = async () => {
    setReleve(true);
    await releverTout(() => false, true).catch(() => undefined);
    setReleve(false);
  };
  const dossierAffiche = e.ici && e.dossiers[e.ici.compte]?.find((d) => d.nom === e.ici!.dossier);

  return (
    <div className="mail-page">
      <h1 className="fr-sr-only">Boîte mail</h1>
      <div className="mail-onglets">
        <div className="mail-onglets__liste" role="tablist" aria-label="Onglets de la boîte mail">
          <button type="button" role="tab" className="mail-onglet" aria-selected={!onglet} onClick={() => activer("")}>
            <span className="fr-icon-inbox-line fr-icon--sm" aria-hidden="true" /> <span>{dossierAffiche?.titre ?? "Boîte mail"}</span>
          </button>
          {e.onglets.map((o) => (
            <span key={o.id} className="mail-onglet" role="presentation" data-actif={o.id === e.actif || undefined} onAuxClick={(x) => x.button === 1 && fermer(o)}>
              <button type="button" role="tab" aria-selected={o.id === e.actif} title={o.objet} onClick={() => activer(o.id)}>
                {o.redaction ? <span className="mail-onglet__plume fr-icon-pencil-line fr-icon--sm" aria-hidden="true" /> : <span className="mail-onglet__point" aria-hidden="true" style={{ background: `var(--text-label-${compteDe(o.compte)?.couleur ?? "blue-ecume"})` }} />}
                <span>{o.objet}</span>
              </button>
              <button type="button" className="mail-onglet__fermer fr-icon-close-line" title="Fermer l'onglet" aria-label={`Fermer l'onglet « ${o.objet} »`} onClick={() => fermer(o)} />
            </span>
          ))}
        </div>
        <span className="mail-onglets__gestes">
          <button type="button" className={`fr-btn fr-btn--sm fr-btn--tertiary-no-outline fr-icon-refresh-line${releve ? " mail-tourne" : ""}`} disabled={releve} title={e.releve ? `Relever le courrier (dernière fois à ${new Date(e.releve).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })})` : "Relever le courrier"} onClick={() => void relever()}>Relever le courrier</button>
          <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline fr-icon-filter-line" title="Filtres : ranger les messages dès leur arrivée" onClick={() => ouvrirFiltre("tous")}>Filtres</button>
          <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline fr-icon-window-2-line" title="Ouvrir la boîte mail dans une autre fenêtre" onClick={() => void ouvrirDansUneFenetre("#/boite-mail", "Boîte mail").catch((x: Error) => dire(`La fenêtre n'a pas pu s'ouvrir : ${x.message}`, { erreur: true }))}>Ouvrir dans une autre fenêtre</button>
          <a className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline fr-icon-settings-5-line" title="Réglages de la boîte mail" href="#/reglages-poste">Réglages de la boîte mail</a>
        </span>
      </div>
      {onglet ? (
        <div className="mail-corps-page mail-corps-page--seul">
          {onglet.redaction ? <EcrireMail key={onglet.id} id={onglet.redaction} /> : resume ? <MessageMail key={onglet.id} repere={onglet} resume={resume} dansOnglet /> : <div className="mail-vide" role="status"><p>Ouverture du message…</p></div>}
        </div>
      ) : (
        <div className={`mail-corps-page${volet && repere ? " mail-corps-page--volet" : ""}`}>
          <ColonneDossiers e={e} onCompte={(c) => setFormulaire({ compte: c })} />
          <ListeMail e={e} />
          {repere && resume ? (
            <MessageMail key={`${repere.compte}/${repere.dossier}/${repere.uid}`} repere={repere} resume={resume} />
          ) : !e.ici ? (
            <div />
          ) : (
            <div className="mail-vide mail-vide--grand">
              <Galet icone="fr-icon-mail-open-line" teinte="blue-ecume" taille={4} />
              <p><strong>Choisissez un message</strong></p>
              <p className="texte-discret">Avec les flèches <kbd className="touche">↑</kbd> <kbd className="touche">↓</kbd>, ou d'un clic. <kbd className="touche">Entrée</kbd> l'ouvre dans un onglet.</p>
            </div>
          )}
        </div>
      )}
      {e.annonce && <Bandeau key={e.annonce.cle} a={e.annonce} />}
      {aRanger && <FenetreRanger e={e} paquet={aRanger} onFermer={() => classer(null)} />}
      {filtre && <FenetreFiltres e={e} ouvert={filtre} compte={e.ici?.compte ?? e.comptes[0].id} />}
      {attentes && <FenetreAttentes />}
      {formulaire && (
        <Fenetre titre={formulaire.compte ? `Boîte « ${formulaire.compte.nom} »` : "Ajouter une boîte"} onFermer={() => setFormulaire(null)}>
          <FormulaireCompte compte={formulaire.compte} comptes={e.comptes} suggestion={suggestion} onAnnuler={() => setFormulaire(null)} onFini={(c) => { setFormulaire(null); dire(`« ${c.nom} » est connectée`); void ouvrirCompte(c.id); }} />
        </Fenetre>
      )}
    </div>
  );
}

/** Le premier lancement : ce que la boîte mail apporte, et le mot de passe pour seule question. */
function Accueil({ suggestion }: { suggestion?: { identifiant: string; adresse: string } }) {
  return (
    <div className="mail-accueil">
      <div className="mail-accueil__texte">
        <Galet icone="fr-icon-mail-line" teinte="blue-ecume" taille={4} />
        <h1>Vos courriels, au milieu de vos dossiers</h1>
        <ul>
          <li><span className="fr-icon-folder-2-line" aria-hidden="true" /><span><strong>Le dossier reconnu</strong> dès l'objet : [EILE], un titre, une conversation déjà rangée.</span></li>
          <li><span className="fr-icon-building-line" aria-hidden="true" /><span><strong>L'école qui écrit</strong>, ses effectifs et sa direction, à côté du message.</span></li>
          <li><span className="fr-icon-calendar-2-line" aria-hidden="true" /><span><strong>Les rendez-vous repérés</strong>, à inscrire au calendrier en un clic.</span></li>
          <li><span className="fr-icon-tools-line" aria-hidden="true" /><span><strong>Les pièces jointes</strong> vues sur place, puis envoyées dans la boîte à outils ou un dossier.</span></li>
        </ul>
        <p className="texte-discret">Vos courriels restent sur le serveur de l'académie : rien n'est copié dans Grist sans votre clic. Thunderbird continue de fonctionner à côté.</p>
      </div>
      <section className="bloc mail-accueil__carte">
        <h2 className="fr-h5">Connecter votre boîte</h2>
        <FormulaireCompte compte={null} comptes={[]} suggestion={suggestion} onFini={(c) => void ouvrirCompte(c.id)} />
      </section>
    </div>
  );
}

/** §MAIL-CLAVIER — Les raccourcis de la boîte mail, muets dans un champ ou quand une fenêtre est ouverte. */
function useClavier(e: EtatMail) {
  useEffect(() => {
    const touche = (ev: KeyboardEvent) => {
      if (ev.defaultPrevented || ev.altKey || ev.metaKey || dansUnChamp(ev.target) || document.querySelector('[role="dialog"][aria-modal="true"], .panneau, [role="menu"]')) return;
      if (ev.ctrlKey) {
        if (ev.key.toLowerCase() === "w" && e.actif) {
          ev.preventDefault();
          const o = e.onglets.find((x) => x.id === e.actif);
          if (o) fermer(o);
        }
        return;
      }
      const liste = listeVue(e);
      const onglet = e.onglets.find((o) => o.id === e.actif);
      if (ev.key === "Escape") {
        if (onglet) activer("");
        else if (e.coches.size) cocher(new Set());
        return;
      }
      if (ev.key === "/" && !onglet) {
        ev.preventDefault();
        document.getElementById("mail-chercher")?.focus();
        return;
      }
      if (ev.key === "n") {
        ev.preventDefault();
        ecrire();
        return;
      }
      if (ev.key === "c") {
        changerVolet(!lireVolet());
        return;
      }
      if (!onglet && liste && ["ArrowDown", "ArrowUp", "j", "k"].includes(ev.key)) {
        const i = liste.messages.findIndex((x) => x.uid === e.choisi);
        const suivant = liste.messages[i < 0 ? 0 : i + (ev.key === "ArrowDown" || ev.key === "j" ? 1 : -1)];
        ev.preventDefault();
        if (suivant) choisir(suivant.uid);
        return;
      }
      const r: Repere | null = onglet ?? (e.ici && liste && e.choisi !== null ? { ...e.ici, generation: liste.generation, uid: e.choisi } : null);
      const x = r && resumeDe(e, r);
      if (!r || !x) return;
      const uids = !onglet && e.coches.size ? [...e.coches] : [r.uid];
      const pluriel = uids.length > 1 ? "s" : "";
      const vers = (role: DossierMail["role"], quoi: string) => {
        const d = dossierDuRole(r.compte, role);
        if (d) void deplacer(r, r.generation, uids, d, quoi);
        else dire(`Cette boîte n'a pas de dossier « ${role === "archives" ? "Archives" : "Corbeille"} »`, { erreur: true });
      };
      // Une touche tapée sur un bouton de l'écran garde son rôle (Entrée l'actionne), sauf sur la liste.
      const surBouton = (ev.target as HTMLElement | null)?.closest?.("button, a, summary") && !(ev.target as HTMLElement).closest(".mail-ligne__corps");
      const brouillon = dossierDuRole(r.compte, "brouillons")?.nom === r.dossier;
      if (ev.key === "Enter" && !onglet && !surBouton) brouillon ? void repondreA(r, x, "reprendre") : ouvrirOnglet(r, x.objet);
      else if (!brouillon && ["r", "R", "f"].includes(ev.key)) void repondreA(r, x, ev.key === "f" ? "transferer" : ev.key === "R" ? "tous" : "repondre");
      else if (ev.key === "Delete") vers("corbeille", "mis à la corbeille");
      else if (ev.key === "a") vers("archives", `archivé${pluriel}`);
      else if (ev.key === "s") void marquer(r, r.generation, uids, "suivi", !x.suivi);
      else if (ev.key === "u") void marquer(r, r.generation, uids, "lu", !x.lu);
      else if (ev.key === "v") classer({ compte: r.compte, dossier: r.dossier, generation: r.generation, uids });
      else return;
      ev.preventDefault();
    };
    window.addEventListener("keydown", touche);
    return () => window.removeEventListener("keydown", touche);
  }, [e]);
}

/** Ce qui vient de se passer, avec de quoi l'annuler. Une erreur reste plus longtemps. */
function Bandeau({ a }: { a: Annonce }) {
  const [survol, setSurvol] = useState(false);
  useEffect(() => {
    if (survol) return;
    const t = window.setTimeout(taire, a.erreur ? 12000 : a.annuler || a.action ? 8000 : 4000);
    return () => window.clearTimeout(t);
  }, [survol, a]);
  return (
    <div className={`mail-annonce m-verre-leger${a.erreur ? " mail-annonce--erreur" : ""}`} role={a.erreur ? "alert" : "status"} onMouseEnter={() => setSurvol(true)} onMouseLeave={() => setSurvol(false)}>
      <span className={`${a.erreur ? "fr-icon-error-warning-line" : "fr-icon-checkbox-circle-line"} fr-icon--sm`} aria-hidden="true" />
      <span>{a.texte}</span>
      {a.annuler && <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary" onClick={() => { taire(); a.annuler!(); }}>Annuler</button>}
      {a.action && <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary" onClick={() => { taire(); a.action!.faire(); }}>{a.action.libelle}</button>}
      <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline fr-icon-close-line" title="Fermer" onClick={taire}>Fermer</button>
    </div>
  );
}

const CLE_RECENTS = "dpm-mail-rangements";
/** §MAIL-RANGER — Vers quel dossier de la boîte ? Quelques lettres suffisent ; les derniers utilisés d'abord. */
function FenetreRanger({ e, paquet, onFermer }: { e: EtatMail; paquet: Paquet; onFermer: () => void }) {
  const [texte, setTexte] = useState("");
  const teintes = useTeintes();
  const recents = (() => {
    try {
      return JSON.parse(localStorage.getItem(CLE_RECENTS) ?? "[]") as string[];
    } catch {
      return [];
    }
  })();
  const cle = (d: DossierMail) => `${paquet.compte}/${d.nom}`;
  const rang = (d: DossierMail) => (recents.includes(cle(d)) ? recents.indexOf(cle(d)) : 99);
  const mots = normaliser(texte).split(" ").filter(Boolean);
  const dossiers = (e.dossiers[paquet.compte] ?? []).filter((d) => d.ouvrable && d.nom !== paquet.dossier && mots.every((x) => normaliser(d.titre).includes(x)));
  const tries = texte ? dossiers : [...dossiers].sort((a, b) => rang(a) - rang(b));
  const ranger = (d: DossierMail) => {
    try {
      localStorage.setItem(CLE_RECENTS, JSON.stringify([cle(d), ...recents.filter((x) => x !== cle(d))].slice(0, 6)));
    } catch {
      /* rien à retenir */
    }
    onFermer();
    void deplacer(paquet, paquet.generation, paquet.uids, d);
  };
  return (
    <Fenetre titre={paquet.uids.length > 1 ? `Ranger ${paquet.uids.length} messages` : "Ranger le message"} onFermer={onFermer}>
      <label className="fr-label" htmlFor="mail-ranger">Dossier de la boîte</label>
      <input id="mail-ranger" className="fr-input fr-mt-1w" autoFocus value={texte} onChange={(x) => setTexte(x.target.value)} onKeyDown={(x) => { if (x.key === "Enter" && tries[0]) { x.preventDefault(); ranger(tries[0]); } }} />
      <ul className="mail-choix">
        {tries.map((d) => (
          <li key={d.nom}>
            <button type="button" onClick={() => ranger(d)}>
              <IconeDossier d={d} teinte={teintes[cle(d)]} />
              <span>{d.titre}</span>
              {!texte && rang(d) < 99 && <small>récent</small>}
            </button>
          </li>
        ))}
        {!tries.length && <li className="texte-discret">Aucun dossier ne porte ce nom.</li>}
      </ul>
    </Fenetre>
  );
}

export default BoiteMail;
