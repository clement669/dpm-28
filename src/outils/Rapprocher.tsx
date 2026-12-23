/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §BOITE-OUTIL-RAPPROCHER — Version 0.109.0 : « Rapprocher deux tableaux » (première étape de la suite
 * bureautique). On dépose le tableau à compléter et celui où chercher ; l'outil devine la colonne commune
 * (§RAPPROCHER-DEVINER), dit combien de lignes se retrouvent, propose les écritures voisines, et rend un
 * classeur Excel avec de vraies formules RECHERCHEX (§RAPPROCHER-CLASSEUR), recalculées avant d'être remises
 * (§CALCUL-CONTROLE).
 *
 * L'écran se lit de haut en bas, en phrases : les deux tableaux, ce qui les relie, ce qui ne se retrouve pas,
 * ce qu'on rapporte, le résultat. Chaque étape n'apparaît que lorsqu'elle a un sens.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { Piste } from "../components/Matiere";
import type { Fiche } from "../lib/annuaire";
import { CHAMPS_ANNUAIRE } from "../lib/annuaireOutils";
import { lireCsv } from "../lib/listes";
import { Chercheur, chercheur, colonneNumerique, Decisions, devinerPaires, Mode, modeParDefaut, Paire, probable, Proche, Rapport, rapportsParDefaut, Rapprochement, rapprocherTableaux } from "../lib/rapprochement";
import { Demande, feuillesRapprochement, formuleLisible, modesPossibles, phraseFormule, phraseStatut, planifier, titresResultat, valeurRapportee } from "../lib/rapprochementClasseur";
import { estVide, FeuilleTypee, ligneTitres, Tableau, tableauDe, texteValeur, typerTextes } from "../lib/tableauType";
import type { Controle } from "../technique/calcul";
import { sansExtension } from "../technique/tableurs";
import { classeur } from "../technique/xlsx";
import { useAnnuaireOutils } from "./annuaire";
import { Avance, Depot, messageErreur, ProprietesOutil, Resultat, useTravail } from "./commun";
import { BoutonCopier } from "./Copier";

/** D'où vient un tableau : un fichier, l'annuaire ou un collage ; la feuille choisie et sa ligne de titres. */
interface Source {
  genre: "fichier" | "annuaire" | "collage";
  nom: string;
  feuilles: FeuilleTypee[];
  feuille: number;
  titres: number;
}

const nombre = (n: number) => n.toLocaleString("fr-FR");
const pluriel = (n: number, mot: string) => `${nombre(n)} ${mot}${n > 1 ? "s" : ""}`;

const avecFeuille = (s: Omit<Source, "feuille" | "titres">, feuille: number): Source => ({ ...s, feuille, titres: ligneTitres(s.feuilles[feuille].lignes) });

function tableauSource(s: Source): Tableau {
  const f = s.feuilles[s.feuille];
  // « Feuil1 » ne dit rien : le nom du fichier parle mieux.
  const nom = s.feuilles.length === 1 || /^(feuil|sheet|feuille)\s?\d*$/i.test(f.nom) ? sansExtension(s.nom) : f.nom;
  return { ...tableauDe(f, s.titres), nom };
}

/** §RAPPROCHER-ANNUAIRE — L'annuaire de l'outil, comme un classeur à deux feuilles. */
function sourceAnnuaire(fiches: Fiche[]): Source {
  const champs = CHAMPS_ANNUAIRE.filter((c) => c.id !== "blocAdresse");
  const feuille = (nom: string, l: Fiche[]): FeuilleTypee => ({ nom, lignes: [champs.map((c) => c.libelle), ...l.map((f) => champs.map((c) => c.valeur(f) || null))] });
  const feuilles = [feuille("Annuaire", fiches.filter((f) => f.categorie !== "mairie")), feuille("Mairies", fiches.filter((f) => f.categorie === "mairie"))].filter((f) => f.lignes.length > 1);
  return { genre: "annuaire", nom: "Annuaire de l'outil", feuilles, feuille: 0, titres: 0 };
}

