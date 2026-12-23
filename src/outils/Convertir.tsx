/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §BOITE-CONVERTIR — Version 0.99.0 : « Convertir un document ». On dépose un fichier ; l'outil
 * propose ce qu'il peut devenir (§CONVERSIONS), le plus demandé d'abord. Les conversions faites par
 * Word ou Excel ne marchent que dans le logiciel pour Windows : ailleurs, elles restent visibles,
 * grisées, avec la raison, pour qu'on sache qu'elles existent.
 */
import { useContext, useMemo, useState } from "react";
import { outil as trouverOutil } from "../lib/boiteOutils";
import { Conversion, conversionsPour, genreConversion, voirAussi } from "../lib/conversions";
import { dansLeLogiciel } from "../poste/pont";
import { Avance, ContexteEnchainement, Depot, FichierChoisi, ProprietesOutil, Resultat, useTravail } from "./commun";

const PAR: Record<Conversion["par"], string> = { navigateur: "", word: "Par Word", excel: "Par Excel" };

export default function Convertir({ fichiers: deposes }: ProprietesOutil) {
  const [fichiers, setFichiers] = useState<File[]>(deposes);
  const [choix, setChoix] = useState<Conversion | null>(null);
  const [sortie, setSortie] = useState<{ octets: Uint8Array; nom: string; type: string; note?: string; reserves?: string[] } | null>(null);
  const travail = useTravail();
  const enchainement = useContext(ContexteEnchainement);
  const logiciel = dansLeLogiciel();
  const premier = fichiers[0];
  const genre = premier ? genreConversion(premier) : null;
  // Plusieurs fichiers : seules des images se convertissent ensemble (en un PDF).
  const melange = fichiers.length > 1 && fichiers.some((f) => genreConversion(f) !== "image");
  const conversions = useMemo(() => (genre && !melange ? conversionsPour(genre, premier.name) : []), [genre, melange, premier]);
  const possible = (c: Conversion) => c.par === "navigateur" || logiciel;
  const choisie = choix && conversions.some((c) => c.vers === choix.vers) ? choix : (conversions.find(possible) ?? null);

  function changer(f: File[]) {
    setFichiers(f);
    setChoix(null);
    setSortie(null);
  }

  function lancer() {
    if (!choisie) return;
    setSortie(null);
    void travail.lancer(async (surAvance) => {
      const { convertir } = await import("../technique/conversions");
      const r = await convertir(fichiers, choisie, surAvance);
      setSortie({ octets: new Uint8Array(await r.fichier.arrayBuffer()), nom: r.fichier.name, type: r.fichier.type, note: r.note, reserves: r.reserves });
    });
  }

  if (!premier) return <Depot accepte={["pdf", "image", "tableau", "autre"]} plusieurs onFichiers={changer} />;
  const autres = genre ? voirAussi(genre).map((id) => trouverOutil(id)).filter((o) => o !== undefined) : [];
  return (
    <>
      <FichierChoisi fichier={premier} onChanger={() => changer([])} details={fichiers.length > 1 ? `et ${fichiers.length - 1} autre${fichiers.length > 2 ? "s" : ""}` : undefined} />
      {!genre && <p className="fr-error-text">Ce genre de fichier ne se convertit pas ici. L'outil prend les PDF, les images, les documents Word, OpenDocument ou RTF, les classeurs Excel et les textes (.txt, .md).</p>}
      {melange && <p className="fr-error-text">Plusieurs fichiers ne se convertissent ensemble que s'il s'agit d'images (elles deviennent un seul PDF). Déposez les autres un par un.</p>}
      {conversions.length > 0 && (
        <fieldset className="fr-fieldset fr-mb-2w" aria-describedby={!logiciel && conversions.some((c) => !possible(c)) ? "convertir-logiciel" : undefined}>
          <legend className="fr-fieldset__legend fr-text--md fr-mb-1w">{fichiers.length > 1 ? "Ces images deviennent…" : "Ce fichier devient…"}</legend>
          <div className="convertir-choix">
            {conversions.map((c) => {
              const ok = possible(c);
              const actif = choisie?.vers === c.vers;
              return (
                <button
                  key={c.vers}
                  type="button"
                  className={`convertir-carte${actif ? " convertir-carte--choisie" : ""}`}
                  aria-pressed={actif}
                  disabled={!ok}
                  onClick={() => {
                    setChoix(c);
                    setSortie(null);
                  }}
                >
                  <span className="convertir-carte__titre">
                    {c.libelle}
                    {PAR[c.par] && <span className="convertir-carte__par">{PAR[c.par]}</span>}
                  </span>
                  <span className="convertir-carte__aide">{ok ? c.aide : "Dans le logiciel pour Windows seulement."}</span>
                </button>
              );
            })}
          </div>
          {!logiciel && conversions.some((c) => !possible(c)) && (
            <p className="fr-hint-text fr-mt-1w" id="convertir-logiciel">
              Les conversions « Par Word » et « Par Excel » passent par le Word ou l'Excel de votre poste, sans les afficher : c'est la mise en page la plus fidèle. Ouvrez la boîte à outils dans le logiciel Pilotage DPM pour Windows.
            </p>
          )}
        </fieldset>
      )}
      {autres.length > 0 && enchainement && (
        <p className="fr-text--sm texte-discret">
          Voir aussi :{" "}
          {autres.map((o, i) => (
            <span key={o!.id}>
              {i > 0 && ", "}
              <button type="button" className="fr-link fr-text--sm" onClick={() => enchainement.ouvrir(o!.id, premier)}>
                {o!.titre}
              </button>
            </span>
          ))}
          .
        </p>
      )}
      <div className="outil-actions">
        <button type="button" className="fr-btn fr-icon-refresh-line fr-btn--icon-left" disabled={travail.occupe || !choisie} onClick={lancer}>
          {choisie ? `Convertir en ${choisie.libelle.replace(/^Images? /, "images ").replace(/^Word modifiable$/, "Word")}` : "Convertir"}
        </button>
      </div>
      {travail.avance && <Avance {...travail.avance} />}
      {travail.erreur && <p className="fr-error-text">{travail.erreur}</p>}
      {sortie && (
        <Resultat octets={sortie.octets} nom={sortie.nom} type={sortie.type} texteAuto={false}>
          {sortie.note && <p className="fr-text--xs texte-discret fr-mb-0 fr-mt-1v">{sortie.note}</p>}
          {sortie.reserves && sortie.reserves.length > 0 && (
            <div className="fr-text--sm fr-mt-1w fr-mb-0">
              <p className="fr-text--sm fr-mb-1v">À savoir (votre fichier d'origine n'est pas modifié) :</p>
              <ul className="fr-mb-0">{sortie.reserves.map((t) => <li key={t}>{t}</li>)}</ul>
            </div>
          )}
        </Resultat>
      )}
    </>
  );
}
