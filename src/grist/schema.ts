/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §SCHEMA-REGLE — La structure des tables que l'outil attend dans le document Grist.
 *
 * Ce fichier est, en quelque sorte, le cadastre du document : chaque table, chaque colonne, son
 * type, ses formules. Au démarrage, l'outil compare ce cadastre à ce qu'il trouve dans Grist ;
 * s'il manque quelque chose, il propose de l'ajouter (§DEMARRAGE-INSTALLATION).
 *
 * La règle d'or, que je vous demande de ne jamais enfreindre : on AJOUTE des tables ou des
 * colonnes, on n'en supprime ni n'en renomme jamais. L'installation ne crée que ce qui manque et
 * ne touche pas aux données. Une colonne devenue inutile reste donc en place, simplement délaissée ;
 * c'est le prix, modeste, d'une mise à jour qui ne casse jamais rien chez personne.
 *
 * Les noms des tables et des colonnes sont ceux de Grist, sans accents (Taches, Parametres…) :
 * Grist les accepte mal, et les formules s'en portent mieux.
 */
import { COLONNES_CONSTAT } from "../lib/constat";
import { STATUTS_ETAPE } from "../lib/feuilleDeRoute";
import { METEOS } from "../lib/personnalisation";
import { AVANCEMENTS, BUREAUX, BUREAUX_PILOTES, COULEURS_ETIQUETTES, GENRES, ROLES, SITUATIONS, MOMENTS_JOURNEE, STATUTS_PERIODE, STATUTS_RETOUR, THEMES_BLAGUES, TYPES_RETOUR, TYPES_DOSSIER, TYPES_ETIQUETTE, TYPES_NOTIFICATION } from "../lib/referentiels";
import { ETATS, FORMULE_NUMERO, NATURES } from "../lib/registre";
import { BUREAUX_PROCEDURE, NATURES_ECRIT } from "../lib/procedures";

/** La description d'une colonne, telle que l'installation saura la créer. */
export interface DefColonne {
  id: string;
  type: string;
  /** Formule de déclenchement : calculée une seule fois, à la création de la ligne. */
  formuleCreation?: string;
  /** Formule permanente (colonne calculée). */
  formule?: string;
  choix?: readonly string[];
  /** Pour une référence : colonne de la table cible à afficher dans Grist. */
  affichage?: string;
}

/** Une table : son identifiant Grist et ses colonnes, dans l'ordre d'affichage souhaité. */
export interface DefTable {
  id: string;
  colonnes: DefColonne[];
}

/** Raccourci pour une colonne à liste de choix (simple ou multiple). */
const choix = (id: string, valeurs: readonly string[], multiple = false): DefColonne => ({
  id,
  type: multiple ? "ChoiceList" : "Choice",
  choix: valeurs,
});

/** §SCHEMA-CONNEXIONS — Une ligne par ouverture du widget ; voir §SESSION-GRIST pour le procédé. */
export const TABLE_CONNEXIONS: DefTable = {
  id: "Connexions",
  colonnes: [
    { id: "Cle", type: "Text" },
    // Remplis par Grist lui-même au moment de la création : impossible à falsifier depuis le widget.
    { id: "Email", type: "Text", formuleCreation: "user.Email" },
    { id: "Nom", type: "Text", formuleCreation: "user.Name" },
    { id: "Debut", type: "DateTime:Europe/Paris" },
    { id: "DernierSignal", type: "DateTime:Europe/Paris" },
    { id: "Version", type: "Text" },
  ],
};

/**
 * §SCHEMA-AGENTS — Les membres de la division : identité, rôle, bureaux, et leurs réglages personnels
 * (colonne Parametres, en JSON, voir §REGLAGES-PARAMETRES).
 */
export const TABLE_AGENTS: DefTable = {
  id: "Agents",
  colonnes: [
    { id: "Email", type: "Text" },
    { id: "Prenom", type: "Text" },
    { id: "Nom", type: "Text" },
    choix("Role", ROLES),
    choix("Bureau", BUREAUX, true),
    { id: "Actif", type: "Bool" },
    // Ajoutée au lot 1 : sert à afficher les personnes dans les colonnes de référence de Grist.
    { id: "NomComplet", type: "Text", formule: '" ".join(x for x in [$Prenom, $Nom] if x)' },
    // Ajoutées au lot 2.
    { id: "Administrateur", type: "Bool" },
    choix("Genre", GENRES),
    // Jour et mois seulement (« 25/12 »), facultatif.
    { id: "Anniversaire", type: "Text" },
    // Ajoutée au lot 4 : réglages personnels en JSON (voir lib/parametres.ts).
    { id: "Parametres", type: "Text" },
    // Version 0.18.1 : numéro de poste (MiCollab, quatre chiffres), et retrait de l'organigramme.
    { id: "Poste", type: "Text" },
    { id: "HorsOrganigramme", type: "Bool" },
    // Version 0.29.0 (lot 19) : le statut choisi par la personne, en JSON (voir lib/statut.ts).
    { id: "Statut", type: "Text" },
  ],
};

/**
 * §SCHEMA-DOSSIERS — Le cœur de l'outil : un dossier, son bureau pilote, son responsable, ses personnes en appui,
 * son échéance et son avancement.
 */
export const TABLE_DOSSIERS: DefTable = {
  id: "Dossiers",
  colonnes: [
    { id: "Titre", type: "Text" },
    { id: "Description", type: "Text" },
    choix("Type", TYPES_DOSSIER),
    choix("BureauPilote", BUREAUX_PILOTES),
    { id: "Responsable", type: "Ref:Agents", affichage: "NomComplet" },
    { id: "Contributeurs", type: "RefList:Agents", affichage: "NomComplet" },
    { id: "Echeance", type: "Date" },
    choix("Avancement", AVANCEMENTS),
    { id: "Archive", type: "Bool" },
    { id: "CreePar", type: "Text", formuleCreation: "user.Email" },
    { id: "CreeLe", type: "DateTime:Europe/Paris" },
    // Ajoutée au lot 3.
    { id: "Etiquettes", type: "RefList:Etiquettes", affichage: "Nom" },
    // Ajoutée au lot 10 : météo donnée par l'équipe (☀️ ⛅ 🌧️).
    choix("Meteo", METEOS.map((m) => m.valeur)),
    // Ajoutées au lot 12 : modèle d'origine et édition précédente (dossiers annuels).
    { id: "Modele", type: "Ref:Modeles", affichage: "Titre" },
    { id: "Precedent", type: "Ref:Dossiers", affichage: "Titre" },
  ],
};

/** §SCHEMA-TACHES — Les étapes d'un dossier, chacune avec son responsable, son échéance et son avancement. */
export const TABLE_TACHES: DefTable = {
  id: "Taches",
  colonnes: [
    { id: "Dossier", type: "Ref:Dossiers", affichage: "Titre" },
    { id: "Titre", type: "Text" },
    { id: "Responsable", type: "Ref:Agents", affichage: "NomComplet" },
    { id: "Contributeurs", type: "RefList:Agents", affichage: "NomComplet" },
    { id: "Echeance", type: "Date" },
    choix("Avancement", AVANCEMENTS),
    { id: "Ordre", type: "Numeric" },
    { id: "CreePar", type: "Text", formuleCreation: "user.Email" },
    { id: "CreeLe", type: "DateTime:Europe/Paris" },
  ],
};

/**
 * §SCHEMA-HISTORIQUE — Le journal : une ligne par modification (qui, quand, avant, après). La mémoire des
 * dossiers et la matière première des indicateurs.
 */
