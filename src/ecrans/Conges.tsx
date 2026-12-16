/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §CONGES-PAGE — La page Congés : la liste des tableaux, l'ouverture d'une année entière, et les réglages communs.
 */
import { FormEvent, useState } from "react";
import { BoutonAide } from "../components/Aide";
import { Avatar } from "../components/Avatar";
import { FenetrePeriode } from "../components/FenetrePeriode";
import { FenetreAnnee, nomCourt } from "../components/FenetreAnnee";
import { useVacances } from "../technique/calendrierScolaire";
import { RepriseExcel } from "../components/RepriseExcel";
import { ErreurSaisie, MessageErreur } from "../components/Erreur";
import { useMagasin } from "../donnees/magasin";
import { Fermeture, Periode } from "../donnees/modele";
import { dateSaisieVersGrist } from "../donnees/valeurs";
import { nomAgent } from "../lib/agents";
import { aujourdhui, horodatage } from "../lib/dates";
import {
  anneesAOuvrir, congesImposes, ferie, finFermeture, lireEcartees, quantite, CLE_SEUIL, decompte, enumeration, ensembleConges, feriesNommes, joursDeLaPeriode, peutGererConges, peutValider, presence, seuilDe, sousLeSeuil, texteDates, texteJour, trierPeriodes,
  MOMENTS,
} from "../lib/conges";
import { calendrierIcs, congesVersIcs } from "../lib/ics";
import { telecharger } from "../technique/xlsx";
import { TableauConges } from "./TableauConges";

/** Congés : les tableaux par période (comme le fichier Excel), et leurs réglages communs. */
export function Conges({ id }: { id?: number }) {
  const m = useMagasin();
  if (id) {
    const p = m.periodes.find((x) => x.id === id);
    if (p) return <TableauConges periode={p} />;
    return (
      <>
        <h1 className="titre-page">Tableau introuvable</h1>
        <p>Ce tableau de congés a peut-être été supprimé. <a href="#/conges">Revenir aux congés</a></p>
      </>
    );
  }
  return <ListeConges />;
}

