/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §SECTO-ELEVES-FENETRE — Version 0.108.0 (lot 23) : « Affecter les élèves », dans l'onglet
 * Sectorisation. Trois temps dans une même fenêtre :
 *  1. l'extraction des élèves d'ONDE (lue dans le navigateur, jamais envoyée) et la rentrée des 6e ;
 *  2. le bilan : élèves placés par la rue ou par la commune, par collège et par rentrée ;
 *  3. les cas douteux, à trancher d'un choix ; les corrections d'écriture d'une voie se partagent avec
 *     l'équipe (table SectoCorrections), un choix pour une adresse précise reste sur ce poste.
 * À l'enregistrement, seuls les nombres d'élèves par collège vont dans AffectationsSecto, où les
 * projections des collèges les trouvent déjà (§SECTO).
 */
import { useEffect, useMemo, useState } from "react";
import { useMagasin } from "../donnees/magasin";
import { transport } from "../donnees/transport";
import type { AffectationSecto } from "../lib/secto";
import { lireCsv } from "../lib/naissances";
import {
  Affectation, affecterEleve, appliquerChoixEleves, bilan, CasDouteux, casDouteux, ChoixAdresse, collegesDeLaCommune, COMPTEES, CorrectionVoie, Extraction, Index, indexer, Issue,
  lireExtractionEleves, Niveau, NIVEAUX, rentreeDe, SecteurCommune,
} from "../lib/sectoEleves";
import { cleCommune, libelleRentree, normaliser, RegleRue } from "../lib/sectoRues";
import { lireClasseurBrut } from "../technique/importConges";
import { decoderTexte } from "./ImportPrevisions";
import { Fenetre } from "./Fenetre";

const nf = (n: number) => n.toLocaleString("fr-FR");
const pluriel = (n: number, un: string, plusieurs = `${un}s`) => `${nf(n)} ${n > 1 ? plusieurs : un}`;
const cleCol = (c: { college: string; uai: string }) => c.uai || normaliser(c.college);

/* ---------------------------------------------------------------- choix gardés sur le poste ---------------------------------------------------------------- */

