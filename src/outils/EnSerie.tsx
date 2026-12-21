/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §BOITE-EN-SERIE (écran) — Version 0.96.0 : une recette appliquée à plusieurs fichiers d'un coup.
 * Les fichiers passent l'un après l'autre par toutes les étapes (§BOITE-EN-SERIE, traitements) ;
 * chaque ligne dit où il en est, puis ce qui a été fait. Chaque résultat se télécharge, ou tous
 * ensemble dans un .zip. Une erreur sur un fichier n'arrête pas les autres.
 */
import { useEffect, useRef, useState } from "react";
import { outil as trouverOutil, Recette } from "../lib/boiteOutils";
import { tailleLisible } from "../lib/documents";
import { nomsUniques } from "../lib/listes";
import { nomDerive } from "../lib/pages";
import { telechargerFichier } from "../components/EnvoiCourriels";

type Ligne =
  | { etat: "attente" }
  | { etat: "en cours"; message: string; part?: number }
  | { etat: "fait"; fichier: File; notes: string[] }
  | { etat: "erreur"; message: string };

export default function EnSerie({ recette, fichiers }: { recette: Recette; fichiers: File[] }) {
  const [lignes, setLignes] = useState<Ligne[]>(() => fichiers.map(() => ({ etat: "attente" })));
  const lance = useRef(false);

  useEffect(() => {
    if (lance.current) return;
    lance.current = true;
    const poser = (i: number, l: Ligne) => setLignes((avant) => avant.map((x, k) => (k === i ? l : x)));
    void (async () => {
      const { traiter } = await import("../technique/enSerie");
      for (let i = 0; i < fichiers.length; i++) {
        let f = fichiers[i];
        const notes: string[] = [];
        try {
          for (let e = 0; e < recette.outils.length; e++) {
            const titre = trouverOutil(recette.outils[e])?.titre ?? recette.outils[e];
            const prefixe = `Étape ${e + 1} sur ${recette.outils.length} : ${titre}`;
            poser(i, { etat: "en cours", message: prefixe });
            const r = await traiter(recette.outils[e], f, (message, part) => poser(i, { etat: "en cours", message: `${prefixe} (${message.charAt(0).toLowerCase()}${message.slice(1)})`, part }));
            notes.push(`${titre} : ${r.note}`);
            f = r.fichier;
          }
          // D'une recette, le résultat porte le nom du fichier et celui de la recette ; d'un outil seul,
          // celui que l'outil lui donne (« (allégé) ») ; inchangé, il garde le sien.
          const renommer = recette.id && f !== fichiers[i];
          poser(i, { etat: "fait", fichier: renommer ? new File([f], nomDerive(fichiers[i].name, recette.nom.toLowerCase()), { type: f.type }) : f, notes });
        } catch (x) {
          poser(i, { etat: "erreur", message: x instanceof Error ? x.message : String(x) });
        }
      }
    })();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const faits = lignes.filter((l): l is Extract<Ligne, { etat: "fait" }> => l.etat === "fait");
  const fini = lignes.every((l) => l.etat === "fait" || l.etat === "erreur");
  const toutTelecharger = async () => {
    const { zipSync } = await import("fflate");
    const noms = nomsUniques(faits.map((l) => l.fichier.name));
    const contenu: Record<string, Uint8Array> = {};
    for (let k = 0; k < faits.length; k++) contenu[noms[k]] = new Uint8Array(await faits[k].fichier.arrayBuffer());
    telechargerFichier(zipSync(contenu, { level: 0 }), `${recette.nom} - ${faits.length} fichiers.zip`, "application/zip");
  };

  return (
    <>
      <p className="fr-text--sm texte-discret">
        {fichiers.length} fichiers, l'un après l'autre : {recette.outils.map((o) => trouverOutil(o)?.titre ?? o).join(" › ")}. Rien ne quitte votre poste.
      </p>
      <ul className="en-serie" aria-live="polite">
        {fichiers.map((f, i) => {
          const l = lignes[i];
          return (
            <li key={i} className={`en-serie__ligne en-serie__ligne--${l.etat === "en cours" ? "cours" : l.etat}`}>
              <span className={`en-serie__icone ${l.etat === "fait" ? "fr-icon-checkbox-circle-line" : l.etat === "erreur" ? "fr-icon-error-warning-line" : l.etat === "en cours" ? "fr-icon-refresh-line" : "fr-icon-time-line"}`} aria-hidden="true" />
              <div className="en-serie__texte">
                <p className="fr-text--sm fr-text--bold fr-mb-0">{l.etat === "fait" ? l.fichier.name : f.name}</p>
                <p className="fr-text--xs texte-discret fr-mb-0">
                  {l.etat === "attente" && "En attente"}
                  {l.etat === "en cours" && l.message}
                  {l.etat === "fait" && `${tailleLisible(l.fichier.size)} · ${l.notes.join(" ; ")}`}
                  {l.etat === "erreur" && <span className="fr-error-text fr-mt-0">Échec : {l.message}</span>}
                </p>
                {l.etat === "en cours" && l.part !== undefined && <progress className="en-serie__avance" max={1} value={l.part} aria-hidden="true" />}
              </div>
              {l.etat === "fait" && (
                <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary fr-icon-download-line fr-btn--icon-left" onClick={async () => telechargerFichier(new Uint8Array(await l.fichier.arrayBuffer()), l.fichier.name, l.fichier.type || "application/pdf")}>
                  Télécharger
                </button>
              )}
            </li>
          );
        })}
      </ul>
      <div className="outil-actions">
        <button type="button" className="fr-btn fr-icon-download-line fr-btn--icon-left" disabled={!fini || faits.length < 2} onClick={() => void toutTelecharger()}>
          {fini ? `Tout télécharger (${faits.length} fichiers, .zip)` : `En cours : ${lignes.filter((l) => l.etat === "fait" || l.etat === "erreur").length} sur ${fichiers.length}`}
        </button>
      </div>
    </>
  );
}
