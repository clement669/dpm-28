# Les repères du code

Cette table est fabriquée par `node outils/reperes.mjs` : ne la modifiez pas à la main.

Chaque repère est posé dans un commentaire du code : `§DOMAINE-SUJET`, un tiret cadratin, puis sa description.
Pour vous y rendre, copiez son nom (signe « § » compris : Maj + ! sur un clavier français) et
cherchez-le avec Ctrl+F dans votre éditeur, ou Ctrl+Maj+F pour tout le projet. Chercher le seul
domaine (`§CARTE`, `§CONGES`…) fait défiler tous les repères qui s'y rapportent.

161 repères, en 46 domaines.

## ACCUEIL

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§ACCUEIL-CANDIDATS` | Les messages du jour possibles, avec leur poids selon le contexte et le ton choisi. | `src/lib/accueil.ts` |
| `§ACCUEIL-DOSSIER-EN-COURS` | La ligne sur le dossier en cours : félicitations nuancées après une clôture, sinon ce qui vient. | `src/lib/accueil.ts` |
| `§ACCUEIL-MESSAGES` | L'accueil personnalisé : message du jour, ligne sur le dossier en cours, | `src/lib/accueil.ts` |
| `§ACCUEIL-RENDRE` | Applique la syntaxe des textes : tutoiement, accords, valeurs. | `src/lib/accueil.ts` |
| `§ACCUEIL-TIRAGE` | Le tirage au sort sans répétition, pour les messages d'accueil et les blagues. | `src/lib/tirage.ts` |
| `§ACCUEIL-VICTOIRES` | Les petites victoires du jour, lues dans le journal. | `src/lib/accueil.ts` |

## AGENDA

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§AGENDA-ELEMENTS` | Les éléments datés du calendrier et de la frise : échéances des dossiers et des | `src/lib/agenda.ts` |
| `§AGENDA-ICS` | Les fichiers .ics de « Ajouter à mon agenda ». | `src/lib/ics.ts` |
| `§AGENDA-PISTES` | Range les éléments de la frise sur des pistes, pour qu'aucun ne chevauche son voisin. | `src/lib/agenda.ts` |

## AGENTS

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§AGENTS-FICHES` | Les membres de la division : lecture de leurs fiches, rôles, noms, anniversaires. | `src/lib/agents.ts` |
| `§AGENTS-ROLES` | Les questions de rôle : chef de division, cheffe de bureau, encadrant, administrateur. | `src/lib/agents.ts` |
| `§AGENTS-TROUVER` | La fiche d'une personne d'après son adresse (sans souci des majuscules). | `src/lib/agents.ts` |

## AIDE

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§AIDE-MARKDOWN` | Un Markdown minimal et sûr, pour la documentation intégrée. | `src/lib/markdown.ts` |

