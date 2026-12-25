/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §FEUILLE-DE-ROUTE — Les règles de la feuille de route (version 0.31.0).
 *
 * Le passé vient du journal des versions (CHANGELOG.md), lu tel quel : une version publiée n'a donc
 * jamais à être saisie deux fois. Les versions sont regroupées en « chapitres », un par numéro
 * intermédiaire (0.15.x, 0.16.x…) ; CHAPITRES leur donne une icône, le lot et un résumé d'une phrase.
 * Un chapitre absent de CHAPITRES s'affiche quand même, avec le premier point de sa version .0 en
 * guise de résumé : pensez à l'y ajouter à chaque nouveau numéro intermédiaire.
 *
 * L'avenir vit dans la table Grist « FeuilleDeRoute », que l'administrateur tient à jour depuis la
 * page ; les soutiens (« Moi aussi ») dans la table « Soutiens », une ligne par personne et par étape.
 */
/** Sans accents ni majuscules, pour reconnaître une clé ou un statut. */
const sansAccents = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

// ---------------------------------------------------------------------------
// Le passé : le journal des versions

export interface VersionPubliee {
  /** « 0.30.1 ». */
  numero: string;
  titre: string;
  /** « 8 décembre 2026 », tel qu'écrit dans le journal. */
  date: string;
  /** Les points de la version, en Markdown sur une ligne (les sous-points gardent leur tiret). */
  points: string[];
}

export interface Chapitre {
  /** « 0.30 ». */
  cle: string;
  titre: string;
  resume: string;
  icone: string;
  lot?: string;
  date: string;
  /** Du plus ancien au plus récent. */
  versions: VersionPubliee[];
}

/** Compare deux numéros de version (« 0.9.0 » < « 0.10.0 ») ; une chaîne vide vient en premier. */
export function comparerVersions(a: string, b: string): number {
  const pa = a.split(".").map((x) => Number(x) || 0);
  const pb = b.split(".").map((x) => Number(x) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? -1) - (pb[i] ?? -1);
    if (d) return d;
  }
  return 0;
}

