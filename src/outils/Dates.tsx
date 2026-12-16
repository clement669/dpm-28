/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §BOITE-DATES — Version 0.22.0 : les dates d'une note (calendrier DGESCO, circulaire…), relevées
 * comme pour les jalons d'un dossier (§NUMERISATION-DATES), mais à copier en liste ou à mettre dans
 * son agenda (un fichier .ics, que l'agenda ouvre d'un double clic).
 */
import { jourLocalIso } from "../lib/dates";
import { useEffect, useState } from "react";
import { Echeance, echeancesDuTexte } from "../lib/extraction";
import { calendrierIcs } from "../lib/ics";
import { nomDerive } from "../lib/pages";
import { telecharger } from "../technique/xlsx";
import { texteDuFichier } from "./Texte";
import { Avance, Depot, FichierChoisi, ProprietesOutil, useTravail } from "./commun";

interface Choix extends Echeance {
  garder: boolean;
}

const longue = (d: string) => new Date(`${d}T12:00`).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
const jourGrist = (d: string) => Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10))) / 1000;

export default function Dates({ fichiers }: ProprietesOutil) {
  const [fichier, setFichier] = useState<File | null>(fichiers[0] ?? null);
  const [choix, setChoix] = useState<Choix[] | null>(null);
  const [copie, setCopie] = useState(false);
  const t = useTravail();

  useEffect(() => {
    if (!fichier) return;
    setChoix(null);
    void t.lancer(async (surAvance) => {
      const texte = await texteDuFichier(fichier, surAvance);
      const aujourdhui = jourLocalIso(); // §DATE-JOUR-LOCAL
      setChoix(echeancesDuTexte(texte).map((e) => ({ ...e, garder: e.date >= aujourdhui })));
    });
  }, [fichier]); // eslint-disable-line react-hooks/exhaustive-deps

  const gardes = (choix ?? []).filter((c) => c.garder && c.titre.trim());
  const ligne = (c: Choix) => `${longue(c.date)}${c.fin ? ` au ${longue(c.fin)}` : ""}${c.nature === "échéance" ? " (date limite)" : ""} : ${c.titre.trim()}`;
  const agenda = () => {
    if (!fichier) return;
    const ics = calendrierIcs(
      gardes.map((c, i) => ({ uid: `boite-${Date.now()}-${i}@pilotage-dpm`, titre: c.titre.trim(), jour: jourGrist(c.date), jourFin: c.fin ? jourGrist(c.fin) : null, description: `D'après « ${fichier.name} » : ${c.ligne}` })),
      fichier.name.replace(/\.[^.]+$/, ""),
    );
    telecharger(new TextEncoder().encode(ics), nomDerive(fichier.name, "dates", "ics"), "text/calendar;charset=utf-8");
  };

  if (!fichier) return <Depot accepte={["pdf", "image"]} onFichiers={(f) => setFichier(f[0])} />;
  return (
    <>
      <FichierChoisi fichier={fichier} onChanger={() => setFichier(null)} />
      {t.avance && <Avance {...t.avance} />}
      {t.erreur && <p className="fr-error-text">{t.erreur}</p>}
      {choix && !choix.length && <p>Aucune date n'a été trouvée dans ce document.</p>}
      {choix && choix.length > 0 && (
        <>
          <p className="fr-text--sm texte-discret">Chaque date avec un titre tiré de sa ligne. Cochez celles à garder et retouchez les titres si besoin ; les dates passées sont décochées.</p>
          <ul className="dates-trouvees">
            {choix.map((c, i) => (
              <li key={i} className={c.garder ? "" : "dates-trouvees--ecartee"}>
                <div className="fr-checkbox-group fr-checkbox-group--sm">
                  <input type="checkbox" id={`boite-date-${i}`} checked={c.garder} onChange={(e) => setChoix(choix.map((x, k) => (k === i ? { ...x, garder: e.target.checked } : x)))} />
                  <label className="fr-label" htmlFor={`boite-date-${i}`}>
                    <span className="dates-trouvees__date">{new Date(`${c.date}T12:00`).toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "long", year: "numeric" })}</span>
                    {c.fin && <span className="fr-hint-text">jusqu'au {new Date(`${c.fin}T12:00`).toLocaleDateString("fr-FR", { day: "numeric", month: "long" })}</span>}
                    {c.nature === "échéance" && <span className="fr-hint-text">date limite</span>}
                    {c.nature === "début" && <span className="fr-hint-text">à partir de cette date</span>}
                  </label>
                </div>
                <input className="fr-input dates-trouvees__titre" aria-label={`Titre de la date du ${c.date}`} value={c.titre} onChange={(e) => setChoix(choix.map((x, k) => (k === i ? { ...x, titre: e.target.value } : x)))} />
                <span className="dates-trouvees__ligne" title="La ligne du document">« {c.ligne} »</span>
              </li>
            ))}
          </ul>
          <div className="outil-actions">
            <button type="button" className="fr-btn fr-icon-calendar-event-line fr-btn--icon-left" disabled={!gardes.length} onClick={agenda}>
              Mettre dans mon agenda (.ics)
            </button>
            <button
              type="button"
              className="fr-btn fr-btn--secondary fr-icon-clipboard-line fr-btn--icon-left"
              disabled={!gardes.length}
              onClick={() =>
                void navigator.clipboard.writeText(gardes.map(ligne).join("\n")).then(() => {
                  setCopie(true);
                  window.setTimeout(() => setCopie(false), 2500);
                })
              }
            >
              {copie ? "Copié" : "Copier la liste"}
            </button>
            <span className="fr-hint-text">{gardes.length} date{gardes.length > 1 ? "s" : ""} cochée{gardes.length > 1 ? "s" : ""}</span>
          </div>
        </>
      )}
    </>
  );
}
