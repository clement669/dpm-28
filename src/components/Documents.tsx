/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §DOCUMENTS-BLOC — Le bloc « Documents et liens » d'une fiche : liens, pièces jointes, glisser-déposer.
 */
import { DragEvent, FormEvent, useEffect, useRef, useState } from "react";
import { useMagasin } from "../donnees/magasin";
import { Dossier, Lien, PieceJointe } from "../donnees/modele";
import { actionHistorique } from "../donnees/actions";
import { transport } from "../donnees/transport";
import { nomAgent, trouverAgent } from "../lib/agents";
import { aujourdhui, dateCourte } from "../lib/dates";
import { celluleRetablie, genreFichier, genreLien, iconeFichier, tailleLisible, TAILLE_MAX } from "../lib/documents";
import { adresseValide, domaine } from "../lib/personnalisation";
import { BoutonAide } from "./Aide";
import { MessageErreur } from "./Erreur";
import { estImage, estPdf, FenetreDates, FenetreTableau } from "./Numerisation";
import { FenetreResume, resumable } from "../poste/FenetreResume";
import { CopiePiece } from "../poste/copies";
import { estLiee, LiaisonPiece, lierUnFichier } from "../poste/liaisons";
import { Depot, LIMITE_FICHIERS, lireDepot } from "../technique/depot";
import { FenetreCourriel } from "./CourrielDepose";

/** Un courriel enregistré depuis Thunderbird (§COURRIEL-DEPOSE). */
const estCourriel = (f: File) => /\.eml$/i.test(f.name) || f.type === "message/rfc822";

type Element = { type: "lien"; lien: Lien; quand: number } | { type: "piece"; piece: PieceJointe; quand: number };

interface EnCours {
  nom: string;
  erreur?: string;
  /** Version 0.20.1 : où en est la lecture du texte (PDF numérisé). */
  message?: string;
}

/** Au-delà, même un PDF numérisé ne se prépare pas sur le poste (mémoire du navigateur). */
const TAILLE_MAX_PREPARATION = 200 * 1024 * 1024;

/** 0.32.0 : les pièces déjà essayées pendant cette ouverture de l'outil (on n'insiste pas). */
const DEJA_ESSAYEES = new Set<number>();

/**
 * « Documents et liens » d'un dossier : liens vers Docs, Tchap, Grist ou d'autres sites, et
 * pièces jointes (rangées dans le document Grist). Un fichier se dépose aussi par glisser-déposer.
 */