/** Les points qui ne parlent qu'au développeur : jamais montrés. */
const POINTS_TECHNIQUES = /^(Banc d'essai|Technique|Tests?|Publication|index\.html|Code)\b/i;
/** Les points qui ne parlent qu'à l'administrateur (gestes dans le document Grist). */
const POINTS_ADMINISTRATEUR = /^(Dans Grist|Nouvelles tables|Trois tables|Table [A-Z]|Nouvelle table)\b/;

/** Retire les marques de Markdown d'un début de point, pour le reconnaître. */
const debutNu = (point: string) => point.replace(/^[*«\s]+/, "");

/** Lit le journal des versions : les plus récentes en premier, comme dans le fichier. */
export function lireJournal(source: string): VersionPubliee[] {
  const versions: VersionPubliee[] = [];
  let courante: VersionPubliee | null = null;
  for (const ligne of source.split(/\r?\n/)) {
    const titre = /^## (\d+\.\d+\.\d+) — (.+?)(?: \(([^)]*\d{4})\))?\s*$/.exec(ligne);
    if (titre) {
      courante = { numero: titre[1], titre: titre[2], date: titre[3] ?? "", points: [] };
      versions.push(courante);
      continue;
    }
    if (!courante) continue;
    if (/^#/.test(ligne)) {
      courante = null;
      continue;
    }
    if (/^- /.test(ligne)) courante.points.push(ligne.slice(2).trim());
    else if (/^\s+- /.test(ligne) && courante.points.length) courante.points[courante.points.length - 1] += `\n- ${ligne.replace(/^\s+- /, "").trim()}`;
    else if (/^\s+\S/.test(ligne) && courante.points.length) courante.points[courante.points.length - 1] += ` ${ligne.trim()}`;
  }
  return versions;
}

/** Les points d'une version qu'une personne peut lire (l'administrateur voit aussi les siens). */
export function pointsLisibles(v: VersionPubliee, administrateur: boolean): string[] {
  return v.points.filter((p) => !POINTS_TECHNIQUES.test(debutNu(p)) && (administrateur || !POINTS_ADMINISTRATEUR.test(debutNu(p))));
}

/**
 * §FEUILLE-DE-ROUTE-CHAPITRES — Icône, lot et résumé de chaque numéro intermédiaire. À compléter à
 * chaque nouveau numéro (0.32, 0.33…).
 */
export const CHAPITRES: Record<string, { icone: string; lot?: string; resume: string; titre?: string }> = {
  "0.1": { icone: "fr-icon-flashlight-line", lot: "0", titre: "Faisabilité", resume: "L'outil s'ouvre dans Grist, reconnaît la personne connectée et crée lui-même ses premières tables." },
  "0.2": { icone: "fr-icon-folder-2-line", lot: "1", titre: "Mes dossiers", resume: "Les dossiers et leurs tâches, la fiche de bienvenue et l'accueil avec « Ma semaine »." },
  "0.3": { icone: "fr-icon-building-line", lot: "2", titre: "Bureaux, division, pilotage", resume: "Les vues par bureau, l'état de la division et le pilotage pour l'encadrement." },
  "0.4": { icone: "fr-icon-chat-3-line", lot: "3", titre: "Mini-tchat, étiquettes, jalons", resume: "Une discussion sur chaque dossier, des étiquettes pour classer et des jalons pour les dates clés." },
  "0.5": { icone: "fr-icon-calendar-2-line", lot: "4", titre: "Calendrier, frise et réglages", resume: "Trois affichages des dossiers (liste, calendrier, frise), vos réglages et l'installation comme application." },
  "0.6": { icone: "fr-icon-notification-3-line", lot: "5", titre: "Situations et notifications", resume: "Les situations d'attente, les demandes de validation ou de signature et la cloche des notifications." },
  "0.7": { icone: "fr-icon-line-chart-line", lot: "6", titre: "Indicateurs", resume: "Les chiffres clés de la division, le temps d'attente et la charge de chacun." },
  "0.8": { icone: "fr-icon-heart-line", lot: "7", titre: "L'humain d'abord", resume: "Un message du jour, des félicitations à la clôture d'un dossier et des pauses avec une blague." },
  "0.9": { icone: "fr-icon-book-2-line", lot: "8", titre: "Aide et visite guidée", resume: "La documentation intégrée, l'aide à côté des titres et une visite guidée de l'outil." },
  "0.10": { icone: "fr-icon-terminal-box-line", lot: "9", titre: "Espace technicien", resume: "Vos avis et soucis remontent à l'administrateur, avec un journal des erreurs anonyme." },
  "0.11": { icone: "fr-icon-palette-line", lot: "10", titre: "Personnalisation", resume: "Votre avatar, le thème clair ou sombre, votre couleur d'accent et un accueil à votre main." },
  "0.12": { icone: "fr-icon-sun-line", lot: "11", titre: "Calendrier de la division et congés", resume: "Les tableaux de congés, leur validation et les événements de la division." },
  "0.13": { icone: "fr-icon-stack-line", lot: "12", titre: "Modèles annuels et documents", resume: "Préparer l'édition suivante d'un dossier, des modèles, des liens et des pièces jointes, et le travail hors ligne." },
  "0.14": { icone: "fr-icon-calendar-event-line", lot: "13", titre: "Calendrier officiel, visio, courriel", resume: "Les vacances scolaires officielles, les liens de visio et l'envoi d'un point d'étape par courriel." },
  "0.15": { icone: "fr-icon-booklet-line", lot: "14", titre: "Annuaire", resume: "Les écoles, établissements et mairies du département, complétés par toute l'équipe." },
  "0.16": { icone: "fr-icon-road-map-line", lot: "15", titre: "Cartes", resume: "L'annuaire sur une carte, avec les communes, les secteurs de collège et les circonscriptions." },
  "0.17": { icone: "fr-icon-map-pin-2-line", lot: "15", resume: "La carte devient un outil à part entière, avec une recherche unique d'établissement, de commune ou d'adresse." },
  "0.18": { icone: "fr-icon-mail-line", lot: "16", resume: "Des courriers en nombre à partir de l'annuaire, avec les bonnes formules d'appel." },
  "0.19": { icone: "fr-icon-quill-pen-line", lot: "18", resume: "Un correcteur dans toutes les zones de saisie, avec les règles de rédaction de l'État." },
  "0.20": { icone: "fr-icon-draft-line", lot: "16", titre: "Registre, documents et procédures", resume: "Le registre du courrier départ et le parapheur, les documents numérisés et la bibliothèque de procédures." },
  "0.21": { icone: "fr-icon-article-line", lot: "16", resume: "Les écrits se mettent en page : polices, images et en-tête de courrier en un clic." },
  "0.22": { icone: "fr-icon-tools-line", lot: "21", titre: "La boîte à outils", resume: "Des outils pour les fichiers de tous les jours : PDF, extraction, dates et délais, rédaction." },
  "0.23": { icone: "fr-icon-home-4-line", lot: "21", resume: "Une horloge, la date et des compteurs à côté des tuiles de l'accueil." },
  "0.24": { icone: "fr-icon-image-line", lot: "21", titre: "Boîte à outils : images et fichiers", resume: "Réduire des images, convertir des listes et des tableaux, et écrire depuis un téléphone." },
  "0.25": { icone: "fr-icon-award-line", lot: "21", resume: "Chaque geste rapporte un peu d'expérience, visible de vous seul." },
  "0.26": { icone: "fr-icon-star-line", lot: "17", titre: "Repères, favoris et listes", resume: "Des favoris et des listes partagées, et le contexte de chaque dossier." },
  "0.27": { icone: "fr-icon-question-answer-line", lot: "17", resume: "Une messagerie chiffrée de bout en bout, à deux ou en groupe." },
  "0.28": { icone: "fr-icon-chat-poll-line", lot: "17", titre: "Le tchat intelligent", resume: "Partager un endroit de l'outil, suivre quelqu'un en direct, mentions, sondages et autocollants." },
  "0.29": { icone: "fr-icon-search-line", lot: "19", titre: "Rechercher partout, et le confort", resume: "Ctrl K pour tout trouver, l'accessibilité, l'export PDF des écrits et une ouverture plus rapide." },
  "0.30": { icone: "fr-icon-team-line", titre: "Le constat des effectifs", resume: "Les effectifs de chaque école dans l'annuaire, importés du constat de rentrée." },
  "0.31": { icone: "fr-icon-calendar-event-line", titre: "La feuille de route", resume: "Ce que chaque version a apporté et ce qui se prépare, avec « Moi aussi » et vos suggestions." },
  "0.33": { icone: "fr-icon-line-chart-line", lot: "22", titre: "Les écoles dans le temps", resume: "Les effectifs de chaque école depuis 2009, leur évolution, les classements et les marques de l'annuaire." },
  "0.34": { icone: "fr-icon-school-line", lot: "22", titre: "La carte scolaire", resume: "Une page pour filtrer, comparer et additionner les écoles du département, et les RPI pour l'enquête CUE." },
  "0.35": { icone: "fr-icon-calendar-event-line", lot: "22", titre: "Les projections", resume: "Les effectifs des rentrées suivantes, école par école, avec leur fiabilité passée et l'origine des futurs CP." },
  "0.36": { icone: "fr-icon-line-chart-line", lot: "22", titre: "Les courbes en plein écran", resume: "Comparer dans le temps l'ensemble, des circonscriptions, des communes ou des écoles, projection comprise." },
  "0.37": { icone: "fr-icon-map-pin-2-line", lot: "22", titre: "L'évolution des écoles sur la carte", resume: "Les élèves et les élèves par classe sur trois ans, en dégradé par commune ou en triangles par école." },
  "0.38": { icone: "fr-icon-file-pdf-line", lot: "22", titre: "Les fiches et la présentation", resume: "Les fiches du département, d'une circonscription ou d'une école en PDF, et la carte scolaire à présenter." },
  "0.39": { icone: "fr-icon-shield-line", lot: "22", titre: "Des mesures plus justes", resume: "Les écoles fragiles et leur tolérance, la structure réelle des classes (niveaux voisins), le total des classes toujours visible." },
  "0.40": { icone: "fr-icon-stack-line", lot: "22", titre: "La liste des mesures et les scénarios", resume: "Les mesures en document de séance (Excel, PDF), et des scénarios partagés à comparer côte à côte." },
  "0.41": { icone: "fr-icon-parent-line", lot: "22", titre: "Les naissances et Secto", resume: "La petite section projetée d'après les naissances de la commune, et les 6e d'après la sectorisation de Secto." },
  "0.42": { icone: "fr-icon-zoom-in-line", lot: "22", titre: "Zoomer et importer ONDE", resume: "Deux ronds sous l'axe pour resserrer chaque courbe sur les années utiles, et l'extraction des prévisions d'ONDE importée telle quelle." },
  "0.43": { icone: "fr-icon-home-4-line", lot: "22", titre: "Naissances et logements neufs", resume: "Les naissances et les logements neufs des communes posés sur les courbes d'élèves, pour lire ce qui fait bouger les effectifs." },
  "0.44": { icone: "fr-icon-crop-line", titre: "Rogner et redresser un PDF", resume: "Les marges d'un PDF retirées sans perte, et les pages d'un scan de travers remises à plat, plus nettes." },
  "0.45": { icone: "fr-icon-road-map-line", titre: "Les données de l'académie", resume: "Les contours officiels des circonscriptions, les territoires éducatifs ruraux, les intercommunalités et les PIAL, sur la carte et dans l'annuaire." },
  "0.46": { icone: "fr-icon-folder-2-line", titre: "Des fichiers plus simples", resume: "Un dossier entier déposé d'un geste, une pièce jointe imprimée sans téléchargement, et, dans le logiciel pour Windows, un document modifié dans Word puis renvoyé." },
  "0.81": { icone: "fr-icon-file-add-line", titre: "Les modèles à portée de main", resume: "Un onglet pour utiliser, modifier, renommer et supprimer les modèles ; des champs qu'on glisse pour de bon, souples comme une gelée." },
  "0.82": { icone: "fr-icon-sparkling-2-line", titre: "La matière", resume: "Des surfaces qui ont du grain, du verre pour les menus et les fenêtres, des boutons qui s'enfoncent : l'outil se touche presque du doigt." },
  "0.83": { icone: "fr-icon-lock-line", titre: "Un outil qui s'installe partout", resume: "Branché sur un document Grist vierge, l'outil crée lui-même ses tables, avec l'accord de son auteur ; une base en retard se met à jour d'un clic, comme avant." },
  "0.89": { icone: "fr-icon-survey-line", titre: "Les mesures décidées", resume: "Les mesures de carte scolaire par phase, rangées comme dans l'arrêté ; les conditionnelles, levées ou annulées au constat de rentrée sur proposition de l'outil." },
  "0.88": { icone: "fr-icon-moon-line", titre: "Le statut automatique", resume: "Pas joignable le week-end, les jours fériés et en dehors des horaires, absent un jour de congé, en ligne quand l'outil est ouvert : un statut choisi l'emporte toujours, et tout se règle." },
  "0.104": { icone: "fr-icon-send-plane-line", titre: "Écrire et envoyer ses courriels", resume: "Répondre, transférer et écrire depuis la boîte mail du logiciel pour Windows : contacts proposés, correcteur, tableaux d'Excel, relecture avant l'envoi (pièce oubliée, date fausse) et dix secondes pour se raviser." },
  "0.105": { icone: "fr-icon-filter-line", titre: "Une boîte mail qui range et relance", resume: "Des couleurs sur les dossiers, des filtres qui se lisent comme une phrase et montrent leur effet avant d'être enregistrés, et les réponses attendues : l'outil prévient si elles tardent et prépare la relance." },
  "0.120": { icone: "fr-icon-eye-line", titre: "Des vues enregistrées", resume: "Gardez sous un nom vos filtres, vos colonnes masquées et vos rabats, et passez de l'un à l'autre en deux clics." },
  "0.119": { icone: "fr-icon-bar-chart-box-line", titre: "Des graphiques dans le tableur", resume: "Un clic, et l'outil dessine votre colonne : genre, noms et regroupement sont choisis pour vous. Le graphique suit les chiffres, se copie en image et devient un vrai graphique dans Excel." },
  "0.118": { icone: "fr-icon-sparkling-2-line", titre: "Demander une formule à Albert", resume: "Décrivez ce que vous cherchez : Albert propose une formule, l'outil la vérifie et montre son résultat avant de l'écrire. Albert ne voit que les titres de vos colonnes." },
  "0.117": { icone: "fr-icon-table-2", titre: "Des tableaux dans vos documents", resume: "Rédiger a ses tableaux. Un tableau de Calculer s'insère dans un document avec ses couleurs et ses bordures, et peut y rester lié : quand le classeur change, le document suit." },
  "0.116": { icone: "fr-icon-lightbulb-line", titre: "Des formules en français courant", resume: "Écrivez « = moyenne CM2 » : l'outil dit ce qu'il a compris et montre le résultat avant de l'écrire. Un volet résume une colonne, nettoie les données et repère les formules oubliées." },
  "0.115": { icone: "fr-icon-building-line", titre: "Les écoles dans le tableur", resume: "Toutes les écoles d'une commune ou d'une circonscription en quelques clics, des colonnes complétées d'après les UAI, et des tableaux qui se remettent à jour." },
  "0.114": { icone: "fr-icon-table-line", titre: "Tableaux et rabats", resume: "Une liste devient un tableau en un clic, ses titres restent visibles, ses colonnes se déplacent à la souris, et des rabats nommés cachent celles dont on n'a pas besoin." },
  "0.113": { icone: "fr-icon-checkbox-line", titre: "Calculer au quotidien", resume: "Des couleurs qui restent lisibles, des bordures à son goût, des cases à cocher, la feuille en plein écran, et l'impression avec un aperçu fidèle." },
  "0.112": { icone: "fr-icon-team-line", titre: "Calculer à plusieurs", resume: "Chacun voit où sont les autres dans le classeur, écrit en même temps qu'eux sans rien bloquer, et retrouve dans l'historique qui a changé quoi, avec un retour en arrière possible." },
  "0.111": { icone: "fr-icon-table-line", titre: "Calculer, le tableur de l'équipe", resume: "Des classeurs dans l'outil, à côté des documents : formules en français expliquées en une phrase, tri, filtres, listes déroulantes, couleurs automatiques, et l'aller-retour avec Excel." },
  "0.110": { icone: "fr-icon-table-line", titre: "Des classeurs Excel fidèles", resume: "L'outil lit un classeur Excel en entier et le réécrit sans rien perdre d'utile : vers OpenDocument pour LibreOffice, ou sans ses macros. La fondation du futur tableur partagé." },
  "0.109": { icone: "fr-icon-links-line", titre: "Rapprocher deux tableaux", resume: "Compléter un tableau avec les colonnes d'un autre, sans écrire de formule : la colonne commune est devinée, les écritures voisines proposées, et le classeur Excel porte de vraies RECHERCHEX, contrôlées." },
  "0.108": { icone: "fr-icon-team-line", titre: "Les élèves placés rue par rue", resume: "L'extraction ONDE lue sur le poste : chaque CM2, CM1 et CE2 dans son collège d'après son adresse, les cas douteux tranchés d'un choix, et les 6e des collèges qui en tiennent compte." },
  "0.107": { icone: "fr-icon-checkbox-circle-line", titre: "Logiciel par défaut", resume: "Les PDF, courriels, rendez-vous et liens « écrire à… » s'ouvrent dans Pilotage DPM, si l'agent le choisit dans les Paramètres de Windows." },
  "0.106": { icone: "fr-icon-team-line", titre: "Un message à chacun", resume: "Le publipostage, les courriers et les relances de campagne partent directement de la boîte mail du logiciel, un message par personne, lettre jointe. L'envoi se suit de partout, se suspend et ne part jamais deux fois." },
  "0.103": { icone: "fr-icon-inbox-line", titre: "La boîte mail", resume: "Dans le logiciel pour Windows, lire et classer les courriels de plusieurs boîtes, avec à côté de chaque message l'école, le dossier et le rendez-vous reconnus, et les pièces jointes à portée de la boîte à outils." },
  "0.102": { icone: "fr-icon-mail-line", titre: "La boîte mail, premier essai", resume: "Dans le logiciel pour Windows, vérifier que l'outil atteint votre serveur de courriel et afficher vos derniers messages, sans rien modifier." },
  "0.101": { icone: "fr-icon-image-edit-line", titre: "Outils image", resume: "Annoter une capture d'écran collée (flèches, encadrés, numéros, texte, flou), une planche de plusieurs images en PDF, et un lot d'images recadré d'un coup." },
  "0.100": { icone: "fr-icon-edit-line", titre: "Retoucher un PDF", resume: "Corriger une date ou un nom dans un PDF, même scanné : on clique sur le mot, on retape, dans une police proche, la même taille et la même encre ; l'ancien texte est effacé pour de bon." },
  "0.99": { icone: "fr-icon-refresh-line", titre: "Convertir un document", resume: "Word, OpenDocument ou Excel en PDF, un PDF en Word modifiable, par le Word ou l'Excel du poste ; un PDF en images, des images en PDF, un texte en Word ou en PDF, partout." },
  "0.98": { icone: "fr-icon-palette-line", titre: "Le drapeau retrouve ses couleurs", resume: "Sur un courrier scanné en noir et blanc, le drapeau du bloc-marque est repéré et teinté en bleu France et rouge Marianne, grain du scan gardé, sans rien coller par-dessus." },
  "0.97": { icone: "fr-icon-magic-line", titre: "Améliorer un scan d'un geste", resume: "Fond blanc, encre franche, lettres nettes : l'outil règle seul chaque page, les curseurs affinent, l'avant et l'après se comparent à la loupe, et tout un lot de scans passe d'un coup." },
  "0.96": { icone: "fr-icon-survey-line", titre: "Des PDF qu'on remplit", resume: "Un PDF ordinaire devient un formulaire à remplir, ses champs repérés pour vous ; un document de Rédiger sort en PDF à remplir ; et les outils sans réglage passent sur plusieurs fichiers d'un coup." },
  "0.95": { icone: "fr-icon-play-circle-line", titre: "Les outils s'enchaînent", resume: "Le résultat d'un outil passe au suivant sans téléchargement, le fil des étapes se rouvre à tout moment, et une suite d'outils s'enregistre en recette, rejouée d'un geste." },
  "0.94": { icone: "fr-icon-dashboard-3-line", titre: "Des widgets qui servent", resume: "Le compteur compte jusqu'à mes congés ; Ma semaine, la prochaine réunion, l'équipe aujourd'hui, les courriers à signer et une liste épinglée rejoignent l'accueil." },
  "0.93": { icone: "fr-icon-font-size", titre: "Les finitions de Rédiger", resume: "Les champs prennent la police du texte où ils arrivent, chacun choisit sa police pour ses nouveaux documents, l'objet d'un courrier est tout en gras, et les panneaux restent dans la fenêtre sur un petit écran." },
  "0.92": { icone: "fr-icon-file-text-line", titre: "L'arrêté et les courriers aux maires", resume: "L'arrêté de carte scolaire sort en Excel à la mise en page de la division, depuis les mesures décidées, avec les décharges de direction proposées ; les courriers aux maires se préparent dans Rédiger, un par commune." },
  "0.91": { icone: "fr-icon-send-plane-line", titre: "Les campagnes auprès des écoles", resume: "Qui a répondu, qui n'a pas encore répondu : une réponse se coche ou se dépose, et les autres se relancent en un geste, chacun avec son message." },
  "0.90": { icone: "fr-icon-calendar-2-line", titre: "Un seul champ de date, à la française", resume: "Toujours jj/mm/aaaa, « vendredi » ou « fin janvier » compris, un calendrier qui connaît les fériés, les vacances et les absences, et les absences en barres continues dans le calendrier de la division." },
  "0.87": { icone: "fr-icon-line-chart-line", titre: "Des indicateurs qui disent vrai", resume: "Les échéances tenues comptent les retards encore ouverts, les cartes disent quand leur date est celle d'une tâche, et une série de finitions." },
  "0.86": { icone: "fr-icon-keyboard-line", titre: "Le clavier et les panneaux", resume: "Le clavier reste dans ce qui est ouvert, le menu se parcourt aux flèches et à la première lettre, et les panneaux repartent en douceur, ou d'un glissement de deux doigts." },
  "0.85": { icone: "fr-icon-cursor-line", titre: "La matière jusqu'au bout des doigts", resume: "Une perle qui glisse jusqu'au choix, des interrupteurs à bille, des coches qui se posent : chaque petit réglage a maintenant sa matière." },
  "0.84": { icone: "fr-icon-palette-line", titre: "Votre outil, votre nom", resume: "Installé ailleurs, l'outil peut prendre le nom et l'icône du service qui l'adopte, choisis à l'installation puis dans « Gérer l'équipe »." },
  "0.80": { icone: "fr-icon-road-map-line", titre: "La sectorisation des rues", resume: "Le fichier du Département enregistré dans l'outil : le collège de n'importe quelle adresse, ce qui change d'une rentrée à l'autre, et la Base de Secto prête à coller." },
  "0.79": { icone: "fr-icon-drag-move-2-line", titre: "Des outils qui se rangent où l'on veut", resume: "Outils et champs à remplir se déplacent à la souris ; un clic droit sur des mots en fait un champ, un accord ou change leur casse." },
  "0.78": { icone: "fr-icon-font-size", titre: "Champs à glisser, signature qui attend son signataire", resume: "Un champ à remplir se glisse sur la page puis se nomme ; une zone de signature prend celle de qui ouvre le document ; l'en-tête suit la police du document." },
  "0.77": { icone: "fr-icon-edit-box-line", titre: "Champs à remplir reliés", resume: "Un champ rempli une fois l'est partout ; un bandeau les liste, les remplit et en crée, à glisser sur la page." },
  "0.76": { icone: "fr-icon-user-line", titre: "Des modèles qui s'adaptent à leur auteur", resume: "Champs « Mon nom », « Ma fonction »…, accords comme « soussigné·e » selon qui écrit, et champs à remplir d'un clic." },
  "0.75": { icone: "fr-icon-time-line", titre: "Signature nommée et horodatée", resume: "Le nom en toutes lettres autour de la signature et l'heure de la signature au-dessus, en Marianne fine." },
  "0.74": { icone: "fr-icon-crop-line", titre: "Signer où l'on veut", resume: "On trace le cadre de sa signature sur la page, comme dans Adobe ; un scan importé perd ses bords et ses poussières." },
  "0.73": { icone: "fr-icon-layout-grid-line", titre: "Grand écran : tout l'espace", resume: "Sur un grand écran, les barres latérales se placent contre le bord et le contenu prend le reste, dans le logiciel comme dans Grist." },
  "0.72": { icone: "fr-icon-ball-pen-line", titre: "Signer de sa main", resume: "Une signature manuscrite gardée sur son poste, la page de Rédiger plus haute dans le logiciel, et la charte du Journal officiel dans le correcteur." },
  "0.71": { icone: "fr-icon-file-add-line", titre: "Faire d'un document un modèle", resume: "Un document de Rédiger, tel quel, devient un point de départ pour toute l'équipe dans « Nouveau document »." },
  "0.70": { icone: "fr-icon-sparkling-2-line", titre: "La suite proposée au fil de la saisie", resume: "Dans le logiciel, Albert propose la fin de la phrase en cours ; Tab la prend, toute autre frappe la laisse." },
  "0.69": { icone: "fr-icon-quill-pen-line", titre: "Albert, relecteur discret", resume: "Dans le logiciel, Albert relit les paragraphes achevés et souligne tournures, répétitions et accords, à côté de Grammalecte." },
  "0.68": { icone: "fr-icon-sparkling-2-line", titre: "Albert dans Rédiger", resume: "Corriger, reformuler, raccourcir ou écrire à partir de notes, au clic droit ou par Ctrl J ; la proposition se relit avant d'être appliquée." },
  "0.67": { icone: "fr-icon-computer-line", titre: "Le logiciel pour Windows, prêt en deux minutes", resume: "Un premier lancement guidé, la clé reconnue en la collant, et « Ouvrir dans le logiciel » depuis le navigateur, sur la page où l'on était." },
  "0.66": { icone: "fr-icon-computer-line", titre: "Le logiciel pour Windows proposé à tous", resume: "Proposé dans le navigateur d'un PC (jamais sur mobile), relié une fois au navigateur du poste, avec un pas-à-pas antivirus compris." },
  "0.65": { icone: "fr-icon-edit-box-line", titre: "Préremplir selon d'où l'on vient", resume: "Un nouveau dossier naît avec la fiche que l'on regardait ; un dossier propose d'écrire aux établissements qu'il cite." },
  "0.64": { icone: "fr-icon-sparkling-2-line", titre: "Anticipation douce : dossiers voisins, coller pour trouver", resume: "Les dossiers qui citent le même établissement, une UAI collée qui mène droit à sa fiche, l'annuaire qui se souvient ; un interrupteur coupe toutes les suggestions." },
  "0.63": { icone: "fr-icon-search-line", titre: "Une recherche qui tient compte du contexte", resume: "Récents et suggérés avant de taper ; vos dossiers en cours et vos recherches de l'heure départagent les résultats." },
  "0.62": { icone: "fr-icon-time-line", titre: "Reprendre là où l'on en était", resume: "Au-dessus des tuiles : le dernier document, le dernier dossier, la dernière page à l'état exact, et une suggestion d'échéance proche." },
  "0.61": { icone: "fr-icon-menu-fill", titre: "Un menu à part, des paramètres à part", resume: "Le bouton Menu range toutes les pages ; l'écrou ne garde que les paramètres, avec le thème et la couleur en un clic." },
  "0.60": { icone: "fr-icon-wifi-line", titre: "Consulter sans réseau dans le logiciel pour Windows", resume: "Sans réseau, le logiciel ouvre la copie gardée sur le poste, en consultation, et reprend seul au retour de Grist." },
  "0.59": { icone: "fr-icon-window-2-line", titre: "Plusieurs fenêtres dans le logiciel pour Windows", resume: "Ctrl+clic sur un dossier, ou le bouton « Nouvelle fenêtre » : une page à côté de l'autre, tenues à jour ensemble." },
  "0.58": { icone: "fr-icon-draft-line", titre: "Plusieurs brouillons dans Courriers", resume: "« Nouveau courrier » garde le précédent dans « Mes brouillons » : reprendre, renommer, supprimer." },
  "0.57": { icone: "fr-icon-share-forward-line", titre: "Courriers ouvre Rédiger", resume: "Un courrier écrit s'ouvre dans Rédiger avec ses destinataires ; Courriers garde le modèle Word. Les mentions obligatoires, au complet, dans « Publiposter »." },
  "0.56": { icone: "fr-icon-git-merge-line", titre: "Rédiger reprend la palette et les modèles de Courriers", resume: "Les modèles de courrier de l'équipe dans « Nouveau document », la palette des champs et des blocs, et « Enregistrer comme modèle de courrier »." },
  "0.55": { icone: "fr-icon-sparkling-2-line", titre: "Des toasts plus soignés pour les mises à jour", resume: "Dans le logiciel pour Windows, un toast arrondi qui se retire de lui-même, la recherche automatique au lancement puis toutes les 4 heures, et « Voir les nouveautés » qui se déploie en fenêtre." },
  "0.54": { icone: "fr-icon-mail-line", titre: "Déposer un courriel dans un dossier", resume: "Un courriel de Thunderbird (.eml) se dépose dans un dossier : en PDF lisible avec ses pièces jointes, puis ses dates en jalons, les établissements cités en liens vers l'annuaire et ses tableaux en Excel, sur proposition." },
  "0.53": { icone: "fr-icon-file-pdf-line", titre: "Les lettres en PDF, et par courriel", resume: "Au publipostage, un PDF par destinataire dans un zip, et des courriels préparés pour chacun, objet et message à champs, sa lettre en PDF déjà jointe." },
  "0.52": { icone: "fr-icon-git-merge-line", titre: "Courriers rejoint Rédiger", resume: "Un courrier de Courriers s'ouvre dans Rédiger avec ses champs et ses destinataires ; Rédiger gagne le modèle Courrier, l'adresse du destinataire dans l'en-tête, le bloc de signature et les signataires." },
  "0.51": { icone: "fr-icon-mail-line", titre: "Publiposter depuis Rédiger", resume: "Rédiger fait d'un document un courrier par destinataire (annuaire, tableur importé dont les colonnes deviennent des champs), propose de changer en champ une valeur écrite en dur, et produit le Word, le registre et les courriels." },
  "0.50": { icone: "fr-icon-edit-box-line", titre: "Les champs de Courriers dans Rédiger", resume: "Dans Rédiger, « / » insère un champ (formule d'appel, établissement, adresse…) et « Remplir pour » lui donne les valeurs d'un établissement de l'annuaire, à l'écran comme dans le Word et le PDF." },
  "0.49": { icone: "fr-icon-line-chart-line", titre: "Des couches superposées dans les courbes", resume: "Plusieurs mesures, dix territoires et tous les contextes superposés dans les courbes de la carte scolaire, avec deux axes et une légende qui masque ou met en avant." },
  "0.48": { icone: "fr-icon-mail-line", titre: "Le papier à en-tête dans les courriers", resume: "Les courriers en nombre prennent le papier à en-tête de la division, à l'écran comme dans le Word : bloc-marque, « Affaire suivie par », date et adresse pour l'enveloppe à fenêtre." },
  "0.47": { icone: "fr-icon-links-line", titre: "Versions et fichiers liés", resume: "Les versions précédentes d'une pièce jointe gardées et rétablissables, et, dans le logiciel pour Windows, un fichier du poste envoyé de lui-même à chaque enregistrement." },
  "0.32": { icone: "fr-icon-file-pdf-line", titre: "Des PDF plus nets, et cherchables", resume: "Des photos en PDF plus lisibles que l'original, la rotation partout et le texte reconnu de lui-même." },
};

/** Première lettre en capitale (« cartes » → « Cartes »). */
const capitale = (s: string) => (s ? s[0].toLocaleUpperCase("fr-FR") + s.slice(1) : s);

/** Regroupe les versions par numéro intermédiaire, du plus ancien chapitre au plus récent. */
export function chapitres(versions: VersionPubliee[]): Chapitre[] {
  const parCle = new Map<string, VersionPubliee[]>();
  for (const v of versions) {
    const cle = v.numero.split(".").slice(0, 2).join(".");
    parCle.set(cle, [...(parCle.get(cle) ?? []), v]);
  }
  return [...parCle.entries()]
    .map(([cle, vs]) => {
      const tri = [...vs].sort((a, b) => comparerVersions(a.numero, b.numero));
      const premiere = tri[0];
      const c = CHAPITRES[cle];
      const resumeDefaut = (premiere.points[0] ?? "").replace(/\*\*/g, "").split(/[.;]\s/)[0];
      return {
        cle,
        titre: c?.titre ?? capitale(premiere.titre.replace(/^lot \d+\s*:\s*/i, "")),
        resume: c?.resume ?? resumeDefaut,
        icone: c?.icone ?? "fr-icon-checkbox-circle-line",
        lot: c?.lot ?? (/^lot (\d+)/i.exec(premiere.titre)?.[1]),
        date: premiere.date,
        versions: tri,
      };
    })
    .sort((a, b) => comparerVersions(a.cle, b.cle));
}

/** Les versions publiées après celle qu'on a vue (aucune si on n'a jamais rien vu). */
export function estNouvelle(numero: string, vue: string): boolean {
  return !!vue && comparerVersions(numero, vue) > 0;
}

// ---------------------------------------------------------------------------
// L'avenir : les étapes de la table FeuilleDeRoute

export const STATUTS_ETAPE = ["En cours", "À venir", "Plus tard", "Publiée"] as const;
export type StatutEtape = (typeof STATUTS_ETAPE)[number];

/** Les grands thèmes, communs aux étapes et aux suggestions (« Autre » en plus, en texte libre). */
export const THEMES_FONCTION = [
  "Dossiers et tâches",
  "Travailler ensemble",
  "Calendrier et congés",
  "Écrits et courriers",
  "Annuaire et carte",
  "Boîte à outils",
  "Pilotage et indicateurs",
  "Confort et apparence",
] as const;

export interface Etape {
  id: number;
  titre: string;
  resume: string;
  /** « Début 2027 », « Printemps 2027 »… */
  periode: string;
  statut: StatutEtape;
  theme: string;
  icone: string;
  ordre: number;
  /** Le retour d'où vient l'étape, et son auteur (adresse). */
  retour: number;
  suggereePar: string;
}

const statutSur = (v: unknown): StatutEtape => (STATUTS_ETAPE.includes(v as StatutEtape) ? (v as StatutEtape) : "À venir");

export function versEtape(l: Record<string, unknown> & { id: number }): Etape {
  const t = (v: unknown) => (typeof v === "string" ? v : v == null ? "" : String(v));
  return {
    id: l.id,
    titre: t(l.Titre),
    resume: t(l.Resume),
    periode: t(l.Periode),
    statut: statutSur(l.Statut),
    theme: t(l.Theme),
    icone: /^fr-icon-[a-z0-9-]+$/.test(t(l.Icone)) ? t(l.Icone) : "",
    ordre: Number(l.Ordre) || 0,
    retour: Number(l.Retour) || 0,
    suggereePar: t(l.SuggereePar),
  };
}

const RANG_STATUT: Record<StatutEtape, number> = { "En cours": 0, "À venir": 1, "Plus tard": 2, Publiée: 3 };

/** Les étapes à venir, dans l'ordre où elles arriveront (les publiées sont écartées). */
export function etapesAVenir(etapes: Etape[]): Etape[] {
  return etapes.filter((e) => e.statut !== "Publiée").sort((a, b) => RANG_STATUT[a.statut] - RANG_STATUT[b.statut] || a.ordre - b.ordre || a.id - b.id);
}

/** L'icône d'une étape : la sienne, sinon celle de son thème. */
const ICONES_THEMES: Record<string, string> = {
  "Dossiers et tâches": "fr-icon-folder-2-line",
  "Travailler ensemble": "fr-icon-team-line",
  "Calendrier et congés": "fr-icon-calendar-2-line",
  "Écrits et courriers": "fr-icon-article-line",
  "Annuaire et carte": "fr-icon-road-map-line",
  "Boîte à outils": "fr-icon-tools-line",
  "Pilotage et indicateurs": "fr-icon-line-chart-line",
  "Confort et apparence": "fr-icon-palette-line",
};
export function iconeEtape(e: Pick<Etape, "icone" | "theme">): string {
  return e.icone || ICONES_THEMES[e.theme] || "fr-icon-lightbulb-line";
}

/**
 * §FEUILLE-DE-ROUTE-BLOC — Lit une étape préparée, collée d'un coup dans le formulaire :
 *
 *     Étape : Section EILE
 *     Période : Début 2027
 *     Statut : À venir
 *     Thème : Écrits et courriers
 *     Résumé : Reprendre RECAP_EILE…
 *
 * Les clés se reconnaissent sans accents ni majuscules ; une ligne sans clé prolonge la précédente,
 * une clé inconnue est ignorée. Seuls les champs trouvés sont rendus.
 */
export function lireBlocEtape(source: string): Partial<Pick<Etape, "titre" | "resume" | "periode" | "statut" | "theme" | "icone">> {
  const CLES: Record<string, "titre" | "resume" | "periode" | "statut" | "theme" | "icone"> = {
    etape: "titre", titre: "titre", resume: "resume", description: "resume", periode: "periode", date: "periode", quand: "periode",
    statut: "statut", etat: "statut", theme: "theme", icone: "icone",
  };
  const lu: Record<string, string> = {};
  let derniere = "";
  for (const brute of source.split(/\r?\n/)) {
    const ligne = brute.trim();
    if (!ligne) continue;
    const m = /^([^:]{2,20}?)\s*:\s*(.*)$/.exec(ligne);
    const champ = m ? CLES[sansAccents(m[1]).toLowerCase().replace(/[^a-z]/g, "")] : undefined;
    if (m && champ) {
      lu[champ] = m[2].trim();
      derniere = champ;
    } else if (m && !/^\s/.test(brute)) derniere = ""; // « Autre chose : … » : une clé inconnue, ignorée avec sa suite.
    else if (derniere) lu[derniere] = `${lu[derniere]} ${ligne}`.trim();
  }
  const r: ReturnType<typeof lireBlocEtape> = {};
  if (lu.titre) r.titre = lu.titre;
  if (lu.resume) r.resume = lu.resume;
  if (lu.periode) r.periode = lu.periode;
  if (lu.statut) {
    const s = STATUTS_ETAPE.find((x) => sansAccents(x).toLowerCase() === sansAccents(lu.statut).toLowerCase());
    if (s) r.statut = s;
  }
  if (lu.theme) r.theme = THEMES_FONCTION.find((x) => sansAccents(x).toLowerCase() === sansAccents(lu.theme).toLowerCase()) ?? lu.theme;
  if (/^fr-icon-[a-z0-9-]+$/.test(lu.icone ?? "")) r.icone = lu.icone;
  return r;
}

/**
 * Les étapes prévues par la charte d'expérience au 8 décembre 2026, proposées à l'administrateur
 * quand la table est encore vide. Les périodes sont indicatives : à ajuster dans la page.
 */
export const ETAPES_INITIALES: Omit<Etape, "id" | "retour" | "suggereePar">[] = [
  {
    titre: "Section EILE", periode: "Début 2027", statut: "À venir", theme: "Écrits et courriers", icone: "fr-icon-global-line", ordre: 1,
    resume: "Reprendre dans l'outil le suivi EILE : affectations et effectifs, créneaux, pièces et relances, emplois du temps, arrêtés et courriers.",
  },
  {
    titre: "Secteurs rue par rue sur la carte", periode: "Courant 2027", statut: "Plus tard", theme: "Annuaire et carte", icone: "fr-icon-map-pin-2-line", ordre: 2,
    resume: "Afficher les secteurs de collège des villes partagées, rue par rue, d'après les bases de sectorisation et la Base Adresse Nationale.",
  },
  {
    titre: "Effectifs sur la carte", periode: "Courant 2027", statut: "Plus tard", theme: "Annuaire et carte", icone: "fr-icon-road-map-line", ordre: 3,
    resume: "Une couche des effectifs (CM2 par commune, évolution d'une rentrée à l'autre) et l'export de la vue en image.",
  },
  {
    titre: "Ce qui demande un serveur", periode: "Selon les moyens", statut: "Plus tard", theme: "Travailler ensemble", icone: "fr-icon-server-line", ordre: 4,
    resume: "Un robot Tchap, le relais vers Albert et une sauvegarde automatique planifiée, sous réserve de l'avis du service informatique.",
  },
];
