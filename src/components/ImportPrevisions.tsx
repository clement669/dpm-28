/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §PREVISIONS-IMPORT — Version 0.35.2 : la fenêtre d'import des prévisions des directeurs
 * (§PREVISIONS). Le fichier est lu sur le poste, toutes ses feuilles ; un aperçu dit ce qui a été
 * reconnu (colonnes, écoles, lignes non rattachées) ; rien n'est écrit avant la confirmation. Les
 * prévisions déjà enregistrées pour les mêmes écoles et la même rentrée sont remplacées, dans la
 * même écriture que l'ajout.
 */
import { useMemo, useState } from "react";
import { useMagasin } from "../donnees/magasin";
import { EcoleCS } from "../lib/carteScolaire";
import { COLONNES_PREVISIONS, FeuillePrevisions, lireFeuillePrevisions, LignePrevision, Prevision, versLigneGrist } from "../lib/previsions";
import { lireClasseurBrut } from "../technique/importConges";
import { lireCsv } from "../lib/naissances";
import { Fenetre } from "./Fenetre";

const LIBELLES: Record<string, string> = Object.fromEntries(COLONNES_PREVISIONS.map((c) => [c.cle, c.colonne || (c.cle === "nom" ? "Nom" : "Commune")]));

export function ImportPrevisions({ ecoles, existantes, rentreeParDefaut, onFait, onFermer }: { ecoles: EcoleCS[]; existantes: Prevision[]; rentreeParDefaut: number; onFait: () => void; onFermer: () => void }) {
  const m = useMagasin();
  const [fichier, setFichier] = useState("");
  const [feuilles, setFeuilles] = useState<(FeuillePrevisions & { nom: string })[]>([]);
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
      const connues = ecoles.map((e) => ({ uai: e.uai, nom: e.nom, commune: e.commune }));
      // 0.42.0 : un CSV (l'extraction d'ONDE, par exemple) se lit comme une feuille.
      const feuillesBrutes = /\.(csv|txt)$/i.test(f.name) ? [{ nom: f.name, lignes: lireCsv(decoderTexte(octets)) }] : lireClasseurBrut(octets);
      const lues = feuillesBrutes
        .map((x) => ({ nom: x.nom, ...lireFeuillePrevisions(x.lignes, connues, x.nom) }))
        .filter((x): x is FeuillePrevisions & { nom: string } => Array.isArray(x.lignes));
      if (!lues.some((x) => x.lignes.length)) {
        setErreur(
          lues.length
            ? `Aucune école n'a pu être reconnue (${lues.flatMap((x) => x.orphelines).slice(0, 3).join(" ; ")}…). Ajoutez une colonne « UAI » au tableau, ou vérifiez le nom des écoles.`
            : "Je ne trouve pas de tableau d'effectifs dans ce fichier : il faut une ligne d'intitulés avec des niveaux (CP, CE1…) ou un total, et une colonne pour l'école (UAI ou nom).",
        );
        return;
      }
      setFeuilles(lues);
      const r = lues.map((x) => x.rentree).find((x) => x !== null);
      setRentree(String(r ?? rentreeParDefaut));
    } catch {
      setErreur("Ce fichier n'a pas pu être lu. Il faut un classeur Excel (.xlsx ou .xlsm) ou un fichier .csv (l'extraction d'ONDE, par exemple).");
    }
  };

  // Toutes les feuilles réunies (un tableau par circonscription, par exemple) ; une école vue deux fois garde sa première ligne.
  const lignes = useMemo(() => {
    const vues = new Set<string>();
    const r: LignePrevision[] = [];
    for (const f of feuilles) for (const l of f.lignes) if (!vues.has(l.uai)) (vues.add(l.uai), r.push(l));
    return r;
  }, [feuilles]);
  const an = Number(rentree);
  const anValide = Number.isInteger(an) && an >= 2000 && an <= 2100;
  const bilan = useMemo(() => {
    const connues = new Set(ecoles.map((e) => e.uai));
    return {
      inconnues: lignes.filter((l) => !connues.has(l.uai)),
      reconnues: [...new Set(feuilles.flatMap((f) => f.reconnues))],
      ignorees: [...new Set(feuilles.flatMap((f) => f.ignorees))],
      orphelines: feuilles.flatMap((f) => f.orphelines),
      eleves: lignes.reduce((s, l) => s + l.total, 0),
      onde: feuilles.find((f) => f.format === "onde"),
      remplacees: existantes.filter((p) => p.rentree === an && lignes.some((l) => l.uai === p.uai)),
    };
  }, [feuilles, lignes, ecoles, existantes, an]);

  const importer = async () => {
    if (!lignes.length || !anValide) return;
    setEnvoi(true);
    setErreur("");
    try {
      const quand = Math.floor(Date.now() / 1000);
      for (let i = 0; i < lignes.length; i += 100) {
        const paquet = lignes.slice(i, i + 100);
        const retrait = i === 0 && bilan.remplacees.length ? [["BulkRemoveRecord", "Previsions", bilan.remplacees.map((p) => p.id)]] : [];
        const valeurs = paquet.map((l) => ({ ...versLigneGrist(l, an), Source: fichier, ImporteLe: quand, ImportePar: m.session.email }));
        const colonnes: Record<string, unknown[]> = {};
        for (const k of Object.keys(valeurs[0])) colonnes[k] = valeurs.map((v) => v[k as keyof typeof v] ?? null);
        await m.ecrireAvecSignal([...retrait, ["BulkAddRecord", "Previsions", paquet.map(() => null), colonnes]] as never);
      }
      setFait(`Prévisions de la rentrée ${an} enregistrées pour ${lignes.length} école${lignes.length > 1 ? "s" : ""}. Elles apparaissent dans l'onglet Projections dès que vous projetez jusqu'à ${an}.`);
      setFeuilles([]);
      onFait();
    } catch (x) {
      setErreur(x instanceof Error ? x.message : "L'import n'a pas abouti. Réessayez dans un instant.");
    } finally {
      setEnvoi(false);
    }
  };

  const pl = (n: number, mot: string) => `${n} ${mot}${n > 1 ? "s" : ""}`;
  return (
    <Fenetre titre="Importer les prévisions des directeurs" onFermer={onFermer} large>
      <p className="fr-text--sm">
        Choisissez l'<strong>extraction des prévisions d'ONDE</strong> (« Consultation des prévisions au niveau départemental », .csv, telle quelle) ou votre <strong>tableau Excel des prévisions</strong> : une ligne par école, avec son UAI ou son nom, et ses effectifs prévus par niveau ou au total. Les colonnes sont reconnues par leur intitulé, même rédigé librement (« Prév. CP 2027 », « Nombre de classes »…) ; toutes les feuilles du fichier sont lues.
        Rien n'est enregistré avant votre confirmation.
      </p>
      <div className="fr-upload-group fr-mb-2w">
        <label className="fr-label" htmlFor="import-previsions">Fichier des prévisions<span className="fr-hint-text">.csv (extraction ONDE), .xlsx ou .xlsm (un fichier .xls est à enregistrer d'abord au format .xlsx)</span></label>
        <input className="fr-upload" type="file" id="import-previsions" accept=".csv,.txt,.xlsx,.xlsm,.xls" onChange={(e) => {
          void lire(e.target.files?.[0]);
          e.target.value = "";
        }} />
      </div>
      {erreur && <p className="fr-error-text" role="alert">{erreur}</p>}
      {fait && <p className="fr-text--sm texte-succes" role="status"><span className="fr-icon-check-line fr-icon--sm" aria-hidden="true" /> {fait}</p>}
      {lignes.length > 0 && (
        <div className="import-annuaire__bilan">
          <div className={`fr-input-group fr-mb-2w cs-reglages__court${rentree && !anValide ? " fr-input-group--error" : ""}`}>
            <label className="fr-label" htmlFor="import-previsions-rentree">Rentrée prévue<span className="fr-hint-text">L'année de la rentrée, par exemple 2027 pour 2027-2028</span></label>
            <input className="fr-input" id="import-previsions-rentree" inputMode="numeric" value={rentree} onChange={(e) => setRentree(e.target.value.trim())} />
          </div>
          <p className="fr-mb-1w">
            {fichier}{feuilles.length > 1 ? ` (${feuilles.filter((f) => f.lignes.length).length} feuilles)` : ""} : <strong>{pl(lignes.length, "école")}</strong>, {bilan.eleves.toLocaleString("fr-FR")} élèves prévus.
          </p>
          <ul className="fr-text--sm">
            {bilan.onde ? (
              <>
                <li>Extraction ONDE reconnue : élèves hors ULIS par niveau, ULIS, dispositifs (UEMA, UEEA…) et total ; rentrée {bilan.onde.rentree ?? "à préciser"} (l'année qui suit la période de traitement).</li>
                {bilan.onde.validations && (
                  <li>
                    Validées par le directeur : {bilan.onde.validations.directeur} sur {bilan.onde.validations.ecoles} ; par l'IEN : {bilan.onde.validations.ien} ; par le DASEN : {bilan.onde.validations.dasen}.
                  </li>
                )}
                {(bilan.onde.nonSaisies?.length ?? 0) > 0 && <li className="texte-discret">{pl(bilan.onde.nonSaisies!.length, "école")} sans prévision saisie dans ONDE, laissée{bilan.onde.nonSaisies!.length > 1 ? "s" : ""} de côté : {bilan.onde.nonSaisies!.slice(0, 4).join(", ")}{bilan.onde.nonSaisies!.length > 4 ? "…" : ""}.</li>}
                {(bilan.onde.alertes?.length ?? 0) > 0 && bilan.onde.alertes!.map((a) => <li key={a} className="texte-erreur">{a}.</li>)}
              </>
            ) : (
              <li>Colonnes reconnues : {bilan.reconnues.map((c) => LIBELLES[c]).join(", ")}.</li>
            )}
            {bilan.ignorees.length > 0 && <li className="texte-discret">Colonnes en double laissées de côté (je retiens celles qui parlent de prévision ou de l'année la plus lointaine) : {bilan.ignorees.slice(0, 8).join(", ")}{bilan.ignorees.length > 8 ? "…" : ""}.</li>}
            {bilan.inconnues.length > 0 && <li>{pl(bilan.inconnues.length, "école")} absente{bilan.inconnues.length > 1 ? "s" : ""} de la carte scolaire (gardée{bilan.inconnues.length > 1 ? "s" : ""} quand même) : {bilan.inconnues.slice(0, 4).map((l) => l.libelle || l.uai).join(", ")}{bilan.inconnues.length > 4 ? "…" : ""}.</li>}
            {bilan.orphelines.length > 0 && <li className="texte-erreur">{pl(bilan.orphelines.length, "ligne")} sans école reconnue, laissée{bilan.orphelines.length > 1 ? "s" : ""} de côté : {bilan.orphelines.slice(0, 5).join(" ; ")}{bilan.orphelines.length > 5 ? "…" : ""}. Ajoutez l'UAI dans le tableau pour les reprendre.</li>}
          </ul>
          {bilan.remplacees.length > 0 && anValide && (
            <div className="fr-alert fr-alert--info fr-alert--sm fr-mb-0"><p>Les prévisions déjà enregistrées pour {pl(bilan.remplacees.length, "école")} et la rentrée {an} seront remplacées par celles de ce fichier.</p></div>
          )}
        </div>
      )}
      <ul className="fr-btns-group fr-btns-group--inline-md fr-btns-group--right fr-mt-2w">
        <li><button type="button" className="fr-btn fr-btn--secondary" onClick={onFermer}>{fait ? "Fermer" : "Annuler"}</button></li>
        {lignes.length > 0 && (
          <li>
            <button type="button" className="fr-btn" disabled={envoi || !anValide} onClick={() => void importer()}>
              {envoi ? "Enregistrement…" : `Importer les prévisions ${anValide ? an : "…"}`}
            </button>
          </li>
        )}
      </ul>
    </Fenetre>
  );
}

/** Un CSV en texte : UTF-8 (avec ou sans marque), sinon Windows-1252 (les exports d'ONDE et d'Excel). */
export function decoderTexte(octets: Uint8Array): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(octets).replace(/^\uFEFF/, "");
  } catch {
    return new TextDecoder("windows-1252").decode(octets);
  }
}
