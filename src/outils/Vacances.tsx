/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §BOITE-OUTIL-VACANCES — Version 0.22.1 : les vacances scolaires des zones A, B et C et les jours
 * fériés d'une année scolaire, en un fichier .ics pour l'agenda. Dates lues sur le site du
 * ministère (data.education.gouv.fr, §CALENDRIER-ZONES) ; la zone B a des dates intégrées en secours.
 */
import { useEffect, useState } from "react";
import { adresseCalendrierZone, EnregistrementCalendrier, versVacances } from "../lib/calendrierScolaire";
import { calendrierIcs, EvenementIcs } from "../lib/ics";
import { ajouterJours, feriesDe } from "../lib/delais";
import { Vacances as V, VACANCES_ZONE_B } from "../lib/moments";
import { telecharger } from "../technique/xlsx";
import type { ProprietesOutil } from "./commun";
import { Avance, useTravail } from "./commun";

type Zone = "A" | "B" | "C";
const jourGrist = (d: string) => Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10))) / 1000;
const court = (d: string) => new Date(`${d}T12:00`).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" });

function anneesProposees(): string[] {
  const d = new Date();
  const debut = d.getMonth() >= 7 ? d.getFullYear() : d.getFullYear() - 1;
  return [debut, debut + 1].map((a) => `${a}-${a + 1}`);
}

export default function Vacances(_: ProprietesOutil) {
  const annees = anneesProposees();
  const [annee, setAnnee] = useState(annees[0]);
  const [zones, setZones] = useState<Set<Zone>>(new Set(["B"]));
  const [feries, setFeries] = useState(true);
  const [donnees, setDonnees] = useState<Partial<Record<Zone, V[]>>>({});
  const [secours, setSecours] = useState(false);
  const t = useTravail();

  useEffect(() => {
    setDonnees({});
    setSecours(false);
    void t.lancer(async (surAvance) => {
      const r: Partial<Record<Zone, V[]>> = {};
      for (const z of ["A", "B", "C"] as Zone[]) {
        surAvance(`Calendrier de la zone ${z}`);
        try {
          const rep = await fetch(adresseCalendrierZone(z, annee));
          if (!rep.ok) throw new Error(String(rep.status));
          r[z] = versVacances(((await rep.json()) as { results?: EnregistrementCalendrier[] }).results ?? []);
        } catch {
          if (z === "B") {
            r.B = VACANCES_ZONE_B.filter((v) => v.annee === annee);
            setSecours(true);
          }
        }
      }
      setDonnees(r);
    });
  }, [annee]); // eslint-disable-line react-hooks/exhaustive-deps

  const [a1, a2] = annee.split("-").map(Number);
  const debutAnnee = `${a1}-09-01`;
  const finAnnee = `${a2}-08-31`;
  const listeFeries = [...feriesDe(a1), ...feriesDe(a2)].filter(([d]) => d >= debutAnnee && d <= finAnnee).sort();
  const choisies = (["A", "B", "C"] as Zone[]).filter((z) => zones.has(z));
  const evenements: EvenementIcs[] = [
    ...choisies.flatMap((z) =>
      (donnees[z] ?? []).map((v, i) => ({ uid: `vacances-${z}-${annee}-${i}@pilotage-dpm`, titre: `Vacances ${v.nom}${choisies.length > 1 ? ` (zone ${z})` : ""}`, jour: jourGrist(v.debut), jourFin: jourGrist(ajouterJours(v.reprise, -1)), description: `Reprise des cours le ${court(v.reprise)}${v.finAConfirmer ? " (date à confirmer)" : ""}.` })),
    ),
    ...(feries ? listeFeries.map(([d, nom]) => ({ uid: `ferie-${d}@pilotage-dpm`, titre: nom, jour: jourGrist(d), description: "Jour férié." })) : []),
  ];
  const basculer = (z: Zone) => {
    const n = new Set(zones);
    if (n.has(z)) n.delete(z);
    else n.add(z);
    setZones(n);
  };

  return (
    <>
      <div>
        <div className="fr-select-group" style={{ maxWidth: "16rem" }}>
          <label className="fr-label" htmlFor="vacances-annee">Année scolaire</label>
          <select id="vacances-annee" className="fr-select" value={annee} onChange={(e) => setAnnee(e.target.value)}>
            {annees.map((a) => <option key={a} value={a}>{a.replace("-", " - ")}</option>)}
          </select>
        </div>
        <fieldset className="fr-fieldset fr-mb-0">
          <legend className="fr-fieldset__legend fr-text--regular">Zones</legend>
          {(["A", "B", "C"] as Zone[]).map((z) => (
            <div key={z} className="fr-fieldset__element fr-fieldset__element--inline">
              <div className="fr-checkbox-group fr-checkbox-group--sm">
                <input type="checkbox" id={`vacances-zone-${z}`} checked={zones.has(z)} onChange={() => basculer(z)} />
                <label className="fr-label" htmlFor={`vacances-zone-${z}`}>Zone {z}{z === "B" ? " (la nôtre)" : ""}</label>
              </div>
            </div>
          ))}
        </fieldset>
      </div>
      <div className="fr-checkbox-group fr-checkbox-group--sm fr-mb-2w">
        <input type="checkbox" id="vacances-feries" checked={feries} onChange={(e) => setFeries(e.target.checked)} />
        <label className="fr-label" htmlFor="vacances-feries">Ajouter les jours fériés</label>
      </div>
      {t.avance && <Avance {...t.avance} />}
      {secours && <p className="fr-text--sm texte-discret">Le site du ministère ne répond pas : la zone B vient des dates intégrées à l'outil, les zones A et C sont indisponibles.</p>}
      {!t.avance && (
        <div className="fr-table fr-table--sm fr-table--no-caption vacances-tableau">
          <div className="fr-table__wrapper"><div className="fr-table__container"><div className="fr-table__content">
            <table>
              <caption>Vacances scolaires {annee}</caption>
              <thead>
                <tr><th scope="col">Vacances</th>{choisies.map((z) => <th key={z} scope="col">Zone {z}</th>)}</tr>
              </thead>
              <tbody>
                {[...new Set(choisies.flatMap((z) => (donnees[z] ?? []).map((v) => v.nom)))].map((nom) => (
                  <tr key={nom}>
                    <td>Vacances {nom}</td>
                    {choisies.map((z) => {
                      const v = (donnees[z] ?? []).find((x) => x.nom === nom);
                      return <td key={z}>{v ? `${court(v.debut)} → reprise ${court(v.reprise)}` : "—"}</td>;
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div></div></div>
        </div>
      )}
      <div className="outil-actions">
        <button type="button" className="fr-btn fr-icon-calendar-event-line fr-btn--icon-left" disabled={!evenements.length || !!t.avance} onClick={() => telecharger(new TextEncoder().encode(calendrierIcs(evenements, `Vacances scolaires ${annee}`)), `Vacances scolaires ${annee}.ics`, "text/calendar;charset=utf-8")}>
          Mettre dans mon agenda (.ics)
        </button>
        <span className="fr-hint-text">{evenements.length} date{evenements.length > 1 ? "s" : ""}</span>
      </div>
    </>
  );
}