## ANNUAIRE

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§ANNUAIRE-ACTUALISER` | Relit les sources (au plus une fois par jour, sauf si l'on force) et garde la copie. | `src/technique/annuaire.ts` |
| `§ANNUAIRE-ADRESSES` | Les adresses exactes des trois sources, avec les seules colonnes utiles. | `src/technique/annuaire.ts` |
| `§ANNUAIRE-ASSEMBLER` | Les fiches officielles, les maires et les corrections de l'équipe, réunis en un seul annuaire. | `src/lib/annuaire.ts` |
| `§ANNUAIRE-EDUCATION` | Un établissement de l'annuaire de l'éducation devient une fiche. | `src/lib/annuaire.ts` |
| `§ANNUAIRE-FORMULES` | La formule d'appel accordée : « Madame la Directrice », « Monsieur le Principal »… | `src/lib/annuaire.ts` |
| `§ANNUAIRE-IMPORT-CIVILITES` | Lit un fichier des directions : colonne UAI, colonne de civilité, et éventuellement les noms. | `src/lib/annuaire.ts` |
| `§ANNUAIRE-JOLI-NOM` | Remet en forme un nom écrit en capitales, sans toucher aux sigles ni aux chiffres romains. | `src/lib/annuaire.ts` |
| `§ANNUAIRE-MAIRIES` | Une mairie de Service-Public devient une fiche. | `src/lib/annuaire.ts` |
| `§ANNUAIRE-PREFIXE-SORTIE` | Lot 15 : le préfixe de sortie de la téléphonie (le « 0 » de MiCollab). | `src/technique/telephone.ts` |
| `§ANNUAIRE-RECHERCHE` | La recherche instantanée : sans accents, mot à mot, les meilleures correspondances d'abord. | `src/lib/annuaire.ts` |
| `§ANNUAIRE-REGLES` | Lot 14 : l'annuaire des établissements scolaires et des mairies d'Eure-et-Loir. | `src/lib/annuaire.ts` |
| `§ANNUAIRE-SOURCES` | Lot 14 : la lecture des sources officielles de l'annuaire. | `src/technique/annuaire.ts` |
| `§ANNUAIRE-TELEPHONE` | Le lien d'appel d'un numéro, avec le 0 de sortie de MiCollab si le poste le demande. | `src/lib/annuaire.ts` |

## ARCHIVES

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§ARCHIVES-ARCHIVER` | Les actions qui rangent un dossier dans Archives et le retirent des tables de travail. | `src/technique/archives.ts` |
| `§ARCHIVES-PRINCIPE` | L'archivage des années passées (lot 9). | `src/technique/archives.ts` |
| `§ARCHIVES-RESTAURER` | Recrée un dossier archivé et tout ce qui l'accompagne, en recousant les références. | `src/technique/archives.ts` |

## AUTEUR

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§AUTEUR-MENTION` | La mention d'auteur de l'outil, en un seul endroit. | `src/lib/auteur.ts` |
| `§AUTEUR-PIED` | Mention d'auteur exigée par la licence (AGPL v3, article 7) : à laisser visible. | `src/App.tsx` |
| `§AUTEUR-PIED-STYLE` | la mention d'auteur, sur sa propre ligne, lisible sans être criarde. | `src/styles/app.css` |

## AVANCEMENT

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§AVANCEMENT-DIFFERE` | La règle des 3 secondes : la logique. | `src/lib/differe.ts` |
| `§AVANCEMENT-MINUTEURS` | Les minuteurs de la règle des 3 secondes, côté interface. | `src/hooks/useDifferes.ts` |

