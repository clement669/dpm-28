/*
 * Pilotage DPM — conçu et développé par Clément Gagnot.
 *
 * §MODELES-GESTION — 0.81.0 (souhait de Clément) : l'onglet « Modèles » de Rédiger, à côté de la liste
 * des documents. Chaque modèle de document de l'équipe s'y utilise, se renomme, se modifie et se
 * supprime. Modifier un modèle ouvre une copie de travail (un document marqué « modèle en cours de
 * modification ») : on l'écrit comme un document, puis « Mettre à jour le modèle » le remplace, et la
 * copie de travail se retire d'elle-même si on le souhaite.
 */
import type { JSONContent } from "@tiptap/core";
import { FormEvent, useMemo, useState } from "react";
import { useMagasin } from "../donnees/magasin";
import type { ModeleCourrier } from "../donnees/modele";
import { horodatage } from "../lib/dates";
import { lienVers } from "../navigation";
import { nomAgent, trouverAgent } from "../lib/agents";
import { texteDuDocument } from "../lib/procedures";
import { lireModeleDocument } from "./ModeleDocument";
import { Fenetre } from "./Fenetre";

/** Ce qu'un modèle contient de particulier, pour le dire d'un coup d'œil sur sa carte. */
export function traitsDuModele(doc: JSONContent): { aRemplir: number; accords: number; zoneSignature: boolean; enTete: boolean } {
  const noms = new Set<string>();
  let accords = 0;
  let zoneSignature = false;
  let enTete = false;
  const parcourir = (n: JSONContent) => {
    if (n.type === "champ") {
      const j = String(n.attrs?.jeton ?? "");
      if (j.startsWith("?")) noms.add(j);
      else if (j.startsWith("@")) accords++;
    }
    if (n.type === "signature" && !n.attrs?.email) zoneSignature = true;
    if (n.type === "enTete") enTete = true;
    n.content?.forEach(parcourir);
  };
  parcourir(doc);
  return { aRemplir: noms.size, accords, zoneSignature, enTete };
}

const CLE_ONGLET = "pilotage-dpm:onglet-documents";
export const lireOngletDocuments = (): "documents" | "modeles" => (sessionStorage.getItem(CLE_ONGLET) === "modeles" ? "modeles" : "documents");
export const ecrireOngletDocuments = (o: "documents" | "modeles") => {
  try {
    sessionStorage.setItem(CLE_ONGLET, o);
  } catch {
    /* sans stockage, on revient simplement sur la liste des documents. */
  }
};

