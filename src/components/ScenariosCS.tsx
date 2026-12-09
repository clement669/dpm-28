/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §SCENARIOS-PANNEAU — Version 0.40.0 : le tiroir des scénarios de mesures (§SCENARIOS), et leur
 * comparaison côte à côte (§SCENARIOS-COMPARER).
 */
import { useMemo, useState } from "react";
import { useMagasin } from "../donnees/magasin";
import { nomAgent, trouverAgent } from "../lib/agents";
import type { LigneProj, Mesures } from "../lib/projections";
import { bilanScenario, champsScenario, memesMesures, Scenario, uaisDifferentes } from "../lib/scenarios";
import { texteDiagnostic } from "../lib/seuils";
import { Fenetre } from "./Fenetre";
import { PanneauLateral } from "./PanneauLateral";

const sg = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : "0");
const nf = (n: number | null, d = 0) => (n === null ? "—" : n.toLocaleString("fr-FR", { maximumFractionDigits: d }));

/** Le calcul d'un jeu de mesures sur la projection du jour : ses lignes et le total des classes. */
export type CalculScenario = (mesures: Mesures, reserve: number) => { lignes: LigneProj[]; classes: number; ed: number | null };

export function PanneauScenarios({ scenarios, cible, mesures, reserve, manquante, calculer, onCharger, onFait, onFermer }: {
  scenarios: Scenario[];
  cible: number;
  /** Les mesures du moment (personnelles). */
  mesures: Mesures;
  reserve: number;
  /** Le document n'a pas encore la table ScenariosCarteScolaire. */
  manquante: boolean;
  calculer: CalculScenario;
  onCharger: (s: Scenario) => void;
  onFait: () => void;
  onFermer: () => void;
}) {
  const m = useMagasin();
  const [nom, setNom] = useState("");
  const [commentaire, setCommentaire] = useState("");
  const [etat, setEtat] = useState("");
  const [envoi, setEnvoi] = useState(false);
  const [confirmer, setConfirmer] = useState<{ id: number; quoi: "maj" | "suppr" } | null>(null);
  const [choisis, setChoisis] = useState<number[]>([]);
  const [comparer, setComparer] = useState(false);
  const duMoment = useMemo(() => scenarios.filter((s) => s.rentree === cible), [scenarios, cible]);
  const autres = scenarios.filter((s) => s.rentree !== cible);
  const moi = bilanScenario(mesures, reserve);
  const colonnes = useMemo(
    () => [{ cle: "moi", nom: "Vos mesures", mesures, reserve }, ...duMoment.filter((s) => choisis.includes(s.id) || !choisis.length).slice(0, 3).map((s) => ({ cle: String(s.id), nom: s.nom, mesures: s.mesures, reserve: s.reserve }))],
    [mesures, reserve, duMoment, choisis],
  );
  const identique = duMoment.find((s) => memesMesures(s.mesures, s.reserve, mesures, reserve));
  const auteur = (email: string) => {
    const a = trouverAgent(m.agents, email);
    return a ? nomAgent(a) : email;
  };
  const ecrire = async (actions: unknown[], ok: string) => {
    setEnvoi(true);
    setEtat("");
    try {
      await m.ecrireAvecSignal(actions as never);
      setEtat(ok);
      onFait();
      return true;
    } catch {
      setEtat("L'enregistrement a échoué. Réessayez.");
      return false;
    } finally {
      setEnvoi(false);
      setConfirmer(null);
    }
  };
  const creer = async () => {
    const n = nom.trim() || `Scénario du ${new Date().toLocaleDateString("fr-FR")}`;
    if (await ecrire([["AddRecord", "ScenariosCarteScolaire", null, champsScenario({ nom: n, rentree: cible, mesures, reserve, commentaire }, m.session.email, true)]], `Scénario « ${n} » enregistré pour toute l'équipe.`)) {
      setNom("");
      setCommentaire("");
    }
  };
  const resume = (b: ReturnType<typeof bilanScenario>) =>
    `${b.ouvertures} ouverture${b.ouvertures > 1 ? "s" : ""}, ${b.fermetures} fermeture${b.fermetures > 1 ? "s" : ""}, solde ${sg(b.solde)}`;

  return (
    <PanneauLateral titre="Scénarios de mesures" sousTitre="Nommés et partagés avec l'équipe" onFermer={onFermer} large>
      {manquante ? (
        <div className="fr-alert fr-alert--info fr-alert--sm">
          <p>Le document Grist n'a pas encore la table des scénarios : un administrateur la crée d'un clic, avec « Mettre à jour le document » (Paramètres).</p>
        </div>
      ) : (
        <>
          <p className="fr-text--sm">
            Vos mesures simulées restent sur votre poste. Un <strong>scénario</strong> les nomme et les partage : chacun peut le charger, le mettre à jour ou le comparer à d'autres. Il ne retient que les mesures ; comparé, il est recalculé sur la projection du jour.
          </p>
          <div className="sc-moi">
            <span>
              <strong>Vos mesures pour {cible}</strong> : {resume(moi)}
              {identique && <span className="texte-discret"> — ce sont celles de « {identique.nom} »</span>}
            </span>
          </div>
          <div className="fr-input-group fr-mt-2w">
            <label className="fr-label" htmlFor="sc-nom">Nom du scénario<span className="fr-hint-text">Par exemple « Hypothèse basse » ou « Proposition au DASEN »</span></label>
            <input className="fr-input" id="sc-nom" value={nom} maxLength={80} onChange={(e) => setNom(e.target.value)} />
          </div>
          <div className="fr-input-group">
            <label className="fr-label" htmlFor="sc-commentaire">Commentaire<span className="fr-hint-text">Facultatif : ce qui distingue ce scénario</span></label>
            <textarea className="fr-input" id="sc-commentaire" rows={2} maxLength={500} value={commentaire} onChange={(e) => setCommentaire(e.target.value)} />
          </div>
          <button type="button" className="fr-btn fr-btn--icon-left fr-icon-save-line" disabled={envoi || (!moi.ecoles && !reserve)} title={!moi.ecoles && !reserve ? "Simulez d'abord des mesures dans l'onglet Projections" : undefined} onClick={() => void creer()}>
            Enregistrer mes mesures comme scénario
          </button>
          {etat && <p className="fr-text--sm fr-mt-1w" role="status">{etat}</p>}

          <div className="sc-entete fr-mt-4w">
            <h3 className="fr-h6 fr-mb-0">Scénarios de la rentrée {cible}</h3>
            <button type="button" className="fr-btn fr-btn--sm fr-btn--icon-left fr-icon-scales-3-line" disabled={!duMoment.length} onClick={() => setComparer(true)}>
              Comparer{choisis.length ? ` (${choisis.length} + vos mesures)` : ""}
            </button>
          </div>
          {!duMoment.length ? (
            <p className="fr-text--sm texte-discret">Aucun scénario pour cette rentrée.</p>
          ) : (
            <ul className="sc-liste">
              {duMoment.map((s) => {
                const b = bilanScenario(s.mesures, s.reserve);
                const choisi = choisis.includes(s.id);
                return (
                  <li key={s.id} className={choisi ? "sc-liste__choisi" : ""}>
                    <div className="fr-checkbox-group fr-checkbox-group--sm">
                      <input type="checkbox" id={`sc-choix-${s.id}`} checked={choisi} disabled={!choisi && choisis.length >= 3} onChange={() => setChoisis(choisi ? choisis.filter((x) => x !== s.id) : [...choisis, s.id])} />
                      <label className="fr-label" htmlFor={`sc-choix-${s.id}`}>
                        <strong>{s.nom}</strong>
                        <span className="fr-hint-text">
                          {resume(b)}{s.reserve ? ` (ajustement ${sg(s.reserve)})` : ""} · {b.ecoles} école{b.ecoles > 1 ? "s" : ""} · {auteur(s.modifiePar || s.creePar)}, le {new Date(s.modifieLe * 1000).toLocaleDateString("fr-FR")}
                        </span>
                      </label>
                    </div>
                    {s.commentaire && <p className="fr-text--xs sc-liste__commentaire">{s.commentaire}</p>}
                    <div className="sc-liste__actions">
                      <button type="button" className="fr-btn fr-btn--sm fr-btn--secondary" title="Remplacer vos mesures du moment par celles du scénario" onClick={() => {
                        onCharger(s);
                        setEtat(`Mesures de « ${s.nom} » chargées : modifiez-les dans l'onglet Projections.`);
                      }}>
                        Charger
                      </button>
                      {confirmer?.id === s.id ? (
                        <>
                          <span className="fr-text--xs">{confirmer.quoi === "maj" ? "Remplacer ses mesures par les vôtres ?" : "Supprimer pour toute l'équipe ?"}</span>
                          <button type="button" className="fr-btn fr-btn--sm fr-btn--secondary" onClick={() => setConfirmer(null)}>Annuler</button>
                          {confirmer.quoi === "maj" ? (
                            <button type="button" className="fr-btn fr-btn--sm" disabled={envoi} onClick={() => void ecrire([["UpdateRecord", "ScenariosCarteScolaire", s.id, champsScenario({ ...s, mesures, reserve }, m.session.email, false)]], `« ${s.nom} » mis à jour avec vos mesures.`)}>Remplacer</button>
                          ) : (
                            <button type="button" className="fr-btn fr-btn--sm bouton-danger" disabled={envoi} onClick={() => void ecrire([["RemoveRecord", "ScenariosCarteScolaire", s.id]], `« ${s.nom} » supprimé.`).then(() => setChoisis(choisis.filter((x) => x !== s.id)))}>Supprimer</button>
                          )}
                        </>
                      ) : (
                        <>
                          <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary" disabled={!!identique && identique.id === s.id} title="Remplacer les mesures du scénario par vos mesures du moment" onClick={() => setConfirmer({ id: s.id, quoi: "maj" })}>Mettre à jour avec mes mesures</button>
                          <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline fr-icon-delete-line" aria-label={`Supprimer « ${s.nom} »`} title={`Supprimer « ${s.nom} »`} onClick={() => setConfirmer({ id: s.id, quoi: "suppr" })} />
                        </>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
          {autres.length > 0 && <p className="fr-text--xs texte-discret fr-mt-2w">{autres.length} scénario{autres.length > 1 ? "s" : ""} d'autres rentrées : choisissez la rentrée dans « Projeter jusqu'à » pour les voir.</p>}
        </>
      )}
      {comparer && (
        <FenetreComparaison
          cible={cible}
          colonnes={colonnes}
          calculer={calculer}
          onFermer={() => setComparer(false)}
        />
      )}
    </PanneauLateral>
  );
}

/**
 * §SCENARIOS-COMPARER — La comparaison côte à côte : le bilan de chaque jeu de mesures (ouvertures,
 * fermetures, classes, élèves par classe), puis les seules écoles où les jeux diffèrent.
 */
function FenetreComparaison({ cible, colonnes, calculer, onFermer }: {
  cible: number;
  colonnes: { cle: string; nom: string; mesures: Mesures; reserve: number }[];
  calculer: CalculScenario;
  onFermer: () => void;
}) {
  const calculs = useMemo(() => colonnes.map((c) => ({ ...c, ...calculer(c.mesures, c.reserve), bilan: bilanScenario(c.mesures, c.reserve) })), [colonnes, calculer]);
  const differentes = uaisDifferentes(colonnes.map((c) => c.mesures));
  // L'école de chaque UAI, avec sa ligne dans chaque calcul (l'UAI porteuse d'un RPI compris).
  const ligneDe = (lignes: LigneProj[], uai: string) => lignes.find((l) => l.porteur === uai || l.ecoles.some((e) => e.uai === uai));
  return (
    <Fenetre titre={`Comparer les scénarios — rentrée ${cible}`} onFermer={onFermer} large>
      <div className="sc-defile">
        <table className="pj-taux sc-comparaison">
          <thead>
            <tr>
              <th scope="col" />
              {calculs.map((c) => <th key={c.cle} scope="col">{c.nom}</th>)}
            </tr>
          </thead>
          <tbody>
            <tr><th scope="row">Ouvertures</th>{calculs.map((c) => <td key={c.cle} className="cs-nombre">{c.bilan.ouvertures}</td>)}</tr>
            <tr><th scope="row">Fermetures</th>{calculs.map((c) => <td key={c.cle} className="cs-nombre">{c.bilan.fermetures}</td>)}</tr>
            <tr><th scope="row">Ajustement global</th>{calculs.map((c) => <td key={c.cle} className="cs-nombre">{sg(c.reserve)}</td>)}</tr>
            <tr className="sc-comparaison__fort"><th scope="row">Solde</th>{calculs.map((c) => <td key={c.cle} className="cs-nombre">{sg(c.bilan.solde)}</td>)}</tr>
            <tr className="sc-comparaison__fort"><th scope="row">Classes en {cible}</th>{calculs.map((c) => <td key={c.cle} className="cs-nombre">{nf(c.classes)}</td>)}</tr>
            <tr><th scope="row">Élèves par classe</th>{calculs.map((c) => <td key={c.cle} className="cs-nombre">{nf(c.ed, 1)}</td>)}</tr>
            <tr><th scope="row">Écoles encore à un seuil</th>{calculs.map((c) => <td key={c.cle} className="cs-nombre">{c.lignes.filter((l) => l.diag && (l.diag.signal === "ouverture" || l.diag.signal === "fermeture")).length}</td>)}</tr>
          </tbody>
        </table>
      </div>
      <h3 className="fr-h6 fr-mt-3w fr-mb-1w">{differentes.length ? `Les ${differentes.length} école${differentes.length > 1 ? "s" : ""} où les scénarios diffèrent` : "Les scénarios ont les mêmes mesures, école par école."}</h3>
      {differentes.length > 0 && (
        <div className="sc-defile">
          <table className="pj-taux sc-comparaison">
            <thead>
              <tr>
                <th scope="col">École</th>
                {calculs.map((c) => <th key={c.cle} scope="col">{c.nom}</th>)}
              </tr>
            </thead>
            <tbody>
              {differentes.map((uai) => {
                const ref = ligneDe(calculs[0].lignes, uai);
                return (
                  <tr key={uai}>
                    <th scope="row">
                      {ref?.nom ?? uai}
                      <span className="cs-tableau__commune">{ref?.commune ?? ""}</span>
                    </th>
                    {calculs.map((c) => {
                      const l = ligneDe(c.lignes, uai);
                      const v = c.mesures[uai] ?? 0;
                      return (
                        <td key={c.cle} className="cs-nombre">
                          <strong className={v > 0 ? "sc-plus" : v < 0 ? "sc-moins" : "texte-discret"}>{v ? sg(v) : "—"}</strong>
                          {l && <span className="sc-detail">{nf(l.divisions)} cl. · {nf(l.ed, 1)}{l.diag ? ` · ${texteDiagnostic(l.diag).court}` : ""}</span>}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <p className="fr-text--xs texte-discret fr-mt-2w">Chaque colonne est recalculée sur la projection du jour et les écoles filtrées : un scénario ancien tient compte des derniers constats et prévisions.</p>
    </Fenetre>
  );
}