/** Un des deux tableaux : le choisir, puis dire sa feuille et sa ligne de titres. */
function Emplacement({ role, titre, aide, source, tableau, onSource, annuaire, voisine }: {
  role: "a" | "b";
  titre: string;
  aide: string;
  source: Source | null;
  tableau: Tableau | null;
  onSource: (s: Source | null) => void;
  annuaire?: () => Source;
  /** L'autre tableau, quand son classeur a d'autres feuilles. */
  voisine?: Source;
}) {
  const { avance, erreur, lancer } = useTravail();
  const [collage, setCollage] = useState<string | null>(null);
  const [illisible, setIllisible] = useState("");
  const lire = (f: File) =>
    void lancer(async (dire) => {
      setIllisible("");
      dire("Lecture du tableau…");
      const { lireFichierType } = await import("../technique/classeurType");
      try {
        return avecFeuille({ genre: "fichier", nom: f.name, feuilles: await lireFichierType(f) }, 0);
      } catch (e) {
        setIllisible(e instanceof Error ? e.message : messageErreur(e));
        return null;
      }
    }).then((s) => s && onSource(s));
  const coller = (t: string) => {
    const lignes = lireCsv(t, "\t");
    if (lignes.length) onSource(avecFeuille({ genre: "collage", nom: "Tableau collé", feuilles: [{ nom: "Tableau collé", lignes: typerTextes(lignes) }] }, 0));
  };
  const f = source?.feuilles[source.feuille];
  return (
    <section className="rapprocher-emplacement m-surface" aria-label={titre}>
      <h3 className="rapprocher-emplacement__titre">
        <span className="rapprocher-lettre" aria-hidden="true">{role.toUpperCase()}</span>
        {titre}
      </h3>
      {source && f && tableau ? (
        <>
          <p className="rapprocher-emplacement__nom">
            <span className={source.genre === "annuaire" ? "fr-icon-building-line" : "fr-icon-table-line"} aria-hidden="true" />
            <span>
              <strong>{source.nom}</strong>
              <span className="fr-hint-text">{pluriel(tableau.lignes.length, "ligne")}, {pluriel(tableau.titres.length, "colonne")}</span>
            </span>
          </p>
          <div className="rapprocher-lecture">
            {source.feuilles.length > 1 && (
              <div className="fr-select-group">
                <label className="fr-label" htmlFor={`rapprocher-feuille-${role}`}>Feuille</label>
                <select id={`rapprocher-feuille-${role}`} className="fr-select" value={source.feuille} onChange={(e) => onSource(avecFeuille(source, Number(e.target.value)))}>
                  {source.feuilles.map((x, i) => <option key={i} value={i}>{x.nom}</option>)}
                </select>
              </div>
            )}
            {source.genre !== "annuaire" && (
              <div className="fr-select-group">
                <label className="fr-label" htmlFor={`rapprocher-titres-${role}`}>Titres des colonnes</label>
                <select id={`rapprocher-titres-${role}`} className="fr-select" value={source.titres} onChange={(e) => onSource({ ...source, titres: Number(e.target.value) })}>
                  <option value={-1}>Pas de titres</option>
                  {f.lignes.slice(0, 15).map((l, i) => (l.some((c) => !estVide(c)) ? <option key={i} value={i}>Ligne {i + 1} : {l.filter((c) => !estVide(c)).slice(0, 4).map(texteValeur).join(", ").slice(0, 60)}</option> : null))}
                </select>
              </div>
            )}
          </div>
          <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline fr-icon-refresh-line fr-btn--icon-left" onClick={() => onSource(null)}>Changer de tableau</button>
        </>
      ) : avance ? (
        <Avance message={avance.message} part={0.6} />
      ) : (
        <>
          <p className="fr-text--sm texte-discret fr-mb-1w">{aide}</p>
          {collage === null ? (
            <>
              <Depot accepte={["tableau"]} onFichiers={(l) => lire(l[0])} />
              <ul className="rapprocher-autres">
                {voisine && (
                  <li>
                    <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary fr-icon-file-line fr-btn--icon-left" onClick={() => onSource(avecFeuille(voisine, voisine.feuille === 0 ? 1 : 0))}>Une autre feuille de « {voisine.nom} »</button>
                  </li>
                )}
                {annuaire && (
                  <li>
                    <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary fr-icon-building-line fr-btn--icon-left" onClick={() => onSource(annuaire())}>L'annuaire de l'outil</button>
                  </li>
                )}
                <li>
                  <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary fr-icon-clipboard-line fr-btn--icon-left" onClick={() => setCollage("")}>Coller depuis Excel</button>
                </li>
              </ul>
            </>
          ) : (
            <div className="fr-input-group">
              <label className="fr-label" htmlFor={`rapprocher-collage-${role}`}>Collez ici vos cellules<span className="fr-hint-text">Copiées dans Excel avec leur ligne de titres (Ctrl + V).</span></label>
              <textarea id={`rapprocher-collage-${role}`} className="fr-input" rows={5} autoFocus value={collage} onChange={(e) => setCollage(e.target.value)} onPaste={(e) => { const t = e.clipboardData.getData("text/plain"); if (t.trim() && !collage) { e.preventDefault(); coller(t); } }} />
              <div className="rapprocher-ligne fr-mt-1w">
                <button type="button" className="fr-btn fr-btn--sm" disabled={!collage.trim()} onClick={() => coller(collage)}>Utiliser ces cellules</button>
                <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline" onClick={() => setCollage(null)}>Annuler</button>
              </div>
            </div>
          )}
          {(illisible || erreur) && <p className="fr-error-text">{illisible || erreur}</p>}
        </>
      )}
    </section>
  );
}