export const TABLE_HISTORIQUE: DefTable = {
  id: "Historique",
  colonnes: [
    { id: "TableCible", type: "Text" },
    { id: "Ligne", type: "Int" },
    { id: "Champ", type: "Text" },
    { id: "Avant", type: "Text" },
    { id: "Apres", type: "Text" },
    { id: "Quand", type: "DateTime:Europe/Paris" },
    { id: "Par", type: "Text", formuleCreation: "user.Email" },
    // Ajoutée au lot 3 : dossier concerné, pour retrouver aussi les traces d'éléments supprimés.
    { id: "Dossier", type: "Int" },
  ],
};

/** §SCHEMA-ETIQUETTES — Les étiquettes : personnelles, d'équipe ou officielles (voir §ETIQUETTES-TYPES). */
export const TABLE_ETIQUETTES: DefTable = {
  id: "Etiquettes",
  colonnes: [
    { id: "Nom", type: "Text" },
    /** Nom sans majuscules ni accents : sert à éviter les doublons. */
    { id: "NomNormalise", type: "Text" },
    choix("Type", TYPES_ETIQUETTE),
    /** Étiquette officielle : bureau auquel elle appartient (1D, 2D ou Division). */
    choix("Portee", BUREAUX_PILOTES),
    choix("Couleur", COULEURS_ETIQUETTES),
    { id: "Auteur", type: "Text", formuleCreation: "user.Email" },
    { id: "CreeLe", type: "DateTime:Europe/Paris" },
  ],
};

export const TABLE_JALONS: DefTable = {
  id: "Jalons",
  colonnes: [
    { id: "Dossier", type: "Ref:Dossiers", affichage: "Titre" },
    { id: "Titre", type: "Text" },
    { id: "Date", type: "Date" },
    { id: "Note", type: "Text" },
    { id: "CreePar", type: "Text", formuleCreation: "user.Email" },
    { id: "CreeLe", type: "DateTime:Europe/Paris" },
  ],
};

/** Mini-tchat : une ligne par message (deux messages simultanés ne s'écrasent jamais). */
export const TABLE_MESSAGES: DefTable = {
  id: "Messages",
  colonnes: [
    /** Fil de discussion : « Dossiers:12 », « Taches:5 », « Jalons:3 » ou « Procedures:4 » (0.20.2). */
    { id: "Fil", type: "Text" },
    { id: "Dossier", type: "Ref:Dossiers", affichage: "Titre" },
    { id: "Auteur", type: "Text", formuleCreation: "user.Email" },
    { id: "Texte", type: "Text" },
    { id: "Quand", type: "DateTime:Europe/Paris" },
  ],
};

/** Dernière lecture de chaque fil par chaque personne : sert à la mention « Lu » et aux non-lus. */
export const TABLE_LECTURES: DefTable = {
  id: "Lectures",
  colonnes: [
    { id: "Lecteur", type: "Text", formuleCreation: "user.Email" },
    { id: "Fil", type: "Text" },
    { id: "DernierLu", type: "DateTime:Europe/Paris" },
  ],
};

/**
 * Une seule ligne, modifiée à chaque écriture du widget. Le widget est rattaché à cette table
 * dans Grist : chaque modification d'un collègue le prévient, et il se met à jour.
 */
export const TABLE_SIGNAL: DefTable = {
  id: "Signal",
  colonnes: [
    { id: "Quand", type: "DateTime:Europe/Paris" },
    /**
     * Version 0.20.2 : le canal « direct » de l'édition à plusieurs. Une frappe dans une procédure
     * touche cette colonne, pas Quand : les postes ne relisent alors que le journal de la
     * procédure, et non toutes les tables (§DONNEES-DIRECT).
     */
    { id: "Direct", type: "Text" },
  ],
};

/** Réglages communs à toute la division (adresse de l'application…), gérés par l'administrateur. */
export const TABLE_CONFIGURATION: DefTable = {
  id: "Configuration",
  colonnes: [
    { id: "Cle", type: "Text" },
    { id: "Valeur", type: "Text" },
  ],
};

/**
 * Situations (lot 5) : « à envoyer », « en attente de signature »… Plusieurs peuvent être actives
 * en même temps ; une situation est active tant que sa fin n'est pas renseignée. Base des
 * indicateurs de temps d'attente.
 */
export const TABLE_SITUATIONS: DefTable = {
  id: "Situations",
  colonnes: [
    { id: "Dossier", type: "Ref:Dossiers", affichage: "Titre" },
    /** Vide si la situation porte sur le dossier lui-même. */
    { id: "Tache", type: "Ref:Taches", affichage: "Titre" },
    choix("Type", SITUATIONS),
    { id: "Debut", type: "DateTime:Europe/Paris" },
    { id: "Fin", type: "DateTime:Europe/Paris" },
    /** Personne de la division visée (signature, validation, demande à un collègue). */
    { id: "AupresAgent", type: "Ref:Agents", affichage: "NomComplet" },
    /** Interlocuteur extérieur (mairie, rectorat…). */
    { id: "AupresExterne", type: "Text" },
    { id: "Demande", type: "Text" },
    { id: "CreePar", type: "Text", formuleCreation: "user.Email" },
    { id: "CloturePar", type: "Text" },
  ],
};

/** Notifications (lot 5) : une ligne par destinataire. Seul le destinataire les marque comme lues. */
export const TABLE_NOTIFICATIONS: DefTable = {
  id: "Notifications",
  colonnes: [
    { id: "Destinataire", type: "Ref:Agents", affichage: "NomComplet" },
    choix("Type", TYPES_NOTIFICATION),
    { id: "Titre", type: "Text" },
    { id: "Texte", type: "Text" },
    /** Page à ouvrir (« #/dossiers/12 »). */
    { id: "Lien", type: "Text" },
    { id: "Dossier", type: "Int" },
    /** Clé unique des notifications automatiques (échéances), contre les doublons. */
    { id: "Cle", type: "Text" },
    /** Modifications regroupées : nombre de changements depuis la dernière lecture. */
    { id: "Nombre", type: "Int" },
    { id: "Lue", type: "Bool" },
    { id: "Auteur", type: "Text", formuleCreation: "user.Email" },
    { id: "CreeLe", type: "DateTime:Europe/Paris" },
    /** Lot 7 : le destinataire a dit merci (affiché sur la notification). */
    { id: "Remercie", type: "Bool" },
  ],
};

/**
 * Blagues du bouton « Une pause ? » (lot 7). Toute l'équipe peut en ajouter directement dans
 * Grist ; cocher « Masquee » la retire du tirage sans la supprimer (une nouvelle ligne est donc
 * active d'office).
 */
export const TABLE_BLAGUES: DefTable = {
  id: "Blagues",
  colonnes: [
    { id: "Debut", type: "Text" },
    { id: "Milieu", type: "Text" },
    { id: "Chute", type: "Text" },
    choix("Theme", THEMES_BLAGUES),
    { id: "Masquee", type: "Bool" },
    /** Rôles qui la verront plus souvent (ex. « Chef de division »). */
    choix("PlusSouventPour", ROLES, true),
    { id: "Auteur", type: "Text", formuleCreation: "user.Email" },
  ],
};

/**
 * Lot 9 : retours des agents (« Un avis, un souci ? »). Le contexte technique est joint
 * automatiquement ; l'administrateur répond depuis l'espace technicien.
 */
export const TABLE_RETOURS: DefTable = {
  id: "Retours",
  colonnes: [
    choix("Type", TYPES_RETOUR),
    { id: "Texte", type: "Text" },
    { id: "Page", type: "Text" },
    { id: "Contexte", type: "Text" },
    { id: "Auteur", type: "Text", formuleCreation: "user.Email" },
    { id: "CreeLe", type: "DateTime:Europe/Paris" },
    choix("Statut", STATUTS_RETOUR),
    { id: "Reponse", type: "Text" },
    /** 0.31.0 : pour une idée, la page qu'elle concerne (ou « Une nouvelle page ») et son thème. */
    { id: "PageConcernee", type: "Text" },
    { id: "Theme", type: "Text" },
    /** 0.31.0 : l'étape de la feuille de route née de cette idée. */
    { id: "Etape", type: "Int" },
  ],
};

