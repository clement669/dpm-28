/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §CONGES-TABLEAU — Un tableau de congés : la grille des demi-journées, la ligne des présents, la validation.
 *
 * On pose d'un clic, on glisse pour en poser plusieurs, et la dernière action s'annule. La phrase
 * de décompte et l'alerte de permanence viennent de lib/conges.ts (§CONGES-REGLES).
 */
import { Fragment, PointerEvent as PointerEventReact, useEffect, useMemo, useRef, useState } from "react";
import { BoutonAide } from "../components/Aide";
import { Avatar } from "../components/Avatar";
import { MessageErreur } from "../components/Erreur";
import { Fenetre } from "../components/Fenetre";
import { FenetrePeriode } from "../components/FenetrePeriode";
import { useMagasin } from "../donnees/magasin";
import { Periode } from "../donnees/modele";
import { Agent, nomAgent } from "../lib/agents";
import { aujourdhui, horodatage } from "../lib/dates";
import {
  actionsConges, cleConge, congesImposes, decompte, finFermeture, enumeration, ensembleConges, impose, indisponible, jourFerme, joursDeLaPeriode, libelleDemiJournee, MOMENTS, Moment, peutGererConges,
  peutPoserPour, peutValider, posable, presence, Presence, quantite, seuilDe, sousLeSeuil, texteCreneaux, texteDates, texteJour,
} from "../lib/conges";
import { calendrierIcs, congesVersIcs, nomFichier } from "../lib/ics";
import { telecharger } from "../technique/xlsx";

const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
const JOURS_COURTS = ["Di", "Lu", "Ma", "Me", "Je", "Ve", "Sa"];

interface Cible {
  agent: number;
  jour: number;
  moment: Moment;
}

/** Dernière action, pour « Annuler ». */
interface Derniere {
  texte: string;
  annuler: () => Promise<void>;
}

