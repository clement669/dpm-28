/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §BOITE-OUTIL-COMPLETER — Version 0.24.1 : un tableau d'établissements (une liste d'UAI reçue, des
 * réponses à une enquête) complété par l'annuaire : nom officiel, commune, courriel,
 * circonscription, direction… Le rapprochement se fait par l'UAI (sûr), sinon par le nom et la
 * commune (§BOITE-ANNUAIRE-RAPPROCHER), signalé « à vérifier ». Une colonne dit, pour chaque ligne,
 * comment elle a été rapprochée : rien n'est inventé en silence.
 */
import { useEffect, useMemo, useState } from "react";
import { CHAMPS_ANNUAIRE, colonneParTitre, colonneUai, indexUai, libellesAnnuaire, rapprocher, valeursAnnuaire } from "../lib/annuaireOutils";
import { ressembleAEntete } from "../lib/listes";
import { sansExtension } from "../technique/tableurs";
import { classeur, lettre } from "../technique/xlsx";
import { AttenteAnnuaire, useAnnuaireOutils } from "./annuaire";
import { Depot, FichierChoisi, ProprietesOutil, Resultat } from "./commun";
import { ApercuTableau, ChoixFeuille, useTableauFichier } from "./tableaux";

const AJOUTS_PAR_DEFAUT = ["nom", "commune", "courriel", "circonscription"];

function Colonne({ id, libelle, valeur, onChange, aide, titres }: { id: string; libelle: string; valeur: number; onChange: (n: number) => void; aide?: string; titres: string[] }) {
  return (
    <div className="fr-select-group">
      <label className="fr-label" htmlFor={id}>{libelle}{aide && <span className="fr-hint-text">{aide}</span>}</label>
      <select id={id} className="fr-select" value={valeur} onChange={(e) => onChange(Number(e.target.value))}>
        <option value={-1}>Aucune</option>
        {titres.map((t, i) => <option key={i} value={i}>{t}</option>)}
      </select>
    </div>
  );
}