function ListeConges() {
  const m = useMagasin();
  const jour = aujourdhui();
  const moi = m.moi!;
  const [creation, setCreation] = useState(false);
  const { actuelles, passees } = trierPeriodes(m.periodes, jour);
  const gestion = peutGererConges(moi) && !m.enTantQue;
  const miens = [...m.conges, ...congesImposes(moi.id, m.fermetures, m.indisponibilites, jour)].filter((c) => c.agent === moi.id && c.jour >= jour);
  const vacances = useVacances();
  const [masquee, setMasquee] = useState(() => lirePlusTard());
  const [annee, setAnnee] = useState<string | null>(null);
  const aOuvrir = gestion ? anneesAOuvrir(jour, m.periodes, vacances, lireEcartees(m.configuration)) : [];
  const proposee = aOuvrir.find((a) => masquee[a.annee] === undefined || masquee[a.annee] < Date.now());

  const exporter = () => {
    const ics = calendrierIcs(congesVersIcs(moi.id, miens), "Mes congés");
    telecharger(new TextEncoder().encode(ics), "Mes-conges.ics", "text/calendar");
  };

  return (
    <>
      <div className="entete-page entete-page--actions">
        <div>
          <h1 className="titre-page fr-mb-1w">Congés <BoutonAide cible="conges" /></h1>
          <p className="texte-intro texte-discret fr-mb-0">Un tableau par période de vacances : chacun y pose ses demi-journées, le chef de division valide.</p>
        </div>
        <div className="entete-page__boutons">
          {miens.length > 0 && (
            <button type="button" className="fr-btn fr-btn--secondary fr-icon-calendar-2-line fr-btn--icon-left" onClick={exporter}>
              Mes congés dans mon agenda
            </button>
          )}
          {gestion && (
            <button type="button" className="fr-btn fr-icon-add-line fr-btn--icon-left" onClick={() => setCreation(true)}>
              Nouveau tableau
            </button>
          )}
        </div>
      </div>

      {proposee && (
        <section className="proposition-annee" aria-label={`Tableaux de congés de l'année ${proposee.annee}`}>
          <span className="fr-icon-calendar-check-line proposition-annee__icone" aria-hidden="true" />
          <div className="proposition-annee__texte">
            <p className="fr-mb-1v">
              <strong>
                {proposee.suggestions.length > 1 ? `${proposee.suggestions.length} tableaux de congés peuvent être ouverts` : "Un tableau de congés peut être ouvert"} pour l'année {proposee.annee}
              </strong>
            </p>
            <p className="fr-text--sm fr-mb-0">
              {enumeration(proposee.suggestions.map((s) => nomCourt(s.titre)))}, d'après le calendrier scolaire officiel. Les ouvrir dès maintenant permet à chacun de s'organiser à l'avance.
            </p>
          </div>
          <div className="proposition-annee__boutons">
            <button type="button" className="fr-btn fr-btn--sm" onClick={() => setAnnee(proposee.annee)}>Préparer l'ouverture</button>
            <button
              type="button"
              className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline"
              onClick={() => setMasquee(remettreAPlusTard(proposee.annee))}
            >
              Plus tard
            </button>
          </div>
        </section>
      )}

      {actuelles.length === 0 ? (
        <section className="bloc etat-vide-illustre">
          <span className="etat-vide-illustre__icone fr-icon-sun-line" aria-hidden="true" />
          <p className="fr-mb-1w"><strong>Aucun tableau de congés en cours.</strong></p>
          <p className="texte-discret fr-mb-0">
            {gestion ? "Ouvrez-en un avant chaque période de vacances : l'équipe sera prévenue." : "Le chef de division en ouvre un avant chaque période de vacances : vous serez prévenu par une notification."}
          </p>
          {gestion && (
            <button type="button" className="fr-btn fr-btn--secondary fr-mt-2w" onClick={() => setCreation(true)}>Ouvrir un tableau</button>
          )}
        </section>
      ) : (
        <div className="cartes-periodes">
          {actuelles.map((p) => <CartePeriode key={p.id} periode={p} />)}
        </div>
      )}

      {passees.length > 0 && (
        <details className="bloc fr-mt-3w">
          <summary className="bloc__titre bloc__titre--repli">
            <span className="fr-icon-archive-line" aria-hidden="true" /> Tableaux passés ({passees.length})
          </summary>
          <div className="cartes-periodes fr-mt-2w">
            {passees.map((p) => <CartePeriode key={p.id} periode={p} />)}
          </div>
        </details>
      )}

      {gestion && <ReglagesConges />}
      {creation && <FenetrePeriode onFermer={() => setCreation(false)} />}
      {annee && aOuvrir.find((a) => a.annee === annee) && (
        <FenetreAnnee annee={annee} suggestions={aOuvrir.find((a) => a.annee === annee)!.suggestions} onFermer={() => setAnnee(null)} />
      )}
    </>
  );
}

/** « Plus tard » : la proposition d'une année revient au bout d'une semaine (sur ce poste). */
const CLE_PLUS_TARD = "dpm-conges-annee-plus-tard";
function lirePlusTard(): Record<string, number> {
  try {
    return JSON.parse(localStorage.getItem(CLE_PLUS_TARD) ?? "{}") as Record<string, number>;
  } catch {
    return {};
  }
}
function remettreAPlusTard(annee: string): Record<string, number> {
  const r = { ...lirePlusTard(), [annee]: Date.now() + 7 * 86400000 };
  try {
    localStorage.setItem(CLE_PLUS_TARD, JSON.stringify(r));
  } catch {
    /* pas de stockage : masqué pour cette session seulement */
  }
  return r;
}

