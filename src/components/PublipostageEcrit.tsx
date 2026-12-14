/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §CHAMP-PUBLIPOSTAGE-FENETRE — Version 0.51.0 : la fenêtre « Publiposter » de « Rédiger ».
 *
 * Trois onglets, dans l'ordre où l'on s'en sert :
 *  - « Destinataires » : le choix dans l'annuaire de « Courriers » (§DESTINATAIRES-CHOIX), filtres,
 *    listes et courrier par commune compris ;
 *  - « Tableur » : un tableau importé dont chaque colonne devient un champ (§CHAMP-TABLEUR) ;
 *  - « Aperçu et envoi » : chaque lettre, les alertes (civilités, champs vides, lignes manquantes,
 *    mentions obligatoires), puis le Word (une lettre par page), le registre et les courriels.
 * Tout ce qu'on y choisit est rangé dans le document : la fenêtre se rouvre telle qu'on l'a laissée,
 * et les collègues voient la même chose.
 */
import type { Editor } from "@tiptap/core";
import { useEditorState } from "@tiptap/react";
import type { Node as NoeudPM } from "@tiptap/pm/model";
import { ChangeEvent, useEffect, useMemo, useState } from "react";
import { useMagasin } from "../donnees/magasin";
import { useFichesAnnuaire } from "../ecrans/Annuaire";
import { gagnerXp } from "../technique/experience";
import { lireTableauFichier } from "../technique/tableurs";
import { verifierMentions } from "../lib/redaction";
import { reconnaitre, Reconnaissance } from "../lib/reconnaissance";
import { resumeDestinataires } from "../lib/registre";
import { bilan as faireBilan, champsInconnus, cleChamp, composerDestinataires, Correspondances, Destinataire, fusionner, nomColonne, nomFichier, OptionsFusion, tableBase } from "../lib/publipostage";
import { classeur, telecharger } from "../technique/xlsx";
import { EtatPublipostage, jetonsDuDocument, lirePublipostage, texteDuDocument } from "../lib/publipostageEcrit";
import { avecTableur, colonnesChamps, fichesDuTableur, lireTableurDocument, LectureTableur, reconnaitreColonnes, TableurDocument } from "../lib/tableurDocument";
import { EtapeDestinataires, NavigationDestinataires, useZonesAnnuaire } from "./ChoixDestinataires";
import { EnvoiCourriels } from "./EnvoiCourriels";
import { Fenetre } from "./Fenetre";
import { BadgeEtat, FenetreEnregistrer, useRegistre } from "./Registre";
import type { DestinataireDocument } from "./EditeurProcedure";
import type { Noeud } from "../lib/exportWord";

type Onglet = "destinataires" | "tableur" | "envoi";

/** L'état du publipostage d'un document, et de quoi le changer (pour toute l'équipe). */
export function usePublipostage(editeur: Editor | null): [EtatPublipostage, (x: Partial<EtatPublipostage>) => void, TableurDocument | null] {
  const brut = useEditorState({ editor: editeur, selector: ({ editor: e }) => (e?.state.doc.attrs.publipostage as unknown) ?? null });
  const tableur = useEditorState({ editor: editeur, selector: ({ editor: e }) => (e?.state.doc.attrs.tableur as TableurDocument | null) ?? null }) ?? null;
  const etat = useMemo(() => lirePublipostage(brut), [brut]);
  const maj = (x: Partial<EtatPublipostage>) => {
    if (!editeur) return;
    editeur.view.dispatch(editeur.state.tr.setDocAttribute("publipostage", { ...lirePublipostage(editeur.state.doc.attrs.publipostage), ...x }));
  };
  return [etat, maj, tableur];
}

/** Les destinataires du publipostage, complétés des valeurs du tableur. */
export function useDestinatairesPublipostage(etat: EtatPublipostage, tableur: TableurDocument | null) {
  const fiches = useFichesAnnuaire();
  return useMemo(() => {
    const s = new Set(etat.choisis);
    const r = composerDestinataires(fiches.filter((f) => s.has(f.cle)), fiches, etat.parCommune);
    return { ...r, destinataires: r.destinataires.map((d) => avecTableur(tableur, d)) };
  }, [fiches, etat.choisis, etat.parCommune, tableur]);
}

