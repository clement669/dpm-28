/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §WIDGETS-ACCUEIL — Version 0.23.0 : les widgets, à droite du bandeau d'accueil (§WIDGETS).
 *
 * Sur grand écran, une colonne à droite du bandeau : le combo horloge et date, puis les
 * suppléments. Sur un écran étroit, une ligne compacte sous le bandeau, qu'on peut replier. Tout se
 * règle dans « Personnaliser l'accueil », comme les tuiles. L'horloge n'est pas annoncée aux
 * lecteurs d'écran à chaque seconde : l'heure se lit, elle ne se récite pas.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { useMagasin } from "../donnees/magasin";
import { cleConge, ensembleConges, estWeekEnd, indisponible, jourFerme } from "../lib/conges";
import { aujourdhui } from "../lib/dates";
import { nomAgent } from "../lib/agents";
import { lienRepere, listesVisibles } from "../lib/reperes";
import { lienVers } from "../navigation";
import { useStatuts } from "../hooks/useStatut";
import { Avatar } from "./Avatar";
import { ferie } from "../lib/delais";
import { HORAIRES_PAR_DEFAUT, lireHeure } from "../lib/moments";
import { semaineIso } from "../lib/delais";
import {
  aSigner, compteurDate, compteurMesConges, compteurSortie, compteurVacances, compteurWeekend, Compteur, grilleMois, MAX_SUPPLEMENTS, maSemaine, prochaineReunion, quandCourt, quandReunion,
  ReglagesWidgets, Supplement, SUPPLEMENTS, TypeSupplement,
} from "../lib/widgets";
import { useVacances } from "../technique/calendrierScolaire";
import { SaisieDate } from "./SaisieDate";

/** L'heure, rafraîchie toutes les secondes (ou toutes les 15 secondes sans aiguille des secondes). */
function useMaintenant(seconde: boolean): Date {
  const [d, setD] = useState(() => new Date());
  useEffect(() => {
    const pas = seconde ? 1000 : 15000;
    // Calé sur le début de la seconde, pour que l'horloge ne saute pas.
    let minuteur = 0;
    const tic = () => {
      setD(new Date());
      minuteur = window.setTimeout(tic, pas - (Date.now() % 1000));
    };
    minuteur = window.setTimeout(tic, pas - (Date.now() % 1000));
    return () => window.clearTimeout(minuteur);
  }, [seconde]);
  return d;
}

const isoLocal = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

function HorlogeAnalogique({ d, secondes }: { d: Date; secondes: boolean }) {
  const h = (d.getHours() % 12) * 30 + d.getMinutes() * 0.5;
  const m = d.getMinutes() * 6 + d.getSeconds() * 0.1;
  const s = d.getSeconds() * 6;
  return (
    <svg className="horloge-analogique" viewBox="-50 -50 100 100" aria-hidden="true">
      <circle r="47" className="horloge-analogique__cadran" />
      {Array.from({ length: 12 }, (_, i) => (
        <line key={i} y1={-42} y2={i % 3 ? -38 : -35} transform={`rotate(${i * 30})`} className={i % 3 ? "horloge-analogique__graduation" : "horloge-analogique__graduation horloge-analogique__graduation--forte"} />
      ))}
      <line y1="6" y2="-24" transform={`rotate(${h})`} className="horloge-analogique__heures" />
      <line y1="8" y2="-36" transform={`rotate(${m})`} className="horloge-analogique__minutes" />
      {secondes && <line y1="10" y2="-39" transform={`rotate(${s})`} className="horloge-analogique__secondes" />}
      <circle r="2.6" className="horloge-analogique__axe" />
    </svg>
  );
}

