/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §LOGEMENTS-BLOC — Version 0.43.0 : les logements neufs par commune dans « Méthode et paramètres » :
 * d'où ils viennent, les années couvertes, « Actualiser », et l'import du fichier de DiDo quand le site
 * du SDES n'est pas joignable depuis le réseau (§LOGEMENTS).
 */
import { useMemo, useState } from "react";
import { lireTableauLogements } from "../lib/logements";
import { anneesCouvertes, lireCsv, totalParAn } from "../lib/naissances";
import { lireClasseurBrut } from "../technique/importConges";
import { actualiserLogements, importerLogements, PAGE_DIDO, useLogementsSitadel } from "../technique/logements";

const nf = (n: number) => n.toLocaleString("fr-FR");

export function BlocLogements() {
  const e = useLogementsSitadel();
  const [message, setMessage] = useState("");
  const ans = anneesCouvertes(e.logements.autorises);
  const aut = useMemo(() => totalParAn(e.logements.autorises), [e.logements.autorises]);
  const com = useMemo(() => totalParAn(e.logements.commences), [e.logements.commences]);
  const dernieres = ans.filter((a) => com.has(a)).slice(-3);

  const lire = async (f: File | undefined) => {
    setMessage("");
    if (!f) return;
    try {
      const octets = new Uint8Array(await f.arrayBuffer());
      const texte = () => {
        try {
          return new TextDecoder("utf-8", { fatal: true }).decode(octets).replace(/^﻿/, "");
        } catch {
          return new TextDecoder("windows-1252").decode(octets);
        }
      };
      const tableaux = /\.(csv|txt)$/i.test(f.name) ? [lireCsv(texte())] : lireClasseurBrut(octets).map((x) => x.lignes);
      const l = tableaux.map((t) => lireTableauLogements(t)).sort((a, b) => b.autorises.size - a.autorises.size)[0];
      if (!l?.autorises.size && !l?.commences.size) return setMessage("Aucune commune d'Eure-et-Loir lue dans ce fichier : il faut les colonnes ANNEE, COMM et LOG_AUT ou LOG_COM (fichier « Données annuelles communales - Logements » de DiDo).");
      importerLogements(l, f.name);
      setMessage(`${nf(l.autorises.size)} communes lues dans ${f.name}, gardées sur ce poste.`);
    } catch {
      setMessage("Ce fichier n'a pas pu être lu (un .csv ou un .xlsx de DiDo est attendu).");
    }
  };

  return (
    <section className="pj-naissances">
      <h3 className="fr-h6">Les logements neufs par commune</h3>
      <p className="fr-text--sm">
        Les logements <strong>autorisés</strong> (permis délivrés) et <strong>commencés</strong> (mis en chantier), commune par commune, viennent de <strong>Sitadel</strong>, la base du service statistique du ministère de la Transition écologique (SDES). Ils ne changent pas la projection : ils se <strong>superposent aux courbes</strong> (bouton « Courbes ») pour voir si un quartier neuf se lit dans les effectifs.
      </p>
      {ans.length ? (
        <p className="fr-text--sm">
          <strong>{nf(e.logements.autorises.size)} communes</strong>, de {ans[0]} à {ans[ans.length - 1]} ; dans le département : {dernieres.map((a) => `${nf(com.get(a) ?? 0)} logements commencés en ${a}`).join(", ")}
          {ans[ans.length - 1] !== dernieres[dernieres.length - 1] ? ` (${nf(aut.get(ans[ans.length - 1]) ?? 0)} autorisés en ${ans[ans.length - 1]}, les mises en chantier de cette année ne sont pas encore connues)` : ""}.
        </p>
      ) : (
        <p className="fr-text--sm"><strong>Aucun logement connu pour l'instant.</strong></p>
      )}
      <p className="fr-text--xs texte-discret">
        {e.enCours
          ? "Lecture auprès du SDES…"
          : e.erreur
            ? `Le SDES n'a pas pu être lu (${e.erreur}).${ans.length ? " La copie de ce poste est utilisée." : " Vous pouvez importer le fichier de DiDo ci-dessous."}`
            : e.luLe
              ? e.source === "fichier"
                ? `Importés le ${new Date(e.luLe).toLocaleDateString("fr-FR")} (${e.fichier}).`
                : `Lus auprès du SDES le ${new Date(e.luLe).toLocaleDateString("fr-FR")}.`
              : ""}
      </p>
      <div className="pj-naissances__actions">
        <button type="button" className="fr-btn fr-btn--sm fr-btn--secondary fr-btn--icon-left fr-icon-refresh-line" disabled={e.enCours} onClick={() => void actualiserLogements(true)}>
          Actualiser auprès du SDES
        </button>
      </div>
      <details className="pj-tiroir fr-mt-2w">
        <summary>Importer le fichier de DiDo</summary>
        <p className="fr-text--sm">
          Si le site du SDES n'est pas joignable depuis votre poste, téléchargez{" "}
          <a href={PAGE_DIDO} target="_blank" rel="noopener noreferrer">le fichier des logements des communes d'Eure-et-Loir</a> (DiDo, .csv), puis choisissez-le ici. La copie est gardée sur ce poste.
        </p>
        <div className="fr-upload-group">
          <label className="fr-label" htmlFor="pj-logements-fichier">Fichier des logements<span className="fr-hint-text">.csv ou .xlsx</span></label>
          <input className="fr-upload" type="file" id="pj-logements-fichier" accept=".csv,.txt,.xlsx" onChange={(x) => {
            void lire(x.target.files?.[0]);
            x.target.value = "";
          }} />
        </div>
        {message && <p className="fr-text--sm fr-mt-1w" role="status">{message}</p>}
      </details>
    </section>
  );
}
