/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §PROCEDURES-PAGE — La bibliothèque de procédures et les documents : la liste et la recherche, un
 * écrit ouvert, son historique et sa discussion.
 *
 * Version 0.20.3 : les mêmes écrans servent aux documents (comptes rendus, notes…), rédigés à
 * plusieurs de la même façon, mais sans bureau ni validation (§PROCEDURES-NATURES). Les mots qui
 * changent d'un usage à l'autre sont réunis dans MOTS.
 *
 * La liste montre, pour chaque procédure, son bureau, son statut et qui l'écrit en ce moment. Une
 * procédure s'ouvre en pleine page : l'en-tête (titre, résumé, statut, validation), le ruban, puis
 * le texte, sur une feuille. L'historique et la discussion s'ouvrent dans le panneau de droite.
 */
import { avecMaPolice } from "../lib/maPolice";
import { BandeauChampsARemplir, useNombreChampsARemplir } from "../components/ChampsARemplir";
import { PanneauDeplacable } from "../components/PanneauDeplacable";

import { FenetreModeleDocument, lireModeleDocument } from "../components/ModeleDocument";
import { ecrireOngletDocuments, GestionModeles, lireOngletDocuments } from "../components/GestionModeles";
import { Editor } from "@tiptap/core";
import { BoutonsRepere } from "../components/Reperes";
import { repereEcrit } from "../lib/reperes";
import { Node as NoeudPM } from "@tiptap/pm/model";
import { EditorContent, ReactNodeViewRenderer, useEditor, useEditorState } from "@tiptap/react";
import { VueImage } from "../components/VueImage";
import { VueEnTete } from "../components/VueEnTete";
import { getVersion } from "prosemirror-collab";
import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { BoutonAide } from "../components/Aide";
import { Avatar } from "../components/Avatar";
import { ChampTexte } from "../components/ChampTexte";
import { ActionsEcrit, EditeurProcedure, styleFeuille, SuiviEdition, useEchelleEnTete } from "../components/EditeurProcedure";
import { EnFaireUneVariable, FenetrePublipostage } from "../components/PublipostageEcrit";
import { PaletteEcrit } from "../components/PaletteEcrit";
import { RubanProcedure } from "../components/RubanEcrit";
import { Fenetre } from "../components/Fenetre";
import { FilDiscussion } from "../components/FilDiscussion";
import { PanneauLateral } from "../components/PanneauLateral";
import { useMagasin } from "../donnees/magasin";
import { transport } from "../donnees/transport";
import { Agent, nomAgent, normaliserEmail, trouverAgent } from "../lib/agents";
import { rejouer } from "../lib/collaboration";
import { horodatage } from "../lib/dates";
import { messagesDuFil, nonLus } from "../lib/discussions";
import { extensionsProcedure, reglagesDe, schemaProcedure } from "../lib/editeurProcedure";
import {
  BUREAUX_PROCEDURE, BureauProcedure, MODELES_DOCUMENT, NatureEcrit, derniereValidation, destinatairesValidation, DOCUMENT_VIDE, LIBELLES_BUREAU, PLAN_PROCEDURE, Presence, presencesActives, Procedure,
  rechercherProcedures, Seance, seancesDuJournal, statutProcedure, StatutProcedure, texteDuDocument, versLigneJournal, versPresence,
} from "../lib/procedures";
import { lienVers } from "../navigation";
import { docxDepuisDocument, iconesDuDocument, ImageWord, nomFichierWord, piecesDuDocument } from "../lib/exportWord";
import { pngIcone } from "../lib/icones";
import { aujourdhuiIso, CLE_PAPIER, ligneDate, lirePapier, PapierEnTete } from "../lib/papierEnTete";
import { octetsImage } from "../technique/images";
import { lignesDuSuivi } from "../components/VueEnTete";
import { documentDepuisCourrier } from "../lib/courrierVersEcrit";
import { FILTRES_VIDES } from "../lib/publipostage";
import type { Categorie } from "../lib/annuaire";
import { seulSurLeDocument, VueSignature } from "../components/Signature";
import { AttrsSignature, composerSignature, lireSignature } from "../lib/signature";

