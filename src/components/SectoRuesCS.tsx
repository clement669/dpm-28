/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §SECTO-RUES-ONGLET — Version 0.80.0 (lot 23) : l'onglet « Sectorisation » de la carte scolaire.
 *
 * La sectorisation des collèges rue par rue, importée du fichier du Conseil départemental
 * (§SECTO-RUES) : « Quel collège pour cette adresse ? » en tête (la question qu'on se pose le plus
 * souvent), puis ce qui change d'une rentrée à l'autre, puis toutes les portions de rue, filtrables.
 * L'import et l'export vers la Base de Secto sont dans la barre du haut.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { useMagasin } from "../donnees/magasin";
import { transport } from "../donnees/transport";
import type { College } from "../lib/colleges";
import { rapprocherCollege } from "../lib/secto";
import {
  Changement, FichierDepartement, Lecture, RegleRue, Reponse, changements, chercherCollege, cleCommune, libelleRentree, lignesBase, lireFichierDepartement, normaliser, numerosEnClair,
  reglesDuFichier, versRegleRue,
} from "../lib/sectoRues";
import { lireClasseurBrut } from "../technique/importConges";
import { classeur, telecharger } from "../technique/xlsx";
import { Fenetre } from "./Fenetre";
import { FenetreAffecter } from "./SectoElevesCS";
import type { Secteur } from "../lib/secteurs";
import type { AffectationSecto } from "../lib/secto";

const nf = (n: number) => n.toLocaleString("fr-FR");
const pluriel = (n: number, un: string, plusieurs = `${un}s`) => `${nf(n)} ${n > 1 ? plusieurs : un}`;
const PAR_PAGE = 100;

/** §SECTO-RUES-HOOK — Les portions de rue enregistrées, lues à la demande (cette page seule s'en sert). */
export function useSectoRues() {
  const [regles, setRegles] = useState<RegleRue[]>([]);
  const [manquante, setManquante] = useState(false);
  const [charge, setCharge] = useState(false);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let actif = true;
    transport
      .lireTable("SectoRues")
      .then((l) => {
        if (!actif) return;
        setRegles(l.map((x) => versRegleRue(x as never)).filter((r) => r.rentree && r.voie));
        setManquante(false);
        setCharge(true);
      })
      // Le document n'a pas encore la table (« Mettre à jour le document »).
      .catch(() => actif && (setManquante(true), setCharge(true)));
    return () => {
      actif = false;
    };
  }, [version]);
  const recharger = useCallback(() => setVersion((v) => v + 1), []);
  return { regles, manquante, charge, recharger };
}

