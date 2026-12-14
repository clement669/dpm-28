/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §REPERES-ECRAN — Version 0.26.0 : les repères à l'écran (§REPERES).
 *  - PastilleRepere : un repère comme un petit objet arrondi (icône, titre, détail), qui y mène
 *    d'un clic ; un repère dont la cible a disparu reste lisible, en grisé, sans lien.
 *  - BoutonsRepere : sur tout ce qui se range (fiche de l'annuaire, vue de la carte, dossier,
 *    écrit), l'étoile des favoris, « Ranger… » (listes, raccourcis de l'accueil) et « Envoyer… »
 *    (à des collègues, par une notification).
 */
import { NouveauDossier } from "./NouveauDossier";
import { ReactNode, useMemo, useRef, useState } from "react";
import { useMagasin } from "../donnees/magasin";
import { useReperes } from "../hooks/useReperes";
import { useMessagerie } from "../hooks/useMessagerie";
import { titreConversation } from "../lib/tchat";
import { glisserRepere, useIci } from "../lib/ici";
import { nomAgent } from "../lib/agents";
import { MAX_RACCOURCIS } from "../lib/personnalisation";
import { peutVoirDetail } from "../lib/droits";
import { estClos } from "../lib/referentiels";
import { lienRepere, NATURES_REPERE, Repere, RepereAffiche, texteDisparu } from "../lib/reperes";
import { BulleFlottante } from "./BulleFlottante";

export function PastilleRepere({ repere, affiche, note, compacte, children }: { repere: Repere; affiche: RepereAffiche; note?: string; compacte?: boolean; children?: ReactNode }) {
  const contenu = (
    <>
      <span className={`${affiche.icone} pastille-repere__icone`} aria-hidden="true" />
      <span className="pastille-repere__texte">
        <span className="pastille-repere__titre">{affiche.titre}</span>
        {!compacte && (affiche.disparu ? <span className="pastille-repere__detail">{texteDisparu(repere.type)}{affiche.detail ? ` · ${affiche.detail}` : ""}</span> : affiche.detail && <span className="pastille-repere__detail">{affiche.detail}</span>)}
        {!compacte && note && <span className="pastille-repere__note">{note}</span>}
      </span>
    </>
  );
  return (
    <span className={`pastille-repere${affiche.disparu ? " pastille-repere--disparu" : ""}${compacte ? " pastille-repere--compacte" : ""}`} title={compacte ? `${NATURES_REPERE[repere.type]} : ${affiche.titre}` : undefined}>
      {affiche.disparu ? (
        <span className="pastille-repere__corps">{contenu}</span>
      ) : (
        // 0.28.0 : une pastille se glisse jusqu'à la messagerie (§ICI-GLISSER).
        <a className="pastille-repere__corps" href={affiche.lien} onDragStart={(e) => glisserRepere(e.dataTransfer, repere)}>
          {contenu}
        </a>
      )}
      {children}
    </span>
  );
}

type SourceRepere = Repere | (() => Repere);
const lire = (s: SourceRepere) => (typeof s === "function" ? s() : s);

