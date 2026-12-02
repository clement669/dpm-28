/**
 * Sessions : chaque ouverture du widget crée une ligne dans la table « Connexions ».
 * Grist y inscrit lui-même l'adresse et le nom de la personne connectée (formules de
 * déclenchement) : c'est ainsi que le widget sait qui l'utilise.
 */
import { texte } from "../lib/colonnes";
import { connexionsPerimees, INTERVALLE_SIGNAL_MS, maintenantS, nouvelleCle } from "../lib/session";
import { transport } from "../donnees/transport";
const appliquer = (a: unknown[][]) => transport.appliquer(a);
const lireTable = (t: string) => transport.lireTable(t);
import { TABLE_CONNEXIONS } from "./schema";

const T = TABLE_CONNEXIONS.id;

export interface Session {
  ligne: number;
  cle: string;
  email: string;
  nom: string;
  debut: number;
  /** Nombre de connexions abandonnées supprimées à l'ouverture. */
  purgees: number;
}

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

/** Signale régulièrement que le widget est toujours ouvert. Renvoie la fonction d'arrêt. */
export function entretenirSession(session: Session): () => void {
  const minuteur = window.setInterval(() => {
    appliquer([["UpdateRecord", T, session.ligne, { DernierSignal: maintenantS() }]]).catch(() => {
      /* Une absence de signal ponctuelle n'est pas grave : la purge à 12 h reste la sécurité. */
    });
  }, INTERVALLE_SIGNAL_MS);
  return () => window.clearInterval(minuteur);
}

export async function fermerSession(session: Session): Promise<void> {
  await appliquer([["RemoveRecord", T, session.ligne]]);
}
