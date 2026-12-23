/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §MAIL-MESSAGE — Version 0.103.0 : un message ouvert. En haut, qui et quoi, et les gestes ; dessous, les
 * pièces, puis le texte ; à droite, le volet « Contexte » (§MAIL-VOLET). Le message passe en « lu » après un
 * court instant sous les yeux : parcourir la liste aux flèches ne marque pas tout au passage.
 */
import { useEffect, useState } from "react";
import { FenetreCourriel } from "../../components/CourrielDepose";
import { Fantome } from "../../components/Matiere";
import { useMagasin } from "../../donnees/magasin";
import type { Dossier } from "../../donnees/modele";
import { nomDe, Personne, Resume } from "../../lib/mail";
import { joindreFichier } from "../../technique/joindre";
import { lienVers } from "../../navigation";
import { ouvrirDansUneFenetre } from "../fenetres";
import { enregistrerFichier } from "../pont";
import { AvatarMail } from "./AvatarMail";
import { classer, ouvrirFiltre, useVolet } from "./gestes";
import { CorpsMessage } from "./CorpsMessage";
import { relierConversation, useContexte } from "./liens";
import { compteDe, Corps, deplacer, dire, dossierDuRole, ErreurMail, fichierDuMessage, lireErreur, lireMessage, marquer, ouvrirOnglet, phraseErreur, Repere } from "./magasin";
import { EntreeMenu, MenuMail } from "./MenuMail";
import { PiecesMail } from "./PiecesMail";
import { destinatairesReponse } from "../../lib/mailEcrire";
import { repondreA } from "./redactions";
import { nouvelleRegle } from "./regles";
import { ChoixDossier, PastillesContexte, VoletContexte } from "./VoletContexte";

const DELAI_LU_MS = 800;
const dateComplete = (d: Date | null) => d?.toLocaleString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" }) ?? "";

function Destinataires({ titre, l }: { titre: string; l: Personne[] }) {
  const [tous, setTous] = useState(false);
  if (!l.length) return null;
  const montres = tous ? l : l.slice(0, 3);
  return (
    <span className="mail-message__a">
      {titre}{" "}
      {montres.map((p, i) => <span key={p.adresse + i} title={p.adresse}>{i > 0 && ", "}{nomDe(p)}</span>)}
      {l.length > montres.length && <button type="button" className="fr-link fr-text--xs" onClick={() => setTous(true)}>et {l.length - montres.length} autre{l.length - montres.length > 1 ? "s" : ""}</button>}
    </span>
  );
}