/** §REPERES-BOUTONS — L'étoile, « Ranger… » et « Envoyer… ». */
export function BoutonsRepere({ repere, envoyer = true, ici = true }: { repere: SourceRepere; envoyer?: boolean; ici?: boolean }) {
  const m = useMagasin();
  // 0.28.0 : ce qui a des boutons de repère est « où j'en suis » pour la messagerie (§ICI).
  useIci(repere, ici);
  const r = useReperes();
  const [ouvert, setOuvert] = useState<"" | "ranger" | "envoyer">("");
  const [instant, setInstant] = useState<Repere | null>(null);
  const boutonRanger = useRef<HTMLButtonElement>(null);
  const boutonEnvoyer = useRef<HTMLButtonElement>(null);
  if (m.enTantQue || !m.moi) return null;
  // Pour une vue de la carte, le repère se lit au moment du clic (centre et zoom du moment).
  const courant = instant ?? (typeof repere === "function" ? null : repere);
  const favori = courant ? r.estFavori(courant) : false;
  const ouvrir = (quoi: "ranger" | "envoyer") => {
    setInstant(lire(repere));
    setOuvert(ouvert === quoi ? "" : quoi);
  };
  return (
    <span className="boutons-repere">
      {typeof repere !== "function" && (
        <button
          type="button"
          className={`etoile ${favori ? "etoile--active fr-icon-star-fill" : "fr-icon-star-line"}`}
          aria-pressed={favori}
          aria-label={favori ? "Retirer de mes favoris" : "Ajouter à mes favoris"}
          title={favori ? "Retirer de mes favoris" : "Ajouter à mes favoris"}
          onClick={() => void r.basculerFavori(repere)}
        />
      )}
      <button ref={boutonRanger} type="button" className="bouton-rond fr-icon-bookmark-line" aria-label="Ranger dans une liste…" title="Ranger dans une liste…" aria-expanded={ouvert === "ranger"} onClick={() => ouvrir("ranger")} />
      {envoyer && (
        <button ref={boutonEnvoyer} type="button" className="bouton-rond fr-icon-send-plane-line" aria-label="Envoyer à un collègue…" title="Envoyer à un collègue…" aria-expanded={ouvert === "envoyer"} onClick={() => ouvrir("envoyer")} />
      )}
      {ouvert === "ranger" && instant && (
        <BulleFlottante ancre={boutonRanger.current} titre="Ranger" onFermer={() => setOuvert("")} largeur={20} alignement="droite">
          <Ranger repere={instant} />
        </BulleFlottante>
      )}
      {ouvert === "envoyer" && instant && (
        <BulleFlottante ancre={boutonEnvoyer.current} titre="Envoyer à un collègue" onFermer={() => setOuvert("")} largeur={22} alignement="droite">
          <Envoyer repere={instant} onFini={() => setOuvert("")} />
        </BulleFlottante>
      )}
    </span>
  );
}

/** Les listes où ranger le repère, cochées quand il y est déjà ; et les raccourcis de l'accueil. */
function Ranger({ repere }: { repere: Repere }) {
  const m = useMagasin();
  const r = useReperes();
  const [nouvelle, setNouvelle] = useState("");
  const [occupe, setOccupe] = useState(false);
  const p = m.parametres;
  const adresse = lienRepere(repere);
  const raccourci = p.raccourcis.some((x) => x.adresse === adresse);
  const listes = [...(r.listes.favoris ? [r.listes.favoris] : []), ...r.listes.miennes, ...r.listes.equipe];
  const faire = async (f: () => Promise<unknown>) => {
    setOccupe(true);
    try {
      await f();
    } finally {
      setOccupe(false);
    }
  };
  return (
    <div className="ranger-repere">
      <p className="ranger-repere__quoi">
        <span className="fr-text--xs texte-discret">{NATURES_REPERE[repere.type]}</span>
        <strong>{repere.titre}</strong>
      </p>
      <ul className="ranger-repere__listes">
        {!r.listes.favoris && (
          <li>
            <div className="fr-checkbox-group fr-checkbox-group--sm">
              <input type="checkbox" id="ranger-favoris" checked={false} disabled={occupe} onChange={() => void faire(() => r.basculerFavori(repere))} />
              <label className="fr-label" htmlFor="ranger-favoris">★ Favoris</label>
            </div>
          </li>
        )}
        {listes.map((l) => {
          const dedans = r.estDans(repere, { liste: l.id });
          return (
            <li key={l.id}>
              <div className="fr-checkbox-group fr-checkbox-group--sm">
                <input
                  type="checkbox"
                  id={`ranger-${l.id}`}
                  checked={dedans}
                  disabled={occupe}
                  onChange={() => void faire(() => (dedans ? r.retirerDe(repere, { liste: l.id }) : r.placer(repere, { liste: l.id })))}
                />
                <label className="fr-label" htmlFor={`ranger-${l.id}`}>
                  {l.favoris ? "★ Favoris" : l.nom}
                  {l.partagee && <span className="fr-hint-text">{l.proprietaire.toLowerCase() === r.email.toLowerCase() ? "Partagée avec l'équipe" : `Liste de l'équipe`}</span>}
                </label>
              </div>
            </li>
          );
        })}
      </ul>
      <form
        className="ranger-repere__nouvelle"
        onSubmit={(e) => {
          e.preventDefault();
          if (!nouvelle.trim()) return;
          void faire(async () => {
            const id = await r.creerListe(nouvelle);
            await r.placer(repere, { liste: id });
            setNouvelle("");
          });
        }}
      >
        <input className="fr-input fr-input--sm" aria-label="Nom d'une nouvelle liste" placeholder="Nouvelle liste…" value={nouvelle} onChange={(e) => setNouvelle(e.target.value)} />
        <button type="submit" className="fr-btn fr-btn--sm fr-btn--secondary fr-icon-add-line" title="Créer la liste et y ranger" aria-label="Créer la liste et y ranger" disabled={!nouvelle.trim() || occupe} />
      </form>
      <VersDossier repere={repere} />
      <div className="fr-checkbox-group fr-checkbox-group--sm ranger-repere__raccourci">
        <input
          type="checkbox"
          id="ranger-raccourci"
          checked={raccourci}
          disabled={!raccourci && p.raccourcis.length >= MAX_RACCOURCIS}
          onChange={() =>
            void m.enregistrerParametres({ ...p, raccourcis: raccourci ? p.raccourcis.filter((x) => x.adresse !== adresse) : [...p.raccourcis, { titre: repere.titre, adresse }] })
          }
        />
        <label className="fr-label" htmlFor="ranger-raccourci">
          Raccourci sur l'accueil
          {!raccourci && p.raccourcis.length >= MAX_RACCOURCIS && <span className="fr-hint-text">Vous avez déjà {MAX_RACCOURCIS} raccourcis.</span>}
        </label>
      </div>
      <a className="fr-link fr-text--sm fr-icon-arrow-right-line fr-link--icon-right" href="#/listes">Mes listes</a>
    </div>
  );
}