export function Documents({ dossier: d, modifiable }: { dossier: Dossier; modifiable: boolean }) {
  const m = useMagasin();
  const jour = aujourdhui();
  const taches = m.taches.filter((t) => t.dossier === d.id).sort((a, b) => a.ordre - b.ordre);
  const elements: Element[] = [
    ...m.liens.filter((l) => l.dossier === d.id).map((lien) => ({ type: "lien" as const, lien, quand: lien.creeLe ?? 0 })),
    ...m.piecesJointes.filter((p) => p.dossier === d.id).map((piece) => ({ type: "piece" as const, piece, quand: piece.ajouteLe ?? 0 })),
  ].sort((a, b) => a.quand - b.quand);
  const [ajoutLien, setAjoutLien] = useState(false);
  const [envois, setEnvois] = useState<EnCours[]>([]);
  const [survol, setSurvol] = useState(false);
  const [aRetirer, setARetirer] = useState<string | null>(null);
  const [erreur, setErreur] = useState<unknown>(null);
  const [ouverture, setOuverture] = useState<number | null>(null);
  const [fenetre, setFenetre] = useState<{ quoi: "tableau" | "dates" | "resume"; piece: PieceJointe } | null>(null);
  const [relecture, setRelecture] = useState<{ id: number; message: string } | null>(null);
  const [impression, setImpression] = useState<{ id: number; message: string } | null>(null);
  const [depot, setDepot] = useState<Depot | null>(null);
  const [versionsOuvertes, setVersionsOuvertes] = useState<number | null>(null);
  const [courriels, setCourriels] = useState<File[]>([]);
  const champFichier = useRef<HTMLInputElement>(null);
  const editable = modifiable && !m.enTantQue;

  const personnes = (tache: number) => {
    const t = m.taches.find((x) => x.id === tache);
    return [d.responsable, ...d.contributeurs, ...(t ? [t.responsable, ...t.contributeurs] : [])];
  };
  const tracer = async (table: string, ligne: number, champ: "création" | "suppression" | "nouvelle version", titre: string, tache: number, texte: string) => {
    const quand = Math.floor(Date.now() / 1000);
    await m.ecrireAvecSignal([actionHistorique(table, ligne, champ, champ === "suppression" ? titre : "", champ === "suppression" ? "" : titre, quand, d.id)]);
    await m.notifier([{ destinataires: personnes(tache), type: "modification", titre: d.titre, texte, dossier: d.id }]);
  };

  const envoyer = async (tous: File[], tels = false) => {
    // 0.54.0 : un courriel s'ouvre d'abord dans « Déposer un courriel » (§COURRIEL-DEPOSE).
    const fichiers = tels ? tous : tous.filter((f) => !estCourriel(f));
    if (!tels && fichiers.length < tous.length) setCourriels((avant) => [...avant, ...tous.filter(estCourriel)]);
    if (!fichiers.length) return;
    setEnvois(fichiers.map((f) => ({ nom: f.name })));
    for (const [i, f] of fichiers.entries()) {
      const marquer = (erreur?: string) => setEnvois((avant) => avant.map((e, k) => (k === i ? { ...e, erreur } : e)));
      const annoncer = (message: string) => setEnvois((avant) => avant.map((e, k) => (k === i ? { ...e, message } : e)));
      if (f.size > (/\.pdf$/i.test(f.name) ? TAILLE_MAX_PREPARATION : TAILLE_MAX)) {
        marquer(`trop lourd (${tailleLisible(f.size)}, ${tailleLisible(TAILLE_MAX)} au plus)`);
        continue;
      }
      try {
        // §DOCUMENTS-PREPARER — Un PDF numérisé devient cherchable et léger avant l'envoi (§NUMERISATION-PREPARER).
        const { preparerFichier } = await import("../technique/numerisation");
        const p = await preparerFichier(f, (message) => annoncer(message));
        if (p.fichier.size > TAILLE_MAX) {
          marquer(`trop lourd (${tailleLisible(p.fichier.size)}, ${tailleLisible(TAILLE_MAX)} au plus)`);
          continue;
        }
        annoncer("Envoi en cours…");
        const id = await transport.envoyerFichier(p.fichier);
        const quand = Math.floor(Date.now() / 1000);
        const r = await m.ecrireAvecSignal([
          ["AddRecord", "PiecesJointes", null, { Dossier: d.id, Fichier: ["L", id], Nom: f.name, Taille: p.fichier.size, TypeMime: p.fichier.type || f.type, AjouteLe: quand, Texte: p.texte.slice(0, 100000), Traitement: p.traitement }],
        ]);
        await tracer("PiecesJointes", Number(r[0]), "création", f.name, 0, `${nomAgent(m.moi)} a joint « ${f.name} » au dossier « ${d.titre} ».`);
        setEnvois((avant) => avant.map((e, k) => (k === i ? { ...e, erreur: "" } : e)));
      } catch (x) {
        marquer(x instanceof Error ? x.message : "l'envoi n'a pas abouti");
      }
    }
    // Les fichiers envoyés disparaissent de la liste d'attente ; les erreurs restent affichées.
    setEnvois((avant) => avant.filter((e) => e.erreur));
  };

  const ouvrir = async (p: PieceJointe, version?: { fichier: number; rang: number }) => {
    if (!p.fichier) return;
    setOuverture(p.id);
    try {
      const blob = await transport.lireFichier(version?.fichier ?? p.fichier);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      const nom = p.nom || "piece-jointe";
      // Une version précédente : « Note (version précédente 2).docx ».
      a.download = version ? nom.replace(/(\.[^.]+)?$/, (ext) => ` (version précédente ${version.rang})${ext}`) : nom;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (x) {
      setErreur(x);
    } finally {
      setOuverture(null);
    }
  };

  /** Un PDF joint avant la version 0.20.1 : on le relit, et on le remplace par sa version cherchable. */
  const rendreCherchable = async (p: PieceJointe, auto = false) => {
    setRelecture({ id: p.id, message: "Ouverture…" });
    try {
      const blob = await transport.lireFichier(p.fichier);
      const { preparerFichier } = await import("../technique/numerisation");
      const r = await preparerFichier(new File([blob], p.nom, { type: "application/pdf" }), (message) => setRelecture({ id: p.id, message }));
      const valeurs: Record<string, unknown> = { Texte: r.texte.slice(0, 100000), Traitement: r.traitement || "Texte lu" };
      if (r.fichier.size !== blob.size) {
        const id = await transport.envoyerFichier(r.fichier);
        Object.assign(valeurs, { Fichier: ["L", id], Taille: r.fichier.size });
      }
      await m.ecrireAvecSignal([["UpdateRecord", "PiecesJointes", p.id, valeurs]]);
    } catch (e) {
      if (auto) console.warn("Lecture automatique du texte impossible :", e);
      else setErreur(e);
    } finally {
      setRelecture(null);
    }
  };

  /**
   * §DOCUMENTS-TEXTE-AUTO — Version 0.32.0 : un PDF joint sans texte (avant la 0.20.1, ou dont la
   * lecture avait échoué) est relu de lui-même, en arrière-plan, un à la fois, quand on ouvre le
   * dossier : il devient cherchable sans que personne ait à cliquer.
   */
  const piecesSansTexte = elements.flatMap((x) => (x.type === "piece" && estPdf(x.piece) && x.piece.fichier > 0 && !x.piece.texte && !x.piece.traitement && !DEJA_ESSAYEES.has(x.piece.id) ? [x.piece] : []));
  const prochaine = piecesSansTexte[0];
  useEffect(() => {
    if (!editable || m.provisoire || relecture || envois.length || !prochaine) return;
    DEJA_ESSAYEES.add(prochaine.id);
    void rendreCherchable(prochaine, true);
  }, [prochaine?.id, editable, m.provisoire, relecture, envois.length]); // eslint-disable-line react-hooks/exhaustive-deps

  const retirer = async (x: Element) => {
    setARetirer(null);
    try {
      if (x.type === "lien") {
        await m.ecrireAvecSignal([["RemoveRecord", "Liens", x.lien.id]]);
        await tracer("Liens", x.lien.id, "suppression", x.lien.titre, x.lien.tache, `${nomAgent(m.moi)} a retiré le lien « ${x.lien.titre} » du dossier « ${d.titre} ».`);
      } else {
        await m.ecrireAvecSignal([["RemoveRecord", "PiecesJointes", x.piece.id]]);
        await tracer("PiecesJointes", x.piece.id, "suppression", x.piece.nom, x.piece.tache, `${nomAgent(m.moi)} a retiré « ${x.piece.nom} » du dossier « ${d.titre} ».`);
      }
    } catch (e) {
      setErreur(e);
    }
  };

  const deposer = (e: DragEvent) => {
    e.preventDefault();
    setSurvol(false);
    if (!editable) return;
    // §DOCUMENTS-DEPOT-DOSSIER — 0.46.0 : un dossier déposé se parcourt, puis on demande avant de tout joindre.
    void lireDepot(e.dataTransfer).then(
      (r) => (r.dossiers.length ? setDepot(r) : void envoyer(r.fichiers)),
      () => void envoyer([...e.dataTransfer.files]),
    );
  };

  /** §DOCUMENTS-IMPRIMER — 0.46.0 : l'aperçu avant impression d'un PDF ou d'une image, sans téléchargement. */
  const imprimer = async (p: PieceJointe) => {
    setImpression({ id: p.id, message: "Préparation de l'impression…" });
    try {
      const { imprimerPiece } = await import("../technique/impressionPiece");
      await imprimerPiece(await transport.lireFichier(p.fichier), p.nom, (message) => setImpression({ id: p.id, message }));
    } catch (x) {
      setErreur(x);
    } finally {
      setImpression(null);
    }
  };

  /** §PIECES-VERSIONS-RETABLIR — 0.47.0 : une version précédente repasse en tête (la courante est gardée). */
  const retablir = async (p: PieceJointe, fichier: number, rang: number) => {
    try {
      await m.ecrireAvecSignal([["UpdateRecord", "PiecesJointes", p.id, { Fichier: celluleRetablie(fichier, p) }]]);
      await tracer("PiecesJointes", p.id, "nouvelle version", `${p.nom} (version précédente ${rang} rétablie)`, p.tache, `${nomAgent(m.moi)} a rétabli une version précédente de « ${p.nom} » dans le dossier « ${d.titre} ».`);
      setVersionsOuvertes(null);
    } catch (x) {
      setErreur(x);
    }
  };

  /** Lot E du logiciel : « Lier un fichier de mon poste » (§POSTE-LIAISONS-LIER). */
  const lier = async () => {
    try {
      const lie = await lierUnFichier(d, m);
      if (lie) await tracer("PiecesJointes", lie.id, "création", lie.nom, 0, `${nomAgent(m.moi)} a joint « ${lie.nom} » au dossier « ${d.titre} ».`);
    } catch (x) {
      setErreur(x);
    }
  };

  /** Lot D du logiciel : une version modifiée dans Word, renvoyée (§POSTE-COPIES). */
  const versionEnvoyee = (p: PieceJointe, aCote: boolean) =>
    tracer("PiecesJointes", p.id, aCote ? "création" : "nouvelle version", p.nom, p.tache, aCote ? `${nomAgent(m.moi)} a joint sa version de « ${p.nom} » au dossier « ${d.titre} ».` : `${nomAgent(m.moi)} a mis à jour « ${p.nom} » dans le dossier « ${d.titre} ».`);

  return (
    <section
      className={`bloc documents ${survol ? "documents--survol" : ""}`}
      data-visite="documents"
      onDragOver={(e) => {
        if (!editable || ![...e.dataTransfer.types].includes("Files")) return;
        e.preventDefault();
        setSurvol(true);
      }}
      onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget as Node) && setSurvol(false)}
      onDrop={deposer}
    >
      <div className="bloc__entete">
        <h2 className="bloc__titre"><span className="fr-icon-attachment-line" aria-hidden="true" /> Documents et liens <BoutonAide cible="fiche#documents" /></h2>
        {editable && (
          <span className="documents__boutons">
            <button type="button" className="fr-btn fr-btn--tertiary fr-btn--sm fr-icon-links-line fr-btn--icon-left" onClick={() => setAjoutLien(!ajoutLien)} aria-expanded={ajoutLien}>
              Ajouter un lien
            </button>
            <button type="button" className="fr-btn fr-btn--tertiary fr-btn--sm fr-icon-file-add-line fr-btn--icon-left" onClick={() => champFichier.current?.click()}>
              Joindre un fichier
            </button>
            {__POSTE__ && (
              <button type="button" className="fr-btn fr-btn--tertiary fr-btn--sm fr-icon-links-line fr-btn--icon-left" title="Joindre un fichier de votre poste et envoyer de lui-même chaque enregistrement" onClick={() => void lier()}>
                Lier un fichier du poste
              </button>
            )}
            <input ref={champFichier} type="file" multiple className="fr-sr-only" tabIndex={-1} aria-hidden="true" onChange={(e) => { void envoyer([...(e.target.files ?? [])]); e.target.value = ""; }} />
          </span>
        )}
      </div>
      {erreur !== null && <MessageErreur erreur={erreur} onFermer={() => setErreur(null)} />}
      {depot && (
        <div className="documents__confirmation fr-alert fr-alert--info fr-alert--sm" role="alert">
          <p>
            {depot.fichiers.length
              ? <>Joindre {depot.fichiers.length > 1 ? `les ${depot.fichiers.length} fichiers` : "le fichier"} {depot.dossiers.length > 1 ? `des dossiers « ${depot.dossiers.join(" », « ")} »` : `du dossier « ${depot.dossiers[0]} »`} ({tailleLisible(depot.fichiers.reduce((t, f) => t + f.size, 0))}), sous-dossiers compris ?{depot.tronque && ` Seuls les ${LIMITE_FICHIERS} premiers seront pris.`}</>
              : `Le dossier « ${depot.dossiers[0]} » ne contient aucun fichier à joindre.`}
          </p>
          <span className="documents__confirmation-boutons">
            {depot.fichiers.length > 0 && <button type="button" className="fr-btn fr-btn--sm fr-icon-attachment-line fr-btn--icon-left" onClick={() => { const f = depot.fichiers; setDepot(null); void envoyer(f); }}>Tout joindre</button>}
            <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline" onClick={() => setDepot(null)}>{depot.fichiers.length ? "Annuler" : "Fermer"}</button>
          </span>
        </div>
      )}
      {ajoutLien && <FormulaireLien dossier={d} taches={taches} onFermer={() => setAjoutLien(false)} onAjoute={(l, tache) => tracer("Liens", l.id, "création", l.titre, tache, `${nomAgent(m.moi)} a ajouté le lien « ${l.titre} » au dossier « ${d.titre} ».`)} />}

      {elements.length === 0 && !envois.length ? (
        <p className="etat-vide">
          {editable ? "Aucun document pour l'instant. Ajoutez un lien vers un document Docs ou un salon Tchap, ou déposez un fichier ici." : "Aucun document pour l'instant."}
        </p>
      ) : (
        <ul className="documents__liste">
          {elements.map((x) => {
            const cle = x.type === "lien" ? `l${x.lien.id}` : `p${x.piece.id}`;
            const tache = m.taches.find((t) => t.id === (x.type === "lien" ? x.lien.tache : x.piece.tache));
            const auteur = nomAgent(trouverAgent(m.agents, x.type === "lien" ? x.lien.creePar : x.piece.ajoutePar));
            const meta = [
              x.type === "lien" ? genreLien(x.lien.adresse).nom : `${genreFichier(x.piece.nom)} · ${tailleLisible(x.piece.taille)}`,
              x.type === "piece" && impression?.id === x.piece.id ? impression.message : x.type === "piece" && relecture?.id === x.piece.id ? relecture.message : x.type === "piece" ? x.piece.traitement : "",
              tache ? `tâche « ${tache.titre} »` : "",
              [auteur, x.quand ? `le ${dateCourte(Math.floor(x.quand / 86400) * 86400, jour)}` : ""].filter(Boolean).join(" "),
            ].filter(Boolean).join(" · ");
            return (
              <li key={cle} className="document">
                <span className={`document__icone ${x.type === "lien" ? genreLien(x.lien.adresse).icone : iconeFichier(x.piece.nom, x.piece.typeMime)}`} aria-hidden="true" />
                <span className="document__texte">
                  {x.type === "lien" ? (
                    <a className="document__titre" href={x.lien.adresse} target="_blank" rel="noopener noreferrer" title={x.lien.adresse}>{x.lien.titre || domaine(x.lien.adresse)}</a>
                  ) : (
                    <button type="button" className="document__titre lien-bouton" onClick={() => void ouvrir(x.piece)} disabled={ouverture === x.piece.id} title="Télécharger">
                      {x.piece.nom}{ouverture === x.piece.id ? " (ouverture…)" : ""}
                    </button>
                  )}
                  <span className="document__meta">
                    {meta}
                    {x.type === "piece" && x.piece.versions.length > 0 && (
                      <>
                        {" · "}
                        <button type="button" className="lien-bouton document__versions" aria-expanded={versionsOuvertes === x.piece.id} onClick={() => setVersionsOuvertes(versionsOuvertes === x.piece.id ? null : x.piece.id)}>
                          {x.piece.versions.length > 1 ? `${x.piece.versions.length} versions précédentes` : "1 version précédente"}
                        </button>
                      </>
                    )}
                  </span>
                </span>
                {x.type === "piece" && (estPdf(x.piece) || estImage(x.piece)) && x.piece.fichier > 0 && (
                  <span className="document__outils">
                    {/* §DOCUMENTS-ALBERT — Dans le logiciel pour Windows seulement : le résumé par Albert. */}
                    {__POSTE__ && resumable(x.piece) && (
                      <button type="button" className="bouton-icone fr-icon-sparkling-2-line" aria-label={`Résumer « ${x.piece.nom} » avec Albert`} title="Résumer avec Albert" onClick={() => setFenetre({ quoi: "resume", piece: x.piece })} />
                    )}
                    {editable && estPdf(x.piece) && !x.piece.texte && !x.piece.traitement && relecture?.id !== x.piece.id && (
                      <button type="button" className="bouton-icone fr-icon-scan-line" aria-label={`Rendre le texte de « ${x.piece.nom} » cherchable`} title="Rendre le texte cherchable (et alléger le fichier s'il est numérisé)" onClick={() => void rendreCherchable(x.piece)} />
                    )}
                    <button type="button" className="bouton-icone fr-icon-printer-line" aria-label={`Imprimer « ${x.piece.nom} »`} title="Imprimer" disabled={impression !== null} onClick={() => void imprimer(x.piece)} />
                    <button type="button" className="bouton-icone fr-icon-table-line" aria-label={`Extraire un tableau de « ${x.piece.nom} »`} title="Extraire un tableau (vers Excel)" onClick={() => setFenetre({ quoi: "tableau", piece: x.piece })} />
                    {editable && (
                      <button type="button" className="bouton-icone fr-icon-calendar-event-line" aria-label={`Placer les dates de « ${x.piece.nom} » en jalons`} title="Placer les dates du document en jalons" onClick={() => setFenetre({ quoi: "dates", piece: x.piece })} />
                    )}
                  </span>
                )}
                {/* §DOCUMENTS-MODIFIER-POSTE — Lot D du logiciel pour Windows : modifier dans Word ou Excel, renvoyer. */}
                {__POSTE__ && editable && x.type === "piece" && !estLiee(x.piece.id) && <CopiePiece piece={x.piece} dossier={d} onEnvoye={versionEnvoyee} onErreur={setErreur} />}
                {__POSTE__ && x.type === "piece" && <LiaisonPiece piece={x.piece} onErreur={setErreur} />}
                {/* §PIECES-VERSIONS-LISTE — 0.47.0 : les versions précédentes, à télécharger ou à rétablir. */}
                {x.type === "piece" && versionsOuvertes === x.piece.id && (
                  <ul className="document__liste-versions">
                    {x.piece.versions.map((v, i) => (
                      <li key={v}>
                        <span>Version précédente {i + 1}{i === 0 ? " (la plus récente)" : ""}</span>
                        <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline fr-icon-download-line fr-btn--icon-left" onClick={() => void ouvrir(x.piece, { fichier: v, rang: i + 1 })}>Télécharger</button>
                        {editable && <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline fr-icon-arrow-go-back-line fr-btn--icon-left" onClick={() => void retablir(x.piece, v, i + 1)}>Rétablir</button>}
                      </li>
                    ))}
                  </ul>
                )}
                {editable &&
                  (aRetirer === cle ? (
                    <span className="document__confirmation">
                      <button type="button" className="fr-btn fr-btn--sm bouton-danger" onClick={() => void retirer(x)}>Retirer</button>
                      <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline" onClick={() => setARetirer(null)}>Garder</button>
                    </span>
                  ) : (
                    <button type="button" className="bouton-icone fr-icon-delete-bin-line" aria-label={`Retirer « ${x.type === "lien" ? x.lien.titre : x.piece.nom} »`} title="Retirer" onClick={() => setARetirer(cle)} />
                  ))}
              </li>
            );
          })}
          {envois.map((e) => (
            <li key={e.nom} className={`document document--envoi ${e.erreur ? "document--erreur" : ""}`}>
              <span className={`document__icone ${e.erreur ? "fr-icon-warning-line" : "fr-icon-upload-line"}`} aria-hidden="true" />
              <span className="document__texte">
                <span className="document__titre">{e.nom}</span>
                <span className="document__meta">{e.erreur ? `Non envoyé : ${e.erreur}.` : e.message ?? "Envoi en cours…"}</span>
              </span>
              {e.erreur && <button type="button" className="bouton-icone fr-icon-close-line" aria-label="Fermer" title="Fermer" onClick={() => setEnvois((avant) => avant.filter((x) => x !== e))} />}
            </li>
          ))}
        </ul>
      )}
      {survol && <div className="documents__depot" aria-hidden="true"><span className="fr-icon-upload-line" /> Déposez les fichiers (ou un dossier entier) pour les joindre au dossier</div>}
      {courriels.length > 0 && <FenetreCourriel key={`${courriels[0].name}-${courriels.length}`} fichier={courriels[0]} dossier={d} onDeposer={(f) => envoyer(f, true)} onFermer={() => setCourriels((avant) => avant.slice(1))} />}
      {fenetre?.quoi === "tableau" && <FenetreTableau piece={fenetre.piece} onFermer={() => setFenetre(null)} />}
      {fenetre?.quoi === "dates" && <FenetreDates piece={fenetre.piece} dossier={d} onFermer={() => setFenetre(null)} />}
      {__POSTE__ && fenetre?.quoi === "resume" && (
        <FenetreResume piece={fenetre.piece} onFermer={() => setFenetre(null)} onDates={editable ? () => setFenetre({ quoi: "dates", piece: fenetre.piece }) : undefined} />
      )}
    </section>
  );
}