/**
 * Lot 9 : journal des erreurs, anonyme (aucune personne n'y figure). Une même erreur sur la même
 * page et la même version est regroupée sur une ligne (Nombre).
 */
export const TABLE_ERREURS: DefTable = {
  id: "Erreurs",
  colonnes: [
    { id: "Cle", type: "Text" },
    { id: "Message", type: "Text" },
    { id: "Pile", type: "Text" },
    { id: "Page", type: "Text" },
    { id: "Version", type: "Text" },
    { id: "Navigateur", type: "Text" },
    { id: "Premiere", type: "DateTime:Europe/Paris" },
    { id: "Derniere", type: "DateTime:Europe/Paris" },
    { id: "Nombre", type: "Int" },
  ],
};

/**
 * Lot 9 : statistiques d'usage anonymes. Chaque ouverture de l'outil compte ses opérations sous un
 * identifiant tiré au hasard (jamais relié à une personne) ; l'espace technicien regroupe ensuite
 * les lignes par jour.
 */
export const TABLE_USAGE: DefTable = {
  id: "Usage",
  colonnes: [
    { id: "Jour", type: "Text" },
    { id: "Session", type: "Text" },
    { id: "Operation", type: "Text" },
    { id: "Nombre", type: "Int" },
    { id: "DureeTotale", type: "Numeric" },
    { id: "DureeMax", type: "Numeric" },
    /** Répartition par heure de la journée (24 nombres, JSON). */
    { id: "Heures", type: "Text" },
  ],
};

/**
 * Lot 9 : dossiers archivés, compressés en JSON (le dossier, ses tâches, jalons, situations,
 * messages et son journal). Consultables dans l'outil et restaurables.
 */
export const TABLE_ARCHIVES: DefTable = {
  id: "Archives",
  colonnes: [
    { id: "DossierOrigine", type: "Int" },
    { id: "Titre", type: "Text" },
    { id: "AnneeScolaire", type: "Text" },
    { id: "BureauPilote", type: "Text" },
    { id: "Responsable", type: "Text" },
    { id: "Avancement", type: "Text" },
    { id: "Donnees", type: "Text" },
    { id: "ArchiveLe", type: "DateTime:Europe/Paris" },
    { id: "ArchivePar", type: "Text", formuleCreation: "user.Email" },
  ],
};

/** Lot 11 : tableaux de congés (une période chacun), validés par le chef de division. */
export const TABLE_PERIODES: DefTable = {
  id: "Periodes",
  colonnes: [
    { id: "Titre", type: "Text" },
    { id: "Debut", type: "Date" },
    { id: "Fin", type: "Date" },
    /** Nombre minimum de présents ; 0 = réglage commun (Configuration « SeuilPresents »). */
    { id: "Seuil", type: "Int" },
    choix("Statut", STATUTS_PERIODE),
    { id: "ValideePar", type: "Text" },
    { id: "ValideeLe", type: "DateTime:Europe/Paris" },
    { id: "CreePar", type: "Text", formuleCreation: "user.Email" },
    { id: "CreeLe", type: "DateTime:Europe/Paris" },
  ],
};

/** Lot 11 : une ligne par demi-journée de congé. */
export const TABLE_CONGES: DefTable = {
  id: "Conges",
  colonnes: [
    { id: "Agent", type: "Ref:Agents", affichage: "NomComplet" },
    { id: "Jour", type: "Date" },
    choix("Moment", MOMENTS_JOURNEE),
    { id: "PosePar", type: "Text", formuleCreation: "user.Email" },
    { id: "PoseLe", type: "DateTime:Europe/Paris" },
  ],
};

/** Lot 11 : indisponibilités longues, sans motif (jamais affiché ni enregistré). */
export const TABLE_INDISPONIBILITES: DefTable = {
  id: "Indisponibilites",
  colonnes: [
    { id: "Agent", type: "Ref:Agents", affichage: "NomComplet" },
    { id: "Debut", type: "Date" },
    { id: "Fin", type: "Date" },
    { id: "CreePar", type: "Text", formuleCreation: "user.Email" },
  ],
};

/** Lot 11 : fermetures de service et ponts (les jours fériés légaux sont calculés par l'outil). */
export const TABLE_FERMETURES: DefTable = {
  id: "Fermetures",
  colonnes: [
    { id: "Jour", type: "Date" },
    { id: "Libelle", type: "Text" },
    { id: "CreePar", type: "Text", formuleCreation: "user.Email" },
    /** Lot 13 : dernier jour d'une fermeture sur plusieurs jours (vide : un seul jour). */
    { id: "JourFin", type: "Date" },
  ],
};

/** Lot 11 : événements du calendrier de la division. */
export const TABLE_EVENEMENTS: DefTable = {
  id: "Evenements",
  colonnes: [
    { id: "Titre", type: "Text" },
    { id: "Jour", type: "Date" },
    { id: "JourFin", type: "Date" },
    /** Heures au format « 09:30 » ; vides pour une journée entière. */
    { id: "HeureDebut", type: "Text" },
    { id: "HeureFin", type: "Text" },
    { id: "Lieu", type: "Text" },
    { id: "Description", type: "Text" },
    choix("Bureau", BUREAUX_PILOTES),
    { id: "Participants", type: "RefList:Agents", affichage: "NomComplet" },
    { id: "Dossier", type: "Ref:Dossiers", affichage: "Titre" },
    { id: "CreePar", type: "Text", formuleCreation: "user.Email" },
    { id: "CreeLe", type: "DateTime:Europe/Paris" },
    /** Lot 13 : lien de la visioconférence (Visio de l'État, Teams…). */
    { id: "LienVisio", type: "Text" },
  ],
};

/**
 * Lot 14 : corrections et compléments de l'annuaire, champ par champ (civilité et nom de la
 * personne responsable, téléphone, courriel, site, note). La dernière valeur d'un champ l'emporte ;
 * les précédentes restent comme historique.
 */
export const TABLE_ANNUAIRE: DefTable = {
  id: "Annuaire",
  colonnes: [
    /** « uai:0280059M » ou « mairie:<identifiant Service-Public> ». */
    { id: "Cle", type: "Text" },
    { id: "Champ", type: "Text" },
    { id: "Valeur", type: "Text" },
    { id: "MajLe", type: "DateTime:Europe/Paris" },
    { id: "MajPar", type: "Text" },
  ],
};

/**
 * Lot 15 : secteurs de collège par commune, importés du fichier « Montants CM2 par secteur de CLG »
 * (une ligne par collège et par commune, pour une rentrée). Sert à la couche « Secteurs » de la carte.
 */
export const TABLE_SECTEURS: DefTable = {
  id: "Secteurs",
  colonnes: [
    /** Rentrée scolaire du fichier : « RS 2026 ». */
    { id: "Annee", type: "Text" },
    { id: "CodeCommune", type: "Text" },
    { id: "Commune", type: "Text" },
    { id: "College", type: "Text" },
    { id: "UAI", type: "Text" },
    { id: "Effectif", type: "Numeric" },
    /** « secteur » ou « hors-secteur » (élèves des écoles hors secteur, rattachés par leur adresse). */
    { id: "Origine", type: "Text" },
  ],
};

