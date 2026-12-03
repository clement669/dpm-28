/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §SESSION-GRIST — Les sessions : savoir qui utilise l'outil, sans lui demander de se présenter.
 *
 * Le widget ne connaît pas directement l'identité de la personne ; Grist, si. Le procédé est donc
 * le suivant : à chaque ouverture, le widget ajoute une ligne dans la table « Connexions », et Grist
 * y inscrit de lui-même l'adresse et le nom de la personne, grâce à des formules de déclenchement
 * (user.Email, user.Name) posées sur ces colonnes. Il suffit ensuite de relire la ligne.
 *
 * Une session envoie un signal toutes les cinq minutes ; celles qui se sont tues depuis douze
 * heures (onglet fermé sans prévenir, poste éteint) sont nettoyées à l'ouverture suivante.
 *
 * Note pour mon successeur : si un jour l'adresse n'apparaît plus, c'est presque toujours la
 * formule de déclenchement de la colonne Email qui a été retouchée dans Grist. Le message d'erreur
 * ci-dessous le dit aux utilisateurs.
 */
import { texte } from "../lib/colonnes";
import { connexionsPerimees, INTERVALLE_SIGNAL_MS, maintenantS, nouvelleCle } from "../lib/session";
import { transport } from "../donnees/transport";
/** Raccourcis vers le transport (§DONNEES-TRANSPORT), pour alléger l'écriture. */
const appliquer = (a: unknown[][]) => transport.appliquer(a);
const lireTable = (t: string) => transport.lireTable(t);
import { TABLE_CONNEXIONS } from "./schema";

const T = TABLE_CONNEXIONS.id;

/** Ce que l'outil retient d'une session ouverte. */
export interface Session {
  ligne: number;
  cle: string;
  email: string;
  nom: string;
  debut: number;
  /** Nombre de connexions abandonnées supprimées à l'ouverture. */
  purgees: number;
}

/**
 * §SESSION-OUVRIR — Ouvre une session en trois temps : ménage des sessions abandonnées, création de la
 * ligne, relecture de ce que Grist y a inscrit. Lève une erreur explicite si l'adresse manque.
 */
export async function ouvrirSession(): Promise<Session> {
  const maintenant = maintenantS();

  // 1. Nettoyage des connexions abandonnées.
  const perimees = connexionsPerimees(await lireTable(T), maintenant);
  if (perimees.length > 0) await appliquer([["BulkRemoveRecord", T, perimees]]);

  // 2. Création de la connexion. Grist renvoie l'identifiant de la nouvelle ligne.
  const cle = nouvelleCle();
  const resultat = await appliquer([
    ["AddRecord", T, null, { Cle: cle, Debut: maintenant, DernierSignal: maintenant, Version: __VERSION__ }],
  ]);
  const ligne = Number(resultat.retValues[0]);

  // 3. Lecture de ce que Grist y a inscrit.
  const maLigne = (await lireTable(T)).find((l) => l.id === ligne);
  if (!maLigne || texte(maLigne.Cle) !== cle) {
    throw new Error("La connexion n'a pas pu être relue dans la table « Connexions ».");
  }
  const email = texte(maLigne.Email);
  if (!email) {
    throw new Error(
      "Grist n'a pas inscrit votre adresse dans la colonne « Email » de la table « Connexions ». " +
        "Vérifiez que cette colonne a bien la formule de déclenchement user.Email.",
    );
  }
  return { ligne, cle, email, nom: texte(maLigne.Nom), debut: maintenant, purgees: perimees.length };
}

/**
 * §SESSION-SIGNAL — Signale régulièrement que le widget est toujours ouvert. Renvoie la fonction d'arrêt.
 * Un signal perdu de temps à autre ne prête pas à conséquence : la purge à douze heures veille.
 */
export function entretenirSession(session: Session): () => void {
  const minuteur = window.setInterval(() => {
    appliquer([["UpdateRecord", T, session.ligne, { DernierSignal: maintenantS() }]]).catch(() => {
      /* Une absence de signal ponctuelle n'est pas grave : la purge à 12 h reste la sécurité. */
    });
  }, INTERVALLE_SIGNAL_MS);
  return () => window.clearInterval(minuteur);
}

/** Ferme la session en retirant sa ligne. Appelée à la déconnexion et, sans garantie, à la fermeture de l'onglet. */
export async function fermerSession(session: Session): Promise<void> {
  await appliquer([["RemoveRecord", T, session.ligne]]);
}