export function FenetrePublipostage({ editeur, titre, onWord, onFermer }: { editeur: Editor; titre: string; onWord: (lettres: ((jeton: string) => string)[]) => Promise<void>; onFermer: () => void }) {
  const [etat, maj, tableur] = usePublipostage(editeur);
  const fiches = useFichesAnnuaire();
  const zones = useZonesAnnuaire(fiches);
  const { destinataires, sansMairie } = useDestinatairesPublipostage(etat, tableur);
  const [onglet, setOnglet] = useState<Onglet>(etat.choisis.length ? "envoi" : "destinataires");
  const { numeros } = useRegistre();
  const reference = etat.registre ? (numeros.get(etat.registre) ?? "") : "";
  const options: OptionsFusion = useMemo(() => ({ maireAuMasculin: etat.maireAuMasculin, date: new Date(), reference }), [etat.maireAuMasculin, reference]);

  const onglets: [Onglet, string, string][] = [
    ["destinataires", "Destinataires", "fr-icon-team-line"],
    ["tableur", tableur ? `Tableur (${colonnesChamps(tableur).length})` : "Tableur", "fr-icon-table-line"],
    ["envoi", "Aperçu et envoi", "fr-icon-send-plane-line"],
  ];

  return (
    <Fenetre titre={`Publiposter « ${titre} »`} onFermer={onFermer} large>
      <p className="fr-text--sm fr-mb-2w">
        Le document est le modèle : chaque champ prend la valeur de chaque destinataire, et l'on obtient un courrier par destinataire.
      </p>
      <div className="publipostage__onglets" role="tablist" aria-label="Étapes du publipostage">
        {onglets.map(([id, libelle, icone]) => (
          <button key={id} type="button" role="tab" aria-selected={onglet === id} className={`publipostage__onglet ${icone}${onglet === id ? " est-actif" : ""}`} onClick={() => setOnglet(id)}>
            {libelle}
            {id === "envoi" && destinataires.length > 0 && <span className="pastille-compte" aria-label={`${destinataires.length} courriers`}>{destinataires.length}</span>}
          </button>
        ))}
      </div>

      <div role="tabpanel" className="publipostage__panneau">
        {onglet === "destinataires" && (
          <>
            {tableur && <DepuisTableur tableur={tableur} etat={etat} maj={maj} />}
            <EtapeDestinataires fiches={fiches} zones={zones} b={etat} maj={maj} nb={destinataires.length} sansMairie={sansMairie} options={options} />
            <div className="fr-toggle fr-mt-2w">
              <input type="checkbox" className="fr-toggle__input" id="publi-masculin" checked={etat.maireAuMasculin} onChange={(e) => maj({ maireAuMasculin: e.target.checked })} />
              <label className="fr-toggle__label" htmlFor="publi-masculin">« Madame le Maire » plutôt que « Madame la Maire »</label>
            </div>
          </>
        )}
        {onglet === "tableur" && <OngletTableur editeur={editeur} tableur={tableur} fiches={fiches.length} />}
        {onglet === "envoi" && (
          <OngletEnvoi editeur={editeur} titre={titre} etat={etat} maj={maj} destinataires={destinataires} options={options} tableur={tableur} onWord={onWord} onVoir={onFermer} onDestinataires={() => setOnglet("destinataires")} />
        )}
      </div>
    </Fenetre>
  );
}