/** Une valeur du tableau A sans réponse : ses voisines, ou une recherche à la main. */
function SansReponse({ cle, libelle, combien, voisines, montrer, moteur, choisie, onChoisir }: {
  cle: string;
  libelle: string;
  combien: number;
  voisines: Proche[];
  montrer: (cle: string) => string;
  moteur: Chercheur;
  choisie?: string;
  onChoisir: (cible: string | null) => void;
}) {
  const [cherche, setCherche] = useState<string | null>(null);
  const trouvees = cherche === null ? [] : moteur.chercher(cherche);
  return (
    <li className={`rapprocher-voisine${choisie ? " rapprocher-voisine--faite" : ""}`}>
      <div className="rapprocher-voisine__qui">
        <strong>{libelle}</strong>
        {combien > 1 && <span className="fr-hint-text">{pluriel(combien, "ligne")}</span>}
      </div>
      <span className="fr-icon-arrow-right-line fr-icon--sm rapprocher-voisine__fleche" aria-hidden="true" />
      <div className="rapprocher-voisine__choix">
        {choisie ? (
          <>
            <span className="rapprocher-choisie"><span className="fr-icon-check-line fr-icon--xs" aria-hidden="true" /> {montrer(choisie)}</span>
            <button type="button" className="fr-link fr-text--sm" aria-label={`Annuler le choix pour ${libelle}`} onClick={() => onChoisir(null)}>Annuler</button>
          </>
        ) : cherche === null ? (
          <>
            {voisines.map((v) => (
              <button key={v.cle} type="button" className="rapprocher-proposition" title={`« ${libelle} » est « ${montrer(v.cle)} »`} onClick={() => onChoisir(v.cle)}>{montrer(v.cle)}</button>
            ))}
            {!voisines.length && <span className="fr-text--sm texte-discret">Rien d'approchant</span>}
            <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline fr-icon-search-line fr-btn--icon-left" aria-label={`Chercher à la main pour ${libelle}`} onClick={() => setCherche("")}>Chercher</button>
          </>
        ) : (
          <>
            <input className="fr-input rapprocher-voisine__champ" autoFocus aria-label={`Chercher dans l'autre tableau pour ${libelle}`} placeholder="Quelques lettres…" value={cherche} onChange={(e) => setCherche(e.target.value)} onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); setCherche(null); } if (e.key === "Enter" && trouvees.length === 1) onChoisir(trouvees[0]); }} />
            {trouvees.map((c) => <button key={c} type="button" className="rapprocher-proposition" onClick={() => onChoisir(c)}>{montrer(c)}</button>)}
            {cherche.trim() && !trouvees.length && <span className="fr-text--sm texte-discret">Rien à ce nom</span>}
            <button type="button" className="fr-link fr-text--sm" onClick={() => setCherche(null)}>Fermer</button>
          </>
        )}
      </div>
    </li>
  );
}

/** Au-delà, chercher des voisines à chacune ralentirait l'écran : les plus fréquentes d'abord. */
const MAX_VOISINES = 300;
const LIBELLES_MODES: Record<Mode, string> = { premiere: "la première trouvée", derniere: "la dernière trouvée", somme: "la somme", liste: "toutes, à la suite" };
type Vue = "toutes" | "retrouvee" | "introuvable";

