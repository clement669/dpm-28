/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §CALENDRIER-PAGE — Le calendrier de la division : événements, absences, échéances, fériés et vacances.
 *
 * Les absences n'y portent jamais de motif : congé ou indisponibilité, c'est « absent », et rien de
 * plus. Les fichiers .ics de « Vers mon agenda » sont fabriqués par lib/ics.ts (§AGENDA-ICS).
 */
import { CSSProperties, ReactNode, useMemo, useState } from "react";
import { BoutonAide } from "../components/Aide";
import { PuceAgenda } from "../components/Agenda";
import { Fenetre } from "../components/Fenetre";
import { DetailEvenement, FenetreEvenement, quandEvenement } from "../components/FenetreEvenement";
import { useMagasin } from "../donnees/magasin";
import { Evenement } from "../donnees/modele";
import { debutSemaine, ElementAgenda, elementsAgenda, grilleMois } from "../lib/agenda";
import { BarreAbsence, barresAbsences } from "../lib/barresAbsences";
import { aujourdhui } from "../lib/dates";
import { Absence, absencesDuJour, congesImposes, depuisIso, enumeration, ensembleConges, ferie, jourFerme, JOUR, texteAbsence, texteJour } from "../lib/conges";
import { dossierClos, mesDossiers } from "../lib/dossiers";
import { peutVoirDetail } from "../lib/droits";
import { calendrierIcs, congesVersIcs, EvenementIcs, evenementVersIcs } from "../lib/ics";
import { Vacances } from "../lib/moments";
import { useCalendrierScolaire } from "../technique/calendrierScolaire";
import { aller } from "../navigation";
import { telecharger } from "../technique/xlsx";
import { nomOutil } from "../lib/marque";

const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
const MOIS_COURTS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
const JOURS_COURTS = ["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"];
const utc = (s: number) => new Date(s * 1000);

type Filtre = "evenements" | "absences" | "dossiers" | "vacances";
const FILTRES: { id: Filtre; libelle: string; icone: string }[] = [
  { id: "evenements", libelle: "Événements", icone: "fr-icon-calendar-event-line" },
  { id: "absences", libelle: "Absences", icone: "fr-icon-user-line" },
  { id: "dossiers", libelle: "Échéances et jalons", icone: "fr-icon-flag-line" },
  { id: "vacances", libelle: "Vacances scolaires", icone: "fr-icon-sun-line" },
];

/** Vacances scolaires (zone B) qui couvrent ce jour, du samedi à la veille de la reprise. */
function vacancesDe(j: number, liste: Vacances[]): string | null {
  const v = liste.find((x) => depuisIso(x.debut) <= j && j < depuisIso(x.reprise));
  return v ? `Vacances ${v.nom}` : null;
}

const heureCourte = (h: string) => h.replace(/^0/, "").replace(":00", " h").replace(":", " h ");

