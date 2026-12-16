/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §DESTINATAIRES-CHOIX — Version 0.51.0 : le choix des destinataires dans l'annuaire, sorti de
 * « Courriers » pour servir aussi au publipostage de « Rédiger » (§CHAMP-PUBLIPOSTAGE) : les mêmes
 * filtres, les mêmes listes, le même courrier par commune.
 */
import { useEffect, useMemo, useState } from "react";
import { useListesEtablissements } from "../hooks/useReperes";
import { useMagasin } from "../donnees/magasin";
import { zonesDepuisAnnuaire, zonesSecteurs } from "../lib/secteurs";
import { CATEGORIES, Categorie, Fiche, formuleAppel } from "../lib/annuaire";
import { Destinataire, Filtres, filtrer, OptionsFusion, Zones } from "../lib/publipostage";

/** Ce que le choix lit et modifie : les filtres, les fiches cochées, le courrier par commune. */
export interface SelectionDestinataires {
  filtres: Filtres;
  choisis: string[];
  parCommune: boolean;
}

const LIBELLES: Record<Categorie, [string, string]> = {
  ecole: ["école", "écoles"],
  college: ["collège", "collèges"],
  lycee: ["lycée", "lycées"],
  autre: ["service", "services"],
  mairie: ["mairie", "mairies"],
};
const pluriel = (n: number, c: Categorie) => `${n} ${LIBELLES[c][n > 1 ? 1 : 0]}`;