function Apercu({ d, r }: { d: Demande; r: Rapprochement }) {
  const [vue, setVue] = useState<Vue>("toutes");
  const titres = useMemo(() => titresResultat(d), [d]);
  const rangs = useMemo(() => {
    const l: number[] = [];
    for (let i = 0; i < r.statuts.length && l.length < 8; i++) {
      const trouvee = r.statuts[i] === "retrouvee" || r.statuts[i] === "validee";
      if (vue === "toutes" || (vue === "retrouvee") === trouvee) l.push(i);
    }
    return l;
  }, [r, vue]);
  const n = d.A.titres.length;
  // Le tableau de départ peut être très large : ses colonnes communes d'abord, puis les premières.
  const montrees = [...new Set([...d.paires.map((p) => p.a), ...d.A.titres.map((_, i) => i)])].slice(0, Math.max(d.paires.length, 4));
  return (
    <div className="apercu-tableau">
      <div className="rapprocher-ligne rapprocher-ligne--entre fr-mb-1w">
        <h3 className="fr-h6 fr-mb-0">Aperçu</h3>
        <Piste role="group" aria-label="Lignes montrées">
          {(["toutes", "retrouvee", "introuvable"] as const).map((v) => <button key={v} type="button" aria-pressed={vue === v} onClick={() => setVue(v)}>{v === "toutes" ? "Toutes" : v === "retrouvee" ? "Retrouvées" : "Sans réponse"}</button>)}
        </Piste>
      </div>
      <div className="apercu-tableau__defile" tabIndex={0} role="region" aria-label="Aperçu du tableau complété">
        <table>
          <thead>
            <tr>
              {montrees.map((c) => <th key={c} scope="col">{titres[c]}</th>)}
              {titres.slice(n).map((x, i) => <th key={`r${i}`} scope="col" className="rapprocher-ajoutee">{x}</th>)}
            </tr>
          </thead>
          <tbody>
            {rangs.map((i) => (
              <tr key={i} className={r.lignes[i].length ? undefined : "rapprocher-absente"}>
                {montrees.map((c) => <td key={c}>{texteValeur(d.A.lignes[i][c])}</td>)}
                {d.rapports.map((x, j) => <td key={`r${j}`} className="rapprocher-ajoutee">{texteValeur(valeurRapportee(d.B, x, r.lignes[i], d.siAbsent))}</td>)}
                <td className="rapprocher-ajoutee">{phraseStatut(d, i)}</td>
              </tr>
            ))}
            {!rangs.length && <tr><td colSpan={montrees.length + titres.length - n}>Aucune ligne de cette sorte.</td></tr>}
          </tbody>
        </table>
      </div>
      <p className="fr-text--xs texte-discret fr-mt-1v fr-mb-0">
        {rangs.length < d.A.lignes.length ? `Les ${rangs.length} premières lignes sur ${nombre(d.A.lignes.length)}` : "Toutes les lignes"}
        {montrees.length < n ? `, et ${montrees.length} de vos ${n} colonnes (toutes seront dans le classeur)` : ""}.
      </p>
    </div>
  );
}