export function OngletSecto({ colleges, secteurs = [], affectations = [], onAffecte }: { colleges: College[]; secteurs?: Secteur[]; affectations?: AffectationSecto[]; onAffecte?: () => void }) {
  const { regles, manquante, charge, recharger } = useSectoRues();
  const rentrees = useMemo(() => [...new Set(regles.map((r) => r.rentree))].sort((a, b) => b - a), [regles]);
  const [choisie, setChoisie] = useState<number | null>(null);
  const rentree = choisie !== null && rentrees.includes(choisie) ? choisie : (rentrees[0] ?? null);
  const [importer, setImporter] = useState(false);
  const [affecter, setAffecter] = useState(false);
  // 0.108.0 : les secteurs à la commune de la dernière année, pour les communes sans sectorisation des rues.
  const secteursCommune = useMemo(() => {
    const annee = secteurs.reduce((a, x) => (x.annee > a ? x.annee : a), "");
    return secteurs.filter((x) => x.annee === annee).map((x) => ({ codeCommune: x.codeCommune, commune: x.commune, college: x.college, uai: x.uai }));
  }, [secteurs]);

  const dela = useMemo(() => regles.filter((r) => r.rentree === rentree), [regles, rentree]);
  const precedente = rentrees.find((a) => rentree !== null && a < rentree) ?? null;
  const diff = useMemo(() => (precedente === null ? [] : changements(regles.filter((r) => r.rentree === precedente), dela)), [regles, dela, precedente]);
  const communes = useMemo(() => [...new Map(dela.map((r) => [cleCommune(r.commune), r.commune])).values()].sort((a, b) => a.localeCompare(b, "fr")), [dela]);
  const nomsColleges = useMemo(() => [...new Set(dela.map((r) => r.college))].sort((a, b) => a.localeCompare(b, "fr")), [dela]);

  const exporter = () => {
    const lignes = lignesBase(dela);
    telecharger(classeur([{ nom: "Base", colonnes: ["ÉTABLISSEMENT", "COMMUNE", "CP", "ADRESSE"], lignes }]), `Base Secto ${libelleRentree(rentree!)}.xlsx`);
  };

  if (!charge) return <p className="etat-vide">Lecture de la sectorisation…</p>;
  if (manquante) {
    return (
      <div className="fr-alert fr-alert--info fr-alert--sm">
        <p>Le document Grist n'a pas encore la table de la sectorisation des rues : un administrateur la crée avec « Mettre à jour le document » (Paramètres).</p>
      </div>
    );
  }
  return (
    <section aria-label="Sectorisation" className="sr">
      <div className="pj-barre">
        {rentrees.length > 0 && (
          <div className="sr-rentree">
            <label className="fr-label" htmlFor="sr-rentree">Sectorisation de la rentrée</label>
            <select id="sr-rentree" className="fr-select" value={rentree ?? ""} onChange={(e) => setChoisie(Number(e.target.value))}>
              {rentrees.map((a) => (
                <option key={a} value={a}>{a}</option>
              ))}
            </select>
          </div>
        )}
        <button type="button" className="fr-btn fr-btn--sm fr-btn--icon-left fr-icon-upload-line" onClick={() => setImporter(true)}>
          Importer le fichier du Département
        </button>
        {dela.length > 0 && (
          <button type="button" className="fr-btn fr-btn--sm fr-btn--secondary fr-btn--icon-left fr-icon-team-line" title="Placer les CM2, CM1 et CE2 de l'extraction ONDE dans leur collège" onClick={() => setAffecter(true)}>
            Affecter les élèves
          </button>
        )}
        {dela.length > 0 && (
          <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary fr-btn--icon-left fr-icon-download-line" title="La feuille Base de Secto (Excel), prête à coller" onClick={exporter}>
            Exporter pour Secto
          </button>
        )}
      </div>

      {!dela.length ? (
        <div className="sr-vide">
          <span className="fr-icon-road-map-line sr-vide__icone" aria-hidden="true" />
          <p className="fr-text--lg fr-mb-1w"><strong>La sectorisation rue par rue n'est pas encore importée.</strong></p>
          <p className="fr-text--sm">
            Le Conseil départemental envoie la sectorisation dans un classeur Excel : une ligne par rue ou portion de rue, avec le collège de secteur de chaque rentrée. Importez-le : l'outil dira le collège de n'importe quelle adresse, montrera ce qui change d'une rentrée à l'autre et pourra fournir la Base de Secto.
          </p>
        </div>
      ) : (
        <>
          <div className="cs-chiffres pj-chiffres">
            <div className="cs-chiffre">
              <span className="cs-chiffre__titre">Portions de rue</span>
              <span className="cs-chiffre__valeur">{nf(dela.length)}</span>
            </div>
            <div className="cs-chiffre">
              <span className="cs-chiffre__titre">Communes</span>
              <span className="cs-chiffre__valeur">{nf(communes.length)}</span>
            </div>
            <div className="cs-chiffre">
              <span className="cs-chiffre__titre">Collèges</span>
              <span className="cs-chiffre__valeur">{nf(nomsColleges.length)}</span>
            </div>
            {precedente !== null && (
              <div className="cs-chiffre">
                <span className="cs-chiffre__titre">Voies qui changent depuis {precedente}</span>
                <span className="cs-chiffre__valeur">{nf(diff.length)}</span>
              </div>
            )}
          </div>
          <QuelCollege regles={dela} communes={communes} />
          {diff.length > 0 && <Changements liste={diff} de={precedente!} a={rentree!} />}
          <TableauRegles regles={dela} communes={communes} colleges={nomsColleges} />
          <p className="fr-text--xs texte-discret fr-mt-2w">
            Source : fichier de sectorisation des rues du Conseil départemental d'Eure-et-Loir{dela[0]?.fichier ? ` (« ${dela[0].fichier} », importé le ${new Date(dela[0].importeLe * 1000).toLocaleDateString("fr-FR")})` : ""}.
          </p>
        </>
      )}

      {affecter && <FenetreAffecter regles={regles} secteurs={secteursCommune} affectations={affectations} onFait={() => onAffecte?.()} onFermer={() => setAffecter(false)} />}
      {importer && <FenetreImportRues colleges={colleges} existantes={regles} onFait={recharger} onFermer={() => setImporter(false)} />}
    </section>
  );
}