function Combo({ r, d }: { r: ReglagesWidgets; d: Date }) {
  if (!r.horloge.visible && !r.date.visible) return null;
  const heure = d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
  const sem = semaineIso(isoLocal(d));
  const date =
    r.date.format === "longue"
      ? d.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" })
      : d.toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "short" });
  return (
    <div className={`widget widget--combo${r.horloge.style === "analogique" && r.horloge.visible ? " widget--combo-analogique" : ""}`}>
      {r.horloge.visible &&
        (r.horloge.style === "analogique" ? (
          <>
            <HorlogeAnalogique d={d} secondes={r.horloge.secondes} />
            <span className="fr-sr-only">Il est {heure}.</span>
          </>
        ) : (
          <p className="widget__heure">
            {heure}
            {r.horloge.secondes && <span className="widget__secondes">{String(d.getSeconds()).padStart(2, "0")}</span>}
          </p>
        ))}
      {r.date.visible && (
        <div className="widget__date">
          <p className="widget__jour">{date.replace(/^./, (c) => c.toUpperCase())}</p>
          {r.date.semaine && <p className="widget__semaine">Semaine {sem.semaine}</p>}
        </div>
      )}
    </div>
  );
}

function CarteCompteur({ c, icone }: { c: Compteur; icone: string }) {
  return (
    <div className={`widget widget--compteur${c.arrive ? " widget--arrive" : ""}`}>
      <span className={`${icone} widget__icone`} aria-hidden="true" />
      <p className="widget__compteur">
        {c.valeur && <strong>{c.valeur}</strong>} <span>{c.texte}</span>
      </p>
    </div>
  );
}

const LETTRES = ["L", "M", "M", "J", "V", "S", "D"];