export default function Rapprocher({ fichiers }: ProprietesOutil) {
  const { fiches } = useAnnuaireOutils();
  const [sa, setSa] = useState<Source | null>(null);
  const [sb, setSb] = useState<Source | null>(null);
  const [paires, setPaires] = useState<Paire[]>([]);
  const [decisions, setDecisions] = useState<Decisions>({});
  const [rapports, setRapports] = useState<Rapport[]>([]);
  const [siAbsent, setSiAbsent] = useState("introuvable");
  const [enFormules, setEnFormules] = useState(true);
  const [toutVoir, setToutVoir] = useState(false);
  const [produit, setProduit] = useState<{ pour: unknown; octets: Uint8Array; controle: Controle | null; enFormules: boolean } | null>(null);
  const depart = useTravail();
  const travail = useTravail();

  // Un ou deux fichiers déposés sur la boîte : le premier est à compléter, le second sert de référence.
  const ouverts = useRef(false);
  useEffect(() => {
    if (ouverts.current || !fichiers.length) return;
    ouverts.current = true;
    void depart.lancer(async (dire) => {
      const { lireFichierType } = await import("../technique/classeurType");
      for (const [i, f] of fichiers.slice(0, 2).entries()) {
        dire(`Lecture de « ${f.name} »…`, (i + 0.5) / Math.min(2, fichiers.length));
        (i ? setSb : setSa)(avecFeuille({ genre: "fichier", nom: f.name, feuilles: await lireFichierType(f) }, 0));
      }
    });
  }, [fichiers]); // eslint-disable-line react-hooks/exhaustive-deps

  const A = useMemo(() => sa && tableauSource(sa), [sa]);
  const B = useMemo(() => sb && tableauSource(sb), [sb]);

  // Deux tableaux en main : la colonne commune se devine, les colonnes à rapporter se proposent.
  const [prets, setPrets] = useState<{ A: Tableau; B: Tableau } | null>(null);
  useEffect(() => {
    setDecisions({});
    setToutVoir(false);
    if (!A || !B) return setPrets(null);
    const p = devinerPaires(A, B);
    setPaires(p);
    setRapports(rapportsParDefaut(A, B, p));
    setPrets({ A, B });
  }, [A, B]);
  const pret = prets && prets.A === A && prets.B === B ? prets : null;

  const r = useMemo(() => (pret && paires.length ? rapprocherTableaux(pret.A, pret.B, paires, decisions) : null), [pret, paires, decisions]);
  // Les propositions se calculent sans les décisions : la liste ne bouge pas sous la souris quand on valide.
  const depart0 = useMemo(() => (pret && paires.length ? rapprocherTableaux(pret.A, pret.B, paires) : null), [pret, paires]);
  const moteur = useMemo(() => (depart0 ? chercheur(depart0.index, depart0.natures) : null), [depart0]);
  const propositions = useMemo(() => {
    if (!depart0 || !moteur) return [];
    return depart0.sansReponse
      .map((s, i) => ({ ...s, voisines: i < MAX_VOISINES ? moteur.proches(s.cle) : [] }))
      .sort((x, y) => Number(y.voisines.length > 0) - Number(x.voisines.length > 0));
  }, [depart0, moteur]);
  const probables = propositions.filter((p) => !decisions[p.cle] && probable(p.voisines));
  const avecVoisines = propositions.filter((p) => p.voisines.length).length;

  // Une seule ligne trouvée à chaque fois : la question « laquelle ? » ne se pose pas.
  const d = useMemo<Demande | null>(() => (pret && r && paires.length ? { ...pret, paires, r, rapports: r.multiples ? rapports : rapports.map((x) => ("mode" in x ? { ...x, mode: "premiere" as Mode } : x)), siAbsent } : null), [pret, paires, r, rapports, siAbsent]);
  const plan = useMemo(() => (d && d.rapports.length ? planifier(d) : null), [d]);
  const trouvees = r ? r.statuts.filter((s) => s === "retrouvee" || s === "validee").length : 0;
  const introuvables = r ? r.statuts.filter((s) => s === "introuvable").length : 0;
  const vides = r ? r.statuts.length - trouvees - introuvables : 0;

  const montrer = (cle: string) => {
    const i = depart0?.index.get(cle)?.[0];
    return i === undefined || !pret ? cle : paires.map((p) => texteValeur(pret.B.lignes[i][p.b])).filter(Boolean).join(", ");
  };
  const decider = (l: [string, string | null][]) =>
    setDecisions((v) => {
      const n = { ...v };
      for (const [k, c] of l) if (c) n[k] = c; else delete n[k];
      return n;
    });
  const changerPaires = (p: Paire[]) => {
    setPaires(p);
    setDecisions({});
    setToutVoir(false);
    // Une colonne devenue commune n'a plus à être rapportée.
    setRapports((l) => l.filter((x) => "nombre" in x || !p.some((q) => q.b === x.colonne)));
  };
  const modeDe = (c: number) => rapports.find((x): x is { colonne: number; mode: Mode } => "colonne" in x && x.colonne === c);
  const ranger = (l: Rapport[]) => [...l].sort((x, y) => ("colonne" in x ? x.colonne : 1e6) - ("colonne" in y ? y.colonne : 1e6));
  const echanger = () => {
    setSa(sb);
    setSb(sa);
  };

  const preparer = () =>
    d &&
    void travail
      .lancer(async (dire) => {
        dire("Écriture du classeur…", 0.3);
        // Laisse l'avancement s'afficher avant un calcul qui occupe la page.
        await new Promise((ok) => window.setTimeout(ok, 30));
        let formules = enFormules;
        let controle: Controle | null = null;
        if (formules) {
          dire("Contrôle des formules…", 0.6);
          const { controlerFormules } = await import("../technique/calcul");
          await new Promise((ok) => window.setTimeout(ok, 30));
          controle = controlerFormules(d);
          // Une formule qui ne redonne pas le résultat annoncé ne part pas : le classeur sort en valeurs.
          if (controle.ecarts.length) {
            console.warn("Rapprocher : formules en écart", controle.ecarts.length);
            formules = false;
          }
        }
        return { pour: d, octets: classeur(feuillesRapprochement(d, formules)), controle, enFormules: formules };
      })
      .then((x) => x && setProduit(x));
  const aJour = produit && produit.pour === d && (produit.enFormules === enFormules || Boolean(produit.controle?.ecarts.length)) ? produit : null;

  const visibles = toutVoir ? propositions : propositions.slice(0, 6);
  return (
    <div className="rapprocher">
      {depart.avance && <Avance message={depart.avance.message} part={depart.avance.part} />}
      {depart.erreur && <p className="fr-error-text">{depart.erreur.replace("Le traitement n'a pas abouti : ", "")}</p>}
      <div className={`rapprocher-deux${sa || sb ? "" : " rapprocher-deux--vide"}`}>
        <Emplacement role="a" titre="Le tableau à compléter" aide="Vos lignes : une liste d'écoles, une enquête, une extraction." source={sa} tableau={A} onSource={setSa} voisine={sb && sb.genre === "fichier" && sb.feuilles.length > 1 ? sb : undefined} />
        {(sa || sb) && <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary fr-icon-arrow-left-right-line rapprocher-echanger" title="Échanger les deux tableaux" aria-label="Échanger les deux tableaux" onClick={echanger} />}
        <Emplacement role="b" titre="Le tableau où chercher" aide="Celui qui contient les colonnes qui vous manquent." source={sb} tableau={B} onSource={setSb} annuaire={fiches.length ? () => sourceAnnuaire(fiches) : undefined} voisine={sa && sa.genre === "fichier" && sa.feuilles.length > 1 ? sa : undefined} />
      </div>

      {pret && (
        <section className="rapprocher-etape">
          <h3 className="fr-h6 fr-mb-1w">Ce qui les relie</h3>
          {!paires.length && <p className="fr-text--sm">Aucune colonne commune ne saute aux yeux. Indiquez celle qui désigne la même chose des deux côtés (un UAI, une commune, un nom).</p>}
          {(paires.length ? paires : [{ a: -1, b: -1 }]).map((p, i) => (
            <div key={i} className="rapprocher-paire">
              <div className="fr-select-group">
                <label className="fr-label" htmlFor={`rapprocher-pa-${i}`}>{i ? "et aussi" : "La colonne"}<span className="rapprocher-lettre" aria-hidden="true">A</span><span className="fr-sr-only"> du tableau à compléter</span></label>
                <select id={`rapprocher-pa-${i}`} className="fr-select" value={p.a} onChange={(e) => changerPaires(paires.length ? paires.map((x, k) => (k === i ? { ...x, a: Number(e.target.value) } : x)) : [{ a: Number(e.target.value), b: 0 }])}>
                  {p.a < 0 && <option value={-1}>Choisir…</option>}
                  {pret.A.titres.map((t, c) => <option key={c} value={c}>{t}</option>)}
                </select>
              </div>
              <span className="rapprocher-paire__egal" aria-hidden="true">=</span>
              <div className="fr-select-group">
                <label className="fr-label" htmlFor={`rapprocher-pb-${i}`}>{i ? "correspond à" : "correspond à la colonne"}<span className="rapprocher-lettre" aria-hidden="true">B</span><span className="fr-sr-only"> du tableau où chercher</span></label>
                <select id={`rapprocher-pb-${i}`} className="fr-select" value={p.b} onChange={(e) => changerPaires(paires.length ? paires.map((x, k) => (k === i ? { ...x, b: Number(e.target.value) } : x)) : [{ a: 0, b: Number(e.target.value) }])}>
                  {p.b < 0 && <option value={-1}>Choisir…</option>}
                  {pret.B.titres.map((t, c) => <option key={c} value={c}>{t}</option>)}
                </select>
              </div>
              {paires.length > 1 && <button type="button" className="bouton-icone fr-icon-delete-line" aria-label="Retirer cette colonne commune" title="Retirer cette colonne commune" onClick={() => changerPaires(paires.filter((_, k) => k !== i))} />}
            </div>
          ))}
          {paires.length > 0 && paires.length < 3 && pret.A.titres.length > paires.length && pret.B.titres.length > paires.length && (
            <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline fr-icon-add-line fr-btn--icon-left" title="Quand une seule colonne ne suffit pas : le nom de l'école et sa commune" onClick={() => {
              const libre = (n: number, prises: number[]) => Array.from({ length: n }, (_, c) => c).find((c) => !prises.includes(c)) ?? 0;
              changerPaires([...paires, { a: libre(pret.A.titres.length, paires.map((p) => p.a)), b: libre(pret.B.titres.length, paires.map((p) => p.b)) }]);
            }}>{paires.length > 1 ? "Ajouter une autre colonne commune" : "Ajouter une seconde colonne commune"}</button>
          )}
          {r && (
            <ul className="rapprocher-bilan" aria-live="polite">
              <li className="m-surface rapprocher-chiffre rapprocher-chiffre--oui">
                <strong>{nombre(trouvees)}</strong> {trouvees > 1 ? "lignes retrouvées" : "ligne retrouvée"}
                <span className="fr-hint-text">sur {nombre(r.statuts.length)}{r.autrementEcrites ? `, dont ${nombre(r.autrementEcrites)} écrite${r.autrementEcrites > 1 ? "s" : ""} autrement (accents, majuscules, Saint ou St…)` : ""}</span>
              </li>
              <li className={`m-surface rapprocher-chiffre${introuvables ? " rapprocher-chiffre--non" : ""}`}>
                <strong>{nombre(introuvables)}</strong> sans réponse
                <span className="fr-hint-text">{vides ? `et ${pluriel(vides, "ligne")} où la case est vide` : introuvables ? pluriel(r.sansReponse.length, "valeur") + " à regarder" : "rien ne manque"}</span>
              </li>
              <li className="m-surface rapprocher-chiffre">
                <strong>{nombre(r.jamaisCitees.length)}</strong> jamais {r.jamaisCitees.length > 1 ? "citées" : "citée"}
                <span className="fr-hint-text">{r.jamaisCitees.length > 1 ? "lignes" : "ligne"} de B absente{r.jamaisCitees.length > 1 ? "s" : ""} de A ; la liste sera dans le classeur</span>
              </li>
            </ul>
          )}
        </section>
      )}

      {r && moteur && propositions.length > 0 && trouvees + Object.keys(decisions).length > 0 && (
        <section className="rapprocher-etape">
          <div className="rapprocher-ligne rapprocher-ligne--entre">
            <h3 className="fr-h6 fr-mb-0">Est-ce la même chose ?</h3>
            {probables.length > 1 && (
              <button type="button" className="fr-btn fr-btn--sm fr-btn--secondary fr-icon-check-line fr-btn--icon-left" onClick={() => decider(probables.map((p) => [p.cle, probable(p.voisines)!.cle]))}>Accepter les {probables.length} plus sûres</button>
            )}
          </div>
          <p className="fr-text--sm texte-discret fr-mt-1v">
            {avecVoisines ? "Ces valeurs n'existent pas telles quelles dans l'autre tableau. Un clic sur une proposition la retient ; sans réponse de votre part, la ligne reste sans résultat." : "Ces valeurs n'existent pas dans l'autre tableau, et rien ne leur ressemble."}
          </p>
          <ul className="rapprocher-voisines">
            {visibles.map((p) => (
              <SansReponse key={p.cle} cle={p.cle} libelle={paires.map((q) => texteValeur(pret!.A.lignes[p.lignes[0]][q.a])).filter(Boolean).join(", ")} combien={p.lignes.length} voisines={p.voisines} montrer={montrer} moteur={moteur} choisie={decisions[p.cle]} onChoisir={(c) => decider([[p.cle, c]])} />
            ))}
          </ul>
          {propositions.length > visibles.length && <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline fr-icon-arrow-down-s-line fr-btn--icon-left" onClick={() => setToutVoir(true)}>{propositions.length > MAX_VOISINES ? `Voir les ${MAX_VOISINES} plus fréquentes` : `Voir les ${propositions.length}`}</button>}
        </section>
      )}

      {pret && r && trouvees > 0 && (
        <section className="rapprocher-etape">
          <h3 className="fr-h6 fr-mb-1v">Ce que je rapporte</h3>
          {r.multiples > 0 && (
            <p className="fr-text--sm fr-mb-1w"><span className="fr-icon-information-line fr-icon--sm rapprocher-info" aria-hidden="true" /> {r.multiples > 1 ? `${nombre(r.multiples)} lignes trouvent` : "Une ligne trouve"} plusieurs réponses dans B. Dites, colonne par colonne, laquelle retenir.</p>
          )}
          <ul className="rapprocher-colonnes">
            {pret.B.titres.map((t, c) => {
              if (paires.some((p) => p.b === c)) return null;
              const x = modeDe(c);
              return (
                <li key={c} className={x ? "rapprocher-colonne--prise" : undefined}>
                  <div className="fr-checkbox-group fr-checkbox-group--sm">
                    <input type="checkbox" id={`rapprocher-c-${c}`} checked={Boolean(x)} onChange={(e) => setRapports((l) => ranger(e.target.checked ? [...l, { colonne: c, mode: modeParDefaut(pret.B, c) }] : l.filter((y) => !("colonne" in y) || y.colonne !== c)))} />
                    <label className="fr-label" htmlFor={`rapprocher-c-${c}`}>{t}</label>
                  </div>
                  {x && r.multiples > 0 && (
                    <select className="fr-select rapprocher-mode" aria-label={`Quand « ${t} » a plusieurs réponses`} value={x.mode} onChange={(e) => setRapports((l) => l.map((y) => ("colonne" in y && y.colonne === c ? { ...y, mode: e.target.value as Mode } : y)))}>
                      {modesPossibles(pret.B, c, colonneNumerique(pret.B, c)).map((m) => <option key={m} value={m}>{LIBELLES_MODES[m]}</option>)}
                    </select>
                  )}
                </li>
              );
            })}
            {(r.multiples > 0 || rapports.some((x) => "nombre" in x)) && (
              <li>
                <div className="fr-checkbox-group fr-checkbox-group--sm">
                  <input type="checkbox" id="rapprocher-nombre" checked={rapports.some((x) => "nombre" in x)} onChange={(e) => setRapports((l) => (e.target.checked ? [...l, { nombre: true }] : l.filter((y) => !("nombre" in y))))} />
                  <label className="fr-label" htmlFor="rapprocher-nombre">Le nombre de lignes trouvées</label>
                </div>
              </li>
            )}
          </ul>
          <div className="outil-reglages">
            <div className="fr-select-group rapprocher-absent">
              <label className="fr-label" htmlFor="rapprocher-absent">Quand rien n'est trouvé, écrire</label>
              <select id="rapprocher-absent" className="fr-select" value={siAbsent} onChange={(e) => setSiAbsent(e.target.value)}>
                <option value="introuvable">introuvable</option>
                <option value="">rien (case vide)</option>
                <option value="0">0</option>
              </select>
            </div>
          </div>
        </section>
      )}

      {d && plan && trouvees > 0 && (
        <section className="rapprocher-etape">
          <Apercu d={d} r={d.r} />
          <div className="rapprocher-ligne rapprocher-ligne--entre fr-mt-3w">
            <Piste role="group" aria-label="Contenu du classeur">
              <button type="button" aria-pressed={enFormules} onClick={() => setEnFormules(true)}>Avec les formules</button>
              <button type="button" aria-pressed={!enFormules} onClick={() => setEnFormules(false)}>Valeurs seules</button>
            </Piste>
            {!aJour && <button type="button" className="fr-btn fr-icon-table-line fr-btn--icon-left" disabled={travail.occupe} onClick={preparer}>Préparer le classeur Excel</button>}
          </div>
          <p className="fr-text--sm texte-discret fr-mt-1w">
            {enFormules ? "De vraies formules RECHERCHEX : changez une valeur dans la feuille où l'on cherche, le résultat suit. Il faut Excel 2021 ou plus récent." : "Rien que les résultats : pour un envoi, ou un Excel plus ancien."}
          </p>
          {enFormules && (
            <details className="rapprocher-formules">
              <summary>Lire les formules</summary>
              {!plan.direct && <p className="fr-text--sm fr-mt-1w fr-mb-0">Les deux tableaux n'écrivent pas tout pareil, et Excel ne rapproche que des textes identiques : le classeur porte donc, des deux côtés, une colonne « Clé de rapprochement » nettoyée, sur laquelle s'appuient les formules.</p>}
              <ul>
                {d.rapports.map((x, i) => (
                  <li key={i}>
                    <p className="fr-text--sm fr-mb-1v">{phraseFormule(d, x)}</p>
                    <div className="rapprocher-ligne">
                      <code>{formuleLisible(plan, x)}</code>
                      <BoutonCopier texte={formuleLisible(plan, x)} />
                    </div>
                  </li>
                ))}
              </ul>
            </details>
          )}
          {travail.avance && <Avance message={travail.avance.message} part={travail.avance.part} />}
          {travail.erreur && <p className="fr-error-text">{travail.erreur}</p>}
          {aJour && (
            <Resultat octets={aJour.octets} nom={`${sansExtension(sa!.nom)} complété.xlsx`} type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet">
              <p className="fr-text--xs texte-discret fr-mb-0 fr-mt-1v">
                {aJour.controle?.ecarts.length
                  ? "Le contrôle des formules a trouvé un écart : par prudence, ce classeur contient les valeurs, pas les formules."
                  : aJour.controle
                    ? `Formules contrôlées : ${aJour.controle.verifiees === aJour.controle.total ? `les ${nombre(aJour.controle.total)} ont été recalculées` : `${nombre(aJour.controle.verifiees)} recalculées sur ${nombre(aJour.controle.total)}, de tous les cas`}, toutes justes.`
                    : "Vos colonnes d'abord, puis celles rapportées, et une dernière qui dit comment chaque ligne a été retrouvée."}
              </p>
            </Resultat>
          )}
        </section>
      )}
    </div>
  );
}