/** Lot 12 : modèles de dossiers annuels (la structure, sans les dates de l'année). */
export const TABLE_MODELES: DefTable = {
  id: "Modeles",
  colonnes: [
    { id: "Titre", type: "Text" },
    { id: "Description", type: "Text" },
    choix("Type", TYPES_DOSSIER),
    choix("BureauPilote", BUREAUX_PILOTES),
    { id: "Etiquettes", type: "RefList:Etiquettes", affichage: "Nom" },
    /** Échéance de référence (celle du dossier d'origine), décalée à chaque nouvelle édition. */
    { id: "Echeance", type: "Date" },
    /** Numéro du dossier d'origine (simple nombre : la table Modeles est créée avant Dossiers). */
    { id: "DossierSource", type: "Int" },
    { id: "CreePar", type: "Text", formuleCreation: "user.Email" },
    { id: "CreeLe", type: "DateTime:Europe/Paris" },
  ],
};

export const TABLE_MODELES_TACHES: DefTable = {
  id: "ModelesTaches",
  colonnes: [
    { id: "Modele", type: "Ref:Modeles", affichage: "Titre" },
    { id: "Titre", type: "Text" },
    { id: "Ordre", type: "Numeric" },
    { id: "Echeance", type: "Date" },
  ],
};

export const TABLE_MODELES_JALONS: DefTable = {
  id: "ModelesJalons",
  colonnes: [
    { id: "Modele", type: "Ref:Modeles", affichage: "Titre" },
    { id: "Titre", type: "Text" },
    { id: "Date", type: "Date" },
    { id: "Note", type: "Text" },
  ],
};

/** Lot 12 : liens d'un dossier ou d'une tâche (Docs, Tchap, sites…). */
export const TABLE_LIENS: DefTable = {
  id: "Liens",
  colonnes: [
    { id: "Dossier", type: "Ref:Dossiers", affichage: "Titre" },
    { id: "Tache", type: "Ref:Taches", affichage: "Titre" },
    { id: "Titre", type: "Text" },
    { id: "Adresse", type: "Text" },
    { id: "CreePar", type: "Text", formuleCreation: "user.Email" },
    { id: "CreeLe", type: "DateTime:Europe/Paris" },
  ],
};

/** Lot 12 : pièces jointes (une ligne par fichier, rangé dans les pièces jointes Grist). */
export const TABLE_PIECES_JOINTES: DefTable = {
  id: "PiecesJointes",
  colonnes: [
    { id: "Dossier", type: "Ref:Dossiers", affichage: "Titre" },
    { id: "Tache", type: "Ref:Taches", affichage: "Titre" },
    { id: "Fichier", type: "Attachments" },
    { id: "Nom", type: "Text" },
    { id: "Taille", type: "Int" },
    { id: "TypeMime", type: "Text" },
    { id: "AjoutePar", type: "Text", formuleCreation: "user.Email" },
    { id: "AjouteLe", type: "DateTime:Europe/Paris" },
    /** Version 0.20.1 : le texte du document (lu ou reconnu), pour la recherche. */
    { id: "Texte", type: "Text" },
    /** Ce que l'outil en a fait (« Texte reconnu · 8,4 Mo → 1,2 Mo »). */
    { id: "Traitement", type: "Text" },
  ],
};

/**
 * Lot 12 : clés des envois faits par l'outil. Une modification gardée sur le poste pendant une
 * coupure de réseau porte une clé unique ; si elle figure ici, elle est déjà enregistrée et
 * n'est pas renvoyée (jamais de doublon). Les clés de plus de 30 jours sont effacées.
 */
export const TABLE_ENVOIS: DefTable = {
  id: "Envois",
  colonnes: [
    { id: "Cle", type: "Text" },
    { id: "Quand", type: "DateTime:Europe/Paris" },
  ],
};

/**
 * §SCHEMA-COURRIERS — Lot 16 : les modèles de courrier de l'équipe (publipostage).
 *
 * Un modèle est soit un texte rédigé dans l'outil (Objet, Texte, Signature), soit un fichier Word
 * rangé en pièce jointe. Les correspondances (JSON) relient les champs inconnus d'un ancien
 * modèle Word aux champs de l'outil, pour ne pas les redemander à chaque fois. L'expéditeur et le
 * lieu, communs à tous les courriers, vivent dans Configuration (§COURRIERS-REGLAGES).
 */
export const TABLE_COURRIERS: DefTable = {
  id: "Courriers",
  colonnes: [
    { id: "Titre", type: "Text" },
    choix("Source", ["Texte", "Word"]),
    /** Catégorie de destinataires habituelle (« mairie », « ecole »…), proposée à l'ouverture. */
    { id: "Destinataires", type: "Text" },
    { id: "ParCommune", type: "Bool" },
    { id: "Objet", type: "Text" },
    { id: "Texte", type: "Text" },
    { id: "Signature", type: "Text" },
    { id: "Fichier", type: "Attachments" },
    { id: "NomFichier", type: "Text" },
    { id: "Correspondances", type: "Text" },
    { id: "CreePar", type: "Text", formuleCreation: "user.Email" },
    { id: "MajLe", type: "DateTime:Europe/Paris" },
    { id: "MajPar", type: "Text" },
  ],
};

/**
 * §SCHEMA-CORRECTEUR — Lot 18 : le dictionnaire de la division et les contestations.
 *
 * Un mot ajouté au dictionnaire n'est plus signalé, pour personne. Une contestation garde la règle
 * contestée, le passage, le motif et, une fois tranchée par le chef de division ou l'administrateur,
 * la décision : une règle « écartée » ne s'applique plus à personne. Le passage cité est court
 * (la phrase, 300 caractères au plus) : il sert à comprendre, non à archiver les courriers.
 */
export const TABLE_DICTIONNAIRE: DefTable = {
  id: "Dictionnaire",
  colonnes: [
    { id: "Mot", type: "Text" },
    { id: "AjoutePar", type: "Text", formuleCreation: "user.Email" },
    { id: "AjouteLe", type: "DateTime:Europe/Paris" },
  ],
};

export const TABLE_CONTESTATIONS: DefTable = {
  id: "Contestations",
  colonnes: [
    { id: "Regle", type: "Text" },
    { id: "Titre", type: "Text" },
    { id: "Extrait", type: "Text" },
    { id: "Passage", type: "Text" },
    choix("Motif", ["Pas une faute ici", "Règle inadaptée à la division", "Autre"]),
    { id: "Commentaire", type: "Text" },
    { id: "Par", type: "Text", formuleCreation: "user.Email" },
    { id: "Le", type: "DateTime:Europe/Paris" },
    choix("Decision", ["Règle écartée", "Règle maintenue"]),
    { id: "Reponse", type: "Text" },
    { id: "DecidePar", type: "Text" },
    { id: "DecideLe", type: "DateTime:Europe/Paris" },
  ],
};

/**
 * §SCHEMA-REGISTRE — Lot 16 (version 0.20.0) : le registre du courrier départ (§REGISTRE).
 * Une ligne ne se supprime jamais (le numéro est son rang dans l'année) ; le circuit de signature
 * est gardé en JSON (état, moment, auteur de chaque passage).
 */
export const TABLE_REGISTRE: DefTable = {
  id: "Registre",
  colonnes: [
    { id: "Numero", type: "Text", formule: FORMULE_NUMERO },
    { id: "Annee", type: "Int" },
    { id: "Objet", type: "Text" },
    choix("Nature", NATURES),
    { id: "Destinataires", type: "Text" },
    { id: "NbDestinataires", type: "Int" },
    { id: "Dossier", type: "Ref:Dossiers", affichage: "Titre" },
    { id: "Redacteur", type: "Text", formuleCreation: "user.Email" },
    { id: "Le", type: "DateTime:Europe/Paris" },
    { id: "Signataire", type: "Text" },
    choix("Etat", ETATS),
    { id: "Circuit", type: "Text" },
    { id: "Fichier", type: "Attachments" },
    { id: "Courrier", type: "Ref:Courriers", affichage: "Titre" },
    { id: "Note", type: "Text" },
  ],
};

