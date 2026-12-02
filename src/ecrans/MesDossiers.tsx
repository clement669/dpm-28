import { FormEvent, useState } from "react";
import { BadgeAvancement, BadgeBureau, BadgeEcheance, BarreProgression } from "../components/Badges";
import { Fenetre } from "../components/Fenetre";
import { useMagasin } from "../donnees/magasin";
import { dateSaisieVersGrist } from "../donnees/valeurs";
import { aujourdhui } from "../lib/dates";
import { dossierClos, mesDossiers, progression } from "../lib/dossiers";
import { bureauxPilotesPossibles } from "../lib/droits";
import { TYPES_DOSSIER } from "../lib/referentiels";
import { aller } from "../navigation";

type Filtre = "ouverts" | "clos" | "tous";

const LIBELLES_IMPLICATION = { responsable: "", contributeur: "En appui", taches: "Tâche confiée" } as const;

export function MesDossiers() {
  const m = useMagasin();
  const jour = aujourdhui();
  const [filtre, setFiltre] = useState<Filtre>("ouverts");
  const [creation, setCreation] = useState(false);
  const tous = mesDossiers(m.dossiers, m.taches, m.moi!.id);
  const ouverts = tous.filter((x) => !dossierClos(x.dossier));
  const clos = tous.filter((x) => dossierClos(x.dossier));
  const affiches = filtre === "ouverts" ? ouverts : filtre === "clos" ? clos : tous;

  return (
    <>
      <div className="entete-page">
        <h1 className="titre-page">Mes dossiers</h1>
        <button className="fr-btn fr-btn--icon-left fr-icon-add-line" onClick={() => setCreation(true)}>
          Nouveau dossier
        </button>
      </div>

      <div className="filtres" role="tablist" aria-label="Filtrer les dossiers">
        {([["ouverts", `En cours (${ouverts.length})`], ["clos", `Terminés (${clos.length})`], ["tous", `Tous (${tous.length})`]] as const).map(([f, libelle]) => (
          <button key={f} role="tab" aria-selected={filtre === f} className="filtres__option" onClick={() => setFiltre(f)}>
            {libelle}
          </button>
        ))}
      </div>

      {affiches.length === 0 ? (
        <div className="etat-vide etat-vide--grand">
          <span className="fr-icon-folder-2-line" aria-hidden="true" />
          <p>{filtre === "clos" ? "Aucun dossier terminé pour l'instant." : "Aucun dossier en cours. Créez le premier avec le bouton « Nouveau dossier »."}</p>
        </div>
      ) : (
        <ul className="cartes-dossiers">
          {affiches.map(({ dossier: d, implication, echeance }) => {
            const p = progression(d.id, m.taches);
            const appui = implication ? LIBELLES_IMPLICATION[implication] : "";
            return (
              <li key={d.id}>
                <a className={`carte-dossier carte-dossier--${d.bureauPilote === "1D" ? "1d" : d.bureauPilote === "2D" ? "2d" : "division"} ${dossierClos(d) ? "carte-dossier--clos" : ""}`} href={`#/dossiers/${d.id}`}>
                  <div className="carte-dossier__haut">
                    <span className="carte-dossier__titre">{d.titre}</span>
                    <BadgeAvancement avancement={d.avancement} />
                  </div>
                  <div className="carte-dossier__badges">
                    <BadgeBureau bureau={d.bureauPilote} />
                    {d.type !== "Ponctuel" && <span className="badge badge--neutre">{d.type}</span>}
                    {appui && <span className="badge badge--appui">{appui}</span>}
                    <BadgeEcheance echeance={echeance} clos={dossierClos(d)} jour={jour} court />
                  </div>
                  <BarreProgression {...p} />
                </a>
              </li>
            );
          })}
        </ul>
      )}

      {creation && <NouveauDossier onFermer={() => setCreation(false)} />}
    </>
  );
}

function NouveauDossier({ onFermer }: { onFermer: () => void }) {
  const m = useMagasin();
  const bureaux = bureauxPilotesPossibles(m.moi);
  const [type, setType] = useState("Ponctuel");
  const [occupe, setOccupe] = useState(false);
  const [erreur, setErreur] = useState("");

  async function creer(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const titre = String(f.get("titre") ?? "").trim();
    if (!titre) return setErreur("Donnez un titre au dossier.");
    setOccupe(true);
    try {
      const id = await m.creer(
        "Dossiers",
        {
          Titre: titre,
          Description: String(f.get("description") ?? "").trim(),
          Type: type,
          BureauPilote: String(f.get("bureau") ?? bureaux[0]),
          Responsable: m.moi!.id,
          Echeance: type === "Permanent" ? null : dateSaisieVersGrist(String(f.get("echeance") ?? "")),
          Avancement: "À faire",
          Archive: false,
        },
        titre,
      );
      onFermer();
      aller({ page: "dossier", id });
    } catch (err) {
      setErreur(`La création a échoué : ${err instanceof Error ? err.message : String(err)}`);
      setOccupe(false);
    }
  }

  return (
    <Fenetre titre="Nouveau dossier" onFermer={onFermer}>
      <form onSubmit={(e) => void creer(e)}>
        <div className="fr-input-group">
          <label className="fr-label" htmlFor="titre">Titre</label>
          <input className="fr-input" id="titre" name="titre" required placeholder="Ex. : Carte scolaire 2027" />
        </div>
        <div className="formulaire__ligne">
          <div className="fr-select-group">
            <label className="fr-label" htmlFor="bureau">
              Bureau pilote
              <span className="fr-hint-text">Il décide qui encadre le dossier</span>
            </label>
            <select className="fr-select" id="bureau" name="bureau" defaultValue={bureaux[0]}>
              {bureaux.map((b) => (
                <option key={b} value={b}>{b === "Division" ? "Division" : `Bureau ${b}`}</option>
              ))}
            </select>
          </div>
          <div className="fr-select-group">
            <label className="fr-label" htmlFor="type">
              Type
              <span className="fr-hint-text">Ponctuel, annuel ou permanent</span>
            </label>
            <select className="fr-select" id="type" value={type} onChange={(e) => setType(e.target.value)}>
              {TYPES_DOSSIER.map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
          </div>
        </div>
        {type !== "Permanent" && (
          <div className="fr-input-group">
            <label className="fr-label" htmlFor="echeance">
              Échéance <span className="fr-hint-text">Facultative</span>
            </label>
            <input className="fr-input" type="date" id="echeance" name="echeance" />
          </div>
        )}
        <div className="fr-input-group">
          <label className="fr-label" htmlFor="description">
            Description <span className="fr-hint-text">Facultative : contexte, commanditaire, liens utiles…</span>
          </label>
          <textarea className="fr-input" id="description" name="description" rows={3} />
        </div>
        {erreur && <p className="fr-error-text">{erreur}</p>}
        <div className="fenetre__actions">
          <button type="button" className="fr-btn fr-btn--secondary" onClick={onFermer}>Annuler</button>
          <button type="submit" className="fr-btn" disabled={occupe}>{occupe ? "Création…" : "Créer le dossier"}</button>
        </div>
      </form>
    </Fenetre>
  );
}
