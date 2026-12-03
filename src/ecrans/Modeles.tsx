/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §MODELES-PAGE — Les modèles de dossiers annuels : la liste, l'édition suivante en un clic, l'entretien.
 */
import { useState } from "react";
import { BoutonAide } from "../components/Aide";
import { AssistantEdition } from "../components/Editions";
import { Fenetre } from "../components/Fenetre";
import { MessageErreur } from "../components/Erreur";
import { useMagasin } from "../donnees/magasin";
import { Modele } from "../donnees/modele";
import { nomAgent, trouverAgent } from "../lib/agents";
import { aujourdhui, dateCourte } from "../lib/dates";
import { derniereEdition, peutCreerDepuis, peutGererModele } from "../lib/modeles";

const NOMS_BUREAUX: Record<string, string> = { "1D": "Bureau 1D", "2D": "Bureau 2D", Division: "Division" };

/** Modèles de dossiers annuels : la liste, la prochaine édition en un clic, l'entretien. */
export function Modeles() {
  const m = useMagasin();
  const [assistant, setAssistant] = useState<Modele | null>(null);
  const [edition, setEdition] = useState<Modele | null>(null);
  const modeles = [...m.modeles].sort((a, b) => a.titre.localeCompare(b.titre, "fr"));

  return (
    <>
      <h1 className="titre-page fr-mb-1w">Modèles de dossiers <BoutonAide cible="modeles" /></h1>
      <p className="texte-intro texte-discret">
        La structure des dossiers qui reviennent chaque année (tâches, jalons, étiquettes). On crée un modèle depuis la fiche d'un dossier, avec « Enregistrer comme modèle ».
      </p>
      {modeles.length === 0 ? (
        <section className="bloc etat-vide-illustre">
          <span className="etat-vide-illustre__icone fr-icon-stack-line" aria-hidden="true" />
          <p className="fr-mb-1w"><strong>Aucun modèle pour l'instant.</strong></p>
          <p className="texte-discret fr-mb-0">Ouvrez un dossier annuel bien rodé (carte scolaire, enquête de rentrée…) et choisissez « Enregistrer comme modèle » : l'an prochain, il se recréera en un clic.</p>
        </section>
      ) : (
        <div className="cartes-periodes">
          {modeles.map((mod) => {
            const nT = m.modelesTaches.filter((t) => t.modele === mod.id).length;
            const nJ = m.modelesJalons.filter((j) => j.modele === mod.id).length;
            const der = derniereEdition(mod, m.dossiers);
            const auteur = nomAgent(trouverAgent(m.agents, mod.creePar));
            return (
              <article key={mod.id} className="carte-modele">
                <span className="carte-periode__haut">
                  <span className="carte-periode__titre">{mod.titre}</span>
                  <span className="badge">{NOMS_BUREAUX[mod.bureauPilote] ?? mod.bureauPilote}</span>
                </span>
                <span className="texte-discret fr-text--sm">
                  {nT} tâche{nT > 1 ? "s" : ""} · {nJ} jalon{nJ > 1 ? "s" : ""}
                  {auteur ? ` · créé par ${auteur}` : ""}
                </span>
                {der && (
                  <span className="fr-text--sm">
                    Dernière édition : <a href={`#/dossiers/${der.id}`}>{der.titre}</a>
                    {der.echeance ? ` (échéance ${dateCourte(der.echeance, aujourdhui())})` : ""}
                  </span>
                )}
                <span className="carte-modele__boutons">
                  {peutGererModele(m.moi, mod) && !m.enTantQue && (
                    <button type="button" className="fr-btn fr-btn--tertiary-no-outline fr-btn--sm fr-icon-edit-line fr-btn--icon-left" onClick={() => setEdition(mod)}>Modifier</button>
                  )}
                  {peutCreerDepuis(m.moi, mod.bureauPilote) && !m.enTantQue && (
                    <button type="button" className="fr-btn fr-btn--secondary fr-btn--sm fr-icon-calendar-event-line fr-btn--icon-left" onClick={() => setAssistant(mod)}>Préparer l'édition suivante</button>
                  )}
                </span>
              </article>
            );
          })}
        </div>
      )}
      {assistant && <AssistantEdition source={{ type: "modele", modele: assistant }} onFermer={() => setAssistant(null)} />}
      {edition && <FenetreEditionModele modele={edition} onFermer={() => setEdition(null)} />}
    </>
  );
}