/**
 * §REPERES-ENVOYER-ECRAN — Envoyer un repère à des collègues. Depuis 0.28.0, par la messagerie (chiffrée :
 * une conversation à deux par collègue choisi, ou un groupe) ou, comme avant, par une notification.
 */
function Envoyer({ repere, onFini }: { repere: Repere; onFini: () => void }) {
  const m = useMagasin();
  const r = useReperes();
  const t = useMessagerie();
  const parTchat = t?.statut === "pret";
  const [voie, setVoie] = useState<"tchat" | "notification">(parTchat ? "tchat" : "notification");
  const [choisis, setChoisis] = useState<number[]>([]);
  const [groupes, setGroupes] = useState<number[]>([]);
  const [mot, setMot] = useState("");
  const [etat, setEtat] = useState<"" | "envoi" | "envoye">("");
  const [erreur, setErreur] = useState("");
  const collegues = useMemo(() => m.agents.filter((a) => a.actif && a.id !== m.moi?.id).sort((a, b) => nomAgent(a).localeCompare(nomAgent(b), "fr")), [m.agents, m.moi]);
  const mesGroupes = voie === "tchat" && t ? t.mesConversations.filter((c) => c.nature === "groupe" && t.aUneCle(c)) : [];
  const nombre = choisis.length + (voie === "tchat" ? groupes.length : 0);
  if (etat === "envoye")
    return (
      <p className="fr-text--sm envoyer-repere__fait" role="status">
        <span className="fr-icon-checkbox-circle-line" aria-hidden="true" />{" "}
        {voie === "tchat" ? "Envoyé dans la messagerie." : `Envoyé. ${choisis.length > 1 ? "Vos collègues le retrouvent" : "Votre collègue le retrouve"} dans ses notifications.`}
      </p>
    );
  const envoyer = async () => {
    if (voie === "notification") return r.envoyer(repere, choisis, mot);
    const contenu = { t: "repere" as const, repere, ...(mot.trim() ? { mot: mot.trim() } : {}) };
    for (const id of choisis) {
      const cid = await t!.creerConversation([id]);
      const c = m.conversations.find((x) => x.id === cid) ?? { id: cid, nature: "directe" as const, nomChiffre: "", membres: [m.moi!.id, id], version: 1, creePar: "", creeLe: 0, dernierMessage: 0 };
      await t!.envoyer(c, contenu);
    }
    for (const id of groupes) {
      const c = t!.mesConversations.find((x) => x.id === id);
      if (c) await t!.envoyer(c, contenu);
    }
  };
  return (
    <form
      className="envoyer-repere"
      onSubmit={(e) => {
        e.preventDefault();
        if (!nombre) return;
        setEtat("envoi");
        setErreur("");
        void envoyer()
          .then(() => {
            setEtat("envoye");
            window.setTimeout(onFini, 1800);
          })
          .catch((x) => {
            setEtat("");
            setErreur(x instanceof Error ? x.message : "L'envoi n'a pas abouti.");
          });
      }}
    >
      <p className="ranger-repere__quoi">
        <span className="fr-text--xs texte-discret">{NATURES_REPERE[repere.type]}</span>
        <strong>{repere.titre}</strong>
      </p>
      {parTchat && (
        <fieldset className="fr-segmented fr-segmented--sm envoyer-repere__voie">
          <legend className="fr-segmented__legend fr-sr-only">Envoyer par</legend>
          <div className="fr-segmented__elements">
            <div className="fr-segmented__element">
              <input type="radio" id="envoyer-voie-tchat" name="envoyer-voie" checked={voie === "tchat"} onChange={() => setVoie("tchat")} />
              <label className="fr-label fr-icon-lock-line" htmlFor="envoyer-voie-tchat">Messagerie</label>
            </div>
            <div className="fr-segmented__element">
              <input type="radio" id="envoyer-voie-notif" name="envoyer-voie" checked={voie === "notification"} onChange={() => setVoie("notification")} />
              <label className="fr-label fr-icon-notification-3-line" htmlFor="envoyer-voie-notif">Notification</label>
            </div>
          </div>
        </fieldset>
      )}
      {mesGroupes.length > 0 && (
        <ul className="envoyer-repere__collegues" aria-label="Groupes">
          {mesGroupes.map((c) => (
            <li key={c.id}>
              <button type="button" aria-pressed={groupes.includes(c.id)} className={`fr-tag fr-tag--sm fr-icon-team-line fr-tag--icon-left${groupes.includes(c.id) ? " est-choisi" : ""}`} onClick={() => setGroupes(groupes.includes(c.id) ? groupes.filter((x) => x !== c.id) : [...groupes, c.id])}>
                {titreConversation(c, m.agents, m.moi!.id, t!.noms.get(c.id))}
              </button>
            </li>
          ))}
        </ul>
      )}
      <ul className="envoyer-repere__collegues" aria-label="Destinataires">
        {collegues.map((a) => (
          <li key={a.id}>
            <button type="button" aria-pressed={choisis.includes(a.id)} className={`fr-tag fr-tag--sm${choisis.includes(a.id) ? " est-choisi" : ""}`} onClick={() => setChoisis(choisis.includes(a.id) ? choisis.filter((x) => x !== a.id) : [...choisis, a.id])}>
              {nomAgent(a)}
            </button>
          </li>
        ))}
      </ul>
      <div className="fr-input-group fr-mb-1w">
        <label className="fr-label fr-text--sm" htmlFor="envoyer-mot">Un mot (facultatif)</label>
        <input id="envoyer-mot" className="fr-input fr-input--sm" value={mot} maxLength={200} onChange={(e) => setMot(e.target.value)} placeholder="Tu peux regarder celle-ci ?" />
      </div>
      {erreur && <p className="fr-error-text fr-mt-0">{erreur}</p>}
      <button type="submit" className="fr-btn fr-btn--sm fr-icon-send-plane-line fr-btn--icon-left" disabled={!nombre || etat === "envoi"}>
        {nombre > 1 ? `Envoyer (${nombre})` : "Envoyer"}
      </button>
    </form>
  );
}

