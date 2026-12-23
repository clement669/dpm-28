/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §MES-DOCUMENTS — Version 0.111.0 : le socle commun de ce que l'équipe écrit. Documents, classeurs et modèles
 * se rangent au même endroit, sous trois onglets ; chacun garde sa page et son adresse.
 */
import { useMagasin } from "../donnees/magasin";
import { lienVers } from "../navigation";
import { ecrireOngletDocuments } from "./GestionModeles";
import { lireModeleDocument } from "./ModeleDocument";

type Onglet = "documents" | "classeurs" | "modeles";
export function OngletsEcrits({ ici, onChanger }: { ici: Onglet; onChanger?: (o: "documents" | "modeles") => void }) {
  const m = useMagasin();
  const nbModeles = m.courriers.filter((x) => (x.source === "Document" && lireModeleDocument(x.texte)) || x.source === "Texte").length;
  const aller = (o: Onglet) => {
    if (o === "classeurs") return void (window.location.hash = lienVers({ page: "classeurs" }));
    ecrireOngletDocuments(o);
    if (onChanger) onChanger(o);
    else window.location.hash = lienVers({ page: "documents" });
  };
  const onglet = (o: Onglet, icone: string, libelle: string, n?: number) => (
    <button type="button" role="tab" aria-selected={ici === o} className={`onglets-documents__onglet${ici === o ? " est-actif" : ""}`} onClick={() => ici !== o && aller(o)}>
      <span className={`${icone} fr-icon--sm`} aria-hidden="true" /> {libelle}{n ? <span className="onglets-documents__nombre">{n}</span> : null}
    </button>
  );
  return (
    <div className="onglets-documents" role="tablist" aria-label="Documents, classeurs ou modèles">
      {onglet("documents", "fr-icon-file-text-line", "Documents")}
      {onglet("classeurs", "fr-icon-table-line", "Classeurs")}
      {onglet("modeles", "fr-icon-file-add-line", "Modèles de l'équipe", nbModeles)}
    </div>
  );
}
