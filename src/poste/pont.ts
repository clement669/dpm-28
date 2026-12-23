/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §POSTE-PONT — Le pont entre l'interface et le programme du logiciel du poste (poste/pilotage).
 *
 * Dans le logiciel, Tauri place dans la page un objet « window.__TAURI__ » : sa fonction invoke() appelle
 * une commande du programme (écrite en Rust, §POSTE-PILOTAGE-COEUR) et rend sa réponse. Je passe par cet
 * objet plutôt que par la bibliothèque @tauri-apps/api : une dépendance de moins pour le widget.
 * Hors du logiciel (le widget dans Grist), __POSTE__ vaut false et rien de tout ceci n'est appelé.
 */
import type { Compte } from "../lib/mail";
import type { EssaiMail } from "../lib/mailEssai";
import type { ReponsePoste, Verification } from "../lib/poste";

/** Ce que l'interface sait des réglages du poste : les adresses, et la seule présence des clés. */
export interface ReglagesPoste {
  serveur: string;
  document: string;
  cle_grist: boolean;
  cle_albert: boolean;
}

interface Tauri {
  core: { invoke<T>(commande: string, arguments_?: Record<string, unknown> | Uint8Array, options?: { headers: Record<string, string> }): Promise<T> };
  event?: { listen<T>(nom: string, rappel: (e: { payload: T }) => void): Promise<() => void>; emit?(nom: string, charge?: unknown): Promise<void> };
}

/**
 * Le programme : celui du logiciel ; en développement seulement, à défaut, celui que simule le banc
 * d'essai dans la page parente (§BANC-POSTE).
 */
function programme(): Tauri | undefined {
  const ici = (window as unknown as { __TAURI__?: Tauri }).__TAURI__;
  if (ici || !import.meta.env.DEV) return ici;
  try {
    return (window.parent as unknown as { __BANC_TAURI__?: Tauri }).__BANC_TAURI__;
  } catch {
    return undefined;
  }
}

/** Écouter un événement du programme (progression d'une mise à jour…) ; rend de quoi se désabonner. */
export async function ecouter<T>(nom: string, rappel: (charge: T) => void): Promise<() => void> {
  const ev = programme()?.event;
  return ev ? ev.listen<T>(nom, (e) => rappel(e.payload)) : () => undefined;
}

/** Prévenir toutes les fenêtres du logiciel (lot F, §POSTE-FENETRES) ; sans effet ailleurs. */
export async function emettre(nom: string, charge?: unknown): Promise<void> {
  await programme()?.event?.emit?.(nom, charge);
}

/** Vrai dans le logiciel du poste (ou au banc qui le simule). */
export const dansLeLogiciel = () => Boolean(programme());

async function invoquer<T>(commande: string, arguments_?: Record<string, unknown> | Uint8Array, options?: { headers: Record<string, string> }): Promise<T> {
  const tauri = programme();
  if (!tauri) throw new Error("Cette fonction n'existe que dans le logiciel Pilotage DPM pour Windows.");
  try {
    return await tauri.core.invoke<T>(commande, arguments_, options);
  } catch (e) {
    // Le programme renvoie ses erreurs sous forme de texte : on en fait une vraie erreur.
    throw e instanceof Error ? e : new Error(String(e));
  }
}

export const lireReglages = () => invoquer<ReglagesPoste>("reglages");

/** Enregistre ce qui est rempli ; un champ vide ne change rien. */
export const enregistrerReglages = (r: { serveur?: string; document?: string; cle_grist?: string; cle_albert?: string }) =>
  invoquer<ReglagesPoste>("enregistrer_reglages", { r });

export const oublier = (quoi: "grist" | "albert" | "tout") => invoquer<ReglagesPoste>("oublier", { quoi });

export const verifier = (quoi: Verification) => invoquer<ReponsePoste>("verifier", { quoi });

// ---------------------------------------------------------------- §POSTE-PONT-MAIL — La boîte mail

export const mailComptes = () => invoquer<Compte[]>("mail_comptes");
/** Un mot de passe vide garde celui du coffre, si le serveur et l'identifiant n'ont pas changé. « id » vide : un nouveau compte. */
export const mailEnregistrer = (c: Compte, motDePasse: string) => invoquer<Compte>("mail_enregistrer", { c, motDePasse });
export const mailOublier = (id: string) => invoquer<Compte[]>("mail_oublier", { id });
/** L'essai de connexion, en lecture seule (§POSTE-BOITE-MAIL). */
export const mailEssayer = (id: string) => invoquer<EssaiMail>("mail_essayer", { id });

