/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §CAMPAGNES-BLOC — Version 0.91.0 : le bloc « Campagnes » de la fiche d'un dossier (§CAMPAGNES).
 *
 * Pour chaque campagne : où l'on en est (« 38 / 50 réponses »), la liste de ceux qui n'ont pas
 * encore répondu en tête, une case à cocher par réponse reçue, une zone où déposer les réponses
 * arrivées (fichiers ou courriels .eml, reconnus par l'UAI, le nom, la commune ou l'expéditeur), et
 * le bouton « Relancer les 12 qui n'ont pas répondu » : un message personnalisé par destinataire,
 * à relire, puis préparé en brouillons pour Thunderbird. L'agent envoie lui-même ; rien ne part seul.
 */
import { DragEvent, useMemo, useRef, useState } from "react";
import { zipSync } from "fflate";
import { useMagasin } from "../donnees/magasin";
import { Dossier } from "../donnees/modele";
import { transport } from "../donnees/transport";
import { useFichesAnnuaire } from "../ecrans/Annuaire";
import type { Fiche } from "../lib/annuaire";
import {
  avancementDe,
  Campagne,
  CanalEnvoi,
  etatDe,
  EtatReponse,
  IndicesReponse,
  LIBELLES_ETAT,
  MessageSortant,
  messagesRelance,
  ModeleRelance,
  modeleRelance,
  nouveauxDestinataires,
  reconnaitre,
  ReponseCampagne,
  reponsesDe,
  resumeAvancement,
  texteRelances,
  trierReponses,
  valeursReception,
  valeursRelance,
} from "../lib/campagnes";
import { lireCourriel } from "../lib/courrielLu";
import { aujourdhui, dateCourte } from "../lib/dates";
import { TAILLE_MAX, tailleLisible } from "../lib/documents";
import { fichierEml, nomDeFichier } from "../lib/eml";
import { CLE_PAPIER, lirePapier } from "../lib/papierEnTete";
import { composerDestinataires, destinatairesIndividuels, FILTRES_VIDES, OptionsFusion } from "../lib/publipostage";
import { citationsDe } from "../lib/voisins";
import { BoutonAide } from "./Aide";
import { auteurDe } from "./AuteurDocument";
import { BadgeEcheance } from "./Badges";
import { ChampDate } from "./ChampDate";
import { EtapeDestinataires, SelectionDestinataires, useZonesAnnuaire } from "./ChoixDestinataires";
import { EnvoiParBoite } from "../poste/mail/EnvoiParBoite";
import { useMail } from "../poste/mail/magasin";
import { telechargerFichier } from "./EnvoiCourriels";
import { MessageErreur } from "./Erreur";
import { Fenetre } from "./Fenetre";

const maintenant = () => Math.floor(Date.now() / 1000);
const pluriel = (n: number, un: string, plusieurs: string) => `${n} ${n > 1 ? plusieurs : un}`;

/**
 * §CAMPAGNES-CANAL-EML — Le canal du navigateur : un brouillon .eml par destinataire (§COURRIEL-EML),
 * dans un zip s'il y en a plusieurs. Thunderbird : « Modifier en tant que nouveau message ». Dans le
 * logiciel, la boîte mail envoie elle-même et note chaque relance dès qu'elle part (§MAIL-SERIE-ECRAN).
 */
export const canalBrouillonsEml = (titre: string): CanalEnvoi => ({
  nom: "brouillons pour Thunderbird",
  async envoyer(messages: MessageSortant[]) {
    if (!messages.length) return [];
    const fichier = (x: MessageSortant) => fichierEml({ a: x.a, objet: x.objet, corps: x.corps });
    if (messages.length === 1) {
      telechargerFichier(fichier(messages[0]), `${nomDeFichier(`Relance - ${messages[0].nom}`)}.eml`, "message/rfc822");
    } else {
      const fichiers: Record<string, Uint8Array> = {};
      messages.forEach((x, i) => {
        const nom = `${nomDeFichier(`Relance - ${x.nom}`)}.eml`;
        fichiers[fichiers[nom] ? nom.replace(/\.eml$/, ` (${i + 1}).eml`) : nom] = fichier(x);
      });
      telechargerFichier(zipSync(fichiers, { level: 0 }), `${nomDeFichier(`Relances - ${titre}`)} (${messages.length}).zip`, "application/zip");
    }
    return messages.map((x) => x.reponse);
  },
});

