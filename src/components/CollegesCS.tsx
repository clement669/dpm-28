/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §COLLEGES-ONGLET — Version 0.36.1 : l'onglet « Collèges » de la carte scolaire.
 *
 * Les collèges d'Eure-et-Loir depuis 2019 (effectifs publiés), et leur projection jusqu'à la
 * rentrée choisie dans l'onglet Projections : les 6e d'après les CM2 des communes de leur secteur
 * (§COLLEGES-PROJECTION), les autres niveaux par glissement. Un clic sur un collège ouvre son
 * détail : niveaux, courbe, d'où viennent ses futurs 6e, taux appliqués.
 */
import { AffectationSecto, attendusSecto } from "../lib/secto";
import { FenetreImportSecto } from "./ImportSecto";
import { useMemo, useState } from "react";
import type { EcoleCS } from "../lib/carteScolaire";
import { College, controlerColleges, LIBELLES_COLLEGE, NIVEAUX_COLLEGE, partsSecteurs, ProjectionCollege, projeterColleges, totalCollege } from "../lib/colleges";
import { pourcentage } from "../lib/historique";
import type { ProjectionEcole } from "../lib/projections";
import type { Secteur } from "../lib/secteurs";
import { Camembert } from "./ProjectionsCS";
import { CourbeProjection, PointCourbe } from "./CourbeProjection";
import { Fenetre } from "./Fenetre";

const nf = (n: number | null | undefined, d = 0) => (n === null || n === undefined ? "—" : n.toLocaleString("fr-FR", { maximumFractionDigits: d }));
const signe = (n: number) => (n === 0 ? "=" : `${n > 0 ? "+" : "−"}${nf(Math.abs(n))}`);
const taux = (x: number) => x.toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/**
 * Les CM2 d'une commune à une rentrée : écoles fermées comprises pour le passé ; pour une rentrée
 * à venir (ou connue par le seul constat pour une partie des écoles), la projection de chaque
 * école complète ce que la série ne dit pas.
 */
export function cm2ParCommune(ecoles: EcoleCS[], projections: Map<string, ProjectionEcole>): (codeCommune: string, an: number) => number | null {
  const table = new Map<string, Map<number, number>>();
  const ajouter = (code: string, an: number, v: number) => {
    const m = table.get(code) ?? new Map<number, number>();
    m.set(an, (m.get(an) ?? 0) + v);
    table.set(code, m);
  };
  for (const e of ecoles) {
    if (!e.codeCommune) continue;
    const vus = new Set<number>();
    for (const a of e.serie) {
      if (a.niveaux.cm2 === undefined) continue;
      ajouter(e.codeCommune, a.an, a.niveaux.cm2);
      vus.add(a.an);
    }
    const p = projections.get(e.uai);
    if (p) for (const [an, et] of p.annees) if (et.projete && !vus.has(an)) ajouter(e.codeCommune, an, et.niveaux.cm2);
  }
  return (code, an) => table.get(code)?.get(an) ?? null;
}

/** Les projections des collèges, calculées une fois pour la page. */
export function useColleges(liste: College[], ecoles: EcoleCS[], projections: Map<string, ProjectionEcole>, secteurs: Secteur[], cible: number, affectations: AffectationSecto[] = []) {
  return useMemo(() => {
    const parts = partsSecteurs(secteurs);
    const cm2 = cm2ParCommune(ecoles, projections);
    // 0.41.1 : les affectations de Secto de la première rentrée à venir (§SECTO).
    const base = Math.max(0, ...liste.map((c) => c.serie[c.serie.length - 1]?.an ?? 0));
    const rentree = Math.min(...affectations.map((a) => a.rentree).filter((a) => a > base), Infinity);
    const secto = Number.isFinite(rentree) ? { rentree, attendus: attendusSecto(affectations, rentree) } : undefined;
    return { parts, projections: projeterColleges(liste, parts, cm2, cible, secto), controle: controlerColleges(liste, parts, cm2), secto };
  }, [liste, ecoles, projections, secteurs, cible, affectations]);
}

export type ProjectionsColleges = ReturnType<typeof useColleges>;

/** La courbe d'un collège (ou de plusieurs, additionnés). */
export function courbeColleges(liste: College[], pc: ProjectionsColleges, cible: number): PointCourbe[] {
  const ans = new Set<number>();
  for (const c of liste) for (const a of c.serie) ans.add(a.an);
  const points: PointCourbe[] = [...ans]
    .sort((a, b) => a - b)
    .map((an) => ({ an, valeur: liste.reduce((s, c) => s + totalCollege(c.serie.find((a) => a.an === an) ?? { an, niveaux: { n6: 0, n5: 0, n4: 0, n3: 0 }, segpa: 0, ulis: 0, projete: false }), 0), nature: "publiee" as const }));
  const base = Math.max(...points.map((p) => p.an));
  for (let an = base + 1; an <= cible; an++) {
    let t = 0;
    for (const c of liste) {
      const x = pc.projections.get(c.uai)?.annees.get(an);
      if (!x) return points;
      t += totalCollege(x);
    }
    points.push({ an, valeur: t, nature: "projetee" });
  }
  return points;
}