/** Ce que l'on peut demander au serveur (§POSTE-BOITE-MAIL-SESSION). Les noms de dossiers sont ceux du serveur. */
export type OperationMail =
  | { quoi: "dossiers" }
  | { quoi: "compteurs"; dossiers: string[] }
  | { quoi: "liste"; dossier: string; decalage: number; nombre: number; connus: number[] }
  | { quoi: "chercher"; dossier: string; texte: string; filtre: string }
  | { quoi: "marquer"; dossier: string; generation: number; uids: number[]; drapeau: "lu" | "suivi" | "repondu" | "transfere"; oui: boolean }
  | { quoi: "deplacer"; dossier: string; generation: number; uids: number[]; vers: string }
  | { quoi: "ramener"; dossier: string; vers: string; identifiants: string[] }
  | { quoi: "effacer-brouillon"; dossier: string; identifiant: string }
  | { quoi: "creer-dossier"; nom: string };
export const mailOperation = <T>(compte: string, op: OperationMail) => invoquer<T>("mail_operation", { compte, op });
/** Un message entier, en octets, sans le marquer comme lu. */
export const mailMessage = async (compte: string, dossier: string, generation: number, uid: number) =>
  new Uint8Array(await invoquer<ArrayBuffer>("mail_message", { compte, dossier, generation, uid }));

/** §POSTE-BOITE-MAIL-ENVOYER — Remet un message au serveur d'envoi ; faux : parti, mais la copie n'a pas pu être rangée dans « Envoyés ». */
export const mailEnvoyer = (compte: string, vers: string[], envoyes: string, message: Uint8Array) =>
  invoquer<boolean>("mail_envoyer", message, { headers: { "x-compte": compte, "x-vers": encodeURIComponent(vers.join(",")), "x-dossier": encodeURIComponent(envoyes) } });
/** Dépose un brouillon dans le dossier voulu. */
export const mailDeposer = (compte: string, dossier: string, message: Uint8Array) =>
  invoquer<void>("mail_deposer", message, { headers: { "x-compte": compte, "x-dossier": encodeURIComponent(dossier) } });

/** Un changement fait dans une fenêtre du logiciel, annoncé à toutes (« de » : l'étiquette de cette fenêtre). */
export interface ChangementMail {
  de: string;
  compte: string;
  dossier: string;
  uids: number[];
  drapeau?: "lu" | "suivi" | "repondu" | "transfere";
  oui?: boolean;
  vers?: string;
}
// ---------------------------------------------------------------- §POSTE-PONT-GRIST — Grist par la clé

/** Un appel à l'API du document (chemin relatif : « tables/Signal/data », « apply »…) ; rend le corps. */
export const grist = (methode: string, chemin: string, corps?: string) => invoquer<string>("grist", { methode, chemin, corps: corps ?? null });

/** Un fichier passe en octets bruts, son nom et son type en en-têtes (§POSTE-PILOTAGE-COEUR). */
async function avecFichier<T>(commande: string, donnees: Blob, nom: string): Promise<T> {
  const octets = new Uint8Array(await donnees.arrayBuffer());
  return invoquer<T>(commande, octets, { headers: { "x-nom": encodeURIComponent(nom), "x-type": donnees.type || "" } });
}

export const gristFichierEnvoyer = (fichier: File) => avecFichier<string>("grist_fichier_envoyer", fichier, fichier.name);

/**
 * §POSTE-BUREAUTIQUE — 0.99.0 : un document converti par Word ou Excel du poste, sans les afficher
 * (§POSTE-BUREAUTIQUE-COM). Rend les octets du résultat.
 */
export async function convertirBureautique(fichier: File, vers: "pdf" | "docx" | "odt"): Promise<Uint8Array> {
  const octets = new Uint8Array(await fichier.arrayBuffer());
  const reponse = await invoquer<ArrayBuffer>("convertir_bureautique", octets, { headers: { "x-nom": encodeURIComponent(fichier.name), "x-type": fichier.type || "", "x-vers": vers } });
  return new Uint8Array(reponse);
}

