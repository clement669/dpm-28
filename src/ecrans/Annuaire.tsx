/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §ANNUAIRE-PAGE — L'annuaire : la recherche, la liste, et la fiche détaillée que chacun peut compléter.
 *
 * La fiche (FicheAnnuaire) est exportée : l'outil Carte l'ouvre aussi, depuis le détail d'un
 * établissement. Les corrections de l'équipe s'écrivent champ par champ dans la table Annuaire ; la
 * flèche de retour les efface, et la donnée officielle reparaît.
 */
import { SouvenirsAnnuaire } from "../components/SouvenirsAnnuaire";
import { EffectifsEcole } from "../components/EffectifsEcole";
import { Series, useSeries } from "../hooks/useSeries";
import { Badge, badgesEcole, evolution, pourcentage } from "../lib/historique";
import { Constat } from "../lib/constat";
import { ImportConstat } from "../components/ImportConstat";
import { FormEvent, KeyboardEvent, useEffect, useId, useMemo, useRef, useState } from "react";
import { BoutonsRepere } from "../components/Reperes";
import { repereFiche } from "../lib/reperes";
import { useListesEtablissements } from "../hooks/useReperes";
import { BoutonAide } from "../components/Aide";
import { CarteIGN } from "../components/CarteIGN";
import { FenetreCourriel } from "../components/Courriel";
import { ImportAnnuaire } from "../components/ImportAnnuaire";
import { PanneauLateral } from "../components/PanneauLateral";
import { useMagasin } from "../donnees/magasin";
import { estAdministrateur, nomAgent, trouverAgent } from "../lib/agents";
import {
  adressePostale, assembler, CATEGORIES, Categorie, ChampModifiable, Civilite, etablissementsDe, Fiche, formuleAppel, lienAppel, mairieDe, rechercher,
} from "../lib/annuaire";
import { horodatage } from "../lib/dates";
import { zonesSecteurs } from "../lib/secteurs";
import { aller, lienVers } from "../navigation";
import { actualiserAnnuaire, useAnnuaireOfficiel } from "../technique/annuaire";
import { useCommunes } from "../technique/geo";
import { usePrefixeSortie } from "../technique/telephone";
import { OptionAffichage, SelecteurAffichage } from "../components/SelecteurAffichage";

const PAR_PAGE = 60;

/** §ANNUAIRE-TRI — 0.33.0 : les ordres de la liste ; « pertinence » garde celui de la recherche. */
type Tri = "pertinence" | "nom" | "eleves" | "ed" | "evolution";
const TRIS: { id: Tri; libelle: string }[] = [
  { id: "pertinence", libelle: "Pertinence" },
  { id: "nom", libelle: "Nom" },
  { id: "eleves", libelle: "Nombre d'élèves" },
  { id: "ed", libelle: "Élèves par classe (E/D)" },
  { id: "evolution", libelle: "Évolution sur 3 ans" },
];

/** La valeur d'une école pour un tri chiffré (null : pas de chiffre, l'école va en fin de liste). */
function mesureDe(f: Fiche, tri: Tri, s: Series): number | null {
  const serie = f.uai ? s.parEcole.get(f.uai) : undefined;
  const d = serie?.[serie.length - 1];
  if (!d || d.an < s.derniere - 1) return null;
  if (tri === "eleves") return d.eleves;
  if (tri === "ed") return d.ed;
  if (tri === "evolution") return evolution(serie!, 3)?.taux ?? null;
  return null;
}

/** Le dernier constat de chaque école. */
function derniersConstats(constats: Constat[]): Map<string, Constat> {
  const r = new Map<string, Constat>();
  for (const c of constats) {
    const x = r.get(c.uai);
    if (!x || c.rentree > x.rentree) r.set(c.uai, c);
  }
  return r;
}

/** Les badges d'une fiche (écoles seulement). */
function badgesDe(f: Fiche, s: Series, constats: Map<string, Constat>): Badge[] {
  if (f.categorie !== "ecole" || !f.uai) return [];
  const serie = s.parEcole.get(f.uai);
  return badgesEcole(f.educationPrioritaire, serie?.[serie.length - 1], constats.get(f.uai));
}

export function BadgesEcole({ badges }: { badges: Badge[] }) {
  if (!badges.length) return null;
  return (
    <span className="badges-ecole">
      {badges.map((b) => (
        <span key={b.code} className={`badge-ecole badge-ecole--${b.code === "rep+" ? "rep-plus" : b.code}`} title={b.titre}>
          {b.libelle}
          <span className="fr-sr-only"> ({b.titre})</span>
        </span>
      ))}
    </span>
  );
}
export const icone = (c: Categorie) => CATEGORIES.find((x) => x.id === c)?.icone ?? "fr-icon-building-line";

/** Fiches de l'annuaire : sources officielles complétées par l'équipe (annuaire et carte). */
export function useFichesAnnuaire(): Fiche[] {
  const m = useMagasin();
  const officiel = useAnnuaireOfficiel();
  useEffect(() => {
    void actualiserAnnuaire();
  }, []);
  const nomDe = (email: string) => nomAgent(trouverAgent(m.agents, email)) || email;
  return useMemo(() => assembler(officiel.fiches, officiel.maires, m.annuaire, nomDe), [officiel.fiches, officiel.maires, m.annuaire, m.agents]); // eslint-disable-line react-hooks/exhaustive-deps
}