## CALENDRIER

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§CALENDRIER-ACTUALISER` | Relit le calendrier officiel (une fois par jour au plus, sauf si l'on force). | `src/technique/calendrierScolaire.ts` |
| `§CALENDRIER-JEU-DE-DONNEES` | Lot 13 : la conversion du calendrier scolaire officiel en vacances de l'outil. | `src/lib/calendrierScolaire.ts` |
| `§CALENDRIER-OFFICIEL` | Lot 13 : le calendrier scolaire officiel, lu sur data.education.gouv.fr. | `src/technique/calendrierScolaire.ts` |

## CARTE

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§CARTE-ADRESSE-OU-PAS` | Une adresse se reconnaît à un numéro ou à un type de voie ; seule celle-ci part vers la BAN. | `src/lib/carte.ts` |
| `§CARTE-ANCIENNES-COMMUNES` | Les anciennes communes (déléguées, associées), pour lire les fichiers d'avant les fusions. | `src/technique/geo.ts` |
| `§CARTE-BAN` | Cherche une adresse dans la Base Adresse Nationale, limitée à la commune reconnue. | `src/technique/geo.ts` |
| `§CARTE-CALCULS` | Lot 15 : les calculs géographiques, purs et testés. | `src/lib/geo.ts` |
| `§CARTE-COMMUNE-CITEE` | La commune d'Eure-et-Loir citée dans une adresse tapée, pour limiter la recherche de la BAN. | `src/lib/geo.ts` |
| `§CARTE-COMMUNES` | Charge les contours des communes (au plus une fois par mois, sauf si l'on force). | `src/technique/geo.ts` |
| `§CARTE-LIENS` | Lit la fin d'un lien vers la carte : « fiche/… », « commune/…[/couche] », « zone/couche/… ». | `src/lib/carte.ts` |
| `§CARTE-LIRE-COMMUNES` | Le GeoJSON de geo.api.gouv.fr devient une liste de communes aux contours simplifiés (≈ 30 m). | `src/lib/geo.ts` |
| `§CARTE-PLUS-PROCHES` | Les établissements les plus proches d'un point, à vol d'oiseau. | `src/lib/geo.ts` |
| `§CARTE-REGLES` | Lot 15 bis : les règles de l'outil Carte, sans interface. | `src/lib/carte.ts` |
| `§CARTE-SIMPLIFIER` | La simplification de Douglas-Peucker, sans récursion : un contour allégé de ses points superflus. | `src/lib/geo.ts` |
| `§CARTE-SOURCES` | Lot 15 : les communes d'Eure-et-Loir et la recherche d'adresses. | `src/technique/geo.ts` |
| `§CARTE-VOISINAGES` | Les communes voisines, à 150 m près, pour que deux zones contiguës n'aient pas la même couleur. | `src/lib/geo.ts` |

## CONGES

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§CONGES-DECOMPTE` | Les dates de la phrase de décompte, à la manière du fichier Excel. | `src/lib/conges.ts` |
| `§CONGES-FERIES` | Les jours fériés d'une année, calculés (Pâques et ses suites comprises). | `src/lib/conges.ts` |
| `§CONGES-FERMETURES` | Un jour de fermeture du service est un congé imposé : compté, non modifiable. | `src/lib/conges.ts` |
| `§CONGES-LIRE-TABLEAU` | Retrouve, dans une feuille, la ligne des jours, les noms, et les croix de chaque demi-journée. | `src/technique/importConges.ts` |
| `§CONGES-RAPPROCHER-NOMS` | Rapproche un nom écrit dans Excel d'une fiche agent, sans souci des accents ni de l'ordre. | `src/technique/importConges.ts` |
| `§CONGES-REGLES` | Les congés de la division (lot 11), repris du tableau Excel « Congés DPM ». | `src/lib/conges.ts` |
| `§CONGES-REPRISE-EXCEL` | La reprise des tableaux du fichier Excel « Congés DPM » (.xlsm ou .xlsx). | `src/technique/importConges.ts` |

## COURRIEL

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§COURRIEL-PREPARER` | Lot 13 : « Envoyer par courriel ». | `src/lib/courriel.ts` |

## DATES

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§DATES-ECHEANCES` | Les dates d'échéance. | `src/lib/dates.ts` |

## DEMARRAGE

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§DEMARRAGE-APP` | L'application : son démarrage, ses états successifs, et le cadre de toutes les pages. | `src/App.tsx` |
| `§DEMARRAGE-CONSTANTES` | Les trois valeurs que Vite inscrit dans le code au moment de la construction. | `src/global.d.ts` |
| `§DEMARRAGE-COQUILLE` | Le cadre commun de toutes les pages : barre du haut, bandeaux, contenu et pied. | `src/App.tsx` |
| `§DEMARRAGE-INSTALLATION` | L'administrateur a accepté la mise à jour du document : on crée ce qui manque, | `src/App.tsx` |
| `§DEMARRAGE-PHASES` | Les états possibles de l'application, du chargement à l'outil prêt. | `src/App.tsx` |
| `§DEMARRAGE-POINT-ENTREE` | Le tout premier fichier exécuté : il monte l'application dans la page. | `src/main.tsx` |
| `§DEMARRAGE-SEQUENCE` | Les étapes 1 à 6 décrites en tête de fichier. Rappelée après une installation, | `src/App.tsx` |

## DIAGNOSTIC

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§DIAGNOSTIC-NAVIGATEUR` | Les vérifications faites dans le navigateur, pour la page Diagnostic : | `src/lib/navigateur.ts` |
| `§DIAGNOSTIC-RESSOURCES` | Les ressources chargées depuis une autre adresse que celle du widget. | `src/lib/diagnostic.ts` |

## DISCUSSIONS

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§DISCUSSIONS-FILS` | Le mini-tchat : un fil par dossier, par tâche et par jalon. | `src/lib/discussions.ts` |
| `§DISCUSSIONS-NON-LUS` | Le nombre de messages non lus d'un fil, pour une personne. | `src/lib/discussions.ts` |

## DOCUMENTS

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§DOCUMENTS-LIENS` | Les documents d'un dossier (lot 12) : liens (Docs, Tchap, Grist, sites…) et | `src/lib/documents.ts` |

## DONNEES

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§DONNEES-ACTIONS` | La fabrique des actions Grist d'une modification. | `src/donnees/actions.ts` |
| `§DONNEES-APPLIQUER` | Une écriture : envoyée tout de suite si possible, sinon mise en file sur le poste. | `src/donnees/transportResilient.ts` |
| `§DONNEES-CHARGER` | Lit toutes les tables d'un coup. Une table absente revient vide, sans erreur. | `src/donnees/magasin.tsx` |
| `§DONNEES-COLONNES` | Grist renvoie les tables « en colonnes » : { id: [1, 2], Email: ["a", "b"] }. | `src/lib/colonnes.ts` |
| `§DONNEES-FILE-ATTENTE` | Le transport résilient (lot 12) : la mécanique de la résilience hors ligne. | `src/donnees/transportResilient.ts` |
| `§DONNEES-FOURNISSEUR` | Le composant qui porte le magasin et le met à disposition de tous les écrans. | `src/donnees/magasin.tsx` |
| `§DONNEES-HORS-LIGNE` | La résilience hors ligne (lot 12) : le principe. | `src/donnees/resilience.ts` |
| `§DONNEES-INSTALLATION` | La lecture de la structure du document, et la création de ce qui manque. | `src/donnees/installation.ts` |
| `§DONNEES-MAGASIN` | Le magasin : toutes les données de l'outil, en mémoire, et toutes les écritures. | `src/donnees/magasin.tsx` |
| `§DONNEES-MODELE` | Les objets manipulés par l'interface, et leur lecture depuis les lignes Grist. | `src/donnees/modele.ts` |
| `§DONNEES-MODIFIER` | La modification ordinaire d'une ligne, et sa trace champ par champ. | `src/donnees/actions.ts` |
| `§DONNEES-NUMEROS-PROVISOIRES` | Numéros provisoires : négatifs et très grands, impossibles à confondre avec une vraie ligne. | `src/donnees/resilience.ts` |
| `§DONNEES-RESILIENT` | La classe elle-même : même interface que le transport du widget, plus la file. | `src/donnees/transportResilient.ts` |
| `§DONNEES-TRANSPORT` | Le transport : la seule porte d'entrée vers les données du document Grist. | `src/donnees/transport.ts` |
| `§DONNEES-TRANSPORT-WIDGET` | L'implémentation par le widget Grist. | `src/donnees/transport.ts` |
| `§DONNEES-VALEURS` | La conversion des valeurs entre Grist et le widget. | `src/donnees/valeurs.ts` |
| `§DONNEES-VIDER` | Envoie les modifications gardées, dans l'ordre, sans jamais en doubler une. | `src/donnees/transportResilient.ts` |

## DOSSIERS

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§DOSSIERS-IMPLICATION` | Ma place dans un dossier : responsable, en appui, tâche confiée, ou rien. | `src/lib/dossiers.ts` |
| `§DOSSIERS-MA-SEMAINE` | Ce qui m'attend : les retards, et les échéances et jalons des 7 prochains jours. | `src/lib/dossiers.ts` |
| `§DOSSIERS-REGLES` | Les règles de gestion autour des dossiers : implication, progression, | `src/lib/dossiers.ts` |

## DROITS

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§DROITS-AFFECTER` | Les personnes qu'on peut affecter à un dossier de tel bureau. | `src/lib/droits.ts` |
| `§DROITS-REGLES` | Les droits : qui voit et qui modifie quoi. | `src/lib/droits.ts` |
| `§DROITS-VOIR-DETAIL` | Peut-on voir (et donc modifier) le détail de ce dossier ? | `src/lib/droits.ts` |

## ETIQUETTES

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§ETIQUETTES-SUGGESTIONS` | Les étiquettes proposées pendant la saisie. | `src/lib/etiquettes.ts` |
| `§ETIQUETTES-TYPES` | Les étiquettes, en trois sortes : | `src/lib/etiquettes.ts` |
| `§ETIQUETTES-VISIBLE` | Telle étiquette est-elle visible de telle personne ? | `src/lib/etiquettes.ts` |

## EXPORT

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§EXPORT-EXCEL` | L'export Excel des données de la division (lot 9). | `src/technique/export.ts` |
| `§EXPORT-FEUILLES` | Les onglets du classeur, un par sujet. Pour exporter une nouvelle table, c'est ici. | `src/technique/export.ts` |
| `§EXPORT-XLSX` | L'écriture d'un classeur Excel (.xlsx) dans le navigateur, sans service extérieur. | `src/technique/xlsx.ts` |

## FILTRES

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§FILTRES-ETIQUETTES` | Le filtre par étiquette : un dossier est gardé s'il porte au moins une des étiquettes choisies. | `src/lib/filtres.ts` |

## IMPORT

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§IMPORT-CLASSEUR-BRUT` | Toutes les feuilles d'un classeur, en simples tableaux de textes (imports de l'annuaire et des secteurs). | `src/technique/importConges.ts` |

