/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §MAIL-LISTE — Version 0.103.0 : la liste des messages d'un dossier. Un message par ligne, groupés par
 * période ; l'objet, puis ce que l'outil en sait (le dossier, une pièce jointe). Au survol, les gestes
 * fréquents ; la pastille de l'expéditeur devient une case à cocher. La suite se charge en défilant.
 */
import { DragEvent, useEffect, useMemo, useRef, useState } from "react";
import { Fantome } from "../../components/Matiere";
import { dateBreve, nomDe, parPeriode, Resume } from "../../lib/mail";
import { AvatarMail } from "./AvatarMail";
import { classer, glisser } from "./gestes";
import { useDossiersReconnus, useExpediteurs } from "./liens";
import { anticiper, chargerListe, chercher, choisir, cocher, compteDe, deplacer, dossierDuRole, EtatMail, Filtre, listeVue, marquer, ouvrirOnglet, phraseErreur } from "./magasin";
import { repondreA } from "./redactions";

export const lieuDe = (e: EtatMail) => e.ici!;

export function ListeMail({ e }: { e: EtatMail }) {
  const liste = listeVue(e);
  const lieu = e.ici;
  const dossier = lieu ? e.dossiers[lieu.compte]?.find((d) => d.nom === lieu.dossier) : undefined;
  const envoyes = dossier?.role === "envoyes" || dossier?.role === "brouillons";
  const [saisie, setSaisie] = useState(e.texte);
  const messages = useMemo(() => liste?.messages ?? [], [liste?.messages]);
  const groupes = useMemo(() => parPeriode(messages), [messages]);
  const reconnaitre = useDossiersReconnus();
  const { qui } = useExpediteurs();
  const fin = useRef<HTMLDivElement>(null);
  const defile = useRef<HTMLDivElement>(null);
  const dernierCoche = useRef<number | null>(null);

  useEffect(() => setSaisie(e.texte), [e.texte, lieu]);
  // La recherche part quand on cesse de taper.
  useEffect(() => {
    if (saisie === e.texte) return;
    const t = window.setTimeout(() => void chercher(saisie, e.filtre), 350);
    return () => window.clearTimeout(t);
  }, [saisie]); // eslint-disable-line react-hooks/exhaustive-deps

  // §MAIL-LISTE-SUITE — La page suivante part avant d'atteindre le bas.
  const incomplete = Boolean(liste && !e.resultat && !liste.fin && !liste.charge && !liste.erreur && messages.length);
  useEffect(() => {
    if (!incomplete || !fin.current || !lieu) return;
    const o = new IntersectionObserver((x) => x.some((i) => i.isIntersecting) && void chargerListe(lieu, true).catch(() => undefined), { root: defile.current, rootMargin: "600px" });
    o.observe(fin.current);
    return () => o.disconnect();
  }, [incomplete, lieu, messages.length]);

  // Le message choisi reste visible, et ses voisins se préparent.
  useEffect(() => {
    if (e.choisi === null || !lieu || !liste) return;
    const ligne = defile.current?.querySelector(`[data-uid="${e.choisi}"]`);
    ligne?.scrollIntoView({ block: "nearest" });
    // Aux flèches, le focus suit le message choisi.
    if (document.activeElement?.closest(".mail-ligne__corps")) ligne?.querySelector<HTMLElement>(".mail-ligne__corps")?.focus({ preventScroll: true });
    const i = messages.findIndex((m) => m.uid === e.choisi);
    const t = window.setTimeout(() => [messages[i + 1], messages[i - 1]].forEach((m) => m && anticiper({ ...lieu, generation: liste.generation, uid: m.uid }, m.taille)), 300);
    return () => window.clearTimeout(t);
  }, [e.choisi]); // eslint-disable-line react-hooks/exhaustive-deps

  // Aucune boîte n'a pu s'ouvrir : la colonne de gauche dit pourquoi, la liste n'attend plus rien.
  if (!lieu && e.comptes?.every((c) => e.connexions[c.id]?.phase === "echec")) return <section className="mail-liste mail-vide"><span className="fr-icon-wifi-line" aria-hidden="true" /><p>Aucune boîte n'est connectée pour l'instant. La raison est indiquée à gauche.</p></section>;
  if (!lieu || !liste) return <section className="mail-liste" aria-busy="true"><Attente /></section>;
  const generation = liste.generation;
  const basculer = (uid: number, etendre: boolean) => {
    const s = new Set(e.coches);
    const [a, b] = [messages.findIndex((m) => m.uid === dernierCoche.current), messages.findIndex((m) => m.uid === uid)];
    // Maj + clic : tout ce qui est entre les deux.
    if (etendre && a >= 0) messages.slice(Math.min(a, b), Math.max(a, b) + 1).forEach((m) => s.add(m.uid));
    else if (s.has(uid)) s.delete(uid);
    else s.add(uid);
    dernierCoche.current = uid;
    cocher(s);
  };
  const filtrer = (f: Filtre) => void chercher(saisie, e.filtre === f ? "" : f);
  const saisir = (ev: DragEvent, uid: number) => {
    const uids = e.coches.has(uid) ? [...e.coches] : [uid];
    ev.dataTransfer.effectAllowed = "move";
    ev.dataTransfer.setData("text/plain", uids.length > 1 ? `${uids.length} messages` : "1 message");
    const fantome = document.createElement("div");
    fantome.className = "mail-fantome-glisse";
    fantome.textContent = uids.length > 1 ? `${uids.length} messages` : messages.find((m) => m.uid === uid)?.objet || "1 message";
    document.body.append(fantome);
    ev.dataTransfer.setDragImage(fantome, 14, 14);
    window.setTimeout(() => fantome.remove());
    glisser({ ...lieu, generation, uids });
  };
  const compte = compteDe(lieu.compte);
  const nonLus = e.compteurs[`${lieu.compte}/${lieu.dossier}`]?.nonLus ?? 0;

  return (
    <section className="mail-liste" aria-label="Messages">
      <header className="mail-liste__tete">
        <div className="mail-liste__titre">
          <h2>{dossier?.titre ?? "Dossier"}</h2>
          <span>{(e.comptes?.length ?? 0) > 1 && compte ? `${compte.nom} · ` : ""}{e.resultat ? `${e.resultat.trouves} trouvé${e.resultat.trouves > 1 ? "s" : ""}` : nonLus ? `${nonLus} non lu${nonLus > 1 ? "s" : ""}` : `${liste.total.toLocaleString("fr-FR")} message${liste.total > 1 ? "s" : ""}`}</span>
        </div>
        <div className="mail-chercher">
          <span className="fr-icon-search-line fr-icon--sm" aria-hidden="true" />
          <input id="mail-chercher" type="search" className="fr-input" placeholder="Chercher dans ce dossier" aria-label="Chercher dans ce dossier" title="Raccourci : /" value={saisie} onChange={(x) => setSaisie(x.target.value)} onKeyDown={(x) => { if (x.key === "Escape") { setSaisie(""); (x.target as HTMLElement).blur(); void chercher("", e.filtre); } }} />
        </div>
        <div className="mail-filtres" role="group" aria-label="Filtrer">
          <button type="button" className="fr-tag fr-tag--sm" aria-pressed={e.filtre === "non-lus"} onClick={() => filtrer("non-lus")}>Non lus</button>
          <button type="button" className="fr-tag fr-tag--sm" aria-pressed={e.filtre === "suivis"} onClick={() => filtrer("suivis")}>Suivis</button>
        </div>
      </header>
      {e.coches.size > 0 && <BarreSelection e={e} messages={messages} generation={generation} />}
      <div className={`mail-liste__defile${e.coches.size ? " mail-liste__defile--choix" : ""}`} ref={defile}>
        {liste.erreur && (
          <div className="mail-vide">
            <span className="fr-icon-wifi-line" aria-hidden="true" />
            <p>{phraseErreur(liste.erreur)}</p>
            <button type="button" className="fr-btn fr-btn--sm fr-btn--secondary" onClick={() => (e.resultat ? void chercher(e.texte, e.filtre) : void chargerListe(lieu).catch(() => undefined))}>Réessayer</button>
          </div>
        )}
        {!messages.length && liste.charge && <Attente />}
        {!messages.length && !liste.charge && !liste.erreur && (
          <div className="mail-vide">
            <span className={e.resultat ? "fr-icon-search-line" : "fr-icon-inbox-line"} aria-hidden="true" />
            <p>{e.resultat ? (e.texte ? `Rien ne correspond à « ${e.texte} » dans ce dossier.` : e.filtre === "non-lus" ? "Tout est lu dans ce dossier." : "Aucun message suivi dans ce dossier.") : "Ce dossier est vide."}</p>
            {e.resultat && <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary" onClick={() => { setSaisie(""); void chercher("", ""); }}>Tout afficher</button>}
          </div>
        )}
        {groupes.map((g) => (
          <div key={g.titre} role="group" aria-label={g.titre}>
            <h3 className="mail-liste__periode">{g.titre}</h3>
            <ul>
              {g.messages.map((m) => (
                <Ligne
                  key={m.uid}
                  m={m}
                  envoyes={envoyes}
                  choisi={e.choisi === m.uid}
                  coche={e.coches.has(m.uid)}
                  dossier={reconnaitre(m.objet).find((d) => d.sur)?.dossier.titre ?? ""}
                  icone={((x) => (x.type === "fiche" ? (x.fiche.categorie === "mairie" ? "fr-icon-government-line" : "fr-icon-building-line") : undefined))(qui(envoyes ? m.a[0] : m.de))}
                  onChoisir={() => choisir(m.uid)}
                  onOnglet={() => (dossier?.role === "brouillons" ? void repondreA({ ...lieu, generation, uid: m.uid }, m, "reprendre") : ouvrirOnglet({ ...lieu, generation, uid: m.uid }, m.objet))}
                  onCocher={(etendre) => basculer(m.uid, etendre)}
                  onGlisser={(ev) => saisir(ev, m.uid)}
                  onSuivre={() => void marquer(lieu, generation, [m.uid], "suivi", !m.suivi)}
                  onArchiver={geste(e, "archives", generation, m.uid)}
                  onCorbeille={geste(e, "corbeille", generation, m.uid)}
                />
              ))}
            </ul>
          </div>
        ))}
        {e.resultat && e.resultat.trouves > messages.length && messages.length > 0 && <p className="mail-liste__reste">Les {messages.length} plus récents sur {e.resultat.trouves}. Précisez la recherche pour trouver les autres.</p>}
        <div ref={fin} aria-hidden="true" />
        {liste.charge && messages.length > 0 && !e.resultat && <span className="mail-liste__suite" role="status">Lecture…</span>}
      </div>
    </section>
  );
}

/** Le geste vers la corbeille ou les archives, s'il a un sens ici. */
function geste(e: EtatMail, role: "archives" | "corbeille", generation: number, uid: number) {
  const vers = dossierDuRole(e.ici!.compte, role);
  return vers && vers.nom !== e.ici!.dossier ? () => void deplacer(e.ici!, generation, [uid], vers, role === "archives" ? "archivé" : "mis à la corbeille") : undefined;
}

interface PropsLigne {
  m: Resume;
  envoyes: boolean;
  choisi: boolean;
  coche: boolean;
  dossier: string;
  icone?: string;
  onChoisir: () => void;
  onOnglet: () => void;
  onCocher: (etendre: boolean) => void;
  onGlisser: (e: DragEvent) => void;
  onSuivre: () => void;
  onArchiver?: () => void;
  onCorbeille?: () => void;
}
function Ligne({ m, envoyes, choisi, coche, dossier, icone, ...f }: PropsLigne) {
  const personne = envoyes ? m.a[0] : m.de;
  const nom = envoyes ? (m.a.length ? `À ${nomDe(m.a[0])}${m.a.length > 1 ? ` et ${m.a.length - 1} autre${m.a.length > 2 ? "s" : ""}` : ""}` : "Sans destinataire") : nomDe(m.de);
  return (
    <li
      data-uid={m.uid}
      className={`mail-ligne${m.lu ? "" : " mail-ligne--non-lu"}${choisi ? " mail-ligne--choisi" : ""}${coche ? " mail-ligne--coche" : ""}`}
      draggable
      onDragStart={f.onGlisser}
      onDragEnd={() => glisser(null)}
    >
      <label className="mail-ligne__case" title="Cocher (Maj + clic : jusqu'ici)">
        <input type="checkbox" checked={coche} aria-label={`Cocher « ${m.objet || "sans objet"} »`} onChange={() => undefined} onClick={(e) => f.onCocher(e.shiftKey)} />
        <AvatarMail personne={personne} icone={icone} />
      </label>
      <button type="button" className="mail-ligne__corps" aria-current={choisi || undefined} onClick={(e) => (e.ctrlKey ? f.onOnglet() : e.shiftKey ? f.onCocher(true) : f.onChoisir())} onAuxClick={(e) => e.button === 1 && f.onOnglet()} onDoubleClick={f.onOnglet}>
        <span className="mail-ligne__haut">
          <span className="mail-ligne__nom">{!m.lu && <span className="fr-sr-only">Non lu : </span>}{nom}</span>
          <time dateTime={m.date?.toISOString()}>{dateBreve(m.date)}</time>
        </span>
        <span className="mail-ligne__objet">
          {m.repondu && <span className="fr-icon-reply-line" title="Répondu" aria-label="Répondu" role="img" />}
          {m.transfere && <span className="fr-icon-share-forward-line" title="Transféré" aria-label="Transféré" role="img" />}
          <span>{m.objet || "(sans objet)"}</span>
        </span>
        {(dossier || m.pieces || m.important) && (
          <span className="mail-ligne__marques">
            {m.important && <span className="mail-etiquette mail-etiquette--important">Important</span>}
            {dossier && <span className="mail-etiquette"><span className="fr-icon-folder-2-line" aria-hidden="true" /> <span>{dossier}</span></span>}
            {m.pieces && <span className="mail-ligne__pj fr-icon-attachment-line" title="Avec pièce jointe" aria-label="Avec pièce jointe" role="img" />}
          </span>
        )}
      </button>
      <span className={`mail-ligne__gestes${m.suivi ? " mail-ligne__gestes--suivi" : ""}`}>
        {f.onArchiver && <button type="button" className="fr-icon-archive-line" title="Archiver" aria-label="Archiver" tabIndex={-1} onClick={f.onArchiver} />}
        {f.onCorbeille && <button type="button" className="fr-icon-delete-line" title="Mettre à la corbeille" aria-label="Mettre à la corbeille" tabIndex={-1} onClick={f.onCorbeille} />}
        <button type="button" className={`mail-ligne__etoile ${m.suivi ? "fr-icon-star-fill mail-suivi" : "fr-icon-star-line"}`} title={m.suivi ? "Ne plus suivre" : "Suivre"} aria-label="Suivre" aria-pressed={m.suivi} tabIndex={-1} onClick={f.onSuivre} />
      </span>
    </li>
  );
}

function BarreSelection({ e, messages, generation }: { e: EtatMail; messages: Resume[]; generation: number }) {
  const lieu = e.ici!;
  const uids = [...e.coches];
  const lus = messages.filter((m) => e.coches.has(m.uid)).every((m) => m.lu);
  const archives = dossierDuRole(lieu.compte, "archives");
  const corbeille = dossierDuRole(lieu.compte, "corbeille");
  const tous = e.coches.size === messages.length;
  return (
    <div className="mail-selection" role="toolbar" aria-label="Messages cochés">
      <strong>{uids.length} coché{uids.length > 1 ? "s" : ""}</strong>
      <button type="button" className="fr-link fr-text--xs" onClick={() => cocher(tous ? new Set() : new Set(messages.map((m) => m.uid)))}>{tous ? "Aucun" : "Tous"}</button>
      <span className="mail-selection__gestes">
        <button type="button" className={`fr-btn fr-btn--sm fr-btn--tertiary-no-outline ${lus ? "fr-icon-mail-unread-line" : "fr-icon-mail-open-line"}`} title={lus ? "Marquer comme non lus" : "Marquer comme lus"} onClick={() => { void marquer(lieu, generation, uids, "lu", !lus); cocher(new Set()); }}>{lus ? "Marquer comme non lus" : "Marquer comme lus"}</button>
        <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline fr-icon-folder-2-line" title="Ranger dans un dossier de la boîte" onClick={() => classer({ ...lieu, generation, uids })}>Ranger</button>
        {archives && archives.nom !== lieu.dossier && <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline fr-icon-archive-line" title="Archiver" onClick={() => void deplacer(lieu, generation, uids, archives, uids.length > 1 ? "archivés" : "archivé")}>Archiver</button>}
        {corbeille && corbeille.nom !== lieu.dossier && <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline fr-icon-delete-line" title="Mettre à la corbeille" onClick={() => void deplacer(lieu, generation, uids, corbeille, uids.length > 1 ? "mis à la corbeille" : "mis à la corbeille")}>Mettre à la corbeille</button>}
        <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline fr-icon-close-line" title="Tout décocher" onClick={() => cocher(new Set())}>Tout décocher</button>
      </span>
    </div>
  );
}

const Attente = () => (
  <div className="mail-attente mail-attente--liste" role="status">
    <span className="fr-sr-only">Lecture des messages…</span>
    {Array.from({ length: 7 }, (_, i) => (
      <div key={i}><Fantome hauteur="2.25rem" largeur="2.25rem" rayon="50%" /><span><Fantome hauteur="0.8rem" largeur={`${50 + ((i * 17) % 30)}%`} /><Fantome hauteur="0.8rem" largeur={`${65 + ((i * 23) % 30)}%`} /></span></div>
    ))}
  </div>
);