export function BlocCampagnes({ dossier: d, modifiable }: { dossier: Dossier; modifiable: boolean }) {
  const m = useMagasin();
  const campagnes = (m.campagnes ?? []).filter((c) => c.dossier === d.id).sort((a, b) => Number(a.close) - Number(b.close) || (b.creeLe ?? 0) - (a.creeLe ?? 0));
  const reponses = m.reponsesCampagnes ?? [];
  const fiches = useFichesAnnuaire();
  const parCle = useMemo(() => new Map(fiches.map((f) => [f.cle, f])), [fiches]);
  const [creation, setCreation] = useState(false);
  const editable = modifiable && !m.enTantQue;
  if (!campagnes.length && !editable) return null;

  return (
    <section className="bloc campagnes" data-visite="campagnes">
      <div className="bloc__entete">
        <h2 className="bloc__titre">
          <span className="fr-icon-send-plane-line" aria-hidden="true" /> Campagnes <BoutonAide cible="campagnes" />
        </h2>
        {editable && campagnes.length > 0 && (
          <button type="button" className="fr-btn fr-btn--tertiary fr-btn--sm fr-icon-add-line fr-btn--icon-left" onClick={() => setCreation(true)}>
            Nouvelle campagne
          </button>
        )}
      </div>
      {campagnes.length === 0 ? (
        <div className="campagnes__vide">
          <p className="fr-mb-1w">
            Vous écrivez à plusieurs écoles ou mairies et attendez leur réponse ? Une campagne vous montre qui a répondu, et relance les autres en un geste.
          </p>
          <button type="button" className="fr-btn fr-btn--secondary fr-btn--sm fr-icon-add-line fr-btn--icon-left" onClick={() => setCreation(true)}>
            Lancer une campagne
          </button>
        </div>
      ) : (
        <ul className="campagnes__liste">
          {campagnes.map((c) => (
            <li key={c.id}>
              <CarteCampagne campagne={c} reponses={reponsesDe(c, reponses)} dossier={d} editable={editable} fiches={fiches} parCle={parCle} ouverteParDefaut={campagnes.length === 1 && !c.close} />
            </li>
          ))}
        </ul>
      )}
      {creation && <FenetreCampagne dossier={d} fiches={fiches} onFermer={() => setCreation(false)} />}
    </section>
  );
}

/** La jauge en trois couleurs : répondu, relancé, pas encore. */
function JaugeCampagne({ reponses }: { reponses: ReponseCampagne[] }) {
  const a = avancementDe(reponses);
  if (!a.total) return null;
  const part = (n: number) => `${(100 * n) / a.total}%`;
  return (
    <div className="campagne__jauge" role="img" aria-label={`${a.recues} réponses sur ${a.total}, ${a.relancees} relancés sans réponse, ${a.attendues} pas encore relancés`}>
      <span className="campagne__jauge-recues" style={{ width: part(a.recues) }} />
      <span className="campagne__jauge-relancees" style={{ width: part(a.relancees) }} />
    </div>
  );
}

type Filtre = "tous" | EtatReponse;

/** Un fichier déposé que l'outil n'a pas su rattacher : on demande à qui il revient. */
interface ARattacher {
  fichier: File;
  indices: IndicesReponse;
}

