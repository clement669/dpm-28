/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §SECTEURS-IMPORT-FENETRE — La fenêtre d'import des secteurs de collège : une feuille par rentrée, aperçu, puis écriture.
 *
 * La rentrée déjà importée est remplacée d'un bloc : le retrait de l'ancienne version part avec le
 * premier paquet de lignes, dans la même écriture, pour qu'une coupure ne laisse jamais une rentrée
 * à moitié effacée.
 */
import { useEffect, useMemo, useState } from "react";
import { useMagasin } from "../donnees/magasin";
import { Fiche } from "../lib/annuaire";
import { anneeDeFeuille, cleCollege, horsDepartement, LigneSecteur, lireFichierSecteurs, rapprocherCollege, rapprocherCommune } from "../lib/secteurs";
import { actualiserCommunes, chargerAnciennesCommunes, useCommunes } from "../technique/geo";
import { lireClasseurBrut } from "../technique/importConges";
import { Fenetre } from "./Fenetre";

interface Feuille {
  nom: string;
  annee: string;
  lignes: LigneSecteur[];
}

/**
 * Lot 15 : import des secteurs de collège (fichier « Montants CM2 par secteur de CLG », une
 * feuille par rentrée). Les communes sont reconnues par leur nom (code INSEE), les collèges par
 * l'annuaire (UAI). Le fichier est lu sur le poste ; rien n'est écrit avant la confirmation.
 */