/** Un raccourci : cocher les destinataires désignés par le tableur. */
function DepuisTableur({ tableur, etat, maj }: { tableur: TableurDocument; etat: EtatPublipostage; maj: (x: Partial<EtatPublipostage>) => void }) {
  const fiches = useFichesAnnuaire();
  const r = useMemo(() => fichesDuTableur(tableur, fiches), [tableur, fiches]);
  const deja = new Set(etat.choisis);
  const nouvelles = r.fiches.filter((f) => !deja.has(f.cle));
  if (!r.fiches.length) return null;
  return (
    <div className="publipostage__depuis-tableur fr-mb-2w">
      <span className="fr-icon-table-line fr-icon--sm" aria-hidden="true" />
      <p className="fr-text--sm fr-mb-0">
        Le tableur « {tableur.nom} » désigne {r.fiches.length} {tableur.mode === "uai" ? "établissement" : "mairie"}{r.fiches.length > 1 ? "s" : ""} de l'annuaire
        {r.introuvables.length ? ` (${r.introuvables.length} ligne${r.introuvables.length > 1 ? "s" : ""} sans correspondance)` : ""}.
      </p>
      <button type="button" className="fr-btn fr-btn--sm fr-btn--secondary" disabled={!nouvelles.length} onClick={() => maj({ choisis: [...etat.choisis, ...nouvelles.map((f) => f.cle)], filtres: { ...etat.filtres, categorie: r.fiches[0].categorie } })}>
        {nouvelles.length ? "Les cocher" : "Tous cochés"}
      </button>
    </div>
  );
}