/** Tableau d'une période : une ligne par personne, deux cases par jour (matin, après-midi). */
export function TableauConges({ periode: p }: { periode: Periode }) {
  const m = useMagasin();
  const moi = m.moi!;
  const jour = aujourdhui();
  const jours = useMemo(() => joursDeLaPeriode(p), [p]);
  const agents = useMemo(
    () => m.agents.filter((a) => a.actif).sort((a, b) => (a.id === moi.id ? -1 : b.id === moi.id ? 1 : `${a.nom} ${a.prenom}`.localeCompare(`${b.nom} ${b.prenom}`, "fr"))),
    [m.agents, moi.id],
  );
  const posesServeur = useMemo(() => ensembleConges(m.conges), [m.conges]);
  // Affichage immédiat pendant l'enregistrement (la case change dès le clic).
  const [enAttente, setEnAttente] = useState<Map<string, boolean>>(new Map());
  const poses = useMemo(() => {
    if (!enAttente.size) return posesServeur;
    const s = new Set(posesServeur);
    for (const [cle, pose] of enAttente) {
      if (pose) s.add(cle);
      else s.delete(cle);
    }
    return s;
  }, [posesServeur, enAttente]);
  const [erreur, setErreur] = useState<unknown>(null);
  const [derniere, setDerniere] = useState<Derniere | null>(null);
  const [jourOuvert, setJourOuvert] = useState<number | null>(null);
  const [validation, setValidation] = useState(false);
  const [modification, setModification] = useState(false);
  const [peinture, setPeinture] = useState<{ agent: number; poser: boolean; cles: Map<string, Cible> } | null>(null);
  const ignorerClic = useRef(false);

  const valide = p.statut === "Validée";
  const verrou = valide || Boolean(m.enTantQue);
  const seuil = seuilDe(p, m.configuration);
  const presences = useMemo(() => jours.flatMap((j) => MOMENTS.map((mo) => presence(j, mo, m.agents, poses, m.fermetures, m.indisponibilites))), [jours, m.agents, poses, m.fermetures, m.indisponibilites]);
  const alertes = sousLeSeuil(presences, seuil);
  const valideur = peutValider(moi, m.agents) && !m.enTantQue;
  const gestion = peutGererConges(moi) && !m.enTantQue;
  const modifiable = (a: Agent) => !verrou && peutPoserPour(moi, a, m.agents);

  useEffect(() => {
    if (!derniere) return;
    const t = window.setTimeout(() => setDerniere(null), 10000);
    return () => window.clearTimeout(t);
  }, [derniere]);

  // Données les plus récentes, lues au moment d'agir (« Annuler » arrive après un rechargement).
  const actuel = useRef({ conges: m.conges, poses: posesServeur, fermetures: m.fermetures, indispos: m.indisponibilites });
  actuel.current = { conges: m.conges, poses: posesServeur, fermetures: m.fermetures, indispos: m.indisponibilites };

  /** Pose ou retire des demi-journées, avec notification si c'est pour quelqu'un d'autre. */
  const appliquer = async (cibles: Cible[], poser: boolean, annulable = true) => {
    const e = actuel.current;
    const utiles = cibles.filter((c) => e.poses.has(cleConge(c.agent, c.jour, c.moment)) !== poser && posable(c.agent, c.jour, e.fermetures, e.indispos));
    if (!utiles.length) return;
    const quand = Math.floor(Date.now() / 1000);
    const actions = actionsConges(utiles, poser, e.conges, e.fermetures, e.indispos, quand);
    setEnAttente((avant) => new Map([...avant, ...utiles.map((c) => [cleConge(c.agent, c.jour, c.moment), poser] as [string, boolean])]));
    try {
      await m.ecrireAvecSignal(actions as never);
      const autres = [...new Set(utiles.map((c) => c.agent))].filter((id) => id !== moi.id);
      if (autres.length) {
        await m.notifier(
          autres.map((id) => ({
            destinataires: [id],
            type: "conges" as const,
            titre: p.titre,
            texte: `${nomAgent(moi)} a ${poser ? "posé" : "retiré"} pour vous ${quantite(utiles.filter((c) => c.agent === id).length)} de congé dans « ${p.titre} ».`,
            dossier: 0,
            lien: `#/conges/${p.id}`,
          })),
        );
      }
      if (annulable) {
        const n = utiles.length;
        setDerniere({
          texte: `${n > 1 ? `${n} demi-journées` : "1 demi-journée"} ${poser ? (n > 1 ? "posées" : "posée") : n > 1 ? "retirées" : "retirée"}.`,
          annuler: () => appliquer(utiles, !poser, false),
        });
      }
    } catch (x) {
      setErreur(x);
    } finally {
      setEnAttente((avant) => {
        const n = new Map(avant);
        for (const c of utiles) n.delete(cleConge(c.agent, c.jour, c.moment));
        return n;
      });
    }
  };

  // Peinture à la souris : on appuie sur une case, on glisse, on relâche.
  useEffect(() => {
    if (!peinture) return;
    const fin = () => {
      ignorerClic.current = true;
      window.setTimeout(() => (ignorerClic.current = false), 50);
      const cibles = [...peinture.cles.values()];
      setPeinture(null);
      void appliquer(cibles, peinture.poser);
    };
    window.addEventListener("pointerup", fin);
    return () => window.removeEventListener("pointerup", fin);
  }); // eslint-disable-line react-hooks/exhaustive-deps

  const surAppui = (e: PointerEventReact, c: Cible) => {
    if (e.pointerType !== "mouse" || e.button !== 0) return;
    e.preventDefault();
    setPeinture({ agent: c.agent, poser: !poses.has(cleConge(c.agent, c.jour, c.moment)), cles: new Map([[cleConge(c.agent, c.jour, c.moment), c]]) });
  };
  const surEntree = (c: Cible) => {
    if (!peinture || peinture.agent !== c.agent) return;
    const k = cleConge(c.agent, c.jour, c.moment);
    if (peinture.cles.has(k)) return;
    setPeinture({ ...peinture, cles: new Map([...peinture.cles, [k, c]]) });
  };
  const surClic = (c: Cible) => {
    if (ignorerClic.current) return;
    void appliquer([c], !poses.has(cleConge(c.agent, c.jour, c.moment)));
  };

  const toutePeriode = (a: Agent, poser: boolean) => void appliquer(jours.flatMap((j) => MOMENTS.map((mo) => ({ agent: a.id, jour: j, moment: mo }))), poser);

  // En-têtes : mois (fusionnés), jours, demi-journées.
  const groupesMois: { mois: string; n: number }[] = [];
  for (const j of jours) {
    const d = new Date(j * 1000);
    const nom = `${MOIS[d.getUTCMonth()]}${new Date(p.debut * 1000).getUTCFullYear() !== new Date(p.fin * 1000).getUTCFullYear() ? ` ${d.getUTCFullYear()}` : ""}`;
    const dernier = groupesMois[groupesMois.length - 1];
    if (dernier?.mois === nom) dernier.n++;
    else groupesMois.push({ mois: nom, n: 1 });
  }
  const lundi = (j: number, i: number) => i > 0 && new Date(j * 1000).getUTCDay() === 1;
  // Avec les jours de fermeture du service (congés imposés), qui sont aussi à poser.
  const mesPoses = [...m.conges, ...congesImposes(moi.id, m.fermetures, m.indisponibilites, p.debut)].filter((c) => c.agent === moi.id && c.jour >= p.debut && c.jour <= p.fin);

  return (
    <>
      <nav className="fr-breadcrumb fr-mt-0 fr-mb-2w" aria-label="Vous êtes ici :">
        <ol className="fr-breadcrumb__list">
          <li><a className="fr-breadcrumb__link" href="#/">Accueil</a></li>
          <li><a className="fr-breadcrumb__link" href="#/conges">Congés</a></li>
          <li><a className="fr-breadcrumb__link" aria-current="page">{p.titre}</a></li>
        </ol>
      </nav>

      <div className="entete-page entete-page--actions">
        <div>
          <h1 className="titre-page fr-mb-1w">{p.titre} <BoutonAide cible="conges#tableau" /></h1>
          <p className="texte-discret fr-mb-0">
            {texteDates(p.debut, p.fin)} · alerte sous {seuil} présent{seuil > 1 ? "s" : ""}
          </p>
        </div>
        <div className="entete-page__boutons">
          {mesPoses.length > 0 && (
            <button
              type="button"
              className="fr-btn fr-btn--secondary fr-btn--sm fr-icon-calendar-2-line fr-btn--icon-left"
              onClick={() => telecharger(new TextEncoder().encode(calendrierIcs(congesVersIcs(moi.id, mesPoses), p.titre)), `${nomFichier(p.titre)}.ics`, "text/calendar")}
            >
              Dans mon agenda
            </button>
          )}
          {gestion && (
            <button type="button" className="fr-btn fr-btn--tertiary fr-btn--sm fr-icon-edit-line fr-btn--icon-left" onClick={() => setModification(true)}>
              Modifier
            </button>
          )}
          {valideur && (
            <button type="button" className={`fr-btn fr-btn--sm ${valide ? "fr-btn--secondary fr-icon-lock-unlock-line" : "fr-icon-lock-line"} fr-btn--icon-left`} onClick={() => setValidation(true)}>
              {valide ? "Rouvrir le tableau" : "Valider le tableau"}
            </button>
          )}
        </div>
      </div>

      {erreur !== null && <MessageErreur erreur={erreur} onFermer={() => setErreur(null)} />}

      {valide ? (
        <div className="bandeau-validation" role="status">
          <span className="fr-icon-lock-line" aria-hidden="true" />
          <span>
            <strong>Tableau validé</strong>
            {p.valideePar ? ` par ${p.valideePar}` : ""}
            {p.valideeLe ? ` le ${horodatage(p.valideeLe)}` : ""}. Les congés ne se modifient plus{valideur ? " ; vous pouvez le rouvrir si besoin." : " : demandez au chef de division de le rouvrir si besoin."}
          </span>
        </div>
      ) : (
        <p className="mode-emploi fr-text--sm">
          <span className="fr-icon-information-line fr-icon--sm" aria-hidden="true" /> Cliquez sur une demi-journée pour poser ou retirer un congé (matin à gauche, après-midi à droite). À la souris, faites glisser pour en poser plusieurs d'un coup. Les cases grisées (jours fériés, indisponibilités) ne se modifient pas.{m.fermetures.some((f) => f.jour <= p.fin && p.debut <= finFermeture(f)) && <> Les cases <span className="legende-conges__imposee" aria-hidden="true" />hachurées en bleu sont la fermeture du service : congé pour tous, compté dans le décompte et à poser à la pointeuse.</>}
        </p>
      )}

      {alertes.length > 0 && (
        <div className="alerte-permanence" role="status">
          <span className="fr-icon-warning-line" aria-hidden="true" />
          <span>
            <strong>Permanence :</strong> moins de {seuil} présent{seuil > 1 ? "s" : ""} {enumeration(texteCreneaux(alertes).slice(0, 5))}
            {texteCreneaux(alertes).length > 5 ? "…" : "."}
          </span>
        </div>
      )}

      <div className="grille-conges__cadre">
        <table className={`grille-conges ${peinture ? "grille-conges--peinture" : ""}`}>
          <caption className="fr-sr-only">Congés : une ligne par personne, deux cases par jour (matin, après-midi).</caption>
          <thead>
            <tr className="grille-conges__mois">
              <th scope="col" rowSpan={3} className="grille-conges__coin">Agent</th>
              {groupesMois.map((g) => <th key={g.mois} scope="colgroup" colSpan={g.n * 2}>{g.mois}</th>)}
              <th scope="col" rowSpan={3} className="grille-conges__decompte-titre">Congés à poser</th>
            </tr>
            <tr className="grille-conges__jours">
              {jours.map((j, i) => {
                const ferme = jourFerme(j, m.fermetures);
                return (
                  <th key={j} scope="colgroup" colSpan={2} className={`${lundi(j, i) ? "grille-conges__lundi" : ""} ${j === jour ? "grille-conges__aujourdhui" : ""}`}>
                    <button type="button" className="grille-conges__jour" onClick={() => setJourOuvert(j)} title={ferme ?? `Qui est là le ${texteJour(j)} ?`}>
                      <span>{JOURS_COURTS[new Date(j * 1000).getUTCDay()]}</span>
                      <strong>{new Date(j * 1000).getUTCDate()}</strong>
                    </button>
                  </th>
                );
              })}
            </tr>
            <tr className="grille-conges__moments" aria-hidden="true">
              {jours.map((j, i) => (
                <Fragment key={j}>
                  <th className={lundi(j, i) ? "grille-conges__lundi" : ""}>M</th>
                  <th>A</th>
                </Fragment>
              ))}
            </tr>
          </thead>
          <tbody>
            {agents.map((a) => {
              const d = decompte(a.id, jours, poses, m.fermetures, m.indisponibilites);
              const edit = modifiable(a);
              return (
                <tr key={a.id} className={a.id === moi.id ? "grille-conges__moi" : ""}>
                  <th scope="row" className="grille-conges__agent">
                    <span className="grille-conges__nom">
                      <Avatar nom={nomAgent(a)} email={a.email} taille="sm" />
                      <span>
                        {nomAgent(a)}
                        {a.id === moi.id && <span className="texte-discret"> (vous)</span>}
                      </span>
                      {edit && !d.indisponible && <MenuLigne agent={a} onTout={(poser) => toutePeriode(a, poser)} />}
                    </span>
                    <span className="grille-conges__decompte-mobile">{d.phrase}</span>
                  </th>
                  {jours.flatMap((j, i) =>
                    MOMENTS.map((mo) => {
                      const c: Cible = { agent: a.id, jour: j, moment: mo };
                      const k = cleConge(a.id, j, mo);
                      const pose = poses.has(k);
                      const ferme = jourFerme(j, m.fermetures);
                      const indispo = indisponible(a.id, j, m.indisponibilites);
                      const libelle = `${nomAgent(a)}, ${libelleDemiJournee(c)}`;
                      const classes = ["grille-conges__case", mo === "Matin" && lundi(j, i) ? "grille-conges__lundi" : "", mo === "Matin" ? "grille-conges__matin" : "grille-conges__apm"].join(" ");
                      // Lot 13 : fermeture du service, congé imposé à tous (compté, à poser à la pointeuse).
                      if (impose(a.id, j, m.fermetures, m.indisponibilites)) {
                        return (
                          <td key={k} className={`${classes} grille-conges__case--imposee`} title={`${ferme} : congé pour tous, à poser à la pointeuse`}>
                            <span className="fr-sr-only">{`${libelle} : congé imposé (${ferme})`}</span>
                          </td>
                        );
                      }
                      if (ferme || indispo) {
                        return (
                          <td key={k} className={`${classes} grille-conges__case--grise`} title={ferme ?? "Indisponibilité"}>
                            <span className="fr-sr-only">{`${libelle} : ${ferme ?? "indisponibilité"}`}</span>
                          </td>
                        );
                      }
                      const dansPeinture = peinture?.cles.has(k);
                      const visible = dansPeinture ? peinture!.poser : pose;
                      return (
                        <td key={k} className={classes}>
                          <button
                            type="button"
                            className={`grille-conges__bouton ${visible ? "grille-conges__bouton--pose" : ""} ${enAttente.has(k) ? "grille-conges__bouton--attente" : ""}`}
                            aria-pressed={pose}
                            aria-label={`${libelle} : ${pose ? "congé posé" : "présent"}`}
                            title={`${libelleDemiJournee(c)}${pose ? " · congé" : ""}`}
                            disabled={!edit}
                            onPointerDown={(e) => edit && surAppui(e, c)}
                            onPointerEnter={() => edit && surEntree(c)}
                            onClick={() => edit && surClic(c)}
                          />
                        </td>
                      );
                    }),
                  )}
                  <td className="grille-conges__decompte">
                    {d.quantite ? <><strong>{d.quantite}</strong>{d.phrase.slice(d.quantite.length)}</> : <span className="texte-discret">{d.phrase}</span>}
                  </td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row" className="grille-conges__agent">Présents</th>
              {presences.map((pr) => {
                const bas = !pr.ferme && pr.concernes >= seuil && pr.presents < seuil;
                return (
                  <td key={`${pr.jour}${pr.moment}`} className={`grille-conges__presents ${bas ? "grille-conges__presents--alerte" : ""} ${pr.moment === "Matin" && lundi(pr.jour, jours.indexOf(pr.jour)) ? "grille-conges__lundi" : ""}`} title={pr.ferme ?? `${pr.presents} présent${pr.presents > 1 ? "s" : ""} sur ${pr.concernes}`}>
                    {pr.ferme ? "" : pr.presents}
                  </td>
                );
              })}
              <td className="grille-conges__decompte texte-discret fr-text--xs">Alerte si moins de {seuil} présent{seuil > 1 ? "s" : ""}</td>
            </tr>
          </tfoot>
        </table>
      </div>

      {derniere && (
        <div className="toast-annulation" role="status">
          <span>{derniere.texte}</span>
          <button
            type="button"
            className="fr-btn fr-btn--tertiary-no-outline fr-btn--sm"
            onClick={() => {
              const d = derniere;
              setDerniere(null);
              void d.annuler();
            }}
          >
            Annuler
          </button>
        </div>
      )}

      {jourOuvert !== null && <FenetreJour jour={jourOuvert} presences={presences.filter((x) => x.jour === jourOuvert)} seuil={seuil} onFermer={() => setJourOuvert(null)} />}
      {validation && <FenetreValidation periode={p} alertes={alertes} seuil={seuil} onFermer={() => setValidation(false)} />}
      {modification && <FenetrePeriode periode={p} onFermer={() => setModification(false)} />}
    </>
  );
}

/** Petit menu d'une ligne : poser ou retirer toute la période. */
function MenuLigne({ agent, onTout }: { agent: Agent; onTout: (poser: boolean) => void }) {
  const [ouvert, setOuvert] = useState(false);
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!ouvert) return;
    const fermer = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOuvert(false);
    const touche = (e: KeyboardEvent) => e.key === "Escape" && setOuvert(false);
    document.addEventListener("mousedown", fermer);
    document.addEventListener("keydown", touche);
    return () => {
      document.removeEventListener("mousedown", fermer);
      document.removeEventListener("keydown", touche);
    };
  }, [ouvert]);
  return (
    <span className="menu-ligne" ref={ref}>
      <button type="button" className="bouton-icone fr-icon-more-fill" aria-label={`Actions pour ${nomAgent(agent)}`} aria-expanded={ouvert} title="Toute la période…" onClick={() => setOuvert(!ouvert)} />
      {ouvert && (
        <span className="menu-ligne__liste" role="menu">
          <button type="button" role="menuitem" onClick={() => { setOuvert(false); onTout(true); }}>
            <span className="fr-icon-check-line fr-icon--sm" aria-hidden="true" /> Poser toute la période
          </button>
          <button type="button" role="menuitem" onClick={() => { setOuvert(false); onTout(false); }}>
            <span className="fr-icon-close-line fr-icon--sm" aria-hidden="true" /> Tout retirer
          </button>
        </span>
      )}
    </span>
  );
}

/** Qui est là ce jour-là (matin et après-midi). */
function FenetreJour({ jour, presences, seuil, onFermer }: { jour: number; presences: Presence[]; seuil: number; onFermer: () => void }) {
  const m = useMagasin();
  const indisponibles = (pr: Presence) => pr.absents.filter((a) => indisponible(a.id, pr.jour, m.indisponibilites));
  const enConge = (pr: Presence) => pr.absents.filter((a) => !indisponible(a.id, pr.jour, m.indisponibilites));
  return (
    <Fenetre titre={`Présences du ${texteJour(jour)}`} onFermer={onFermer}>
      {presences[0]?.ferme ? (
        <p>Jour non travaillé : {presences[0].ferme}.</p>
      ) : (
        <dl className="presences-jour">
          {presences.map((pr) => (
            <div key={pr.moment}>
              <dt>{pr.moment}</dt>
              <dd>
                <strong className={pr.presents < seuil && pr.concernes >= seuil ? "texte-alerte" : ""}>
                  {pr.presents} présent{pr.presents > 1 ? "s" : ""} sur {pr.concernes}
                </strong>
                {pr.presents < seuil && pr.concernes >= seuil && ` (moins de ${seuil})`}
                <br />
                <span className="texte-discret">
                  {enConge(pr).length ? `En congé : ${enumeration(enConge(pr).map((a) => nomAgent(a)))}.` : "Personne n'est en congé."}
                  {indisponibles(pr).length > 0 && ` Indisponibilité longue (non comptée) : ${enumeration(indisponibles(pr).map((a) => nomAgent(a)))}.`}
                </span>
              </dd>
            </div>
          ))}
        </dl>
      )}
      <ul className="fr-btns-group fr-btns-group--right fr-mt-2w">
        <li><button type="button" className="fr-btn" onClick={onFermer}>Fermer</button></li>
      </ul>
    </Fenetre>
  );
}

/** Validation (verrouillage) ou réouverture, par le chef de division. */
function FenetreValidation({ periode: p, alertes, seuil, onFermer }: { periode: Periode; alertes: Presence[]; seuil: number; onFermer: () => void }) {
  const m = useMagasin();
  const [erreur, setErreur] = useState<unknown>(null);
  const [envoi, setEnvoi] = useState(false);
  const valide = p.statut === "Validée";
  const confirmer = async () => {
    setEnvoi(true);
    try {
      const quand = Math.floor(Date.now() / 1000);
      await m.ecrireAvecSignal([["UpdateRecord", "Periodes", p.id, valide ? { Statut: "Ouverte", ValideePar: "", ValideeLe: null } : { Statut: "Validée", ValideePar: nomAgent(m.moi), ValideeLe: quand }]]);
      await m.notifier([
        {
          destinataires: m.agents.filter((a) => a.actif).map((a) => a.id),
          type: "conges",
          titre: valide ? "Tableau de congés rouvert" : "Congés validés",
          texte: valide
            ? `${nomAgent(m.moi)} a rouvert le tableau « ${p.titre} » : les congés peuvent de nouveau être posés ou retirés.`
            : `${nomAgent(m.moi)} a validé le tableau « ${p.titre} ». Bonnes vacances à celles et ceux qui partent !`,
          dossier: 0,
          lien: `#/conges/${p.id}`,
        },
      ]);
      onFermer();
    } catch (x) {
      setErreur(x);
      setEnvoi(false);
    }
  };
  return (
    <Fenetre titre={valide ? "Rouvrir le tableau ?" : "Valider le tableau ?"} onFermer={onFermer}>
      {erreur !== null && <MessageErreur erreur={erreur} onFermer={() => setErreur(null)} />}
      {valide ? (
        <p>Les agents pourront de nouveau poser ou retirer des congés. L'équipe sera prévenue.</p>
      ) : (
        <>
          <p>Le tableau sera verrouillé : plus aucun congé ne pourra être posé ou retiré tant que vous ne l'aurez pas rouvert. L'équipe sera prévenue.</p>
          {alertes.length > 0 ? (
            <div className="alerte-permanence">
              <span className="fr-icon-warning-line" aria-hidden="true" />
              <span>
                Moins de {seuil} présent{seuil > 1 ? "s" : ""} {enumeration(texteCreneaux(alertes).slice(0, 8))}
                {texteCreneaux(alertes).length > 8 ? "…" : "."}
              </span>
            </div>
          ) : (
            <p className="texte-succes"><span className="fr-icon-check-line fr-icon--sm" aria-hidden="true" /> La permanence est assurée sur toute la période.</p>
          )}
        </>
      )}
      <ul className="fr-btns-group fr-btns-group--inline-md fr-btns-group--right fr-mt-2w">
        <li><button type="button" className="fr-btn fr-btn--secondary" onClick={onFermer}>Annuler</button></li>
        <li><button type="button" className="fr-btn" disabled={envoi} onClick={() => void confirmer()}>{valide ? "Rouvrir" : "Valider"}</button></li>
      </ul>
    </Fenetre>
  );
}
