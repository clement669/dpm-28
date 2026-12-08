/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §PHOTOS-PANNEAU — Version 0.35.2 : le tiroir des photos de la carte scolaire (§PHOTOS). On y
 * prend une photo de la projection du moment (toutes les écoles, pour la rentrée projetée), on
 * choisit celle à laquelle comparer le calcul, on en supprime. Depuis 0.35.3, une photo garde les
 * mesures simulées, que l'on peut reprendre.
 */
import { useState } from "react";
import { useMagasin } from "../donnees/magasin";
import { nomAgent, trouverAgent } from "../lib/agents";
import { nomParDefaut, Photo } from "../lib/photos";
import { PanneauLateral } from "./PanneauLateral";

export function PanneauPhotos({ photos, cible, corrigee, contenu, comparee, onComparer, onReprendre, onFait, onFermer }: {
  photos: Photo[];
  cible: number;
  corrigee: boolean;
  /** Le contenu de la photo à prendre (calculé au clic). */
  contenu: () => string;
  comparee: number | null;
  onComparer: (id: number | null) => void;
  /** 0.35.3 : reprendre les mesures simulées d'une photo. */
  onReprendre: (p: Photo) => void;
  onFait: () => void;
  onFermer: () => void;
}) {
  const m = useMagasin();
  const [nom, setNom] = useState(() => nomParDefaut());
  const [etat, setEtat] = useState("");
  const [envoi, setEnvoi] = useState(false);
  const [aSupprimer, setASupprimer] = useState<number | null>(null);
  const prendre = async () => {
    setEnvoi(true);
    setEtat("");
    try {
      const r = await m.ecrireAvecSignal([["AddRecord", "PhotosCarteScolaire", null, { Nom: nom.trim() || nomParDefaut(), Rentree: `${cible}-${cible + 1}`, Contenu: contenu(), CreeLe: Math.floor(Date.now() / 1000), CreePar: m.session.email }]] as never);
      const id = Number((r as unknown[])[0]);
      setEtat(`Photo « ${nom.trim() || nomParDefaut()} » enregistrée. La projection du jour lui est désormais comparée.`);
      if (id) onComparer(id);
      onFait();
    } catch {
      setEtat("La photo n'a pas pu être enregistrée. Réessayez.");
    } finally {
      setEnvoi(false);
    }
  };
  const supprimer = async (id: number) => {
    try {
      await m.ecrireAvecSignal([["RemoveRecord", "PhotosCarteScolaire", id]] as never);
      if (comparee === id) onComparer(null);
      setASupprimer(null);
      onFait();
    } catch {
      setEtat("La suppression a échoué. Réessayez.");
    }
  };
  const auteur = (email: string) => {
    const a = trouverAgent(m.agents, email);
    return a ? nomAgent(a) : email;
  };
  return (
    <PanneauLateral titre="Photos de la carte scolaire" sousTitre="Figer une projection pour la comparer plus tard" onFermer={onFermer}>
      <p className="fr-text--sm">
        Une photo retient la projection de <strong>toutes les écoles</strong> pour la rentrée {cible}, telle qu'elle est calculée aujourd'hui{corrigee ? " (corrigée du biais passé)" : ""}. Les constats et les prévisions à venir changeront le calcul ; la photo, elle, ne bouge plus : c'est la trace de ce qui a servi à la campagne.
      </p>
      <div className="fr-input-group">
        <label className="fr-label" htmlFor="pj-photo-nom">Nom de la photo<span className="fr-hint-text">Par exemple « Avant le comité technique »</span></label>
        <input className="fr-input" id="pj-photo-nom" value={nom} onChange={(e) => setNom(e.target.value)} maxLength={80} />
      </div>
      <button type="button" className="fr-btn fr-btn--icon-left fr-icon-camera-line" disabled={envoi} onClick={() => void prendre()}>
        {envoi ? "Enregistrement…" : `Prendre la photo de la rentrée ${cible}`}
      </button>
      {etat && <p className="fr-text--sm fr-mt-1w" role="status">{etat}</p>}

      <h3 className="fr-h6 fr-mt-4w fr-mb-1w">Photos enregistrées</h3>
      {photos.length === 0 ? (
        <p className="fr-text--sm texte-discret">Aucune photo pour l'instant.</p>
      ) : (
        <ul className="pj-photos">
          {photos.map((p) => (
            <li key={p.id}>
              <span className="pj-photos__texte">
                <strong>{p.nom}</strong>
                <span className="fr-text--xs texte-discret" style={{ display: "block" }}>
                  Rentrée {p.rentree} · {p.ecoles.size} écoles · le {new Date(p.creeLe * 1000).toLocaleDateString("fr-FR")}{p.creePar ? ` par ${auteur(p.creePar)}` : ""}{p.corriger ? " · corrigée du biais" : ""}
                  {Object.keys(p.mesures).length || p.reserve ? ` · ${Object.keys(p.mesures).length} mesure${Object.keys(p.mesures).length > 1 ? "s" : ""}${p.reserve ? `, ajustement ${p.reserve > 0 ? "+" : "−"}${Math.abs(p.reserve)}` : ""}` : ""}
                </span>
              </span>
              {p.rentree === cible && (
                <button type="button" className={`fr-btn fr-btn--sm ${comparee === p.id ? "" : "fr-btn--secondary"}`} aria-pressed={comparee === p.id} onClick={() => onComparer(comparee === p.id ? null : p.id)}>
                  {comparee === p.id ? "Comparée" : "Comparer"}
                </button>
              )}
              {(Object.keys(p.mesures).length > 0 || p.reserve !== 0) && (
                <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary" title="Remplacer les mesures simulées du moment par celles de cette photo" onClick={() => {
                  onReprendre(p);
                  setEtat(`Mesures de « ${p.nom} » reprises.`);
                }}>
                  Reprendre ses mesures
                </button>
              )}
              {aSupprimer === p.id ? (
                <>
                  <button type="button" className="fr-btn fr-btn--sm fr-btn--secondary" onClick={() => setASupprimer(null)}>Garder</button>
                  <button type="button" className="fr-btn fr-btn--sm bouton-danger" onClick={() => void supprimer(p.id)}>Supprimer</button>
                </>
              ) : (
                <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline fr-icon-delete-line" title={`Supprimer « ${p.nom} »`} aria-label={`Supprimer « ${p.nom} »`} onClick={() => setASupprimer(p.id)} />
              )}
            </li>
          ))}
        </ul>
      )}
      <p className="fr-text--xs texte-discret fr-mt-2w">Une photo d'une autre rentrée se compare en choisissant cette rentrée dans « Projeter jusqu'à ».</p>
    </PanneauLateral>
  );
}
