# Les repères du code

Cette table est fabriquée par `node outils/reperes.mjs` : ne la modifiez pas à la main.

Chaque repère est posé dans un commentaire du code : `§DOMAINE-SUJET`, un tiret cadratin, puis sa description.
Pour vous y rendre, copiez son nom (signe « § » compris : Maj + ! sur un clavier français) et
cherchez-le avec Ctrl+F dans votre éditeur, ou Ctrl+Maj+F pour tout le projet. Chercher le seul
domaine (`§CARTE`, `§CONGES`…) fait défiler tous les repères qui s'y rapportent.

71 repères, en 18 domaines.

## ANNUAIRE

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§ANNUAIRE-ACTUALISER` | Relit les sources (au plus une fois par jour, sauf si l'on force) et garde la copie. | `src/technique/annuaire.ts` |
| `§ANNUAIRE-ADRESSES` | Les adresses exactes des trois sources, avec les seules colonnes utiles. | `src/technique/annuaire.ts` |
| `§ANNUAIRE-PREFIXE-SORTIE` | Lot 15 : le préfixe de sortie de la téléphonie (le « 0 » de MiCollab). | `src/technique/telephone.ts` |
| `§ANNUAIRE-SOURCES` | Lot 14 : la lecture des sources officielles de l'annuaire. | `src/technique/annuaire.ts` |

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
| `§AVANCEMENT-MINUTEURS` | Les minuteurs de la règle des 3 secondes, côté interface. | `src/hooks/useDifferes.ts` |

## CALENDRIER

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§CALENDRIER-ACTUALISER` | Relit le calendrier officiel (une fois par jour au plus, sauf si l'on force). | `src/technique/calendrierScolaire.ts` |
| `§CALENDRIER-OFFICIEL` | Lot 13 : le calendrier scolaire officiel, lu sur data.education.gouv.fr. | `src/technique/calendrierScolaire.ts` |

## CARTE

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§CARTE-ANCIENNES-COMMUNES` | Les anciennes communes (déléguées, associées), pour lire les fichiers d'avant les fusions. | `src/technique/geo.ts` |
| `§CARTE-BAN` | Cherche une adresse dans la Base Adresse Nationale, limitée à la commune reconnue. | `src/technique/geo.ts` |
| `§CARTE-COMMUNES` | Charge les contours des communes (au plus une fois par mois, sauf si l'on force). | `src/technique/geo.ts` |
| `§CARTE-SOURCES` | Lot 15 : les communes d'Eure-et-Loir et la recherche d'adresses. | `src/technique/geo.ts` |

## CONGES

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§CONGES-LIRE-TABLEAU` | Retrouve, dans une feuille, la ligne des jours, les noms, et les croix de chaque demi-journée. | `src/technique/importConges.ts` |
| `§CONGES-RAPPROCHER-NOMS` | Rapproche un nom écrit dans Excel d'une fiche agent, sans souci des accents ni de l'ordre. | `src/technique/importConges.ts` |
| `§CONGES-REPRISE-EXCEL` | La reprise des tableaux du fichier Excel « Congés DPM » (.xlsm ou .xlsx). | `src/technique/importConges.ts` |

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

## DONNEES

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§DONNEES-ACTIONS` | La fabrique des actions Grist d'une modification. | `src/donnees/actions.ts` |
| `§DONNEES-APPLIQUER` | Une écriture : envoyée tout de suite si possible, sinon mise en file sur le poste. | `src/donnees/transportResilient.ts` |
| `§DONNEES-CHARGER` | Lit toutes les tables d'un coup. Une table absente revient vide, sans erreur. | `src/donnees/magasin.tsx` |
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

## EXPORT

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§EXPORT-EXCEL` | L'export Excel des données de la division (lot 9). | `src/technique/export.ts` |
| `§EXPORT-FEUILLES` | Les onglets du classeur, un par sujet. Pour exporter une nouvelle table, c'est ici. | `src/technique/export.ts` |
| `§EXPORT-XLSX` | L'écriture d'un classeur Excel (.xlsx) dans le navigateur, sans service extérieur. | `src/technique/xlsx.ts` |

## IMPORT

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§IMPORT-CLASSEUR-BRUT` | Toutes les feuilles d'un classeur, en simples tableaux de textes (imports de l'annuaire et des secteurs). | `src/technique/importConges.ts` |

## NAVIGATION

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§NAVIGATION-LIEN` | Page → adresse. Toujours passer par cette fonction pour fabriquer un lien interne : | `src/navigation.ts` |
| `§NAVIGATION-LIRE` | Adresse → page. Les morceaux de l'adresse sont décodés ici, et ici seulement. | `src/navigation.ts` |
| `§NAVIGATION-ROUTES` | La navigation par l'adresse : « #/dossiers/12 », « #/carte/commune/28218 »… | `src/navigation.ts` |

## OUTILS

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§OUTILS-REPERES` | Fabrique docs/REPERES.md, la table des repères « § » semés dans le code. | `outils/reperes.mjs` |

## REGLAGES

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§REGLAGES-AFFICHAGE` | L'affichage d'une page (liste, calendrier, frise), selon les réglages de la personne. | `src/hooks/useAffichage.ts` |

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

## SESSION

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§SESSION-GRIST` | Les sessions : savoir qui utilise l'outil, sans lui demander de se présenter. | `src/grist/session.ts` |
| `§SESSION-OUVRIR` | Ouvre une session en trois temps : ménage des sessions abandonnées, création de la | `src/grist/session.ts` |
| `§SESSION-SIGNAL` | Signale régulièrement que le widget est toujours ouvert. Renvoie la fonction d'arrêt. | `src/grist/session.ts` |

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