/** Le texte tel qu'il est à l'écran, téléchargé en Word (§ECRITS-WORD). */
async function telechargerWord(editeur: Editor | null, titre: string, papier: PapierEnTete, agents: Agent[], moi: string, champ?: (jeton: string) => string, lettres?: ((jeton: string) => string)[]) {
  if (!editeur) return;
  const json = editeur.getJSON();
  // Les images (et le bloc-marque, s'il y a un en-tête) sont relues avant l'export.
  const pieces = piecesDuDocument(json);
  if (json.content?.some((n) => n.type === "enTete") && papier.blocMarque) pieces.push(papier.blocMarque.piece);
  const images = new Map<number, ImageWord>();
  await Promise.all(pieces.map(async (p) => images.set(p, await octetsImage(p)).size).map((x) => x.catch(() => 0)));
  // 0.29.8 : les icônes, dessinées en PNG dans leur couleur.
  // 0.75.0 : chacune de mes signatures, composée avec son nom et son horodatage (§SIGNATURE-POSTE).
  const signatures = new Map<string, Awaited<ReturnType<typeof composerSignature>>>();
  // 0.78.0 (§SIGNATURE-ZONE) : une zone de signature prend la mienne, si je suis seul sur le document.
  const agent = agents.find((x) => x.email.trim().toLowerCase() === moi.trim().toLowerCase());
  const t = new Date();
  const remplie = (a: AttrsSignature): AttrsSignature => ({ ...a, email: moi, nom: agent ? `${agent.prenom} ${agent.nom.toLocaleUpperCase("fr")}`.trim() : moi, le: aujourdhuiIso(), heure: `${String(t.getHours()).padStart(2, "0")}:${String(t.getMinutes()).padStart(2, "0")}` });
  const mesSignatures: [string, AttrsSignature][] = [];
  const parcourir = (n: { type?: string; attrs?: Record<string, unknown>; content?: unknown[] }) => {
    const a = n.attrs as unknown as AttrsSignature;
    if (n.type === "signature" && String(a.email ?? "").trim().toLowerCase() === moi.trim().toLowerCase()) mesSignatures.push([JSON.stringify(a), a]);
    if (n.type === "signature" && !a.email && seulSurLeDocument()) mesSignatures.push([JSON.stringify(a), remplie(a)]);
    (n.content as (typeof n)[] | undefined)?.forEach(parcourir);
  };
  parcourir(json);
  const maSignature = lireSignature(moi);
  if (maSignature) await Promise.all(mesSignatures.map(async ([cle, a]) => signatures.set(cle, await composerSignature(maSignature, a))).map((x) => x.catch(() => 0)));
  const icones = new Map<string, ImageWord>();
  await Promise.all(iconesDuDocument(json).map(async (i) => icones.set(i.cle, { octets: await pngIcone(i.dessin, i.couleur, 128), type: "image/png" }).size).map((x) => x.catch(() => 0)));
  const octets = docxDepuisDocument(json, titre, {
    images,
    icones,
    champ,
    lettres,
    // 0.72.0 (§SIGNATURE-POSTE) : l'image de ma signature, gardée sur ce poste, et elle seule.
    signature: (a) => {
      const s = signatures.get(JSON.stringify(a));
      return s ? { ...s, type: "image/png" } : null;
    },
    enTete: (a) => ({
      service: a.service ?? papier.service,
      suivi: lignesDuSuivi(a, papier, agents),
      date: ligneDate(a.ville || papier.ville, a.date || aujourdhuiIso()),
      blocMarque: papier.blocMarque ? { ...papier.blocMarque, largeur: papier.largeurBloc } : null,
      mention: papier.mentionBloc,
    }),
  });
  const url = URL.createObjectURL(new Blob([new Uint8Array(octets)], { type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = nomFichierWord(lettres ? `${titre} (${lettres.length} courrier${lettres.length > 1 ? "s" : ""})` : titre);
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/**
 * §ECRITS-PDF-BOUTON — Version 0.29.9 : le PDF de la feuille, tel qu'à l'écran (§ECRITS-PDF). Le
 * module qui le fabrique ne se charge qu'au premier clic.
 */
async function telechargerPdf(titre: string, auteur: string, sujet: string, formulaire = false) {
  const feuille = document.querySelector<HTMLElement>(".procedure__feuille:not(.export-pdf) .procedure__editeur");
  if (!feuille) throw new Error("la feuille n'est pas encore affichée");
  const { exporterPdf } = await import("../lib/exportPdf");
  const octets = await exporterPdf(feuille, { titre: titre || "Document", auteur, sujet: sujet || undefined, formulaire });
  const url = URL.createObjectURL(new Blob([new Uint8Array(octets)], { type: "application/pdf" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = nomFichierWord(titre).replace(/\.docx$/, formulaire ? " (à remplir).pdf" : ".pdf");
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** §PROCEDURES-MOTS — Ce qui change, dans les phrases, entre une procédure et un document. */
const MOTS = {
  Procédure: {
    pluriel: "Procédures", le: "la procédure", ce: "cette procédure", un: "une procédure", nouveau: "Nouvelle procédure", tous: "Toutes les procédures",
    page: "procedures" as const, aide: "procedures", icone: "fr-icon-survey-line", retires: "procédures retirées", retire: "retirée", aucun: "Aucune procédure",
    seul: "Vous êtes seul sur cette procédure", recherche: "Rechercher dans les procédures", exemple: "Un mot du titre ou du texte : dérogation, commission, CDEN…",
  },
  Document: {
    pluriel: "Documents", le: "le document", ce: "ce document", un: "un document", nouveau: "Nouveau document", tous: "Tous les documents",
    page: "documents" as const, aide: "documents", icone: "fr-icon-article-line", retires: "documents retirés", retire: "retiré", aucun: "Aucun document",
    seul: "Vous êtes seul sur ce document", recherche: "Rechercher dans les documents", exemple: "Un mot du titre ou du texte : compte rendu, CDEN, rentrée…",
  },
} satisfies Record<NatureEcrit, Record<string, string>>;

const CLASSE_STATUT: Record<StatutProcedure, string> = {
  "À valider": "fr-badge--new",
  Validée: "fr-badge--success",
  "Modifiée depuis sa validation": "fr-badge--info",
};

export function BadgeStatut({ p }: { p: Procedure }) {
  const s = statutProcedure(p);
  return <span className={`fr-badge fr-badge--sm fr-badge--no-icon ${CLASSE_STATUT[s]}`}>{s}</span>;
}

/** Qui a quelle procédure ouverte (toutes procédures), tenu à jour par le canal direct. */
function usePresences(): Presence[] {
  const m = useMagasin();
  const [toutes, setToutes] = useState<Presence[]>([]);
  useEffect(() => {
    let vivant = true;
    const lire = () => void transport.lireTable("PresencesProcedures").then((l) => vivant && setToutes(l.map(versPresence))).catch(() => undefined);
    lire();
    const desabonner = m.surDirect((cle) => cle.startsWith("Procedures:") && lire());
    const t = window.setInterval(lire, 20_000);
    return () => {
      vivant = false;
      desabonner();
      window.clearInterval(t);
    };
  }, [m.surDirect]); // eslint-disable-line react-hooks/exhaustive-deps
  return toutes;
}

export function Procedures({ id, nature = "Procédure" }: { id?: number; nature?: NatureEcrit }) {
  const m = useMagasin();
  const mots = MOTS[nature];
  if (id) {
    const p = m.procedures.find((x) => x.id === id);
    if (!p) {
      return (
        <div className="etat-vide etat-vide--grand">
          <span className={`${mots.icone} etat-vide__icone`} aria-hidden="true" />
          <p>{mots.ce.charAt(0).toUpperCase() + mots.ce.slice(1)} n'existe pas, ou plus.</p>
          <a className="fr-link fr-icon-arrow-left-line fr-link--icon-left" href={lienVers({ page: mots.page })}>{mots.tous}</a>
        </div>
      );
    }
    return <PageProcedure key={p.id} p={p} />;
  }
  return <ListeProcedures nature={nature} />;
}

/* ------------------------------------------------------------------------------------------------
 * La liste
 * --------------------------------------------------------------------------------------------- */

function ListeProcedures({ nature }: { nature: NatureEcrit }) {
  const m = useMagasin();
  const mots = MOTS[nature];
  const procedure = nature === "Procédure";
  const [requete, setRequete] = useState("");
  const [bureau, setBureau] = useState<BureauProcedure | "">("");
  const [aValider, setAValider] = useState(false);
  const [retirees, setRetirees] = useState(false);
  const [nouvelle, setNouvelle] = useState(false);
  // 0.81.0 (§MODELES-GESTION) : l'onglet des modèles, et le modèle choisi pour « Utiliser ».
  const [onglet, setOnglet] = useState<"documents" | "modeles">(() => (procedure ? "documents" : lireOngletDocuments()));
  const [modeleChoisi, setModeleChoisi] = useState<string | undefined>(undefined);
  const changerOnglet = (o: "documents" | "modeles") => {
    setOnglet(o);
    ecrireOngletDocuments(o);
  };
  const nbModeles = m.courriers.filter((x) => (x.source === "Document" && lireModeleDocument(x.texte)) || x.source === "Texte").length;
  const presences = usePresences();
  const maintenant = Math.floor(Date.now() / 1000);
  const qui = (email: string) => nomAgent(trouverAgent(m.agents, email)) || email;
  const trouvees = useMemo(
    () =>
      rechercherProcedures(
        m.procedures.filter((p) => p.nature === nature && p.archivee === retirees && (!bureau || p.bureau === bureau) && (!aValider || statutProcedure(p) === "À valider")),
        requete,
      ).sort((a, b) => (requete ? 0 : b.procedure.modifieeLe - a.procedure.modifieeLe || b.procedure.creeLe - a.procedure.creeLe)),
    [m.procedures, requete, bureau, aValider, retirees, nature],
  );
  const nbAValider = m.procedures.filter((p) => p.nature === nature && !p.archivee && statutProcedure(p) === "À valider").length;
  const existants = m.procedures.filter((p) => p.nature === nature).length;

  return (
    <>
      <div className="titre-avec-actions">
        <h1 className="titre-page fr-mb-1w">{mots.pluriel} <BoutonAide cible={mots.aide} /></h1>
        <div className="titre-avec-actions__boutons">
          {/* §ECRITS-VERS-COURRIERS — 0.57.2 : Courriers n'a plus de tuile ; on y entre d'ici (choisir les destinataires, ou un modèle Word). */}
          {!procedure && <a className="fr-btn fr-btn--secondary fr-icon-mail-line fr-btn--icon-left" href="#/courriers" title="Choisir les destinataires dans l'annuaire, puis écrire ici ou partir de votre modèle Word">Courrier à plusieurs destinataires</a>}
          <button type="button" className="fr-btn fr-icon-add-line fr-btn--icon-left" onClick={() => setNouvelle(true)} disabled={Boolean(m.enTantQue)}>{mots.nouveau}</button>
        </div>
      </div>
      <p className="texte-intro texte-discret">
        {procedure
          ? "Ce que fait la division, écrit une fois et tenu à jour à plusieurs. Chacun peut modifier une procédure, en même temps que ses collègues ; une procédure nouvelle est soumise au chef de bureau et au chef de division."
          : "Comptes rendus, notes, ordres du jour, courriers : des documents écrits à plusieurs, en même temps, et visibles de toute la division. Chacun voit les autres écrire, rien n'est jamais écrasé, et tout se télécharge en Word ou en PDF ; un courrier part aussi en une lettre par destinataire (« Publiposter »)."}
      </p>

      {!procedure && (
        <div className="onglets-documents" role="tablist" aria-label="Documents ou modèles">
          <button type="button" role="tab" aria-selected={onglet === "documents"} className={`onglets-documents__onglet${onglet === "documents" ? " est-actif" : ""}`} onClick={() => changerOnglet("documents")}>
            <span className="fr-icon-file-text-line fr-icon--sm" aria-hidden="true" /> Documents
          </button>
          <button type="button" role="tab" aria-selected={onglet === "modeles"} className={`onglets-documents__onglet${onglet === "modeles" ? " est-actif" : ""}`} onClick={() => changerOnglet("modeles")}>
            <span className="fr-icon-file-add-line fr-icon--sm" aria-hidden="true" /> Modèles de l'équipe{nbModeles ? <span className="onglets-documents__nombre">{nbModeles}</span> : null}
          </button>
        </div>
      )}

      {onglet === "modeles" && !procedure ? (
        <GestionModeles onUtiliser={(cle) => { setModeleChoisi(cle); setNouvelle(true); }} />
      ) : (<>

      <div className="procedures-outils">
        <div className="fr-search-bar procedures-outils__recherche" role="search">
          <label className="fr-label" htmlFor="procedures-recherche">{mots.recherche}</label>
          <input id="procedures-recherche" className="fr-input" type="search" placeholder={mots.exemple} value={requete} onChange={(e) => setRequete(e.target.value)} />
        </div>
        {procedure && <div className="procedures-outils__filtres">
          <ul className="fr-tags-group" aria-label="Bureau">
            {(["", ...BUREAUX_PROCEDURE] as const).map((b) => (
              <li key={b}>
                <button type="button" className="fr-tag fr-tag--sm" aria-pressed={bureau === b} onClick={() => setBureau(b)}>{b ? LIBELLES_BUREAU[b] : "Tous les bureaux"}</button>
              </li>
            ))}
            <li>
              <button type="button" className="fr-tag fr-tag--sm" aria-pressed={aValider} onClick={() => setAValider(!aValider)}>À valider{nbAValider ? ` (${nbAValider})` : ""}</button>
            </li>
          </ul>
        </div>}
      </div>

      {trouvees.length === 0 ? (
        <div className="etat-vide etat-vide--grand">
          <span className={`${mots.icone} etat-vide__icone`} aria-hidden="true" />
          {existants === 0 ? (
            <>
              <p>
                {procedure
                  ? "Aucune procédure pour l'instant. Écrivez la première : celle que l'on vous demande le plus souvent, ou celle qui ne revient qu'une fois l'an et que l'on oublie."
                  : "Aucun document pour l'instant. Le prochain compte rendu de réunion pourrait être le premier : chacun complète sa partie, en même temps."}
              </p>
              <button type="button" className="fr-btn fr-btn--secondary fr-icon-add-line fr-btn--icon-left" onClick={() => setNouvelle(true)} disabled={Boolean(m.enTantQue)}>{mots.nouveau}</button>
            </>
          ) : (
            <p>{retirees ? `${mots.aucun} ${mots.retire}.` : `${mots.aucun} ne correspond.`}</p>
          )}
        </div>
      ) : (
        <ul className="procedures-liste">
          {trouvees.map(({ procedure: p, extrait }) => {
            const ici = presencesActives(presences, p.id, "", maintenant);
            return (
              <li key={p.id} className="procedure-carte">
                {procedure && (
                  <div className="procedure-carte__tete">
                    <span className="fr-badge fr-badge--sm fr-badge--no-icon procedure-carte__bureau">{LIBELLES_BUREAU[p.bureau]}</span>
                    <BadgeStatut p={p} />
                  </div>
                )}
                <h2 className="procedure-carte__titre">
                  <a href={lienVers({ page: mots.page, id: p.id })}>{p.titre || "Sans titre"}</a>
                </h2>
                {(extrait || p.resume) && <p className="procedure-carte__resume">{extrait || p.resume}</p>}
                <div className="procedure-carte__pied">
                  <span className="texte-discret fr-text--xs">
                    {p.modifieeLe ? `Modifiée ${horodatage(p.modifieeLe)}${p.modifieePar ? ` par ${qui(p.modifieePar)}` : ""}` : `Créée ${horodatage(p.creeLe)}${p.creePar ? ` par ${qui(p.creePar)}` : ""}`}
                  </span>
                  {ici.length > 0 && (
                    <span className="procedure-carte__presents" title={`Sur ${mots.ce} en ce moment : ${ici.map((x) => qui(x.email)).join(", ")}`}>
                      <span className="presents">{ici.slice(0, 3).map((x) => <Avatar key={x.id} nom={qui(x.email)} email={x.email} taille="sm" />)}</span>
                      <span className="fr-text--xs">en cours</span>
                    </span>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <p className="fr-mt-3w">
        <button type="button" className="fr-link fr-icon-archive-line fr-link--icon-left" onClick={() => setRetirees(!retirees)}>
          {retirees ? `Revenir ${procedure ? "aux procédures en usage" : "aux documents en usage"}` : `Voir les ${mots.retires}`}
        </button>
      </p>
      </>)}

      {nouvelle && (procedure ? <FenetreNouvelleProcedure onFermer={() => setNouvelle(false)} /> : <FenetreNouveauDocument modeleInitial={modeleChoisi} onFermer={() => { setNouvelle(false); setModeleChoisi(undefined); }} />)}
    </>
  );
}

/* ------------------------------------------------------------------------------------------------
 * Une procédure nouvelle
 * --------------------------------------------------------------------------------------------- */

function FenetreNouvelleProcedure({ onFermer }: { onFermer: () => void }) {
  const m = useMagasin();
  const monBureau = (m.moi?.bureaux ?? []).filter((b): b is BureauProcedure => (BUREAUX_PROCEDURE as readonly string[]).includes(b));
  const [titre, setTitre] = useState("");
  const [bureau, setBureau] = useState<BureauProcedure>(monBureau.length === 1 ? monBureau[0] : "Division");
  const [resume, setResume] = useState("");
  const [plan, setPlan] = useState(true);
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState("");
  const chefs = destinatairesValidation(bureau, m.agents, m.moi);

  const creer = async (e: FormEvent) => {
    e.preventDefault();
    if (!titre.trim() || envoi) return;
    setEnvoi(true);
    try {
      const depart = JSON.stringify(plan ? PLAN_PROCEDURE : DOCUMENT_VIDE);
      const quand = Math.floor(Date.now() / 1000);
      const id = await m.creer(
        "Procedures",
        { Titre: titre.trim(), Resume: resume.trim(), Bureau: bureau, Contenu: depart, Initial: depart, Texte: texteDuDocument(depart), Version: 0, Marque: 0, Validations: "[]", CreeLe: quand, ModifieeLe: quand, ModifieePar: m.session.email },
        titre.trim(),
      );
      if (chefs.length) {
        await m.notifier([{ destinataires: chefs.map((c) => c.id), type: "demande", titre: "Une procédure à valider", texte: `${nomAgent(m.moi) || "Quelqu'un"} a écrit la procédure « ${titre.trim()} ».`, dossier: 0, lien: `#/procedures/${id}` }]);
      }
      onFermer();
      window.location.hash = lienVers({ page: "procedures", id });
    } catch (x) {
      setErreur(x instanceof Error ? x.message : String(x));
      setEnvoi(false);
    }
  };

  return (
    <Fenetre titre="Nouvelle procédure" onFermer={onFermer}>
      <form onSubmit={(e) => void creer(e)}>
        <div className="fr-input-group">
          <label className="fr-label" htmlFor="np-titre">Titre<span className="fr-hint-text">Ce que l'on cherchera : « Instruire une demande de dérogation », « Préparer le CDEN ».</span></label>
          <input id="np-titre" className="fr-input" value={titre} onChange={(e) => setTitre(e.target.value)} required />
        </div>
        <fieldset className="fr-fieldset">
          <legend className="fr-fieldset__legend fr-text--regular">Bureau concerné</legend>
          {BUREAUX_PROCEDURE.map((b) => (
            <div key={b} className="fr-fieldset__element fr-fieldset__element--inline">
              <div className="fr-radio-group fr-radio-group--sm">
                <input type="radio" id={`np-b-${b}`} name="np-bureau" checked={bureau === b} onChange={() => setBureau(b)} />
                <label className="fr-label" htmlFor={`np-b-${b}`}>{LIBELLES_BUREAU[b]}</label>
              </div>
            </div>
          ))}
        </fieldset>
        <div className="fr-input-group">
          <label className="fr-label" htmlFor="np-resume">Résumé (facultatif)<span className="fr-hint-text">Une phrase, affichée dans la liste.</span></label>
          <input id="np-resume" className="fr-input" value={resume} onChange={(e) => setResume(e.target.value)} />
        </div>
        <div className="fr-checkbox-group fr-checkbox-group--sm fr-mb-2w">
          <input type="checkbox" id="np-plan" checked={plan} onChange={(e) => setPlan(e.target.checked)} />
          <label className="fr-label" htmlFor="np-plan">
            Partir du plan proposé
            <span className="fr-hint-text">À quoi sert la procédure, quand, qui fait quoi, les étapes, les textes de référence, les contacts. Une rubrique inutile s'efface.</span>
          </label>
        </div>
        <p className="fr-text--sm texte-discret">
          {chefs.length
            ? `Elle sera soumise à la validation de ${chefs.map((c) => nomAgent(c)).join(" et de ")}, qui en seront prévenus.`
            : "Elle sera marquée « à valider » jusqu'à l'accord de la hiérarchie."}
        </p>
        {erreur && <p className="fr-error-text">{erreur}</p>}
        <div className="fenetre__actions">
          <button type="button" className="fr-btn fr-btn--secondary" onClick={onFermer}>Annuler</button>
          <button type="submit" className="fr-btn" disabled={!titre.trim() || envoi}>Créer et commencer à écrire</button>
        </div>
      </form>
    </Fenetre>
  );
}

/* ------------------------------------------------------------------------------------------------
 * Un document nouveau (0.20.3) : un titre, un modèle, et l'on écrit.
 * --------------------------------------------------------------------------------------------- */

export function FenetreNouveauDocument({ onFermer, modeleInitial }: { onFermer: () => void; modeleInitial?: string }) {
  const m = useMagasin();
  const [modele, setModele] = useState(modeleInitial ?? MODELES_DOCUMENT[0].id);
  // 0.81.0 : « Utiliser » un modèle de l'onglet Modèles : son nom est proposé comme titre.
  const [titre, setTitre] = useState(() => (modeleInitial ? m.courriers.find((x) => `doc-${x.id}` === modeleInitial || `equipe-${x.id}` === modeleInitial)?.titre ?? "" : ""));
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState("");
  // §ECRITS-MODELES-COURRIER — 0.56.0 : les modèles de courrier de l'équipe (table Courriers, source Texte).
  const courriersEquipe = m.courriers.filter((x) => x.source === "Texte").sort((a, b) => a.titre.localeCompare(b.titre, "fr"));
  const equipe = courriersEquipe.find((x) => `equipe-${x.id}` === modele);
  // 0.71.0 (§ECRITS-MODELES-DOCUMENT) : les modèles de document de l'équipe, proposés en premier.
  const documentsEquipe = m.courriers.filter((x) => x.source === "Document" && lireModeleDocument(x.texte)).sort((a, b) => a.titre.localeCompare(b.titre, "fr"));
  const documentEquipe = documentsEquipe.find((x) => `doc-${x.id}` === modele);
  const creer = async (e: FormEvent) => {
    e.preventDefault();
    if (!titre.trim() || envoi) return;
    setEnvoi(true);
    try {
      const choisi = documentEquipe
        ? { ...lireModeleDocument(documentEquipe.texte)!, attrs: { ...lireModeleDocument(documentEquipe.texte)!.attrs, modeleDocument: documentEquipe.id } }
        : equipe
        ? documentDepuisCourrier({
            objet: equipe.objet,
            texte: equipe.texte,
            signature: equipe.signature,
            correspondances: equipe.correspondances,
            parCommune: equipe.parCommune,
            filtres: { ...FILTRES_VIDES, categorie: (equipe.destinataires || "ecole") as Categorie },
            modele: equipe.id,
          })
        : (MODELES_DOCUMENT.find((x) => x.id === modele) ?? MODELES_DOCUMENT[0]).doc;
      // 0.52.0 : dans un courrier, l'affaire est suivie d'office par qui le crée (comme dans Courriers).
      const moi = m.moiReel?.email;
      // 0.76.0 (§CHAMP-AUTEUR) : le document retient son auteur, pour ses champs « Mon nom »… et ses accords.
      // 0.93.0 (§ECRITS-MA-POLICE) : ma police, ma taille, mon interligne, si le modèle n'en fixe pas.
      const habille = avecMaPolice(choisi, m.parametres.maPolice);
      const signe = moi ? { ...habille, attrs: { ...(habille.attrs ?? {}), auteur: moi } } : habille;
      const depart = JSON.stringify(moi ? { ...signe, content: choisi.content?.map((n) => (n.type === "enTete" ? { ...n, attrs: { ...n.attrs, suivis: [moi] } } : n)) } : habille);
      const quand = Math.floor(Date.now() / 1000);
      const id = await m.creer(
        "Procedures",
        { Nature: "Document", Titre: titre.trim(), Resume: "", Bureau: "Division", Contenu: depart, Initial: depart, Texte: texteDuDocument(depart), Version: 0, Marque: 0, Validations: "[]", CreeLe: quand, ModifieeLe: quand, ModifieePar: m.session.email },
        titre.trim(),
      );
      onFermer();
      window.location.hash = lienVers({ page: "documents", id });
    } catch (x) {
      setErreur(x instanceof Error ? x.message : String(x));
      setEnvoi(false);
    }
  };
  return (
    <Fenetre titre="Nouveau document" onFermer={onFermer}>
      <form onSubmit={(e) => void creer(e)}>
        <div className="fr-input-group">
          <label className="fr-label" htmlFor="nd-titre">Titre<span className="fr-hint-text">Par exemple : « Compte rendu de la réunion de division du 8 décembre ».</span></label>
          <input id="nd-titre" className="fr-input" value={titre} onChange={(e) => setTitre(e.target.value)} required />
        </div>
        {documentsEquipe.length > 0 && (
          <fieldset className="fr-fieldset" aria-label="Les modèles de l'équipe">
            <legend className="fr-fieldset__legend fr-text--regular">Les modèles de l'équipe</legend>
            <div className="modeles-document">
              {documentsEquipe.map((x) => (
                <label key={x.id} className={`modele-document${modele === `doc-${x.id}` ? " modele-document--choisi" : ""}`}>
                  <input type="radio" name="nd-modele" className="fr-sr-only" checked={modele === `doc-${x.id}`} onChange={() => { setModele(`doc-${x.id}`); if (!titre.trim()) setTitre(x.titre); }} />
                  <span className="modele-document__titre"><span className="fr-icon-file-text-line fr-icon--xs" aria-hidden="true" /> {x.titre}</span>
                  <span className="modele-document__texte">{x.objet || "Modèle enregistré par l'équipe."}</span>
                </label>
              ))}
            </div>
          </fieldset>
        )}
        <fieldset className="fr-fieldset" aria-label="Pour commencer">
          <legend className="fr-fieldset__legend fr-text--regular">{documentsEquipe.length ? "Ou un départ simple" : "Pour commencer"}</legend>
          <div className="modeles-document">
            {MODELES_DOCUMENT.map((x) => (
              <label key={x.id} className={`modele-document${modele === x.id ? " modele-document--choisi" : ""}`}>
                <input type="radio" name="nd-modele" className="fr-sr-only" checked={modele === x.id} onChange={() => setModele(x.id)} />
                <span className="modele-document__titre">{x.titre}</span>
                <span className="modele-document__texte">{x.description}</span>
              </label>
            ))}
          </div>
        </fieldset>
        {courriersEquipe.length > 0 && (
          <fieldset className="fr-fieldset" aria-label="Les modèles de courrier de l'équipe">
            <legend className="fr-fieldset__legend fr-text--regular">Ou un modèle de courrier de l'équipe</legend>
            <div className="modeles-document">
              {courriersEquipe.map((x) => (
                <label key={x.id} className={`modele-document${modele === `equipe-${x.id}` ? " modele-document--choisi" : ""}`}>
                  <input type="radio" name="nd-modele" className="fr-sr-only" checked={modele === `equipe-${x.id}`} onChange={() => { setModele(`equipe-${x.id}`); if (!titre.trim()) setTitre(x.titre); }} />
                  <span className="modele-document__titre">{x.titre}</span>
                  <span className="modele-document__texte">{(x.objet.replace(/<[^>]*>/g, "").trim() || x.texte.replace(/<[^>]*>/g, " ").trim()).slice(0, 90)}</span>
                </label>
              ))}
            </div>
          </fieldset>
        )}
        {documentsEquipe.length === 0 && (
          <p className="fr-text--sm texte-discret">
            <span className="fr-icon-lightbulb-line fr-icon--xs" aria-hidden="true" /> Un document bien rodé peut devenir un modèle : ouvrez-le, puis <strong>Enregistrer comme modèle</strong>. Il sera proposé ici à toute l'équipe.
          </p>
        )}
        <p className="fr-text--sm texte-discret">Le document sera visible de toute la division. Vos collègues pourront l'écrire avec vous, en même temps.</p>
        {erreur && <p className="fr-error-text">{erreur}</p>}
        <div className="fenetre__actions">
          <button type="button" className="fr-btn fr-btn--secondary" onClick={onFermer}>Annuler</button>
          <button type="submit" className="fr-btn" disabled={!titre.trim() || envoi}>Créer et commencer à écrire</button>
        </div>
      </form>
    </Fenetre>
  );
}

/* ------------------------------------------------------------------------------------------------
 * Une procédure ouverte
 * --------------------------------------------------------------------------------------------- */

const LIBELLES_ETAT: Record<SuiviEdition["etat"], { texte: string; icone: string; classe: string }> = {
  "à jour": { texte: "Enregistré", icone: "fr-icon-check-line", classe: "etat-edition--ok" },
  envoi: { texte: "Enregistrement…", icone: "fr-icon-refresh-line", classe: "etat-edition--envoi" },
  "hors ligne": { texte: "Hors ligne : vos modifications partiront au retour du réseau", icone: "fr-icon-wifi-off-line", classe: "etat-edition--alerte" },
  erreur: { texte: "Enregistrement en attente, nouvel essai dans un instant", icone: "fr-icon-warning-line", classe: "etat-edition--alerte" },
};

function PageProcedure({ p }: { p: Procedure }) {
  const m = useMagasin();
  const mots = MOTS[p.nature];
  const procedure = p.nature === "Procédure";
  const editeurRef = useRef<Editor | null>(null);
  const actionsRef = useRef<ActionsEcrit | null>(null);
  const [editeur, setEditeur] = useState<Editor | null>(null);
  const [suivi, setSuivi] = useState<SuiviEdition>({ etat: "à jour", presents: [], partage: null, chargement: true });
  const [panneau, setPanneau] = useState<"" | "historique" | "discussion">("");
  const [brouillon, setBrouillon] = useState("");
  const [valider, setValider] = useState(false);
  const [retirer, setRetirer] = useState(false);
  const [pdf, setPdf] = useState<"" | "en cours" | { erreur: string }>("");
  const aRemplir = useNombreChampsARemplir(editeur);
  const [publiposter, setPubliposter] = useState(false);
  const [palette, setPalette] = useState(false);
  const [modeleDoc, setModeleDoc] = useState(false);
  // 0.81.0 (§MODELES-GESTION) : ce document est-il la copie de travail d'un modèle ?
  const editionModele = useEditorState({ editor: editeur, selector: ({ editor: e }) => (e?.state.doc.attrs.editionModele as number | null) ?? null });
  const modeleEnEdition = editionModele ? m.courriers.find((x) => x.id === editionModele) : undefined;
  const [voir, setVoir] = useState<{ titre: string; version: number; sousTitre: string } | null>(null);
  const lectureSeule = Boolean(m.enTantQue) || p.archivee;
  const qui = (email: string) => nomAgent(trouverAgent(m.agents, email)) || email;
  const prenom = (email: string) => trouverAgent(m.agents, email)?.prenom || qui(email);
  const statut = statutProcedure(p);
  const v = derniereValidation(p);
  const fil = `Procedures:${p.id}`;
  const messages = messagesDuFil(fil, m.messages).length;
  const nonLu = nonLus(fil, m.session.email, m.messages, m.lectures);
  const tous = useMemo(() => m.agents.filter((a) => a.actif), [m.agents]);

  const modifier = (champ: string, avant: unknown, apres: unknown) => void m.modifier("Procedures", p.id, { [champ]: avant }, { [champ]: apres });
  const etat = LIBELLES_ETAT[suivi.etat];

  return (
    <div className="procedure">
      {/* 0.72.0 (§STYLE-REDIGER-LARGE) : sur un grand écran (logiciel, et widget depuis 0.73.0), ce lien, le titre et les
          outils passent dans une colonne à gauche ; les exports en haut à droite. Tout se fait en CSS. */}
      <p className="procedure__retour fr-mb-1w">
        <a className="fr-link fr-icon-arrow-left-line fr-link--icon-left fr-text--sm" href={lienVers({ page: mots.page })}>{mots.tous}</a>
      </p>

      {p.archivee && (
        <div className="fr-notice fr-notice--info fr-mb-2w">
          <div className="fr-container--fluid"><div className="fr-notice__body">
            <p className="fr-notice__title">
              {procedure ? "Cette procédure a été retirée de la bibliothèque : elle se lit, mais ne se modifie plus." : "Ce document a été retiré : il se lit, mais ne se modifie plus."}{" "}
              {!m.enTantQue && <button type="button" className="fr-link" onClick={() => modifier("Archivee", true, false)}>La remettre en usage</button>}
            </p>
          </div></div>
        </div>
      )}

      {modeleEnEdition && !p.archivee && (
        <div className="fr-notice fr-notice--info fr-mb-2w procedure__edition-modele">
          <div className="fr-container--fluid"><div className="fr-notice__body">
            <p className="fr-notice__title">
              Vous modifiez le modèle « {modeleEnEdition.titre} ». Quand il vous convient :{" "}
              <button type="button" className="fr-btn fr-btn--sm fr-icon-refresh-line fr-btn--icon-left fr-mt-1w" onClick={() => setModeleDoc(true)} disabled={!editeur}>Mettre à jour le modèle</button>
            </p>
          </div></div>
        </div>
      )}

      <header className="procedure__tete">
        {procedure && <div className="procedure__badges">
          <select className="procedure__bureau" aria-label="Bureau concerné" value={p.bureau} disabled={lectureSeule} onChange={(e) => modifier("Bureau", p.bureau, e.target.value)}>
            {BUREAUX_PROCEDURE.map((b) => <option key={b} value={b}>{LIBELLES_BUREAU[b]}</option>)}
          </select>
          <BadgeStatut p={p} />
        </div>}
        <ChampTexte valeur={p.titre} libelle={`Titre de ${mots.le}`} className="procedure__titre" obligatoire desactive={lectureSeule} onEnregistrer={(t) => modifier("Titre", p.titre, t)} correction="document" />
        <ChampTexte valeur={p.resume} libelle="Résumé" placeholder="Ajouter une phrase de résumé…" className="procedure__resume" desactive={lectureSeule} onEnregistrer={(t) => modifier("Resume", p.resume, t)} correction="document" />

        <p className="procedure__statut fr-text--sm">
          {procedure && statut === "À valider" && <>Soumise à la validation du chef de bureau et du chef de division.</>}
          {procedure && statut === "Validée" && v && <>Validée par la hiérarchie, confirmé par {qui(v.par)} {horodatage(v.le)}.</>}
          {procedure && statut === "Modifiée depuis sa validation" && v && (
            <>
              Modifiée depuis sa validation ({horodatage(v.le)}).{" "}
              <button type="button" className="fr-link fr-text--sm" onClick={() => setVoir({ titre: "La version validée", version: v.version, sousTitre: `Validée ${horodatage(v.le)}, confirmé par ${qui(v.par)}.` })}>Voir la version validée</button>
            </>
          )}
          {p.modifieeLe > 0 && <span className="texte-discret">{procedure ? " · " : ""}Dernière modification {horodatage(p.modifieeLe)}{p.modifieePar ? ` par ${qui(p.modifieePar)}` : ""}</span>}
        </p>

        <div className="procedure__actions">
          {procedure && statut !== "Validée" && !lectureSeule && (
            <button type="button" className="fr-btn fr-btn--sm fr-icon-checkbox-circle-line fr-btn--icon-left" onClick={() => setValider(true)}>Procédure validée par la hiérarchie</button>
          )}
          <button type="button" className="fr-btn fr-btn--sm fr-btn--secondary fr-icon-time-line fr-btn--icon-left" onClick={() => setPanneau("historique")}>Historique</button>
          <button
            type="button"
            className="fr-btn fr-btn--sm fr-btn--secondary fr-icon-chat-3-line fr-btn--icon-left"
            onClick={() => setPanneau("discussion")}
          >
            {/* 0.29.4 (RGAA 6.1) : pas d'aria-label ; le nombre est dit par un texte réservé aux lecteurs d'écran. */}
            Discussion
            {(nonLu > 0 || messages > 0) && <span className="fr-sr-only">{nonLu ? ` : ${nonLu} message(s) non lu(s)` : ` : ${messages} message(s)`}</span>}
            {(nonLu > 0 || messages > 0) && <span className={`pastille-nombre${nonLu ? " pastille-nombre--nouveau" : ""}`} aria-hidden="true">{nonLu || messages}</span>}
          </button>
          <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline fr-icon-file-download-line fr-btn--icon-left" title="Télécharger en Word (.docx)" onClick={() => void telechargerWord(editeurRef.current, p.titre, lirePapier(m.configuration[CLE_PAPIER]), m.agents, m.moi?.email ?? m.session.email, actionsRef.current?.valeurChamp)}>Word</button>
          <button
            type="button"
            className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline fr-icon-file-pdf-line fr-btn--icon-left"
            title="Télécharger en PDF (texte cherchable, prêt à archiver)"
            disabled={pdf === "en cours"}
            aria-busy={pdf === "en cours"}
            onClick={() => {
              setPdf("en cours");
              telechargerPdf(p.titre, nomAgent(m.moi) || m.session.email, p.resume).then(
                () => setPdf(""),
                (x) => setPdf({ erreur: x instanceof Error ? x.message : String(x) }),
              );
            }}
          >
            {pdf === "en cours" ? "PDF…" : "PDF"}
          </button>
          {/* 0.96.0 (§ECRITS-PDF-FORMULAIRE) : les champs à remplir restés vides deviennent des champs du PDF. */}
          {aRemplir > 0 && (
            <button
              type="button"
              className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline fr-icon-survey-line fr-btn--icon-left"
              title={`Un PDF que l'on remplit au clavier : ${aRemplir === 1 ? "le champ à remplir devient" : `les ${aRemplir} champs à remplir deviennent`} des cases à compléter dans Acrobat Reader, Edge ou Firefox`}
              disabled={pdf === "en cours"}
              onClick={() => {
                setPdf("en cours");
                telechargerPdf(p.titre, nomAgent(m.moi) || m.session.email, p.resume, true).then(
                  () => setPdf(""),
                  (x) => setPdf({ erreur: x instanceof Error ? x.message : String(x) }),
                );
              }}
            >
              PDF à remplir
            </button>
          )}
          <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline fr-icon-printer-line fr-btn--icon-left" onClick={() => window.print()}>Imprimer</button>
          {/* 0.71.0 (§ECRITS-MODELES-DOCUMENT) : ce document devient un modèle pour l'équipe. */}
          {!lectureSeule && (
            <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline fr-icon-file-add-line fr-btn--icon-left" title="Faire de ce document un modèle, proposé à toute l'équipe dans « Nouveau document »" disabled={!editeur} onClick={() => setModeleDoc(true)}>
              Enregistrer comme modèle
            </button>
          )}
          {/* 0.51.0 : un courrier par destinataire, depuis ce document (§CHAMP-PUBLIPOSTAGE). */}
          {!lectureSeule && (
            <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline fr-icon-mail-line fr-btn--icon-left" title="Un courrier par destinataire : choisir dans l'annuaire, importer un tableur, télécharger, envoyer" disabled={!editeur} onClick={() => setPubliposter(true)}>Publiposter</button>
          )}
          {/* 0.56.0 : la palette des champs et des blocs de Courriers (§ECRITS-PALETTE). */}
          {!lectureSeule && (
            <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline fr-icon-braces-line fr-btn--icon-left" aria-pressed={palette} title="Les champs (formule d'appel, établissement…) et les blocs tout faits, à cliquer ou à glisser sur la page" disabled={!editeur} onClick={() => setPalette(!palette)}>Champs</button>
          )}
          {!lectureSeule && (
            <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline fr-icon-archive-line fr-btn--icon-left" onClick={() => setRetirer(true)}>Retirer</button>
          )}
          <BoutonsRepere repere={repereEcrit(p)} />
        </div>
        {typeof pdf === "object" && (
          <div className="fr-alert fr-alert--error fr-alert--sm fr-mt-1w" role="alert">
            <p>Le PDF n'a pas pu être fabriqué ({pdf.erreur}). Réessayez ; à défaut, Imprimer puis « Enregistrer au format PDF » donne la même page.</p>
            <button type="button" className="fr-link--close fr-link" onClick={() => setPdf("")}>Fermer</button>
          </div>
        )}
      </header>

      <div className="procedure__barre">
        <div className="procedure__presence" aria-live="polite">
          {suivi.presents.length > 0 ? (
            <>
              <span className="presents">
                {suivi.presents.map((x) => (
                  <span key={x.id} className="presents__qui" title={`${qui(x.email)} est sur ${mots.ce}`}>
                    <Avatar nom={qui(x.email)} email={x.email} taille="sm" />
                  </span>
                ))}
              </span>
              <span className="fr-text--sm">
                {suivi.presents.length === 1 ? `${prenom(suivi.presents[0].email)} est aussi sur ${mots.ce}` : `${suivi.presents.map((x) => prenom(x.email)).join(", ")} sont aussi sur ${mots.ce}`}
              </span>
            </>
          ) : (
            <span className="fr-text--sm texte-discret">{lectureSeule ? "Lecture seule." : `${mots.seul}. Si un collègue l'ouvre, vous verrez son curseur.`}</span>
          )}
        </div>
        {!lectureSeule && (
          <span className={`etat-edition ${etat.classe}`} title={suivi.detail || undefined} role="status">
            <span className={`${etat.icone} fr-icon--sm`} aria-hidden="true" /> {suivi.chargement ? "Ouverture…" : etat.texte}
          </span>
        )}
      </div>

      {suivi.partage && (
        <div className="procedure__partage" role="status">
          <span className="fr-icon-team-line" aria-hidden="true" />
          <p>
            <strong>{prenom(suivi.partage.email)} écrit dans le même paragraphe que vous.</strong> Vos deux saisies sont gardées ; relisez-le ensemble.
          </p>
          <button
            type="button"
            className="fr-btn fr-btn--sm fr-btn--secondary fr-icon-chat-3-line fr-btn--icon-left"
            onClick={() => {
              setBrouillon(`À propos du paragraphe « ${suivi.partage!.extrait}${suivi.partage!.extrait.length >= 80 ? "…" : ""} » : `);
              setPanneau("discussion");
            }}
          >
            En parler
          </button>
        </div>
      )}

      {!lectureSeule && (
        <div className="procedure__outils">
          <PanneauDeplacable cle="outils" nom="Déplacer les outils" className="procedure__ruban"><RubanProcedure editeur={editeur} actionsRef={actionsRef} envoiImage={suivi.envoiImage} /></PanneauDeplacable>
          <PanneauDeplacable cle="champs" nom="Déplacer les champs à remplir" hauteurLibre className="procedure__champs"><BandeauChampsARemplir editeur={editeur} /></PanneauDeplacable>
        </div>
      )}
      {!lectureSeule && <EnFaireUneVariable editeur={editeur} />}
      {/* 0.29.10 : une page A4 sans marge du navigateur, posée par la page elle-même (la règle « page
          nommée » de la feuille de style n'est pas suivie partout) ; les marges sont celles du document. */}
      <style>{"@media print { @page { size: A4; margin: 0; } }"}</style>
      <article className="procedure__feuille">
        <EditeurProcedure procedure={p} lectureSeule={lectureSeule} onSuivi={setSuivi} editeurRef={editeurRef} onEditeur={setEditeur} actionsRef={actionsRef} />
      </article>

      {panneau === "historique" && (
        <PanneauHistorique p={p} qui={qui} onFermer={() => setPanneau("")} onVoir={(s) => setVoir(s)} />
      )}
      {panneau === "discussion" && (
        <PanneauLateral titre="Discussion" sousTitre={p.titre} onFermer={() => { setPanneau(""); setBrouillon(""); }}>
          <FilDiscussion fil={fil} personnes={tous} brouillon={brouillon} />
        </PanneauLateral>
      )}
      {voir && (
        <FenetreVersion
          p={p}
          titre={voir.titre}
          sousTitre={voir.sousTitre}
          version={voir.version}
          peutRevenir={!lectureSeule}
          onRevenir={(doc) => {
            const e = editeurRef.current;
            if (e) e.chain().focus().setContent(doc.toJSON()).run();
            setVoir(null);
            setPanneau("");
          }}
          onFermer={() => setVoir(null)}
        />
      )}
      {palette && editeur && !lectureSeule && <PaletteEcrit editeur={editeur} onFermer={() => setPalette(false)} />}
      {modeleDoc && editeur && (
        <FenetreModeleDocument
          editeur={editeur}
          titreDocument={p.titre}
          onFermer={() => setModeleDoc(false)}
          onTerminer={modeleEnEdition ? () => {
            // La copie de travail a servi : je la retire, et je ramène aux modèles.
            modifier("Archivee", false, true);
            ecrireOngletDocuments("modeles");
            window.location.hash = lienVers({ page: mots.page });
          } : undefined}
        />
      )}
      {publiposter && editeur && (
        <FenetrePublipostage
          editeur={editeur}
          titre={p.titre}
          onWord={(lettres) => telechargerWord(editeurRef.current, p.titre, lirePapier(m.configuration[CLE_PAPIER]), m.agents, m.moi?.email ?? m.session.email, undefined, lettres)}
          onFermer={() => setPubliposter(false)}
        />
      )}
      {valider && (
        <FenetreValidation
          p={p}
          onFermer={() => setValider(false)}
          version={() => (editeurRef.current ? getVersion(editeurRef.current.state) : p.version)}
        />
      )}
      {retirer && (
        <Fenetre titre={procedure ? "Retirer la procédure de la bibliothèque ?" : "Retirer le document ?"} onFermer={() => setRetirer(false)}>
          <p>
            {procedure
              ? "Elle n'apparaîtra plus dans la liste, mais rien n'est effacé : on la retrouve parmi les procédures retirées, et on peut la remettre en usage à tout moment."
              : "Il n'apparaîtra plus dans la liste, mais rien n'est effacé : on le retrouve parmi les documents retirés, et on peut le remettre en usage à tout moment."}
          </p>
          <div className="fenetre__actions">
            <button type="button" className="fr-btn fr-btn--secondary" onClick={() => setRetirer(false)}>Annuler</button>
            <button type="button" className="fr-btn" onClick={() => { modifier("Archivee", false, true); setRetirer(false); }}>Retirer</button>
          </div>
        </Fenetre>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------------------------------------
 * La validation : un constat, ouvert à tous.
 * --------------------------------------------------------------------------------------------- */

function FenetreValidation({ p, version, onFermer }: { p: Procedure; version: () => number; onFermer: () => void }) {
  const m = useMagasin();
  const [envoi, setEnvoi] = useState(false);
  const valider = async () => {
    setEnvoi(true);
    const quand = Math.floor(Date.now() / 1000);
    const validations = [...p.validations, { le: quand, par: m.session.email, version: version() }];
    await m.modifier("Procedures", p.id, { Validations: JSON.stringify(p.validations) }, { Validations: JSON.stringify(validations) });
    const auteur = trouverAgent(m.agents, p.creePar);
    if (auteur && normaliserEmail(auteur.email) !== normaliserEmail(m.session.email)) {
      await m.notifier([{ destinataires: [auteur.id], type: "demandeTraitee", titre: "Procédure validée", texte: `La procédure « ${p.titre} » est validée par la hiérarchie.`, dossier: 0, lien: `#/procedures/${p.id}` }]);
    }
    onFermer();
  };
  return (
    <Fenetre titre="Procédure validée par la hiérarchie" onFermer={onFermer}>
      <p>
        Vous confirmez que le chef de bureau ou le chef de division a validé cette procédure, telle qu'elle est écrite en ce moment.
      </p>
      <p className="fr-text--sm texte-discret">
        L'outil notera votre nom, la date et la version validée. Une modification ultérieure sera signalée, et la version validée restera consultable.
      </p>
      <div className="fenetre__actions">
        <button type="button" className="fr-btn fr-btn--secondary" onClick={onFermer}>Annuler</button>
        <button type="button" className="fr-btn fr-icon-checkbox-circle-line fr-btn--icon-left" disabled={envoi} onClick={() => void valider()}>Je confirme</button>
      </div>
    </Fenetre>
  );
}

/* ------------------------------------------------------------------------------------------------
 * L'historique : les séances de travail, et le texte à chacune.
 * --------------------------------------------------------------------------------------------- */

interface Journal {
  initial: NoeudPM;
  lignes: ReturnType<typeof versLigneJournal>[];
}

async function lireJournalComplet(id: number): Promise<Journal> {
  const schema = schemaProcedure();
  const ligne = (await transport.lireTable("Procedures")).find((l) => l.id === id);
  let initial = NoeudPM.fromJSON(schema, DOCUMENT_VIDE);
  try {
    if (ligne?.Initial) initial = NoeudPM.fromJSON(schema, JSON.parse(String(ligne.Initial)));
  } catch {
    /* texte de départ illisible : on part du texte vide */
  }
  const lignes = (await transport.lireDepuis("EtapesProcedures", "Procedure", id, 0)).map(versLigneJournal);
  return { initial, lignes };
}

function PanneauHistorique({ p, qui, onFermer, onVoir }: { p: Procedure; qui: (e: string) => string; onFermer: () => void; onVoir: (s: { titre: string; version: number; sousTitre: string }) => void }) {
  const [seances, setSeances] = useState<Seance[] | null>(null);
  const [erreur, setErreur] = useState("");
  useEffect(() => {
    void lireJournalComplet(p.id)
      .then((j) => setSeances(seancesDuJournal(rejouer(schemaProcedure(), j.initial, j.lignes).pliage.retenues).reverse()))
      .catch((e) => setErreur(e instanceof Error ? e.message : String(e)));
  }, [p.id]);
  const noms = (a: string[]) => {
    const n = a.map(qui);
    return n.length > 1 ? `${n.slice(0, -1).join(", ")} et ${n[n.length - 1]}` : n[0] ?? "";
  };
  const jour = (s: number) => new Date(s * 1000).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  const heure = (s: number) => new Date(s * 1000).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
  let jourPrecedent = "";
  return (
    <PanneauLateral titre="Historique" sousTitre={p.titre} onFermer={onFermer}>
      <p className="fr-text--sm texte-discret">
        Chaque séance de travail, la plus récente en haut. Ouvrez-en une pour lire le texte tel qu'il était à la fin de la séance, et, au besoin, y revenir.
      </p>
      <div className="lateral__defilement">
      {p.validations.length > 0 && (
        <ul className="historique-validations">
          {[...p.validations].reverse().map((v) => (
            <li key={`${v.le}-${v.version}`}>
              <span className="fr-icon-checkbox-circle-line fr-icon--sm" aria-hidden="true" /> Validée {horodatage(v.le)}, confirmé par {qui(v.par)}.{" "}
              <button type="button" className="fr-link fr-text--sm" onClick={() => onVoir({ titre: "La version validée", version: v.version, sousTitre: `Validée ${horodatage(v.le)}, confirmé par ${qui(v.par)}.` })}>Lire</button>
            </li>
          ))}
        </ul>
      )}
      {erreur && <p className="fr-error-text">L'historique n'a pas pu être lu : {erreur}</p>}
      {!seances && !erreur && <p aria-busy="true">Lecture de l'historique…</p>}
      {seances && seances.length === 0 && <p className="etat-vide">Aucune modification depuis la création{p.creePar ? ` par ${qui(p.creePar)}` : ""}, {horodatage(p.creeLe)}.</p>}
      {seances && seances.length > 0 && (
        <ol className="seances">
          {seances.map((s) => {
            const j = jour(s.debut);
            const separateur = j !== jourPrecedent;
            jourPrecedent = j;
            return (
              <li key={`${s.debut}-${s.versionAvant}`}>
                {separateur && <p className="seances__jour">{j}</p>}
                <button type="button" className="seance" onClick={() => onVoir({ titre: `Le texte ${horodatage(s.fin)}`, version: s.versionApres, sousTitre: `À la fin de la séance de travail de ${noms(s.auteurs)}.` })}>
                  <span className="presents">{s.auteurs.slice(0, 3).map((a) => <Avatar key={a} nom={qui(a)} email={a} taille="sm" />)}</span>
                  <span className="seance__texte">
                    <strong>{noms(s.auteurs)}</strong>
                    <span className="texte-discret fr-text--xs">{heure(s.debut) === heure(s.fin) ? heure(s.debut) : `de ${heure(s.debut)} à ${heure(s.fin)}`}</span>
                  </span>
                  <span className="fr-icon-eye-line fr-icon--sm" aria-hidden="true" />
                </button>
              </li>
            );
          })}
          <li>
            <p className="seance seance--creation fr-text--sm texte-discret">Créée {horodatage(p.creeLe)}{p.creePar ? ` par ${qui(p.creePar)}` : ""}.</p>
          </li>
        </ol>
      )}
      </div>
    </PanneauLateral>
  );
}

/** Le texte d'une version, en lecture seule, avec de quoi y revenir. */
function FenetreVersion({ p, titre, sousTitre, version, peutRevenir, onRevenir, onFermer }: { p: Procedure; titre: string; sousTitre: string; version: number; peutRevenir: boolean; onRevenir: (doc: NoeudPM) => void; onFermer: () => void }) {
  const [doc, setDoc] = useState<NoeudPM | null>(null);
  const [confirmer, setConfirmer] = useState(false);
  useEffect(() => {
    void lireJournalComplet(p.id).then((j) => setDoc(rejouer(schemaProcedure(), j.initial, j.lignes, version).doc));
  }, [p.id, version]);
  return (
    <Fenetre titre={titre} onFermer={onFermer} large>
      <p className="fr-text--sm texte-discret">{sousTitre}</p>
      <div className="procedure__feuille procedure__feuille--lecture">{doc ? <LecteurProcedure doc={doc} /> : <p aria-busy="true">Reconstitution du texte…</p>}</div>
      {peutRevenir && doc && (
        <div className="fenetre__actions">
          {confirmer ? (
            <>
              <p className="fr-text--sm fenetre__question">Le texte actuel sera remplacé par celui-ci, pour tout le monde. Rien n'est perdu : le texte actuel restera dans l'historique.</p>
              <button type="button" className="fr-btn fr-btn--secondary" onClick={() => setConfirmer(false)}>Annuler</button>
              <button type="button" className="fr-btn" onClick={() => onRevenir(doc)}>Revenir à ce texte</button>
            </>
          ) : (
            <>
              <button type="button" className="fr-btn fr-btn--secondary" onClick={onFermer}>Fermer</button>
              <button type="button" className="fr-btn fr-btn--tertiary fr-icon-arrow-go-back-line fr-btn--icon-left" onClick={() => setConfirmer(true)}>Revenir à ce texte</button>
            </>
          )}
        </div>
      )}
    </Fenetre>
  );
}

function LecteurProcedure({ doc }: { doc: NoeudPM }) {
  const extensions = useMemo(() => extensionsProcedure({ image: ReactNodeViewRenderer(VueImage), enTete: ReactNodeViewRenderer(VueEnTete), signature: ReactNodeViewRenderer(VueSignature) }), []);
  const editor = useEditor({ extensions, content: doc.toJSON(), editable: false, editorProps: { attributes: { class: "procedure__texte", lang: "fr" } } }, [doc]);
  const reglages = reglagesDe(doc.attrs);
  const echelle = useEchelleEnTete(reglages);
  return (
    <div ref={echelle} className="procedure__editeur" style={styleFeuille(reglages)}>
      <EditorContent editor={editor} />
    </div>
  );
}
