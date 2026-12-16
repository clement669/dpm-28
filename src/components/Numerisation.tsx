/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §NUMERISATION-FENETRES — Tirer d'un document un tableau (vers Excel) ou des dates (vers les
 * jalons du dossier). Tout se lit sur le poste (§NUMERISATION) ; rien n'est créé sans qu'on l'ait
 * relu et coché.
 */
import { jourLocalIso } from "../lib/dates";
import { useEffect, useState } from "react";
import { useMagasin } from "../donnees/magasin";
import { Dossier, PieceJointe } from "../donnees/modele";
import { transport } from "../donnees/transport";
import { dateSaisieVersGrist } from "../donnees/valeurs";
import { Echeance, echeancesDuTexte, enTsv, nombreFrancais, tableauDeZones, tableauDepuisGrille, tableauDepuisMots, zonesDeGrille } from "../lib/extraction";
import { classeur, telecharger } from "../technique/xlsx";
import { Fenetre } from "./Fenetre";

export const estPdf = (p: Pick<PieceJointe, "nom" | "typeMime">) => p.typeMime === "application/pdf" || /\.pdf$/i.test(p.nom);
export const estImage = (p: Pick<PieceJointe, "nom" | "typeMime">) => p.typeMime.startsWith("image/") || /\.(png|jpe?g|tiff?|bmp|webp)$/i.test(p.nom);

/** Le contenu d'une pièce jointe, prêt pour la lecture : les octets d'un PDF, ou l'image. */
export async function source(p: PieceJointe): Promise<Uint8Array | Blob> {
  const b = await transport.lireFichier(p.fichier);
  return estPdf(p) ? new Uint8Array(await b.arrayBuffer()) : b;
}

export function Avance({ message, part }: { message: string; part?: number }) {
  return (
    <div className="lecture-avance" role="status">
      <p className="fr-text--sm fr-mb-1w">{message}</p>
      <div className="lecture-avance__barre" aria-hidden="true">
        <span style={{ width: `${Math.round((part ?? 0.1) * 100)}%` }} />
      </div>
    </div>
  );
}

/** §NUMERISATION-TABLEAU — Le tableau d'une page, à copier dans Excel ou à télécharger. */
export function FenetreTableau({ piece, onFermer }: { piece: PieceJointe; onFermer: () => void }) {
  return (
    <Fenetre titre="Extraire un tableau" onFermer={onFermer} large>
      <TableauExtrait nom={piece.nom} charger={() => source(piece)} />
    </Fenetre>
  );
}