const CLE_CHOIX = "dpm.secto.choixAdresses";
function lireChoixPoste(): ChoixAdresse[] {
  try {
    const v = JSON.parse(localStorage.getItem(CLE_CHOIX) ?? "[]");
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}
function garderChoixPoste(nouveaux: ChoixAdresse[]) {
  try {
    const m = new Map(lireChoixPoste().map((c) => [`${c.cle}@${c.rentree}`, c]));
    for (const c of nouveaux) m.set(`${c.cle}@${c.rentree}`, c);
    localStorage.setItem(CLE_CHOIX, JSON.stringify([...m.values()]));
  } catch {
    /* Stockage du poste plein ou refusé : le choix ne vaut que pour cet import. */
  }
}

/** La rentrée de la sectorisation qui vaut pour une rentrée des 6e : la même, sinon la dernière avant, sinon la première connue. */
export function sectoPour(rentrees: number[], r: number): number | null {
  const avant = rentrees.filter((a) => a <= r);
  return avant.length ? Math.max(...avant) : rentrees.length ? Math.min(...rentrees) : null;
}

const LIBELLES: Record<Issue, [string, string]> = {
  rue: ["placé par sa rue", "placés par leur rue"],
  approche: ["placé par une voie rapprochée (à vérifier)", "placés par une voie rapprochée (à vérifier)"],
  commune: ["placé par sa commune (un seul collège)", "placés par leur commune (un seul collège)"],
  choix: ["placé par une correction ou un choix", "placés par une correction ou un choix"],
  ambigu: ["", ""],
  introuvable: ["", ""],
  plusieurs: ["", ""],
  sansAdresse: ["sans adresse", "sans adresse"],
  hors: ["", ""],
};

type Tranche = CasDouteux & { secto: number; groupeIx: Index };

interface Props {
  regles: RegleRue[];
  secteurs: SecteurCommune[];
  affectations: AffectationSecto[];
  onFait: () => void;
  onFermer: () => void;
}

export function FenetreAffecter({ regles, secteurs, affectations, onFait, onFermer }: Props) {
  const m = useMagasin();
  const [fichier, setFichier] = useState<{ nom: string; x: Extraction } | null>(null);
  const [etat, setEtat] = useState("");
  const maintenant = new Date();
  // Les CM2 de l'année scolaire en cours entrent en 6e à la rentrée qui suit.
  const [rentreeTexte, setRentreeTexte] = useState(String(maintenant.getFullYear() + (maintenant.getMonth() >= 7 ? 1 : 0)));
  const rentreeCm2 = /^20\d\d$/.test(rentreeTexte) ? Number(rentreeTexte) : null;
  const [niveaux, setNiveaux] = useState<Set<Niveau>>(new Set(NIVEAUX));
  const [corrections, setCorrections] = useState<CorrectionVoie[]>([]);
  const [sansTableCorrections, setSansTableCorrections] = useState(false);
  const [nouvellesCorrections, setNouvellesCorrections] = useState<CorrectionVoie[]>([]);
  const [choixPoste, setChoixPoste] = useState<ChoixAdresse[]>(lireChoixPoste);
  const [nouveauxChoix, setNouveauxChoix] = useState<ChoixAdresse[]>([]);
  const [choixEleves, setChoixEleves] = useState(new Map<string, { college: string; uai: string }>());
  const [retenus, setRetenus] = useState<Record<string, boolean>>({});
  const [envoi, setEnvoi] = useState(false);
  const [fini, setFini] = useState("");

  useEffect(() => {
    transport
      .lireTable("SectoCorrections")
      .then((l) => setCorrections(l.map((x) => ({ id: Number(x.id) || 0, commune: String(x.Commune ?? ""), saisie: String(x.Saisie ?? ""), voie: String(x.Voie ?? "") })).filter((c) => c.saisie && c.voie)))
      .catch(() => setSansTableCorrections(true));
  }, []);

  const lire = async (fs: FileList | null) => {
    const f = fs?.[0];
    setEtat("");
    setFini("");
    if (!f) return;
    try {
      const octets = new Uint8Array(await f.arrayBuffer());
      const feuilles = /\.(csv|txt)$/i.test(f.name) ? [{ nom: f.name, lignes: lireCsv(decoderTexte(octets)) }] : lireClasseurBrut(octets);
      const x = lireExtractionEleves(feuilles);
      if (!x) {
        setFichier(null);
        setEtat(`« ${f.name} » : je n'ai pas trouvé les colonnes d'une extraction d'élèves (au moins l'INE ou le nom, l'adresse – « Ligne 4 » – et la commune).`);
        return;
      }
      if (!x.eleves.length) {
        setFichier(null);
        setEtat(`« ${f.name} » ne contient aucun élève de CM2, CM1 ou CE2.`);
        return;
      }
      setFichier({ nom: f.name, x });
      setChoixEleves(new Map());
      setRetenus({});
    } catch {
      setFichier(null);
      setEtat(`« ${f.name} » n'a pas pu être lu (un classeur .xlsx ou un fichier .csv est attendu).`);
    }
  };

  const rentreesSecto = useMemo(() => [...new Set(regles.map((r) => r.rentree))].sort((a, b) => a - b), [regles]);

  // §SECTO-ELEVES-CALCUL : chaque élève est placé avec la sectorisation de sa rentrée des 6e.
  const calcul = useMemo(() => {
    if (!fichier || rentreeCm2 === null) return null;
    const eleves = fichier.x.eleves.filter((e) => niveaux.has(e.niveau));
    const parSecto = new Map<number, typeof eleves>();
    for (const e of eleves) {
      const s = sectoPour(rentreesSecto, rentreeDe(e, rentreeCm2)) ?? 0;
      if (!parSecto.has(s)) parSecto.set(s, []);
      parSecto.get(s)!.push(e);
    }
    const toutesCorrections = [...corrections, ...nouvellesCorrections];
    const tousChoix = [...choixPoste, ...nouveauxChoix];
    const groupes = [...parSecto].map(([s, es]) => {
      const ix = indexer({ regles: regles.filter((r) => r.rentree === s), secteurs, corrections: toutesCorrections, choix: tousChoix.filter((c) => c.rentree === s) });
      const aff = appliquerChoixEleves(es.map((e) => affecterEleve(ix, e)), choixEleves);
      return { secto: s, ix, aff };
    });
    const toutes: Affectation[] = groupes.flatMap((g) => g.aff);
    // Bilan : un par sectorisation, fusionné par collège.
    const lignes = new Map<string, ReturnType<typeof bilan>[number]>();
    for (const g of groupes) {
      for (const l of bilan(g.aff, rentreeCm2, g.ix)) {
        const k = cleCol(l);
        const d = lignes.get(k);
        if (!d) lignes.set(k, { ...l, parRentree: new Map(l.parRentree), incomplet: [...l.incomplet] });
        else {
          for (const [r, n] of l.parRentree) d.parRentree.set(r, (d.parRentree.get(r) ?? 0) + n);
          d.aTrancher += l.aTrancher;
          for (const c of l.incomplet) if (!d.incomplet.includes(c)) d.incomplet.push(c);
        }
      }
    }
    const doutes = new Map<string, CasDouteux & { secto: number }>();
    for (const g of groupes) {
      for (const c of casDouteux(g.aff, g.ix)) {
        const k = `${g.secto}|${c.cle}`;
        const d = doutes.get(k);
        if (d) d.eleves += c.eleves;
        else doutes.set(k, { ...c, secto: g.secto });
      }
    }
    const compte = new Map<Issue, number>();
    for (const a of toutes) compte.set(a.issue, (compte.get(a.issue) ?? 0) + 1);
    const hors = new Map<string, number>();
    for (const a of toutes) if (a.issue === "hors" && a.adresse) hors.set(a.adresse.commune, (hors.get(a.adresse.commune) ?? 0) + 1);
    const rentrees = [...new Set(toutes.map((a) => rentreeDe(a.eleve, rentreeCm2)))].sort();
    return { groupes, toutes, lignes: [...lignes.values()].sort((a, b) => Number(!a.uai) - Number(!b.uai) || a.college.localeCompare(b.college, "fr")), doutes: [...doutes.values()], compte, hors, rentrees };
  }, [fichier, rentreeCm2, niveaux, rentreesSecto, regles, secteurs, corrections, nouvellesCorrections, choixPoste, nouveauxChoix, choixEleves]);

  const retenu = (l: { uai: string; incomplet: string[]; college: string }) => (l.uai ? retenus[cleCol(l)] ?? l.incomplet.length === 0 : false);

  /* ------------------------------------------------------------ trancher ------------------------------------------------------------ */

  const trancher = (c: Tranche, valeur: string) => {
    if (!valeur) return;
    const [genre, quoi] = [valeur.slice(0, 2), valeur.slice(2)];
    if (genre === "V:") {
      // Une correction d'écriture : la voie telle qu'écrite désigne une voie de la sectorisation.
      const saisie = c.adresse.replace(/^\s*\d+\s*(bis|ter|quater|[a-z])?\b\s*/i, "").trim();
      setNouvellesCorrections((l) => [...l.filter((x) => !(x.commune === c.commune && x.saisie === saisie)), { id: 0, commune: c.commune, saisie, voie: quoi }]);
      return;
    }
    const col = (c.colleges.length ? c.colleges : collegesDeLaCommune(c.groupeIx, c.commune)).find((x) => cleCol(x) === quoi);
    if (!col) return;
    if (c.issue === "plusieurs") setChoixEleves((m0) => new Map(m0).set(c.cle, col));
    else setNouveauxChoix((l) => [...l.filter((x) => !(x.cle === c.cle && x.rentree === c.secto)), { cle: c.cle, college: col.college, uai: col.uai, rentree: c.secto }]);
  };

  /* ------------------------------------------------------------ enregistrer ------------------------------------------------------------ */

  const aEnregistrer = calcul ? calcul.lignes.filter(retenu) : [];
  const remplaces = useMemo(() => {
    if (!calcul) return [];
    const cles = new Set(aEnregistrer.flatMap((l) => [...l.parRentree.keys()].map((r) => `${r}|${l.uai}`)));
    return affectations.filter((a) => cles.has(`${a.rentree}|${a.uaiCollege}`));
  }, [calcul, aEnregistrer, affectations]);
  const autresFichiers = [...new Set(remplaces.map((a) => a.fichier))];

  const enregistrer = async () => {
    if (!calcul || !fichier || !aEnregistrer.length) return;
    setEnvoi(true);
    setEtat("");
    try {
      const quand = Math.floor(Date.now() / 1000);
      const lignes = aEnregistrer.flatMap((l) => [...l.parRentree].map(([r, n]) => ({ r, n, l })));
      const nomFichier = `ONDE — ${fichier.nom}`;
      const actions: unknown[] = [];
      if (remplaces.length) actions.push(["BulkRemoveRecord", "AffectationsSecto", remplaces.map((a) => a.id)]);
      actions.push(["BulkAddRecord", "AffectationsSecto", lignes.map(() => null), {
        Rentree: lignes.map((x) => libelleRentree(x.r)),
        College: lignes.map((x) => x.l.college),
        UAICollege: lignes.map((x) => x.l.uai),
        Eleves: lignes.map((x) => x.n),
        Fichier: lignes.map(() => nomFichier),
        ImporteLe: lignes.map(() => quand),
        ImportePar: lignes.map(() => m.session.email),
      }]);
      const corr = nouvellesCorrections.filter((c) => !corrections.some((x) => x.commune === c.commune && x.saisie === c.saisie));
      if (corr.length && !sansTableCorrections) {
        actions.push(["BulkAddRecord", "SectoCorrections", corr.map(() => null), {
          Commune: corr.map((c) => c.commune), Saisie: corr.map((c) => c.saisie), Voie: corr.map((c) => c.voie), CreeLe: corr.map(() => quand), CreePar: corr.map(() => m.session.email),
        }]);
      }
      await m.ecrireAvecSignal(actions as never);
      garderChoixPoste(nouveauxChoix);
      setChoixPoste(lireChoixPoste());
      setCorrections((l) => [...l, ...corr]);
      setNouvellesCorrections([]);
      setNouveauxChoix([]);
      const total = lignes.reduce((s, x) => s + x.n, 0);
      setFini(`${pluriel(total, "élève")} enregistré${total > 1 ? "s" : ""} pour ${pluriel(aEnregistrer.length, "collège")} : les projections des collèges en tiennent compte.`);
      onFait();
    } catch {
      setEtat("L'enregistrement a échoué. Réessayez.");
    } finally {
      setEnvoi(false);
    }
  };

  /* ------------------------------------------------------------ rendu ------------------------------------------------------------ */

  const nbDoutes = calcul ? calcul.doutes.reduce((s, d) => s + d.eleves, 0) : 0;
  const places = calcul ? COMPTEES.reduce((s, i) => s + (calcul.compte.get(i) ?? 0), 0) : 0;
  const total = calcul?.toutes.length ?? 0;

  return (
    <Fenetre titre="Affecter les élèves à leur collège" onFermer={onFermer} large>
      <p className="fr-text--sm">
        Choisissez l'<strong>extraction des élèves d'ONDE</strong> (avec les adresses des responsables), telle quelle. Chaque élève de CM2, CM1 ou CE2 est placé dans son collège de secteur d'après son adresse et la sectorisation des rues, comme le fait Secto.{" "}
        <strong>Le fichier est lu sur ce poste et n'est envoyé nulle part</strong> : seuls les nombres d'élèves par collège seront enregistrés.
      </p>
      {!rentreesSecto.length && <div className="fr-alert fr-alert--warning fr-alert--sm fr-mb-2w"><p>Importez d'abord la sectorisation des rues : sans elle, seuls les élèves des communes d'un seul collège (secteurs de la carte) pourraient être placés.</p></div>}
      <div className="se-depart">
        <div className="fr-upload-group">
          <label className="fr-label" htmlFor="se-fichier">Extraction des élèves<span className="fr-hint-text">.xlsx ou .csv, en-têtes compris</span></label>
          <input className="fr-upload" type="file" id="se-fichier" accept=".xlsx,.xlsm,.csv,.txt" onChange={(e) => void lire(e.target.files)} />
        </div>
        <div className="fr-input-group se-depart__rentree">
          <label className="fr-label" htmlFor="se-rentree">Rentrée en 6e des CM2<span className="fr-hint-text">les CM1 l'année d'après, les CE2 encore après</span></label>
          <input className={`fr-input${rentreeCm2 === null ? " fr-input--error" : ""}`} id="se-rentree" inputMode="numeric" value={rentreeTexte} onChange={(e) => setRentreeTexte(e.target.value.trim())} />
        </div>
      </div>

      {fichier && calcul && (
        <>
          <fieldset className="fr-fieldset fr-mt-1w se-niveaux" aria-label="Niveaux à affecter">
            {NIVEAUX.map((n) => {
              const nb = fichier.x.eleves.filter((e) => e.niveau === n).length;
              return (
                <div key={n} className="fr-fieldset__element fr-fieldset__element--inline">
                  <div className="fr-checkbox-group fr-checkbox-group--sm">
                    <input type="checkbox" id={`se-niv-${n}`} checked={niveaux.has(n)} disabled={!nb} onChange={(e) => setNiveaux((s) => { const t = new Set(s); if (e.target.checked) t.add(n); else t.delete(n); return t; })} />
                    <label className="fr-label" htmlFor={`se-niv-${n}`}>{n} <span className="texte-discret">({nf(nb)}{rentreeCm2 !== null ? `, 6e en ${rentreeCm2 + NIVEAUX.indexOf(n)}` : ""})</span></label>
                  </div>
                </div>
              );
            })}
          </fieldset>
          <p className="fr-text--xs texte-discret fr-mb-2w">
            Colonnes reconnues : {fichier.x.reconnues.join(", ")}.{fichier.x.autresNiveaux > 0 && ` ${pluriel(fichier.x.autresNiveaux, "élève")} d'autres niveaux écarté${fichier.x.autresNiveaux > 1 ? "s" : ""}.`}
            {fichier.x.communeEcole && " Pas de colonne « Commune responsable » : la commune lue est peut-être celle de l'école."}
          </p>

          <div className="cs-chiffres se-chiffres">
            <div className="cs-chiffre"><span className="cs-chiffre__titre">Élèves</span><span className="cs-chiffre__valeur">{nf(total)}</span></div>
            <div className="cs-chiffre se-chiffre--ok"><span className="cs-chiffre__titre">Placés</span><span className="cs-chiffre__valeur">{nf(places)}</span><span className="fr-text--xs">{total ? Math.round((100 * places) / total) : 0} %</span></div>
            <div className={`cs-chiffre${nbDoutes ? " se-chiffre--attention" : ""}`}><span className="cs-chiffre__titre">Cas douteux</span><span className="cs-chiffre__valeur">{nf(nbDoutes)}</span><span className="fr-text--xs">{pluriel(calcul.doutes.length, "adresse")}</span></div>
            <div className="cs-chiffre"><span className="cs-chiffre__titre">Hors sectorisation</span><span className="cs-chiffre__valeur">{nf(calcul.compte.get("hors") ?? 0)}</span><span className="fr-text--xs">{pluriel(calcul.hors.size, "commune")}</span></div>
          </div>
          <ul className="se-detail fr-text--sm">
            {(["rue", "commune", "approche", "choix", "sansAdresse"] as Issue[]).filter((i) => calcul.compte.get(i)).map((i) => (
              <li key={i}>{pluriel(calcul.compte.get(i)!, "élève")} {LIBELLES[i][calcul.compte.get(i)! > 1 ? 1 : 0]}</li>
            ))}
            {calcul.hors.size > 0 && (
              <li>
                Hors sectorisation : communes sans sectorisation des rues et partagées entre plusieurs collèges, ou inconnues des secteurs (
                {[...calcul.hors].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([c, n]) => `${c} ${n}`).join(", ")}
                {calcul.hors.size > 6 ? "…" : ""}).
              </li>
            )}
          </ul>

          {nouvellesCorrections.length + nouveauxChoix.length + choixEleves.size > 0 && (
            <p className="fr-text--sm se-faits">
              <span className="fr-icon-check-line fr-icon--sm" aria-hidden="true" /> {pluriel(nouvellesCorrections.length + nouveauxChoix.length + choixEleves.size, "cas tranché", "cas tranchés")} dans cette fenêtre
              {nouvellesCorrections.length > 0 && ` (dont ${pluriel(nouvellesCorrections.length, "correction")} de voie : ${nouvellesCorrections.map((c) => `« ${c.saisie} » → ${c.voie}`).join(", ")})`}.{" "}
              <button type="button" className="fr-link fr-text--sm" onClick={() => (setNouvellesCorrections([]), setNouveauxChoix([]), setChoixEleves(new Map()))}>Tout annuler</button>
            </p>
          )}
          {calcul.doutes.length > 0 && <Doutes doutes={calcul.doutes} groupes={calcul.groupes} onTrancher={trancher} sansTable={sansTableCorrections} />}

          <h3 className="fr-h6 fr-mt-3w fr-mb-1w">Par collège</h3>
          <div className="fr-table fr-table--sm fr-table--no-caption fr-mb-1w">
            <table>
              <caption>Élèves placés par collège et par rentrée des 6e</caption>
              <thead>
                <tr>
                  <th scope="col">Enregistrer</th>
                  <th scope="col">Collège</th>
                  {calcul.rentrees.map((r) => <th key={r} scope="col" className="se-nombre">6e {r}</th>)}
                  <th scope="col">Remarque</th>
                </tr>
              </thead>
              <tbody>
                {calcul.lignes.map((l) => {
                  const k = cleCol(l);
                  return (
                    <tr key={k}>
                      <td>
                        <div className="fr-checkbox-group fr-checkbox-group--sm">
                          <input type="checkbox" id={`se-col-${k}`} checked={retenu(l)} disabled={!l.uai} onChange={(e) => setRetenus((x) => ({ ...x, [k]: e.target.checked }))} />
                          <label className="fr-label" htmlFor={`se-col-${k}`}><span className="fr-sr-only">Enregistrer {l.college}</span></label>
                        </div>
                      </td>
                      <th scope="row" className="se-college">{l.college}</th>
                      {calcul.rentrees.map((r) => <td key={r} className="se-nombre">{nf(l.parRentree.get(r) ?? 0)}</td>)}
                      <td className="fr-text--sm">
                        {!l.uai && <span className="texte-discret">pas relié à un collège publié (projet ?) : non enregistré</span>}
                        {l.uai && l.incomplet.length > 0 && <span className="sr-note">incomplet : des élèves de {l.incomplet.slice(0, 3).join(", ")}{l.incomplet.length > 3 ? "…" : ""} n'ont pas pu être placés</span>}
                        {l.uai && !l.incomplet.length && l.aTrancher > 0 && <span className="sr-note">{pluriel(l.aTrancher, "cas douteux", "cas douteux")} pourrai{l.aTrancher > 1 ? "en" : ""}t s'y ajouter</span>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {remplaces.length > 0 && (
            <p className="fr-text--sm">
              Pour ces collèges et ces rentrées, l'enregistrement <strong>remplace</strong> les affectations déjà enregistrées ({autresFichiers.map((f) => `« ${f} »`).join(", ")}), pour ne pas compter deux fois les mêmes élèves.
            </p>
          )}
          <button type="button" className="fr-btn fr-mt-1w" disabled={envoi || !aEnregistrer.length} onClick={() => void enregistrer()}>
            {envoi ? "Enregistrement…" : aEnregistrer.length ? `Enregistrer pour ${pluriel(aEnregistrer.length, "collège")}` : "Cochez au moins un collège"}
          </button>
        </>
      )}
      {fini && <div className="fr-alert fr-alert--success fr-alert--sm fr-mt-2w" role="status"><p>{fini}</p></div>}
      {etat && <p className="fr-error-text" role="alert">{etat}</p>}
    </Fenetre>
  );
}

/* ---------------------------------------------------------------- cas douteux ---------------------------------------------------------------- */

const POURQUOI: Partial<Record<Issue, string>> = {
  ambigu: "plusieurs collèges selon le numéro",
  introuvable: "voie absente de la sectorisation",
  plusieurs: "plusieurs adresses, collèges différents",
};


function Doutes({ doutes, groupes, onTrancher, sansTable }: {
  doutes: (CasDouteux & { secto: number })[];
  groupes: { secto: number; ix: Index }[];
  onTrancher: (c: Tranche, valeur: string) => void;
  sansTable: boolean;
}) {
  const [tout, setTout] = useState(false);
  const vus = tout ? doutes : doutes.slice(0, 15);
  const ixDe = (s: number) => groupes.find((g) => g.secto === s)!.ix;
  return (
    <section className="se-doutes fr-mt-3w" aria-labelledby="se-doutes-titre">
      <h3 id="se-doutes-titre" className="fr-h6 fr-mb-1w">Cas douteux à trancher</h3>
      <p className="fr-text--sm fr-mb-1w">
        Un choix place tous les élèves de la même adresse. Une <strong>voie mal écrite</strong> se corrige pour toute l'équipe et pour les prochaines fois{sansTable ? " (après « Mettre à jour le document »)" : ""} ; un <strong>collège choisi pour une adresse</strong> reste sur ce poste, sans nom d'élève. Un cas laissé de côté n'est pas compté.
      </p>
      <ul className="se-doutes__liste">
        {vus.map((c) => {
          const ix = ixDe(c.secto);
          const colleges = c.colleges.length ? c.colleges : collegesDeLaCommune(ix, c.commune);
          const voies = c.issue === "introuvable" ? [...new Set([...c.voiesProches, ...[...new Set((ix.regles.get(cleCommune(c.commune)) ?? []).map((r) => r.voie))].sort((a, b) => a.localeCompare(b, "fr"))])] : [];
          const id = `se-d-${c.secto}-${c.cle}`.replace(/[^\w-]/g, "_");
          return (
            <li key={`${c.secto}|${c.cle}`} className="se-doute">
              <div className="se-doute__adresse">
                <strong>{c.adresse}</strong>, {c.commune}
                <span className="fr-badge fr-badge--sm fr-badge--warning fr-ml-1w">{POURQUOI[c.issue]}</span>
                <span className="fr-text--xs texte-discret se-doute__eleves">{pluriel(c.eleves, "élève")}</span>
                {c.autres?.length ? <span className="fr-text--xs texte-discret se-doute__autres">et {c.autres.join(" ; ")}</span> : null}
              </div>
              <label className="fr-sr-only" htmlFor={id}>Décision pour {c.adresse}, {c.commune}</label>
              <select id={id} className="fr-select se-doute__choix" defaultValue="" onChange={(e) => onTrancher({ ...c, groupeIx: ix }, e.target.value)}>
                <option value="">Laisser de côté</option>
                {c.voiesProches.length > 0 && (
                  <optgroup label="C'est la voie… (voies proches)">
                    {c.voiesProches.map((v) => <option key={v} value={`V:${v}`}>{v}</option>)}
                  </optgroup>
                )}
                {voies.length > c.voiesProches.length && (
                  <optgroup label={c.voiesProches.length ? "Ou une autre voie de la commune" : "C'est la voie…"}>
                    {voies.filter((v) => !c.voiesProches.includes(v)).map((v) => <option key={v} value={`V:${v}`}>{v}</option>)}
                  </optgroup>
                )}
                <optgroup label={c.issue === "introuvable" ? "Ou directement le collège" : "Collège retenu"}>
                  {colleges.map((x) => <option key={cleCol(x)} value={`C:${cleCol(x)}`}>{x.college}</option>)}
                </optgroup>
              </select>
            </li>
          );
        })}
      </ul>
      {doutes.length > 15 && (
        <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline" onClick={() => setTout(!tout)}>
          {tout ? "Réduire" : `Voir les ${nf(doutes.length)} adresses`}
        </button>
      )}
    </section>
  );
}