export function OngletColleges({ liste, pc, cible, secteursImportes, affectations = [], sansSecto = false, onRecharger }: {
  liste: College[];
  pc: ProjectionsColleges;
  cible: number;
  secteursImportes: boolean;
  /** 0.41.1 : les affectations des fichiers Secto (§SECTO), et de quoi les relire après un import. */
  affectations?: AffectationSecto[];
  sansSecto?: boolean;
  onRecharger?: () => void;
}) {
  const [recherche, setRecherche] = useState("");
  const [importSecto, setImportSecto] = useState(false);
  const [detail, setDetail] = useState<College | null>(null);
  const [prives, setPrives] = useState(true);
  const q = recherche.trim().toLocaleLowerCase("fr").normalize("NFD").replace(/\p{M}/gu, "");
  const visibles = liste.filter((c) => (prives || c.secteur !== "Privé") && (!q || `${c.nom} ${c.commune} ${c.uai}`.toLocaleLowerCase("fr").normalize("NFD").replace(/\p{M}/gu, "").includes(q)));
  const lignes = visibles
    .map((c) => {
      const p = pc.projections.get(c.uai);
      const d = c.serie[c.serie.length - 1];
      const f = p?.annees.get(cible);
      return { c, p, d, f, ecart: f && d ? totalCollege(f) - totalCollege(d) : 0 };
    })
    .sort((a, b) => a.ecart - b.ecart);
  const base = Math.max(...liste.map((c) => c.serie[c.serie.length - 1]?.an ?? 0));
  const totalBase = lignes.reduce((s, l) => s + (l.d ? totalCollege(l.d) : 0), 0);
  const totalCible = lignes.reduce((s, l) => s + (l.f ? totalCollege(l.f) : 0), 0);
  const six = lignes.reduce((s, l) => s + (l.f?.niveaux.n6 ?? 0), 0);
  const sixBase = lignes.reduce((s, l) => s + (l.d?.niveaux.n6 ?? 0), 0);
  const avecSecteur = lignes.filter((l) => l.p?.arrivee).length;

  if (!liste.length) {
    return <p className="etat-vide">Les effectifs des collèges ne sont pas encore lus (site du ministère injoignable ?). Réessayez avec « Actualiser ».</p>;
  }
  return (
    <section aria-label="Collèges">
      <div className="pj-barre">
        <input className="fr-input cs-colleges__recherche" type="search" placeholder="Collège, commune ou UAI" aria-label="Rechercher un collège" value={recherche} onChange={(e) => setRecherche(e.target.value)} />
        <div className="fr-toggle fr-toggle--label-left pj-interrupteur">
          <input type="checkbox" className="fr-toggle__input" id="cl-prives" checked={prives} onChange={(e) => setPrives(e.target.checked)} />
          <label className="fr-toggle__label" htmlFor="cl-prives">Collèges privés</label>
        </div>
        <button type="button" className="fr-btn fr-btn--sm fr-btn--secondary fr-btn--icon-left fr-icon-upload-line" onClick={() => setImportSecto(true)}>
          Importer Secto{pc.secto ? ` (${pc.secto.attendus.size} collège${pc.secto.attendus.size > 1 ? "s" : ""})` : ""}
        </button>
      </div>
      {pc.secto && (
        <p className="pj-invite fr-text--sm">
          <span className="fr-icon-checkbox-circle-line fr-icon--sm" aria-hidden="true" /> Les 6e de {pc.secto.rentree} viennent de <strong>Secto</strong> pour {pc.secto.attendus.size} collège{pc.secto.attendus.size > 1 ? "s" : ""} ({[...pc.secto.attendus.values()].reduce((a, b) => a + b, 0).toLocaleString("fr-FR")} élèves de CM2 affectés), et des parts de commune pour les autres.
        </p>
      )}
      {importSecto && (
        <FenetreImportSecto
          colleges={liste}
          rentreeParDefaut={Math.max(0, ...liste.map((c) => c.serie[c.serie.length - 1]?.an ?? 0)) + 1}
          affectations={affectations}
          manquante={sansSecto}
          onFait={() => onRecharger?.()}
          onFermer={() => setImportSecto(false)}
        />
      )}
      {!secteursImportes && (
        <p className="pj-invite fr-text--sm">
          <span className="fr-icon-map-pin-2-line fr-icon--sm" aria-hidden="true" /> Sans secteurs de collège importés (sur la carte), les 6e de chaque collège sont projetées par la moyenne de ses trois dernières rentrées. Importez les secteurs pour les projeter d'après les CM2 des communes de chaque secteur.
        </p>
      )}
      <div className="cs-chiffres pj-chiffres">
        <div className="cs-chiffre">
          <span className="cs-chiffre__titre">Collégiens projetés en {cible}</span>
          <span className="cs-chiffre__valeur">{nf(totalCible)}</span>
          <span className={`cs-chiffre__ecart${totalCible > totalBase ? " cs-chiffre__ecart--hausse" : totalCible < totalBase ? " cs-chiffre__ecart--baisse" : ""}`}>
            <strong>{totalBase ? pourcentage((totalCible - totalBase) / totalBase) : ""}</strong> {signe(totalCible - totalBase)} par rapport à {base}
          </span>
        </div>
        <div className="cs-chiffre">
          <span className="cs-chiffre__titre">Élèves de 6e en {cible}</span>
          <span className="cs-chiffre__valeur">{nf(six)}</span>
          <span className="cs-chiffre__ecart">{signe(six - sixBase)} par rapport à {base} · {avecSecteur} collège{avecSecteur > 1 ? "s" : ""} sur {lignes.length} projeté{avecSecteur > 1 ? "s" : ""} d'après leur secteur</span>
        </div>
        <div className="cs-chiffre">
          <span className="cs-chiffre__titre">Justesse du calcul{pc.controle ? `, vérifiée sur ${pc.controle.an}` : ""}</span>
          <span className="cs-chiffre__valeur">{pc.controle ? <>± {nf(pc.controle.erreurMoyenne)}<span className="pj-marge"> élèves par collège</span></> : "—"}</span>
          <span className="cs-chiffre__ecart">{pc.controle ? `Sur le total : ${nf(Math.abs(pc.controle.biais * 100), 1)} % ${pc.controle.biais > 0 ? "trop haut" : pc.controle.biais < 0 ? "trop bas" : ""}.` : "pas encore de rentrée sur laquelle le vérifier"}</span>
        </div>
      </div>
      <section className="bloc pj-courbe" aria-label="Collégiens dans le temps">
        <h3 className="fr-h6 fr-mb-1w">Collégiens {visibles.length === liste.length ? "du département" : "des collèges affichés"}, jusqu'à {cible}</h3>
        <CourbeProjection titre="Collégiens dans le temps" unite="élèves" points={courbeColleges(visibles, pc, cible)} usage="colleges" />
      </section>
      <div className="fr-table fr-table--sm fr-table--no-caption cs-tableau">
        <div className="fr-table__wrapper">
          <div className="fr-table__container">
            <div className="fr-table__content">
              <table>
                <caption>Collèges et projection jusqu'à {cible}</caption>
                <thead>
                  <tr>
                    <th scope="col">Collège</th>
                    <th scope="col">6e {base}</th>
                    <th scope="col">Élèves {base}</th>
                    <th scope="col">6e {cible}</th>
                    <th scope="col">Élèves {cible}</th>
                    <th scope="col">Écart</th>
                    <th scope="col" title="6e réelles ÷ CM2 attendus des communes du secteur, sur les trois dernières rentrées">Arrivée en 6e</th>
                  </tr>
                </thead>
                <tbody>
                  {lignes.map(({ c, p, d, f, ecart }) => (
                    <tr key={c.uai}>
                      <th scope="row">
                        <button type="button" className="cs-tableau__ecole" onClick={() => setDetail(c)}>{c.nom}</button>
                        <span className="cs-tableau__commune">{c.commune}{c.rep ? " · REP" : ""}</span>
                      </th>
                      <td className="cs-nombre">{nf(d?.niveaux.n6)}</td>
                      <td className="cs-nombre">{nf(d ? totalCollege(d) : null)}</td>
                      <td className="cs-nombre"><strong>{nf(f?.niveaux.n6)}</strong></td>
                      <td className="cs-nombre"><strong>{nf(f ? totalCollege(f) : null)}</strong></td>
                      <td className={`cs-nombre${ecart > 0 ? " cs-hausse" : ecart < 0 ? " cs-baisse" : ""}`}>{signe(ecart)}</td>
                      <td className="fr-text--sm">{p?.arrivee ? `${taux(p.arrivee.valeur)} · ${p.secteur.length} commune${p.secteur.length > 1 ? "s" : ""}` : <span className="texte-discret">moyenne des 6e</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
      <p className="fr-text--xs texte-discret fr-mt-2w">
        Effectifs publiés par le ministère depuis la rentrée 2019, SEGPA et ULIS comprises. Les 6e d'un collège public viennent des CM2 des communes de son secteur, pondérés par la part de chaque commune qui va dans ce collège (secteurs importés sur la carte), multipliés par son taux d'arrivée observé ; les autres niveaux glissent d'une année à l'autre.
      </p>
      {detail && <DetailCollege college={detail} p={pc.projections.get(detail.uai)} pc={pc} cible={cible} onFermer={() => setDetail(null)} />}
    </section>
  );
}

function DetailCollege({ college: c, p, pc, cible, onFermer }: { college: College; p: ProjectionCollege | undefined; pc: ProjectionsColleges; cible: number; onFermer: () => void }) {
  const ans = [...(p?.annees.keys() ?? c.serie.map((a) => a.an))].sort((a, b) => a - b);
  const origines = p?.origines.get(cible) ?? [];
  return (
    <Fenetre titre={`${c.nom}, ${c.commune}`} onFermer={onFermer} large>
      <div className="fr-table fr-table--sm fr-table--no-caption dans-le-temps__tableau">
        <div className="fr-table__wrapper">
          <div className="fr-table__container">
            <div className="fr-table__content">
              <table>
                <caption>Élèves par niveau</caption>
                <thead>
                  <tr>
                    <th scope="col">Rentrée</th>
                    {NIVEAUX_COLLEGE.map((n) => <th key={n} scope="col">{LIBELLES_COLLEGE[n]}</th>)}
                    <th scope="col">dont SEGPA</th>
                    <th scope="col">dont ULIS</th>
                    <th scope="col">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {ans.map((an) => {
                    const a = p?.annees.get(an) ?? c.serie.find((x) => x.an === an)!;
                    return (
                      <tr key={an} className={a.projete ? "pj-projete" : ""}>
                        <th scope="row">{an}{a.projete ? " (projetée)" : ""}</th>
                        {NIVEAUX_COLLEGE.map((n) => <td key={n} className="cs-nombre">{nf(a.niveaux[n])}</td>)}
                        <td className="cs-nombre">{nf(a.segpa)}</td>
                        <td className="cs-nombre">{nf(a.ulis)}</td>
                        <td className="cs-nombre"><strong>{nf(totalCollege(a))}</strong></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
      <CourbeProjection titre={`Élèves de ${c.nom}`} unite="élèves" hauteur={170} largeur={840} points={courbeColleges([c], pc, cible)} usage="colleges" />
      {p?.secto && (
        <p className="fr-text--sm pj-justesse">
          <strong>Secto</strong> : {p.secto.affectes.toLocaleString("fr-FR")} élèves de CM2 affectés à ce collège pour la rentrée {p.secto.rentree}, multipliés par le taux d'arrivée{" "}
          {p.secto.tauxPropre ? `du collège (${taux(p.secto.taux)})` : `moyen des collèges (${taux(p.secto.taux)}), faute de secteur connu`} :{" "}
          <strong>{Math.round(p.secto.affectes * p.secto.taux).toLocaleString("fr-FR")} élèves de 6e</strong> attendus. Les parts de commune ci-dessous ne servent plus pour cette rentrée.
        </p>
      )}
      <div className="pj-detail">
        {origines.length > 0 && (
          <section className="pj-detail__bloc">
            <h3 className="fr-h6 fr-mb-1w">D'où viennent les 6e de {cible}</h3>
            <Camembert titre="CM2 attendus par commune" unite="CM2" parts={origines.filter((o) => o.cm2 > 0).map((o) => ({ libelle: o.commune, valeur: o.cm2 }))} />
            <p className="fr-text--xs texte-discret fr-mb-0">CM2 de {cible - 1} de chaque commune du secteur (connus ou projetés), pour la part qui va dans ce collège ; multipliés par le taux d'arrivée ({taux(p!.arrivee!.valeur)}).</p>
          </section>
        )}
        <section className="pj-detail__bloc">
          <h3 className="fr-h6 fr-mb-1w">Les taux appliqués</h3>
          <table className="pj-taux">
            <tbody>
              <tr>
                <th scope="row">Arrivée en 6e</th>
                <td className="cs-nombre">{p?.arrivee ? taux(p.arrivee.valeur) : "—"}</td>
                <td className="fr-text--sm">{p?.arrivee ? `6e réelles ÷ CM2 attendus (rentrées ${p.arrivee.rentrees.join(", ")})` : "pas de secteur connu : moyenne des trois dernières 6e"}</td>
              </tr>
              {(["n6>n5", "n5>n4", "n4>n3"] as const).map((k) => (
                <tr key={k}>
                  <th scope="row">{{ "n6>n5": "6e → 5e", "n5>n4": "5e → 4e", "n4>n3": "4e → 3e" }[k]}</th>
                  <td className="cs-nombre">{p ? taux(p.passages[k]) : "—"}</td>
                  <td className="fr-text--sm">taux de passage du collège, sur trois passages</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </div>
    </Fenetre>
  );
}