/** Ajout d'un lien : adresse (vérifiée), titre facultatif, tâche concernée facultative. */
function FormulaireLien({ dossier: d, taches, onFermer, onAjoute }: { dossier: Dossier; taches: { id: number; titre: string }[]; onFermer: () => void; onAjoute: (l: Lien, tache: number) => Promise<void> }) {
  const m = useMagasin();
  const [adresse, setAdresse] = useState("");
  const [titre, setTitre] = useState("");
  const [tache, setTache] = useState(0);
  const [erreur, setErreur] = useState("");
  const valide = adresseValide(adresse);
  const genre = valide && !valide.startsWith("#/") ? genreLien(valide) : null;

  const ajouter = async (e: FormEvent) => {
    e.preventDefault();
    if (!valide || valide.startsWith("#/")) return setErreur("Cette adresse ne ressemble pas à celle d'un site (par exemple : https://docs.numerique.gouv.fr/docs/…).");
    const t = titre.trim() || genre?.titre || domaine(valide);
    try {
      const quand = Math.floor(Date.now() / 1000);
      const r = await m.ecrireAvecSignal([["AddRecord", "Liens", null, { Dossier: d.id, Tache: tache || null, Titre: t, Adresse: valide, CreeLe: quand }]]);
      await onAjoute({ id: Number(r[0]), dossier: d.id, tache, titre: t, adresse: valide, creePar: "", creeLe: quand }, tache);
      onFermer();
    } catch (x) {
      setErreur(x instanceof Error ? x.message : "L'enregistrement n'a pas abouti.");
    }
  };

  return (
    <form className="formulaire-lien" onSubmit={(e) => void ajouter(e)} noValidate>
      <div className="fr-input-group">
        <label className="fr-label" htmlFor="lien-adresse">Adresse<span className="fr-hint-text">Copiez-la depuis la barre d'adresse : document Docs, salon Tchap, tableau Grist, page web…</span></label>
        <input id="lien-adresse" className="fr-input" type="url" inputMode="url" autoComplete="off" value={adresse} onChange={(e) => { setAdresse(e.target.value); setErreur(""); }} />
        {genre && <p className="fr-text--xs texte-discret fr-mt-1v fr-mb-0"><span className={`${genre.icone} fr-icon--xs`} aria-hidden="true" /> {genre.nom}</p>}
      </div>
      <div className="champs-ligne">
        <div className="fr-input-group">
          <label className="fr-label" htmlFor="lien-titre">Titre <span className="fr-hint-text">facultatif</span></label>
          <input id="lien-titre" className="fr-input" maxLength={100} value={titre} placeholder="Note au DASEN (brouillon)" onChange={(e) => setTitre(e.target.value)} />
        </div>
        {taches.length > 0 && (
          <div className="fr-select-group">
            <label className="fr-label" htmlFor="lien-tache">Concerne</label>
            <select id="lien-tache" className="fr-select" value={tache} onChange={(e) => setTache(Number(e.target.value))}>
              <option value={0}>Le dossier</option>
              {taches.map((t) => <option key={t.id} value={t.id}>Tâche : {t.titre}</option>)}
            </select>
          </div>
        )}
      </div>
      {erreur && <p className="fr-error-text fr-mt-0" role="alert">{erreur}</p>}
      <ul className="fr-btns-group fr-btns-group--inline-sm fr-btns-group--right">
        <li><button type="button" className="fr-btn fr-btn--secondary fr-btn--sm" onClick={onFermer}>Annuler</button></li>
        <li><button type="submit" className="fr-btn fr-btn--sm" disabled={!adresse.trim()}>Ajouter le lien</button></li>
      </ul>
    </form>
  );
}