## INDICATEURS

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§INDICATEURS-CALCULS` | Les indicateurs (lot 6), tous calculés dans le widget à partir des tables | `src/lib/indicateurs.ts` |
| `§INDICATEURS-TEMPS` | Les jours de travail, d'attente interne et d'attente extérieure, sur une période. | `src/lib/indicateurs.ts` |

## INSTALLER

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§INSTALLER-APPLICATION` | L'installation de l'outil comme application : Edge sous Windows, écran | `src/lib/application.ts` |

## MISE

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§MISE-A-JOUR` | Les mises à jour du widget. | `src/lib/miseAJour.ts` |

## MODELES

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§MODELES-DECALER` | Une date décalée d'un an (ou plus), ramenée au jour ouvré précédent si besoin. | `src/lib/modeles.ts` |
| `§MODELES-EDITIONS` | Les modèles de dossiers annuels (lot 12). | `src/lib/modeles.ts` |
| `§MODELES-SUIVANTE` | La proposition d'édition suivante : tâches, jalons et dates, prêts à être revus. | `src/lib/modeles.ts` |

## MOMENTS

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§MOMENTS-JOURNEE` | Le moment de la journée : matin, midi, après-midi, vendredi, après l'heure, week-end… | `src/lib/moments.ts` |
| `§MOMENTS-PAQUES` | La date de Pâques (algorithme de Meeus), dont dépendent trois jours fériés. | `src/lib/moments.ts` |
| `§MOMENTS-TEMPS` | Le temps qui passe : vacances scolaires (zone B, académie d'Orléans-Tours), jours | `src/lib/moments.ts` |

## NAVIGATION

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§NAVIGATION-LIEN` | Page → adresse. Toujours passer par cette fonction pour fabriquer un lien interne : | `src/navigation.ts` |
| `§NAVIGATION-LIRE` | Adresse → page. Les morceaux de l'adresse sont décodés ici, et ici seulement. | `src/navigation.ts` |
| `§NAVIGATION-ROUTES` | La navigation par l'adresse : « #/dossiers/12 », « #/carte/commune/28218 »… | `src/navigation.ts` |