/* ---------------------------------------------------------------- « Quel collège pour cette adresse ? » ---------------------------------------------------------------- */

function QuelCollege({ regles, communes }: { regles: RegleRue[]; communes: string[] }) {
  const [commune, setCommune] = useState(communes.length === 1 ? communes[0] : "");
  const [adresse, setAdresse] = useState("");
  // Sans commune, je cherche la voie dans toutes les communes : si une seule l'a, je réponds pour elle.
  const trouvees = useMemo(() => {
    if (!adresse.trim()) return [];
    const ou = commune.trim() ? [commune] : communes;
    return ou.map((c) => ({ c, r: chercherCollege(regles, c, adresse) })).filter((x) => commune.trim() || (x.r.statut !== "hors" && x.r.statut !== "introuvable"));
  }, [regles, communes, commune, adresse]);
  const rep: Reponse | null = trouvees.length === 1 ? trouvees[0].r : null;
  const communeRep = trouvees.length === 1 ? trouvees[0].c : commune;
  return (
    <section className="bloc sr-question" aria-labelledby="sr-question-titre">
      <h3 id="sr-question-titre" className="fr-h6 fr-mb-1w">
        <span className="fr-icon-search-line fr-icon--sm" aria-hidden="true" /> Quel collège pour cette adresse ?
      </h3>
      <div className="sr-question__champs">
        <div className="fr-input-group">
          <label className="fr-label" htmlFor="sr-commune">Commune</label>
          <input className="fr-input" id="sr-commune" list="sr-communes" value={commune} onChange={(e) => setCommune(e.target.value)} autoComplete="off" />
          <datalist id="sr-communes">
            {communes.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </div>
        <div className="fr-input-group sr-question__adresse">
          <label className="fr-label" htmlFor="sr-adresse">Adresse<span className="fr-hint-text">par exemple : 12 bis rue de la Gare</span></label>
          <input className="fr-input" id="sr-adresse" value={adresse} onChange={(e) => setAdresse(e.target.value)} autoComplete="off" />
        </div>
      </div>
      <div aria-live="polite">
        {rep && !commune.trim() && <p className="fr-text--sm fr-mb-1w">Voie trouvée à <strong>{communeRep}</strong>.</p>}
        {rep && <ReponseAdresse rep={rep} commune={communeRep} />}
        {!commune.trim() && adresse.trim().length > 3 && trouvees.length === 0 && <p className="sr-reponse sr-reponse--neutre">Cette voie n'a été trouvée dans aucune commune. Précisez la commune, ou vérifiez l'orthographe.</p>}
        {trouvees.length > 1 && <p className="sr-reponse sr-reponse--neutre">Cette voie existe dans plusieurs communes ({trouvees.map((x) => x.c).join(", ")}) : précisez la commune.</p>}
      </div>
    </section>
  );
}

function ReponseAdresse({ rep, commune }: { rep: Reponse; commune: string }) {
  const portions = (
    <ul className="sr-portions fr-text--sm">
      {rep.regles.slice(0, 6).map((r) => (
        <li key={r.id}>
          {r.voie}, {numerosEnClair(r)} → <strong>{r.college}</strong>{r.ecole ? <span className="texte-discret"> (école {r.ecole})</span> : null}
        </li>
      ))}
    </ul>
  );
  if (rep.statut === "hors") return <p className="sr-reponse sr-reponse--neutre">« {commune} » n'est pas dans la sectorisation importée pour cette rentrée.</p>;
  if (rep.statut === "introuvable") return <p className="sr-reponse sr-reponse--neutre">Cette voie n'est pas dans la sectorisation de {commune}. Vérifiez l'orthographe, ou cherchez-la dans le tableau ci-dessous.</p>;
  if (rep.statut === "ambigu") {
    return (
      <div className="sr-reponse sr-reponse--attention">
        <p className="fr-mb-1w"><strong>Plusieurs collèges possibles : {rep.colleges.map((c) => c.college).join(" ou ")}.</strong> {rep.numero ? "Le numéro ne suffit pas à trancher." : "Précisez le numéro."}</p>
        {portions}
      </div>
    );
  }
  return (
    <div className={`sr-reponse ${rep.statut === "trouve" ? "sr-reponse--ok" : "sr-reponse--attention"}`}>
      <p className="fr-mb-1w">
        <span className="sr-reponse__college">{rep.colleges[0].college}</span>
        {rep.statut === "approche" && <span className="fr-badge fr-badge--sm fr-badge--warning fr-ml-1w">à vérifier</span>}
      </p>
      {rep.voieRapprochee && <p className="fr-text--sm fr-mb-1w">Voie rapprochée : <strong>{rep.voieRapprochee}</strong>. Vérifiez que c'est bien la même.</p>}
      {portions}
    </div>
  );
}

/* ---------------------------------------------------------------- changements ---------------------------------------------------------------- */

function Changements({ liste, de, a }: { liste: Changement[]; de: number; a: number }) {
  const [tout, setTout] = useState(false);
  const vus = tout ? liste : liste.slice(0, 10);
  return (
    <section className="bloc fr-mt-3w" aria-labelledby="sr-chg-titre">
      <h3 id="sr-chg-titre" className="fr-h6 fr-mb-1w">Ce qui change entre {de} et {a}</h3>
      <div className="fr-table fr-table--sm fr-table--no-caption fr-mb-0">
        <table>
          <caption>Voies qui changent de collège</caption>
          <thead>
            <tr>
              <th scope="col">Commune</th>
              <th scope="col">Voie</th>
              <th scope="col">{de}</th>
              <th scope="col">{a}</th>
            </tr>
          </thead>
          <tbody>
            {vus.map((c) => (
              <tr key={`${c.commune}|${c.voie}`}>
                <td>{c.commune}</td>
                <td>{c.voie}</td>
                <td>{c.avant.join(", ") || <span className="texte-discret">absente</span>}</td>
                <td><strong>{c.apres.join(", ") || <span className="texte-discret">absente</span>}</strong></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {liste.length > 10 && (
        <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline fr-mt-1w" onClick={() => setTout(!tout)}>
          {tout ? "Réduire" : `Voir les ${nf(liste.length)} voies`}
        </button>
      )}
    </section>
  );
}

/* ---------------------------------------------------------------- tableau ---------------------------------------------------------------- */

function TableauRegles({ regles, communes, colleges }: { regles: RegleRue[]; communes: string[]; colleges: string[] }) {
  const [commune, setCommune] = useState("");
  const [college, setCollege] = useState("");
  const [recherche, setRecherche] = useState("");
  const [nombre, setNombre] = useState(PAR_PAGE);
  const q = normaliser(recherche);
  const visibles = regles
    .filter((r) => (!commune || cleCommune(r.commune) === cleCommune(commune)) && (!college || r.college === college) && (!q || normaliser(`${r.voie} ${r.ecole}`).includes(q)))
    .sort((x, y) => x.commune.localeCompare(y.commune, "fr") || x.voie.localeCompare(y.voie, "fr") || (Number.parseInt(x.debut) || 0) - (Number.parseInt(y.debut) || 0));
  return (
    <section className="fr-mt-3w" aria-labelledby="sr-tableau-titre">
      <h3 id="sr-tableau-titre" className="fr-h6 fr-mb-1w">Toutes les rues</h3>
      <div className="pj-barre">
        <input className="fr-input sr-filtre" type="search" placeholder="Voie ou école" aria-label="Rechercher une voie ou une école" value={recherche} onChange={(e) => (setRecherche(e.target.value), setNombre(PAR_PAGE))} />
        {communes.length > 1 && (
          <select className="fr-select sr-filtre" aria-label="Commune" value={commune} onChange={(e) => (setCommune(e.target.value), setNombre(PAR_PAGE))}>
            <option value="">Toutes les communes</option>
            {communes.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        )}
        <select className="fr-select sr-filtre" aria-label="Collège" value={college} onChange={(e) => (setCollege(e.target.value), setNombre(PAR_PAGE))}>
          <option value="">Tous les collèges</option>
          {colleges.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
        <span className="fr-text--sm texte-discret" role="status">{pluriel(visibles.length, "portion")}</span>
      </div>
      {!visibles.length ? (
        <p className="etat-vide">Aucune rue ne passe ces filtres.</p>
      ) : (
        <div className="fr-table fr-table--sm fr-table--no-caption">
          <table>
            <caption>Portions de rue et collège de secteur</caption>
            <thead>
              <tr>
                {communes.length > 1 && <th scope="col">Commune</th>}
                <th scope="col">Voie</th>
                <th scope="col">Numéros</th>
                <th scope="col">École de secteur</th>
                <th scope="col">Collège</th>
              </tr>
            </thead>
            <tbody>
              {visibles.slice(0, nombre).map((r) => (
                <tr key={r.id}>
                  {communes.length > 1 && <td>{r.commune}</td>}
                  <td>{r.voie}</td>
                  <td>{numerosEnClair(r)}</td>
                  <td>{r.ecole}</td>
                  <td>{r.college}{!r.uaiCollege && <span className="texte-discret" title="Ce libellé n'a pas été rapproché d'un collège publié"> *</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {visibles.length > nombre && (
        <button type="button" className="fr-btn fr-btn--tertiary fr-mt-1w" onClick={() => setNombre(nombre + PAR_PAGE)}>
          Afficher les {Math.min(PAR_PAGE, visibles.length - nombre)} suivantes ({nf(visibles.length - nombre)} restantes)
        </button>
      )}
    </section>
  );
}

/* ---------------------------------------------------------------- import ---------------------------------------------------------------- */

interface ColonneChoisie {
  index: number;
  entete: string;
  garder: boolean;
  rentree: string;
  lecture: Lecture;
}

/** §SECTO-RUES-IMPORT — L'import du fichier du Département : une colonne de collège = une rentrée. */
function FenetreImportRues({ colleges, existantes, onFait, onFermer }: { colleges: College[]; existantes: RegleRue[]; onFait: () => void; onFermer: () => void }) {
  const m = useMagasin();
  const [fichier, setFichier] = useState<{ nom: string; f: FichierDepartement } | null>(null);
  const [colonnes, setColonnes] = useState<ColonneChoisie[]>([]);
  /** Libellé écrit (« EMILE ZOLA ») → UAI retenu. */
  const [uais, setUais] = useState<Record<string, string>>({});
  const [etat, setEtat] = useState("");
  const [envoi, setEnvoi] = useState(false);
  const publics = colleges.filter((c) => c.secteur !== "Privé").sort((a, b) => a.nom.localeCompare(b.nom, "fr"));

  const lire = async (liste: FileList | null) => {
    setEtat("");
    const f = liste?.[0];
    if (!f) return;
    try {
      const lu = lireFichierDepartement(lireClasseurBrut(new Uint8Array(await f.arrayBuffer())));
      if (!lu) {
        setFichier(null);
        setEtat(`« ${f.name} » : les colonnes attendues (« Libelle Commune », « Type et Libelle de voie » et au moins une colonne de collège) n'ont pas été trouvées.`);
        return;
      }
      const cols = lu.colonnes.map((c) => ({ index: c.index, entete: c.entete, garder: true, rentree: c.rentree ? String(c.rentree) : "", lecture: reglesDuFichier(lu, c.index) }));
      // Rapprochement des libellés : par leur nom et les communes de leurs rues (§SECTO-RAPPROCHER).
      const u: Record<string, string> = {};
      for (const c of cols) {
        for (const l of c.lecture.libelles.values()) {
          if (u[l.college] !== undefined) continue;
          const communes = new Set([...l.communes].map((x) => x.toLowerCase()));
          const deja = existantes.find((r) => r.college === l.college && r.uaiCollege)?.uaiCollege;
          u[l.college] = deja ?? rapprocherCollege(l.college, communes, publics) ?? "";
        }
      }
      setFichier({ nom: f.name, f: lu });
      setColonnes(cols);
      setUais(u);
    } catch {
      setFichier(null);
      setEtat(`« ${f.name} » n'a pas pu être lu (un classeur .xlsx est attendu).`);
    }
  };

  const gardees = colonnes.filter((c) => c.garder);
  const anValide = (t: string) => /^20\d\d$/.test(t.trim());
  const doublon = new Set(gardees.map((c) => c.rentree)).size < gardees.length;
  const libellesGardes = [...new Set(gardees.flatMap((c) => [...c.lecture.libelles.values()].map((l) => l.college)))].sort((a, b) => a.localeCompare(b, "fr"));
  const pret = fichier && gardees.length > 0 && gardees.every((c) => anValide(c.rentree)) && !doublon;
  const changer = (i: number, x: Partial<ColonneChoisie>) => setColonnes(colonnes.map((c, k) => (k === i ? { ...c, ...x } : c)));

  const enregistrer = async () => {
    if (!pret || !fichier) return;
    setEnvoi(true);
    setEtat("");
    try {
      const maintenant = Math.floor(Date.now() / 1000);
      let total = 0;
      for (const c of gardees) {
        const an = Number(c.rentree);
        const communes = new Set(c.lecture.regles.map((r) => cleCommune(r.commune)));
        // Les communes du fichier remplacent les leurs pour cette rentrée ; les autres communes restent.
        const anciennes = existantes.filter((r) => r.rentree === an && communes.has(cleCommune(r.commune))).map((r) => r.id);
        const rs = c.lecture.regles;
        const actions: unknown[] = anciennes.length ? [["BulkRemoveRecord", "SectoRues", anciennes]] : [];
        for (let k = 0; k < rs.length; k += 2000) {
          const t = rs.slice(k, k + 2000);
          actions.push(["BulkAddRecord", "SectoRues", t.map(() => null), {
            Rentree: t.map(() => libelleRentree(an)),
            CodeCommune: t.map((r) => r.codeCommune),
            Commune: t.map((r) => r.commune),
            CodePostal: t.map((r) => r.codePostal),
            Voie: t.map((r) => r.voie),
            NumDebut: t.map((r) => r.debut),
            NumFin: t.map((r) => r.fin),
            Parite: t.map((r) => r.parite),
            Ecole: t.map((r) => r.ecole),
            College: t.map((r) => r.college),
            UAICollege: t.map((r) => uais[r.college] ?? ""),
            Fichier: t.map(() => fichier.nom),
            ImporteLe: t.map(() => maintenant),
            ImportePar: t.map(() => m.session.email),
          }]);
        }
        await m.ecrireAvecSignal(actions as never);
        total += rs.length;
      }
      setEtat(`${pluriel(total, "portion")} de rue enregistrée${total > 1 ? "s" : ""} pour ${gardees.map((c) => `la rentrée ${c.rentree}`).join(" et ")}.`);
      setFichier(null);
      setColonnes([]);
      onFait();
    } catch {
      setEtat("L'enregistrement a échoué. Réessayez.");
    } finally {
      setEnvoi(false);
    }
  };

  return (
    <Fenetre titre="Importer la sectorisation du Département" onFermer={onFermer} large>
      <p className="fr-text--sm">
        Choisissez le classeur de <strong>sectorisation des rues</strong> envoyé par le Conseil départemental (une ligne par rue ou portion de rue). Chaque colonne de collège est une rentrée : pour chacune, les communes du fichier remplacent ce qui était enregistré pour elles ; les autres communes ne changent pas.
      </p>
      <div className="fr-upload-group">
        <label className="fr-label" htmlFor="sr-fichier">Fichier du Département<span className="fr-hint-text">.xlsx</span></label>
        <input className="fr-upload" type="file" id="sr-fichier" accept=".xlsx,.xlsm" onChange={(e) => void lire(e.target.files)} />
      </div>

      {fichier && (
        <>
          <h3 className="fr-h6 fr-mt-3w fr-mb-1w">Colonnes de collège</h3>
          <div className="fr-table fr-table--sm fr-table--no-caption fr-mb-1w">
            <table>
              <caption>Colonnes de collège du fichier</caption>
              <thead>
                <tr>
                  <th scope="col">Importer</th>
                  <th scope="col">Colonne du fichier</th>
                  <th scope="col">Rentrée</th>
                  <th scope="col">Ce qui sera enregistré</th>
                </tr>
              </thead>
              <tbody>
                {colonnes.map((c, i) => {
                  const l = c.lecture;
                  const nbCommunes = new Set(l.regles.map((r) => cleCommune(r.commune))).size;
                  return (
                    <tr key={c.index}>
                      <td>
                        <div className="fr-checkbox-group fr-checkbox-group--sm">
                          <input type="checkbox" id={`sr-col-${i}`} checked={c.garder} onChange={(e) => changer(i, { garder: e.target.checked })} />
                          <label className="fr-label" htmlFor={`sr-col-${i}`}><span className="fr-sr-only">Importer « {c.entete} »</span></label>
                        </div>
                      </td>
                      <td>{c.entete}</td>
                      <td>
                        <input className={`fr-input cs-reglages__court${!c.garder || anValide(c.rentree) ? "" : " fr-input--error"}`} inputMode="numeric" aria-label={`Rentrée de « ${c.entete} »`} placeholder="2027" value={c.rentree} disabled={!c.garder} onChange={(e) => changer(i, { rentree: e.target.value.trim() })} />
                      </td>
                      <td className="fr-text--sm">
                        {pluriel(l.regles.length, "portion")} de rue, {pluriel(nbCommunes, "commune")}
                        {l.sansCollege.length > 0 && <span className="sr-note"> · {pluriel(l.sansCollege.length, "ligne")} sans collège, ignorée{l.sansCollege.length > 1 ? "s" : ""} ({l.sansCollege.slice(0, 3).map((x) => `${x.voie || "?"}, ligne ${x.ligne}`).join(" ; ")})</span>}
                        {l.communeDeduite.length > 0 && <span className="sr-note"> · {pluriel(l.communeDeduite.length, "ligne")} sans commune, rattachée{l.communeDeduite.length > 1 ? "s" : ""} par déduction (ligne{l.communeDeduite.length > 1 ? "s" : ""} {l.communeDeduite.slice(0, 5).join(", ")})</span>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {doublon && <p className="fr-error-text">Deux colonnes ont la même rentrée : changez l'une d'elles, ou décochez-la.</p>}

          {libellesGardes.length > 0 && (
            <>
              <h3 className="fr-h6 fr-mt-3w fr-mb-1w">Collèges</h3>
              <p className="fr-text--sm fr-mb-1w">Chaque libellé du Département est rapproché d'un collège publié (pour les projections et la carte). Corrigez si besoin ; un collège qui n'existe pas encore (projet) peut rester sans correspondance.</p>
              <table className="pj-taux">
                <thead>
                  <tr>
                    <th scope="col">Collège dans le fichier</th>
                    <th scope="col">Collège publié</th>
                  </tr>
                </thead>
                <tbody>
                  {libellesGardes.map((lib) => (
                    <tr key={lib}>
                      <th scope="row">{lib}</th>
                      <td>
                        <select className="fr-select" aria-label={`Collège publié pour « ${lib} »`} value={uais[lib] ?? ""} onChange={(e) => setUais({ ...uais, [lib]: e.target.value })}>
                          <option value="">— Aucun (collège en projet, par exemple) —</option>
                          {publics.map((c) => (
                            <option key={c.uai} value={c.uai}>{c.nom} ({c.commune})</option>
                          ))}
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}
          <button type="button" className="fr-btn fr-mt-2w" disabled={envoi || !pret} onClick={() => void enregistrer()}>
            {envoi ? "Enregistrement…" : gardees.length ? `Enregistrer pour ${gardees.map((c) => c.rentree || "?").join(" et ")}` : "Cochez au moins une colonne"}
          </button>
        </>
      )}
      {etat && <p className="fr-text--sm fr-mt-1w" role="status">{etat}</p>}
    </Fenetre>
  );
}
