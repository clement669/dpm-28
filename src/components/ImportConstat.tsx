/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §CONSTAT-IMPORT — Version 0.30.0 : la fenêtre d'import du constat des effectifs (§CONSTAT).
 *
 * Le fichier est lu sur le poste ; un aperçu dit ce qui a été reconnu (rentrée, écoles, écoles
 * retrouvées dans l'annuaire, liens « alimente »), rien n'est écrit avant la confirmation. Une
 * rentrée déjà importée est remplacée d'un bloc : le retrait de l'ancienne version part avec le
 * premier paquet, dans la même écriture, pour qu'une coupure ne laisse jamais une rentrée à moitié
 * effacée (comme pour les secteurs).
 */
import { useMemo, useState } from "react";
import { useMagasin } from "../donnees/magasin";
import { Fiche } from "../lib/annuaire";
import { COLONNES_CONSTAT, FeuilleConstat, lireFeuilleConstat } from "../lib/constat";
import { lireClasseurBrut } from "../technique/importConges";
import { Fenetre } from "./Fenetre";

interface Feuille extends FeuilleConstat {
  nom: string;
}

export function ImportConstat({ fiches, onFermer }: { fiches: Fiche[]; onFermer: () => void }) {
  const m = useMagasin();
  const [fichier, setFichier] = useState("");
  const [feuilles, setFeuilles] = useState<Feuille[]>([]);
  const [choix, setChoix] = useState(0);
  const [rentree, setRentree] = useState("");
  const [erreur, setErreur] = useState("");
  const [envoi, setEnvoi] = useState(false);
  const [fait, setFait] = useState("");

  const lire = async (f: File | undefined) => {
    setErreur("");
    setFait("");
    setFeuilles([]);
    if (!f) return;
    setFichier(f.name);
    const octets = new Uint8Array(await f.arrayBuffer());
    if (octets[0] === 0xd0 && octets[1] === 0xcf && octets[2] === 0x11 && octets[3] === 0xe0) {
      setErreur("Ce fichier est au format Excel 97-2003 (.xls). Ouvrez-le dans Excel, puis « Fichier > Enregistrer sous » au format « Classeur Excel (.xlsx) », et choisissez ce nouveau fichier.");
      return;
    }
    try {
      const lues = lireClasseurBrut(octets)
        .map((x) => ({ nom: x.nom, ...lireFeuilleConstat(x.lignes) }))
        .filter((x): x is Feuille => Array.isArray(x.lignes) && x.lignes.length > 0);
      if (!lues.length) {
        setErreur("Aucune feuille de ce fichier n'a les colonnes « UAI » et « TYPE » d'un constat des effectifs.");
        return;
      }
      // La feuille la plus complète d'abord (la feuille de travail plutôt que celle d'impression).
      lues.sort((a, b) => b.reconnues.length - a.reconnues.length);
      setFeuilles(lues);
      setChoix(0);
      setRentree(lues[0].rentree);
    } catch {
      setErreur("Ce fichier n'a pas pu être lu. Il faut un classeur Excel (.xlsx ou .xlsm).");
    }
  };

  const feuille = feuilles[choix];
  const bilan = useMemo(() => {
    if (!feuille) return null;
    const uais = new Set(fiches.map((f) => f.uai));
    const types = new Map<string, number>();
    for (const l of feuille.lignes) {
      const g = l.type.toUpperCase().startsWith("E.M") ? "maternelles" : l.type.toUpperCase().startsWith("E.E") ? "élémentaires" : "primaires";
      types.set(g, (types.get(g) ?? 0) + 1);
    }
    return {
      dansAnnuaire: feuille.lignes.filter((l) => uais.has(l.uai)).length,
      absentes: feuille.lignes.filter((l) => !uais.has(l.uai)),
      types,
      liens: feuille.lignes.filter((l) => l.alimente).length,
      eleves: feuille.lignes.reduce((s, l) => s + (l.effTotal ?? 0), 0),
      manquantes: COLONNES_CONSTAT.filter((c) => !feuille.reconnues.includes(c.cle)).map((c) => c.colonne),
    };
  }, [feuille, fiches]);
  const rentreeValide = /^20\d\d-20\d\d$/.test(rentree) && Number(rentree.slice(5)) === Number(rentree.slice(0, 4)) + 1;
  const existantes = m.constats.filter((c) => c.rentree === rentree);

  const importer = async () => {
    if (!feuille || !rentreeValide) return;
    setEnvoi(true);
    setErreur("");
    try {
      const quand = Math.floor(Date.now() / 1000);
      for (let i = 0; i < feuille.lignes.length; i += 100) {
        const paquet = feuille.lignes.slice(i, i + 100);
        const retrait = i === 0 && existantes.length ? [["BulkRemoveRecord", "Constats", existantes.map((c) => c.id)]] : [];
        const colonnes: Record<string, unknown[]> = {
          Rentree: paquet.map(() => rentree),
          Source: paquet.map(() => fichier),
          ImporteLe: paquet.map(() => quand),
          ImportePar: paquet.map(() => m.session.email),
        };
        for (const c of COLONNES_CONSTAT) colonnes[c.colonne] = paquet.map((l) => l[c.cle] ?? (c.nombre ? null : ""));
        await m.ecrireAvecSignal([...retrait, ["BulkAddRecord", "Constats", paquet.map(() => null), colonnes]] as never);
      }
      setFait(`Constat de la rentrée ${rentree} enregistré : ${feuille.lignes.length} écoles. Leur fiche de l'annuaire montre désormais leurs effectifs.`);
      setFeuilles([]);
    } catch (x) {
      setErreur(x instanceof Error ? x.message : "L'import n'a pas abouti. Réessayez dans un instant.");
    } finally {
      setEnvoi(false);
    }
  };

  const pluriel = (n: number, mot: string) => `${n} ${mot}${n > 1 ? "s" : ""}`;
  return (
    <Fenetre titre="Importer un constat des effectifs" onFermer={onFermer} large>
      <p className="fr-text--sm">
        Choisissez le fichier du <strong>constat de rentrée des écoles</strong> (par exemple « Constat PUBLIC 2026 diffusion ») : une ligne par école, avec son UAI, ses effectifs par niveau, ses classes, et, si elle est remplie, la colonne « ALIMENTE (UAI) ».
        Le fichier est lu sur votre poste ; rien n'est enregistré avant votre confirmation.
      </p>
      <div className="fr-upload-group fr-mb-2w">
        <label className="fr-label" htmlFor="import-constat">Fichier Excel<span className="fr-hint-text">.xlsx ou .xlsm (un fichier .xls est à enregistrer d'abord au format .xlsx)</span></label>
        <input className="fr-upload" type="file" id="import-constat" accept=".xlsx,.xlsm,.xls" onChange={(e) => {
          void lire(e.target.files?.[0]);
          e.target.value = "";
        }} />
      </div>
      {erreur && <p className="fr-error-text" role="alert">{erreur}</p>}
      {fait && <p className="fr-text--sm texte-succes" role="status"><span className="fr-icon-check-line fr-icon--sm" aria-hidden="true" /> {fait}</p>}
      {feuille && bilan && (
        <div className="import-annuaire__bilan">
          <div className="fr-grid-row fr-grid-row--gutters">
            {feuilles.length > 1 && (
              <div className="fr-col-12 fr-col-md-8">
                <div className="fr-select-group fr-mb-0">
                  <label className="fr-label" htmlFor="import-constat-feuille">Feuille</label>
                  <select className="fr-select" id="import-constat-feuille" value={choix} onChange={(e) => { const i = Number(e.target.value); setChoix(i); setRentree(feuilles[i].rentree || rentree); }}>
                    {feuilles.map((f, i) => <option key={f.nom} value={i}>{f.nom} ({pluriel(f.lignes.length, "école")})</option>)}
                  </select>
                </div>
              </div>
            )}
            <div className="fr-col-12 fr-col-md-4">
              <div className={`fr-input-group fr-mb-0${rentree && !rentreeValide ? " fr-input-group--error" : ""}`}>
                <label className="fr-label" htmlFor="import-constat-rentree">Rentrée<span className="fr-hint-text">Par exemple 2026-2027</span></label>
                <input className="fr-input" id="import-constat-rentree" value={rentree} onChange={(e) => setRentree(e.target.value.trim())} />
              </div>
            </div>
          </div>
          <p className="fr-mt-2w fr-mb-1w">
            Feuille « {feuille.nom} » de {fichier} : <strong>{pluriel(feuille.lignes.length, "école")}</strong> ({[...bilan.types].map(([g, n]) => `${n} ${g}`).join(", ")}), {bilan.eleves.toLocaleString("fr-FR")} élèves.
          </p>
          <ul className="fr-text--sm">
            <li><strong>{bilan.dansAnnuaire}</strong> école{bilan.dansAnnuaire > 1 ? "s" : ""} retrouvée{bilan.dansAnnuaire > 1 ? "s" : ""} dans l'annuaire par leur UAI{bilan.absentes.length ? ` ; ${bilan.absentes.length} absente${bilan.absentes.length > 1 ? "s" : ""} de l'annuaire (gardée${bilan.absentes.length > 1 ? "s" : ""} quand même) : ${bilan.absentes.slice(0, 4).map((l) => `${l.nom} (${l.uai})`).join(", ")}${bilan.absentes.length > 4 ? "…" : ""}` : " : toutes"}.</li>
            <li>{bilan.liens ? <><strong>{bilan.liens}</strong> école{bilan.liens > 1 ? "s" : ""} avec l'école qu'elle{bilan.liens > 1 ? "s" : ""} alimente{bilan.liens > 1 ? "nt" : ""} (colonne « ALIMENTE (UAI) »).</> : "Pas de colonne « ALIMENTE (UAI) » remplie : les liens entre écoles ne seront pas montrés."}</li>
            {bilan.manquantes.length > 0 && <li className="texte-discret">Colonnes absentes du fichier, laissées vides : {bilan.manquantes.join(", ")}.</li>}
            {feuille.ignorees.length > 0 && <li className="texte-discret">Colonnes du fichier non reprises : {feuille.ignorees.join(", ")}.</li>}
          </ul>
          {existantes.length > 0 && rentreeValide && (
            <div className="fr-alert fr-alert--info fr-alert--sm fr-mb-0"><p>Le constat déjà enregistré pour la rentrée {rentree} ({pluriel(existantes.length, "école")}) sera remplacé par celui de ce fichier.</p></div>
          )}
        </div>
      )}
      <ul className="fr-btns-group fr-btns-group--inline-md fr-btns-group--right fr-mt-2w">
        <li><button type="button" className="fr-btn fr-btn--secondary" onClick={onFermer}>{fait ? "Fermer" : "Annuler"}</button></li>
        {feuille && (
          <li>
            <button type="button" className="fr-btn" disabled={envoi || !rentreeValide} onClick={() => void importer()}>
              {envoi ? "Enregistrement…" : `Importer la rentrée ${rentreeValide ? rentree : "…"}`}
            </button>
          </li>
        )}
      </ul>
    </Fenetre>
  );
}
