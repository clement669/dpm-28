/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §BOITE-OUTIL-LISTE-ETAB — Version 0.24.1 : une liste d'écoles, de collèges, de lycées ou de
 * mairies, filtrée comme dans les courriers (circonscription, secteur de collège, bassin, statut,
 * nature), en Excel avec les colonnes choisies, ou leurs adresses électroniques à coller dans le
 * champ « Cci » d'un message.
 */
import { useMemo, useState } from "react";
import { useListesEtablissements } from "../hooks/useReperes";
import { CATEGORIES } from "../lib/annuaire";
import { CHAMPS_ANNUAIRE, CHAMPS_PAR_DEFAUT, courrielsDe, libellesAnnuaire, valeursAnnuaire } from "../lib/annuaireOutils";
import { filtrer, Filtres, FILTRES_VIDES } from "../lib/publipostage";
import { classeur, telecharger } from "../technique/xlsx";
import { AttenteAnnuaire, useAnnuaireOutils } from "./annuaire";
import type { ProprietesOutil } from "./commun";
import { BoutonCopier } from "./Copier";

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

const SINGULIERS = { ecole: "école", college: "collège", lycee: "lycée", autre: "service", mairie: "mairie" };
const PLURIELS = { ecole: "écoles", college: "collèges", lycee: "lycées", autre: "services", mairie: "mairies" };

export default function ListeEtablissements(_: ProprietesOutil) {
  const { fiches, zones, chargement } = useAnnuaireOutils();
  const [f, setFiltres] = useState<Filtres>(FILTRES_VIDES);
  const [champs, setChamps] = useState<string[]>(CHAMPS_PAR_DEFAUT);
  const setF = (x: Partial<Filtres>) => setFiltres({ ...f, ...x });
  const listes = useListesEtablissements(fiches);
  const dansListe = listes.find((l) => String(l.id) === f.liste)?.cles;
  const visibles = useMemo(() => filtrer(fiches, f, zones, dansListe).sort((a, b) => a.commune.localeCompare(b.commune, "fr") || a.nom.localeCompare(b.nom, "fr")), [fiches, f, zones, dansListe]);
  const options = useMemo(() => {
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
  const courriels = courrielsDe(visibles);
  const categorie = CATEGORIES.find((c) => c.id === f.categorie)!;

  const exporter = () => {
    const nom = `${categorie.libelle}${f.circonscription ? ` - ${f.circonscription}` : ""}${f.secteur ? ` - ${options.secteurs.find((s) => s[0] === f.secteur)?.[1] ?? ""}` : ""}`;
    telecharger(classeur([{ nom: categorie.libelle, colonnes: libellesAnnuaire(champs), lignes: visibles.map((x) => valeursAnnuaire(x, champs)) }]), `${nom}.xlsx`);
  };

  if (chargement) return <AttenteAnnuaire />;
  return (
    <>
      <ul className="fr-tags-group filtres-annuaire" aria-label="Quels établissements ?">
        {CATEGORIES.map((c) => (
          <li key={c.id}>
            <button type="button" className={`fr-tag ${c.icone} fr-tag--icon-left`} aria-pressed={f.categorie === c.id} onClick={() => setF({ categorie: c.id, nature: "", statut: c.id === "mairie" ? "" : f.statut })}>
              {c.libelle}
            </button>
          </li>
        ))}
      </ul>
      <div className="courriers-filtres">
        <div className="fr-search-bar courriers-filtres__recherche" role="search">
          <label className="fr-label" htmlFor="liste-recherche">Chercher</label>
          <input className="fr-input" id="liste-recherche" type="search" placeholder="Nom, commune, UAI…" value={f.recherche} onChange={(e) => setF({ recherche: e.target.value })} />
        </div>
        <Choix id="liste-circ" libelle="Circonscription" valeur={f.circonscription} options={options.circonscriptions.map((x) => [x, x])} onChange={(v) => setF({ circonscription: v })} />
        {options.secteurs.length > 0 && <Choix id="liste-secteur" libelle="Secteur de collège" valeur={f.secteur} options={options.secteurs} onChange={(v) => setF({ secteur: v })} />}
        <Choix id="liste-bassin" libelle="Bassin" valeur={f.bassin} options={options.bassins.map((x) => [x, x])} onChange={(v) => setF({ bassin: v })} />
        {f.categorie !== "mairie" && <Choix id="liste-statut" libelle="Statut" valeur={f.statut} options={[["Public", "Public"], ["Privé", "Privé sous contrat"]]} onChange={(v) => setF({ statut: v as Filtres["statut"] })} />}
        {options.natures.length > 1 && <Choix id="liste-nature" libelle="Nature" valeur={f.nature} options={options.natures.map((x) => [x, x])} onChange={(v) => setF({ nature: v })} />}
        {listes.length > 0 && <Choix id="liste-liste" libelle="Une de mes listes" valeur={f.liste} options={listes.map((l) => [String(l.id), `${l.nom} (${l.cles.size})`])} onChange={(v) => setF({ liste: v })} />}
      </div>
      <p className="fr-text--sm fr-mb-1w" role="status">
        <strong>{visibles.length} {(visibles.length > 1 ? PLURIELS : SINGULIERS)[f.categorie]}</strong>
        {courriels.length < visibles.length && visibles.length ? ` · ${visibles.length - courriels.length} sans adresse électronique` : ""}
      </p>
      {visibles.length > 0 && (
        <>
          <ul className="liste-etablissements">
            {visibles.slice(0, 8).map((x) => (
              <li key={x.cle}>
                <strong>{x.nom}</strong> <span className="fr-hint-text">{[x.uai, x.commune].filter(Boolean).join(" · ")}</span>
              </li>
            ))}
            {visibles.length > 8 && <li className="fr-hint-text">… et {visibles.length - 8} de plus</li>}
          </ul>
          <details className="liste-champs">
            <summary className="fr-text--sm">Colonnes du tableau ({champs.length})</summary>
            <div className="dedoublonner-colonnes fr-mt-1w">
              {CHAMPS_ANNUAIRE.map((c) => (
                <div key={c.id} className="fr-checkbox-group fr-checkbox-group--sm">
                  <input
                    type="checkbox"
                    id={`liste-champ-${c.id}`}
                    checked={champs.includes(c.id)}
                    onChange={(e) => setChamps(e.target.checked ? CHAMPS_ANNUAIRE.map((x) => x.id).filter((id) => id === c.id || champs.includes(id)) : champs.filter((x) => x !== c.id))}
                  />
                  <label className="fr-label" htmlFor={`liste-champ-${c.id}`}>{c.libelle}</label>
                </div>
              ))}
            </div>
          </details>
          <div className="outil-actions">
            <button type="button" className="fr-btn fr-icon-download-line fr-btn--icon-left" disabled={!champs.length} onClick={exporter}>Télécharger en Excel</button>
            {courriels.length > 0 && <BoutonCopier texte={courriels.join("; ")} libelle={`Copier les ${courriels.length} adresses électroniques`} petit={false} />}
          </div>
          <p className="fr-hint-text">Les adresses se collent dans le champ « Cci » de votre messagerie : chaque destinataire ne voit pas les autres.</p>
        </>
      )}
    </>
  );
}
