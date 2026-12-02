import { useState } from "react";
import { Avatar } from "../components/Avatar";
import { useMagasin } from "../donnees/magasin";
import { versListeGrist } from "../donnees/valeurs";
import { Agent, BUREAUX, libelleRole, nomAgent, ROLES } from "../lib/agents";
import { peutGererEquipe } from "../lib/droits";

const LIBELLES_ROLES: Record<string, string> = { Agent: "Agent", "Cheffe de bureau": "Chef ou cheffe de bureau", "Chef de division": "Chef ou cheffe de division" };

/** Gestion de l'équipe (administrateur de l'outil, chef de division) : rôles, bureaux, accès. */
export function Equipe() {
  const m = useMagasin();
  const [erreur, setErreur] = useState("");
  if (!peutGererEquipe(m.moi)) return <p className="etat-vide etat-vide--grand">Cette page est réservée à l'administration de l'outil.</p>;

  const modifier = (a: Agent, avant: Record<string, unknown>, apres: Record<string, unknown>) =>
    m.modifier("Agents", a.id, avant, apres).catch((e) => setErreur(`L'enregistrement a échoué : ${e instanceof Error ? e.message : String(e)}`));

  const agents = [...m.agents].sort((x, y) => Number(y.actif) - Number(x.actif) || nomAgent(x).localeCompare(nomAgent(y), "fr"));

  return (
    <>
      <h1 className="titre-page fr-mb-1w">Gérer l'équipe</h1>
      <p className="texte-intro texte-discret">
        Rôles, bureaux de rattachement et accès. Une personne qui quitte la division est désactivée, jamais supprimée : ses dossiers et
        l'historique restent justes.
      </p>
      {erreur && <div className="fr-alert fr-alert--error fr-alert--sm fr-mb-2w"><p>{erreur}</p></div>}
      <div className="bloc bloc--tableau">
        <table className="tableau-equipe">
          <thead>
            <tr>
              <th scope="col">Personne</th>
              <th scope="col">Rôle</th>
              <th scope="col">Bureaux</th>
              <th scope="col">Administration</th>
              <th scope="col">Active</th>
            </tr>
          </thead>
          <tbody>
            {agents.map((a) => (
              <tr key={a.id} className={a.actif ? "" : "ligne--inactive"}>
                <td>
                  <span className="carte-personne__tete">
                    <Avatar nom={nomAgent(a)} email={a.email} taille="sm" />
                    <span>
                      <strong>{nomAgent(a)}</strong>
                      <br />
                      <span className="texte-discret fr-text--sm">{a.email}</span>
                    </span>
                  </span>
                </td>
                <td>
                  <select className="fr-select fr-select--sm" aria-label={`Rôle de ${nomAgent(a)}`} value={a.role} onChange={(e) => void modifier(a, { Role: a.role }, { Role: e.target.value })}>
                    {Array.from(new Set([a.role, ...ROLES])).filter(Boolean).map((r) => (
                      <option key={r} value={r}>{LIBELLES_ROLES[r] ?? r}</option>
                    ))}
                  </select>
                  <span className="texte-discret fr-text--xs">Affiché : {libelleRole(a)}</span>
                </td>
                <td>
                  <span className="cases">
                    {BUREAUX.map((b) => {
                      const coche = a.bureaux.includes(b);
                      const suivants = coche ? a.bureaux.filter((x) => x !== b) : [...a.bureaux, b];
                      return (
                        <label key={b} className="case">
                          <input type="checkbox" checked={coche} onChange={() => void modifier(a, { Bureau: versListeGrist(a.bureaux) }, { Bureau: versListeGrist(suivants) })} /> {b}
                        </label>
                      );
                    })}
                  </span>
                </td>
                <td>
                  <label className="case">
                    <input type="checkbox" checked={a.administrateur} onChange={() => void modifier(a, { Administrateur: a.administrateur }, { Administrateur: !a.administrateur })} /> Administrateur de l'outil
                  </label>
                </td>
                <td>
                  <label className="case">
                    <input
                      type="checkbox"
                      checked={a.actif}
                      disabled={a.id === m.moi!.id}
                      onChange={() => void modifier(a, { Actif: a.actif }, { Actif: !a.actif })}
                    />{" "}
                    {a.actif ? "Active" : "Désactivée"}
                  </label>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