/** Annuaire : établissements scolaires et mairies d'Eure-et-Loir, complétés par l'équipe. */
export function Annuaire({ cle }: { cle?: string }) {
  const m = useMagasin();
  const officiel = useAnnuaireOfficiel();
  const [requete, setRequete] = useState("");
  const [categories, setCategories] = useState<Set<Categorie>>(new Set());
  const [nombre, setNombre] = useState(PAR_PAGE);
  const [importer, setImporter] = useState(false);
  const [importerConstat, setImporterConstat] = useState(false);

  const disparue = useFicheDisparue(cle);

  const fiches = useFichesAnnuaire();
  // 0.33.0 : les séries historiques (badges, tris) et l'ordre choisi, retenu sur le poste.
  const s = useSeries();
  const constatsRecents = useMemo(() => derniersConstats(m.constats), [m.constats]);
  const [tri, setTri] = useState<Tri>(() => {
    try {
      const t = localStorage.getItem("dpm-annuaire-tri") as Tri | null;
      return t && TRIS.some((x) => x.id === t) ? t : "pertinence";
    } catch {
      return "pertinence";
    }
  });
  const [croissant, setCroissant] = useState(() => {
    try {
      return localStorage.getItem("dpm-annuaire-ordre") === "croissant";
    } catch {
      return false;
    }
  });
  useEffect(() => setNombre(PAR_PAGE), [requete, categories, tri, croissant]);
  const choisirTri = (t: Tri, c = croissant) => {
    setTri(t);
    setCroissant(c);
    try {
      localStorage.setItem("dpm-annuaire-tri", t);
      localStorage.setItem("dpm-annuaire-ordre", c ? "croissant" : "decroissant");
    } catch {
      /* sans stockage, le choix vaut pour la session */
    }
  };
  // 0.26.0 : n'afficher que les favoris, ou une liste (§REPERES).
  const [liste, setListe] = useState(0);
  const listesFiches = useListesEtablissements(fiches);
  const dansListe = liste ? listesFiches.find((l) => l.id === liste)?.cles : undefined;
  const trouves = useMemo(() => rechercher(dansListe ? fiches.filter((f) => dansListe.has(f.cle)) : fiches, requete, categories), [fiches, requete, categories, dansListe]);
  const resultats = useMemo(() => {
    if (tri === "pertinence") return trouves;
    const sens = croissant ? 1 : -1;
    if (tri === "nom") return [...trouves].sort((a, b) => -sens * a.nom.localeCompare(b.nom, "fr"));
    const valeurs = new Map(trouves.map((f) => [f.cle, mesureDe(f, tri, s)]));
    return [...trouves].sort((a, b) => {
      const va = valeurs.get(a.cle) ?? null;
      const vb = valeurs.get(b.cle) ?? null;
      if (va === null || vb === null) return va === null ? (vb === null ? 0 : 1) : -1;
      return sens * (va - vb);
    });
  }, [trouves, tri, croissant, s]);
  const ouverte = cle ? fiches.find((f) => f.cle === cle) : undefined;
  const compte = (c: Categorie) => fiches.filter((f) => f.categorie === c).length;
  const basculer = (c: Categorie) => {
    const n = new Set(categories);
    if (n.has(c)) n.delete(c);
    else n.add(c);
    setCategories(n);
  };
  const ouvrir = (f: Fiche) => aller({ page: "annuaire", cle: f.cle });
  const admin = estAdministrateur(m.moiReel) && !m.enTantQue;
  const [vue, choisirVue] = useVueAnnuaire();
  const mesureAffichee = (f: Fiche) => {
    const v = tri === "eleves" || tri === "ed" || tri === "evolution" ? mesureDe(f, tri, s) : null;
    return {
      mesure: v === null ? "" : tri === "eleves" ? `${v.toLocaleString("fr-FR")} élèves` : tri === "ed" ? `${v.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} par classe` : `${pourcentage(v)} sur 3 ans`,
      sens: tri === "evolution" && v !== null ? (v > 0 ? "hausse" : v < 0 ? "baisse" : "") : "",
    };
  };

  return (
    <>
      <div className="entete-page entete-page--actions">
        <div>
          <h1 className="titre-page fr-mb-1w">Annuaire <BoutonAide cible="annuaire" /></h1>
          <p className="texte-intro texte-discret fr-mb-0">Écoles, collèges, lycées et mairies d'Eure-et-Loir, d'après les sources officielles ; l'équipe complète et corrige au fil de l'eau.</p>
        </div>
        {admin && (
          <div className="entete-page__boutons">
            <button type="button" className="fr-btn fr-btn--secondary fr-icon-upload-line fr-btn--icon-left" disabled={!fiches.length} onClick={() => setImporter(true)}>
              Importer des civilités
            </button>
            <button type="button" className="fr-btn fr-btn--secondary fr-icon-table-line fr-btn--icon-left" disabled={!fiches.length} onClick={() => setImporterConstat(true)}>
              Importer un constat
            </button>
          </div>
        )}
      </div>

      <RechercheAnnuaire requete={requete} onRequete={setRequete} suggestions={requete.trim() ? resultats.slice(0, 6) : []} onOuvrir={ouvrir} />

      <ul className="fr-tags-group filtres-annuaire" aria-label="Afficher">
        {CATEGORIES.map((c) => (
          <li key={c.id}>
            <button type="button" className={`fr-tag fr-tag--sm ${c.icone} fr-tag--icon-left`} aria-pressed={categories.has(c.id)} onClick={() => basculer(c.id)}>
              {c.libelle}{fiches.length ? ` (${compte(c.id)})` : ""}
            </button>
          </li>
        ))}
      </ul>

      {listesFiches.length > 0 && (
        <ul className="fr-tags-group filtres-annuaire filtres-annuaire--listes" aria-label="Mes listes">
          {listesFiches.map((l) => (
            <li key={l.id}>
              <button type="button" className={`fr-tag fr-tag--sm ${l.favoris ? "fr-icon-star-line" : "fr-icon-bookmark-line"} fr-tag--icon-left`} aria-pressed={liste === l.id} onClick={() => setListe(liste === l.id ? 0 : l.id)}>
                {l.nom} ({l.cles.size})
              </button>
            </li>
          ))}
          <li>
            <a className="fr-link fr-text--sm" href="#/listes">Mes listes</a>
          </li>
        </ul>
      )}

      {/* Lot L (§ANNUAIRE-SOUVENIRS) : sans recherche, les fiches récentes et celles de mes dossiers. */}
      {!requete.trim() && fiches.length > 0 && <SouvenirsAnnuaire fiches={fiches} />}
      <div className="annuaire-barre">
        <EtatSources />
        <a className="fr-link fr-icon-road-map-line fr-link--icon-left fr-text--sm" href="#/carte">Voir sur la carte</a>
      </div>

      {!fiches.length ? (
        officiel.enCours ? (
          <ul className="annuaire-liste annuaire-liste--attente" aria-busy="true" aria-label="Chargement de l'annuaire">
            {Array.from({ length: 6 }, (_, i) => <li key={i} className="ligne-annuaire ligne-annuaire--fantome" />)}
          </ul>
        ) : (
          <section className="bloc etat-vide-illustre">
            <span className="etat-vide-illustre__icone fr-icon-wifi-line" aria-hidden="true" />
            <p className="fr-mb-1w"><strong>L'annuaire n'a pas pu être chargé.</strong></p>
            <p className="texte-discret fr-mb-2w">Les sites officiels ne répondent pas depuis ce poste. Réessayez dans un instant.</p>
            <button type="button" className="fr-btn fr-btn--secondary" onClick={() => void actualiserAnnuaire(true)}>Réessayer</button>
          </section>
        )
      ) : resultats.length === 0 ? (
        <p className="etat-vide">Aucun résultat pour « {requete} ». Essayez le nom de la commune, l'UAI ou un mot du nom.</p>
      ) : (
        <>
          <div className="annuaire-tete-liste">
            <p className="fr-text--sm texte-discret fr-mb-0" role="status">
              {resultats.length} résultat{resultats.length > 1 ? "s" : ""}{requete.trim() ? ` pour « ${requete.trim()} »` : ""}
            </p>
            <div className="annuaire-tri">
              <label className="fr-text--sm" htmlFor="annuaire-tri">Trier par</label>
              <select id="annuaire-tri" className="fr-select fr-select--sm" value={tri} onChange={(e) => choisirTri(e.target.value as Tri, e.target.value === "nom")}>
                {TRIS.map((t) => <option key={t.id} value={t.id}>{t.libelle}</option>)}
              </select>
              {tri !== "pertinence" && (
                <button
                  type="button"
                  className={`fr-btn fr-btn--sm fr-btn--tertiary fr-btn--icon-left ${croissant ? "fr-icon-arrow-up-line" : "fr-icon-arrow-down-line"}`}
                  onClick={() => choisirTri(tri, !croissant)}
                  title="Inverser l'ordre"
                >
                  {tri === "nom" ? (croissant ? "A → Z" : "Z → A") : croissant ? "Croissant" : "Décroissant"}
                </button>
              )}
              {__POSTE__ && <SelecteurAffichage valeur={vue} onChanger={choisirVue} options={VUES_ANNUAIRE} />}
            </div>
          </div>
          {vue === "tableau" ? (
            <TableauAnnuaire fiches={resultats.slice(0, nombre)} mesure={mesureAffichee} onOuvrir={ouvrir} />
          ) : (
            <ul className={`annuaire-liste${vue === "liste" ? "" : ` annuaire-liste--${vue}`}`}>
              {resultats.slice(0, nombre).map((f) => (
                <LigneAnnuaire key={f.cle} fiche={f} badges={badgesDe(f, s, constatsRecents)} {...mesureAffichee(f)} onOuvrir={() => ouvrir(f)} />
              ))}
            </ul>
          )}
          {resultats.length > nombre && (
            <button type="button" className="fr-btn fr-btn--tertiary fr-mt-2w" onClick={() => setNombre(nombre + PAR_PAGE)}>
              Afficher les {Math.min(PAR_PAGE, resultats.length - nombre)} suivants ({resultats.length - nombre} restants)
            </button>
          )}
        </>
      )}

      {ouverte && <FicheAnnuaire fiche={ouverte} fiches={fiches} onFermer={() => aller({ page: "annuaire" })} onVoirCarte={ouverte.lat !== null ? () => aller({ page: "carte", cible: `fiche/${ouverte.cle}` }) : undefined} />}
      {cle && !ouverte && fiches.length > 0 && <FicheDisparue cle={cle} repere={disparue} onFermer={() => aller({ page: "annuaire" })} onChercher={(t) => { setRequete(t); aller({ page: "annuaire" }); }} />}
      {importer && <ImportAnnuaire fiches={fiches} onFermer={() => setImporter(false)} />}
      {importerConstat && <ImportConstat fiches={fiches} onFermer={() => setImporterConstat(false)} />}
    </>
  );
}