## NOTIFICATIONS

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§NOTIFICATIONS-ECRIRE` | Les notifications à écrire avec une modification, en respectant les choix de chacun. | `src/lib/notifications.ts` |
| `§NOTIFICATIONS-MODIFICATION` | Qui prévenir d'une modification, et de quoi. | `src/lib/notifications.ts` |
| `§NOTIFICATIONS-RAPPELS` | Les rappels d'échéance que mon widget doit créer pour moi (3 jours avant, et le dépassement). | `src/lib/notifications.ts` |
| `§NOTIFICATIONS-REGLES` | Les notifications, affichées dans l'outil seulement (un courriel | `src/lib/notifications.ts` |

## OUTILS

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§OUTILS-REPERES` | Fabrique docs/REPERES.md, la table des repères « § » semés dans le code. | `outils/reperes.mjs` |

## PAUSE

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§PAUSE-BLAGUES` | Le bouton « Une pause ? » : les blagues de la table Blagues, tirées sans répétition. | `src/lib/blagues.ts` |
| `§PAUSE-BLAGUES-INITIALES` | Les blagues livrées avec l'outil, ajoutées une seule fois à un document. | `src/lib/blagues.ts` |

## PERSONNALISATION

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§PERSONNALISATION-PHOTO` | La photo d'avatar, recadrée au centre et réduite sur l'appareil avant d'être rangée | `src/lib/photo.ts` |
| `§PERSONNALISATION-REGLES` | La personnalisation visuelle (lot 10) : avatar, thème, couleur | `src/lib/personnalisation.ts` |

