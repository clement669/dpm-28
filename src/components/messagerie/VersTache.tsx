/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §MESSAGERIE-TACHE — Version 0.28.2 (lot 17c) : un message devient une tâche.
 *
 * « Tu peux relancer la mairie de Lucé avant vendredi ? » : d'un clic, la demande devient une tâche
 * d'un dossier, avec son responsable et son échéance. Le titre est repris du message, et se
 * retouche avant la création. Seuls les dossiers dont je vois le détail sont proposés (ceux où je
 * peux ajouter une tâche), les miens d'abord.
 */
import { FormEvent, useMemo, useState } from "react";
import { useMagasin } from "../../donnees/magasin";
import { dateSaisieVersGrist } from "../../donnees/valeurs";
import { nomAgent } from "../../lib/agents";
import { peutVoirDetail } from "../../lib/droits";
import { estClos } from "../../lib/referentiels";
import { SaisieDate } from "../SaisieDate";

export function VersTache({ texte, membres, dossierPropose, onFini }: { texte: string; membres: number[]; dossierPropose?: number; onFini: () => void }) {
  const m = useMagasin();
  const moi = m.moi!;
  const dossiers = useMemo(() => {
    const ouverts = m.dossiers.filter((d) => !d.archive && !estClos(d.avancement) && peutVoirDetail(moi, d, m.taches));
    const miens = (d: (typeof ouverts)[number]) => d.responsable === moi.id || d.contributeurs.includes(moi.id);
    return [...ouverts.filter(miens), ...ouverts.filter((d) => !miens(d))];
  }, [m.dossiers, m.taches, moi]);
  const [dossier, setDossier] = useState((dossiers.find((d) => d.id === dossierPropose) ?? dossiers[0])?.id ?? 0);
  const [titre, setTitre] = useState(texte.replace(/\s+/g, " ").trim().slice(0, 140));
  const [responsable, setResponsable] = useState(moi.id);
  const [echeance, setEcheance] = useState("");
  const [etat, setEtat] = useState<"" | "envoi" | "fait">("");
  const [erreur, setErreur] = useState("");
  const personnes = m.agents.filter((a) => a.actif && (membres.includes(a.id) || a.id === moi.id)).sort((a, b) => nomAgent(a).localeCompare(nomAgent(b), "fr"));

  if (!dossiers.length) return <p className="fr-text--sm fr-mb-0">Aucun dossier en cours où vous puissiez ajouter une tâche.</p>;
  if (etat === "fait")
    return (
      <p className="fr-text--sm fr-mb-0" role="status">
        <span className="fr-icon-checkbox-circle-line fr-icon--sm" aria-hidden="true" /> Tâche ajoutée.{" "}
        <a className="fr-link fr-text--sm" href={`#/dossiers/${dossier}`} onClick={onFini}>Ouvrir le dossier</a>
      </p>
    );
  const creer = async (e: FormEvent) => {
    e.preventDefault();
    if (!titre.trim() || !dossier) return;
    setEtat("envoi");
    setErreur("");
    try {
      const ordre = Math.max(0, ...m.taches.filter((t) => t.dossier === dossier).map((t) => t.ordre ?? 0)) + 1;
      await m.creer("Taches", { Dossier: dossier, Titre: titre.trim(), Responsable: responsable, Echeance: dateSaisieVersGrist(echeance), Avancement: "À faire", Ordre: ordre }, titre.trim(), dossier);
      setEtat("fait");
    } catch (x) {
      setEtat("");
      setErreur(x instanceof Error ? x.message : "La tâche n'a pas pu être créée.");
    }
  };
  return (
    <form className="vers-tache" onSubmit={(e) => void creer(e)}>
      <div className="fr-select-group fr-mb-1w">
        <label className="fr-label fr-text--sm" htmlFor="vt-dossier">Dossier</label>
        <select id="vt-dossier" className="fr-select fr-select--sm" value={dossier} onChange={(e) => setDossier(Number(e.target.value))}>
          {dossiers.map((d) => (
            <option key={d.id} value={d.id}>{d.titre}</option>
          ))}
        </select>
      </div>
      <div className="fr-input-group fr-mb-1w">
        <label className="fr-label fr-text--sm" htmlFor="vt-titre">Tâche</label>
        <input id="vt-titre" className="fr-input fr-input--sm" value={titre} onChange={(e) => setTitre(e.target.value)} />
      </div>
      <div className="vers-tache__ligne">
        <div className="fr-select-group fr-mb-1w">
          <label className="fr-label fr-text--sm" htmlFor="vt-resp">Responsable</label>
          <select id="vt-resp" className="fr-select fr-select--sm" value={responsable} onChange={(e) => setResponsable(Number(e.target.value))}>
            {personnes.map((a) => (
              <option key={a.id} value={a.id}>{a.id === moi.id ? "Moi" : nomAgent(a)}</option>
            ))}
          </select>
        </div>
        <div className="fr-input-group fr-mb-1w">
          <label className="fr-label fr-text--sm" htmlFor="vt-date">Échéance</label>
          <SaisieDate id="vt-date" petit valeur={echeance} onChange={setEcheance} />
        </div>
      </div>
      {erreur && <p className="fr-error-text fr-mt-0">{erreur}</p>}
      <button type="submit" className="fr-btn fr-btn--sm fr-icon-todo-line fr-btn--icon-left" disabled={!titre.trim() || etat === "envoi"}>Créer la tâche</button>
    </form>
  );
}
