/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §BOITE-RELEVE — Version 0.22.0 : les adresses électroniques, téléphones et UAI d'un document,
 * en liste (§BOITE-COORDONNEES). Un UAI connu de l'annuaire est nommé. Les courriels se copient
 * d'un geste, séparés par des points-virgules, prêts pour le champ « À » d'un message.
 */
import { useEffect, useState } from "react";
import { Coordonnee, GenreCoordonnee, releverCoordonnees } from "../lib/coordonnees";
import { nomDerive } from "../lib/pages";
import { useAnnuaireOfficiel } from "../technique/annuaire";
import { classeur, telecharger } from "../technique/xlsx";
import { texteDuFichier } from "./Texte";
import { Avance, Depot, FichierChoisi, ProprietesOutil, useTravail } from "./commun";

const GROUPES: [GenreCoordonnee, string, string][] = [
  ["courriel", "Adresses électroniques", "fr-icon-mail-line"],
  ["telephone", "Téléphones", "fr-icon-phone-line"],
  ["uai", "UAI", "fr-icon-building-line"],
];

export default function Coordonnees({ fichiers }: ProprietesOutil) {
  const [fichier, setFichier] = useState<File | null>(fichiers[0] ?? null);
  const [releve, setReleve] = useState<Coordonnee[] | null>(null);
  const [copie, setCopie] = useState<string>("");
  const annuaire = useAnnuaireOfficiel();
  const t = useTravail();

  useEffect(() => {
    if (!fichier) return;
    setReleve(null);
    void t.lancer(async (surAvance) => setReleve(releverCoordonnees(await texteDuFichier(fichier, surAvance))));
  }, [fichier]); // eslint-disable-line react-hooks/exhaustive-deps

  const nomUai = (uai: string) => annuaire.fiches.find((f) => f.uai === uai)?.nom ?? "";
  const copier = (genre: GenreCoordonnee, valeurs: string[]) =>
    void navigator.clipboard.writeText(valeurs.join(genre === "courriel" ? "; " : "\n")).then(() => {
      setCopie(genre);
      window.setTimeout(() => setCopie(""), 2500);
    });
  const excel = () => {
    if (!releve || !fichier) return;
    const libelle = Object.fromEntries(GROUPES.map(([g, l]) => [g, l]));
    telecharger(classeur([{ nom: "Coordonnées", colonnes: ["Nature", "Valeur", "Établissement (annuaire)", "Ligne du document"], lignes: releve.map((c) => [libelle[c.genre], c.valeur, c.genre === "uai" ? nomUai(c.valeur) : "", c.ligne]) }]), nomDerive(fichier.name, "coordonnées", "xlsx"));
  };

  if (!fichier) return <Depot accepte={["pdf", "image"]} onFichiers={(f) => setFichier(f[0])} />;
  return (
    <>
      <FichierChoisi fichier={fichier} onChanger={() => setFichier(null)} />
      {t.avance && <Avance {...t.avance} />}
      {t.erreur && <p className="fr-error-text">{t.erreur}</p>}
      {releve && !releve.length && <p>Aucune adresse électronique, aucun téléphone ni UAI dans ce document.</p>}
      {releve && releve.length > 0 && (
        <>
          {GROUPES.map(([genre, titre, icone]) => {
            const liste = releve.filter((c) => c.genre === genre);
            if (!liste.length) return null;
            return (
              <section key={genre} className="releve fr-mb-3w">
                <div className="releve__tete">
                  <h3 className="fr-h6 fr-mb-0">
                    <span className={`${icone} fr-mr-1w`} aria-hidden="true" />
                    {titre} ({liste.length})
                  </h3>
                  <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary fr-icon-clipboard-line fr-btn--icon-left" onClick={() => copier(genre, liste.map((c) => c.valeur))}>
                    {copie === genre ? "Copié" : genre === "courriel" ? "Copier pour un message" : "Copier"}
                  </button>
                </div>
                <ul className="releve__liste">
                  {liste.map((c) => (
                    <li key={c.valeur}>
                      <span className="releve__valeur">{c.valeur}</span>
                      {c.genre === "uai" && nomUai(c.valeur) && <span className="releve__nom">{nomUai(c.valeur)}</span>}
                      <span className="releve__ligne" title="La ligne du document">{c.ligne}</span>
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
          <div className="outil-actions">
            <button type="button" className="fr-btn fr-btn--secondary fr-icon-download-line fr-btn--icon-left" onClick={excel}>
              Télécharger en Excel
            </button>
          </div>
        </>
      )}
    </>
  );
}