/** Le contenu : dans la fenêtre d'une pièce jointe comme dans la boîte à outils (0.22.0). */
export function TableauExtrait({ nom, charger }: { nom: string; charger: () => Promise<Uint8Array | Blob> }) {
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [avance, setAvance] = useState<{ message: string; part?: number } | null>({ message: "Ouverture du document…" });
  const [tableau, setTableau] = useState<string[][] | null>(null);
  const [illisibles, setIllisibles] = useState(0);
  const [erreur, setErreur] = useState("");
  const [copie, setCopie] = useState(false);

  useEffect(() => {
    let vivant = true;
    setTableau(null);
    setErreur("");
    setAvance({ message: "Lecture de la page…" });
    void (async () => {
      try {
        const n = await import("../technique/numerisation");
        const r = await n.motsDePage(await charger(), page, (message, part) => vivant && setAvance({ message, part }));
        if (!vivant) return;
        setPages(r.pages);
        // Avec des filets, la grille fait foi ; sinon, l'alignement des mots.
        const { detecterGrille } = await import("../technique/grille");
        const grille = detecterGrille(r.toile);
        let parGrille: string[][] = [];
        let illisibles = 0;
        if (grille) {
          if (r.numerique) parGrille = tableauDepuisGrille(r.mots, grille);
          else {
            const zones = zonesDeGrille(grille);
            const lu = await n.lireCases(r.toile, grille, zones, (message, part) => vivant && setAvance({ message, part }));
            illisibles = lu.illisibles;
            parGrille = tableauDeZones(grille, zones, (_, k) => lu.textes[k]);
          }
        }
        if (!vivant) return;
        setIllisibles(parGrille.length >= 2 ? illisibles : 0);
        setTableau(parGrille.length >= 2 ? parGrille : tableauDepuisMots(r.mots));
      } catch (e) {
        if (vivant) setErreur(`La page n'a pas pu être lue : ${e instanceof Error ? e.message : String(e)}`);
      } finally {
        if (vivant) setAvance(null);
      }
    })();
    return () => {
      vivant = false;
    };
  }, [nom, page]); // eslint-disable-line react-hooks/exhaustive-deps

  const excel = () => {
    if (!tableau?.length) return;
    const [tete, ...lignes] = tableau;
    const octets = classeur([{ nom: "Tableau", colonnes: tete, lignes: lignes.map((l) => l.map((c) => nombreFrancais(c) ?? c)) }]);
    telecharger(octets, `${nom.replace(/\.[^.]+$/, "")} - tableau page ${page}.xlsx`);
  };

  return (
    <>
      <p className="fr-text--sm texte-discret">
        L'outil remet la page à l'endroit, repère le plus grand tableau (ses filets s'il en a) et en range les cases en colonnes. Relisez-le avant de vous en servir : sur un scan, un chiffre peut être mal lu, et l'écriture manuscrite n'est pas lue.
      </p>
      {pages > 1 && (
        <div className="fr-input-group fr-mb-2w" style={{ maxWidth: "12rem" }}>
          <label className="fr-label" htmlFor="tableau-page">Page (sur {pages})</label>
          <input id="tableau-page" className="fr-input" type="number" min={1} max={pages} value={page} onChange={(e) => setPage(Math.min(pages, Math.max(1, Number(e.target.value) || 1)))} />
        </div>
      )}
      {avance && <Avance {...avance} />}
      {erreur && <p className="fr-error-text">{erreur}</p>}
      {tableau && !tableau.length && <p>Aucun tableau n'a été trouvé sur cette page.</p>}
      {tableau && tableau.length > 0 && (
        <>
          {illisibles > 0 && (
            <p className="fr-text--sm texte-discret fr-mb-1w">
              <span className="fr-icon-edit-line fr-icon--sm" aria-hidden="true" /> {illisibles} {illisibles > 1 ? "cases écrites à la main (ou illisibles) sont laissées vides" : "case écrite à la main (ou illisible) est laissée vide"} : à compléter en relisant le document.
            </p>
          )}
          <div className="fr-table fr-table--sm fr-table--no-caption tableau-extrait">
            <div className="fr-table__wrapper">
              <div className="fr-table__container">
                <div className="fr-table__content">
                  <table>
                    <caption>Tableau extrait</caption>
                    <thead>
                      <tr>{tableau[0].map((c, i) => <th key={i} scope="col">{c}</th>)}</tr>
                    </thead>
                    <tbody>
                      {tableau.slice(1).map((l, i) => (
                        <tr key={i}>{l.map((c, k) => <td key={k} className={nombreFrancais(c) !== null ? "tableau-extrait__nombre" : ""}>{c}</td>)}</tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
          <ul className="fr-btns-group fr-btns-group--inline fr-btns-group--right fr-btns-group--icon-left">
            <li>
              <button
                type="button"
                className="fr-btn fr-btn--secondary fr-icon-clipboard-line"
                onClick={() => void navigator.clipboard?.writeText(enTsv(tableau)).then(() => { setCopie(true); window.setTimeout(() => setCopie(false), 2000); })}
              >
                {copie ? "Copié : collez dans Excel" : "Copier pour Excel"}
              </button>
            </li>
            <li><button type="button" className="fr-btn fr-icon-download-line" onClick={excel}>Télécharger en Excel</button></li>
          </ul>
        </>
      )}
    </>
  );
}

interface Choix extends Echeance {
  garder: boolean;
}

/** §NUMERISATION-DATES — Les dates d'une note, à placer en jalons du dossier. */
export function FenetreDates({ piece, dossier, onFermer }: { piece: PieceJointe; dossier: Dossier; onFermer: () => void }) {
  const [avance, setAvance] = useState<{ message: string; part?: number } | null>({ message: "Ouverture du document…" });
  const [echeances, setEcheances] = useState<Echeance[] | null>(null);
  const [erreur, setErreur] = useState("");

  useEffect(() => {
    let vivant = true;
    void (async () => {
      try {
        const n = await import("../technique/numerisation");
        const texte = await n.texteDocument(await source(piece), (message, part) => vivant && setAvance({ message, part }));
        if (vivant) setEcheances(echeancesDuTexte(texte));
      } catch (e) {
        if (vivant) setErreur(`Le document n'a pas pu être lu : ${e instanceof Error ? e.message : String(e)}`);
      } finally {
        if (vivant) setAvance(null);
      }
    })();
    return () => {
      vivant = false;
    };
  }, [piece]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <Fenetre titre="Placer les dates en jalons" onFermer={onFermer} large>
      {avance && <Avance {...avance} />}
      {erreur && <p className="fr-error-text">{erreur}</p>}
      {echeances && <ChoixDates dossier={dossier} origine={piece.nom} echeances={echeances} onFermer={onFermer} />}
    </Fenetre>
  );
}

/**
 * §NUMERISATION-DATES-CHOIX — 0.54.0 : la liste des dates à cocher, partagée par un document joint
 * (§NUMERISATION-DATES) et un courriel déposé (§COURRIEL-DEPOSE).
 */
export function ChoixDates({ dossier, origine, echeances, onFermer, sansBoutons }: { dossier: Dossier; origine: string; echeances: Echeance[]; onFermer: () => void; sansBoutons?: boolean }) {
  const m = useMagasin();
  const [choix, setChoix] = useState<Choix[]>(() => {
    // Les jalons du dossier (date Grist : secondes, minuit UTC), pour ne pas proposer deux fois le même.
    const deja = new Set(m.jalons.filter((j) => j.dossier === dossier.id && j.date !== null).map((j) => `${new Date(j.date! * 1000).toISOString().slice(0, 10)}|${j.titre.toLowerCase()}`));
    const aujourdhui = jourLocalIso(); // §DATE-JOUR-LOCAL : en heure de Paris, pas de Greenwich
    return echeances.map((e) => ({ ...e, garder: e.date >= aujourdhui && !deja.has(`${e.date}|${e.titre.toLowerCase()}`) }));
  });
  const [fait, setFait] = useState(0);

  const creer = async () => {
    const gardes = choix.filter((c) => c.garder && c.titre.trim());
    const quand = Math.floor(Date.now() / 1000);
    const note = (c: Choix) =>
      [c.nature === "période" ? `Jusqu'au ${new Date(`${c.fin}T12:00`).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" })}.` : c.nature === "échéance" ? "Date limite." : c.nature === "début" ? "À partir de cette date." : "", `D'après « ${origine} ».`]
        .filter(Boolean)
        .join(" ");
    await m.ecrireAvecSignal(gardes.map((c) => ["AddRecord", "Jalons", null, { Dossier: dossier.id, Titre: c.titre.trim(), Date: dateSaisieVersGrist(c.date), Note: note(c), CreeLe: quand }]));
    setFait(gardes.length);
  };

  const nb = choix.filter((c) => c.garder).length;
  if (fait > 0)
    return (
      <>
        <p>{fait} jalon{fait > 1 ? "s ajoutés" : " ajouté"} au dossier « {dossier.titre} ».</p>
        {!sansBoutons && (
          <ul className="fr-btns-group fr-btns-group--inline fr-btns-group--right">
            <li><button type="button" className="fr-btn" onClick={onFermer}>Fermer</button></li>
          </ul>
        )}
      </>
    );
  return (
    <>
      <p className="fr-text--sm texte-discret">
        Les dates trouvées dans « {origine} », chacune avec un titre tiré de sa ligne. Cochez celles qui deviennent des jalons, et retouchez les titres si besoin. Les dates passées et celles déjà en jalon sont décochées.
      </p>
      {!choix.length && <p>Aucune date n'a été trouvée.</p>}
      {choix.length > 0 && (
        <>
          <ul className="dates-trouvees">
            {choix.map((c, i) => (
              <li key={i} className={c.garder ? "" : "dates-trouvees--ecartee"}>
                <div className="fr-checkbox-group fr-checkbox-group--sm">
                  <input type="checkbox" id={`date-${i}`} checked={c.garder} onChange={(e) => setChoix(choix.map((x, k) => (k === i ? { ...x, garder: e.target.checked } : x)))} />
                  <label className="fr-label" htmlFor={`date-${i}`}>
                    <span className="dates-trouvees__date">
                      {new Date(`${c.date}T12:00`).toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "long", year: "numeric" })}
                    </span>
                    {c.fin && <span className="fr-hint-text">jusqu'au {new Date(`${c.fin}T12:00`).toLocaleDateString("fr-FR", { day: "numeric", month: "long" })}</span>}
                    {c.nature === "échéance" && <span className="fr-hint-text">date limite</span>}
                    {c.nature === "début" && <span className="fr-hint-text">à partir de cette date</span>}
                  </label>
                </div>
                <input className="fr-input dates-trouvees__titre" aria-label={`Titre du jalon du ${c.date}`} value={c.titre} onChange={(e) => setChoix(choix.map((x, k) => (k === i ? { ...x, titre: e.target.value } : x)))} />
                <span className="dates-trouvees__ligne" title="La ligne d'origine">« {c.ligne} »</span>
              </li>
            ))}
          </ul>
          <ul className="fr-btns-group fr-btns-group--inline fr-btns-group--right">
            {!sansBoutons && <li><button type="button" className="fr-btn fr-btn--secondary" onClick={onFermer}>Annuler</button></li>}
            <li><button type="button" className={`fr-btn${sansBoutons ? " fr-btn--secondary" : ""}`} disabled={!nb} onClick={() => void creer()}>{nb > 1 ? `Créer ${nb} jalons` : nb === 1 ? "Créer 1 jalon" : "Aucun jalon coché"}</button></li>
          </ul>
        </>
      )}
    </>
  );
}
