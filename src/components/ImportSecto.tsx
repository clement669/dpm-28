/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §SECTO-IMPORT — Version 0.41.1 : l'import des fichiers Secto dans l'onglet Collèges (§SECTO).
 *
 * On choisit un ou plusieurs classeurs Secto ; l'outil compte les élèves de CM2 affectés à chaque
 * collège et rapproche chaque libellé d'un collège publié (à corriger au besoin). Seuls ces nombres
 * sont enregistrés (table AffectationsSecto) : rien des élèves ne quitte le classeur.
 */
import { useState } from "react";
import { useMagasin } from "../donnees/magasin";
import type { College } from "../lib/colleges";
import { AffectationSecto, lireSecto, rapprocherCollege } from "../lib/secto";
import { lireClasseurBrut } from "../technique/importConges";
import { Fenetre } from "./Fenetre";

interface FichierLu {
  nom: string;
  eleves: number;
  feuilles: number;
  libelles: { libelle: string; eleves: number; uai: string }[];
}

const nf = (n: number) => n.toLocaleString("fr-FR");

export function FenetreImportSecto({ colleges, rentreeParDefaut, affectations, manquante, onFait, onFermer }: {
  colleges: College[];
  rentreeParDefaut: number;
  affectations: AffectationSecto[];
  manquante: boolean;
  onFait: () => void;
  onFermer: () => void;
}) {
  const m = useMagasin();
  const [fichiers, setFichiers] = useState<FichierLu[]>([]);
  const [rentree, setRentree] = useState(String(rentreeParDefaut));
  const [etat, setEtat] = useState("");
  const [envoi, setEnvoi] = useState(false);
  const [aSupprimer, setASupprimer] = useState<string | null>(null);
  const publics = colleges.filter((c) => c.secteur !== "Privé").sort((a, b) => a.nom.localeCompare(b.nom, "fr"));
  const an = Number(rentree);
  const anValide = Number.isInteger(an) && an >= 2020 && an <= 2100;

  const lire = async (liste: FileList | null) => {
    setEtat("");
    const lus: FichierLu[] = [];
    for (const f of [...(liste ?? [])]) {
      try {
        const r = lireSecto(lireClasseurBrut(new Uint8Array(await f.arrayBuffer())));
        if (!r.eleves) {
          setEtat(`« ${f.name} » : aucune colonne « CLG AFFECTATION » remplie. Lancez d'abord l'affectation dans Secto.`);
          continue;
        }
        lus.push({
          nom: f.name,
          eleves: r.eleves,
          feuilles: r.feuilles.length,
          libelles: [...r.parCollege].sort((a, b) => b[1] - a[1]).map(([libelle, eleves]) => ({ libelle, eleves, uai: rapprocherCollege(libelle, r.communes.get(libelle), colleges) ?? "" })),
        });
      } catch {
        setEtat(`« ${f.name} » n'a pas pu être lu (un classeur .xlsm ou .xlsx de Secto est attendu).`);
      }
    }
    setFichiers(lus);
  };
  const choisir = (i: number, j: number, uai: string) => setFichiers(fichiers.map((f, k) => (k !== i ? f : { ...f, libelles: f.libelles.map((l, x) => (x === j ? { ...l, uai } : l)) })));

  const enregistrer = async () => {
    if (!anValide) return;
    setEnvoi(true);
    try {
      const maintenant = Math.floor(Date.now() / 1000);
      for (const f of fichiers) {
        const anciennes = affectations.filter((a) => a.fichier === f.nom && a.rentree === an).map((a) => a.id);
        const lignes = f.libelles.filter((l) => l.uai);
        await m.ecrireAvecSignal([
          ...(anciennes.length ? [["BulkRemoveRecord", "AffectationsSecto", anciennes]] : []),
          ["BulkAddRecord", "AffectationsSecto", lignes.map(() => null), {
            Rentree: lignes.map(() => `${an}-${an + 1}`),
            College: lignes.map((l) => l.libelle),
            UAICollege: lignes.map((l) => l.uai),
            Eleves: lignes.map((l) => l.eleves),
            Fichier: lignes.map(() => f.nom),
            ImporteLe: lignes.map(() => maintenant),
            ImportePar: lignes.map(() => m.session.email),
          }],
        ] as never);
      }
      setEtat(`${fichiers.length} fichier${fichiers.length > 1 ? "s" : ""} enregistré${fichiers.length > 1 ? "s" : ""} : les 6e de ${an} en tiennent compte.`);
      setFichiers([]);
      onFait();
    } catch {
      setEtat("L'enregistrement a échoué. Réessayez.");
    } finally {
      setEnvoi(false);
    }
  };
  const supprimer = async (nom: string, r: number) => {
    try {
      await m.ecrireAvecSignal([["BulkRemoveRecord", "AffectationsSecto", affectations.filter((a) => a.fichier === nom && a.rentree === r).map((a) => a.id)]] as never);
      setASupprimer(null);
      onFait();
    } catch {
      setEtat("La suppression a échoué. Réessayez.");
    }
  };
  const importes = [...new Map(affectations.map((a) => [`${a.rentree}|${a.fichier}`, a])).values()].sort((a, b) => b.rentree - a.rentree || a.fichier.localeCompare(b.fichier, "fr"));

  return (
    <Fenetre titre="Les 6e d'après Secto" onFermer={onFermer} large>
      {manquante ? (
        <div className="fr-alert fr-alert--info fr-alert--sm">
          <p>Le document Grist n'a pas encore la table des affectations : un administrateur la crée avec « Mettre à jour le document » (Paramètres).</p>
        </div>
      ) : (
        <>
          <p className="fr-text--sm">
            Choisissez un ou plusieurs <strong>classeurs Secto</strong> une fois l'affectation faite (fichiers de bassin, ou départemental avec sa feuille CM2). L'outil compte les élèves de CM2 affectés à chaque collège : ce sont les 6e attendues à la rentrée suivante, avant les départs vers le privé ou ailleurs (le taux d'arrivée observé de chaque collège s'applique ensuite). <strong>Seuls ces nombres sont enregistrés</strong> : ni nom, ni INE, ni adresse ne quittent le classeur.
          </p>
          <div className="cs-reglages__ligne">
            <div className="fr-upload-group">
              <label className="fr-label" htmlFor="secto-fichiers">Classeurs Secto<span className="fr-hint-text">.xlsm ou .xlsx, plusieurs à la fois si besoin</span></label>
              <input className="fr-upload" type="file" id="secto-fichiers" multiple accept=".xlsm,.xlsx" onChange={(e) => void lire(e.target.files)} />
            </div>
            <div className="fr-input-group">
              <label className="fr-label" htmlFor="secto-rentree">Rentrée des 6e<span className="fr-hint-text">par exemple {rentreeParDefaut}</span></label>
              <input className={`fr-input cs-reglages__court${anValide ? "" : " fr-input--error"}`} id="secto-rentree" inputMode="numeric" value={rentree} onChange={(e) => setRentree(e.target.value.trim())} />
            </div>
          </div>
          {fichiers.map((f, i) => (
            <section key={f.nom} className="secto-fichier">
              <h3 className="fr-h6 fr-mb-1w">{f.nom}</h3>
              <p className="fr-text--sm fr-mb-1w">{nf(f.eleves)} élèves de CM2 affectés, sur {f.feuilles} feuille{f.feuilles > 1 ? "s" : ""}.</p>
              <table className="pj-taux">
                <thead>
                  <tr>
                    <th scope="col">Collège dans Secto</th>
                    <th scope="col">Élèves</th>
                    <th scope="col">Collège retenu</th>
                  </tr>
                </thead>
                <tbody>
                  {f.libelles.map((l, j) => (
                    <tr key={l.libelle}>
                      <th scope="row">{l.libelle}</th>
                      <td className="cs-nombre">{nf(l.eleves)}</td>
                      <td>
                        <select className={`fr-select${l.uai ? "" : " fr-select--error"}`} aria-label={`Collège retenu pour « ${l.libelle} »`} value={l.uai} onChange={(e) => choisir(i, j, e.target.value)}>
                          <option value="">— À choisir (sinon non compté) —</option>
                          {publics.map((c) => (
                            <option key={c.uai} value={c.uai}>{c.nom} ({c.commune})</option>
                          ))}
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          ))}
          {fichiers.length > 0 && (
            <button type="button" className="fr-btn fr-mt-2w" disabled={envoi || !anValide} onClick={() => void enregistrer()}>
              {envoi ? "Enregistrement…" : `Enregistrer pour la rentrée ${rentree}`}
            </button>
          )}
          {etat && <p className="fr-text--sm fr-mt-1w" role="status">{etat}</p>}

          <h3 className="fr-h6 fr-mt-4w fr-mb-1w">Fichiers déjà importés</h3>
          {!importes.length ? (
            <p className="fr-text--sm texte-discret">Aucun pour l'instant.</p>
          ) : (
            <ul className="pj-photos">
              {importes.map((a) => {
                const lignes = affectations.filter((x) => x.fichier === a.fichier && x.rentree === a.rentree);
                const cle = `${a.rentree}|${a.fichier}`;
                return (
                  <li key={cle}>
                    <span className="pj-photos__texte">
                      <strong>{a.fichier}</strong>
                      <span className="fr-text--xs texte-discret" style={{ display: "block" }}>
                        Rentrée {a.rentree} · {nf(lignes.reduce((s, x) => s + x.eleves, 0))} élèves · {lignes.map((x) => `${x.college} ${x.eleves}`).join(", ")} · le {new Date(a.importeLe * 1000).toLocaleDateString("fr-FR")}
                      </span>
                    </span>
                    {aSupprimer === cle ? (
                      <>
                        <button type="button" className="fr-btn fr-btn--sm fr-btn--secondary" onClick={() => setASupprimer(null)}>Garder</button>
                        <button type="button" className="fr-btn fr-btn--sm bouton-danger" onClick={() => void supprimer(a.fichier, a.rentree)}>Supprimer</button>
                      </>
                    ) : (
                      <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline fr-icon-delete-line" aria-label={`Supprimer « ${a.fichier} »`} title={`Supprimer « ${a.fichier} »`} onClick={() => setASupprimer(cle)} />
                    )}
                  </li>
                );
              })}
            </ul>
          )}
          <p className="fr-text--xs texte-discret fr-mt-2w">Importez tous les fichiers de bassin qui concernent un collège : un collège dont une partie du secteur manque serait sous-estimé. Réimporter un fichier du même nom remplace le précédent pour la même rentrée.</p>
        </>
      )}
    </Fenetre>
  );
}
