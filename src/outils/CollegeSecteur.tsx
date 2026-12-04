/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §BOITE-OUTIL-SECTEUR — Version 0.24.1 : la réponse rapide à deux questions fréquentes au
 * téléphone. « Quel est le collège de secteur de telle commune ? » (avec sa circonscription, son
 * bassin, ses écoles et sa mairie) et « Quelles communes relèvent de tel collège ? ». Les secteurs
 * sont ceux de la dernière rentrée importée dans l'outil Carte (§SECTEURS-ZONES).
 */
import { useMemo, useState } from "react";
import { etablissementsDe, mairieDe, normaliser } from "../lib/annuaire";
import { communesDe, communesDuSecteur, courrielsDe, libellesAnnuaire, valeursAnnuaire } from "../lib/annuaireOutils";
import { mettreEnForme } from "../lib/ecriture";
import { nettoyerCommune } from "../lib/secteurs";
import { lienVers } from "../navigation";
import { classeur, telecharger } from "../technique/xlsx";
import { AttenteAnnuaire, useAnnuaireOutils } from "./annuaire";
import type { ProprietesOutil } from "./commun";
import { BoutonCopier } from "./Copier";

export default function CollegeSecteur(_: ProprietesOutil) {
  const { fiches, zones, annee, secteurs, chargement } = useAnnuaireOutils();
  const [mode, setMode] = useState<"commune" | "college">("commune");
  const [requete, setRequete] = useState("");
  const [code, setCode] = useState("");
  const [college, setCollege] = useState("");
  const communes = useMemo(() => communesDe(fiches), [fiches]);
  // Le nom d'une commune : celui de l'annuaire, à défaut celui du fichier des secteurs, mis au propre.
  const nomCommune = useMemo(() => {
    const m = new Map(secteurs.filter((s) => s.codeCommune).map((s) => [s.codeCommune, mettreEnForme(nettoyerCommune(s.commune), "mots")]));
    for (const c of communes) m.set(c.code, c.nom);
    return m;
  }, [communes, secteurs]);
  const trouvees = useMemo(() => {
    const q = normaliser(requete);
    if (q.length < 2) return [];
    return communes.filter((c) => normaliser(c.nom).includes(q) || c.code.startsWith(q)).sort((a, b) => Number(!normaliser(b.nom).startsWith(q)) - Number(!normaliser(a.nom).startsWith(q))).slice(0, 8);
  }, [communes, requete]);
  const colleges = useMemo(() => {
    const m = new Map<string, string>();
    for (const l of zones.secteurs.values()) for (const z of l) m.set(z.cle, z.libelle);
    return [...m].sort((a, b) => a[1].localeCompare(b[1], "fr"));
  }, [zones]);

  if (chargement) return <AttenteAnnuaire />;
  const sansSecteurs = !annee;
  const secteur = code ? zones.secteurs.get(code) ?? [] : [];
  const circ = code ? zones.circonscriptions.get(code) ?? [] : [];
  const bassins = code ? zones.bassins.get(code) ?? [] : [];
  const ecoles = code ? etablissementsDe(fiches, code) : [];
  const mairie = code ? mairieDe(fiches, code) : undefined;
  const communesCollege = college ? communesDuSecteur(zones.secteurs, college).sort((a, b) => (nomCommune.get(a) ?? a).localeCompare(nomCommune.get(b) ?? b, "fr")) : [];
  const ecolesCollege = college ? fiches.filter((f) => f.categorie === "ecole" && communesCollege.includes(f.codeCommune)).sort((a, b) => a.commune.localeCompare(b.commune, "fr") || a.nom.localeCompare(b.nom, "fr")) : [];
  const partagees = communesCollege.filter((c) => (zones.secteurs.get(c) ?? []).length > 1);

  return (
    <>
      <fieldset className="fr-segmented fr-segmented--sm fr-mb-2w">
        <legend className="fr-segmented__legend fr-sr-only">Chercher à partir</legend>
        <div className="fr-segmented__elements">
          {(
            [
              ["commune", "D'une commune"],
              ["college", "D'un collège"],
            ] as const
          ).map(([v, l]) => (
            <div key={v} className="fr-segmented__element">
              <input type="radio" id={`secteur-mode-${v}`} name="secteur-mode" checked={mode === v} onChange={() => setMode(v)} />
              <label className="fr-label" htmlFor={`secteur-mode-${v}`}>{l}</label>
            </div>
          ))}
        </div>
      </fieldset>
      {sansSecteurs && (
        <div className="fr-alert fr-alert--info fr-alert--sm fr-mb-2w">
          <p>Les secteurs de collège n'ont pas encore été importés : l'administrateur les importe depuis l'outil Carte (bouton en bas du panneau). En attendant, circonscription, bassin et écoles s'affichent quand même.</p>
        </div>
      )}
      {mode === "commune" && (
        <>
          <div className="fr-search-bar fr-mb-1w" role="search">
            <label className="fr-label" htmlFor="secteur-commune">Commune</label>
            <input id="secteur-commune" className="fr-input" type="search" placeholder="Nom de la commune ou code INSEE" value={requete} onChange={(e) => { setRequete(e.target.value); setCode(""); }} />
          </div>
          {!code && trouvees.length > 0 && (
            <ul className="adresse-resultats">
              {trouvees.map((c) => (
                <li key={c.code}>
                  <button type="button" onClick={() => { setCode(c.code); setRequete(c.nom); }}>
                    <strong>{c.nom}</strong>
                    <span className="fr-hint-text">{c.code}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {!code && requete.trim().length >= 2 && !trouvees.length && <p className="fr-text--sm">Aucune commune d'Eure-et-Loir à ce nom.</p>}
          {code && (
            <div className="secteur-fiche">
              <h3 className="fr-h6 fr-mb-1w">{nomCommune.get(code)}</h3>
              <dl className="secteur-fiche__liste">
                {!sansSecteurs && (
                  <>
                    <dt>Collège de secteur{secteur.length > 1 ? "s" : ""}</dt>
                    <dd>
                      {secteur.length ? (
                        <>
                          {secteur.map((z) => z.libelle).join(" ; ")}
                          {secteur.length > 1 && <span className="fr-hint-text">Ville partagée : le secteur dépend de la rue.</span>}
                          <a className="fr-link fr-text--sm" href={lienVers({ page: "carte", cible: secteur.length > 1 ? `commune/${code}/secteurs` : `zone/secteurs/${secteur[0].cle}` })}>Voir sur la carte</a>
                        </>
                      ) : (
                        "Aucun pour la rentrée " + annee
                      )}
                    </dd>
                  </>
                )}
                <dt>Circonscription</dt>
                <dd>{circ.length ? circ.map((z) => z.libelle).join(" ; ") : "Inconnue (pas d'école publique dans la commune)"}</dd>
                {bassins.length > 0 && (
                  <>
                    <dt>Bassin</dt>
                    <dd>{bassins.map((z) => z.libelle).join(" ; ")}</dd>
                  </>
                )}
                <dt>Établissements</dt>
                <dd>
                  {ecoles.length ? (
                    <ul className="secteur-fiche__ecoles">
                      {ecoles.map((f) => <li key={f.cle}><a href={lienVers({ page: "annuaire", cle: f.cle })}>{f.nom}</a> <span className="fr-hint-text">{f.uai}{f.statut === "Privé" ? " · privé" : ""}</span></li>)}
                    </ul>
                  ) : (
                    "Aucun"
                  )}
                </dd>
                {mairie && (
                  <>
                    <dt>Mairie</dt>
                    <dd><a href={lienVers({ page: "annuaire", cle: mairie.cle })}>{mairie.nom}</a>{mairie.telephone && <span className="fr-hint-text">{mairie.telephone}</span>}</dd>
                  </>
                )}
              </dl>
            </div>
          )}
        </>
      )}
      {mode === "college" && !sansSecteurs && (
        <>
          <div className="fr-select-group">
            <label className="fr-label" htmlFor="secteur-college">Collège (rentrée {annee})</label>
            <select id="secteur-college" className="fr-select" value={college} onChange={(e) => setCollege(e.target.value)}>
              <option value="">Choisir un collège</option>
              {colleges.map(([cle, libelle]) => <option key={cle} value={cle}>{libelle}</option>)}
            </select>
          </div>
          {college && (
            <div className="secteur-fiche">
              <p className="fr-mb-1w"><strong>{communesCollege.length} commune{communesCollege.length > 1 ? "s" : ""}</strong>, {ecolesCollege.length} école{ecolesCollege.length > 1 ? "s" : ""}</p>
              <p className="fr-text--sm">{communesCollege.map((c) => `${nomCommune.get(c) ?? c}${partagees.includes(c) ? " (en partie)" : ""}`).join(", ")}</p>
              {partagees.length > 0 && <p className="fr-hint-text">« En partie » : ville partagée entre plusieurs collèges ; ses écoles sont toutes comptées ici.</p>}
              <div className="outil-actions">
                <BoutonCopier texte={communesCollege.map((c) => nomCommune.get(c) ?? c).join("\n")} libelle="Copier les communes" />
                {ecolesCollege.length > 0 && (
                  <>
                    <button
                      type="button"
                      className="fr-btn fr-btn--sm fr-btn--secondary fr-icon-download-line fr-btn--icon-left"
                      onClick={() => {
                        const champs = ["uai", "nom", "nature", "statut", "commune", "courriel", "circonscription"];
                        telecharger(classeur([{ nom: "Écoles du secteur", colonnes: libellesAnnuaire(champs), lignes: ecolesCollege.map((f) => valeursAnnuaire(f, champs)) }]), `Écoles du secteur - ${colleges.find((c) => c[0] === college)?.[1] ?? "collège"}.xlsx`);
                      }}
                    >
                      Écoles du secteur en Excel
                    </button>
                    <BoutonCopier texte={courrielsDe(ecolesCollege).join("; ")} libelle="Copier les courriels des écoles" />
                  </>
                )}
              </div>
            </div>
          )}
        </>
      )}
    </>
  );
}