/**
 * §SCHEMA-PROCEDURES — Version 0.20.2 : la bibliothèque de procédures (§PROCEDURES). La ligne
 * d'une procédure garde une photo du texte (Contenu, à la version Version, jusqu'à la ligne Marque
 * du journal) ; le texte de départ (Initial) permet de rejouer tout l'historique. Les validations
 * sont gardées en JSON (moment, auteur, version validée).
 */
export const TABLE_PROCEDURES: DefTable = {
  id: "Procedures",
  colonnes: [
    { id: "Titre", type: "Text" },
    { id: "Resume", type: "Text" },
    choix("Bureau", BUREAUX_PROCEDURE),
    { id: "Contenu", type: "Text" },
    { id: "Texte", type: "Text" },
    { id: "Version", type: "Int" },
    { id: "Marque", type: "Int" },
    { id: "Initial", type: "Text" },
    { id: "Validations", type: "Text" },
    { id: "CreePar", type: "Text", formuleCreation: "user.Email" },
    { id: "CreeLe", type: "DateTime:Europe/Paris" },
    { id: "ModifieePar", type: "Text" },
    { id: "ModifieeLe", type: "DateTime:Europe/Paris" },
    { id: "Archivee", type: "Bool" },
    /** 0.20.3 : « Procédure » ou « Document » (vide : procédure, pour les lignes d'avant). */
    choix("Nature", NATURES_ECRIT),
  ],
};

/**
 * Le journal de l'édition à plusieurs : une ligne par envoi d'un poste, avec la version sur
 * laquelle ses étapes ont été faites (§PROCEDURES-JOURNAL). Ne supprimez aucune ligne : le texte
 * se reconstruit à partir d'elles.
 */
export const TABLE_ETAPES_PROCEDURES: DefTable = {
  id: "EtapesProcedures",
  colonnes: [
    { id: "Procedure", type: "Ref:Procedures", affichage: "Titre" },
    { id: "Base", type: "Int" },
    { id: "Etapes", type: "Text" },
    { id: "Client", type: "Text" },
    { id: "Auteur", type: "Text", formuleCreation: "user.Email" },
    { id: "Moment", type: "DateTime:Europe/Paris" },
  ],
};

/** Qui a une procédure ouverte, et où est son curseur. Lignes éphémères : l'outil les efface. */
export const TABLE_PRESENCES_PROCEDURES: DefTable = {
  id: "PresencesProcedures",
  colonnes: [
    { id: "Procedure", type: "Ref:Procedures", affichage: "Titre" },
    { id: "Email", type: "Text", formuleCreation: "user.Email" },
    { id: "Client", type: "Text" },
    { id: "Selection", type: "Text" },
    { id: "Moment", type: "DateTime:Europe/Paris" },
  ],
};

/**
 * §SCHEMA-CLASSEURS — Version 0.111.0 : les classeurs de « Calculer » (§CLASSEUR-ATELIER). La table Classeurs n'a que
 * la fiche de chacun : elle est lue à l'ouverture de l'outil, elle doit rester légère. Le contenu est dans
 * PhotosClasseurs (l'état complet, compressé, en morceaux) et EtapesClasseurs (chaque geste depuis, dans l'ordre).
 * Ne supprimez aucune ligne à la main : un classeur se reconstruit à partir d'elles.
 */
export const TABLE_CLASSEURS: DefTable = {
  id: "Classeurs",
  colonnes: [
    { id: "Titre", type: "Text" },
    /** « Classeur » ou « Modèle » (vide : classeur). */
    choix("Nature", ["Classeur", "Modèle"]),
    /** Les noms des feuilles, pour la recherche et la liste. */
    { id: "Feuilles", type: "Text" },
    { id: "Cases", type: "Int" },
    /** La dernière ligne du journal comprise dans la dernière photo. */
    { id: "Marque", type: "Int" },
    /** La première ligne de cette photo, dans PhotosClasseurs. */
    { id: "Photo", type: "Int" },
    /** Le fichier importé, gardé tel quel, et ce qui n'a pas pu en être repris. */
    { id: "Origine", type: "Attachments" },
    { id: "OrigineNom", type: "Text" },
    { id: "Reserves", type: "Text" },
    { id: "CreePar", type: "Text", formuleCreation: "user.Email" },
    { id: "CreeLe", type: "DateTime:Europe/Paris" },
    { id: "ModifieePar", type: "Text" },
    { id: "ModifieeLe", type: "DateTime:Europe/Paris" },
    { id: "Archivee", type: "Bool" },
  ],
};
export const TABLE_PHOTOS_CLASSEURS: DefTable = {
  id: "PhotosClasseurs",
  colonnes: [
    { id: "Classeur", type: "Ref:Classeurs", affichage: "Titre" },
    { id: "Marque", type: "Int" },
    { id: "Morceau", type: "Int" },
    { id: "Total", type: "Int" },
    { id: "Contenu", type: "Text" },
    { id: "Auteur", type: "Text", formuleCreation: "user.Email" },
    { id: "Moment", type: "DateTime:Europe/Paris" },
  ],
};
export const TABLE_ETAPES_CLASSEURS: DefTable = {
  id: "EtapesClasseurs",
  colonnes: [
    { id: "Classeur", type: "Ref:Classeurs", affichage: "Titre" },
    { id: "Base", type: "Int" },
    { id: "Gestes", type: "Text" },
    { id: "Quoi", type: "Text" },
    { id: "Client", type: "Text" },
    { id: "Envoi", type: "Int" },
    { id: "Auteur", type: "Text", formuleCreation: "user.Email" },
    { id: "Moment", type: "DateTime:Europe/Paris" },
  ],
};
/** Qui a un classeur ouvert, et quelle case y est choisie. Lignes éphémères : l'outil les efface. */
export const TABLE_PRESENCES_CLASSEURS: DefTable = {
  id: "PresencesClasseurs",
  colonnes: [
    { id: "Classeur", type: "Ref:Classeurs", affichage: "Titre" },
    { id: "Email", type: "Text", formuleCreation: "user.Email" },
    { id: "Client", type: "Text" },
    { id: "Selection", type: "Text" },
    { id: "Moment", type: "DateTime:Europe/Paris" },
  ],
};

/**
 * §SCHEMA-IMAGES — Version 0.21.0 : les images des écrits (et le bloc-marque du papier à en-tête,
 * rattaché à aucune procédure). Le texte ne garde que le numéro de la pièce jointe ; cette table la
 * tient dans une colonne « Pièces jointes », sans quoi Grist effacerait un jour un fichier qu'aucune
 * ligne n'utilise.
 */
export const TABLE_IMAGES_ECRITS: DefTable = {
  id: "ImagesEcrits",
  colonnes: [
    { id: "Procedure", type: "Ref:Procedures", affichage: "Titre" },
    { id: "Fichier", type: "Attachments" },
    { id: "Nom", type: "Text" },
    { id: "LargeurPx", type: "Int" },
    { id: "HauteurPx", type: "Int" },
    { id: "AjoutePar", type: "Text", formuleCreation: "user.Email" },
    { id: "AjouteLe", type: "DateTime:Europe/Paris" },
  ],
};