/** Carte d'un tableau : dates, état, mon décompte, permanence. */
function CartePeriode({ periode: p }: { periode: Periode }) {
  const m = useMagasin();
  const moi = m.moi!;
  const jours = joursDeLaPeriode(p);
  const poses = ensembleConges(m.conges);
  const d = decompte(moi.id, jours, poses, m.fermetures, m.indisponibilites);
  const seuil = seuilDe(p, m.configuration);
  const alertes = sousLeSeuil(jours.flatMap((j) => MOMENTS.map((mo) => presence(j, mo, m.agents, poses, m.fermetures, m.indisponibilites))), seuil).length;
  const valide = p.statut === "Validée";
  const aValider = !valide && peutValider(moi, m.agents);
  return (
    <a className={`carte-periode ${valide ? "carte-periode--validee" : ""}`} href={`#/conges/${p.id}`}>
      <span className="carte-periode__haut">
        <span className="carte-periode__titre">{p.titre}</span>
        {valide ? (
          <span className="badge badge--succes"><span className="fr-icon-lock-line fr-icon--xs" aria-hidden="true" /> Validé</span>
        ) : (
          <span className="badge badge--info">{aValider ? "À valider" : "Ouvert"}</span>
        )}
      </span>
      <span className="texte-discret">{texteDates(p.debut, p.fin)}</span>
      <span className="carte-periode__moi">
        <Avatar nom={nomAgent(moi)} email={moi.email} taille="sm" />
        <span>{d.quantite ? <><strong>{d.quantite}</strong>{d.phrase.slice(d.quantite.length)}</> : d.phrase}</span>
      </span>
      {alertes > 0 ? (
        <span className="carte-periode__alerte">
          <span className="fr-icon-warning-line fr-icon--xs" aria-hidden="true" /> {alertes} demi-journée{alertes > 1 ? "s" : ""} {seuil > 1 ? `avec moins de ${seuil} personnes présentes` : "sans personne présente"}
        </span>
      ) : (
        <span className="carte-periode__ok">
          <span className="fr-icon-check-line fr-icon--xs" aria-hidden="true" /> Permanence assurée
        </span>
      )}
      {valide && p.valideePar && <span className="fr-text--xs texte-discret fr-mb-0">Validé par {p.valideePar}{p.valideeLe ? ` le ${horodatage(p.valideeLe)}` : ""}</span>}
    </a>
  );
}

