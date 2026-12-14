/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §COURRIEL-DEPOSE — Version 0.54.0 : un courriel (.eml, enregistré depuis Thunderbird) déposé
 * dans un dossier. Deux temps : d'abord ce qu'on garde (le courriel en PDF lisible, ses pièces
 * jointes, le fichier d'origine), puis ce qu'on peut en tirer (dates en jalons, établissements
 * cités en liens vers l'annuaire, tableaux en Excel). Rien n'est créé sans avoir été coché.
 */
import { useEffect, useMemo, useState } from "react";
import { useMagasin } from "../donnees/magasin";
import { Dossier } from "../donnees/modele";
import { useFichesAnnuaire } from "../ecrans/Annuaire";
import { CourrielLu, celluleExcel, etablissementsCites, lireCourriel, nomArchive, nomExpediteur, pieceAccessoire, tableauxDuHtml } from "../lib/courrielLu";
import { tailleLisible } from "../lib/documents";
import { echeancesDuTexte } from "../lib/extraction";
import { lienVers } from "../navigation";
import { classeur, telecharger } from "../technique/xlsx";
import { Fenetre } from "./Fenetre";
import { ChoixDates } from "./Numerisation";

const dateLongue = (d: Date) =>
  d.toLocaleString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" });

/** §COURRIEL-PDF — La page d'archive : l'en-tête du courriel puis son texte, sans le HTML d'origine. */
function pageArchive(c: CourrielLu, pieces: string[]): HTMLElement {
  const article = document.createElement("article");
  article.className = "courriel-pdf";
  const h1 = document.createElement("h1");
  h1.textContent = c.objet || "(sans objet)";
  article.appendChild(h1);
  const table = document.createElement("table");
  table.className = "courriel-pdf__entete";
  const lignes: [string, string][] = [
    ["De", c.de],
    ["À", c.a],
    ["Copie", c.cc],
    ["Date", c.date ? dateLongue(c.date) : ""],
    ["Pièces jointes", pieces.join(" ; ")],
  ];
  for (const [nom, valeur] of lignes) {
    if (!valeur) continue;
    const tr = table.insertRow();
    const th = document.createElement("th");
    th.textContent = nom;
    tr.appendChild(th);
    tr.insertCell().textContent = valeur;
  }
  article.appendChild(table);
  for (const bloc of c.texte.split(/\n{2,}/)) {
    const p = document.createElement("p");
    bloc.split("\n").forEach((l, i) => {
      if (i) p.appendChild(document.createElement("br"));
      p.appendChild(document.createTextNode(l));
    });
    article.appendChild(p);
  }
  return article;
}

interface Propos {
  /** Les pièces jointes choisies, par rang dans le courriel. */
  pieces: boolean[];
  archive: boolean;
  origine: boolean;
}

export function FenetreCourriel({ fichier, dossier, onDeposer, onFermer }: { fichier: File; dossier: Dossier; onDeposer: (fichiers: File[]) => Promise<void>; onFermer: () => void }) {
  const m = useMagasin();
  const fiches = useFichesAnnuaire();
  const [courriel, setCourriel] = useState<CourrielLu | null>(null);
  const [erreur, setErreur] = useState("");
  const [choix, setChoix] = useState<Propos>({ pieces: [], archive: true, origine: false });
  const [etape, setEtape] = useState<"choix" | "envoi" | "suite">("choix");
  const [liensFaits, setLiensFaits] = useState(0);
  const [etabChoisis, setEtabChoisis] = useState<Set<string>>(new Set());
  const [tableauxJoints, setTableauxJoints] = useState(false);

  useEffect(() => {
    let vivant = true;
    void fichier.arrayBuffer().then(
      (b) => {
        if (!vivant) return;
        try {
          const c = lireCourriel(new Uint8Array(b));
          setCourriel(c);
          setChoix((x) => ({ ...x, pieces: c.pieces.map((p) => !pieceAccessoire(p)) }));
        } catch (e) {
          setErreur(`Ce courriel n'a pas pu être lu : ${e instanceof Error ? e.message : String(e)}`);
        }
      },
      () => vivant && setErreur("Ce fichier n'a pas pu être ouvert."),
    );
    return () => {
      vivant = false;
    };
  }, [fichier]);

  const echeances = useMemo(() => (courriel ? echeancesDuTexte(courriel.texte, courriel.date ?? undefined) : []), [courriel]);
  const tableaux = useMemo(() => (courriel ? tableauxDuHtml(courriel.html) : []), [courriel]);
  const cites = useMemo(() => {
    if (!courriel) return [];
    const deja = new Set(m.liens.filter((l) => l.dossier === dossier.id).map((l) => l.adresse));
    return etablissementsCites(`${courriel.objet}\n${courriel.texte}`, fiches).filter((f) => !deja.has(lienVers({ page: "annuaire", cle: f.cle })));
  }, [courriel, fiches]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => setEtabChoisis(new Set(cites.map((f) => f.cle))), [cites]);

  const nbFichiers = (choix.archive ? 1 : 0) + (choix.origine ? 1 : 0) + choix.pieces.filter(Boolean).length;

  const deposer = async () => {
    if (!courriel) return;
    setEtape("envoi");
    try {
      const fichiers: File[] = [];
      const pieces = courriel.pieces.filter((_, i) => choix.pieces[i]);
      if (choix.archive) {
        const { exporterPdf } = await import("../lib/exportPdf");
        const octets = await exporterPdf(pageArchive(courriel, courriel.pieces.filter((p) => !pieceAccessoire(p)).map((p) => p.nom)), { titre: courriel.objet || "Courriel", auteur: nomExpediteur(courriel.de), sujet: "Courriel" });
        fichiers.push(new File([new Uint8Array(octets)], nomArchive(courriel), { type: "application/pdf" }));
      }
      for (const p of pieces) fichiers.push(new File([new Uint8Array(p.octets)], p.nom, { type: p.type }));
      if (choix.origine) fichiers.push(fichier);
      await onDeposer(fichiers);
      setEtape("suite");
    } catch (e) {
      setErreur(`Le dépôt n'a pas abouti : ${e instanceof Error ? e.message : String(e)}`);
      setEtape("choix");
    }
  };

  const lier = async () => {
    const gardes = cites.filter((f) => etabChoisis.has(f.cle));
    const quand = Math.floor(Date.now() / 1000);
    await m.ecrireAvecSignal(gardes.map((f) => ["AddRecord", "Liens", null, { Dossier: dossier.id, Tache: null, Titre: `Annuaire : ${f.nom}${f.commune ? ` (${f.commune})` : ""}`, Adresse: lienVers({ page: "annuaire", cle: f.cle }), CreeLe: quand }]));
    setLiensFaits(gardes.length);
  };

  const classeurTableaux = () =>
    classeur(tableaux.map((t, i) => ({ nom: tableaux.length > 1 ? `Tableau ${i + 1}` : "Tableau", colonnes: t[0], lignes: t.slice(1).map((l) => l.map(celluleExcel)) })));
  const nomClasseur = () => nomArchive(courriel!).replace(/^Courriel/, "Tableaux du courriel").replace(/\.pdf$/, ".xlsx");

  const titre = etape === "suite" ? "Et ensuite ?" : "Déposer un courriel";
  return (
    <Fenetre titre={titre} onFermer={onFermer} large>
      {erreur && <p className="fr-error-text">{erreur}</p>}
      {!courriel && !erreur && <p>Lecture du courriel…</p>}
      {courriel && etape !== "suite" && (
        <>
          <dl className="courriel-depose__entete">
            <dt>Objet</dt>
            <dd>{courriel.objet || "(sans objet)"}</dd>
            <dt>De</dt>
            <dd>{courriel.de}</dd>
            {courriel.a && <><dt>À</dt><dd>{courriel.a}</dd></>}
            {courriel.date && <><dt>Date</dt><dd>{dateLongue(courriel.date)}</dd></>}
          </dl>
          <details className="courriel-depose__texte">
            <summary>Lire le message</summary>
            <div>{courriel.texte || "(message vide)"}</div>
          </details>
          <fieldset className="fr-fieldset fr-mt-2w">
            <legend className="fr-fieldset__legend fr-text--md">À joindre au dossier « {dossier.titre} »</legend>
            <div className="fr-fieldset__element">
              <div className="fr-checkbox-group">
                <input type="checkbox" id="courriel-archive" checked={choix.archive} onChange={(e) => setChoix({ ...choix, archive: e.target.checked })} />
                <label className="fr-label" htmlFor="courriel-archive">
                  Le courriel en PDF
                  <span className="fr-hint-text">{nomArchive(courriel)} : l'en-tête et le texte, lisibles et cherchables</span>
                </label>
              </div>
            </div>
            {courriel.pieces.map((p, i) => (
              <div className="fr-fieldset__element" key={i}>
                <div className="fr-checkbox-group">
                  <input type="checkbox" id={`courriel-piece-${i}`} checked={choix.pieces[i] ?? false} onChange={(e) => setChoix({ ...choix, pieces: choix.pieces.map((x, k) => (k === i ? e.target.checked : x)) })} />
                  <label className="fr-label" htmlFor={`courriel-piece-${i}`}>
                    {p.nom}
                    <span className="fr-hint-text">
                      Pièce jointe, {tailleLisible(p.octets.length)}
                      {p.enLigne ? " · image dans le message (logo, signature)" : /vcard/.test(p.type) || /\.vcf$/i.test(p.nom) ? " · carte de visite" : ""}
                    </span>
                  </label>
                </div>
              </div>
            ))}
            <div className="fr-fieldset__element">
              <div className="fr-checkbox-group">
                <input type="checkbox" id="courriel-origine" checked={choix.origine} onChange={(e) => setChoix({ ...choix, origine: e.target.checked })} />
                <label className="fr-label" htmlFor="courriel-origine">
                  Le fichier d'origine
                  <span className="fr-hint-text">{fichier.name} : à rouvrir dans Thunderbird, pour répondre ou transférer</span>
                </label>
              </div>
            </div>
          </fieldset>
          <ul className="fr-btns-group fr-btns-group--inline fr-btns-group--right">
            <li><button type="button" className="fr-btn fr-btn--secondary" onClick={onFermer}>Annuler</button></li>
            <li>
              <button type="button" className="fr-btn fr-icon-attachment-line fr-btn--icon-left" disabled={!nbFichiers || etape === "envoi"} onClick={() => void deposer()}>
                {etape === "envoi" ? "Dépôt en cours…" : nbFichiers > 1 ? `Joindre ${nbFichiers} fichiers` : nbFichiers === 1 ? "Joindre 1 fichier" : "Rien de coché"}
              </button>
            </li>
          </ul>
        </>
      )}
      {courriel && etape === "suite" && (
        <>
          <div className="fr-alert fr-alert--success fr-alert--sm fr-mb-3w">
            <p>Le courriel est joint au dossier « {dossier.titre} ».</p>
          </div>
          {!echeances.length && !cites.length && !liensFaits && !tableaux.length && <p>Ce courriel ne contient ni date, ni établissement de l'annuaire, ni tableau à reprendre.</p>}
          {echeances.length > 0 && (
            <section className="courriel-depose__suite">
              <h2 className="fr-h6">Des dates, en jalons</h2>
              <ChoixDates dossier={dossier} origine={courriel.objet || "ce courriel"} echeances={echeances} onFermer={onFermer} sansBoutons />
            </section>
          )}
          {(cites.length > 0 || liensFaits > 0) && (
            <section className="courriel-depose__suite">
              <h2 className="fr-h6">Des établissements cités, en liens vers l'annuaire</h2>
              {liensFaits ? (
                <p>{liensFaits > 1 ? `${liensFaits} liens ajoutés` : "1 lien ajouté"} aux documents du dossier.</p>
              ) : (
                <>
                  {cites.map((f) => (
                    <div className="fr-checkbox-group fr-checkbox-group--sm" key={f.cle}>
                      <input type="checkbox" id={`courriel-etab-${f.cle}`} checked={etabChoisis.has(f.cle)} onChange={(e) => { const s = new Set(etabChoisis); if (e.target.checked) s.add(f.cle); else s.delete(f.cle); setEtabChoisis(s); }} />
                      <label className="fr-label" htmlFor={`courriel-etab-${f.cle}`}>
                        {f.nom}
                        <span className="fr-hint-text">{[f.commune, f.uai].filter(Boolean).join(" · ")}</span>
                      </label>
                    </div>
                  ))}
                  <ul className="fr-btns-group fr-btns-group--inline fr-btns-group--right">
                    <li>
                      <button type="button" className="fr-btn fr-btn--secondary" disabled={!etabChoisis.size} onClick={() => void lier()}>
                        {etabChoisis.size > 1 ? `Ajouter ${etabChoisis.size} liens` : etabChoisis.size === 1 ? "Ajouter 1 lien" : "Aucun établissement coché"}
                      </button>
                    </li>
                  </ul>
                </>
              )}
            </section>
          )}
          {tableaux.length > 0 && (
            <section className="courriel-depose__suite">
              <h2 className="fr-h6">{tableaux.length > 1 ? `${tableaux.length} tableaux` : "Un tableau"}, en Excel</h2>
              <ul className="courriel-depose__tableaux">
                {tableaux.map((t, i) => (
                  <li key={i}>
                    <strong>{t[0].filter(Boolean).slice(0, 4).join(" · ") || `Tableau ${i + 1}`}</strong>
                    <span className="fr-hint-text">{t.length - 1} ligne{t.length > 2 ? "s" : ""}, {t[0].length} colonnes</span>
                  </li>
                ))}
              </ul>
              <ul className="fr-btns-group fr-btns-group--inline fr-btns-group--right">
                <li>
                  <button type="button" className="fr-btn fr-btn--tertiary fr-icon-download-line fr-btn--icon-left" onClick={() => telecharger(classeurTableaux(), nomClasseur())}>Télécharger</button>
                </li>
                <li>
                  <button type="button" className="fr-btn fr-btn--secondary fr-icon-attachment-line fr-btn--icon-left" disabled={tableauxJoints} onClick={() => { setTableauxJoints(true); void onDeposer([new File([new Uint8Array(classeurTableaux())], nomClasseur(), { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" })]); }}>
                    {tableauxJoints ? "Joint au dossier" : "Joindre au dossier"}
                  </button>
                </li>
              </ul>
            </section>
          )}
          <ul className="fr-btns-group fr-btns-group--inline fr-btns-group--right fr-mt-2w">
            <li><button type="button" className="fr-btn" onClick={onFermer}>Terminer</button></li>
          </ul>
        </>
      )}
    </Fenetre>
  );
}