/** Une pièce jointe : le programme rend « type\noctets » ; on en refait un Blob du bon type. */
export async function gristFichierLire(id: number): Promise<Blob> {
  const brut = new Uint8Array(await invoquer<ArrayBuffer>("grist_fichier_lire", { id }));
  const fin = brut.indexOf(10);
  const type = new TextDecoder().decode(brut.subarray(0, Math.max(0, fin)));
  return new Blob([brut.subarray(fin + 1)], { type });
}

/** §POSTE-POLICE-SYSTEME : Arial du poste (style r, b, i ou bi), pour le PDF. */
export const policeSysteme = (style: string) => invoquer<ArrayBuffer>("police_systeme", { style });

/** Le document complet (« download ») ou sa copie Excel (« download/xlsx »), dans les Téléchargements. */
export const gristTelecharger = (chemin: string) => invoquer<string>("grist_telecharger", { chemin });

// ---------------------------------------------------------------- §POSTE-PONT-FICHIERS — Fichiers et liens

/** Enregistre un fichier produit par l'outil dans les Téléchargements ; rend son chemin. */
export const enregistrerFichier = (donnees: Blob, nom: string) => avecFichier<string>("enregistrer_fichier", donnees, nom);

/** Ouvre un document dans l'application habituelle (Acrobat, Word…). */
export const ouvrirFichier = (donnees: Blob, nom: string) => avecFichier<string>("ouvrir_fichier", donnees, nom);

/** Rouvre un fichier que le logiciel vient d'enregistrer. */
export const ouvrirChemin = (chemin: string) => invoquer<void>("ouvrir_chemin", { chemin });

/** Ouvre un lien dans le navigateur habituel (ou la messagerie, pour « mailto: »). */
export const ouvrirLien = (url: string) => invoquer<void>("ouvrir_lien", { url });

// ---------------------------------------------------------------- §POSTE-PONT-ALBERT — Albert

/** La liste des modèles d'Albert (réponse de /v1/models). */
export const albertModeles = async (): Promise<unknown> => JSON.parse(await invoquer<string>("albert_modeles"));

/** Une demande à Albert ; rend le texte de sa réponse. */
export const albertDiscuter = (modele: string, messages: { role: string; content: string }[]) => invoquer<string>("albert_discuter", { modele, messages });

// ---------------------------------------------------------------- §POSTE-PONT-MAJ — Mises à jour

/** La version du logiciel (le programme), distincte de celle de l'interface. */
export const versionLogiciel = () => invoquer<string>("version_logiciel");

/** Lot H (§POSTE-INSTALLEUR-VERS-GRIST) : dépose l'installeur de cette version dans les pièces jointes ; rend « [id] ». */
export const installeurVersGrist = () => invoquer<string>("installeur_vers_grist");

/** Une version plus récente, s'il y en a une (sa version et ses notes), sinon null. */
export const majVerifier = () => invoquer<{ version: string; notes: string } | null>("maj_verifier");

/** Télécharge et installe la mise à jour trouvée ; le logiciel redémarre de lui-même. */
export const majInstaller = () => invoquer<void>("maj_installer");

/** Lot F (§POSTE-FENETRES) : une page de l'outil dans une nouvelle fenêtre du logiciel. */
export const ouvrirFenetre = (adresse: string, titre: string) => invoquer<void>("ouvrir_fenetre", { adresse, titre });

// ---------------------------------------------------------------- §POSTE-PONT-BUREAU — Lot C : Windows natif

/** Fermer la fenêtre la range-t-elle près de l'horloge ? « prevenir » : le dire, la première fois. */
/** 0.55.3 (§POSTE-MENU-MAJ) : la version en attente, pour le menu de l'icône près de l'horloge. */
export const reglerMenuMaj = (version: string | null) => invoquer<void>("regler_menu_maj", { version });

export const reglerFond = (actif: boolean, prevenir: boolean) => invoquer<void>("regler_fond", { actif, prevenir });

/** Une notification de Windows. */
export const notifierWindows = (titre: string, corps: string) => invoquer<void>("notifier", { titre, corps });

/** Le lancement à l'ouverture de la session Windows. */
export const demarrageAuto = () => invoquer<boolean>("demarrage_auto");
export const reglerDemarrageAuto = (actif: boolean) => invoquer<boolean>("regler_demarrage_auto", { actif });

// ---------------------------------------------------------------- §POSTE-PONT-EDITION — Lot D : modifier une pièce