function Calendrier({ d }: { d: Date }) {
  const vacances = useVacances();
  const aujourdhui = isoLocal(d);
  const semaines = grilleMois(d.getFullYear(), d.getMonth());
  return (
    <div className="widget widget--calendrier">
      <p className="widget__mois">{d.toLocaleDateString("fr-FR", { month: "long", year: "numeric" }).replace(/^./, (c) => c.toUpperCase())}</p>
      <table className="mini-calendrier">
        <thead>
          <tr>{LETTRES.map((l, i) => <th key={i} scope="col" abbr={["lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche"][i]}>{l}</th>)}</tr>
        </thead>
        <tbody>
          {semaines.map((s, k) => (
            <tr key={k}>
              {s.map((j, i) => {
                if (!j) return <td key={i} />;
                const f = ferie(j);
                const vac = vacances.some((v) => v.debut <= j && j < v.reprise);
                const classes = [j === aujourdhui && "mini-calendrier--aujourdhui", i >= 5 && "mini-calendrier--weekend", f && "mini-calendrier--ferie", vac && "mini-calendrier--vacances"].filter(Boolean).join(" ");
                return (
                  <td key={i} className={classes} title={[f, vac && "vacances scolaires"].filter(Boolean).join(" · ") || undefined}>
                    {Number(j.slice(8))}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** L'en-tête commun des widgets de liste (0.94.0) : l'icône, le titre, un lien vers la page. */
function TeteWidget({ icone, titre, lien, libelleLien }: { icone: string; titre: string; lien?: string; libelleLien?: string }) {
  return (
    <p className="widget__tete">
      <span className={`${icone} widget__icone widget__icone--petite`} aria-hidden="true" />
      <span className="widget__titre">{titre}</span>
      {lien && <a className="widget__voir" href={lien} title={libelleLien}>Voir</a>}
    </p>
  );
}

/** §WIDGETS-MA-SEMAINE (dessin). */
function WidgetSemaine({ d }: { d: Date }) {
  const m = useMagasin();
  const jour = aujourdhui(d);
  const { elements, enRetard } = useMemo(() => (m.moi ? maSemaine(m.moi.id, jour, m.dossiers, m.taches, m.jalons) : { elements: [], enRetard: 0 }), [m.moi, jour, m.dossiers, m.taches, m.jalons]);
  const montres = elements.slice(0, 5);
  return (
    <div className="widget widget--liste">
      <TeteWidget icone="fr-icon-todo-line" titre="Ma semaine" lien={lienVers({ page: "mes-dossiers" })} libelleLien="Mes dossiers" />
      {montres.length ? (
        <ul className="widget__elements">
          {montres.map((x) => (
            <li key={`${x.sorte}-${x.id}`}>
              <span className="widget__quand">{quandCourt(x.jour, jour)}</span>
              <a href={lienVers({ page: "dossier", id: x.dossier })} title={x.dans ? `Dans « ${x.dans} »` : undefined}>
                {x.sorte === "jalon" && <span className="fr-icon-flag-line fr-icon--xs" aria-label="Jalon : " />}
                {x.titre}
              </a>
            </li>
          ))}
        </ul>
      ) : (
        <p className="widget__vide">Aucune échéance d'ici une semaine.</p>
      )}
      {elements.length > montres.length && <p className="widget__plus">Et {elements.length - montres.length} de plus cette semaine.</p>}
      {enRetard > 0 && <p className="widget__plus widget__plus--retard">{enRetard === 1 ? "Une échéance déjà dépassée" : `${enRetard} échéances déjà dépassées`}</p>}
    </div>
  );
}

/** §WIDGETS-REUNION (dessin). */
function WidgetReunion({ d }: { d: Date }) {
  const m = useMagasin();
  const e = useMemo(() => (m.moi ? prochaineReunion(m.evenements, m.moi.id, d) : null), [m.moi, m.evenements, d]);
  return (
    <div className="widget widget--liste">
      <TeteWidget icone="fr-icon-team-line" titre="Prochaine réunion" lien={lienVers({ page: "calendrier", evenement: e?.id })} libelleLien="Le calendrier" />
      {e ? (
        <>
          <p className="widget__evenement">
            <a href={lienVers({ page: "calendrier", evenement: e.id })}>{e.titre}</a>
          </p>
          <p className="widget__detail">{quandReunion(e, d)}{e.lieu ? ` · ${e.lieu}` : ""}</p>
          {e.lienVisio && /^https:\/\//.test(e.lienVisio) && (
            <a className="fr-btn fr-btn--sm fr-btn--secondary fr-icon-video-chat-line fr-btn--icon-left widget__action" href={e.lienVisio} target="_blank" rel="noopener noreferrer" title={`${e.lienVisio} (nouvelle fenêtre)`}>Rejoindre la visio</a>
          )}
        </>
      ) : (
        <p className="widget__vide">Aucune réunion prévue.</p>
      )}
    </div>
  );
}

/** §WIDGETS-EQUIPE — Qui est là aujourd'hui : les statuts (jamais un motif d'absence). */
function WidgetEquipe() {
  const m = useMagasin();
  const statutDe = useStatuts();
  const agents = m.agents.filter((a) => a.actif && !a.horsOrganigramme).sort((a, b) => nomAgent(a).localeCompare(nomAgent(b), "fr"));
  const absents = agents.filter((a) => ["absence", "pasJoignable"].includes(statutDe(a)?.etat ?? ""));
  const la = agents.length - absents.length;
  return (
    <div className="widget widget--liste">
      <TeteWidget icone="fr-icon-group-line" titre="L'équipe aujourd'hui" lien={lienVers({ page: "organigramme" })} libelleLien="L'organigramme" />
      <ul className="widget__equipe">
        {agents.map((a) => {
          const s = statutDe(a);
          const quoi = s ? `${s.def.libelle}${s.mot ? ` : ${s.mot}` : ""}` : "Pas de statut";
          return (
            <li key={a.id} className={absents.includes(a) ? "widget__membre widget__membre--absent" : "widget__membre"} title={`${nomAgent(a)} · ${quoi}`}>
              <Avatar nom={nomAgent(a)} email={a.email} taille="sm" statut />
              <span className="fr-sr-only">{nomAgent(a)} : {quoi}</span>
            </li>
          );
        })}
      </ul>
      <p className="widget__detail">
        {la} {la > 1 ? "présents" : "présent"}{absents.length ? ` · ${absents.length} pas là (${absents.map((a) => a.prenom).join(", ")})` : ""}
      </p>
    </div>
  );
}

/** §WIDGETS-SIGNER (dessin). */
function WidgetSigner() {
  const m = useMagasin();
  const n = useMemo(() => aSigner(m.registre, m.moi?.email ?? ""), [m.registre, m.moi]);
  const lignes = [
    { n: n.visa, texte: n.visa > 1 ? "courriers au visa" : "courrier au visa" },
    { n: n.cabinet, texte: "au cabinet, pour signature" },
    { n: n.signe, texte: n.signe > 1 ? "signés, à envoyer" : "signé, à envoyer" },
  ].filter((x) => x.n);
  return (
    <div className="widget widget--liste">
      <TeteWidget icone="fr-icon-quill-pen-line" titre="À signer, à envoyer" lien={lienVers({ page: "registre" })} libelleLien="Le registre" />
      {lignes.length ? (
        <ul className="widget__comptes">
          {lignes.map((x) => (
            <li key={x.texte}><strong>{x.n}</strong> {x.texte}</li>
          ))}
        </ul>
      ) : (
        <p className="widget__vide">Aucun de vos courriers n'attend de signature ou d'envoi.</p>
      )}
    </div>
  );
}

/** §WIDGETS-LISTE — Une liste épinglée (Mes listes) : ses premiers éléments, à un clic. */
function WidgetListe({ s }: { s: Supplement }) {
  const m = useMagasin();
  const liste = m.listes.find((l) => l.id === s.liste);
  const elements = useMemo(() => {
    if (!liste) return [];
    const parId = new Map(m.reperes.map((r) => [r.id, r]));
    return m.placements
      .filter((p) => p.liste === liste.id && parId.has(p.repere))
      .sort((a, b) => a.ordre - b.ordre)
      .map((p) => ({ id: p.id, r: parId.get(p.repere)!, note: p.note }));
  }, [liste, m.reperes, m.placements]);
  if (!liste) {
    return (
      <div className="widget widget--liste">
        <TeteWidget icone="fr-icon-bookmark-line" titre="Une liste épinglée" />
        <p className="widget__vide">Choisissez une liste dans « Personnaliser l'accueil ».</p>
      </div>
    );
  }
  return (
    <div className="widget widget--liste">
      <TeteWidget icone="fr-icon-bookmark-line" titre={liste.nom} lien={lienVers({ page: "listes", id: liste.id })} libelleLien="Ouvrir la liste" />
      {elements.length ? (
        <ul className="widget__elements">
          {elements.slice(0, 6).map((x) => (
            <li key={x.id}>
              <a href={lienRepere(x.r)} title={x.note || x.r.detail || undefined}>{x.r.titre}</a>
            </li>
          ))}
        </ul>
      ) : (
        <p className="widget__vide">La liste est vide.</p>
      )}
      {elements.length > 6 && <p className="widget__plus">Et {elements.length - 6} de plus.</p>}
    </div>
  );
}

/** §WIDGETS-MES-CONGES (branchement) : mes demi-journées de congé et d'indisponibilité, et les jours ouvrés. */
function useMesConges(): { absences: (jour: number) => { matin: boolean; apresMidi: boolean }; ouvre: (jour: number) => boolean } {
  const m = useMagasin();
  const poses = useMemo(() => ensembleConges(m.conges), [m.conges]);
  const moi = m.moi?.id ?? 0;
  return useMemo(
    () => ({
      absences: (j: number) => {
        const indispo = indisponible(moi, j, m.indisponibilites);
        return { matin: indispo || poses.has(cleConge(moi, j, "Matin")), apresMidi: indispo || poses.has(cleConge(moi, j, "Après-midi")) };
      },
      ouvre: (j: number) => !estWeekEnd(j) && !jourFerme(j, m.fermetures),
    }),
    [moi, poses, m.indisponibilites, m.fermetures],
  );
}

function SupplementAffiche({ s, d }: { s: Supplement; d: Date }) {
  const m = useMagasin();
  const vacances = useVacances();
  const mesConges = useMesConges();
  const h = { sortie: lireHeure(m.configuration.HeureSortie, HORAIRES_PAR_DEFAUT.sortie), sortieVendredi: lireHeure(m.configuration.HeureSortieVendredi, HORAIRES_PAR_DEFAUT.sortieVendredi) };
  const icone = SUPPLEMENTS.find((x) => x.type === s.type)!.icone;
  switch (s.type) {
    case "vacances":
      // 0.94.0 : d'abord mes congés posés (souhait de Clément), sauf si l'on a choisi les vacances scolaires.
      return <CarteCompteur c={s.source === "scolaires" || !m.moi ? compteurVacances(d, vacances) : compteurMesConges(d, mesConges.absences, mesConges.ouvre, vacances)} icone={icone} />;
    case "weekend":
      return <CarteCompteur c={compteurWeekend(d, h)} icone={icone} />;
    case "sortie":
      return <CarteCompteur c={compteurSortie(d, h, Boolean(ferie(isoLocal(d))))} icone={icone} />;
    case "date":
      return <CarteCompteur c={compteurDate(d, s)} icone={icone} />;
    case "calendrier":
      return <Calendrier d={d} />;
    case "semaine":
      return <WidgetSemaine d={d} />;
    case "reunion":
      return <WidgetReunion d={d} />;
    case "equipe":
      return <WidgetEquipe />;
    case "signer":
      return <WidgetSigner />;
    case "liste":
      return <WidgetListe s={s} />;
  }
}

/** La liste à épingler : les miennes, puis celles de l'équipe. */
function ChoixListe({ valeur, onChoisir }: { valeur: number; onChoisir: (id: number) => void }) {
  const m = useMagasin();
  const { miennes, equipe, favoris } = listesVisibles(m.listes, m.moi?.email ?? "");
  return (
    <span className="widgets-reglages__sous">
      <select className="fr-select fr-select--sm" aria-label="Liste épinglée" value={valeur || ""} onChange={(e) => onChoisir(Number(e.target.value))}>
        <option value="">Choisir une liste…</option>
        {favoris && <option value={favoris.id}>{favoris.nom}</option>}
        {miennes.length > 0 && <optgroup label="Mes listes">{miennes.map((l) => <option key={l.id} value={l.id}>{l.nom}</option>)}</optgroup>}
        {equipe.length > 0 && <optgroup label="Listes de l'équipe">{equipe.map((l) => <option key={l.id} value={l.id}>{l.nom}</option>)}</optgroup>}
      </select>
    </span>
  );
}

/** Les réglages, montrés pendant « Personnaliser l'accueil ». */
function ReglagesWidgetsEdition({ r, onChanger }: { r: ReglagesWidgets; onChanger: (r: ReglagesWidgets) => void }) {
  const [ajout, setAjout] = useState<TypeSupplement | "">("");
  const changerSupplement = (id: string, x: Partial<Supplement>) => onChanger({ ...r, supplements: r.supplements.map((s) => (s.id === id ? { ...s, ...x } : s)) });
  return (
    <div className="widgets-reglages">
      <p className="widgets-reglages__titre">Réglages des widgets</p>
      <div className="fr-checkbox-group fr-checkbox-group--sm">
        <input type="checkbox" id="w-horloge" checked={r.horloge.visible} onChange={(e) => onChanger({ ...r, horloge: { ...r.horloge, visible: e.target.checked } })} />
        <label className="fr-label" htmlFor="w-horloge">Horloge</label>
      </div>
      {r.horloge.visible && (
        <div className="widgets-reglages__sous">
          <select className="fr-select fr-select--sm" aria-label="Style de l'horloge" value={r.horloge.style} onChange={(e) => onChanger({ ...r, horloge: { ...r.horloge, style: e.target.value as "numerique" | "analogique" } })}>
            <option value="numerique">Numérique</option>
            <option value="analogique">À aiguilles</option>
          </select>
          <div className="fr-checkbox-group fr-checkbox-group--sm">
            <input type="checkbox" id="w-secondes" checked={r.horloge.secondes} onChange={(e) => onChanger({ ...r, horloge: { ...r.horloge, secondes: e.target.checked } })} />
            <label className="fr-label" htmlFor="w-secondes">Secondes</label>
          </div>
        </div>
      )}
      <div className="fr-checkbox-group fr-checkbox-group--sm">
        <input type="checkbox" id="w-date" checked={r.date.visible} onChange={(e) => onChanger({ ...r, date: { ...r.date, visible: e.target.checked } })} />
        <label className="fr-label" htmlFor="w-date">Date du jour</label>
      </div>
      {r.date.visible && (
        <div className="widgets-reglages__sous">
          <select className="fr-select fr-select--sm" aria-label="Format de la date" value={r.date.format} onChange={(e) => onChanger({ ...r, date: { ...r.date, format: e.target.value as "longue" | "courte" } })}>
            <option value="longue">Vendredi 4 décembre 2026</option>
            <option value="courte">Ven. 4 déc.</option>
          </select>
          <div className="fr-checkbox-group fr-checkbox-group--sm">
            <input type="checkbox" id="w-semaine" checked={r.date.semaine} onChange={(e) => onChanger({ ...r, date: { ...r.date, semaine: e.target.checked } })} />
            <label className="fr-label" htmlFor="w-semaine">Numéro de semaine</label>
          </div>
        </div>
      )}
      <p className="widgets-reglages__titre fr-mt-2w">Suppléments ({r.supplements.length} sur {MAX_SUPPLEMENTS})</p>
      <ul className="widgets-reglages__liste">
        {r.supplements.map((s, i) => (
          <li key={s.id}>
            <span className="widgets-reglages__ligne">
              <span className={SUPPLEMENTS.find((x) => x.type === s.type)!.icone} aria-hidden="true" /> {SUPPLEMENTS.find((x) => x.type === s.type)!.libelle}
              <span className="widgets-reglages__boutons">
                <button type="button" className="bouton-icone fr-icon-arrow-up-s-line" aria-label="Monter" title="Monter" disabled={i === 0} onClick={() => { const l = [...r.supplements]; [l[i - 1], l[i]] = [l[i], l[i - 1]]; onChanger({ ...r, supplements: l }); }} />
                <button type="button" className="bouton-icone fr-icon-close-line" aria-label="Retirer" title="Retirer" onClick={() => onChanger({ ...r, supplements: r.supplements.filter((x) => x.id !== s.id) })} />
              </span>
            </span>
            {s.type === "vacances" && (
              <span className="widgets-reglages__sous">
                <select className="fr-select fr-select--sm" aria-label="Compter jusqu'à" value={s.source ?? "conges"} onChange={(e) => changerSupplement(s.id, { source: e.target.value as "conges" | "scolaires" })}>
                  <option value="conges">Mes congés posés</option>
                  <option value="scolaires">Les vacances scolaires</option>
                </select>
              </span>
            )}
            {s.type === "liste" && <ChoixListe valeur={s.liste ?? 0} onChoisir={(liste) => changerSupplement(s.id, { liste })} />}
            {s.type === "date" && (
              <span className="widgets-reglages__sous">
                <input className="fr-input fr-input--sm" aria-label="Titre de la date" placeholder="Commission, rentrée…" maxLength={40} value={s.titre ?? ""} onChange={(e) => changerSupplement(s.id, { titre: e.target.value })} />
                <SaisieDate petit libelle="Date" valeur={s.date ?? ""} onChange={(date) => changerSupplement(s.id, { date })} />
              </span>
            )}
          </li>
        ))}
      </ul>
      {r.supplements.length < MAX_SUPPLEMENTS && (
        <div className="widgets-reglages__sous">
          <select className="fr-select fr-select--sm" aria-label="Supplément à ajouter" value={ajout} onChange={(e) => setAjout(e.target.value as TypeSupplement | "")}>
            <option value="">Ajouter un supplément…</option>
            {SUPPLEMENTS.filter((x) => x.type === "date" || x.type === "liste" || !r.supplements.some((s) => s.type === x.type)).map((x) => <option key={x.type} value={x.type}>{x.libelle}</option>)}
          </select>
          <button
            type="button"
            className="fr-btn fr-btn--sm fr-btn--secondary"
            disabled={!ajout}
            onClick={() => {
              if (!ajout) return;
              onChanger({ ...r, supplements: [...r.supplements, { id: `s${Date.now().toString(36)}`, type: ajout, ...(ajout === "date" ? { titre: "", date: "" } : {}), ...(ajout === "vacances" ? { source: "conges" as const } : {}), ...(ajout === "liste" ? { liste: 0 } : {}) }] });
              setAjout("");
            }}
          >
            Ajouter
          </button>
        </div>
      )}
    </div>
  );
}

const CLE_REPLIES = "dpm.widgets.replies";

export function WidgetsAccueil({ edition, onPersonnaliser }: { edition: boolean; onPersonnaliser?: () => void }) {
  const m = useMagasin();
  const p = m.parametres;
  // Pendant la personnalisation, l'affichage suit les réglages sans attendre l'enregistrement.
  const [local, setLocal] = useState<ReglagesWidgets | null>(null);
  const r = (edition && local) || p.widgets;
  const d = useMaintenant(r.horloge.visible && r.horloge.secondes);
  const [replies, setReplies] = useState(() => {
    try {
      return localStorage.getItem(CLE_REPLIES) === "1";
    } catch {
      return false;
    }
  });
  useEffect(() => {
    if (!edition) setLocal(null);
  }, [edition]);
  // Enregistré un instant après la dernière retouche (un titre se tape lettre à lettre).
  const minuteur = useRef(0);
  const changer = (n: ReglagesWidgets) => {
    setLocal(n);
    window.clearTimeout(minuteur.current);
    minuteur.current = window.setTimeout(() => void m.enregistrerParametres({ ...m.parametres, widgets: n }), 600);
  };
  const replier = (v: boolean) => {
    setReplies(v);
    try {
      localStorage.setItem(CLE_REPLIES, v ? "1" : "0");
    } catch {
      /* stockage du poste indisponible */
    }
  };
  const rien = !r.horloge.visible && !r.date.visible && !r.supplements.length;
  if (rien && !edition) return null;
  return (
    <aside className={`widgets${replies && !edition ? " widgets--replies" : ""}`} aria-label="Widgets de l'accueil" data-visite="widgets">
      <button type="button" className="widgets__replier fr-btn fr-btn--sm fr-btn--tertiary-no-outline" aria-expanded={!replies} onClick={() => replier(!replies)}>
        {replies ? "Afficher l'heure et les compteurs" : "Replier"}
      </button>
      <div className="widgets__contenu">
        <Combo r={r} d={d} />
        {r.supplements.map((s) => (
          <SupplementAffiche key={s.id} s={s} d={d} />
        ))}
        {edition && <ReglagesWidgetsEdition r={r} onChanger={changer} />}
        {!edition && !r.supplements.length && onPersonnaliser && (
          <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline fr-icon-add-line fr-btn--icon-left widgets__ajouter" onClick={onPersonnaliser}>
            Ajouter un compteur
          </button>
        )}
      </div>
    </aside>
  );
}
