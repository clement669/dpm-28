/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §NAISSANCES-BLOC — Version 0.41.0 : les naissances par commune dans « Méthode et paramètres » :
 * d'où elles viennent, les années couvertes, « Actualiser », et l'import d'un fichier de l'Insee
 * quand le site n'est pas joignable depuis le réseau (§NAISSANCES).
 */
import { useMemo, useState } from "react";
import { useMagasin } from "../donnees/magasin";
import { useTablesCS } from "../hooks/useTablesCS";
import { anneesCouvertes, lireCsv, lireTableauNaissances, Naissances, totalParAn } from "../lib/naissances";
import { lireClasseurBrut } from "../technique/importConges";
import { actualiserNaissances, useNaissancesInsee } from "../technique/naissances";

const nf = (n: number) => n.toLocaleString("fr-FR");

export function BlocNaissances({ utilisees }: { utilisees: Naissances }) {
  const m = useMagasin();
  const insee = useNaissancesInsee();
  const tables = useTablesCS();
  const [lu, setLu] = useState<{ nom: string; n: Naissances } | null>(null);
  const [etat, setEtat] = useState("");
  const [envoi, setEnvoi] = useState(false);
  const annees = anneesCouvertes(utilisees);
  const total = useMemo(() => totalParAn(utilisees), [utilisees]);
  const dernieres = annees.slice(-4);

  const lire = async (f: File | undefined) => {
    setLu(null);
    setEtat("");
    if (!f) return;
    try {
      const octets = new Uint8Array(await f.arrayBuffer());
      const tableaux = /\.csv$|\.txt$/i.test(f.name) ? [lireCsv(new TextDecoder(octets[0] === 0xef ? "utf-8" : detecter(octets)).decode(octets))] : lireClasseurBrut(octets).map((x) => x.lignes);
      const n = tableaux.map((t) => lireTableauNaissances(t)).sort((a, b) => b.size - a.size)[0] ?? new Map();
      if (!n.size) return setEtat("Aucune commune d'Eure-et-Loir lue dans ce fichier : il faut une colonne de code commune (CODGEO, GEO…) et des années (NAISD24, 2024…, ou TIME_PERIOD et OBS_VALUE).");
      setLu({ nom: f.name, n });
    } catch {
      setEtat("Ce fichier n'a pas pu être lu (un .csv ou un .xlsx de l'Insee est attendu).");
    }
  };
  const enregistrer = async () => {
    if (!lu) return;
    setEnvoi(true);
    try {
      const lignes = [...lu.n].flatMap(([c, x]) => [...x].map(([a, v]) => ({ c, a, v })));
      const maintenant = Math.floor(Date.now() / 1000);
      for (let i = 0; i < lignes.length; i += 500) {
        const paquet = lignes.slice(i, i + 500);
        // Les naissances déjà importées sont remplacées, dans la même écriture que le premier paquet.
        const retrait = i === 0 && tables.naissances.ids.length ? [["BulkRemoveRecord", "Naissances", tables.naissances.ids]] : [];
        await m.ecrireAvecSignal([
          ...retrait,
          ["BulkAddRecord", "Naissances", paquet.map(() => null), { Commune: paquet.map((l) => l.c), Annee: paquet.map((l) => l.a), Naissances: paquet.map((l) => l.v), ImporteLe: paquet.map(() => maintenant), ImportePar: paquet.map(() => m.session.email) }],
        ] as never);
      }
      setEtat(`${nf(lu.n.size)} communes enregistrées pour toute l'équipe. La projection les utilise dès maintenant.`);
      setLu(null);
      tables.recharger();
    } catch {
      setEtat("L'enregistrement a échoué. Réessayez.");
    } finally {
      setEnvoi(false);
    }
  };

  return (
    <section className="pj-naissances">
      <h3 className="fr-h6">Les naissances par commune</h3>
      <p className="fr-text--sm">
        Les enfants qui entrent en PS à une rentrée sont nés trois ans plus tôt (deux pour la TPS). La PS et la TPS projetées suivent donc les <strong>naissances de la commune de l'école</strong> (Insee, naissances domiciliées), tempérées par celles du département pour une petite commune. Faute de naissances connues pour une année, la tendance de l'école prend le relais.
      </p>
      {annees.length ? (
        <p className="fr-text--sm">
          <strong>{nf(utilisees.size)} communes</strong>, de {annees[0]} à {annees[annees.length - 1]} ; dans le département : {dernieres.map((a) => `${nf(total.get(a) ?? 0)} en ${a}`).join(", ")}.
        </p>
      ) : (
        <p className="fr-text--sm"><strong>Aucune naissance connue pour l'instant</strong> : la PS suit la tendance de chaque école.</p>
      )}
      <p className="fr-text--xs texte-discret">
        {insee.enCours
          ? "Lecture auprès de l'Insee…"
          : insee.erreur
            ? `L'Insee n'a pas pu être lu (${insee.erreur}).${tables.naissances.n.size ? " Les naissances importées sont utilisées." : " Vous pouvez importer le fichier de l'Insee ci-dessous."}`
            : insee.luLe
              ? `Lues auprès de l'Insee le ${new Date(insee.luLe).toLocaleDateString("fr-FR")}${tables.naissances.n.size ? ", complétées par les naissances importées" : ""}.`
              : ""}
      </p>
      <div className="pj-naissances__actions">
        <button type="button" className="fr-btn fr-btn--sm fr-btn--secondary fr-btn--icon-left fr-icon-refresh-line" disabled={insee.enCours} onClick={() => void actualiserNaissances(true)}>
          Actualiser auprès de l'Insee
        </button>
      </div>
      <details className="pj-tiroir fr-mt-2w">
        <summary>Importer un fichier de l'Insee</summary>
        {tables.sansNaissances ? (
          <p className="fr-text--sm">Le document Grist n'a pas encore la table des naissances : un administrateur la crée avec « Mettre à jour le document » (Paramètres).</p>
        ) : (
          <>
            <p className="fr-text--sm">
              Si le site de l'Insee n'est pas joignable depuis votre poste : téléchargez sur insee.fr le fichier « Naissances de 2008 à … » (statistiques de l'état civil, communes), au format .csv ou .xlsx, puis choisissez-le ici. Les deux formes de l'Insee sont reconnues ; seules les communes d'Eure-et-Loir sont gardées. L'import remplace le précédent et sert à toute l'équipe.
            </p>
            <div className="fr-upload-group">
              <label className="fr-label" htmlFor="pj-naissances-fichier">Fichier des naissances<span className="fr-hint-text">.csv ou .xlsx</span></label>
              <input className="fr-upload" type="file" id="pj-naissances-fichier" accept=".csv,.txt,.xlsx" onChange={(e) => void lire(e.target.files?.[0])} />
            </div>
            {lu && (
              <div className="fr-mt-2w">
                <p className="fr-text--sm">
                  <strong>{lu.nom}</strong> : {nf(lu.n.size)} communes, {anneesCouvertes(lu.n)[0]} à {anneesCouvertes(lu.n).slice(-1)[0]}.
                </p>
                <button type="button" className="fr-btn fr-btn--sm" disabled={envoi} onClick={() => void enregistrer()}>{envoi ? "Enregistrement…" : "Enregistrer pour l'équipe"}</button>
              </div>
            )}
          </>
        )}
        {etat && <p className="fr-text--sm fr-mt-1w" role="status">{etat}</p>}
      </details>
    </section>
  );
}

/** L'encodage d'un CSV sans marque : UTF-8 s'il se lit sans erreur, sinon Windows-1252 (Excel). */
function detecter(octets: Uint8Array): string {
  try {
    new TextDecoder("utf-8", { fatal: true }).decode(octets);
    return "utf-8";
  } catch {
    return "windows-1252";
  }
}