## PILOTAGE

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§PILOTAGE-CALCULS` | Les calculs de la tour de contrôle (une carte par personne encadrée) et des vues | `src/lib/pilotage.ts` |

## REFERENTIELS

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§REFERENTIELS` | Les listes de valeurs partagées par le schéma Grist et l'interface : rôles, | `src/lib/referentiels.ts` |

## REGLAGES

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§REGLAGES-AFFICHAGE` | L'affichage d'une page (liste, calendrier, frise), selon les réglages de la personne. | `src/hooks/useAffichage.ts` |
| `§REGLAGES-LIRE` | Lit les réglages, en remplaçant prudemment tout ce qui manque ou paraît douteux. | `src/lib/parametres.ts` |
| `§REGLAGES-PARAMETRES` | Les réglages personnels de l'agent, rangés en JSON dans la colonne | `src/lib/parametres.ts` |

## SAUVEGARDE

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§SAUVEGARDE-RAPPEL` | Lot 13 : la sauvegarde locale du document, et le rappel discret à l'administrateur | `src/lib/sauvegarde.ts` |

## SCHEMA

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§SCHEMA-AGENTS` | Les membres de la division : identité, rôle, bureaux, et leurs réglages personnels | `src/grist/schema.ts` |
| `§SCHEMA-CONNEXIONS` | Une ligne par ouverture du widget ; voir §SESSION-GRIST pour le procédé. | `src/grist/schema.ts` |
| `§SCHEMA-DOSSIERS` | Le cœur de l'outil : un dossier, son bureau pilote, son responsable, ses personnes en appui, | `src/grist/schema.ts` |
| `§SCHEMA-ETIQUETTES` | Les étiquettes : personnelles, d'équipe ou officielles (voir §ETIQUETTES-TYPES). | `src/grist/schema.ts` |
| `§SCHEMA-FINITIONS` | Finitions d'affichage dans Grist : une colonne de référence affiche un nom | `src/grist/schema.ts` |
| `§SCHEMA-HISTORIQUE` | Le journal : une ligne par modification (qui, quand, avant, après). La mémoire des | `src/grist/schema.ts` |
| `§SCHEMA-INSTALLATION` | Les actions Grist qui créent ce qui manque. Une table absente est créée vide, puis | `src/grist/schema.ts` |
| `§SCHEMA-LISTE` | Toutes les tables, dans l'ordre où l'installation les crée. Une nouvelle table s'ajoute | `src/grist/schema.ts` |
| `§SCHEMA-MANQUANTS` | La liste de ce qui manque, en français lisible, pour l'écran d'installation. | `src/grist/schema.ts` |
| `§SCHEMA-REGLE` | La structure des tables que l'outil attend dans le document Grist. | `src/grist/schema.ts` |
| `§SCHEMA-TACHES` | Les étapes d'un dossier, chacune avec son responsable, son échéance et son avancement. | `src/grist/schema.ts` |

## SECTEURS

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§SECTEURS-COLLEGES` | Libellé de collège du fichier → UAI de l'annuaire, seulement s'il n'y a qu'une possibilité. | `src/lib/secteurs.ts` |
| `§SECTEURS-COMMUNES` | Commune du fichier → code INSEE, par essais successifs du plus sûr au plus tolérant. | `src/lib/secteurs.ts` |
| `§SECTEURS-COULEURS` | Le coloriage des zones : deux zones voisines n'ont jamais la même couleur. | `src/lib/secteurs.ts` |
| `§SECTEURS-LIRE-FICHIER` | Lit une feuille du fichier : collège reporté, commune, effectif de CM2. | `src/lib/secteurs.ts` |
| `§SECTEURS-REGLES` | Lot 15 : les secteurs de collège par commune, et les zones de la carte. | `src/lib/secteurs.ts` |
| `§SECTEURS-ZONES` | Les collèges de secteur de chaque commune, pour une rentrée. | `src/lib/secteurs.ts` |