/** L'onglet « Tableur » : importer, voir ce qui a été compris, retirer. */
function OngletTableur({ editeur, tableur, fiches }: { editeur: Editor; tableur: TableurDocument | null; fiches: number }) {
  const [erreur, setErreur] = useState("");
  const [lecture, setLecture] = useState<Extract<LectureTableur, { tableur: TableurDocument }> | null>(null);
  const [feuilles, setFeuilles] = useState<{ nom: string; lignes: string[][] }[]>([]);
  const [nomFichier, setNomFichier] = useState("");
  const poser = (t: TableurDocument | null) => editeur.view.dispatch(editeur.state.tr.setDocAttribute("tableur", t));

  const lireFeuille = (nom: string, lignes: string[][]) => {
    const r = lireTableurDocument(nom, lignes);
    if ("erreur" in r) {
      setErreur(r.erreur);
      setLecture(null);
      return;
    }
    setErreur("");
    setLecture(r);
    poser(r.tableur);
  };
  const choisir = async (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    try {
      const lu = await lireTableauFichier(f);
      const nom = f.name.replace(/\.[a-z0-9]+$/i, "");
      setNomFichier(nom);
      setFeuilles(lu.feuilles);
      const premiere = lu.feuilles.find((x) => !("erreur" in lireTableurDocument(nom, x.lignes))) ?? lu.feuilles[0];
      if (!premiere) return setErreur("Ce fichier ne contient aucun tableau.");
      lireFeuille(lu.feuilles.length > 1 ? `${nom} (${premiere.nom})` : nom, premiere.lignes);
    } catch (x) {
      setErreur(x instanceof Error ? x.message : "Ce fichier n'a pas pu être lu.");
    }
  };

  const colonnes = colonnesChamps(tableur);
  return (
    <div className="publipostage__tableur">
      <p className="fr-text--sm">
        Importez un tableau (Excel ou CSV) dont la première ligne nomme les colonnes : chaque colonne devient un champ, à insérer avec <kbd>/</kbd> comme les autres. Les lignes se rattachent aux destinataires par leur <strong>UAI</strong>, ou à défaut par leur <strong>commune</strong>.
      </p>
      <div className="fr-upload-group fr-mb-2w">
        <label className="fr-label" htmlFor="publi-tableur">
          {tableur ? "Remplacer le tableur" : "Choisir un tableur"}
          <span className="fr-hint-text">Formats .xlsx, .xlsm, .csv. Le tableau est rangé dans le document, pour toute l'équipe.</span>
        </label>
        <input className="fr-upload" type="file" id="publi-tableur" accept=".xlsx,.xlsm,.csv,.tsv,.txt" onChange={(e) => void choisir(e)} />
      </div>
      {feuilles.length > 1 && (
        <div className="fr-select-group">
          <label className="fr-label" htmlFor="publi-feuille">Feuille du classeur</label>
          <select className="fr-select" id="publi-feuille" defaultValue="" onChange={(e) => { const x = feuilles[Number(e.target.value)]; if (x) lireFeuille(`${nomFichier} (${x.nom})`, x.lignes); }}>
            <option value="" disabled>Choisir une autre feuille…</option>
            {feuilles.map((x, i) => <option key={x.nom} value={i}>{x.nom}</option>)}
          </select>
        </div>
      )}
      {erreur && <div className="fr-alert fr-alert--error fr-alert--sm fr-mb-2w" role="alert"><p>{erreur}</p></div>}
      {tableur && (
        <section className="bloc" aria-label="Le tableur du document">
          <p className="fr-mb-1w">
            <strong>{tableur.nom}</strong> · {tableur.lignes.length} ligne{tableur.lignes.length > 1 ? "s" : ""}, rattachée{tableur.lignes.length > 1 ? "s" : ""} par {tableur.mode === "uai" ? "l'UAI" : "la commune"} (colonne « {tableur.colonnes[tableur.cle]} »).
          </p>
          {colonnes.length ? (
            <>
              <p className="fr-text--sm fr-mb-1v">Les champs qu'il apporte :</p>
              <p className="publipostage__colonnes">
                {colonnes.map((c) => <span key={c} className="etiquette-champ etiquette-champ--champ etiquette-champ--tableur etiquette-champ--fixe"><span className="etiquette-champ__corps">{c}</span></span>)}
              </p>
            </>
          ) : (
            <p className="fr-text--sm">Toutes ses colonnes sont déjà des champs de l'annuaire : il ne sert qu'à choisir les destinataires.</p>
          )}
          {lecture && lecture.dejaConnues.length > 0 && <p className="fr-text--xs texte-discret">Déjà des champs de l'annuaire, et pris dans l'annuaire : {lecture.dejaConnues.join(", ")}.</p>}
          {lecture && lecture.coupees > 0 && <p className="fr-text--xs courriers-resume__note--alerte">Seules les {tableur.lignes.length} premières lignes ont été gardées ({lecture.coupees} de plus dans le fichier).</p>}
          {!fiches && <p className="fr-text--xs texte-discret">L'annuaire se charge…</p>}
          <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline fr-icon-delete-line fr-btn--icon-left" onClick={() => { poser(null); setLecture(null); setFeuilles([]); }}>Retirer le tableur du document</button>
        </section>
      )}
    </div>
  );
}

/** L'onglet « Aperçu et envoi ». */
function OngletEnvoi(p: {
  editeur: Editor;
  titre: string;
  etat: EtatPublipostage;
  maj: (x: Partial<EtatPublipostage>) => void;
  destinataires: Destinataire[];
  options: OptionsFusion;
  tableur: TableurDocument | null;
  onWord: (lettres: ((jeton: string) => string)[]) => Promise<void>;
  onVoir: () => void;
  onDestinataires: () => void;
}) {
  const { editeur, destinataires, options, tableur, etat, maj } = p;
  const [indice, setIndice] = useState(0);
  const [enCours, setEnCours] = useState(false);
  const [message, setMessage] = useState("");
  const [courriels, setCourriels] = useState(false);
  const doc = useEditorState({ editor: editeur, selector: ({ editor: e }) => e.state.doc }) ?? editeur.state.doc;
  const json = useMemo(() => doc.toJSON() as Noeud, [doc]);
  const corr = (doc.attrs.correspondances as Correspondances | null) ?? {};
  const texte = useMemo(() => texteDuDocument(json), [json]);
  const noms = colonnesChamps(tableur);
  const cles = new Set(noms.map(cleChamp));
  const d = destinataires[Math.min(indice, destinataires.length - 1)];
  const remplir = (x: Destinataire) => (j: string) => fusionner(`«${j}»`, x, options, corr);

  const b = useMemo(() => faireBilan([texte], destinataires, options, corr), [texte, destinataires, options, corr]);
  const inconnus = champsInconnus([texte], corr).filter((x) => !cles.has(cleChamp(x)));
  const utiliseTableur = jetonsDuDocument(json).some((j) => cles.has(cleChamp(j)));
  const sansLigne = utiliseTableur ? destinataires.filter((x) => !x.colonnes) : [];
  const enTete = json.content?.find((n) => n.type === "enTete");
  const mentions = verifierMentions({ objet: "", texte, signature: texte.split("\n").slice(-6).join("\n"), entete: enTete ? JSON.stringify(enTete.attrs ?? {}) : "" }).filter((x) => x.obligatoire && !x.present);

  const word = () => {
    setEnCours(true);
    setMessage("");
    p.onWord(destinataires.map(remplir)).then(
      () => {
        gagnerXp("publipostage");
        setMessage(`Le fichier Word est prêt : ${destinataires.length} courrier${destinataires.length > 1 ? "s" : ""}, un par page. Relisez-le dans Word avant d'imprimer.`);
      },
      (x) => setMessage(`Le fichier n'a pas pu être produit : ${x instanceof Error ? x.message : String(x)}`),
    ).finally(() => setEnCours(false));
  };
  /** La base Excel du publipostage (§COURRIERS-ETAPE-ENVOI), colonnes du tableur en plus. */
  const base = () => {
    const t = tableBase(destinataires, options);
    const lignes = t.lignes.map((l, i) => [...l, ...noms.map((n) => destinataires[i].colonnes?.[cleChamp(n)] ?? "")]);
    telecharger(classeur([{ nom: "Destinataires", colonnes: [...t.colonnes, ...noms.map(nomColonne)], lignes }]), nomFichier(p.titre, new Date(), "Publipostage (base)", "xlsx"));
  };
  const voirDansLeDocument = (x: Destinataire) => {
    const dd: DestinataireDocument = { cle: x.fiche.cle, nom: x.fiche.nom, ...(x.fiche.categorie === "mairie" && x.etablissements.length ? { etablissements: x.etablissements.map((e) => e.cle) } : {}) };
    editeur.view.dispatch(editeur.state.tr.setDocAttribute("destinataire", dd));
    p.onVoir();
  };

  if (!destinataires.length)
    return (
      <div className="etat-vide">
        <p>Aucun destinataire pour l'instant.</p>
        <button type="button" className="fr-btn fr-btn--sm" onClick={p.onDestinataires}>Choisir les destinataires</button>
      </div>
    );

  const alertes = b.sansCivilite.length + b.vides.length + inconnus.length + sansLigne.length;
  return (
    <div className="courriers-envoi">
      <div className="courriers-envoi__apercu">
        <div className="courriers-envoi__navigation">
          <NavigationDestinataires destinataires={destinataires} indice={indice} setIndice={setIndice} />
          {d && !d.fiche.responsable?.civilite && <span className="badge-doux">civilité inconnue</span>}
        </div>
        {d && (
          <div className="feuille-cadre">
            <article className="feuille feuille--apercu publipostage__apercu" lang="fr" aria-label={`Courrier pour ${d.fiche.nom}`}>
              {texteDuDocument(json, remplir(d)).split("\n").map((l, i) => <p key={i}>{l || " "}</p>)}
            </article>
          </div>
        )}
        {d && (
          <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary fr-icon-eye-line fr-btn--icon-left fr-mt-1w" onClick={() => voirDansLeDocument(d)}>
            Voir ce courrier dans le document (mise en page complète)
          </button>
        )}
      </div>

      <aside className="courriers-envoi__actions">
        <section className="bloc">
          <p className="courriers-resume__total fr-mb-1w">
            <span className="courriers-resume__nombre">{destinataires.length}</span> courrier{destinataires.length > 1 ? "s" : ""}
          </p>
          <BlocRegistrePublipostage titre={p.titre} etat={etat} maj={maj} destinataires={destinataires} texte={texte} />
          {mentions.length > 0 && (
            <div className="fr-alert fr-alert--warning fr-alert--sm fr-mb-2w">
              <p>Mention{mentions.length > 1 ? "s" : ""} à vérifier :</p>
              <ul className="publipostage__mentions">
                {mentions.map((x) => (
                  <li key={x.id}>
                    <strong>{x.titre}</strong>{x.manque.length ? ` : ${x.manque.join(", ")}` : ""}.
                    {x.bloc && (
                      // Comme la relecture de Courriers (§COURRIERS-RELECTURE) : le paragraphe prêt à l'emploi, ajouté en fin de texte.
                      <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline fr-icon-add-line fr-btn--icon-left" onClick={() => editeur.chain().insertContentAt(editeur.state.doc.content.size, { type: "paragraph", content: [{ type: "text", text: x.bloc! }] }).run()}>
                        Ajouter le paragraphe
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {alertes > 0 ? (
            <ul className="courriers-alertes fr-text--sm">
              {inconnus.length > 0 && <li className="courriers-alertes__ligne courriers-alertes__ligne--erreur"><span className="fr-icon-error-warning-line fr-icon--sm" aria-hidden="true" /> Champ{inconnus.length > 1 ? "s" : ""} inconnu{inconnus.length > 1 ? "s" : ""}, laissé{inconnus.length > 1 ? "s" : ""} tel{inconnus.length > 1 ? "s" : ""} quel{inconnus.length > 1 ? "s" : ""} : {inconnus.map((x) => `«${x}»`).join(", ")}. Cliquez dessus dans le document pour le préciser.</li>}
              {b.sansCivilite.length > 0 && <li className="courriers-alertes__ligne">{b.sansCivilite.length} sans civilité connue : « Madame, Monsieur », et les accords sous leurs deux formes.</li>}
              {b.vides.map((v) => <li key={v.champ} className="courriers-alertes__ligne">«{v.champ}» vide pour {v.destinataires.length} : {v.destinataires.slice(0, 3).map((x) => x.fiche.nom).join(", ")}{v.destinataires.length > 3 ? "…" : ""}</li>)}
              {sansLigne.length > 0 && <li className="courriers-alertes__ligne">Pas de ligne dans le tableur pour {sansLigne.length} : {sansLigne.slice(0, 3).map((x) => x.fiche.nom).join(", ")}{sansLigne.length > 3 ? "…" : ""} (leurs champs du tableur resteront tels quels).</li>}
            </ul>
          ) : (
            <p className="fr-text--sm texte-succes"><span className="fr-icon-check-line fr-icon--sm" aria-hidden="true" /> Rien à signaler : tous les champs sont remplis pour tous les destinataires.</p>
          )}

          <button type="button" className="fr-btn fr-btn--lg fr-icon-download-line fr-btn--icon-left courriers-envoi__principal" disabled={enCours} onClick={word}>
            {enCours ? "Préparation…" : "Télécharger le fichier Word"}
          </button>
          <p className="fr-hint-text fr-mt-1v">Un seul fichier, une lettre par page, avec la mise en page et le papier à en-tête du document.</p>
          <button type="button" className="fr-btn fr-btn--secondary fr-icon-mail-line fr-btn--icon-left fr-mt-2w" aria-expanded={courriels} onClick={() => setCourriels(!courriels)}>
            Envoyer par courriel
          </button>
          {message && <p className="fr-text--sm fr-mt-2w" role="status">{message}</p>}
        </section>
        <details className="bloc courriers-classique">
          <summary><span className="fr-icon-table-line fr-icon--sm" aria-hidden="true" /> Base des destinataires (Excel)</summary>
          <p className="fr-text--sm fr-mt-1w">Une ligne par destinataire, une colonne par champ (colonnes du tableur comprises) : pour un publipostage dans Word, ou pour garder la liste.</p>
          <button type="button" className="fr-btn fr-btn--sm fr-btn--secondary fr-icon-download-line fr-btn--icon-left" onClick={base}>Télécharger la base (.xlsx)</button>
        </details>
        {courriels && (
          <EnvoiCourriels
            destinataires={destinataires}
            preparer={(x) => ({ objet: p.titre, corps: texteDuDocument(json, remplir(x)) })}
            ouverts={etat.ouverts}
            onOuvert={(cle) => maj({ ouverts: [...new Set([...etat.ouverts, cle])] })}
          />
        )}
      </aside>
    </div>
  );
}

/** §CHAMP-PUBLIPOSTAGE-REGISTRE — Un numéro du registre pour tout le publipostage (§COURRIERS-REGISTRE). */
function BlocRegistrePublipostage({ titre, etat, maj, destinataires, texte }: { titre: string; etat: EtatPublipostage; maj: (x: Partial<EtatPublipostage>) => void; destinataires: Destinataire[]; texte: string }) {
  const m = useMagasin();
  const { numeros } = useRegistre();
  const [ouvrir, setOuvrir] = useState(false);
  const entree = etat.registre ? m.registre.find((e) => e.id === etat.registre) : undefined;
  const utiliseReference = /«\s*Référence\s*»/u.test(texte);
  if (entree)
    return (
      <div className="courriers-registre">
        <p className="fr-text--sm fr-mb-1v">
          <span className="fr-icon-draft-line fr-icon--sm" aria-hidden="true" /> Registre : <a href={`#/registre/${entree.id}`}><strong>{numeros.get(entree.id) ?? "numéro en cours"}</strong></a> <BadgeEtat etat={entree.etat} />
        </p>
        {!utiliseReference && <p className="fr-text--xs texte-discret fr-mb-0">Pour faire figurer ce numéro dans les lettres, insérez le champ «Référence».</p>}
      </div>
    );
  return (
    <div className="courriers-registre">
      <button type="button" className="fr-btn fr-btn--sm fr-btn--secondary fr-icon-draft-line fr-btn--icon-left" onClick={() => setOuvrir(true)}>Enregistrer au registre</button>
      {utiliseReference && <p className="fr-text--xs texte-discret fr-mt-1v fr-mb-0">Le champ «Référence» restera vide tant que le courrier n'est pas enregistré.</p>}
      {ouvrir && (
        <FenetreEnregistrer
          initial={{ objet: titre, destinataires: resumeDestinataires(destinataires.map((d) => d.fiche.nom)), nbDestinataires: destinataires.length }}
          onFermer={() => setOuvrir(false)}
          onEnregistre={(id) => {
            maj({ registre: id });
            setOuvrir(false);
          }}
        />
      )}
    </div>
  );
}

/** Les paragraphes d'un document, et pour chaque caractère sa position dans le document. */
export function paragraphesPositionnes(doc: NoeudPM): { textes: string[]; positions: number[][] } {
  const textes: string[] = [];
  const positions: number[][] = [];
  doc.descendants((n, pos) => {
    if (!n.isTextblock) return true;
    let t = "";
    const p: number[] = [];
    n.forEach((enfant, decalage) => {
      const debut = pos + 1 + decalage;
      if (enfant.isText) {
        const s = enfant.text ?? "";
        for (let i = 0; i < s.length; i++) p.push(debut + i);
        t += s;
      } else {
        // Un champ ou une image dans la ligne : un caractère qui ne ressemble à rien.
        p.push(debut);
        t += "￼";
      }
    });
    textes.push(t);
    positions.push(p);
    return false;
  });
  return { textes, positions };
}

/**
 * §CHAMP-EN-DUR-ECRIT — « En faire une variable ? » : dans un document rempli pour un destinataire
 * ou publiposté, les valeurs écrites en toutes lettres (« Madame la Directrice », le nom de l'école,
 * sa commune, une valeur du tableur…) sont repérées, et l'on propose d'un clic d'en faire le champ.
 * C'est la même reconnaissance que dans « Courriers » (§COURRIERS-EN-DUR), colonnes du tableur en plus.
 */
export function EnFaireUneVariable({ editeur }: { editeur: Editor | null }) {
  const fiches = useFichesAnnuaire();
  const [etat, , tableur] = usePublipostage(editeur);
  const { destinataires: publi } = useDestinatairesPublipostage(etat, tableur);
  const dest = useEditorState({ editor: editeur, selector: ({ editor: e }) => (e?.state.doc.attrs.destinataire as DestinataireDocument | null)?.cle ?? "" }) ?? "";
  const doc = useEditorState({ editor: editeur, selector: ({ editor: e }) => e?.state.doc ?? null }) ?? null;
  const [calme, setCalme] = useState<NoeudPM | null>(null);
  const [ecartees, setEcartees] = useState<Set<string>>(new Set());
  // Pas à chaque lettre tapée : une fois la saisie posée.
  useEffect(() => {
    const t = window.setTimeout(() => setCalme(doc), 700);
    return () => window.clearTimeout(t);
  }, [doc]);

  const concernes = useMemo((): Destinataire[] => {
    const f = dest ? fiches.find((x) => x.cle === dest) : undefined;
    const seul = f ? composerDestinataires([f], fiches, false).destinataires.map((d) => avecTableur(tableur, d)) : [];
    return publi.length >= 2 ? publi : seul;
  }, [dest, fiches, publi, tableur]);

  const trouvailles = useMemo(() => {
    if (!calme || !concernes.length) return [];
    const { textes } = paragraphesPositionnes(calme);
    const lesFiches = [...new Map(concernes.flatMap((d) => [d.fiche, ...d.etablissements]).map((f) => [f.cle, f])).values()];
    const r = reconnaitre(textes, lesFiches).filter((x) => !x.bloc && x.champ !== "Date");
    const noms = colonnesChamps(tableur);
    if (noms.length) {
      const vus = new Set(r.map((x) => x.cle));
      for (const d of concernes.slice(0, 60)) if (d.colonnes) for (const x of reconnaitreColonnes(textes, d.colonnes, noms)) if (!vus.has(x.cle)) (vus.add(x.cle), r.push(x));
    }
    return r.filter((x) => !ecartees.has(x.cle));
  }, [calme, concernes, tableur, ecartees]);

  if (!editeur || !trouvailles.length) return null;
  const remplacer = (r: Reconnaissance) => {
    const { textes, positions } = paragraphesPositionnes(editeur.state.doc);
    const type = editeur.schema.nodes.champ;
    const tr = editeur.state.tr;
    // Les occurrences d'après le document d'aujourd'hui (il a pu bouger depuis le repérage), de la fin vers le début.
    const ici = r.occurrences
      .filter((o) => textes[o.paragraphe]?.slice(o.debut, o.fin) === r.valeur)
      .map((o) => ({ de: positions[o.paragraphe][o.debut], a: positions[o.paragraphe][o.fin - 1] + 1 }))
      .sort((x, y) => y.de - x.de);
    for (const o of ici) tr.replaceWith(o.de, o.a, type.create({ jeton: r.champ }, null, editeur.state.doc.nodeAt(o.de)?.marks ?? []));
    if (ici.length) editeur.view.dispatch(tr);
  };
  const nb = publi.length >= 2 ? publi.length : 0;
  return (
    <section className="valeurs-en-dur valeurs-en-dur--ecrit" aria-label="Valeurs à remplacer par des champs">
      <p className="valeurs-en-dur__titre">
        <span aria-hidden="true">✦</span> En faire une variable ?{" "}
        <span className="fr-text--sm">{nb ? `Ce document part à ${nb} destinataires : ` : `Rempli pour ${concernes[0].fiche.nom} : `}{trouvailles.length > 1 ? "ces valeurs sont écrites" : "cette valeur est écrite"} en toutes lettres.</span>
      </p>
      <ul>
        {trouvailles.slice(0, 5).map((r) => (
          <li key={r.cle}>
            <span>« {r.valeur} »</span>
            <span className="fr-icon-arrow-right-line fr-icon--sm texte-discret" aria-hidden="true" />
            <span className={`etiquette-champ etiquette-champ--champ etiquette-champ--fixe${r.cle.startsWith("tableur:") ? " etiquette-champ--tableur" : ""}`}><span className="etiquette-champ__corps">{r.champ}</span></span>
            <span className="fr-hint-text">{r.raison}</span>
            <span className="valeurs-en-dur__boutons">
              <button type="button" className="fr-btn fr-btn--sm" onClick={() => remplacer(r)}>En faire le champ</button>
              <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline" onClick={() => setEcartees(new Set([...ecartees, r.cle]))}>Laisser</button>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