function CarteCampagne({ campagne: c, reponses, dossier: d, editable, fiches, parCle, ouverteParDefaut }: { campagne: Campagne; reponses: ReponseCampagne[]; dossier: Dossier; editable: boolean; fiches: Fiche[]; parCle: Map<string, Fiche>; ouverteParDefaut: boolean }) {
  const m = useMagasin();
  const jour = aujourdhui();
  const a = avancementDe(reponses);
  const [ouverte, setOuverte] = useState(ouverteParDefaut);
  const [filtre, setFiltre] = useState<Filtre>("tous");
  const [relance, setRelance] = useState(false);
  const [ajout, setAjout] = useState(false);
  const [survol, setSurvol] = useState(false);
  const [message, setMessage] = useState("");
  const [erreur, setErreur] = useState<unknown>(null);
  const [enCours, setEnCours] = useState("");
  const [aRattacher, setARattacher] = useState<ARattacher[]>([]);
  const [suppression, setSuppression] = useState(false);
  const champFichier = useRef<HTMLInputElement>(null);
  const sansReponse = reponses.filter((r) => !r.recueLe);
  const triees = useMemo(() => trierReponses(reponses, parCle), [reponses, parCle]);
  const visibles = filtre === "tous" ? triees : triees.filter((r) => etatDe(r) === filtre);
  const actif = editable && !c.close;

  const ecrire = (actions: unknown[][]) => m.ecrireAvecSignal(actions).catch((x) => setErreur(x));

  const basculerRecue = (r: ReponseCampagne) => void ecrire([["UpdateRecord", "ReponsesCampagnes", r.id, valeursReception(!r.recueLe, "à la main", maintenant())]]);

  /** §CAMPAGNES-DEPOT — Une réponse arrivée : jointe au dossier, puis la ligne passe à « reçue ». */
  const enregistrer = async (f: File, r: ReponseCampagne, source: string, raison = "") => {
    if (f.size > TAILLE_MAX) throw new Error(`« ${f.name} » est trop lourd (${tailleLisible(f.size)}, ${tailleLisible(TAILLE_MAX)} au plus).`);
    const id = await transport.envoyerFichier(f);
    const quand = maintenant();
    const [piece] = await m.ecrireAvecSignal([["AddRecord", "PiecesJointes", null, { Dossier: d.id, Fichier: ["L", id], Nom: f.name, Taille: f.size, TypeMime: f.type || (/\.eml$/i.test(f.name) ? "message/rfc822" : ""), AjouteLe: quand, Traitement: `Réponse à la campagne « ${c.titre} »` }]]);
    await m.ecrireAvecSignal([["UpdateRecord", "ReponsesCampagnes", r.id, valeursReception(true, source, quand, Number(piece))]]);
    return `${r.nom} : réponse enregistrée${raison ? ` (reconnue par ${raison})` : ""}.`;
  };

  const deposer = async (fichiers: File[]) => {
    if (!fichiers.length) return;
    setErreur(null);
    setMessage("");
    const faits: string[] = [];
    const restes: ARattacher[] = [];
    for (const [i, f] of fichiers.entries()) {
      setEnCours(fichiers.length > 1 ? `Réponse ${i + 1} sur ${fichiers.length}…` : "Enregistrement de la réponse…");
      try {
        let indices: IndicesReponse = { nomFichier: f.name };
        let source = "fichier";
        if (/\.eml$/i.test(f.name)) {
          const lu = lireCourriel(new Uint8Array(await f.arrayBuffer()));
          indices = { de: lu.de, objet: lu.objet, texte: lu.texte, nomFichier: [f.name, ...lu.pieces.map((p) => p.nom)].join(" ") };
          source = "courriel";
        }
        // On cherche d'abord parmi ceux qui n'ont pas encore répondu, puis parmi tous (une seconde version).
        const trouve = reconnaitre(indices, sansReponse, parCle) ?? reconnaitre(indices, reponses, parCle);
        if (trouve) faits.push(await enregistrer(f, trouve.reponse, source, trouve.raison));
        else restes.push({ fichier: f, indices });
      } catch (x) {
        setErreur(x);
      }
    }
    setEnCours("");
    setARattacher((avant) => [...avant, ...restes]);
    setMessage(faits.join(" "));
  };

  const rattacher = async (x: ARattacher, idReponse: number) => {
    const r = reponses.find((y) => y.id === idReponse);
    if (!r) return;
    setEnCours("Enregistrement de la réponse…");
    try {
      setMessage(await enregistrer(x.fichier, r, x.indices.de ? "courriel" : "fichier"));
      setARattacher((avant) => avant.filter((y) => y !== x));
    } catch (e) {
      setErreur(e);
    } finally {
      setEnCours("");
    }
  };

  const surDepot = (e: DragEvent) => {
    e.preventDefault();
    setSurvol(false);
    if (actif) void deposer([...e.dataTransfer.files]);
  };

  const telechargerPiece = async (r: ReponseCampagne) => {
    const p = m.piecesJointes.find((x) => x.id === r.piece);
    if (!p?.fichier) return;
    try {
      telechargerFichier(new Uint8Array(await (await transport.lireFichier(p.fichier)).arrayBuffer()), p.nom, p.typeMime || "application/octet-stream");
    } catch (x) {
      setErreur(x);
    }
  };

  const copierAdresses = async () => {
    const adresses = sansReponse.map((r) => parCle.get(r.cle)?.courriel ?? "").filter(Boolean);
    try {
      await navigator.clipboard.writeText(adresses.join("; "));
      setMessage(`${pluriel(adresses.length, "adresse copiée", "adresses copiées")} : collez-les en copie cachée (Cci) d'un message.`);
    } catch {
      setMessage("La copie n'a pas été autorisée par le navigateur.");
    }
  };

  const supprimer = () =>
    void ecrire([...reponses.map((r) => ["RemoveRecord", "ReponsesCampagnes", r.id]), ["RemoveRecord", "Campagnes", c.id]]);

  const titreId = `campagne-${c.id}`;
  return (
    <article
      className={`campagne${c.close ? " campagne--close" : ""}${survol ? " campagne--survol" : ""}`}
      aria-labelledby={titreId}
      onDragOver={(e) => {
        if (!actif || ![...e.dataTransfer.types].includes("Files")) return;
        e.preventDefault();
        setSurvol(true);
      }}
      onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget as Node) && setSurvol(false)}
      onDrop={surDepot}
    >
      <div className="campagne__tete">
        <button type="button" className="campagne__deplier" aria-expanded={ouverte} aria-controls={`${titreId}-corps`} onClick={() => setOuverte(!ouverte)}>
          <span className={`fr-icon-arrow-${ouverte ? "down" : "right"}-s-line fr-icon--sm`} aria-hidden="true" />
          <span id={titreId} className="campagne__titre">{c.titre}</span>
        </button>
        <span className="campagne__badges">
          {c.close ? <span className="badge badge--neutre">Close</span> : <BadgeEcheance echeance={c.echeance} clos={a.total > 0 && a.recues === a.total} jour={jour} court />}
          <span className={`campagne__compte${a.total && a.recues === a.total ? " campagne__compte--complet" : ""}`}>{resumeAvancement(a)}</span>
        </span>
      </div>
      <JaugeCampagne reponses={reponses} />
      {c.demande && <p className="campagne__demande fr-text--sm">{c.demande}</p>}

      {actif && sansReponse.length > 0 && (
        <div className="campagne__actions">
          <button type="button" className="fr-btn fr-btn--sm fr-icon-mail-line fr-btn--icon-left" onClick={() => setRelance(true)}>
            {sansReponse.length > 1 ? `Relancer les ${sansReponse.length} qui n'ont pas répondu` : `Relancer ${sansReponse[0].nom}`}
          </button>
          <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary fr-icon-upload-line fr-btn--icon-left" onClick={() => champFichier.current?.click()}>
            Déposer des réponses
          </button>
          <input ref={champFichier} type="file" multiple className="fr-sr-only" tabIndex={-1} aria-hidden="true" onChange={(e) => { void deposer([...(e.target.files ?? [])]); e.target.value = ""; }} />
        </div>
      )}
      {actif && a.total > 0 && a.recues === a.total && (
        <p className="texte-succes fr-text--sm campagne__complet">
          <span className="fr-icon-check-line fr-icon--sm" aria-hidden="true" /> Tout le monde a répondu. Vous pouvez clore la campagne.
        </p>
      )}

      {enCours && <p className="fr-text--sm campagne__etat" role="status">{enCours}</p>}
      {message && !enCours && <p className="fr-text--sm campagne__etat texte-succes" role="status">{message}</p>}
      {erreur !== null && <MessageErreur erreur={erreur} onFermer={() => setErreur(null)} />}
      {aRattacher.map((x, i) => (
        <RattacherFichier key={`${x.fichier.name}-${i}`} element={x} candidats={sansReponse.length ? sansReponse : reponses} occupe={Boolean(enCours)} onRattacher={(id) => void rattacher(x, id)} onIgnorer={() => setARattacher((avant) => avant.filter((y) => y !== x))} />
      ))}

      {ouverte && (
        <div id={`${titreId}-corps`} className="campagne__corps">
          {a.total > 0 && (
            <div className="filtres filtres--petits campagne__filtres" role="tablist" aria-label="Afficher">
              {(["tous", "attendue", "relancee", "recue"] as Filtre[]).map((f) => {
                const n = f === "tous" ? a.total : f === "recue" ? a.recues : f === "relancee" ? a.relancees : a.attendues;
                return (
                  <button key={f} type="button" role="tab" aria-selected={filtre === f} className="filtres__option" onClick={() => setFiltre(f)}>
                    {f === "tous" ? "Tous" : LIBELLES_ETAT[f]} <span className="campagne__nombre">{n}</span>
                  </button>
                );
              })}
            </div>
          )}
          {a.total === 0 ? (
            <p className="etat-vide">Cette campagne n'a pas encore de destinataires.</p>
          ) : visibles.length === 0 ? (
            <p className="etat-vide">{filtre === "recue" ? "Aucune réponse pour l'instant." : "Personne dans cette catégorie."}</p>
          ) : (
            <ul className="campagne__reponses">
              {visibles.map((r) => {
                const f = parCle.get(r.cle);
                const etat = etatDe(r);
                const piece = r.piece ? m.piecesJointes.find((p) => p.id === r.piece) : undefined;
                return (
                  <li key={r.id} className={`campagne__reponse campagne__reponse--${etat}`}>
                    <div className="fr-checkbox-group fr-checkbox-group--sm">
                      <input type="checkbox" id={`r-${r.id}`} checked={Boolean(r.recueLe)} disabled={!actif} onChange={() => basculerRecue(r)} />
                      <label className="fr-label" htmlFor={`r-${r.id}`}>
                        <span className="campagne__nom">{f?.nom ?? r.nom}</span>
                        <span className="fr-hint-text">
                          {[f?.commune, r.recueLe ? `répondu le ${dateCourte(Math.floor(r.recueLe / 86400) * 86400, jour)}${r.source && r.source !== "à la main" ? ` (${r.source})` : ""}` : "", texteRelances(r, jour), !f ? "plus dans l'annuaire" : !f.courriel ? "sans adresse électronique" : ""].filter(Boolean).join(" · ")}
                        </span>
                      </label>
                    </div>
                    <span className="campagne__ligne-droite">
                      {piece && (
                        <button type="button" className="fr-btn fr-btn--tertiary-no-outline fr-btn--sm fr-icon-attachment-line" title={`Télécharger « ${piece.nom} »`} aria-label={`Télécharger la réponse « ${piece.nom} »`} onClick={() => void telechargerPiece(r)} />
                      )}
                      <span className={`badge ${etat === "recue" ? "badge--succes" : etat === "relancee" ? "badge--info" : "badge--neutre"}`}>{LIBELLES_ETAT[etat]}</span>
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
          {actif && <p className="fr-hint-text campagne__astuce">Astuce : glissez ici les réponses reçues (fichiers, ou courriels enregistrés depuis Thunderbird) : l'outil reconnaît l'école par son nom, sa commune, son UAI ou son adresse, et les joint au dossier.</p>}
          {editable && (
            <div className="campagne__pied">
              {actif && (
                <a className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline fr-icon-edit-box-line fr-btn--icon-left" href={`#/courriers/campagne/${c.id}`} title="Un courrier à tous les destinataires, dans Courriers puis Rédiger (publipostage)">
                  Écrire à tous
                </a>
              )}
              {actif && (
                <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline fr-icon-user-add-line fr-btn--icon-left" onClick={() => setAjout(true)}>
                  Ajouter des destinataires
                </button>
              )}
              {actif && sansReponse.length > 0 && (
                <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline fr-icon-clipboard-line fr-btn--icon-left" onClick={() => void copierAdresses()}>
                  Copier les adresses sans réponse
                </button>
              )}
              <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline fr-icon-check-line fr-btn--icon-left" onClick={() => void ecrire([["UpdateRecord", "Campagnes", c.id, { Close: !c.close }]])}>
                {c.close ? "Rouvrir la campagne" : "Clore la campagne"}
              </button>
              {suppression ? (
                <span className="campagne__confirmer" role="group" aria-label="Confirmer la suppression">
                  <span className="fr-text--sm">Supprimer la campagne et son suivi ? Les pièces jointes restent dans le dossier.</span>
                  <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary" onClick={() => setSuppression(false)}>Garder</button>
                  <button type="button" className="fr-btn fr-btn--sm fr-btn--secondary bouton-danger" onClick={supprimer}>Supprimer</button>
                </span>
              ) : (
                <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline fr-icon-delete-line fr-btn--icon-left" onClick={() => setSuppression(true)}>
                  Supprimer
                </button>
              )}
            </div>
          )}
        </div>
      )}
      {survol && <div className="documents__depot campagne__depot"><span className="fr-icon-upload-line" aria-hidden="true" /> Déposer les réponses reçues</div>}
      {relance && <FenetreRelance campagne={c} aRelancer={sansReponse} parCle={parCle} onFermer={() => setRelance(false)} onFait={setMessage} />}
      {ajout && <FenetreCampagne dossier={d} fiches={fiches} campagne={c} deja={reponses} onFermer={() => setAjout(false)} />}
    </article>
  );
}

function RattacherFichier({ element, candidats, occupe, onRattacher, onIgnorer }: { element: ARattacher; candidats: ReponseCampagne[]; occupe: boolean; onRattacher: (id: number) => void; onIgnorer: () => void }) {
  const [choix, setChoix] = useState(0);
  const id = `rattacher-${element.fichier.name}`;
  return (
    <div className="campagne__rattacher fr-alert fr-alert--info fr-alert--sm">
      <label className="fr-label" htmlFor={id}>
        Je n'ai pas reconnu l'école dans « {element.fichier.name} »{element.indices.de ? ` (de ${element.indices.de})` : ""}. À qui revient cette réponse ?
      </label>
      <span className="campagne__rattacher-ligne">
        <select id={id} className="fr-select fr-select--sm" value={choix || ""} onChange={(e) => setChoix(Number(e.target.value))}>
          <option value="">Choisir…</option>
          {candidats.map((r) => <option key={r.id} value={r.id}>{r.nom}</option>)}
        </select>
        <button type="button" className="fr-btn fr-btn--sm" disabled={!choix || occupe} onClick={() => onRattacher(choix)}>Enregistrer la réponse</button>
        <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline" onClick={onIgnorer}>Ignorer</button>
      </span>
    </div>
  );
}

/**
 * §CAMPAGNES-RELANCE-FENETRE — « Relancer les 12 qui n'ont pas répondu » : le message proposé, à
 * modifier (les champs du publipostage marchent : «Formule d'appel»…), l'aperçu pour le premier,
 * puis les brouillons. Seuls les destinataires dont le brouillon est préparé comptent comme relancés.
 */
function FenetreRelance({ campagne: c, aRelancer, parCle, onFermer, onFait }: { campagne: Campagne; aRelancer: ReponseCampagne[]; parCle: Map<string, Fiche>; onFermer: () => void; onFait: (message: string) => void }) {
  const m = useMagasin();
  const jour = aujourdhui();
  const [modele, setModele] = useState<ModeleRelance>(() => modeleRelance(c, jour, aRelancer.length > 0 && aRelancer.every((r) => r.relances > 0)));
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState<unknown>(null);
  const boite = Boolean(useMail().comptes?.some((x) => x.envoi_hote && x.mot_de_passe)) && __POSTE__;
  const papier = lirePapier(m.configuration[CLE_PAPIER]);
  const options: OptionsFusion = useMemo(() => ({ maireAuMasculin: false, date: new Date(), auteur: auteurDe(m.moiReel ?? m.moi, papier.indicatif, papier.bureaux) }), [m.moiReel, m.moi]); // eslint-disable-line react-hooks/exhaustive-deps
  const paires = useMemo(() => {
    const liste = aRelancer.map((r) => ({ reponse: r, fiche: parCle.get(r.cle) })).filter((x): x is { reponse: ReponseCampagne; fiche: Fiche } => Boolean(x.fiche));
    const dest = new Map(destinatairesIndividuels(liste.map((x) => x.fiche)).map((x) => [x.fiche.cle, x]));
    return liste.map((x) => ({ reponse: x.reponse, destinataire: dest.get(x.fiche.cle)! }));
  }, [aRelancer, parCle]);
  const { messages, sansAdresse } = useMemo(() => messagesRelance(modele, paires, options), [modele, paires, options]);
  const horsAnnuaire = aRelancer.filter((r) => !parCle.has(r.cle));
  const [indiceApercu, setIndiceApercu] = useState(0);
  const apercu = messages[Math.min(indiceApercu, messages.length - 1)];

  const preparer = async () => {
    setEnCours(true);
    setErreur(null);
    try {
      const faits = await canalBrouillonsEml(c.titre).envoyer(messages);
      const quand = maintenant();
      await m.ecrireAvecSignal(faits.map((id) => ["UpdateRecord", "ReponsesCampagnes", id, valeursRelance(aRelancer.find((r) => r.id === id)!, quand)]));
      onFait(
        faits.length > 1
          ? `${faits.length} brouillons de relance téléchargés (zip) : décompressez-le, ouvrez chaque fichier dans Thunderbird, « Modifier en tant que nouveau message », relisez, envoyez.`
          : "Le brouillon de relance est téléchargé : ouvrez-le dans Thunderbird, « Modifier en tant que nouveau message », relisez, envoyez.",
      );
      onFermer();
    } catch (x) {
      setErreur(x);
      setEnCours(false);
    }
  };

  return (
    <Fenetre titre={aRelancer.length > 1 ? `Relancer les ${aRelancer.length} qui n'ont pas répondu` : `Relancer ${aRelancer[0]?.nom ?? ""}`} onFermer={onFermer} large>
      <div className="relance">
        <div className="relance__edition">
          <div className="fr-input-group">
            <label className="fr-label" htmlFor="relance-objet">Objet</label>
            <input id="relance-objet" className="fr-input" value={modele.objet} onChange={(e) => setModele({ ...modele, objet: e.target.value })} />
          </div>
          <div className="fr-input-group">
            <label className="fr-label" htmlFor="relance-corps">
              Message
              <span className="fr-hint-text">Les champs entre chevrons se remplissent pour chacun : «Formule d'appel», «Établissement», «Commune», «Mon nom complet»…</span>
            </label>
            <textarea id="relance-corps" className="fr-input relance__corps" rows={13} value={modele.corps} onChange={(e) => setModele({ ...modele, corps: e.target.value })} />
          </div>
          {__POSTE__ && messages.length > 0 && modele.objet.trim() && (
            <div className="fr-mt-2w">
              <EnvoiParBoite
                titre={`Relance : ${c.titre}`}
                messages={messages.map((x) => ({ cle: String(x.reponse), nom: x.nom, adresse: x.a[0], objet: x.objet, texte: x.corps }))}
                onParti={async (cle) => {
                  await m.ecrireAvecSignal([["UpdateRecord", "ReponsesCampagnes", Number(cle), valeursRelance(aRelancer.find((r) => r.id === Number(cle))!, maintenant())]]);
                }}
                onLance={() => {
                  onFait(messages.length > 1 ? "Les relances partent, une par une. Chacune se note ici dès qu'elle est envoyée." : "La relance part ; elle se notera ici.");
                  onFermer();
                }}
              />
            </div>
          )}
        </div>
        <aside className="relance__apercu" aria-label="Aperçu">
          <h3 className="fr-h6 fr-mb-1w">Aperçu</h3>
          {messages.length > 1 && (
            <select className="fr-select fr-select--sm fr-mb-1w" aria-label="Voir le message de" value={Math.min(indiceApercu, messages.length - 1)} onChange={(e) => setIndiceApercu(Number(e.target.value))}>
              {messages.map((x, i) => <option key={x.reponse} value={i}>{x.nom}</option>)}
            </select>
          )}
          {apercu ? (
            <div className="relance__courriel">
              <p className="fr-text--xs fr-mb-1v texte-discret">À : {apercu.a.join(", ")}</p>
              <p className="fr-text--sm fr-mb-1w"><strong>{apercu.objet}</strong></p>
              <p className="relance__texte fr-text--sm">{apercu.corps}</p>
            </div>
          ) : (
            <p className="fr-text--sm texte-discret">Aucun destinataire n'a d'adresse électronique dans l'annuaire.</p>
          )}
          {!boite && <p className="fr-text--sm fr-mt-2w fr-mb-0">
            <strong>{pluriel(messages.length, "brouillon", "brouillons")}</strong>, un par destinataire, à ouvrir dans Thunderbird (« Modifier en tant que nouveau message ») : rien ne part sans vous.
          </p>}
          {(sansAdresse.length > 0 || horsAnnuaire.length > 0) && (
            <p className="fr-text--xs fr-mt-1w relance__note">
              <span className="fr-icon-info-line fr-icon--sm" aria-hidden="true" /> Sans adresse électronique, à relancer par téléphone : {[...sansAdresse, ...horsAnnuaire].map((r) => r.nom).join(", ")}.
            </p>
          )}
        </aside>
      </div>
      {erreur !== null && <MessageErreur erreur={erreur} onFermer={() => setErreur(null)} />}
      <div className="fenetre__actions">
        <button type="button" className="fr-btn fr-btn--secondary" onClick={onFermer}>Annuler</button>
        <button type="button" className={`fr-btn fr-icon-download-line fr-btn--icon-left${boite ? " fr-btn--tertiary" : ""}`} disabled={!messages.length || enCours || !modele.objet.trim()} onClick={() => void preparer()}>
          {enCours ? "Préparation…" : messages.length > 1 ? `Préparer les ${messages.length} brouillons` : "Préparer le brouillon"}
        </button>
      </div>
    </Fenetre>
  );
}

/**
 * §CAMPAGNES-FENETRE — Lancer une campagne (titre, ce que l'on attend, date de réponse, destinataires
 * choisis dans l'annuaire comme pour un courrier), ou ajouter des destinataires à une campagne. Les
 * établissements que cite déjà le dossier sont proposés cochés.
 */
function FenetreCampagne({ dossier: d, fiches, campagne, deja = [], onFermer }: { dossier: Dossier; fiches: Fiche[]; campagne?: Campagne; deja?: ReponseCampagne[]; onFermer: () => void }) {
  const m = useMagasin();
  const zones = useZonesAnnuaire(fiches);
  const cites = useMemo(() => {
    if (campagne) return [];
    const connues = new Set(fiches.map((f) => f.cle));
    return [...citationsDe(d, { reperes: m.reperes, placements: m.placements, fiches, communes: [] }).fiches.keys()].filter((k) => connues.has(k));
  }, [campagne, d, fiches, m.reperes, m.placements]);
  const [titre, setTitre] = useState("");
  const [demande, setDemande] = useState("");
  const [echeance, setEcheance] = useState<number | null>(null);
  const [selection, setSelection] = useState<SelectionDestinataires>({ filtres: FILTRES_VIDES, choisis: cites, parCommune: false });
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState<unknown>(null);
  const choisies = useMemo(() => {
    const s = new Set(selection.choisis);
    return fiches.filter((f) => s.has(f.cle));
  }, [fiches, selection.choisis]);
  const nouveaux = nouveauxDestinataires(choisies, deja);
  const { sansMairie } = useMemo(() => composerDestinataires(choisies, fiches, false), [choisies, fiches]);
  const options: OptionsFusion = useMemo(() => ({ maireAuMasculin: false, date: new Date() }), []);

  const valider = async () => {
    setEnCours(true);
    setErreur(null);
    try {
      let id = campagne?.id ?? 0;
      if (!campagne) {
        const [cree] = await m.ecrireAvecSignal([["AddRecord", "Campagnes", null, { Dossier: d.id, Titre: titre.trim(), Demande: demande.trim(), Echeance: echeance, Close: false, CreeLe: maintenant() }]]);
        id = Number(cree);
      }
      if (nouveaux.length) await m.ecrireAvecSignal(nouveaux.map((f) => ["AddRecord", "ReponsesCampagnes", null, { Campagne: id, Cle: f.cle, Nom: f.nom, Relances: 0 }]));
      onFermer();
    } catch (x) {
      setErreur(x);
      setEnCours(false);
    }
  };

  const pret = (campagne || titre.trim()) && nouveaux.length > 0;
  return (
    <Fenetre titre={campagne ? `Ajouter des destinataires à « ${campagne.titre} »` : "Lancer une campagne"} onFermer={onFermer} large>
      {!campagne && (
        <div className="campagne-nouvelle__champs">
          <div className="fr-input-group">
            <label className="fr-label" htmlFor="campagne-titre">
              Titre
              <span className="fr-hint-text">Par exemple « Prévisions d'effectifs 2027 » ou « Enquête de rentrée ».</span>
            </label>
            <input id="campagne-titre" className="fr-input" value={titre} onChange={(e) => setTitre(e.target.value)} />
          </div>
          <div className="fr-input-group campagne-nouvelle__date">
            <label className="fr-label" htmlFor="campagne-echeance">Réponse attendue le (facultatif)</label>
            <ChampDate id="campagne-echeance" libelle="Réponse attendue pour le" valeur={echeance} onEnregistrer={setEcheance} />
          </div>
          <div className="fr-input-group campagne-nouvelle__demande">
            <label className="fr-label" htmlFor="campagne-demande">
              Ce que vous attendez (facultatif)
              <span className="fr-hint-text">Une phrase, reprise dans la relance : « le tableau des effectifs prévus ».</span>
            </label>
            <input id="campagne-demande" className="fr-input" value={demande} onChange={(e) => setDemande(e.target.value)} />
          </div>
        </div>
      )}
      {!campagne && cites.length > 0 && (
        <p className="fr-text--sm campagne-nouvelle__cites">
          <span className="fr-icon-sparkling-2-line fr-icon--xs" aria-hidden="true" /> Les {pluriel(cites.length, "établissement cité", "établissements cités")} par le dossier sont déjà cochés.
        </p>
      )}
      <EtapeDestinataires fiches={fiches} zones={zones} b={selection} maj={(x) => setSelection((s) => ({ ...s, ...x }))} nb={choisies.length} sansMairie={sansMairie} options={options} campagne />
      {erreur !== null && <MessageErreur erreur={erreur} onFermer={() => setErreur(null)} />}
      <div className="fenetre__actions">
        {campagne && choisies.length > nouveaux.length && <p className="fr-text--sm texte-discret fr-mb-0 fenetre__actions-note">{pluriel(choisies.length - nouveaux.length, "est déjà dans la campagne", "sont déjà dans la campagne")}.</p>}
        <button type="button" className="fr-btn fr-btn--secondary" onClick={onFermer}>Annuler</button>
        <button type="button" className="fr-btn fr-icon-check-line fr-btn--icon-left" disabled={!pret || enCours} onClick={() => void valider()}>
          {enCours ? "Enregistrement…" : campagne ? `Ajouter ${pluriel(nouveaux.length, "destinataire", "destinataires")}` : `Lancer la campagne${nouveaux.length ? ` (${pluriel(nouveaux.length, "destinataire", "destinataires")})` : ""}`}
        </button>
      </div>
    </Fenetre>
  );
}