/** Réglages communs : seuil, fermetures, indisponibilités longues, reprise d'un fichier Excel. */
function ReglagesConges() {
  const m = useMagasin();
  const jour = aujourdhui();
  const [erreur, setErreur] = useState<unknown>(null);
  const [seuil, setSeuil] = useState(String(seuilDe(undefined, m.configuration)));
  const [fJour, setFJour] = useState("");
  const [fFin, setFFin] = useState("");
  const [fLibelle, setFLibelle] = useState("");
  const [iAgent, setIAgent] = useState("");
  const [iDebut, setIDebut] = useState("");
  const [iFin, setIFin] = useState("");
  const [reprise, setReprise] = useState(false);
  const actifs = m.agents.filter((a) => a.actif).sort((a, b) => nomAgent(a).localeCompare(nomAgent(b), "fr"));
  const ecrire = (actions: unknown[][]) => m.ecrireAvecSignal(actions as never).catch(setErreur);

  const fermetures = [...m.fermetures].filter((f) => finFermeture(f) >= jour - 31 * 86400).sort((a, b) => a.jour - b.jour);
  /** Jours ouvrés (hors fériés) d'une fermeture : ceux que chacun pose à la pointeuse. */
  const joursAPoser = (f: Fermeture) => joursDeLaPeriode({ debut: f.jour, fin: finFermeture(f) }).filter((j) => ferie(j) === null).length;
  const indispos = [...m.indisponibilites].filter((i) => i.fin === null || i.fin >= jour).sort((a, b) => a.debut - b.debut);
  const annee = new Date(jour * 1000).getUTCFullYear();
  const prochainsFeries = [...feriesNommes(annee), ...feriesNommes(annee + 1)].filter(([j]) => j >= jour).slice(0, 4);

  const ajouterFermeture = (e: FormEvent) => {
    e.preventDefault();
    const j = dateSaisieVersGrist(fJour);
    const jf = dateSaisieVersGrist(fFin);
    if (j === null) return;
    if (jf !== null && jf < j) return setErreur(new ErreurSaisie("Le dernier jour de la fermeture est avant le premier."));
    const fin = jf ?? j;
    const chevauche = m.fermetures.find((f) => f.jour <= fin && j <= finFermeture(f));
    if (chevauche) return setErreur(new ErreurSaisie(`Ces dates recoupent une fermeture déjà enregistrée (« ${chevauche.libelle} », ${texteDates(chevauche.jour, finFermeture(chevauche))}).`));
    void ecrire([["AddRecord", "Fermetures", null, { Jour: j, JourFin: fin > j ? fin : null, Libelle: fLibelle.trim() || "Fermeture du service" }]]).then(() => {
      setFJour("");
      setFFin("");
      setFLibelle("");
    });
  };
  const ajouterIndispo = (e: FormEvent) => {
    e.preventDefault();
    const d = dateSaisieVersGrist(iDebut);
    const f = dateSaisieVersGrist(iFin);
    if (!Number(iAgent) || d === null) return;
    void ecrire([["AddRecord", "Indisponibilites", null, { Agent: Number(iAgent), Debut: d, Fin: f !== null && f >= d ? f : null }]]).then(() => {
      setIAgent("");
      setIDebut("");
      setIFin("");
    });
  };

  return (
    <section className="bloc fr-mt-3w" aria-labelledby="titre-reglages-conges">
      <h2 className="bloc__titre" id="titre-reglages-conges"><span className="fr-icon-settings-5-line" aria-hidden="true" /> Réglages des congés <BoutonAide cible="conges#reglages" /></h2>
      <p className="fr-text--sm texte-discret">Visibles et modifiables par le chef de division et l'administrateur de l'outil.</p>
      {erreur !== null && <MessageErreur erreur={erreur} onFermer={() => setErreur(null)} />}

      <div className="reglages-conges">
        <div>
          <h3 className="fr-h6 fr-mb-1w">Permanence</h3>
          <div className="fr-input-group">
            <label className="fr-label" htmlFor="seuil-commun">
              Nombre minimum de présents
              <span className="fr-hint-text">Une alerte s'affiche sous ce nombre. Chaque tableau peut avoir le sien.</span>
            </label>
            <span className="champ-et-bouton">
              <input id="seuil-commun" className="fr-input champ-court" type="number" min={1} max={20} value={seuil} onChange={(e) => setSeuil(e.target.value)} />
              <button
                type="button"
                className="fr-btn fr-btn--secondary fr-btn--sm"
                disabled={!(Number(seuil) > 0) || Number(seuil) === seuilDe(undefined, m.configuration)}
                onClick={() => void m.configurer(CLE_SEUIL, String(Math.round(Number(seuil)))).catch(setErreur)}
              >
                Enregistrer
              </button>
            </span>
          </div>
        </div>

        <div>
          <h3 className="fr-h6 fr-mb-1w">Fermetures du service</h3>
          <p className="fr-text--sm texte-discret fr-mb-1w">
            Pendant une fermeture, toute l'équipe est en congé : pas d'alerte de permanence, et ces jours comptent dans le décompte de chacun, puisqu'ils sont à poser à la pointeuse (sauf week-ends et jours fériés).
            Les jours fériés sont déjà connus de l'outil (prochains : {prochainsFeries.map(([j, nom]) => `${nom} le ${texteJour(j)}`).join(", ")}).
          </p>
          {fermetures.length > 0 && (
            <ul className="liste-simple">
              {fermetures.map((f) => {
                const n = joursAPoser(f);
                return (
                  <li key={f.id}>
                    <span>
                      <strong>{finFermeture(f) > f.jour ? texteDates(f.jour, finFermeture(f)) : `${texteJour(f.jour)} ${new Date(f.jour * 1000).getUTCFullYear()}`}</strong> · {f.libelle}
                      <span className="texte-discret"> · {n ? `${quantite(2 * n)} à poser par chacun` : "aucun jour à poser"}</span>
                    </span>
                    <button type="button" className="bouton-icone fr-icon-delete-bin-line" aria-label={`Retirer la fermeture « ${f.libelle} »`} title="Retirer" onClick={() => void ecrire([["RemoveRecord", "Fermetures", f.id]])} />
                  </li>
                );
              })}
            </ul>
          )}
          <form className="formulaire-ligne" onSubmit={ajouterFermeture}>
            <div className="fr-input-group">
              <label className="fr-label" htmlFor="fermeture-jour">Du</label>
              <input id="fermeture-jour" className="fr-input" type="date" value={fJour} onChange={(e) => setFJour(e.target.value)} />
            </div>
            <div className="fr-input-group">
              <label className="fr-label" htmlFor="fermeture-fin">Au <span className="fr-hint-text">si plusieurs jours</span></label>
              <input id="fermeture-fin" className="fr-input" type="date" value={fFin} min={fJour || undefined} onChange={(e) => setFFin(e.target.value)} />
            </div>
            <div className="fr-input-group">
              <label className="fr-label" htmlFor="fermeture-libelle">Libellé</label>
              <input id="fermeture-libelle" className="fr-input" placeholder="Fermeture de fin d'année" value={fLibelle} maxLength={60} onChange={(e) => setFLibelle(e.target.value)} />
            </div>
            <button type="submit" className="fr-btn fr-btn--secondary fr-btn--sm" disabled={!fJour}>Ajouter</button>
          </form>
        </div>

        <div>
          <h3 className="fr-h6 fr-mb-1w">Indisponibilités longues</h3>
          <p className="fr-text--sm texte-discret fr-mb-1w">
            La personne n'est pas comptée parmi les présents. Aucun motif n'est demandé ni enregistré : le calendrier indique seulement « absent ».
          </p>
          {indispos.length > 0 && (
            <ul className="liste-simple">
              {indispos.map((i) => {
                const a = m.agents.find((x) => x.id === i.agent);
                return (
                  <li key={i.id}>
                    <span className="liste-simple__personne">
                      {a && <Avatar nom={nomAgent(a)} email={a.email} taille="sm" />}
                      <span><strong>{nomAgent(a) || "Personne inconnue"}</strong> · depuis le {texteJour(i.debut)}{i.fin ? `, jusqu'au ${texteJour(i.fin)}` : ", jusqu'à nouvel ordre"}</span>
                    </span>
                    <span>
                      {i.fin === null && i.debut < jour && (
                        <button type="button" className="fr-btn fr-btn--tertiary-no-outline fr-btn--sm" onClick={() => void ecrire([["UpdateRecord", "Indisponibilites", i.id, { Fin: jour - 86400 }]])}>
                          Terminée hier
                        </button>
                      )}
                      <button type="button" className="bouton-icone fr-icon-delete-bin-line" aria-label={`Retirer l'indisponibilité de ${nomAgent(a)}`} title="Retirer" onClick={() => void ecrire([["RemoveRecord", "Indisponibilites", i.id]])} />
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
          <form className="formulaire-ligne" onSubmit={ajouterIndispo}>
            <div className="fr-select-group">
              <label className="fr-label" htmlFor="indispo-agent">Personne</label>
              <select id="indispo-agent" className="fr-select" value={iAgent} onChange={(e) => setIAgent(e.target.value)}>
                <option value="">Choisir…</option>
                {actifs.map((a) => <option key={a.id} value={a.id}>{nomAgent(a)}</option>)}
              </select>
            </div>
            <div className="fr-input-group">
              <label className="fr-label" htmlFor="indispo-debut">Depuis le</label>
              <input id="indispo-debut" className="fr-input" type="date" value={iDebut} onChange={(e) => setIDebut(e.target.value)} />
            </div>
            <div className="fr-input-group">
              <label className="fr-label" htmlFor="indispo-fin">Jusqu'au (facultatif)</label>
              <input id="indispo-fin" className="fr-input" type="date" value={iFin} min={iDebut || undefined} onChange={(e) => setIFin(e.target.value)} />
            </div>
            <button type="submit" className="fr-btn fr-btn--secondary fr-btn--sm" disabled={!iAgent || !iDebut}>Ajouter</button>
          </form>
        </div>

        <div>
          <h3 className="fr-h6 fr-mb-1w">Reprendre un tableau Excel</h3>
          <p className="fr-text--sm texte-discret fr-mb-1w">
            Pour ne rien ressaisir : l'outil lit les tableaux du fichier « Congés DPM » (les demi-journées cochées d'une croix) et les recopie ici. Vous vérifiez avant que rien ne soit enregistré.
          </p>
          <button type="button" className="fr-btn fr-btn--secondary fr-btn--sm fr-icon-upload-line fr-btn--icon-left" onClick={() => setReprise(true)}>
            Choisir le fichier Excel…
          </button>
        </div>
      </div>
      {reprise && <RepriseExcel onFermer={() => setReprise(false)} />}
    </section>
  );
}