/**
 * §CONTEXTE-DEPUIS-RANGER — 0.26.1 : ranger dans le contexte d'un dossier (ou d'une de ses tâches,
 * d'un de ses jalons), depuis n'importe où : une vue de la carte, une fiche, un écrit. Mes dossiers
 * en cours d'abord, puis les autres dossiers en cours que je vois.
 */
function VersDossier({ repere }: { repere: Repere }) {
  const m = useMagasin();
  const r = useReperes();
  const [dossier, setDossier] = useState(0);
  const [cible, setCible] = useState("");
  const [fait, setFait] = useState("");
  const [creer, setCreer] = useState(false);
  const moi = m.moi;
  const dossiers = useMemo(() => {
    const ouverts = m.dossiers.filter((d) => !d.archive && !estClos(d.avancement) && peutVoirDetail(moi ?? undefined, d, m.taches) && !(repere.type === "dossier" && Number(repere.cible.id) === d.id));
    const miens = (d: (typeof ouverts)[number]) => d.responsable === moi?.id || d.contributeurs.includes(moi?.id ?? -1);
    return [...ouverts.filter(miens), ...ouverts.filter((d) => !miens(d))];
  }, [m.dossiers, m.taches, moi, repere]);
  const nouveau = (repere.type === "fiche" || repere.type === "commune") && moi;
  if (!dossiers.length && !nouveau) return null;
  const taches = m.taches.filter((t) => t.dossier === dossier && !estClos(t.avancement));
  const jalons = m.jalons.filter((j) => j.dossier === dossier);
  const ajouter = async () => {
    const [type, id] = cible.split(":");
    await r.placer(repere, { dossier, tache: type === "t" ? Number(id) : 0, jalon: type === "j" ? Number(id) : 0 });
    setFait(m.dossiers.find((d) => d.id === dossier)?.titre ?? "");
    setDossier(0);
    setCible("");
  };
  return (
    <details className="ranger-repere__dossier">
      <summary className="fr-text--sm">Contexte d'un dossier…</summary>
      <div className="fr-select-group fr-mt-1w fr-mb-1w">
        <label className="fr-label fr-text--sm" htmlFor="ranger-dossier">Dossier</label>
        <select id="ranger-dossier" className="fr-select" value={dossier} onChange={(e) => { setDossier(Number(e.target.value)); setCible(""); setFait(""); }}>
          <option value={0}>Choisir un dossier</option>
          {dossiers.map((d) => <option key={d.id} value={d.id}>{d.titre}</option>)}
        </select>
      </div>
      {dossier > 0 && (taches.length > 0 || jalons.length > 0) && (
        <div className="fr-select-group fr-mb-1w">
          <label className="fr-label fr-text--sm" htmlFor="ranger-cible">Où</label>
          <select id="ranger-cible" className="fr-select" value={cible} onChange={(e) => setCible(e.target.value)}>
            <option value="">Tout le dossier</option>
            {taches.length > 0 && <optgroup label="Une tâche">{taches.map((t) => <option key={t.id} value={`t:${t.id}`}>{t.titre}</option>)}</optgroup>}
            {jalons.length > 0 && <optgroup label="Un jalon">{jalons.map((j) => <option key={j.id} value={`j:${j.id}`}>{j.titre}</option>)}</optgroup>}
          </select>
        </div>
      )}
      <button type="button" className="fr-btn fr-btn--sm fr-btn--secondary" disabled={!dossier} onClick={() => void ajouter()}>Ajouter au contexte</button>
      {fait && <p className="fr-text--xs texte-succes fr-mt-1w fr-mb-0" role="status">Ajouté au contexte de « {fait} ».</p>}
      {/* Lot L (§DOSSIERS-NOUVEAU-DEPUIS) : un nouveau dossier, avec cet établissement ou cette commune dans son contexte. */}
      {nouveau && (
        <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline fr-icon-add-line fr-btn--icon-left fr-mt-1w" onClick={() => setCreer(true)}>
          Nouveau dossier avec « {repere.titre} »
        </button>
      )}
      {creer && <NouveauDossier avec={repere} onFermer={() => setCreer(false)} />}
    </details>
  );
}