/**
 * §SCHEMA-REPERES — Version 0.26.0 (lot 17a) : les repères, ces pointeurs vers un endroit précis de
 * l'outil (une fiche de l'annuaire, une vue de la carte, un dossier, un document…), et les listes
 * où on les range (§REPERES).
 *  - Listes : favoris d'un agent (Favoris coché, une par personne), listes nommées, personnelles ou
 *    partagées avec l'équipe.
 *  - Reperes : ce qui est désigné, une ligne par chose (la clé l'identifie : « fiche:uai:0280001A »),
 *    avec le titre et le détail de son dernier affichage, gardés pour le jour où elle disparaîtrait
 *    (une école qui ferme reste lisible dans un dossier clos).
 *  - Placements : où un repère est rangé : une liste, le contexte d'un dossier (global), d'une tâche
 *    ou d'un jalon (local), ou d'un modèle de dossier ; avec une note et un ordre.
 */
export const TABLE_LISTES: DefTable = {
  id: "Listes",
  colonnes: [
    { id: "Nom", type: "Text" },
    { id: "Proprietaire", type: "Text", formuleCreation: "user.Email" },
    { id: "Partagee", type: "Bool" },
    { id: "Favoris", type: "Bool" },
    { id: "Ordre", type: "Numeric" },
    { id: "Description", type: "Text" },
    { id: "CreeLe", type: "DateTime:Europe/Paris" },
  ],
};

export const TABLE_REPERES: DefTable = {
  id: "Reperes",
  colonnes: [
    { id: "Cle", type: "Text" },
    { id: "Type", type: "Text" },
    { id: "Cible", type: "Text" },
    { id: "Titre", type: "Text" },
    { id: "Detail", type: "Text" },
    { id: "CreePar", type: "Text", formuleCreation: "user.Email" },
    { id: "CreeLe", type: "DateTime:Europe/Paris" },
  ],
};

export const TABLE_PLACEMENTS: DefTable = {
  id: "Placements",
  colonnes: [
    { id: "Repere", type: "Ref:Reperes", affichage: "Titre" },
    { id: "Liste", type: "Ref:Listes", affichage: "Nom" },
    { id: "Dossier", type: "Ref:Dossiers", affichage: "Titre" },
    { id: "Tache", type: "Ref:Taches", affichage: "Titre" },
    { id: "Jalon", type: "Ref:Jalons", affichage: "Titre" },
    { id: "Modele", type: "Ref:Modeles", affichage: "Titre" },
    { id: "Note", type: "Text" },
    { id: "Ordre", type: "Numeric" },
    { id: "AjoutePar", type: "Text", formuleCreation: "user.Email" },
    { id: "AjouteLe", type: "DateTime:Europe/Paris" },
  ],
};

/**
 * §SCHEMA-TCHAT — Version 0.27.0 (lot 17b) : la messagerie chiffrée de bout en bout (§CHIFFREMENT,
 * §TCHAT). Rien ici ne se lit en clair : clés publiques, enveloppes et messages chiffrés. Restent
 * lisibles, comme dans toute messagerie : qui est membre de quelle conversation, qui a écrit et
 * quand, jusqu'où chacun a lu.
 */
export const TABLE_CLES_POSTES: DefTable = {
  id: "ClesPostes",
  colonnes: [
    { id: "Agent", type: "Ref:Agents", affichage: "Nom" },
    { id: "Email", type: "Text", formuleCreation: "user.Email" },
    { id: "Nature", type: "Text" },
    { id: "Nom", type: "Text" },
    { id: "Publique", type: "Text" },
    { id: "PriveeChiffree", type: "Text" },
    { id: "Etat", type: "Text" },
    { id: "CreeLe", type: "DateTime:Europe/Paris" },
    { id: "ConfirmePar", type: "Text" },
    { id: "ConfirmeLe", type: "DateTime:Europe/Paris" },
  ],
};

export const TABLE_CONVERSATIONS: DefTable = {
  id: "Conversations",
  colonnes: [
    { id: "Nature", type: "Text" },
    { id: "NomChiffre", type: "Text" },
    { id: "Membres", type: "RefList:Agents" },
    { id: "Version", type: "Int" },
    { id: "CreePar", type: "Text", formuleCreation: "user.Email" },
    { id: "CreeLe", type: "DateTime:Europe/Paris" },
    { id: "DernierMessage", type: "DateTime:Europe/Paris" },
  ],
};

export const TABLE_ENVELOPPES: DefTable = {
  id: "Enveloppes",
  colonnes: [
    { id: "Conversation", type: "Ref:Conversations" },
    { id: "Version", type: "Int" },
    { id: "Poste", type: "Ref:ClesPostes" },
    { id: "Contenu", type: "Text" },
  ],
};

export const TABLE_MESSAGES_TCHAT: DefTable = {
  id: "MessagesTchat",
  colonnes: [
    { id: "Conversation", type: "Ref:Conversations" },
    { id: "Version", type: "Int" },
    { id: "Auteur", type: "Text", formuleCreation: "user.Email" },
    { id: "Quand", type: "DateTime:Europe/Paris" },
    { id: "VisibleLe", type: "DateTime:Europe/Paris" },
    { id: "Contenu", type: "Text" },
    { id: "Supprime", type: "Bool" },
  ],
};

export const TABLE_LECTURES_TCHAT: DefTable = {
  id: "LecturesTchat",
  colonnes: [
    { id: "Conversation", type: "Ref:Conversations" },
    { id: "Agent", type: "Ref:Agents", affichage: "Nom" },
    { id: "DernierLu", type: "Int" },
    { id: "Quand", type: "DateTime:Europe/Paris" },
  ],
};

/**
 * 0.30.0 : le constat des effectifs des écoles, une ligne par école et par rentrée (§CONSTAT). Les
 * colonnes de données viennent de COLONNES_CONSTAT (lib/constat.ts), source unique.
 */
export const TABLE_CONSTATS: DefTable = {
  id: "Constats",
  colonnes: [
    /** « 2026-2027 ». */
    { id: "Rentree", type: "Text" },
    ...COLONNES_CONSTAT.map((c) => ({ id: c.colonne, type: c.nombre ? "Numeric" : "Text" })),
    /** Le fichier d'où vient la ligne. */
    { id: "Source", type: "Text" },
    { id: "ImporteLe", type: "DateTime:Europe/Paris" },
    { id: "ImportePar", type: "Text" },
  ],
};

/**
 * 0.35.2 : les prévisions d'effectifs des directeurs, une ligne par école et par rentrée (§PREVISIONS).
 */
export const TABLE_PREVISIONS: DefTable = {
  id: "Previsions",
  colonnes: [
    /** « 2027-2028 ». */
    { id: "Rentree", type: "Text" },
    { id: "UAI", type: "Text" },
    ...["TPS", "PS", "MS", "GS", "CP", "CE1", "CE2", "CM1", "CM2", "ULIS", "UEMA", "Total", "Classes"].map((id) => ({ id, type: "Numeric" })),
    { id: "Source", type: "Text" },
    { id: "ImporteLe", type: "DateTime:Europe/Paris" },
    { id: "ImportePar", type: "Text" },
  ],
};

/**
 * 0.35.2 : les « photos » des projections de la carte scolaire (§PHOTOS) : une campagne figée, pour
 * la comparer plus tard au calcul du moment. Le contenu est un JSON (une ligne par école).
 */
export const TABLE_PHOTOS: DefTable = {
  id: "PhotosCarteScolaire",
  colonnes: [
    { id: "Nom", type: "Text" },
    /** La rentrée projetée, « 2027-2028 ». */
    { id: "Rentree", type: "Text" },
    { id: "Contenu", type: "Text" },
    { id: "CreeLe", type: "DateTime:Europe/Paris" },
    { id: "CreePar", type: "Text" },
  ],
};

/**
 * 0.40.0 : les scénarios de mesures de la carte scolaire (§SCENARIOS), partagés par l'équipe : les
 * ouvertures et fermetures simulées (JSON, UAI → nombre de classes) et l'ajustement global.
 */