export default function CompleterTableau({ fichiers }: ProprietesOutil) {
  const { fiches, chargement } = useAnnuaireOutils();
  const [fichier, setFichier] = useState<File | null>(fichiers[0] ?? null);
  const [feuille, setFeuille] = useState(0);
  const { lu, erreur } = useTableauFichier(fichier);
  const lignes = useMemo(() => lu?.feuilles[feuille]?.lignes ?? [], [lu, feuille]);
  const entete = ressembleAEntete(lignes[0]);
  const largeur = Math.max(0, ...lignes.map((l) => l.length));
  const titres = Array.from({ length: largeur }, (_, i) => (entete ? lignes[0][i] || `Colonne ${lettre(i)}` : `Colonne ${lettre(i)}`));
  const [colUai, setColUai] = useState(-1);
  const [colNom, setColNom] = useState(-1);
  const [colCommune, setColCommune] = useState(-1);
  const [ajouts, setAjouts] = useState<string[]>(AJOUTS_PAR_DEFAUT);

  // Les colonnes devinées à l'ouverture du tableau ; chacune se corrige à la main.
  useEffect(() => {
    if (!lignes.length) return;
    const u = colonneUai(lignes, entete);
    const t = entete ? lignes[0] : [];
    setColUai(u);
    const n = colonneParTitre(t, ["etablissement", "ecole", "nom", "denomination", "appellation", "libelle"], [u]);
    setColNom(n);
    setColCommune(colonneParTitre(t, ["commune", "ville", "localite"], [u, n]));
  }, [lignes]); // eslint-disable-line react-hooks/exhaustive-deps

  const index = useMemo(() => indexUai(fiches), [fiches]);
  const resultat = useMemo(() => {
    if (!lignes.length || (colUai < 0 && colNom < 0)) return null;
    const corps = lignes.slice(entete ? 1 : 0);
    const rap = corps.map((l) => rapprocher(fiches, index, { uai: colUai >= 0 ? l[colUai] : "", nom: colNom >= 0 ? l[colNom] : "", commune: colCommune >= 0 ? l[colCommune] : "" }));
    // Sans UAI lisible sur la ligne, on tente aussi le nom quand la colonne existe.
    const rap2 = rap.map((r, i) => (r.fiche || colNom < 0 || colUai < 0 ? r : rapprocher(fiches, index, { nom: corps[i][colNom], commune: colCommune >= 0 ? corps[i][colCommune] : "" })));
    return { corps, rap: rap2 };
  }, [lignes, entete, fiches, index, colUai, colNom, colCommune]);

  const octets = useMemo(() => {
    if (!resultat) return null;
    const colonnes = [...titres, ...libellesAnnuaire(ajouts), "Rapprochement"];
    return classeur([
      {
        nom: "Complété",
        colonnes,
        lignes: resultat.corps.map((l, i) => {
          const r = resultat.rap[i];
          const base = Array.from({ length: largeur }, (_, k) => l[k] ?? "");
          return [...base, ...(r.fiche ? valeursAnnuaire(r.fiche, ajouts) : ajouts.map(() => "")), r.mode === "uai" ? "Par l'UAI" : r.mode === "nom" ? "Par le nom : à vérifier" : "Introuvable dans l'annuaire"];
        }),
      },
    ]);
  }, [resultat, ajouts]); // eslint-disable-line react-hooks/exhaustive-deps

  if (chargement) return <AttenteAnnuaire />;
  if (!fichier) return <Depot accepte={["tableau"]} onFichiers={(f) => { setFichier(f[0]); setFeuille(0); }} />;
  const n = (mode: string) => resultat?.rap.filter((r) => r.mode === mode).length ?? 0;
  const parNom = resultat ? resultat.rap.map((r, i) => ({ r, l: resultat.corps[i] })).filter((x) => x.r.mode === "nom") : [];
  return (
    <>
      <FichierChoisi fichier={fichier} onChanger={() => setFichier(null)} />
      {erreur && <p className="fr-error-text">{erreur}</p>}
      {lu && (
        <>
          <ChoixFeuille lu={lu} feuille={feuille} onFeuille={setFeuille} id="completer-feuille" />
          <ApercuTableau lignes={lignes} entete={entete} max={3} />
          <div className="outil-reglages">
            <Colonne id="completer-uai" libelle="Colonne des UAI" valeur={colUai} onChange={setColUai} aide="Le plus sûr" titres={titres} />
            <Colonne id="completer-nom" libelle="Colonne des noms" valeur={colNom} onChange={setColNom} aide="Sans UAI : à vérifier" titres={titres} />
            <Colonne id="completer-commune" libelle="Colonne des communes" valeur={colCommune} onChange={setColCommune} aide="Précise le nom" titres={titres} />
          </div>
          <fieldset className="fr-fieldset fr-mt-2w">
            <legend className="fr-fieldset__legend fr-text--regular">Colonnes à ajouter</legend>
            <div className="dedoublonner-colonnes">
              {CHAMPS_ANNUAIRE.map((c) => (
                <div key={c.id} className="fr-checkbox-group fr-checkbox-group--sm">
                  <input type="checkbox" id={`completer-${c.id}`} checked={ajouts.includes(c.id)} onChange={(e) => setAjouts(e.target.checked ? CHAMPS_ANNUAIRE.map((x) => x.id).filter((id) => id === c.id || ajouts.includes(id)) : ajouts.filter((x) => x !== c.id))} />
                  <label className="fr-label" htmlFor={`completer-${c.id}`}>{c.libelle}</label>
                </div>
              ))}
            </div>
          </fieldset>
          {!resultat && <p className="fr-text--sm">Choisissez la colonne des UAI, ou celle des noms d'établissements.</p>}
          {resultat && (
            <>
              <ul className="completer-bilan fr-text--sm">
                <li><span className="fr-icon-checkbox-circle-line fr-icon--sm" aria-hidden="true" /> <strong>{n("uai")}</strong> retrouvée{n("uai") > 1 ? "s" : ""} par l'UAI</li>
                {n("nom") > 0 && <li><span className="fr-icon-question-line fr-icon--sm" aria-hidden="true" /> <strong>{n("nom")}</strong> par le nom, à vérifier</li>}
                {n("") > 0 && <li><span className="fr-icon-close-circle-line fr-icon--sm" aria-hidden="true" /> <strong>{n("")}</strong> introuvable{n("") > 1 ? "s" : ""} (hors Eure-et-Loir, UAI erroné, nom trop vague)</li>}
              </ul>
              {parNom.length > 0 && (
                <ApercuTableau
                  titre="Rapprochées par le nom"
                  max={5}
                  lignes={[["Dans votre tableau", "Dans l'annuaire"], ...parNom.map((x) => [[x.l[colNom], colCommune >= 0 ? x.l[colCommune] : ""].filter(Boolean).join(", "), `${x.r.fiche!.nom} (${x.r.fiche!.commune}, ${x.r.fiche!.uai})`])]}
                />
              )}
              {octets && (
                <Resultat octets={octets} nom={`${sansExtension(fichier.name)} complété.xlsx`} type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet">
                  <p className="fr-text--xs texte-discret fr-mb-0 fr-mt-1v">Vos colonnes d'abord, puis celles de l'annuaire, et une dernière qui dit comment chaque ligne a été retrouvée.</p>
                </Resultat>
              )}
            </>
          )}
        </>
      )}
    </>
  );
}