## SESSION

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§SESSION-GRIST` | Les sessions : savoir qui utilise l'outil, sans lui demander de se présenter. | `src/grist/session.ts` |
| `§SESSION-OUVRIR` | Ouvre une session en trois temps : ménage des sessions abandonnées, création de la | `src/grist/session.ts` |
| `§SESSION-REGLES` | Les règles des sessions : heure courante, clé unique, et connexions abandonnées | `src/lib/session.ts` |
| `§SESSION-SIGNAL` | Signale régulièrement que le widget est toujours ouvert. Renvoie la fonction d'arrêt. | `src/grist/session.ts` |

## SITUATIONS

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§SITUATIONS-DEMANDES` | Les demandes qui m'attendent (« À faire pour moi »). | `src/lib/situations.ts` |
| `§SITUATIONS-PROPOSER` | La personne proposée d'office : la cheffe du bureau pour une validation, le chef pour une signature. | `src/lib/situations.ts` |
| `§SITUATIONS-REGLES` | Les situations (« à envoyer », « en attente de signature »…) et les demandes internes. | `src/lib/situations.ts` |

## TECHNICIEN

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§TECHNICIEN-JOURNAL-ERREURS` | Le journal des erreurs (lot 9), anonyme : aucune personne n'y figure. | `src/technique/journal.ts` |
| `§TECHNICIEN-JOURNALISER` | Note une erreur (regroupée avec ses semblables), sans jamais en provoquer une. | `src/technique/journal.ts` |
| `§TECHNICIEN-REGROUPER` | Regroupe les lignes de la veille et d'avant par jour, et efface les identifiants. | `src/technique/usage.ts` |
| `§TECHNICIEN-USAGE` | Les statistiques d'usage anonymes (lot 9). | `src/technique/usage.ts` |

## TESTS

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§TESTS-REPERES` | Garde-fou des repères « § » : chacun est unique, et la table docs/REPERES.md | `src/lib/reperes.test.ts` |

## TEXTE

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§TEXTE-OUTILS` | Petits outils de texte : liens cliquables dans un message, libellé d'un jour (« hier », « lundi »…). | `src/lib/texte.ts` |

## VISIO

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§VISIO-LIENS` | Lot 13 : les liens de visioconférence des événements (Visio de l'État, Webconférence, | `src/lib/visio.ts` |