export const TABLE_SCENARIOS: DefTable = {
  id: "ScenariosCarteScolaire",
  colonnes: [
    { id: "Nom", type: "Text" },
    /** La rentrée visée, « 2027-2028 ». */
    { id: "Rentree", type: "Text" },
    { id: "Mesures", type: "Text" },
    { id: "Reserve", type: "Numeric" },
    { id: "Commentaire", type: "Text" },
    { id: "ModifieLe", type: "DateTime:Europe/Paris" },
    { id: "ModifiePar", type: "Text" },
    { id: "CreePar", type: "Text" },
  ],
};

/**
 * 0.41.0 : les naissances par commune importées à la main (§NAISSANCES), quand l'Insee n'est pas
 * joignable depuis le réseau : une ligne par commune et par année.
 */
export const TABLE_NAISSANCES: DefTable = {
  id: "Naissances",
  colonnes: [
    { id: "Commune", type: "Text" },
    { id: "Annee", type: "Int" },
    { id: "Naissances", type: "Numeric" },
    { id: "ImporteLe", type: "DateTime:Europe/Paris" },
    { id: "ImportePar", type: "Text" },
  ],
};

/**
 * 0.41.1 : les élèves de CM2 affectés à chaque collège par un fichier Secto (§SECTO) : des nombres
 * seulement, une ligne par fichier, collège et rentrée.
 */
export const TABLE_AFFECTATIONS_SECTO: DefTable = {
  id: "AffectationsSecto",
  colonnes: [
    /** La rentrée des 6e, « 2027-2028 ». */
    { id: "Rentree", type: "Text" },
    /** Le libellé du collège dans Secto, et le collège publié qui lui correspond. */
    { id: "College", type: "Text" },
    { id: "UAICollege", type: "Text" },
    { id: "Eleves", type: "Numeric" },
    { id: "Fichier", type: "Text" },
    { id: "ImporteLe", type: "DateTime:Europe/Paris" },
    { id: "ImportePar", type: "Text" },
  ],
};

/**
 * 0.80.0 (lot 23) : la sectorisation des collèges rue par rue, importée du fichier du Conseil
 * départemental (§SECTO-RUES). Une ligne par portion de rue et par rentrée ; données publiques.
 */
export const TABLE_SECTO_RUES: DefTable = {
  id: "SectoRues",
  colonnes: [
    /** La rentrée de la sectorisation, « 2027-2028 ». */
    { id: "Rentree", type: "Text" },
    { id: "CodeCommune", type: "Text" },
    { id: "Commune", type: "Text" },
    { id: "CodePostal", type: "Text" },
    /** La voie, type en toutes lettres (« RUE DE CIVRY ») ; les numéros tels qu'écrits (« 37 bis »). */
    { id: "Voie", type: "Text" },
    { id: "NumDebut", type: "Text" },
    { id: "NumFin", type: "Text" },
    /** « P » (pairs), « I » (impairs) ou « PI » (les deux). */
    { id: "Parite", type: "Text" },
    { id: "Ecole", type: "Text" },
    /** Le collège tel que le Département l'écrit, sans la commune, et le collège publié retenu. */
    { id: "College", type: "Text" },
    { id: "UAICollege", type: "Text" },
    { id: "Fichier", type: "Text" },
    { id: "ImporteLe", type: "DateTime:Europe/Paris" },
    { id: "ImportePar", type: "Text" },
  ],
};

/**
 * 0.108.0 (lot 23) : les corrections d'écriture des voies, apprises en affectant les élèves
 * (§SECTO-ELEVES) et partagées par l'équipe, comme la feuille Correction de Secto. Une voie sans
 * numéro : aucune adresse d'élève n'est enregistrée.
 */
export const TABLE_SECTO_CORRECTIONS: DefTable = {
  id: "SectoCorrections",
  colonnes: [
    { id: "Commune", type: "Text" },
    /** La voie telle qu'écrite dans les adresses, et la voie de la sectorisation qu'elle désigne. */
    { id: "Saisie", type: "Text" },
    { id: "Voie", type: "Text" },
    { id: "CreeLe", type: "DateTime:Europe/Paris" },
    { id: "CreePar", type: "Text" },
  ],
};

/**
 * 0.31.0 : les étapes à venir de la feuille de route (§FEUILLE-DE-ROUTE), tenues par l'administrateur.
 * Le passé, lui, vient du journal des versions.
 */
export const TABLE_FEUILLE_DE_ROUTE: DefTable = {
  id: "FeuilleDeRoute",
  colonnes: [
    { id: "Titre", type: "Text" },
    { id: "Resume", type: "Text" },
    /** « Début 2027 », « Printemps 2027 » : une période, pas un jour. */
    { id: "Periode", type: "Text" },
    choix("Statut", STATUTS_ETAPE),
    { id: "Theme", type: "Text" },
    { id: "Icone", type: "Text" },
    { id: "Ordre", type: "Numeric" },
    /** Le retour d'où vient l'étape, et l'adresse de son auteur. */
    { id: "Retour", type: "Int" },
    { id: "SuggereePar", type: "Text" },
    { id: "CreeLe", type: "DateTime:Europe/Paris" },
  ],
};

/** 0.31.0 : « Moi aussi » sur une étape à venir, une ligne par personne et par étape. */
export const TABLE_SOUTIENS: DefTable = {
  id: "Soutiens",
  colonnes: [
    { id: "Etape", type: "Int" },
    // Écrit par Grist lui-même : personne ne soutient au nom d'un autre.
    { id: "Auteur", type: "Text", formuleCreation: "user.Email" },
    { id: "CreeLe", type: "DateTime:Europe/Paris" },
  ],
};

/**
 * 0.89.0 : les mesures de carte scolaire décidées (§MESURES-DECIDEES), une par ligne : postes et
 * décharges, phase, conditionnelles et leur levée au constat. Lue par l'arrêté (§ARRETE).
 */
export const TABLE_MESURES: DefTable = {
  id: "MesuresCarteScolaire",
  colonnes: [
    /** La rentrée de la mesure, « 2026-2027 ». */
    { id: "Rentree", type: "Text" },
    { id: "UAI", type: "Text" },
    { id: "Libelle", type: "Text" },
    /** poste-pre | poste-ele | decharge-direction | decharge-exceptionnelle | decharge-ter. */
    { id: "Nature", type: "Text" },
    /** Signée : +1, −1 ; la fraction imprimée pour une décharge. */
    { id: "Quantite", type: "Numeric" },
    { id: "Rang", type: "Int" },
    { id: "ClassesApres", type: "Int" },
    { id: "DechargeApres", type: "Numeric" },
    { id: "Observation", type: "Text" },
    /** ph1 | ph2 | rentree. */
    { id: "Phase", type: "Text" },
    { id: "Conditionnelle", type: "Bool" },
    { id: "Condition", type: "Text" },
    { id: "Seuil", type: "Numeric" },
    { id: "DejaArretee", type: "Bool" },
    /** proposee | votee | levee | annulee. */
    { id: "Statut", type: "Text" },
    { id: "StatutLe", type: "Date" },
    /** L'id de la mesure d'origine (une décharge qui suit une ouverture). */
    { id: "MesureLiee", type: "Int" },
    { id: "Commentaire", type: "Text" },
    { id: "ModifieLe", type: "DateTime:Europe/Paris" },
    { id: "ModifiePar", type: "Text" },
    { id: "CreePar", type: "Text" },
  ],
};

/**
 * §SCHEMA-CAMPAGNES — Version 0.91.0 : les campagnes auprès des écoles (§CAMPAGNES). Une campagne est
 * rattachée à un dossier ; chaque destinataire (une fiche de l'annuaire, par sa clé) a sa ligne de
 * ReponsesCampagnes : reçue quand, comment, avec quelle pièce, relancée combien de fois.
 */
