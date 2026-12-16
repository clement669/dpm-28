/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §PILOTAGE-PAGE — La tour de contrôle de l'encadrement : une carte par personne, sa charge, ses alertes, ses coups de main.
 */
import { useState } from "react";
import { BoutonAide } from "../components/Aide";
import { Avatar } from "../components/Avatar";
import { CarteDossier } from "../components/CarteDossier";
import { NouveauDossier } from "../components/NouveauDossier";
import { useMagasin } from "../donnees/magasin";
import { libelleRole, nomAgent } from "../lib/agents";
import { aujourdhui } from "../lib/dates";
import { prochaineEcheance } from "../lib/dossiers";
import { bureauxEncadres, personnesEncadrees } from "../lib/droits";
import { FichePersonne, fichePersonne } from "../lib/pilotage";
import { coupsDeMain, texteCoupsDeMain } from "../lib/indicateurs";

function Compteurs({ f }: { f: FichePersonne }) {
  return (
    <div className="compteurs">
      <span className="compteur"><strong>{f.dossiers.length}</strong> dossier{f.dossiers.length > 1 ? "s" : ""}</span>
      <span className="compteur"><strong>{f.tachesOuvertes}</strong> tâche{f.tachesOuvertes > 1 ? "s" : ""}</span>
      {f.enRetard > 0 && <span className="compteur compteur--retard"><strong>{f.enRetard}</strong> en retard</span>}
      {f.cetteSemaine > 0 && <span className="compteur compteur--proche"><strong>{f.cetteSemaine}</strong> cette semaine</span>}
    </div>
  );
}

function Ailleurs({ f }: { f: FichePersonne }) {
  if (f.ailleurs.length === 0) return null;
  return (
    <p className="texte-discret fr-text--sm fr-mb-0">
      Également {f.ailleurs.map((a) => `${a.bureau === "Division" ? "sur des dossiers de la division" : `sur le ${a.bureau}`} : ${a.nombre} dossier${a.nombre > 1 ? "s" : ""}`).join(" ; ")}
    </p>
  );
}

function Entraide({ texte }: { texte: string }) {
  if (!texte) return null;
  return <p className="entraide fr-text--sm fr-mb-0"><span aria-hidden="true">🤝</span> Coups de main : {texte}</p>;
}

/** Tour de contrôle : les personnes encadrées (et soi-même), leur charge et leurs alertes. */
export function Pilotage() {
  const m = useMagasin();
  const jour = aujourdhui();
  const moi = m.moi!;
  const personnes = personnesEncadrees(moi, m.agents);
  // §PILOTAGE-RESERVE — 0.87.0 : l'état vide de la charte (icône, une phrase, une sortie), au lieu d'une ligne seule.
  if (personnes.length === 0)
    return (
      <section className="bloc etat-vide-illustre fr-mt-4w">
        <span className="etat-vide-illustre__icone fr-icon-team-line" aria-hidden="true" />
        <p className="fr-mb-1w"><strong>Cette page sert à l'encadrement.</strong></p>
        <p className="texte-discret fr-mb-2w">Elle montre, pour chaque personne encadrée, ses dossiers et ses coups de main. Vos propres dossiers sont dans « Mes dossiers ».</p>
        <a className="fr-btn fr-btn--secondary" href="#/mes-dossiers">Voir mes dossiers</a>
      </section>
    );
  const perimetre = bureauxEncadres(moi).length === 3 ? "Division" : bureauxEncadres(moi).map((b) => `Bureau ${b}`).join(" et ");

  return (
    <>
      <h1 className="titre-page fr-mb-1w">Pilotage · {perimetre} <BoutonAide cible="pilotage" /></h1>
      <p className="texte-intro texte-discret">La charge et les alertes de chaque personne que vous encadrez. Vos propres dossiers restent dans « Mes dossiers ».</p>
      <ul className="cartes-personnes">
        {personnes.map((p) => {
          const f = fichePersonne(p, moi, m.dossiers, m.taches, jour);
          return (
            <li key={p.id}>
              <a className={`carte-personne ${f.enRetard ? "carte-personne--alerte" : ""}`} href={`#/pilotage/${p.id}`}>
                <div className="carte-personne__tete">
                  <Avatar nom={nomAgent(p)} email={p.email} />
                  <div>
                    <span className="carte-personne__nom">{nomAgent(p)}{p.id === moi.id && <span className="badge badge--appui fr-ml-1w">Vous</span>}</span>
                    <span className="texte-discret fr-text--sm">{libelleRole(p)} · {p.bureaux.join(", ")}</span>
                  </div>
                </div>
                <Compteurs f={f} />
                <Ailleurs f={f} />
                <Entraide texte={texteCoupsDeMain(coupsDeMain(p, m.dossiers, m.taches, m.situations, m.notifications, Date.now() / 1000))} />
              </a>
            </li>
          );
        })}
      </ul>
    </>
  );
}

/** Détail d'une personne dans Pilotage : ses dossiers du périmètre, création pour elle. */
export function PilotageAgent({ id }: { id: number }) {
  const m = useMagasin();
  const jour = aujourdhui();
  const moi = m.moi!;
  const [creation, setCreation] = useState(false);
  const p = personnesEncadrees(moi, m.agents).find((a) => a.id === id);
  if (!p) return <p className="etat-vide etat-vide--grand">Cette personne ne fait pas partie de votre périmètre d'encadrement.</p>;
  const f = fichePersonne(p, moi, m.dossiers, m.taches, jour);

  return (
    <>
      <nav className="fr-breadcrumb fr-mt-0 fr-mb-2w" aria-label="Vous êtes ici :">
        <ol className="fr-breadcrumb__list">
          <li><a className="fr-breadcrumb__link" href="#/">Accueil</a></li>
          <li><a className="fr-breadcrumb__link" href="#/pilotage">Pilotage</a></li>
          <li><a className="fr-breadcrumb__link" aria-current="page">{nomAgent(p)}</a></li>
        </ol>
      </nav>
      <div className="entete-page">
        <div className="carte-personne__tete">
          <Avatar nom={nomAgent(p)} email={p.email} taille="lg" />
          <div>
            <h1 className="titre-page">{nomAgent(p)}</h1>
            <span className="texte-discret">{libelleRole(p)} · {p.bureaux.join(", ")}</span>
          </div>
        </div>
        <button className="fr-btn fr-btn--icon-left fr-icon-add-line" onClick={() => setCreation(true)}>
          {p.id === moi.id ? "Nouveau dossier" : `Confier un dossier`}
        </button>
      </div>
      <Compteurs f={f} />
      <Ailleurs f={f} />
      {f.dossiers.length === 0 ? (
        <p className="etat-vide etat-vide--grand">Aucun dossier en cours dans votre périmètre.</p>
      ) : (
        <ul className="cartes-dossiers fr-mt-3w">
          {f.dossiers.map(({ dossier, implication }) => (
            <li key={dossier.id}>
              <CarteDossier dossier={dossier} taches={m.taches} echeance={prochaineEcheance(dossier, m.taches)} jour={jour} implication={implication} responsable={m.agents.find((a) => a.id === dossier.responsable)} />
            </li>
          ))}
        </ul>
      )}
      {creation && <NouveauDossier onFermer={() => setCreation(false)} responsableParDefaut={p.id} />}
    </>
  );
}