/** La copie de travail d'une pièce, sur le poste : son chemin et sa date de dernière modification (ms). */
export interface CopieTravail {
  chemin: string;
  date: number;
}

/** Copie la pièce dans le dossier de travail et l'ouvre (Word, Excel…). « remplacer » faux : rouvre la copie déjà là. */
export async function pieceModifier(donnees: Blob, nom: string, piece: number, remplacer: boolean): Promise<CopieTravail> {
  const octets = new Uint8Array(await donnees.arrayBuffer());
  return invoquer<CopieTravail>("piece_modifier", octets, {
    headers: { "x-nom": encodeURIComponent(nom), "x-type": donnees.type || "", "x-piece": String(piece), "x-remplacer": remplacer ? "oui" : "non" },
  });
}
/** La date de dernière modification de la copie ; null si elle a disparu. */
export const pieceDate = (chemin: string) => invoquer<number | null>("piece_date", { chemin });
export const pieceLire = async (chemin: string) => new Uint8Array(await invoquer<ArrayBuffer>("piece_lire", { chemin }));
export const pieceRouvrir = (chemin: string) => invoquer<void>("piece_rouvrir", { chemin });
export const pieceOublier = (chemin: string) => invoquer<void>("piece_oublier", { chemin });

// ---------------------------------------------------------------- §POSTE-PONT-LIAISONS — Lot E : fichiers liés

/** Le fichier choisi dans la boîte « Ouvrir » de Windows ; null si l'agent a annulé. */
export const lienChoisir = () => invoquer<{ chemin: string; nom: string; date: number } | null>("lien_choisir");
/** La date de dernière modification d'un fichier lié ; null s'il a disparu. */
export const lienDate = (chemin: string) => invoquer<number | null>("lien_date", { chemin });
export const lienLire = async (chemin: string) => new Uint8Array(await invoquer<ArrayBuffer>("lien_lire", { chemin }));
export const lienOuvrir = (chemin: string) => invoquer<void>("lien_ouvrir", { chemin });
export const lienOublier = (chemin: string) => invoquer<void>("lien_oublier", { chemin });

/** §POSTE-LIEN-PROFOND : un lien « pilotage-dpm:// » reçu du navigateur (la page, l'adresse du document). */
export interface LienProfond {
  page?: string | null;
  document?: string | null;
}
export const lienEnAttente = () => invoquer<LienProfond | null>("lien_en_attente");
/** Être prévenu des liens qui arrivent pendant que le logiciel est ouvert. */
export function ecouterLiens(rappel: (l: LienProfond) => void): void {
  void programme()?.event?.listen<LienProfond>("lien-profond", (e) => rappel(e.payload)).catch(() => undefined);
}

/**
 * §POSTE-PAR-DEFAUT-PONT — Lot 10 (0.107.0) : ce que Windows a confié au logiciel (un PDF, un .eml, un .ics
 * ouverts depuis l'Explorateur, un lien mailto:). La page lit un fichier par son jeton, jamais par un chemin.
 */
export interface Ouvert {
  jeton: string;
  genre: "pdf" | "eml" | "ics" | "mailto";
  nom: string;
  taille: number;
  adresse: string;
}
export const ouvertEnAttente = () => invoquer<Ouvert[]>("ouvert_en_attente");
export const ouvertVu = (jeton: string) => invoquer<void>("ouvert_vu", { jeton });
export const ouvertLire = async (jeton: string) => new Uint8Array(await invoquer<ArrayBuffer>("ouvert_lire", { jeton }));
export const ouvertAvec = (jeton: string) => invoquer<void>("ouvert_avec", { jeton });
export const ouvertDossier = (jeton: string) => invoquer<void>("ouvert_dossier", { jeton });
export function ecouterOuverts(rappel: (o: Ouvert) => void): void {
  void programme()?.event?.listen<Ouvert>("fichier-ouvert", (e) => rappel(e.payload)).catch(() => undefined);
}
/** Pour chaque genre : le logiciel est-il proposé par Windows, et choisi par l'agent ? */
export interface EtatDefaut {
  genre: Ouvert["genre"];
  inscrit: boolean;
  choisi: boolean;
}
export const defautEtat = () => invoquer<EtatDefaut[]>("defaut_etat");
export const defautParametres = () => invoquer<void>("defaut_parametres");
