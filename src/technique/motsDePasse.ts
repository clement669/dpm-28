/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §MESSAGERIE-MOTS-DE-PASSE — Version 0.29.14 : la clé de secours dans le gestionnaire de mots de
 * passe (Apple Mots de passe sur iPhone, celui du navigateur ailleurs).
 *
 * Sur iPhone, une application installée sur l'écran d'accueil a son propre stockage : la supprimer et
 * la réinstaller (pour se reconnecter à Grist) fait un nouveau poste, à confirmer. Plutôt que de
 * retaper 40 caractères, on laisse le gestionnaire de mots de passe garder la clé et la remplir
 * (Face ID). Pour cela, les deux formulaires de la clé (création, confirmation d'un poste) ont la
 * forme d'un formulaire de connexion : un identifiant (l'adresse de l'agent) et un « mot de passe »
 * (la clé). Le navigateur propose alors de l'enregistrer quand le formulaire est envoyé, puis de la
 * remplir la fois suivante.
 *
 * Là où le navigateur sait le faire directement (Chrome, Edge : API « Credential Management »), on
 * le lui demande en plus. Safari ne connaît pas cette API : il se fie au formulaire.
 *
 * La clé ne quitte jamais l'appareil par ce chemin : le gestionnaire la garde (chiffrée, et
 * synchronisée par le trousseau iCloud pour Apple), l'outil ne l'envoie nulle part.
 */

interface ConstructeurIdentifiant {
  new (donnees: { id: string; password: string; name?: string }): Credential;
}

/** Demande au navigateur d'enregistrer la clé (Chrome, Edge) ; sans effet ailleurs. Jamais d'erreur. */
export async function proposerEnregistrement(email: string, cle: string): Promise<boolean> {
  const Identifiant = (window as unknown as { PasswordCredential?: ConstructeurIdentifiant }).PasswordCredential;
  if (!Identifiant || !navigator.credentials?.store) return false;
  try {
    await navigator.credentials.store(new Identifiant({ id: email, password: cle, name: "Pilotage DPM : clé de secours de la messagerie" }));
    return true;
  } catch {
    return false;
  }
}

/** Le texte du presse-papiers (bouton « Coller »), ou "" si le navigateur refuse. */
export async function lirePressePapiers(): Promise<string> {
  try {
    return (await navigator.clipboard?.readText?.()) ?? "";
  } catch {
    return "";
  }
}