export function MessageMail({ repere, resume, dansOnglet = false }: { repere: Repere; resume: Resume; dansOnglet?: boolean }) {
  const m = useMagasin();
  const [corps, setCorps] = useState<Corps | null>(null);
  const [erreur, setErreur] = useState<ErreurMail | null>(null);
  const [essai, setEssai] = useState(0);
  const [joindre, setJoindre] = useState<{ fichiers: File[] | null } | null>(null);
  const [depot, setDepot] = useState<{ dossier: Dossier; fichier: File } | null>(null);
  const [volet, setVolet] = useVolet();
  const contexte = useContexte(resume, corps);
  const { compte, dossier, generation, uid } = repere;

  useEffect(() => {
    let vivant = true;
    setErreur(null);
    lireMessage({ compte, dossier, generation, uid }).then(
      (c) => vivant && setCorps(c),
      (e) => vivant && setErreur(lireErreur(e)),
    );
    return () => {
      vivant = false;
    };
  }, [compte, dossier, generation, uid, essai]);

  // Marqué « lu » une seule fois par ouverture : « Non lu » (u) reste possible ensuite.
  const pret = Boolean(corps);
  useEffect(() => {
    if (!pret || resume.lu) return;
    const t = window.setTimeout(() => void marquer({ compte, dossier }, generation, [uid], "lu", true), DELAI_LU_MS);
    return () => window.clearTimeout(t);
  }, [pret, uid]); // eslint-disable-line react-hooks/exhaustive-deps

  const lieu = { compte, dossier };
  const deposer = (d: Dossier) => corps && setDepot({ dossier: d, fichier: fichierDuMessage(corps) });
  const joindreDirect = async (d: Dossier, fichiers: File[]) => {
    dire(fichiers.length > 1 ? `Envoi de ${fichiers.length} fichiers…` : "Envoi du fichier…");
    try {
      for (const f of fichiers) await joindreFichier(m, d, f);
      dire(`Joint au dossier « ${d.titre} »`, { action: { libelle: "Ouvrir", faire: () => { location.hash = lienVers({ page: "dossier", id: d.id }); } } });
    } catch (e) {
      dire(`Le fichier n'a pas pu être joint : ${e instanceof Error ? e.message : String(e)}`, { erreur: true });
    }
  };
  const role = (r: "archives" | "corbeille") => dossierDuRole(compte, r);
  // 0.104.0 : un brouillon se reprend ; à tout autre message, on répond. « À tous » seulement s'il y a quelqu'un d'autre.
  const brouillon = dossierDuRole(compte, "brouillons")?.nom === dossier;
  const mienne = compteDe(compte)?.adresse ?? "";
  const { a, cc } = destinatairesReponse(resume, [mienne], true);
  const plusieurs = a.length + cc.length > 1;
  const archives = role("archives");
  const corbeille = role("corbeille");
  const icone = contexte.expediteur.type === "fiche" ? (contexte.expediteur.fiche.categorie === "mairie" ? "fr-icon-government-line" : "fr-icon-building-line") : undefined;
  const adresse = lienVers({ page: "boite-mail", message: repere });
  const entrees: EntreeMenu[] = [
    { libelle: resume.lu ? "Marquer comme non lu" : "Marquer comme lu", icone: resume.lu ? "fr-icon-mail-unread-line" : "fr-icon-mail-open-line", faire: () => void marquer(lieu, generation, [uid], "lu", !resume.lu) },
    ...(dansOnglet ? [] : [{ libelle: "Ouvrir dans un onglet", icone: "fr-icon-add-line", faire: () => ouvrirOnglet(repere, resume.objet) }]),
    { libelle: "Ouvrir dans une fenêtre", icone: "fr-icon-window-2-line", faire: () => void ouvrirDansUneFenetre(adresse, resume.objet || "Courriel").catch((e: Error) => dire(`La fenêtre n'a pas pu s'ouvrir : ${e.message}`, { erreur: true })) },
    ...(brouillon || dossierDuRole(compte, "envoyes")?.nom === dossier ? [] : [{ libelle: "Toujours ranger ces messages…", icone: "fr-icon-filter-line", aide: "Créer un filtre à partir de ce message", faire: () => ouvrirFiltre(nouvelleRegle(compte, resume)) }]),
    ...(corps
      ? [
          ...(m.enTantQue ? [] : [{ libelle: "Joindre le courriel à un dossier", icone: "fr-icon-folder-2-line", separe: true, faire: () => setJoindre({ fichiers: null }) }]),
          { libelle: "Enregistrer le courriel (.eml)", icone: "fr-icon-download-line", faire: () => { const f = fichierDuMessage(corps); void enregistrerFichier(f, f.name).then(() => dire("Courriel enregistré dans vos Téléchargements"), (e: Error) => dire(e.message, { erreur: true })); } },
        ]
      : []),
  ];
  const pieces = corps?.lu.pieces.filter((p) => !p.enLigne) ?? [];

  return (
    <div className={`mail-lecture${volet ? " mail-lecture--volet" : ""}`}>
      <article className="mail-message" aria-label={resume.objet || "Courriel sans objet"} aria-busy={!corps && !erreur}>
        <div className="mail-message__barre">
          {brouillon ? (
            <button type="button" className="fr-btn fr-btn--sm fr-btn--icon-left fr-icon-pencil-line" title="Reprendre l'écriture (Entrée)" onClick={() => void repondreA(repere, resume, "reprendre")}>Modifier</button>
          ) : (
            <span className="mail-message__reponses">
              <button type="button" className="fr-btn fr-btn--sm fr-btn--icon-left fr-icon-reply-line" title="Répondre (r)" onClick={() => void repondreA(repere, resume, "repondre")}>Répondre</button>
              {plusieurs && <button type="button" className="fr-btn fr-btn--sm fr-btn--secondary" title="Répondre à tous (Maj r)" onClick={() => void repondreA(repere, resume, "tous")}>À tous</button>}
              <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline fr-btn--icon-left fr-icon-share-forward-line" title="Transférer (f)" onClick={() => void repondreA(repere, resume, "transferer")}>Transférer</button>
            </span>
          )}
          <span className="mail-message__gestes">
            <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline fr-btn--icon-left fr-icon-folder-2-line" title="Ranger dans un dossier de la boîte (v)" onClick={() => classer({ ...lieu, generation, uids: [uid] })}>Ranger</button>
            {archives && archives.nom !== dossier && <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline fr-icon-archive-line" title="Archiver (a)" onClick={() => void deplacer(lieu, generation, [uid], archives, "archivé")}>Archiver</button>}
            {corbeille && corbeille.nom !== dossier && <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline fr-icon-delete-line" title="Mettre à la corbeille (Suppr)" onClick={() => void deplacer(lieu, generation, [uid], corbeille, "mis à la corbeille")}>Mettre à la corbeille</button>}
            <button type="button" className={`fr-btn fr-btn--sm fr-btn--tertiary-no-outline ${resume.suivi ? "fr-icon-star-fill mail-suivi" : "fr-icon-star-line"}`} aria-pressed={resume.suivi} title={resume.suivi ? "Ne plus suivre (s)" : "Suivre (s)"} onClick={() => void marquer(lieu, generation, [uid], "suivi", !resume.suivi)}>Suivre</button>
            <MenuMail libelle="Autres actions" entrees={entrees} />
          </span>
        </div>
        <div className="mail-message__defile">
          <header className="mail-message__tete">
            <h2>{resume.objet || "(sans objet)"}</h2>
            <div className="mail-message__de">
              <AvatarMail personne={resume.de} icone={icone} taille="lg" />
              <div>
                <p>
                  <strong>{nomDe(resume.de)}</strong>
                  {resume.de?.nom && <span className="mail-message__adresse">{resume.de.adresse}</span>}
                  {contexte.expediteur.type === "inconnu" && contexte.expediteur.exterieur && <span className="mail-etiquette">Extérieur</span>}
                  {resume.important && <span className="mail-etiquette mail-etiquette--important">Important</span>}
                </p>
                <p className="mail-message__pour"><Destinataires titre="À" l={resume.a} /><Destinataires titre="Copie à" l={resume.cc} /></p>
              </div>
              <time dateTime={resume.date?.toISOString()}>{dateComplete(resume.date)}</time>
            </div>
            {!volet && <PastillesContexte c={contexte} onOuvrir={() => setVolet(true)} />}
          </header>
          {erreur ? (
            <div className="mail-vide">
              <span className="fr-icon-error-warning-line" aria-hidden="true" />
              <p>{phraseErreur(erreur)}</p>
              <button type="button" className="fr-btn fr-btn--sm" onClick={() => setEssai(essai + 1)}>Réessayer</button>
              <details className="poste-verif__detail"><summary>Détail technique</summary><p>{erreur.message}</p></details>
            </div>
          ) : corps ? (
            <>
              <PiecesMail pieces={pieces} onJoindre={m.enTantQue ? undefined : (fichiers) => setJoindre({ fichiers })} />
              <CorpsMessage corps={corps} />
            </>
          ) : (
            <div className="mail-attente" role="status">
              <span className="fr-sr-only">Ouverture du message…</span>
              <Fantome largeur="38%" /><Fantome largeur="92%" /><Fantome largeur="86%" /><Fantome largeur="64%" />
            </div>
          )}
        </div>
      </article>
      {volet && <VoletContexte c={contexte} resume={resume} onJoindre={deposer} onFermer={() => setVolet(false)} />}
      {joindre && (
        <ChoixDossier
          titre={joindre.fichiers ? "Joindre à quel dossier ?" : "Joindre le courriel à quel dossier ?"}
          proposes={contexte.dossiers.map((d) => d.dossier.id)}
          onFermer={() => setJoindre(null)}
          onChoisir={(d) => {
            setJoindre(null);
            if (joindre.fichiers) void joindreDirect(d, joindre.fichiers);
            else deposer(d);
          }}
        />
      )}
      {depot && (
        <FenetreCourriel
          fichier={depot.fichier}
          dossier={depot.dossier}
          onFermer={() => setDepot(null)}
          onDeposer={async (fichiers) => {
            for (const f of fichiers) await joindreFichier(m, depot.dossier, f);
            // Un courriel rangé là dit de quel dossier parle toute la conversation.
            relierConversation(resume.objet, depot.dossier.id);
          }}
        />
      )}
    </div>
  );
}