export function GestionModeles({ onUtiliser }: { onUtiliser: (cle: string) => void }) {
  const m = useMagasin();
  const modeles = useMemo(
    () => m.courriers.filter((x) => x.source === "Document" && lireModeleDocument(x.texte)).sort((a, b) => a.titre.localeCompare(b.titre, "fr")),
    [m.courriers],
  );
  const courriers = useMemo(() => m.courriers.filter((x) => x.source === "Texte").sort((a, b) => a.titre.localeCompare(b.titre, "fr")), [m.courriers]);
  const [renomme, setRenomme] = useState<{ id: number; titre: string; objet: string } | null>(null);
  const [supprime, setSupprime] = useState<ModeleCourrier | null>(null);
  const [occupe, setOccupe] = useState(0);
  const [erreur, setErreur] = useState("");
  const lecture = Boolean(m.enTantQue);
  const qui = (email: string) => nomAgent(trouverAgent(m.agents, email)) || email;

  const ecrire = async (id: number, faire: () => Promise<unknown>) => {
    setOccupe(id);
    setErreur("");
    try {
      await faire();
      return true;
    } catch (x) {
      setErreur(x instanceof Error ? x.message : String(x));
      return false;
    } finally {
      setOccupe(0);
    }
  };

  const renommer = async (e: FormEvent) => {
    e.preventDefault();
    if (!renomme || !renomme.titre.trim()) return;
    const ok = await ecrire(renomme.id, () =>
      m.ecrireAvecSignal([["UpdateRecord", "Courriers", renomme.id, { Titre: renomme.titre.trim(), Objet: renomme.objet.trim(), MajLe: Math.floor(Date.now() / 1000), MajPar: m.moiReel?.email ?? "" }]]),
    );
    if (ok) setRenomme(null);
  };

  /** Une copie de travail du modèle, marquée comme telle, ouverte aussitôt. */
  const modifier = (x: ModeleCourrier) =>
    void ecrire(x.id, async () => {
      const modele = lireModeleDocument(x.texte)!;
      const travail = JSON.stringify({ ...modele, attrs: { ...(modele.attrs ?? {}), modeleDocument: x.id, editionModele: x.id } });
      const quand = Math.floor(Date.now() / 1000);
      const id = await m.creer(
        "Procedures",
        { Nature: "Document", Titre: `Modèle « ${x.titre} »`, Resume: "Copie de travail d'un modèle de l'équipe", Bureau: "Division", Contenu: travail, Initial: travail, Texte: texteDuDocument(travail), Version: 0, Marque: 0, Validations: "[]", CreeLe: quand, ModifieeLe: quand, ModifieePar: m.session.email },
        `Modèle « ${x.titre} »`,
      );
      window.location.hash = lienVers({ page: "documents", id });
    });

  const supprimer = async () => {
    if (!supprime) return;
    const ok = await ecrire(supprime.id, () => m.ecrireAvecSignal([["RemoveRecord", "Courriers", supprime.id]]));
    if (ok) setSupprime(null);
  };

  return (
    <div className="gestion-modeles">
      <p className="texte-discret fr-text--sm">
        Les modèles de l'équipe, proposés dans <strong>Nouveau document</strong>. Pour en créer un, ouvrez un document bien rodé, puis <strong>Enregistrer comme modèle</strong>.
      </p>
      {erreur && <p className="fr-error-text">{erreur}</p>}
      {modeles.length === 0 ? (
        <div className="etat-vide etat-vide--grand">
          <span className="fr-icon-file-add-line etat-vide__icone" aria-hidden="true" />
          <p>Aucun modèle de document pour l'instant. Un document bien rodé (une attestation, une convocation) en fait un bon : ouvrez-le, puis « Enregistrer comme modèle ».</p>
        </div>
      ) : (
        <ul className="procedures-liste">
          {modeles.map((x) => {
            const t = traitsDuModele(lireModeleDocument(x.texte)!);
            const enCours = occupe === x.id;
            return (
              <li key={x.id} className="procedure-carte modele-carte">
                {renomme?.id === x.id ? (
                  <form className="modele-carte__renommer" onSubmit={(e) => void renommer(e)}>
                    <label className="fr-label" htmlFor={`mc-t-${x.id}`}>Nom du modèle</label>
                    <input id={`mc-t-${x.id}`} className="fr-input" value={renomme.titre} onChange={(e) => setRenomme({ ...renomme, titre: e.target.value })} autoFocus required />
                    <label className="fr-label fr-mt-1w" htmlFor={`mc-o-${x.id}`}>À quoi il sert</label>
                    <input id={`mc-o-${x.id}`} className="fr-input" value={renomme.objet} onChange={(e) => setRenomme({ ...renomme, objet: e.target.value })} maxLength={140} />
                    <div className="modele-carte__actions">
                      <button type="submit" className="fr-btn fr-btn--sm" disabled={enCours || !renomme.titre.trim()}>Enregistrer</button>
                      <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline" onClick={() => setRenomme(null)}>Annuler</button>
                    </div>
                  </form>
                ) : (
                  <>
                    <h2 className="procedure-carte__titre">
                      <span className="fr-icon-file-text-line fr-icon--sm" aria-hidden="true" /> {x.titre}
                    </h2>
                    <p className="procedure-carte__resume">{x.objet || "Modèle enregistré par l'équipe."}</p>
                    <ul className="modele-carte__traits" aria-label="Ce que contient le modèle">
                      {t.enTete && <li>En-tête de courrier</li>}
                      {t.aRemplir > 0 && <li className="modele-carte__trait--remplir">{t.aRemplir} champ{t.aRemplir > 1 ? "s" : ""} à remplir</li>}
                      {t.accords > 0 && <li>S'adapte à l'auteur</li>}
                      {t.zoneSignature && <li>Zone de signature</li>}
                    </ul>
                    <div className="modele-carte__actions">
                      <button type="button" className="fr-btn fr-btn--sm fr-icon-add-line fr-btn--icon-left" onClick={() => onUtiliser(`doc-${x.id}`)} disabled={lecture}>Utiliser</button>
                      <button type="button" className="fr-btn fr-btn--sm fr-btn--secondary fr-icon-edit-line fr-btn--icon-left" onClick={() => modifier(x)} disabled={lecture || enCours} title="Ouvrir une copie de travail du modèle, à mettre à jour ensuite">Modifier</button>
                      <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline" onClick={() => setRenomme({ id: x.id, titre: x.titre, objet: x.objet })} disabled={lecture}>Renommer</button>
                      <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline fr-icon-delete-line" title="Supprimer ce modèle" aria-label={`Supprimer le modèle « ${x.titre} »`} onClick={() => setSupprime(x)} disabled={lecture} />
                    </div>
                    {x.majLe ? <p className="procedure-carte__pied texte-discret fr-text--xs fr-mb-0">Mis à jour {horodatage(x.majLe)}{x.majPar ? ` par ${qui(x.majPar)}` : ""}</p> : null}
                  </>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {courriers.length > 0 && (
        <>
          <h2 className="fr-h6 fr-mt-4w fr-mb-1w">Modèles de courrier</h2>
          <p className="texte-discret fr-text--sm">Les courriers à plusieurs destinataires de l'équipe. Ils se modifient dans <a href="#/courriers">Courrier à plusieurs destinataires</a>.</p>
          <ul className="procedures-liste">
            {courriers.map((x) => (
              <li key={x.id} className="procedure-carte modele-carte">
                <h2 className="procedure-carte__titre">
                  <span className="fr-icon-mail-line fr-icon--sm" aria-hidden="true" /> {x.titre}
                </h2>
                <p className="procedure-carte__resume">{(x.objet.replace(/<[^>]*>/g, "").trim() || x.texte.replace(/<[^>]*>/g, " ").trim()).slice(0, 110)}</p>
                <div className="modele-carte__actions">
                  <button type="button" className="fr-btn fr-btn--sm fr-icon-add-line fr-btn--icon-left" onClick={() => onUtiliser(`equipe-${x.id}`)} disabled={lecture}>Utiliser</button>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}

      {supprime && (
        <Fenetre titre="Supprimer ce modèle ?" onFermer={() => setSupprime(null)}>
          <p>
            Le modèle <strong>« {supprime.titre} »</strong> ne sera plus proposé à l'équipe. Les documents déjà créés à partir de lui ne changent pas.
          </p>
          <div className="fenetre__actions">
            <button type="button" className="fr-btn fr-btn--secondary" onClick={() => setSupprime(null)} autoFocus>Garder</button>
            <button type="button" className="fr-btn fr-icon-delete-line fr-btn--icon-left" onClick={() => void supprimer()} disabled={occupe === supprime.id}>Supprimer le modèle</button>
          </div>
        </Fenetre>
      )}
    </div>
  );
}
