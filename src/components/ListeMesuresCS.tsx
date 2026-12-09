/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §LISTE-MESURES-FENETRE — Version 0.40.0 : la fenêtre « Liste des mesures » (§LISTE-MESURES).
 *
 * La liste se lit à l'écran comme sur la page du document de séance (thème clair, largeur A4) ; trois
 * gestes la font sortir de l'outil : le classeur Excel, la copie pour un tableur, le PDF.
 */
import { useMemo, useRef, useState } from "react";
import { useMagasin } from "../donnees/magasin";
import { bilanMesures, feuillesMesures, LigneMesure, lignesMesures, texteMesure, tsvMesures } from "../lib/listeMesures";
import type { LigneProj } from "../lib/projections";
import { classeur, telecharger } from "../technique/xlsx";
import { Fenetre } from "./Fenetre";
import { EnTete } from "./FicheCS";

const nf = (n: number | null, d = 0) => (n === null ? "—" : n.toLocaleString("fr-FR", { maximumFractionDigits: d }));

export function FenetreListeMesures({ lignes, cible, reserve, mention, ensemble, prevision, onFermer }: {
  /** Les lignes projetées de l'ensemble (mesures comprises). */
  lignes: LigneProj[];
  cible: number;
  reserve: number;
  mention: string;
  /** « Eure-et-Loir », ou ce que montrent les filtres. */
  ensemble: string;
  prevision: (l: LigneProj) => number | null;
  onFermer: () => void;
}) {
  const m = useMagasin();
  const [signalees, setSignalees] = useState(false);
  const [etat, setEtat] = useState("");
  const feuille = useRef<HTMLDivElement>(null);
  const liste = useMemo(() => lignesMesures(lignes, prevision, signalees), [lignes, prevision, signalees]);
  const b = bilanMesures(liste);
  const solde = b.ouvertures - b.fermetures + reserve;
  const parCirco = useMemo(() => {
    const r = new Map<string, LigneMesure[]>();
    for (const x of liste) r.set(x.circonscription, [...(r.get(x.circonscription) ?? []), x]);
    return [...r];
  }, [liste]);
  const titre = `Mesures de carte scolaire — rentrée ${cible}`;
  const nomFichier = `Mesures de carte scolaire - ${ensemble.replace(/[\\/:*?"<>|]+/g, " ")} - rentrée ${cible}`;
  const dire = (t: string) => {
    setEtat(t);
    window.setTimeout(() => setEtat(""), 5000);
  };

  const excel = () => {
    telecharger(classeur(feuillesMesures(liste, { rentree: cible, reserve, mention, ensemble })), `${nomFichier}.xlsx`);
    dire("Classeur enregistré.");
  };
  const copier = async () => {
    try {
      await navigator.clipboard.writeText(tsvMesures(liste));
      dire("Liste copiée : collez-la dans un tableur.");
    } catch {
      dire("La copie n'est pas permise ici : utilisez plutôt le classeur Excel.");
    }
  };
  const pdf = async () => {
    if (!feuille.current) return;
    dire("Préparation du PDF…");
    try {
      const { exporterPdf } = await import("../lib/exportPdf");
      const octets = await exporterPdf(feuille.current, { titre, auteur: m.session.nom || m.session.email, sujet: "Carte scolaire" });
      telecharger(octets, `${nomFichier}.pdf`, "application/pdf");
      dire("PDF enregistré.");
    } catch (x) {
      dire(`Le PDF n'a pas pu être fait : ${x instanceof Error ? x.message : String(x)}.`);
    }
  };

  return (
    <Fenetre titre="Liste des mesures" onFermer={onFermer} large>
      <div className="lm-barre">
        <div className="fr-toggle fr-toggle--label-left">
          <input type="checkbox" className="fr-toggle__input" id="lm-signalees" checked={signalees} onChange={(e) => setSignalees(e.target.checked)} />
          <label className="fr-toggle__label" htmlFor="lm-signalees">Ajouter les écoles à un seuil sans mesure</label>
        </div>
        <span className="lm-barre__espace" aria-live="polite">{etat}</span>
        <button type="button" className="fr-btn fr-btn--sm fr-btn--secondary fr-btn--icon-left fr-icon-clipboard-line" disabled={!liste.length} onClick={() => void copier()}>Copier</button>
        <button type="button" className="fr-btn fr-btn--sm fr-btn--secondary fr-btn--icon-left fr-icon-table-line" disabled={!liste.length} onClick={excel}>Excel</button>
        <button type="button" className="fr-btn fr-btn--sm fr-btn--icon-left fr-icon-file-pdf-line" disabled={!liste.length} onClick={() => void pdf()}>PDF</button>
      </div>
      <div className="fiches-apercu">
        <div className="fiche-cs lm" ref={feuille}>
          <EnTete titre={titre} sousTitre={`${ensemble} · ${b.ecoles} école${b.ecoles > 1 ? "s" : ""} concernée${b.ecoles > 1 ? "s" : ""}`} mention={mention} />
          <section className="fiche-cs__chiffres lm__bilan">
            <div className="fiche-cs__chiffre">
              <span className="fiche-cs__chiffre-titre">Ouvertures</span>
              <span className="fiche-cs__chiffre-valeur">{b.ouvertures}</span>
            </div>
            <div className="fiche-cs__chiffre">
              <span className="fiche-cs__chiffre-titre">Fermetures</span>
              <span className="fiche-cs__chiffre-valeur">{b.fermetures}</span>
            </div>
            {reserve !== 0 && (
              <div className="fiche-cs__chiffre">
                <span className="fiche-cs__chiffre-titre">Ajustement global</span>
                <span className="fiche-cs__chiffre-valeur">{reserve > 0 ? `+${reserve}` : `−${-reserve}`}</span>
              </div>
            )}
            <div className="fiche-cs__chiffre">
              <span className="fiche-cs__chiffre-titre">Solde</span>
              <span className="fiche-cs__chiffre-valeur">{solde > 0 ? `+${solde}` : solde < 0 ? `−${-solde}` : "0"}</span>
            </div>
          </section>
          {!liste.length ? (
            <p className="fiche-cs__legende">Aucune mesure simulée pour l'instant : ouvrez ou fermez des classes dans l'onglet Projections (boutons − et +), ou ajoutez les écoles à un seuil.</p>
          ) : (
            parCirco.map(([circo, xs]) => (
              <section key={circo} className="fiche-cs__bloc">
                <h2 className="fiche-cs__h2">{circo}</h2>
                <table className="fiche-cs__table lm__table">
                  <thead>
                    <tr>
                      <th scope="col">École</th>
                      <th scope="col">Mesure</th>
                      <th scope="col">Élèves {cible}</th>
                      <th scope="col">Classes</th>
                      <th scope="col">E/D</th>
                      <th scope="col">Prévision</th>
                      <th scope="col">Seuil</th>
                    </tr>
                  </thead>
                  <tbody>
                    {xs.map((x) => (
                      <tr key={x.cle} className={x.mesure ? "" : "lm__memoire"}>
                        <th scope="row">
                          <strong>{x.ecole}</strong> <span className="lm__discret">{x.commune} · {x.uai}</span>
                          {x.fragilite && <span className="lm__fragile">Fragilité : {x.fragilite}</span>}
                          {x.structure && <span className="lm__structure">{x.mesure ? "Après la mesure : " : ""}{x.structure}</span>}
                        </th>
                        <td className={`lm__mesure${x.mesure > 0 ? " lm__mesure--plus" : x.mesure < 0 ? " lm__mesure--moins" : ""}`}>{texteMesure(x.mesure)}</td>
                        <td>{nf(x.eleves)}</td>
                        <td>{x.mesure ? `${nf(x.classesAvant)} → ${nf(x.classesApres)}` : nf(x.classesApres)}</td>
                        <td>{x.mesure ? `${nf(x.edAvant, 1)} → ${nf(x.edApres, 1)}` : nf(x.edApres, 1)}</td>
                        <td>{nf(x.prevision)}</td>
                        <td>{x.seuil}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>
            ))
          )}
          <footer className="fiche-cs__pied">
            Élèves projetés : projection de l'onglet Projections (glissement des cohortes){reserve ? ` ; l'ajustement global (${reserve > 0 ? "+" : "−"}${Math.abs(reserve)}) n'est affecté à aucune école` : ""}. E/D : élèves par classe ordinaire, sans ULIS ni UEMA. Structure : répartition réaliste en niveaux voisins selon les réglages de la page.
          </footer>
        </div>
      </div>
    </Fenetre>
  );
}
