/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §DEMARRAGE-BIENVENUE — La première visite : la personne complète sa fiche (prénom, nom, rôle, bureaux).
 */
import { FormEvent, useEffect, useState } from "react";
import { Session } from "../grist/session";
import { BUREAUX, decouperNom, ROLES } from "../lib/agents";
import { transport } from "../donnees/transport";
import { versListeGrist } from "../donnees/valeurs";

/** Première visite : la personne complète sa fiche dans la table « Agents ». */
export function Bienvenue({ session, onTermine }: { session: Session; onTermine: () => void }) {
  const propose = decouperNom(session.nom);
  const [occupe, setOccupe] = useState(false);
  const [erreur, setErreur] = useState("");
  /*
   * §DEMARRAGE-PREMIER-ADMIN — Sur un document tout neuf, personne n'est encore administrateur : la
   * première fiche le devient d'office, sans détour par la table Agents de Grist.
   */
  const [premier, setPremier] = useState(false);
  useEffect(() => {
    void transport.lireTable("Agents").then((l) => setPremier(l.length === 0), () => undefined);
  }, []);

  async function enregistrer(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const bureaux = f.getAll("bureaux").map(String);
    if (bureaux.length === 0) return setErreur("Choisissez au moins un bureau.");
    setOccupe(true);
    try {
      const premiere = (await transport.lireTable("Agents")).length === 0;
      await transport.appliquer([
        ["AddRecord", "Agents", null, {
          Email: session.email,
          Prenom: String(f.get("prenom") ?? "").trim(),
          Nom: String(f.get("nom") ?? "").trim(),
          Role: String(f.get("role") ?? "Agent"),
          Bureau: versListeGrist(bureaux),
          Actif: true,
          ...(premiere ? { Administrateur: true } : {}),
        }],
      ]);
      onTermine();
    } catch (err) {
      setErreur(`L'enregistrement a échoué : ${err instanceof Error ? err.message : String(err)}`);
      setOccupe(false);
    }
  }

  return (
    <div className="page page--centree">
      <form className="carte-centrale carte-centrale--large carte-centrale--gauche" onSubmit={(e) => void enregistrer(e)}>
        <h1 className="fr-h4">Bienvenue{propose.prenom ? ` ${propose.prenom}` : ""} !</h1>
        <p>C'est votre première visite. Vérifiez ces quelques informations : elles servent à vous présenter vos dossiers.</p>
        {premier && <p className="fr-text--sm texte-discret">Vous êtes la première personne inscrite dans ce document : vous en serez l'administrateur (vous pourrez confier ce rôle à d'autres dans « Gérer l'équipe »).</p>}
        <div className="formulaire__ligne">
          <div className="fr-input-group">
            <label className="fr-label" htmlFor="prenom">Prénom</label>
            <input className="fr-input" id="prenom" name="prenom" defaultValue={propose.prenom} required />
          </div>
          <div className="fr-input-group">
            <label className="fr-label" htmlFor="nom">Nom</label>
            <input className="fr-input" id="nom" name="nom" defaultValue={propose.nom} required />
          </div>
        </div>
        <div className="fr-select-group">
          <label className="fr-label" htmlFor="role">Rôle</label>
          <select className="fr-select" id="role" name="role" defaultValue="Agent">
            {ROLES.map((r) => (
              <option key={r} value={r}>{r === "Agent" ? "Agent" : r === "Cheffe de bureau" ? "Chef ou cheffe de bureau" : "Chef ou cheffe de division"}</option>
            ))}
          </select>
        </div>
        <fieldset className="fr-fieldset">
          <legend className="fr-fieldset__legend fr-text--regular">Bureau(x) de rattachement</legend>
          {BUREAUX.map((b) => (
            <div className="fr-fieldset__element fr-fieldset__element--inline" key={b}>
              <div className="fr-checkbox-group">
                <input type="checkbox" id={`bureau-${b}`} name="bureaux" value={b} />
                <label className="fr-label" htmlFor={`bureau-${b}`}>{b === "Division" ? "Division (chef de division)" : `Bureau ${b}`}</label>
              </div>
            </div>
          ))}
        </fieldset>
        {erreur && <p className="fr-error-text">{erreur}</p>}
        <button className="fr-btn" type="submit" disabled={occupe}>
          {occupe ? "Enregistrement…" : "C'est parti"}
        </button>
        <p className="texte-discret fr-mt-2w fr-mb-0">Adresse utilisée : {session.email}</p>
      </form>
    </div>
  );
}
