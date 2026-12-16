/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §EQUIPE-PAGE — Gérer l'équipe : rôles, bureaux, administration, activation, horaires de la division.
 */
import { ARRIVEE_PAR_DEFAUT } from "../hooks/useStatut";
import { useState } from "react";
import { BoutonAide } from "../components/Aide";
import { Avatar } from "../components/Avatar";
import { useMagasin } from "../donnees/magasin";
import { versListeGrist } from "../donnees/valeurs";
import { Agent, BUREAUX, libelleRole, lirePoste, nomAgent, ROLES } from "../lib/agents";
import { ChampTexte } from "../components/ChampTexte";
import { peutGererEquipe } from "../lib/droits";
import { ecrireHeure, HORAIRES_PAR_DEFAUT, lireHeure } from "../lib/moments";
import { ChoixMarque, useMarque } from "../components/Marque";
import { CLE_MARQUE, ecrireMarque, Marque } from "../lib/marque";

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
      <h1 className="titre-page fr-mb-1w">Gérer l'équipe <BoutonAide cible="equipe" /></h1>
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
              <th scope="col">Poste</th>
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
                      <span className="texte-discret fr-text--sm tableau-equipe__courriel">{a.email}</span>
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
                  <ChampTexte
                    valeur={a.poste}
                    libelle={`Poste de ${nomAgent(a)}`}
                    placeholder="—"
                    onEnregistrer={(v) => {
                      const p = lirePoste(v);
                      if (p === null) return setErreur(`Le poste de ${nomAgent(a)} doit compter de trois à six chiffres.`);
                      void modifier(a, { Poste: a.poste }, { Poste: p });
                    }}
                  />
                </td>
                <td>
                  {/* 0.83.1 : les deux cases dans une rangée .cases, espacées, qui passe à la ligne s'il le faut. */}
                  <span className="cases">
                    <label className="case">
                      <input type="checkbox" checked={a.administrateur} onChange={() => void modifier(a, { Administrateur: a.administrateur }, { Administrateur: !a.administrateur })} /> Administrateur de l'outil
                    </label>
                    <label className="case">
                      <input type="checkbox" checked={!a.horsOrganigramme} onChange={() => void modifier(a, { HorsOrganigramme: a.horsOrganigramme }, { HorsOrganigramme: !a.horsOrganigramme })} /> Dans l'organigramme
                    </label>
                  </span>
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
      <HorairesDivision />
      <MarqueOutil />
    </>
  );
}

/**
 * Horaires de la division : l'outil en tient compte pour ses messages (« Bientôt le week-end ! »
 * le vendredi à partir de 16 h, jamais « Bon week-end » avant l'heure de sortie) et, depuis la 0.88.0,
 * pour le statut automatique (« Pas joignable » en dehors des horaires).
 */
function HorairesDivision() {
  const m = useMagasin();
  const [ok, setOk] = useState("");
  const champs = [
    // 0.88.0 : l'arrivée, pour le statut automatique (§STATUT-AUTO) ; chacun peut avoir les siens dans Mes réglages.
    { cle: "HeureArrivee", libelle: "Heure d'arrivée (statut automatique)", defaut: ARRIVEE_PAR_DEFAUT },
    { cle: "HeureSortie", libelle: "Heure de sortie, du lundi au jeudi", defaut: HORAIRES_PAR_DEFAUT.sortie },
    { cle: "HeureSortieVendredi", libelle: "Heure de sortie, le vendredi", defaut: HORAIRES_PAR_DEFAUT.sortieVendredi },
  ];
  const enregistrer = async (cle: string, v: string) => {
    if (!/^\d{2}:\d{2}$/.test(v)) return;
    await m.configurer(cle, v);
    setOk("Enregistré.");
    window.setTimeout(() => setOk(""), 2000);
  };
  return (
    <section className="bloc fr-mt-3w">
      <h2 className="bloc__titre"><span className="fr-icon-time-line" aria-hidden="true" /> Horaires de la division</h2>
      <p className="fr-text--sm texte-discret">
        Les messages de l'outil s'y adaptent : le vendredi, « Bientôt le week-end ! » à partir de 16 h ; après l'heure de sortie, une invitation à se déconnecter.
      </p>
      <div className="horaires">
        {champs.map((c) => (
          <div className="fr-input-group" key={c.cle}>
            <label className="fr-label" htmlFor={`h-${c.cle}`}>{c.libelle}</label>
            <input
              id={`h-${c.cle}`}
              className="fr-input"
              type="time"
              defaultValue={ecrireHeure(lireHeure(m.configuration[c.cle], c.defaut))}
              onBlur={(e) => void enregistrer(c.cle, e.target.value)}
            />
          </div>
        ))}
      </div>
      {ok && <p className="fr-text--sm texte-succes" role="status">{ok}</p>}
    </section>
  );
}

/** §MARQUE-EQUIPE — 0.84.0 : le nom, le sous-titre et l'icône de l'outil, modifiables après l'installation. */
function MarqueOutil() {
  const m = useMagasin();
  const actuelle = useMarque();
  const [choix, setChoix] = useState<Marque>(actuelle);
  const [etat, setEtat] = useState("");
  const change = ecrireMarque(choix) !== ecrireMarque(actuelle);
  const enregistrer = async () => {
    try {
      await m.configurer(CLE_MARQUE, ecrireMarque(choix));
      setEtat("Enregistré : chacun verra le nouveau nom à sa prochaine ouverture, ou tout de suite s'il a l'outil ouvert.");
    } catch (e) {
      setEtat(`L'enregistrement a échoué : ${e instanceof Error ? e.message : String(e)}`);
    }
  };
  return (
    <section className="bloc fr-mt-3w">
      <h2 className="bloc__titre"><span className="fr-icon-palette-line" aria-hidden="true" /> Nom et icône de l'outil</h2>
      <p className="fr-text--sm texte-discret">Ce que l'équipe voit en haut de chaque page, dans l'onglet et les fenêtres. La mention de l'auteur reste en pied de page.</p>
      <div style={{ maxWidth: "36rem" }}>
        <ChoixMarque valeur={choix} onChange={(c) => { setChoix(c); setEtat(""); }} idPrefixe="equipe-marque" />
      </div>
      <button type="button" className="fr-btn fr-btn--icon-left fr-icon-check-line" disabled={!change || !choix.nom.trim()} onClick={() => void enregistrer()}>
        Enregistrer
      </button>
      {etat && <p className="fr-text--sm fr-mt-1w" role="status">{etat}</p>}
    </section>
  );
}