export const TABLE_CAMPAGNES: DefTable = {
  id: "Campagnes",
  colonnes: [
    { id: "Dossier", type: "Ref:Dossiers", affichage: "Titre" },
    { id: "Titre", type: "Text" },
    { id: "Demande", type: "Text" },
    { id: "Echeance", type: "Date" },
    { id: "Close", type: "Bool" },
    { id: "CreePar", type: "Text", formuleCreation: "user.Email" },
    { id: "CreeLe", type: "DateTime:Europe/Paris" },
  ],
};

export const TABLE_REPONSES_CAMPAGNES: DefTable = {
  id: "ReponsesCampagnes",
  colonnes: [
    { id: "Campagne", type: "Ref:Campagnes", affichage: "Titre" },
    { id: "Cle", type: "Text" },
    { id: "Nom", type: "Text" },
    { id: "RecueLe", type: "DateTime:Europe/Paris" },
    { id: "Source", type: "Text" },
    { id: "Piece", type: "Ref:PiecesJointes", affichage: "Nom" },
    { id: "Relances", type: "Int" },
    { id: "RelanceeLe", type: "DateTime:Europe/Paris" },
    { id: "Note", type: "Text" },
  ],
};

/** Ordre de création : une table est créée avant les colonnes qui y font référence. */
/**
 * §SCHEMA-LISTE — Toutes les tables, dans l'ordre où l'installation les crée. Une nouvelle table s'ajoute
 * en fin de liste, sans quoi les références d'une table à l'autre pourraient manquer leur cible.
 */
export const TABLES: DefTable[] = [
  TABLE_CONNEXIONS,
  TABLE_AGENTS,
  TABLE_ETIQUETTES,
  // Lot 12 : avant Dossiers, dont la colonne Modele y fait référence.
  TABLE_MODELES,
  TABLE_DOSSIERS,
  TABLE_TACHES,
  TABLE_JALONS,
  TABLE_HISTORIQUE,
  TABLE_SIGNAL,
  TABLE_MESSAGES,
  TABLE_LECTURES,
  TABLE_CONFIGURATION,
  TABLE_SITUATIONS,
  TABLE_NOTIFICATIONS,
  TABLE_BLAGUES,
  TABLE_RETOURS,
  TABLE_ERREURS,
  TABLE_USAGE,
  TABLE_ARCHIVES,
  TABLE_PERIODES,
  TABLE_CONGES,
  TABLE_INDISPONIBILITES,
  TABLE_FERMETURES,
  TABLE_EVENEMENTS,
  TABLE_MODELES_TACHES,
  TABLE_MODELES_JALONS,
  TABLE_LIENS,
  TABLE_PIECES_JOINTES,
  TABLE_ENVOIS,
  TABLE_ANNUAIRE,
  TABLE_SECTEURS,
  TABLE_COURRIERS,
  TABLE_DICTIONNAIRE,
  TABLE_CONTESTATIONS,
  TABLE_REGISTRE,
  TABLE_PROCEDURES,
  TABLE_ETAPES_PROCEDURES,
  TABLE_PRESENCES_PROCEDURES,
  TABLE_IMAGES_ECRITS,
  TABLE_LISTES,
  TABLE_REPERES,
  TABLE_PLACEMENTS,
  TABLE_CLES_POSTES,
  TABLE_CONVERSATIONS,
  TABLE_ENVELOPPES,
  TABLE_MESSAGES_TCHAT,
  TABLE_LECTURES_TCHAT,
  TABLE_CONSTATS,
  TABLE_FEUILLE_DE_ROUTE,
  TABLE_SOUTIENS,
  TABLE_PREVISIONS,
  TABLE_PHOTOS,
  TABLE_SCENARIOS,
  TABLE_NAISSANCES,
  TABLE_AFFECTATIONS_SECTO,
  TABLE_SECTO_RUES,
  TABLE_SECTO_CORRECTIONS,
  TABLE_MESURES,
  TABLE_CAMPAGNES,
  TABLE_REPONSES_CAMPAGNES,
  TABLE_CLASSEURS,
  TABLE_PHOTOS_CLASSEURS,
  TABLE_ETAPES_CLASSEURS,
  TABLE_PRESENCES_CLASSEURS,
];

/** Ce que le widget sait d'une colonne existante. */
export interface InfoColonne {
  ref?: number;
  type?: string;
  visibleCol?: number;
}

/** Description du document : pour chaque table utile, ses colonnes (ou undefined si absente). */
export type EtatDocument = Record<string, Record<string, InfoColonne> | undefined>;

type Action = unknown[];

/** Traduit une colonne du cadastre en options pour l'action AddColumn de Grist. */
function infoColonne(c: DefColonne): Record<string, unknown> {
  const info: Record<string, unknown> = { type: c.type, isFormula: Boolean(c.formule) };
  if (c.formule) info.formula = c.formule;
  if (c.formuleCreation) info.formula = c.formuleCreation;
  if (c.choix) info.widgetOptions = JSON.stringify({ choices: c.choix, choiceOptions: {} });
  return info;
}

/** §SCHEMA-MANQUANTS — La liste de ce qui manque, en français lisible, pour l'écran d'installation. */
export function elementsManquants(etat: EtatDocument, tables: DefTable[] = TABLES): string[] {
  const manquants: string[] = [];
  for (const t of tables) {
    const existantes = etat[t.id];
    if (!existantes) {
      manquants.push(`Table « ${t.id} »`);
      continue;
    }
    for (const c of t.colonnes) {
      if (!(c.id in existantes)) manquants.push(`Colonne « ${c.id} » de la table « ${t.id} »`);
    }
  }
  return manquants;
}

/**
 * §SCHEMA-INSTALLATION — Les actions Grist qui créent ce qui manque. Une table absente est créée vide, puis
 * chaque colonne est ajoutée une à une : cette voie conserve les formules de déclenchement et les
 * listes de choix, que l'action de création de table, elle, ignore. Je l'ai appris à mes dépens.
 */
export function actionsInstallation(etat: EtatDocument, tables: DefTable[] = TABLES): Action[] {
  const actions: Action[] = [];
  for (const t of tables) {
    const existantes = etat[t.id];
    if (!existantes) actions.push(["AddTable", t.id, []]);
    for (const c of t.colonnes) {
      if (existantes && c.id in existantes) continue;
      actions.push(["AddColumn", t.id, c.id, infoColonne(c)]);
    }
  }
  return actions;
}

/**
 * §SCHEMA-FINITIONS — Finitions d'affichage dans Grist : une colonne de référence affiche un nom
 * (« Clément Gagnot ») plutôt qu'un numéro (« Agents[3] »). Purement esthétique : le widget n'en
 * dépend pas. Il faut pour cela les numéros internes des colonnes, lus dans les tables techniques
 * de Grist (_grist_Tables_column).
 */
export function actionsFinitions(etat: EtatDocument, tables: DefTable[] = TABLES): Action[] {
  const actions: Action[] = [];
  for (const t of tables) {
    for (const c of t.colonnes) {
      if (!c.affichage) continue;
      const cible = c.type.split(":")[1];
      const colonne = etat[t.id]?.[c.id];
      const colonneAffichee = etat[cible]?.[c.affichage];
      if (!colonne?.ref || !colonneAffichee?.ref || colonne.visibleCol) continue;
      actions.push(["ModifyColumn", t.id, c.id, { visibleCol: colonneAffichee.ref }]);
      actions.push(["SetDisplayFormula", t.id, null, colonne.ref, `$${c.id}.${c.affichage}`]);
    }
  }
  return actions;
}