/** Calendrier de la division : événements, absences (jamais le motif), dates des dossiers, vacances. */
export function Calendrier({ evenement }: { evenement?: number }) {
  const m = useMagasin();
  const jour = aujourdhui();
  const moi = m.moi!;
  const calendrierScolaire = useCalendrierScolaire();
  const ouvertDepart = evenement ? m.evenements.find((e) => e.id === evenement) : undefined;
  const [mode, setMode] = useState<"mois" | "semaine">(() => (window.innerWidth < 640 ? "semaine" : "mois"));
  const [reference, setReference] = useState(ouvertDepart?.jour ?? jour);
  const [sens, setSens] = useState(0);
  const [filtres, setFiltres] = useState<Set<Filtre>>(new Set(["evenements", "absences", "dossiers", "vacances"]));
  const [detail, setDetail] = useState<Evenement | null>(ouvertDepart ?? null);
  const [edition, setEdition] = useState<{ evenement?: Evenement; jour?: number } | null>(null);
  const [exporter, setExporter] = useState(false);
  const d = utc(reference);

  const poses = useMemo(() => ensembleConges(m.conges), [m.conges]);
  const elementsDossiers = useMemo(
    () => elementsAgenda(m.dossiers.filter((x) => !dossierClos(x)), m.taches, m.jalons, (x) => peutVoirDetail(moi, x, m.taches), jour).filter((e) => e.type !== "tache"),
    [m.dossiers, m.taches, m.jalons, moi, jour],
  );
  const parJourDossiers = useMemo(() => {
    const r = new Map<number, ElementAgenda[]>();
    for (const e of elementsDossiers) r.set(e.date, [...(r.get(e.date) ?? []), e]);
    return r;
  }, [elementsDossiers]);
  const evenementsDu = (j: number) =>
    m.evenements.filter((e) => e.jour <= j && j <= (e.jourFin && e.jourFin > e.jour ? e.jourFin : e.jour)).sort((a, b) => (a.heureDebut || "00").localeCompare(b.heureDebut || "00") || a.titre.localeCompare(b.titre, "fr"));

  const deplacer = (n: number) => {
    setSens(n);
    if (mode === "semaine") setReference(reference + n * 7 * JOUR);
    else setReference(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, 1) / 1000);
  };
  const semaines = mode === "mois" ? grilleMois(d.getUTCFullYear(), d.getUTCMonth()) : [Array.from({ length: 7 }, (_, i) => debutSemaine(reference) + i * JOUR)];
  const titre =
    mode === "mois"
      ? `${MOIS[d.getUTCMonth()]} ${d.getUTCFullYear()}`
      : `Semaine du ${utc(semaines[0][0]).getUTCDate()} ${MOIS_COURTS[utc(semaines[0][0]).getUTCMonth()]} au ${utc(semaines[0][6]).getUTCDate()} ${MOIS_COURTS[utc(semaines[0][6]).getUTCMonth()]}`;
  const basculer = (f: Filtre) => {
    const n = new Set(filtres);
    if (n.has(f)) n.delete(f);
    else n.add(f);
    setFiltres(n);
  };

  // Aujourd'hui : qui est absent, ce qui est prévu.
  const absentsAujourdhui = absencesDuJour(jour, m.agents, poses, m.indisponibilites);
  const fermeAujourdhui = jourFerme(jour, m.fermetures);
  const weekEnd = [0, 6].includes(utc(jour).getUTCDay());
  const auProgramme = evenementsDu(jour);

  return (
    <>
      <div className="entete-page entete-page--actions">
        <div>
          <h1 className="titre-page fr-mb-1w">Calendrier de la division <BoutonAide cible="calendrier" /></h1>
          <p className="texte-intro texte-discret fr-mb-0">Réunions et dates clés, absences de l'équipe, échéances des dossiers, vacances scolaires.</p>
        </div>
        <div className="entete-page__boutons">
          <button type="button" className="fr-btn fr-btn--secondary fr-icon-download-line fr-btn--icon-left" onClick={() => setExporter(true)}>Vers mon agenda</button>
          {!m.enTantQue && (
            <button type="button" className="fr-btn fr-icon-add-line fr-btn--icon-left" onClick={() => setEdition({ jour: reference >= jour ? reference : jour })}>Nouvel événement</button>
          )}
        </div>
      </div>

      {!weekEnd && (
        <div className="aujourdhui-division" role="status">
          <span className="fr-icon-calendar-event-line" aria-hidden="true" />
          <span>
            <strong>Aujourd'hui, {texteJour(jour, true)}.</strong>{" "}
            {fermeAujourdhui
              ? ferie(jour)
                ? `${fermeAujourdhui} : jour non travaillé.`
                : `${fermeAujourdhui} : le service est fermé, toute l'équipe est en congé.`
              : absentsAujourdhui.length
                ? `${enumeration(absentsAujourdhui.map(texteAbsence))}.`
                : "Toute l'équipe est là."}
            {auProgramme.length > 0 && ` Au programme : ${enumeration(auProgramme.map((e) => `${e.titre}${e.heureDebut ? ` à ${heureCourte(e.heureDebut)}` : ""}`))}.`}
          </span>
        </div>
      )}

      <div className="calendrier calendrier--division">
        <div className="calendrier__barre">
          <div className="calendrier__navigation">
            <button type="button" className="fr-btn fr-btn--tertiary-no-outline fr-btn--sm fr-icon-arrow-left-s-line" aria-label="Période précédente" title="Période précédente" onClick={() => deplacer(-1)} />
            <h2 className="calendrier__titre" aria-live="polite">{titre}</h2>
            <button type="button" className="fr-btn fr-btn--tertiary-no-outline fr-btn--sm fr-icon-arrow-right-s-line" aria-label="Période suivante" title="Période suivante" onClick={() => deplacer(1)} />
            <button type="button" className="fr-btn fr-btn--secondary fr-btn--sm" onClick={() => { setSens(0); setReference(jour); }}>Aujourd'hui</button>
          </div>
          <div className="filtres filtres--petits" role="tablist" aria-label="Période">
            <button role="tab" aria-selected={mode === "mois"} className="filtres__option" onClick={() => setMode("mois")}>Mois</button>
            <button role="tab" aria-selected={mode === "semaine"} className="filtres__option" onClick={() => setMode("semaine")}>Semaine</button>
          </div>
        </div>
        <ul className="fr-tags-group filtres-calendrier" aria-label="Afficher">
          {FILTRES.map((f) => (
            <li key={f.id}>
              <button type="button" className={`fr-tag fr-tag--sm ${f.icone} fr-tag--icon-left`} aria-pressed={filtres.has(f.id)} onClick={() => basculer(f.id)}>{f.libelle}</button>
            </li>
          ))}
        </ul>

        <table className={`calendrier__grille calendrier__grille--${mode}`} key={`${mode}-${semaines[0][0]}`} style={{ "--sens": sens } as CSSProperties}>
          <thead>
            <tr>
              {JOURS_COURTS.map((j, i) => (
                <th key={j} scope="col">
                  {j}
                  {mode === "semaine" && <span className="calendrier__date-entete"> {utc(semaines[0][i]).getUTCDate()}</span>}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {semaines.map((semaine) => {
              // §CALENDRIER-BARRES : les absences de la semaine, en barres continues (le nom une fois).
              const absencesSemaine = new Map(
                semaine.map((j) => [j, filtres.has("absences") && !jourFerme(j, m.fermetures) ? absencesDuJour(j, m.agents, poses, m.indisponibilites) : []]),
              );
              const barres = barresAbsences(semaine, (j) => absencesSemaine.get(j)!.map((a) => a.agent.id));
              const lignesMax = mode === "mois" ? 3 : Infinity;
              const lignes = Math.min(lignesMax, barres.reduce((n, b) => Math.max(n, b.ligne + 1), 0));
              return (
              <tr key={semaine[0]}>
                {semaine.map((j, iJour) => {
                  const horsMois = mode === "mois" && utc(j).getUTCMonth() !== d.getUTCMonth();
                  const ferme = jourFerme(j, m.fermetures);
                  const vacances = filtres.has("vacances") ? vacancesDe(j, calendrierScolaire.vacances) : null;
                  const debutVacances = vacances && (iJour === 0 || vacancesDe(j - JOUR, calendrierScolaire.vacances) !== vacances);
                  const evts = filtres.has("evenements") ? evenementsDu(j) : [];
                  const dossiers = filtres.has("dossiers") ? parJourDossiers.get(j) ?? [] : [];
                  const absences = absencesSemaine.get(j)!;
                  const ici = barres.filter((b) => b.debut <= iJour && iJour <= b.fin);
                  const enTrop = ici.filter((b) => b.ligne >= lignes).map((b) => absences.find((a) => a.agent.id === b.agent)!);
                  const items: { cle: string; rendu: ReactNode }[] = [
                    ...evts.map((e) => ({ cle: `e${e.id}`, rendu: <PuceEvenement e={e} jour={j} onOuvrir={() => setDetail(e)} /> })),
                    ...dossiers.map((e) => ({ cle: e.cle, rendu: <PuceAgenda e={e} jour={jour} /> })),
                    ...(enTrop.length ? [{ cle: "absences", rendu: <PuceAbsences absences={enTrop} autres={lignes > 0} /> }] : []),
                  ];
                  const limite = mode === "mois" ? Math.max(1, 4 - lignes) : items.length;
                  return (
                    <td
                      key={j}
                      className={`calendrier__jour ${j === jour ? "calendrier__jour--aujourdhui" : ""} ${horsMois ? "calendrier__jour--hors" : ""} ${j < jour ? "calendrier__jour--passe" : ""} ${ferme ? "calendrier__jour--ferme" : ""} ${vacances ? "calendrier__jour--vacances" : ""}`}
                    >
                      {mode === "mois" && <span className="calendrier__numero">{utc(j).getUTCDate()}</span>}
                      {mode === "semaine" && (
                        <span className="calendrier__jour-mobile">
                          {JOURS_COURTS[iJour]} {utc(j).getUTCDate()} {MOIS_COURTS[utc(j).getUTCMonth()]}
                        </span>
                      )}
                      {lignes > 0 && (
                        <span className="calendrier__barres">
                          {Array.from({ length: lignes }, (_, l) => {
                            const b = ici.find((x) => x.ligne === l);
                            return b ? (
                              <BarreAbsenceJour key={l} barre={b} iJour={iJour} semaine={semaine} absences={absencesSemaine} />
                            ) : (
                              <span key={l} className="barre-absence barre-absence--vide" aria-hidden="true" />
                            );
                          })}
                        </span>
                      )}
                      {ferme && <span className="calendrier__ferme">{ferme}</span>}
                      {debutVacances && <span className="calendrier__vacances">{vacances}</span>}
                      <span className="calendrier__puces">
                        {items.slice(0, limite).map((x, i) => (
                          <span key={x.cle} className="calendrier__item" style={{ "--i": i } as CSSProperties}>{x.rendu}</span>
                        ))}
                        {items.length > limite && (
                          <button type="button" className="calendrier__plus" onClick={() => { setMode("semaine"); setReference(j); }}>
                            + {items.length - limite} autre{items.length - limite > 1 ? "s" : ""}
                          </button>
                        )}
                        {mode === "semaine" && items.length === 0 && !ferme && <span className="calendrier__vide">—</span>}
                      </span>
                    </td>
                  );
                })}
              </tr>
              );
            })}
          </tbody>
        </table>
        <p className="legende-agenda texte-discret fr-text--xs">
          <span><span className="pastille-legende pastille-legende--evenement" aria-hidden="true" /> Événement</span>
          <span><span className="pastille-legende pastille-legende--absence" aria-hidden="true" /> Absence (sans motif)</span>
          <span><span className="fr-icon-flag-fill fr-icon--xs" aria-hidden="true" /> Jalon · <span className="fr-icon-folder-2-line fr-icon--xs" aria-hidden="true" /> Échéance de dossier</span>
          <span><span className="pastille-legende pastille-legende--ferme" aria-hidden="true" /> Férié ou fermeture</span>
          <span title={calendrierScolaire.source === "officiel" ? "Dates du calendrier scolaire officiel (data.education.gouv.fr), académie d'Orléans-Tours" : "Dates intégrées à l'outil : le calendrier officiel n'a pas pu être lu"}>
            <span className="pastille-legende pastille-legende--vacances" aria-hidden="true" /> Vacances scolaires (zone B{calendrierScolaire.source === "officiel" ? ", calendrier officiel" : ""})
          </span>
        </p>
      </div>

      {detail && (
        <DetailEvenement
          evenement={m.evenements.find((e) => e.id === detail.id) ?? detail}
          onFermer={() => {
            setDetail(null);
            if (evenement) aller({ page: "calendrier" });
          }}
          onModifier={() => {
            setEdition({ evenement: detail });
            setDetail(null);
          }}
        />
      )}
      {edition && <FenetreEvenement evenement={edition.evenement} jourPropose={edition.jour} onFermer={() => setEdition(null)} />}
      {exporter && <FenetreExport onFermer={() => setExporter(false)} />}
    </>
  );
}

function PuceEvenement({ e, jour, onOuvrir }: { e: Evenement; jour: number; onOuvrir: () => void }) {
  const suite = e.jour < jour;
  return (
    <button type="button" className={`puce-evenement puce-evenement--${e.bureau === "1D" ? "1d" : e.bureau === "2D" ? "2d" : "division"}`} title={`${e.titre} · ${quandEvenement(e)}${e.lieu ? ` · ${e.lieu}` : ""}${e.lienVisio ? " · en visio" : ""}`} onClick={onOuvrir}>
      {e.heureDebut && !suite && <span className="puce-evenement__heure">{heureCourte(e.heureDebut)}</span>}
      {e.lienVisio && <span className="fr-icon-video-chat-line fr-icon--xs puce-evenement__visio" aria-label="en visio" />}
      <span className="puce-evenement__texte">{suite ? `(suite) ${e.titre}` : e.titre}</span>
    </button>
  );
}

/**
 * Un morceau de barre d'absence, dans la case d'un jour (§CALENDRIER-BARRES). Le morceau touche les bords
 * de la case quand la barre continue à côté ; le nom ne se lit qu'au premier jour (sur un téléphone, où les
 * jours s'empilent, à chaque jour). Une demi-journée au bord de la barre n'en remplit que la moitié.
 */
function BarreAbsenceJour({ barre, iJour, semaine, absences }: { barre: BarreAbsence; iJour: number; semaine: number[]; absences: Map<number, Absence[]> }) {
  const de = (i: number) => absences.get(semaine[i])!.find((a) => a.agent.id === barre.agent)!;
  const a = de(iJour);
  const debut = iJour === barre.debut;
  const fin = iJour === barre.fin;
  const demiDebut = debut && !a.matin; // absent l'après-midi seulement : la barre commence à midi
  const demiFin = fin && !a.apresMidi; // absent le matin seulement : la barre s'arrête à midi
  const premier = de(barre.debut);
  const dernier = de(barre.fin);
  const etendue =
    barre.debut === barre.fin
      ? texteAbsence(a)
      : `${texteAbsence({ ...premier, matin: true, apresMidi: true })} du ${texteJour(semaine[barre.debut])}${premier.matin ? "" : " après-midi"} au ${texteJour(semaine[barre.fin])}${dernier.apresMidi ? "" : " midi"}`;
  const classes = ["barre-absence", debut && "barre-absence--debut", fin && "barre-absence--fin", demiDebut && "barre-absence--demi-debut", demiFin && "barre-absence--demi-fin"].filter(Boolean).join(" ");
  return (
    <span className={classes} title={etendue} style={{ "--jours-barre": barre.fin - barre.debut + 1 } as CSSProperties}>
      {debut && <span className="fr-icon-user-line fr-icon--xs" aria-hidden="true" />}
      <span className={`barre-absence__nom${debut ? "" : " barre-absence__nom--suite"}`}>{barre.debut === barre.fin ? texteAbsence(a) : texteAbsence({ ...a, matin: true, apresMidi: true })}</span>
    </span>
  );
}

function PuceAbsences({ absences, autres }: { absences: Absence[]; autres: boolean }) {
  const texte = enumeration(absences.map(texteAbsence));
  return (
    <span className="puce-absence" title={texte}>
      <span className="fr-icon-team-line fr-icon--xs" aria-hidden="true" />
      <span className="puce-absence__texte">{autres ? `+ ${absences.length} absence${absences.length > 1 ? "s" : ""}` : `${absences.length} absences`}</span>
      <span className="fr-sr-only"> : {texte}</span>
    </span>
  );
}

/** Export .ics : événements à venir, mes congés, échéances et jalons de mes dossiers. */
function FenetreExport({ onFermer }: { onFermer: () => void }) {
  const m = useMagasin();
  const jour = aujourdhui();
  const moi = m.moi!;
  const [choix, setChoix] = useState({ evenements: true, conges: true, dossiers: true });
  const evenements = m.evenements.filter((e) => (e.jourFin ?? e.jour) >= jour && (!e.participants.length || e.participants.includes(moi.id)));
  const conges = congesVersIcs(moi.id, [...m.conges, ...congesImposes(moi.id, m.fermetures, m.indisponibilites, jour)].filter((c) => c.agent === moi.id && c.jour >= jour));
  const miens = new Set(mesDossiers(m.dossiers, m.taches, moi.id).map((x) => x.dossier.id));
  const dossiers: EvenementIcs[] = elementsAgenda(m.dossiers.filter((x) => miens.has(x.id) && !dossierClos(x)), m.taches, m.jalons, () => true, jour)
    .filter((e) => e.date >= jour && !e.fait && e.type !== "tache")
    .map((e) => ({ uid: `${e.cle}@pilotage-dpm`, titre: e.type === "jalon" ? `${e.titre} (${e.contexte})` : `Échéance : ${e.titre}`, jour: e.date }));
  const total = (choix.evenements ? evenements.length : 0) + (choix.conges ? conges.length : 0) + (choix.dossiers ? dossiers.length : 0);

  const telechargerTout = () => {
    const liste = [...(choix.evenements ? evenements.map(evenementVersIcs) : []), ...(choix.conges ? conges : []), ...(choix.dossiers ? dossiers : [])];
    telecharger(new TextEncoder().encode(calendrierIcs(liste, nomOutil())), `${nomOutil().replace(/[^\p{L}\p{N}]+/gu, "-")}.ics`, "text/calendar");
    onFermer();
  };
  const ligne = (cle: keyof typeof choix, libelle: string, n: number) => (
    <div className="fr-checkbox-group">
      <input type="checkbox" id={`export-${cle}`} checked={choix[cle]} onChange={(e) => setChoix({ ...choix, [cle]: e.target.checked })} />
      <label className="fr-label" htmlFor={`export-${cle}`}>{libelle} <span className="fr-hint-text">{n === 0 ? "Rien à venir pour l'instant." : `${n} élément${n > 1 ? "s" : ""}`}</span></label>
    </div>
  );

  return (
    <Fenetre titre="Vers mon agenda" onFermer={onFermer}>
      <p>Un fichier .ics s'ouvre avec Outlook, l'Agenda de l'iPhone, Thunderbird… Il ajoute ce que vous choisissez ci-dessous.</p>
      <fieldset className="fr-fieldset">
        <legend className="fr-sr-only">Ce que le fichier contient</legend>
        <div className="fr-fieldset__element">{ligne("evenements", "Les événements à venir qui me concernent", evenements.length)}</div>
        <div className="fr-fieldset__element">{ligne("conges", "Mes congés à venir", conges.length)}</div>
        <div className="fr-fieldset__element">{ligne("dossiers", "Les échéances et les jalons de mes dossiers", dossiers.length)}</div>
      </fieldset>
      <p className="fr-text--sm texte-discret">
        <span className="fr-icon-information-line fr-icon--sm" aria-hidden="true" /> C'est une photo à l'instant présent : si une date change ensuite, votre agenda ne le saura pas. Corrigez l'élément dans votre agenda, ou refaites l'export.
      </p>
      <ul className="fr-btns-group fr-btns-group--inline-md fr-btns-group--right">
        <li><button type="button" className="fr-btn fr-btn--secondary" onClick={onFermer}>Annuler</button></li>
        <li><button type="button" className="fr-btn fr-icon-download-line fr-btn--icon-left" disabled={total === 0} onClick={telechargerTout}>Télécharger ({total})</button></li>
      </ul>
    </Fenetre>
  );
}