/**
 * §ANNUAIRE-VUES-POSTE — Lot B du logiciel pour Windows : l'annuaire en liste (comme dans le widget), en
 * grille de cartes, en liste compacte ou en tableau. Le choix est retenu sur le poste. Dans le widget,
 * le sélecteur n'apparaît pas et la liste reste la seule vue.
 */
type VueAnnuaire = "liste" | "grille" | "compacte" | "tableau";
const VUES_ANNUAIRE: OptionAffichage<VueAnnuaire>[] = [
  { valeur: "liste", libelle: "Liste", icone: "fr-icon-list-unordered" },
  { valeur: "grille", libelle: "Grille", icone: "fr-icon-layout-grid-line" },
  { valeur: "compacte", libelle: "Compacte", icone: "fr-icon-align-justify" },
  { valeur: "tableau", libelle: "Tableau", icone: "fr-icon-table-line" },
];
const CLE_VUE = "dpm-poste-annuaire-vue";

function useVueAnnuaire(): [VueAnnuaire, (v: VueAnnuaire) => void] {
  const [vue, setVue] = useState<VueAnnuaire>(() => {
    if (!__POSTE__) return "liste";
    try {
      const v = localStorage.getItem(CLE_VUE) as VueAnnuaire | null;
      return v && VUES_ANNUAIRE.some((o) => o.valeur === v) ? v : "liste";
    } catch {
      return "liste";
    }
  });
  const choisir = (v: VueAnnuaire) => {
    setVue(v);
    try {
      localStorage.setItem(CLE_VUE, v);
    } catch {
      /* le choix vaut pour la session */
    }
  };
  return [vue, choisir];
}