/** Modifier un modèle : nom, tâches et jalons (intitulés), ou le supprimer. */
function FenetreEditionModele({ modele: mod, onFermer }: { modele: Modele; onFermer: () => void }) {
  const m = useMagasin();
  const [titre, setTitre] = useState(mod.titre);
  const [taches, setTaches] = useState(m.modelesTaches.filter((t) => t.modele === mod.id).sort((a, b) => a.ordre - b.ordre).map((t) => ({ id: t.id, titre: t.titre, garder: true })));
  const [jalons, setJalons] = useState(m.modelesJalons.filter((j) => j.modele === mod.id).map((j) => ({ id: j.id, titre: j.titre, garder: true })));
  const [nouvelle, setNouvelle] = useState("");
  const [suppression, setSuppression] = useState(false);
  const [erreur, setErreur] = useState<unknown>(null);
  const [envoi, setEnvoi] = useState(false);

  const enregistrer = async () => {
    setEnvoi(true);
    try {
      await m.ecrireAvecSignal([
        ["UpdateRecord", "Modeles", mod.id, { Titre: titre.trim() || mod.titre }],
        ...taches.map((t, i) => (t.garder ? ["UpdateRecord", "ModelesTaches", t.id, { Titre: t.titre.trim() || "Tâche", Ordre: i + 1 }] : ["RemoveRecord", "ModelesTaches", t.id])),
        ...jalons.map((j) => (j.garder ? ["UpdateRecord", "ModelesJalons", j.id, { Titre: j.titre.trim() || "Jalon" }] : ["RemoveRecord", "ModelesJalons", j.id])),
        ...(nouvelle.trim() ? [["AddRecord", "ModelesTaches", null, { Modele: mod.id, Titre: nouvelle.trim(), Ordre: taches.length + 1 }]] : []),
      ]);
      onFermer();
    } catch (x) {
      setErreur(x);
      setEnvoi(false);
    }
  };

  const supprimer = async () => {
    setEnvoi(true);
    try {
      const tachesIds = m.modelesTaches.filter((t) => t.modele === mod.id).map((t) => t.id);
      const jalonsIds = m.modelesJalons.filter((j) => j.modele === mod.id).map((j) => j.id);
      await m.ecrireAvecSignal([
        ...(tachesIds.length ? [["BulkRemoveRecord", "ModelesTaches", tachesIds]] : []),
        ...(jalonsIds.length ? [["BulkRemoveRecord", "ModelesJalons", jalonsIds]] : []),
        // Les dossiers déjà créés restent ; ils ne pointent simplement plus vers le modèle.
        ...m.dossiers.filter((d) => d.modele === mod.id).map((d) => ["UpdateRecord", "Dossiers", d.id, { Modele: null }]),
        ["RemoveRecord", "Modeles", mod.id],
      ]);
      onFermer();
    } catch (x) {
      setErreur(x);
      setEnvoi(false);
    }
  };

  const liste = (libelle: string, elements: { id: number; titre: string; garder: boolean }[], changer: (l: typeof elements) => void) => (
    <fieldset className="assistant__groupe">
      <legend className="fr-text--md fr-text--bold fr-mb-1w">{libelle}</legend>
      {elements.length === 0 && <p className="texte-discret fr-text--sm">Aucun.</p>}
      <ul className="liste-simple">
        {elements.map((x, i) => (
          <li key={x.id} className={x.garder ? "" : "assistant__ligne--ecartee"}>
            <input className="fr-input fr-input--sm" aria-label={`${libelle} ${i + 1}`} value={x.titre} disabled={!x.garder} onChange={(e) => changer(elements.map((y, k) => (k === i ? { ...y, titre: e.target.value } : y)))} />
            <button
              type="button"
              className={`bouton-icone ${x.garder ? "fr-icon-delete-bin-line" : "fr-icon-arrow-go-back-line"}`}
              aria-label={x.garder ? `Retirer « ${x.titre} »` : `Garder « ${x.titre} »`}
              title={x.garder ? "Retirer" : "Garder"}
              onClick={() => changer(elements.map((y, k) => (k === i ? { ...y, garder: !y.garder } : y)))}
            />
          </li>
        ))}
      </ul>
    </fieldset>
  );

  return (
    <Fenetre titre="Modifier le modèle" onFermer={onFermer}>
      {erreur !== null && <MessageErreur erreur={erreur} onFermer={() => setErreur(null)} />}
      <div className="fr-input-group">
        <label className="fr-label" htmlFor="em-titre">Nom du modèle</label>
        <input id="em-titre" className="fr-input" value={titre} maxLength={80} onChange={(e) => setTitre(e.target.value)} />
      </div>
      {liste("Tâches", taches, setTaches)}
      <div className="fr-input-group">
        <label className="fr-label" htmlFor="em-nouvelle">Ajouter une tâche <span className="fr-hint-text">facultatif</span></label>
        <input id="em-nouvelle" className="fr-input" value={nouvelle} onChange={(e) => setNouvelle(e.target.value)} />
      </div>
      {liste("Jalons", jalons, setJalons)}
      <p className="fr-text--xs texte-discret">Les dates viennent de la dernière édition du dossier : elles se corrigent dans le dossier lui-même, ou au moment de préparer la suivante.</p>
      {suppression ? (
        <div className="confirmation-suppression">
          <p className="fr-mb-1w">Supprimer le modèle « {mod.titre} » ? Les dossiers déjà créés restent intacts.</p>
          <ul className="fr-btns-group fr-btns-group--inline-sm">
            <li><button type="button" className="fr-btn fr-btn--secondary fr-btn--sm" onClick={() => setSuppression(false)}>Garder</button></li>
            <li><button type="button" className="fr-btn fr-btn--sm bouton-danger" disabled={envoi} onClick={() => void supprimer()}>Supprimer le modèle</button></li>
          </ul>
        </div>
      ) : (
        <ul className="fr-btns-group fr-btns-group--inline-md fr-btns-group--right fr-mt-2w">
          <li><button type="button" className="fr-btn fr-btn--tertiary-no-outline fr-icon-delete-bin-line fr-btn--icon-left" onClick={() => setSuppression(true)}>Supprimer</button></li>
          <li><button type="button" className="fr-btn fr-btn--secondary" onClick={onFermer}>Annuler</button></li>
          <li><button type="button" className="fr-btn" disabled={envoi} onClick={() => void enregistrer()}>Enregistrer</button></li>
        </ul>
      )}
    </Fenetre>
  );
}