export function ImportSecteurs({ fiches, onFermer }: { fiches: Fiche[]; onFermer: () => void }) {
  const m = useMagasin();
  const { communes } = useCommunes();
  const [anciennes, setAnciennes] = useState<{ nom: string; chefLieu: string }[]>([]);
  const [fichier, setFichier] = useState("");
  const [feuilles, setFeuilles] = useState<Feuille[]>([]);
  const [choix, setChoix] = useState(0);
  const [annee, setAnnee] = useState("");
  const [erreur, setErreur] = useState("");
  const [envoi, setEnvoi] = useState(false);
  const [fait, setFait] = useState("");

  useEffect(() => {
    void actualiserCommunes();
    void chargerAnciennesCommunes().then(setAnciennes);
  }, []);

  const lire = async (f: File | undefined) => {
    setErreur("");
    setFait("");
    setFeuilles([]);
    if (!f) return;
    setFichier(f.name);
    const octets = new Uint8Array(await f.arrayBuffer());
    // Ancien format Excel (97-2003) : signature des fichiers composés OLE.
    if (octets[0] === 0xd0 && octets[1] === 0xcf && octets[2] === 0x11 && octets[3] === 0xe0) {
      setErreur("Ce fichier est au format Excel 97-2003 (.xls). Ouvrez-le dans Excel, puis « Fichier > Enregistrer sous » au format « Classeur Excel (.xlsx) », et choisissez ce nouveau fichier.");
      return;
    }
    try {
      const lues = lireClasseurBrut(octets)
        .map((x) => ({ nom: x.nom, annee: anneeDeFeuille(x.nom), lignes: lireFichierSecteurs(x.lignes)?.lignes ?? [] }))
        .filter((x) => x.lignes.length);
      if (!lues.length) {
        setErreur("Aucune feuille de ce fichier n'a les colonnes « COLLEGES » et « COMMUNES » attendues.");
        return;
      }
      setFeuilles(lues);
      setChoix(0);
      setAnnee(lues[0].annee);
    } catch {
      setErreur("Ce fichier n'a pas pu être lu. Il faut un classeur Excel (.xlsx ou .xlsm).");
    }
  };

  const feuille = feuilles[choix];
  const colleges = useMemo(() => fiches.filter((f) => f.categorie === "college"), [fiches]);
  const bilan = useMemo(() => {
    if (!feuille || !communes.length) return null;
    const uais = new Map<string, string>();
    const lignes = feuille.lignes.map((l) => {
      const cle = cleCollege(l.college);
      if (!uais.has(cle)) uais.set(cle, rapprocherCollege(l.college, colleges));
      return { ...l, uai: uais.get(cle)!, codeCommune: rapprocherCommune(l.commune, communes, anciennes) };
    });
    const libelles = new Map(lignes.map((l) => [cleCollege(l.college), l]));
    const nonReconnus = [...libelles.values()].filter((l) => !l.uai).map((l) => l.college);
    const couvertes = new Set(lignes.filter((l) => l.codeCommune && l.origine === "secteur").map((l) => l.codeCommune));
    const sansCommune = lignes.filter((l) => !l.codeCommune);
    return {
      lignes,
      nbColleges: libelles.size,
      nonReconnus,
      couvertes: couvertes.size,
      manquantes: communes.filter((c) => !couvertes.has(c.code)).map((c) => c.nom),
      horsDep: sansCommune.filter((l) => horsDepartement(l.commune)).length,
      autres: sansCommune.filter((l) => !horsDepartement(l.commune)),
    };
  }, [feuille, communes, anciennes, colleges]);
  const existantes = m.secteurs.filter((s) => s.annee === annee);
  const anneeValide = /^20\d\d$/.test(annee);

  const importer = async () => {
    if (!bilan || !anneeValide) return;
    setEnvoi(true);
    setErreur("");
    try {
      for (let i = 0; i < bilan.lignes.length; i += 150) {
        const paquet = bilan.lignes.slice(i, i + 150);
        // L'ancienne version de la rentrée part avec le premier paquet, dans la même écriture.
        const retrait = i === 0 && existantes.length ? [["BulkRemoveRecord", "Secteurs", existantes.map((s) => s.id)]] : [];
        await m.ecrireAvecSignal([...retrait, [
          "BulkAddRecord", "Secteurs", paquet.map(() => null),
          {
            Annee: paquet.map(() => annee),
            CodeCommune: paquet.map((l) => l.codeCommune),
            Commune: paquet.map((l) => l.commune),
            College: paquet.map((l) => l.college),
            UAI: paquet.map((l) => l.uai),
            Effectif: paquet.map((l) => l.effectif),
            Origine: paquet.map((l) => l.origine),
          },
        ]] as never);
      }
      setFait(`Secteurs de la rentrée ${annee} enregistrés : ${bilan.lignes.length} lignes, ${bilan.nbColleges} collèges. La couche « Secteurs de collège » de la carte les affiche.`);
      setFeuilles([]);
    } catch (x) {
      setErreur(x instanceof Error ? x.message : "L'import n'a pas abouti. Réessayez dans un instant.");
    } finally {
      setEnvoi(false);
    }
  };

  const pluriel = (n: number, mot: string) => `${n} ${mot}${n > 1 ? "s" : ""}`;
  return (
    <Fenetre titre="Importer les secteurs de collège" onFermer={onFermer} large>
      <p className="fr-text--sm">
        Choisissez le fichier <strong>« Montants CM2 par secteur de CLG »</strong> : une feuille par rentrée, avec les colonnes « COLLEGES », « COMMUNES DU SECTEUR » et l'effectif de CM2.
        Le fichier est lu sur votre poste ; rien n'est enregistré avant votre confirmation.
      </p>
      <div className="fr-upload-group fr-mb-2w">
        <label className="fr-label" htmlFor="import-secteurs">Fichier Excel<span className="fr-hint-text">.xlsx ou .xlsm (un fichier .xls est à enregistrer d'abord au format .xlsx)</span></label>
        <input className="fr-upload" type="file" id="import-secteurs" accept=".xlsx,.xlsm,.xls" onChange={(e) => {
          void lire(e.target.files?.[0]);
          // Pour pouvoir choisir de nouveau le même fichier (autre feuille, autre rentrée).
          e.target.value = "";
        }} />
      </div>
      {erreur && <p className="fr-error-text" role="alert">{erreur}</p>}
      {fait && <p className="fr-text--sm texte-succes" role="status"><span className="fr-icon-check-line fr-icon--sm" aria-hidden="true" /> {fait}</p>}
      {feuille && !communes.length && <p className="fr-text--sm texte-discret" role="status">Chargement de la liste officielle des communes…</p>}
      {feuille && bilan && (
        <div className="import-annuaire__bilan">
          <div className="fr-grid-row fr-grid-row--gutters">
            {feuilles.length > 1 && (
              <div className="fr-col-12 fr-col-md-8">
                <div className="fr-select-group fr-mb-0">
                  <label className="fr-label" htmlFor="import-secteurs-feuille">Feuille</label>
                  <select className="fr-select" id="import-secteurs-feuille" value={choix} onChange={(e) => { const i = Number(e.target.value); setChoix(i); setAnnee(feuilles[i].annee); }}>
                    {feuilles.map((f, i) => <option key={f.nom} value={i}>{f.nom}</option>)}
                  </select>
                </div>
              </div>
            )}
            <div className="fr-col-12 fr-col-md-4">
              <div className={`fr-input-group fr-mb-0${annee && !anneeValide ? " fr-input-group--error" : ""}`}>
                <label className="fr-label" htmlFor="import-secteurs-annee">Rentrée<span className="fr-hint-text">Année, par exemple 2026</span></label>
                <input className="fr-input" id="import-secteurs-annee" inputMode="numeric" value={annee} onChange={(e) => setAnnee(e.target.value.trim())} />
              </div>
            </div>
          </div>
          <p className="fr-mt-2w fr-mb-1w">
            Feuille « {feuille.nom} » de {fichier} : <strong>{pluriel(bilan.lignes.length, "ligne")}</strong>, {pluriel(bilan.nbColleges, "collège")}.
          </p>
          <ul className="fr-text--sm">
            <li><strong>{bilan.couvertes}</strong> communes d'Eure-et-Loir rattachées à un collège de secteur{bilan.manquantes.length ? ` ; sans collège : ${bilan.manquantes.slice(0, 6).join(", ")}${bilan.manquantes.length > 6 ? "…" : ""}` : " : toutes"}.</li>
            <li>{pluriel(bilan.nbColleges - bilan.nonReconnus.length, "collège")} reconnu{bilan.nbColleges - bilan.nonReconnus.length > 1 ? "s" : ""} dans l'annuaire{bilan.nonReconnus.length ? ` ; autres (hors département ou nom non reconnu) : ${bilan.nonReconnus.slice(0, 6).join(", ")}${bilan.nonReconnus.length > 6 ? "…" : ""}` : ""}.</li>
            {bilan.horsDep > 0 && <li>{pluriel(bilan.horsDep, "commune")} d'un autre département : {bilan.horsDep > 1 ? "gardées" : "gardée"} pour les totaux, sans place sur la carte.</li>}
            {bilan.autres.length > 0 && (
              <li>
                {bilan.autres.length} ligne{bilan.autres.length > 1 ? "s" : ""} sans commune reconnue, gardée{bilan.autres.length > 1 ? "s" : ""} pour les totaux :{" "}
                {[...new Set(bilan.autres.map((l) => l.commune.slice(0, 40)))].slice(0, 4).map((c) => `« ${c} »`).join(", ")}{bilan.autres.length > 4 ? "…" : ""}
              </li>
            )}
          </ul>
          {existantes.length > 0 && anneeValide && (
            <div className="fr-alert fr-alert--info fr-alert--sm fr-mb-0"><p>Les secteurs déjà enregistrés pour la rentrée {annee} ({pluriel(existantes.length, "ligne")}) seront remplacés par ceux de ce fichier.</p></div>
          )}
        </div>
      )}
      <ul className="fr-btns-group fr-btns-group--inline-md fr-btns-group--right fr-mt-2w">
        <li><button type="button" className="fr-btn fr-btn--secondary" onClick={onFermer}>{fait ? "Fermer" : "Annuler"}</button></li>
        {feuille && bilan && (
          <li>
            <button type="button" className="fr-btn" disabled={envoi || !anneeValide} onClick={() => void importer()}>
              {envoi ? "Enregistrement…" : `Importer la rentrée ${anneeValide ? annee : "…"}`}
            </button>
          </li>
        )}
      </ul>
    </Fenetre>
  );
}