/** La vue Tableau : une ligne par fiche, le nom ouvre la fiche. */
function TableauAnnuaire({ fiches, mesure, onOuvrir }: { fiches: Fiche[]; mesure: (f: Fiche) => { mesure: string; sens: string }; onOuvrir: (f: Fiche) => void }) {
  const prefixe = usePrefixeSortie();
  const avecMesure = fiches.some((f) => mesure(f).mesure);
  return (
    <div className="fr-table fr-table--sm fr-table--no-caption tableau-annuaire">
      <div className="fr-table__wrapper">
        <div className="fr-table__container">
          <div className="fr-table__content">
            <table>
              <caption>Annuaire</caption>
              <thead>
                <tr>
                  <th scope="col">Nom</th>
                  <th scope="col">Nature</th>
                  <th scope="col">Commune</th>
                  <th scope="col">Responsable</th>
                  <th scope="col">Téléphone</th>
                  <th scope="col">Courriel</th>
                  {avecMesure && <th scope="col">Mesure</th>}
                </tr>
              </thead>
              <tbody>
                {fiches.map((f) => {
                  const r = f.responsable;
                  const m = mesure(f);
                  return (
                    <tr key={f.cle} className={`tableau-annuaire__ligne--${f.categorie}`}>
                      <td>
                        <button type="button" className="tableau-annuaire__nom" onClick={() => onOuvrir(f)}>
                          <span className={`${icone(f.categorie)} fr-icon--sm`} aria-hidden="true" /> {f.nom}
                        </button>
                      </td>
                      <td>{f.nature}{f.statut === "Privé" ? " privé" + (f.nature.startsWith("École") ? "e" : "") : ""}</td>
                      <td>{f.commune}{f.codePostal ? ` (${f.codePostal})` : ""}</td>
                      <td>{r ? `${r.civilite ? formuleAppel(f, r.civilite) : r.fonction}${r.nom ? ` · ${r.nom}` : ""}` : ""}</td>
                      <td className="tableau-annuaire__nowrap">{f.telephone && <a href={lienAppel(f.telephone, prefixe)} title={`Appeler le ${f.telephone}`}>{f.telephone}</a>}</td>
                      <td>{f.courriel && <a href={`mailto:${f.courriel}`}>{f.courriel}</a>}</td>
                      {avecMesure && <td className="tableau-annuaire__nowrap">{m.mesure && <span className={`ligne-annuaire__mesure${m.sens ? ` ligne-annuaire__mesure--${m.sens}` : ""}`}>{m.mesure}</span>}</td>}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}

/** Champ de recherche avec autocomplétion (flèches, Entrée, Échap). */
function RechercheAnnuaire({ requete, onRequete, suggestions, onOuvrir }: { requete: string; onRequete: (s: string) => void; suggestions: Fiche[]; onOuvrir: (f: Fiche) => void }) {
  const id = useId();
  const [ouverte, setOuverte] = useState(false);
  const [actif, setActif] = useState(-1);
  const champ = useRef<HTMLInputElement>(null);
  useEffect(() => setActif(-1), [requete]);
  useEffect(() => {
    // Raccourci : « / » place le curseur dans la recherche.
    const touche = (e: globalThis.KeyboardEvent) => {
      if (e.key === "/" && !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement)) {
        e.preventDefault();
        champ.current?.focus();
      }
    };
    document.addEventListener("keydown", touche);
    return () => document.removeEventListener("keydown", touche);
  }, []);
  const visible = ouverte && suggestions.length > 0;
  const clavier = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown" && suggestions.length) {
      e.preventDefault();
      setOuverte(true);
      setActif((actif + 1) % suggestions.length);
    } else if (e.key === "ArrowUp" && suggestions.length) {
      e.preventDefault();
      setActif(actif <= 0 ? suggestions.length - 1 : actif - 1);
    } else if (e.key === "Enter" && visible) {
      e.preventDefault();
      onOuvrir(suggestions[Math.max(0, actif)]);
      setOuverte(false);
    } else if (e.key === "Escape") {
      if (visible) setOuverte(false);
      else onRequete("");
    }
  };
  return (
    <div className="recherche-annuaire" role="search">
      <label className="fr-label fr-sr-only" htmlFor={`${id}-champ`}>Rechercher dans l'annuaire</label>
      <span className="recherche-annuaire__icone fr-icon-search-line" aria-hidden="true" />
      <input
        ref={champ}
        id={`${id}-champ`}
        className="fr-input recherche-annuaire__champ"
        type="search"
        role="combobox"
        aria-expanded={visible}
        aria-controls={`${id}-liste`}
        aria-autocomplete="list"
        aria-activedescendant={visible && actif >= 0 ? `${id}-s${actif}` : undefined}
        autoComplete="off"
        placeholder="École, commune, UAI, nom d'un directeur ou d'un maire…"
        value={requete}
        onChange={(e) => {
          onRequete(e.target.value);
          setOuverte(true);
        }}
        onFocus={() => setOuverte(true)}
        onBlur={() => window.setTimeout(() => setOuverte(false), 150)}
        onKeyDown={clavier}
      />
      <kbd className="touche recherche-annuaire__touche" aria-hidden="true">/</kbd>
      {visible && (
        <ul className="recherche-annuaire__suggestions" id={`${id}-liste`} role="listbox" aria-label="Suggestions">
          {suggestions.map((f, i) => (
            <li
              key={f.cle}
              id={`${id}-s${i}`}
              role="option"
              aria-selected={i === actif}
              className={i === actif ? "recherche-annuaire__suggestion--active" : ""}
              onMouseDown={(e) => {
                e.preventDefault();
                onOuvrir(f);
                setOuverte(false);
              }}
              onMouseEnter={() => setActif(i)}
            >
              <span className={`${icone(f.categorie)} fr-icon--sm`} aria-hidden="true" />
              <span className="recherche-annuaire__nom">{f.nom}</span>
              <span className="texte-discret fr-text--xs">{f.commune}{f.uai ? ` · ${f.uai}` : ""}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function EtatSources() {
  const o = useAnnuaireOfficiel();
  if (!o.luLe && !o.erreurs.length) return null;
  return (
    <p className="fr-text--xs texte-discret etat-sources-annuaire">
      <span className="fr-icon-database-line fr-icon--xs" aria-hidden="true" />{" "}
      {o.luLe ? `Sources officielles lues le ${new Date(o.luLe).toLocaleDateString("fr-FR")} à ${new Date(o.luLe).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}.` : ""}
      {o.erreurs.length > 0 && ` Sans réponse pour l'instant : ${o.erreurs.join(", ")} (les dernières données connues sont affichées).`}{" "}
      <button type="button" className="fr-link fr-text--xs" disabled={o.enCours} onClick={() => void actualiserAnnuaire(true)}>{o.enCours ? "Actualisation…" : "Actualiser"}</button>
    </p>
  );
}

/** Une ligne de résultat : l'essentiel, et les actions directes (appeler, écrire). */
function LigneAnnuaire({ fiche: f, badges = [], mesure = "", sens = "", onOuvrir }: { fiche: Fiche; badges?: Badge[]; mesure?: string; sens?: string; onOuvrir: () => void }) {
  const r = f.responsable;
  const prefixe = usePrefixeSortie();
  return (
    <li className={`ligne-annuaire ligne-annuaire--${f.categorie}`}>
      {/* 0.29.4 : plus d'aria-label, qui masquait le texte visible ; « ouvrir la fiche » est dit en fin de ligne. */}
      <button type="button" className="ligne-annuaire__principal" onClick={onOuvrir}>
        <span className={`ligne-annuaire__icone ${icone(f.categorie)}`} aria-hidden="true" />
        <span className="ligne-annuaire__texte">
          <span className="ligne-annuaire__nom">
            {f.nom}
            <BadgesEcole badges={badges} />
            {mesure && <span className={`ligne-annuaire__mesure${sens ? ` ligne-annuaire__mesure--${sens}` : ""}`}>{mesure}</span>}
          </span>
          <span className="ligne-annuaire__sous">
            {f.nature}{f.statut === "Privé" ? " privé" + (f.nature.startsWith("École") ? "e" : "") : ""} · {f.commune}{f.codePostal ? ` (${f.codePostal})` : ""}
          </span>
          {r ? (
            <span className="ligne-annuaire__responsable">
              <span className="fr-icon-user-line fr-icon--xs" aria-hidden="true" /> {r.civilite ? formuleAppel(f, r.civilite) : r.fonction}{r.nom ? ` · ${r.nom}` : ""}
            </span>
          ) : f.categorie !== "mairie" && f.categorie !== "autre" ? (
            <span className="ligne-annuaire__responsable ligne-annuaire__responsable--vide">Direction à compléter</span>
          ) : null}
        </span>
      <span className="fr-sr-only"> : ouvrir la fiche</span>
      </button>
      <span className="ligne-annuaire__actions">
        {f.telephone && (
          <a className="ligne-annuaire__action" href={lienAppel(f.telephone, prefixe)} title={`Appeler le ${f.telephone}${prefixe ? ` (avec le ${prefixe} de sortie)` : ""}`}>
            <span className="fr-icon-phone-line fr-icon--sm" aria-hidden="true" /> <span className="ligne-annuaire__numero">{f.telephone}</span>
          </a>
        )}
        {f.courriel && (
          <a className="ligne-annuaire__action ligne-annuaire__action--icone fr-icon-mail-line" href={`mailto:${f.courriel}`} title={`Écrire à ${f.courriel}`} aria-label={`Écrire à ${f.courriel}`} />
        )}
      </span>
    </li>
  );
}

// ---------------------------------------------------------------------------
// La fiche détaillée

export function FicheAnnuaire({ fiche: f, fiches, onFermer, onVoirCarte }: { fiche: Fiche; fiches: Fiche[]; onFermer: () => void; onVoirCarte?: () => void }) {
  const m = useMagasin();
  const prefixe = usePrefixeSortie();
  const [courriel, setCourriel] = useState(false);
  const [copie, setCopie] = useState("");
  const [erreur, setErreur] = useState("");
  const lecture = Boolean(m.enTantQue);
  const historique = useSeries();
  const constatsFiche = useMemo(() => derniersConstats(m.constats.filter((c) => c.uai === f.uai)), [m.constats, f.uai]);
  const mairie = f.categorie !== "mairie" ? mairieDe(fiches, f.codeCommune) : undefined;
  const pial = f.pial ? { uai: f.pial, fiche: fiches.find((x) => x.uai === f.pial) } : null;
  const epci = useCommunes().communes.find((c) => c.code === f.codeCommune)?.epci ?? null;
  const voisins = etablissementsDe(fiches, f.codeCommune).filter((x) => x.cle !== f.cle);
  // Collège(s) de secteur de la commune, d'après la dernière rentrée importée.
  const derniere = m.secteurs.reduce((a, s) => (s.annee > a ? s.annee : a), "");
  const secteur = derniere && f.categorie !== "college" && f.categorie !== "lycee" ? zonesSecteurs(m.secteurs, derniere, fiches).get(f.codeCommune) ?? [] : [];

  const enregistrer = async (valeurs: Partial<Record<ChampModifiable, string>>) => {
    setErreur("");
    const quand = Math.floor(Date.now() / 1000);
    const actions = Object.entries(valeurs).map(([champ, valeur]) => ["AddRecord", "Annuaire", null, { Cle: f.cle, Champ: champ, Valeur: (valeur ?? "").trim(), MajLe: quand, MajPar: m.session.email }]);
    if (!actions.length) return;
    try {
      await m.ecrireAvecSignal(actions as never);
    } catch (x) {
      setErreur(x instanceof Error ? x.message : "L'enregistrement n'a pas abouti. Réessayez dans un instant.");
    }
  };
  /** Revenir à la donnée officielle : on retire les corrections de ce champ. */
  const annulerCorrection = async (champ: ChampModifiable) => {
    const ids = m.annuaire.filter((c) => c.cle === f.cle && c.champ === champ).map((c) => c.id);
    if (!ids.length) return;
    try {
      await m.ecrireAvecSignal([["BulkRemoveRecord", "Annuaire", ids]] as never);
    } catch (x) {
      setErreur(x instanceof Error ? x.message : "L'opération n'a pas abouti.");
    }
  };
  const copier = async (texte: string, quoi: string) => {
    try {
      await navigator.clipboard.writeText(texte);
      setCopie(`${quoi} copiée.`);
    } catch {
      setCopie("La copie n'a pas été autorisée par le navigateur.");
    }
    window.setTimeout(() => setCopie(""), 2500);
  };

  // Une seule fenêtre à la fois : le courriel remplace la fiche le temps de sa rédaction.
  if (courriel) return <CourrielAnnuaire fiche={f} onFermer={() => setCourriel(false)} />;

  const sousTitre = [f.nature + (f.statut === "Privé" ? " (privé)" : ""), f.commune].filter(Boolean).join(" · ");
  return (
    <PanneauLateral titre={f.nom} sousTitre={sousTitre} onFermer={onFermer} actions={<BoutonsRepere repere={repereFiche(f)} />}>
      <div className="fiche-annuaire">
        {(f.uai || f.statut || f.educationPrioritaire || f.options.length > 0 || f.categorie === "ecole") && (
        <div className="fiche-annuaire__badges">
          {f.uai && <button type="button" className="badge badge--neutre badge--bouton" title="Copier l'UAI" onClick={() => void copier(f.uai, "L'UAI est")}>UAI {f.uai}</button>}
          {f.statut && <span className="badge badge--neutre">{f.statut}</span>}
          {f.educationPrioritaire && <span className="badge badge--info">{f.educationPrioritaire}</span>}
          <BadgesEcole badges={badgesDe(f, historique, constatsFiche).filter((b) => b.code !== "rep" && b.code !== "rep+" ? true : !f.educationPrioritaire)} />
          {f.options.map((o) => <span key={o} className="badge badge--neutre">{o}</span>)}
        </div>
        )}

        {erreur && <p className="fr-error-text" role="alert">{erreur}</p>}

        <Responsable fiche={f} lecture={lecture} onEnregistrer={enregistrer} onAnnuler={annulerCorrection} />

        <section className="fiche-annuaire__bloc" aria-labelledby="fa-coordonnees">
          <h3 className="fiche-annuaire__titre" id="fa-coordonnees">Coordonnées</h3>
          <div className="fiche-annuaire__adresse">
            <span className="fr-icon-map-pin-2-line fr-icon--sm" aria-hidden="true" />
            <address>
              {f.adresse.map((l) => <span key={l}>{l}<br /></span>)}
              {f.codePostal} {f.commune}
            </address>
            <span className="fiche-annuaire__boutons-adresse">
              <button type="button" className="fr-btn fr-btn--tertiary-no-outline fr-btn--sm fr-icon-clipboard-line fr-btn--icon-left" onClick={() => void copier(adressePostale(f), "L'adresse postale est")}>
                Copier l'adresse
              </button>
              {onVoirCarte && (
                <button type="button" className="fr-btn fr-btn--tertiary-no-outline fr-btn--sm fr-icon-map-pin-2-line fr-btn--icon-left" onClick={onVoirCarte}>
                  Voir sur la carte
                </button>
              )}
            </span>
          </div>
          {f.lat !== null && f.lon !== null && <CarteIGN lat={f.lat} lon={f.lon} libelle={f.nom} onAgrandir={onVoirCarte} />}
          <ChampAnnuaire fiche={f} champ="telephone" libelle="Téléphone" icone="fr-icon-phone-line" type="tel" lecture={lecture} onEnregistrer={enregistrer} onAnnuler={annulerCorrection}
            lien={f.telephone ? lienAppel(f.telephone, prefixe) : undefined} />
          <ChampAnnuaire fiche={f} champ="courriel" libelle="Courriel" icone="fr-icon-mail-line" type="email" lecture={lecture} onEnregistrer={enregistrer} onAnnuler={annulerCorrection}
            lien={f.courriel ? `mailto:${f.courriel}` : undefined} />
          <ChampAnnuaire fiche={f} champ="site" libelle="Site" icone="fr-icon-global-line" type="url" lecture={lecture} onEnregistrer={enregistrer} onAnnuler={annulerCorrection}
            lien={f.site ? (/^https?:/i.test(f.site) ? f.site : `https://${f.site}`) : undefined} externe />
          {copie && <p className="fr-text--xs texte-succes fr-mb-0" role="status">{copie}</p>}
        </section>

        {/* 0.30.0 : les effectifs du constat de rentrée (§CONSTAT-FICHE). */}
        <EffectifsEcole fiche={f} fiches={fiches} />

        {f.horaires.length > 0 && (
          <section className="fiche-annuaire__bloc" aria-labelledby="fa-horaires">
            <h3 className="fiche-annuaire__titre" id="fa-horaires">Horaires d'ouverture</h3>
            <dl className="fiche-annuaire__horaires">
              {f.horaires.map((h, i) => (
                <div key={i}>
                  <dt>{h.jours}</dt>
                  <dd>{h.heures || "—"}{h.commentaire && <span className="texte-discret fr-text--xs"><br />{h.commentaire}</span>}</dd>
                </div>
              ))}
            </dl>
          </section>
        )}

        {(f.circonscription || f.bassin || pial || epci || secteur.length > 0 || mairie || voisins.length > 0) && (
          <section className="fiche-annuaire__bloc" aria-labelledby="fa-autour">
            <h3 className="fiche-annuaire__titre" id="fa-autour">Autour</h3>
            {f.circonscription && <p className="fr-text--sm fr-mb-1w"><span className="texte-discret">Circonscription :</span> {f.circonscription}</p>}
            {f.bassin && <p className="fr-text--sm fr-mb-1w"><span className="texte-discret">Bassin de formation :</span> {f.bassin}</p>}
            {/* §ANNUAIRE-PIAL-EPCI — 0.45.0 : le PIAL (par l'établissement qui le pilote) et l'intercommunalité. */}
            {pial && (
              <p className="fr-text--sm fr-mb-1w">
                <span className="texte-discret">PIAL :</span>{" "}
                {pial.fiche ? (pial.fiche.cle === f.cle ? `piloté par cet établissement` : <a href={`#/annuaire/${encodeURIComponent(pial.fiche.cle)}`}>{pial.fiche.nom}</a>) : pial.uai}
              </p>
            )}
            {epci && <p className="fr-text--sm fr-mb-1w"><span className="texte-discret">Intercommunalité :</span> {epci.nom}</p>}
            {secteur.length > 0 && (
              <p className="fr-text--sm fr-mb-1w">
                <span className="texte-discret">{secteur.length > 1 ? `Collèges de secteur de la commune (rentrée ${derniere}, selon l'adresse) :` : `Collège de secteur de la commune (rentrée ${derniere}) :`}</span>{" "}
                {secteur.map((z, i) => {
                  const c = fiches.find((x) => x.uai === z.cle);
                  return <span key={z.cle}>{i > 0 && ", "}{c ? <a href={`#/annuaire/${encodeURIComponent(c.cle)}`}>{z.libelle}</a> : z.libelle}</span>;
                })}
                {onVoirCarte && <>{" · "}<a href={lienVers({ page: "carte", cible: secteur.length > 1 ? `commune/${f.codeCommune}/secteurs` : `zone/secteurs/${secteur[0].cle}` })}>voir {secteur.length > 1 ? "les secteurs" : "le secteur"} sur la carte</a></>}
              </p>
            )}
            <ul className="fiche-annuaire__liens">
              {mairie && (
                <li><a href={`#/annuaire/${encodeURIComponent(mairie.cle)}`}><span className={`${icone("mairie")} fr-icon--sm`} aria-hidden="true" /> {mairie.nom}{mairie.responsable?.civilite ? ` · ${formuleAppel(mairie, mairie.responsable.civilite)}` : ""}</a></li>
              )}
              {voisins.slice(0, 12).map((v) => (
                <li key={v.cle}><a href={`#/annuaire/${encodeURIComponent(v.cle)}`}><span className={`${icone(v.categorie)} fr-icon--sm`} aria-hidden="true" /> {v.nom}</a></li>
              ))}
            </ul>
            {voisins.length > 12 && <p className="fr-text--xs texte-discret">Et {voisins.length - 12} autres dans la commune.</p>}
          </section>
        )}

        <section className="fiche-annuaire__bloc" aria-labelledby="fa-note">
          <h3 className="fiche-annuaire__titre" id="fa-note">Note de l'équipe</h3>
          <ChampAnnuaire fiche={f} champ="note" libelle="Note" icone="fr-icon-chat-3-line" type="texte" lecture={lecture} onEnregistrer={enregistrer} onAnnuler={annulerCorrection}
            invitation="Ajouter une information utile (accès, interlocuteur, habitudes…)" />
        </section>

        <div className="fiche-annuaire__actions">
          {f.telephone && <a className="fr-btn fr-btn--secondary fr-icon-phone-line fr-btn--icon-left" href={lienAppel(f.telephone, prefixe)}>Appeler</a>}
          <button type="button" className="fr-btn fr-icon-mail-line fr-btn--icon-left" onClick={() => setCourriel(true)}>Écrire un courriel</button>
        </div>

        <p className="fr-text--xs texte-discret fiche-annuaire__sources">
          Sources : {f.categorie === "mairie" ? "annuaire de l'administration (Service-Public)" + (f.nature === "Mairie" ? ", Répertoire national des élus" : "") : "annuaire de l'éducation (ministère de l'Éducation nationale)"}
          {f.lienOfficiel && <> · <a href={f.lienOfficiel} target="_blank" rel="noopener noreferrer">Fiche Service-Public</a></>}
          {" "}· compléments de l'équipe.
        </p>
      </div>
    </PanneauLateral>
  );
}

/** Titre du bloc de la personne responsable, épicène tant que la civilité n'est pas connue. */
function titreResponsable(f: Fiche): string {
  if (f.categorie === "mairie") return f.nature === "Mairie déléguée" ? "Maire délégué ou déléguée" : "Maire";
  if (f.categorie === "college") return "Principal ou principale";
  if (f.categorie === "lycee") return "Proviseur ou proviseure";
  if (/circonscription/i.test(f.nature)) return "Inspecteur ou inspectrice";
  return "Direction";
}

function Provenance({ fiche: f, champ }: { fiche: Fiche; champ: ChampModifiable }) {
  const p = f.corrections[champ];
  if (!p) return null;
  return <span className="fiche-annuaire__provenance">Mis à jour par {p.par} le {horodatage(p.le)}</span>;
}

/** La personne responsable : civilité, nom, formule d'appel ; complétable par tous. */
function Responsable({ fiche: f, lecture, onEnregistrer, onAnnuler }: {
  fiche: Fiche; lecture: boolean; onEnregistrer: (v: Partial<Record<ChampModifiable, string>>) => Promise<void>; onAnnuler: (c: ChampModifiable) => Promise<void>;
}) {
  const r = f.responsable;
  const [edition, setEdition] = useState(false);
  const [civilite, setCivilite] = useState<Civilite>(r?.civilite ?? "");
  const [nom, setNom] = useState(r?.nom ?? "");
  useEffect(() => {
    setCivilite(f.responsable?.civilite ?? "");
    setNom(f.responsable?.nom ?? "");
    setEdition(false);
  }, [f.cle, f.responsable?.civilite, f.responsable?.nom]);
  if (f.categorie === "autre" && !r && lecture) return null;
  const titreBloc = titreResponsable(f);
  const valider = async (e: FormEvent) => {
    e.preventDefault();
    const v: Partial<Record<ChampModifiable, string>> = {};
    if (civilite !== (r?.civilite ?? "")) v.civilite = civilite;
    if (nom.trim() !== (r?.nom ?? "")) v.nom = nom.trim();
    await onEnregistrer(v);
    setEdition(false);
  };
  const officielMaire = f.categorie === "mairie" && f.nature === "Mairie" && !f.corrections.civilite && !f.corrections.nom && r;
  return (
    <section className="fiche-annuaire__bloc fiche-annuaire__responsable" aria-labelledby="fa-responsable">
      <h3 className="fiche-annuaire__titre" id="fa-responsable">{titreBloc}</h3>
      {edition ? (
        <form onSubmit={(e) => void valider(e)} className="fiche-annuaire__formulaire">
          <fieldset className="fr-fieldset fr-mb-0">
            <legend className="fr-sr-only">Civilité</legend>
            <div className="choix-civilite">
              {(["Madame", "Monsieur", ""] as Civilite[]).map((c) => (
                <button key={c || "x"} type="button" className="choix-civilite__option" aria-pressed={civilite === c} onClick={() => setCivilite(c)}>{c || "Je ne sais pas"}</button>
              ))}
            </div>
          </fieldset>
          <div className="fr-input-group fr-mb-1w">
            <label className="fr-label" htmlFor="fa-nom">Nom et prénom <span className="fr-hint-text">facultatif</span></label>
            <input id="fa-nom" className="fr-input" value={nom} maxLength={80} autoComplete="off" onChange={(e) => setNom(e.target.value)} />
          </div>
          <ul className="fr-btns-group fr-btns-group--inline-sm">
            <li><button type="button" className="fr-btn fr-btn--secondary fr-btn--sm" onClick={() => setEdition(false)}>Annuler</button></li>
            <li><button type="submit" className="fr-btn fr-btn--sm">Enregistrer pour l'équipe</button></li>
          </ul>
        </form>
      ) : r ? (
        <div className="fiche-annuaire__personne">
          <p className="fr-mb-0">
            <strong>{r.civilite ? formuleAppel(f, r.civilite) : r.fonction}</strong>
            {r.nom && <><br />{r.nom}</>}
          </p>

          {!lecture && (
            <span className="fiche-annuaire__boutons">
              <button type="button" className="bouton-icone fr-icon-edit-line" aria-label="Corriger" title="Corriger (pour toute l'équipe)" onClick={() => setEdition(true)} />
              {f.categorie === "mairie" && f.nature === "Mairie" && (f.corrections.civilite || f.corrections.nom) && (
                <button type="button" className="fr-btn fr-btn--tertiary-no-outline fr-btn--sm" onClick={() => void Promise.all([onAnnuler("civilite"), onAnnuler("nom")])}>Revenir au Répertoire des élus</button>
              )}
            </span>
          )}
          <span className="fiche-annuaire__provenance">
            {officielMaire ? "Répertoire national des élus" : f.corrections.civilite ? `Mis à jour par ${f.corrections.civilite.par} le ${horodatage(f.corrections.civilite.le)}` : f.corrections.nom ? `Mis à jour par ${f.corrections.nom.par} le ${horodatage(f.corrections.nom.le)}` : ""}
          </span>
        </div>
      ) : lecture ? (
        <p className="texte-discret fr-text--sm fr-mb-0">Non renseigné.</p>
      ) : (
        <button type="button" className="completer" onClick={() => setEdition(true)}>
          <span className="fr-icon-add-line fr-icon--sm" aria-hidden="true" /> {f.categorie === "mairie" ? "Qui est maire ? Compléter pour l'équipe" : "Qui dirige cet établissement ? Compléter pour l'équipe"}
        </button>
      )}
    </section>
  );
}

/** Un champ de coordonnées : lien direct, et correction à la volée pour toute l'équipe. */
function ChampAnnuaire({ fiche: f, champ, libelle, icone: ic, type, lien, externe, lecture, invitation, onEnregistrer, onAnnuler }: {
  fiche: Fiche; champ: ChampModifiable; libelle: string; icone: string; type: "tel" | "email" | "url" | "texte"; lien?: string; externe?: boolean; lecture: boolean; invitation?: string;
  onEnregistrer: (v: Partial<Record<ChampModifiable, string>>) => Promise<void>; onAnnuler: (c: ChampModifiable) => Promise<void>;
}) {
  const valeur = String(f[champ as keyof Fiche] ?? "");
  const [edition, setEdition] = useState(false);
  const [saisie, setSaisie] = useState(valeur);
  useEffect(() => {
    setSaisie(valeur);
    setEdition(false);
  }, [f.cle, valeur]);
  const valider = async (e: FormEvent) => {
    e.preventDefault();
    if (saisie.trim() !== valeur) await onEnregistrer({ [champ]: saisie });
    setEdition(false);
  };
  if (edition) {
    return (
      <form className="champ-annuaire champ-annuaire--edition" onSubmit={(e) => void valider(e)}>
        <span className={`${ic} fr-icon--sm`} aria-hidden="true" />
        <label className="fr-sr-only" htmlFor={`fa-${champ}`}>{libelle}</label>
        {type === "texte" ? (
          <textarea id={`fa-${champ}`} className="fr-input" rows={3} value={saisie} autoFocus onChange={(e) => setSaisie(e.target.value)} />
        ) : (
          <input id={`fa-${champ}`} className="fr-input" type={type === "tel" ? "tel" : type === "email" ? "email" : "url"} value={saisie} autoFocus onChange={(e) => setSaisie(e.target.value)} />
        )}
        <span className="champ-annuaire__boutons">
          <button type="submit" className="fr-btn fr-btn--sm">Enregistrer</button>
          <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline" onClick={() => setEdition(false)}>Annuler</button>
        </span>
      </form>
    );
  }
  return (
    <div className="champ-annuaire">
      <span className={`${ic} fr-icon--sm`} aria-hidden="true" />
      <span className="champ-annuaire__valeur">
        {valeur ? (
          lien ? (
            <a href={lien} {...(externe ? { target: "_blank", rel: "noopener noreferrer" } : {})}>{valeur}</a>
          ) : (
            <span className="champ-annuaire__texte">{valeur}</span>
          )
        ) : lecture ? (
          <span className="texte-discret">—</span>
        ) : (
          <button type="button" className="completer completer--petit" onClick={() => setEdition(true)}>{invitation ?? `Ajouter : ${libelle.toLowerCase()}`}</button>
        )}
        <Provenance fiche={f} champ={champ} />
      </span>
      {!lecture && valeur && (
        <span className="champ-annuaire__boutons">
          <button type="button" className="bouton-icone fr-icon-edit-line" aria-label={`Corriger : ${libelle.toLowerCase()}`} title="Corriger (pour toute l'équipe)" onClick={() => setEdition(true)} />
          {f.corrections[champ] && champ !== "note" && (
            <button type="button" className="bouton-icone fr-icon-arrow-go-back-line" aria-label="Revenir à la donnée officielle" title="Revenir à la donnée officielle" onClick={() => void onAnnuler(champ)} />
          )}
        </span>
      )}
    </div>
  );
}

/** Courriel à un établissement ou une mairie, avec la bonne formule d'appel. */
function CourrielAnnuaire({ fiche: f, onFermer }: { fiche: Fiche; onFermer: () => void }) {
  const m = useMagasin();
  const civ = f.responsable?.civilite ?? "";
  const formule = formuleAppel(f, civ);
  const signature = [nomAgent(m.moi), "Division de la prospective et des moyens", "DSDEN d'Eure-et-Loir"].filter(Boolean).join("\n");
  const corps = `${formule},\n\n\n\nJe vous prie d'agréer, ${formule}, l'expression de ma considération distinguée.\n\n${signature}`;
  const variante = civ === "Madame" && f.categorie === "mairie" ? { de: formule, vers: formuleAppel(f, civ, { maireAuMasculin: true }), libelle: `Écrire « ${formuleAppel(f, civ, { maireAuMasculin: true })} » partout dans ce courriel` } : undefined;
  return <FenetreCourriel courriel={{ objet: "", corps }} proposes={[]} preselection={[]} adresses={f.courriel ? [f.courriel] : []} variante={variante} onFermer={onFermer} />;
}

/** Ce que l'outil avait retenu d'une fiche disparue de l'annuaire (un repère posé quand elle existait). */
function useFicheDisparue(cle: string | undefined) {
  const m = useMagasin();
  return cle ? m.reperes.find((r) => r.type === "fiche" && r.cible.cle === cle) : undefined;
}

/**
 * §ANNUAIRE-FICHE-DISPARUE — 0.26.0 : un lien vers une fiche qui n'est plus dans l'annuaire officiel
 * (école fermée, fusionnée, renumérotée). Pas de page « introuvable » : ce que l'outil en savait,
 * et de quoi retrouver ce qui l'a remplacée.
 */
function FicheDisparue({ cle, repere, onFermer, onChercher }: { cle: string; repere?: { titre: string; detail: string }; onFermer: () => void; onChercher: (texte: string) => void }) {
  const titre = repere?.titre || cle.replace(/^uai:/, "UAI ");
  const commune = repere?.detail.split(" · ")[0] ?? "";
  return (
    <PanneauLateral titre={titre} sousTitre={repere?.detail} onFermer={onFermer}>
      <div className="fiche-annuaire">
        <div className="fr-alert fr-alert--info fr-alert--sm">
          <p>Cet établissement ne figure plus dans l'annuaire officiel : il a pu fermer, fusionner avec un autre ou changer d'UAI.</p>
        </div>
        {repere && <p className="fr-text--sm fr-mt-2w">L'outil en avait retenu ce nom et cette commune quand il a été enregistré dans une liste ou un dossier.</p>}
        {commune && (
          <button type="button" className="fr-btn fr-btn--secondary fr-btn--sm fr-icon-search-line fr-btn--icon-left fr-mt-1w" onClick={() => onChercher(commune)}>
            Voir les établissements de {commune}
          </button>
        )}
      </div>
    </PanneauLateral>
  );
}
