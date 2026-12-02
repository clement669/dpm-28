import { useState } from "react";
import { BoutonAide } from "../components/Aide";
import { ChampTexte } from "../components/ChampTexte";
import { Avatar } from "../components/Avatar";
import { useMagasin } from "../donnees/magasin";
import { libelleRole, lireAnniversaire, nomAgent } from "../lib/agents";
import { GENRES } from "../lib/referentiels";
import { peutGererEquipe } from "../lib/droits";

const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];

/** Mon profil : informations modifiables par la personne elle-même. */
export function Profil() {
  const m = useMagasin();
  const moi = m.moi!;
  const an = lireAnniversaire(moi.anniversaire);
  const [jour, setJour] = useState<number | null>(an?.jour ?? null);
  const [mois, setMois] = useState<number | null>(an?.mois ?? null);
  const enregistrer = (avant: Record<string, unknown>, apres: Record<string, unknown>) => void m.modifier("Agents", moi.id, avant, apres);
  /** Enregistré quand le jour et le mois sont choisis tous les deux (ou effacés tous les deux). */
  const changerAnniversaire = (j: number | null, mo: number | null) => {
    setJour(j);
    setMois(mo);
    if ((j === null) !== (mo === null)) return;
    const valeur = j && mo ? `${String(j).padStart(2, "0")}/${String(mo).padStart(2, "0")}` : "";
    if (valeur !== moi.anniversaire) enregistrer({ Anniversaire: moi.anniversaire }, { Anniversaire: valeur });
  };

  return (
    <>
      <div className="entete-page">
        <div className="carte-personne__tete">
          <Avatar nom={nomAgent(moi)} email={moi.email} taille="lg" />
          <div>
            <h1 className="titre-page">Mon profil <BoutonAide cible="reglages#profil" /></h1>
            <span className="texte-discret">{moi.email}</span>
          </div>
        </div>
      </div>

      <section className="bloc">
        <dl className="fiche__infos fr-my-0">
          <div>
            <dt>Prénom</dt>
            <dd><ChampTexte valeur={moi.prenom} libelle="Prénom" obligatoire onEnregistrer={(v) => enregistrer({ Prenom: moi.prenom }, { Prenom: v })} /></dd>
          </div>
          <div>
            <dt>Nom</dt>
            <dd><ChampTexte valeur={moi.nom} libelle="Nom" obligatoire onEnregistrer={(v) => enregistrer({ Nom: moi.nom }, { Nom: v })} /></dd>
          </div>
          <div>
            <dt><label htmlFor="genre">Accord des titres</label></dt>
            <dd>
              <select id="genre" className="fr-select fr-select--sm" value={moi.genre} onChange={(e) => enregistrer({ Genre: moi.genre }, { Genre: e.target.value })}>
                <option value="">Non renseigné</option>
                {GENRES.map((g) => (
                  <option key={g} value={g}>{g}</option>
                ))}
              </select>
              <span className="fr-hint-text">Facultatif. Sert à écrire « Cheffe » ou « Chef ».</span>
            </dd>
          </div>
          <div>
            <dt>Anniversaire</dt>
            <dd>
              <span className="anniversaire">
                <select className="fr-select fr-select--sm" aria-label="Jour" value={jour ?? ""} onChange={(e) => changerAnniversaire(Number(e.target.value) || null, mois)}>
                  <option value="">Jour</option>
                  {Array.from({ length: 31 }, (_, i) => i + 1).map((j) => (
                    <option key={j} value={j}>{j}</option>
                  ))}
                </select>
                <select className="fr-select fr-select--sm" aria-label="Mois" value={mois ?? ""} onChange={(e) => changerAnniversaire(jour, Number(e.target.value) || null)}>
                  <option value="">Mois</option>
                  {MOIS.map((nom, i) => (
                    <option key={nom} value={i + 1}>{nom}</option>
                  ))}
                </select>
              </span>
              <span className="fr-hint-text">Facultatif, sans l'année. Visible de vous seul.</span>
            </dd>
          </div>
          <div>
            <dt>Rôle</dt>
            <dd>{libelleRole(moi)}</dd>
          </div>
          <div>
            <dt>Bureaux</dt>
            <dd>{moi.bureaux.join(", ") || "—"}</dd>
          </div>
        </dl>
        <p className="texte-discret fr-text--sm fr-mt-2w fr-mb-0">
          {peutGererEquipe(moi) ? (
            <>Le rôle et les bureaux se modifient dans <a href="#/equipe">Gérer l'équipe</a>.</>
          ) : (
            "Le rôle et les bureaux sont modifiés par le chef de division ou l'administrateur de l'outil."
          )}
        </p>
      </section>
    </>
  );
}