/** §COURRIERS-ETAPE-DESTINATAIRES */
export function EtapeDestinataires({ fiches, zones, b, maj, nb, sansMairie, options, campagne = false }: { fiches: Fiche[]; zones: Zones; b: SelectionDestinataires; maj: (x: Partial<SelectionDestinataires>) => void; nb: number; sansMairie: Fiche[]; options: OptionsFusion; /** 0.91.0 (§CAMPAGNES) : on choisit des destinataires, pas des courriers (ni courrier par commune). */ campagne?: boolean }) {
  const f = b.filtres;
  const setF = (x: Partial<Filtres>) => maj({ filtres: { ...f, ...x } });
  // 0.26.2 : une de mes listes comme filtre (§REPERES).
  const listes = useListesEtablissements(fiches);
  const dansListe = listes.find((l) => String(l.id) === f.liste)?.cles;
  const visibles = useMemo(() => filtrer(fiches, f, zones, dansListe).sort((a, c) => a.commune.localeCompare(c.commune, "fr") || a.nom.localeCompare(c.nom, "fr")), [fiches, f, zones, dansListe]);
  const choisis = useMemo(() => new Set(b.choisis), [b.choisis]);
  const cochesVisibles = visibles.filter((x) => choisis.has(x.cle)).length;
  const [nombre, setNombre] = useState(150);
  useEffect(() => setNombre(150), [f]);

  const options_ = useMemo(() => {
    const unique = (l: string[]) => [...new Set(l.filter(Boolean))].sort((a, c) => a.localeCompare(c, "fr", { numeric: true }));
    const secteurs = new Map<string, string>();
    for (const l of zones.secteurs.values()) for (const z of l) secteurs.set(z.cle, z.libelle);
    return {
      circonscriptions: unique(fiches.filter((x) => x.categorie === "ecole").map((x) => x.circonscription)),
      bassins: unique(fiches.map((x) => x.bassin)),
      secteurs: [...secteurs].sort((a, c) => a[1].localeCompare(c[1], "fr")),
      natures: unique(fiches.filter((x) => x.categorie === f.categorie).map((x) => x.nature)),
    };
  }, [fiches, zones, f.categorie]);

  const filtresActifs = !!(f.circonscription || f.bassin || f.secteur || f.statut || f.nature || f.recherche || f.liste);
  const basculer = (cle: string) => maj({ choisis: choisis.has(cle) ? b.choisis.filter((x) => x !== cle) : [...b.choisis, cle] });
  const toutCocher = () => maj({ choisis: [...new Set([...b.choisis, ...visibles.map((x) => x.cle)])] });
  const toutDecocher = () => {
    const v = new Set(visibles.map((x) => x.cle));
    maj({ choisis: b.choisis.filter((x) => !v.has(x)) });
  };
  const parCategorie = CATEGORIES.map((c) => ({ c, n: fiches.filter((x) => x.categorie === c.id && choisis.has(x.cle)).length })).filter((x) => x.n);
  const sansCivilite = fiches.filter((x) => choisis.has(x.cle) && !x.responsable?.civilite).length;

  return (
    <div className="courriers-destinataires">
      <div className="courriers-destinataires__principal">
        <ul className="fr-tags-group filtres-annuaire" aria-label="À qui écrivez-vous ?">
          {CATEGORIES.map((c) => {
            const n = fiches.filter((x) => x.categorie === c.id && choisis.has(x.cle)).length;
            return (
              <li key={c.id}>
                <button type="button" className={`fr-tag ${c.icone} fr-tag--icon-left`} aria-pressed={f.categorie === c.id} onClick={() => setF({ categorie: c.id, nature: "", statut: c.id === "mairie" ? "" : f.statut })}>
                  {c.libelle}{n ? <span className="pastille-compte" aria-label={`${n} cochés`}>{n}</span> : null}
                </button>
              </li>
            );
          })}
        </ul>

        <div className="courriers-filtres">
          <div className="fr-search-bar courriers-filtres__recherche" role="search">
            <label className="fr-label" htmlFor="courriers-recherche">Chercher</label>
            <input className="fr-input" id="courriers-recherche" type="search" placeholder="Nom, commune, UAI, nom d'une personne…" value={f.recherche} onChange={(e) => setF({ recherche: e.target.value })} />
          </div>
          <Choix id="f-circ" libelle="Circonscription" valeur={f.circonscription} options={options_.circonscriptions.map((x) => [x, x])} onChange={(v) => setF({ circonscription: v })} />
          {options_.secteurs.length > 0 && <Choix id="f-secteur" libelle="Secteur de collège" valeur={f.secteur} options={options_.secteurs} onChange={(v) => setF({ secteur: v })} />}
          <Choix id="f-bassin" libelle="Bassin" valeur={f.bassin} options={options_.bassins.map((x) => [x, x])} onChange={(v) => setF({ bassin: v })} />
          {f.categorie !== "mairie" && <Choix id="f-statut" libelle="Statut" valeur={f.statut} options={[["Public", "Public"], ["Privé", "Privé sous contrat"]]} onChange={(v) => setF({ statut: v as Filtres["statut"] })} />}
          {options_.natures.length > 1 && <Choix id="f-nature" libelle="Nature" valeur={f.nature} options={options_.natures.map((x) => [x, x])} onChange={(v) => setF({ nature: v })} />}
          {listes.length > 0 && <Choix id="f-liste" libelle="Une de mes listes" valeur={f.liste ?? ""} options={listes.map((l) => [String(l.id), `${l.nom} (${l.cles.size})`])} onChange={(v) => setF({ liste: v })} />}
          {filtresActifs && (
            <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline fr-icon-close-circle-line fr-btn--icon-left courriers-filtres__effacer" onClick={() => setF({ circonscription: "", bassin: "", secteur: "", statut: "", nature: "", recherche: "", liste: "" })}>
              Effacer les filtres
            </button>
          )}
        </div>

        <div className="courriers-liste__barre">
          <p className="fr-text--sm fr-mb-0" role="status">
            <strong>{pluriel(visibles.length, f.categorie)}</strong>{filtresActifs ? " pour ces filtres" : ""}{cochesVisibles ? ` · ${cochesVisibles} dans votre sélection` : ""}
          </p>
          <div className="courriers-liste__boutons">
            <button type="button" className="fr-btn fr-btn--sm fr-btn--secondary fr-icon-checkbox-circle-line fr-btn--icon-left" disabled={!visibles.length || cochesVisibles === visibles.length} onClick={toutCocher}>
              Tout cocher
            </button>
            <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary" disabled={!cochesVisibles} onClick={toutDecocher}>Tout décocher</button>
          </div>
        </div>

        {visibles.length === 0 ? (
          <p className="etat-vide">Personne ne correspond à ces filtres. Essayez d'en retirer un.</p>
        ) : (
          <ul className="courriers-liste">
            {visibles.slice(0, nombre).map((x) => {
              const civ = x.responsable?.civilite ?? "";
              return (
                <li key={x.cle} className={choisis.has(x.cle) ? "est-coche" : ""}>
                  <div className="fr-checkbox-group fr-checkbox-group--sm">
                    <input type="checkbox" id={`d-${x.cle}`} checked={choisis.has(x.cle)} onChange={() => basculer(x.cle)} />
                    <label className="fr-label" htmlFor={`d-${x.cle}`}>
                      <span className="courriers-liste__nom">{x.nom}</span>
                      <span className="fr-hint-text">
                        {x.commune}
                        {" · "}
                        {civ ? formuleAppel(x, civ, { maireAuMasculin: options.maireAuMasculin }) : <span className="badge-doux">civilité inconnue</span>}
                        {x.responsable?.nom ? ` (${x.responsable.nom})` : ""}
                      </span>
                    </label>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        {visibles.length > nombre && (
          <button type="button" className="fr-btn fr-btn--tertiary fr-mt-2w" onClick={() => setNombre(nombre + 150)}>Afficher les suivants ({visibles.length - nombre} restants)</button>
        )}
      </div>

      <aside className="courriers-destinataires__resume bloc" aria-label="Votre sélection">
        <h3 className="fr-h6 fr-mb-1w">Votre sélection</h3>
        {!b.choisis.length ? (
          <p className="fr-text--sm texte-discret">Cochez des écoles, des établissements ou des mairies : ils s'ajoutent ici, même si vous changez de filtre ou de catégorie.</p>
        ) : (
          <>
            <ul className="courriers-resume__liste">
              {parCategorie.map(({ c, n }) => (
                <li key={c.id}><span className={`${c.icone} fr-icon--sm`} aria-hidden="true" /> {pluriel(n, c.id)}</li>
              ))}
            </ul>
            {!campagne && (f.categorie !== "mairie" || b.parCommune) ? (
              <div className="fr-toggle fr-toggle--label-left courriers-resume__commune">
                <input type="checkbox" className="fr-toggle__input" id="par-commune" checked={b.parCommune} onChange={(e) => maj({ parCommune: e.target.checked })} />
                <label className="fr-toggle__label" htmlFor="par-commune">Écrire au maire de chaque commune</label>
                <p className="fr-hint-text fr-mt-1v">Un courrier par commune, adressé au maire, avec la liste des établissements cochés (champ «Établissements»).</p>
              </div>
            ) : null}
            <p className="courriers-resume__total">
              <span className="courriers-resume__nombre">{nb}</span> {campagne ? "destinataire" : "courrier"}{nb > 1 ? "s" : ""}
            </p>
            {sansCivilite > 0 && (
              <p className="fr-text--xs courriers-resume__note">
                <span className="fr-icon-info-line fr-icon--sm" aria-hidden="true" /> {sansCivilite} sans civilité connue : « Madame, Monsieur », et les accords sous leurs deux formes. On peut les compléter dans l'annuaire.
              </p>
            )}
            {sansMairie.length > 0 && (
              <p className="fr-text--xs courriers-resume__note courriers-resume__note--alerte">
                <span className="fr-icon-warning-line fr-icon--sm" aria-hidden="true" /> Mairie introuvable pour {sansMairie.map((x) => x.commune).filter((v, i, t) => t.indexOf(v) === i).join(", ")} : {sansMairie.length > 1 ? "ces établissements sont laissés" : "cet établissement est laissé"} de côté.
              </p>
            )}
            <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline fr-icon-delete-line fr-btn--icon-left fr-mt-1w" onClick={() => maj({ choisis: [] })}>Vider la sélection</button>
          </>
        )}
      </aside>
    </div>
  );
}

/** Un filtre en liste déroulante ; « Toutes » ne filtre pas. */
function Choix({ id, libelle, valeur, options, onChange }: { id: string; libelle: string; valeur: string; options: [string, string][]; onChange: (v: string) => void }) {
  return (
    <div className="fr-select-group courriers-filtres__choix">
      <label className="fr-label" htmlFor={id}>{libelle}</label>
      <select className={`fr-select${valeur ? " est-filtre" : ""}`} id={id} value={valeur} onChange={(e) => onChange(e.target.value)}>
        <option value="">Tous</option>
        {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
    </div>
  );
}

/** Passer d'un destinataire à l'autre : flèches et liste. */
export function NavigationDestinataires({ destinataires, indice, setIndice }: { destinataires: Destinataire[]; indice: number; setIndice: (i: number) => void }) {
  if (!destinataires.length) return <span className="fr-text--sm texte-discret">Aucun destinataire choisi</span>;
  const i = Math.min(indice, destinataires.length - 1);
  return (
    <div className="navigation-destinataires">
      <button type="button" className="ruban__bouton" aria-label="Destinataire précédent" title="Destinataire précédent" disabled={i === 0} onClick={() => setIndice(i - 1)}>
        <span className="fr-icon-arrow-left-s-line fr-icon--sm" aria-hidden="true" />
      </button>
      <select className="navigation-destinataires__liste" aria-label="Voir le courrier de" value={i} onChange={(e) => setIndice(Number(e.target.value))}>
        {destinataires.map((d, k) => <option key={d.cle} value={k}>{k + 1}. {d.fiche.nom}</option>)}
      </select>
      <span className="navigation-destinataires__compte fr-text--xs" aria-hidden="true">{i + 1} / {destinataires.length}</span>
      <button type="button" className="ruban__bouton" aria-label="Destinataire suivant" title="Destinataire suivant" disabled={i >= destinataires.length - 1} onClick={() => setIndice(i + 1)}>
        <span className="fr-icon-arrow-right-s-line fr-icon--sm" aria-hidden="true" />
      </button>
    </div>
  );
}

/** Les zones des filtres (secteurs de collège de la dernière année, circonscriptions, bassins). */
export function useZonesAnnuaire(fiches: Fiche[]): Zones {
  const m = useMagasin();
  return useMemo(() => {
    const annees = [...new Set(m.secteurs.map((s) => s.annee))].sort().reverse();
    return {
      secteurs: annees[0] ? zonesSecteurs(m.secteurs, annees[0], fiches.filter((f) => f.categorie === "college")) : new Map(),
      circonscriptions: zonesDepuisAnnuaire(fiches, "circonscription"),
      bassins: zonesDepuisAnnuaire(fiches, "bassin"),
    };
  }, [m.secteurs, fiches]);
}
