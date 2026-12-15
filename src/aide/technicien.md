# Espace technicien (administration)

L'espace de l'administrateur de l'outil : les retours de l'équipe, le journal des erreurs, les statistiques d'usage, l'archivage et l'export des années passées, et la vue « en tant que ». **Paramètres** (l'écrou) → **Technicien**, ou la tuile de l'accueil. Si c'est vous qui me succédez à ce poste, bienvenue : tout ce qu'il faut pour veiller sur l'outil se trouve ici.

## La console {#console}

`Ctrl K` ouvre, pour tout le monde, [Rechercher partout](aide:recherche). Pour l'administrateur, les commandes de la console s'y ajoutent en fin de liste, dans le groupe « Administration », dès qu'on tape un mot : voir l'outil en tant que quelqu'un, effacer les vieilles notifications, vérifier les références orphelines, l'espace technicien… Les commandes sensibles demandent un second `Entrée` et sont consignées dans le journal.

## Les retours de l'équipe {#retours}

Chacun peut envoyer une idée, un souci, une question ou un merci depuis **Menu** → **Un avis ?** (ou depuis un message d'erreur). Le contexte technique est joint si la personne le souhaite. Vous répondez dans l'espace technicien : la personne est notifiée, et retrouve votre réponse dans la fenêtre des retours. Répondez à tous, même brièvement ; c'est ainsi que l'outil reste celui de l'équipe.

Une idée porte, si la personne l'a précisé, la **page concernée** (ou « Une nouvelle page ») et son **thème**. **Ajouter à la feuille de route** en fait une étape à venir de la [feuille de route](aide:feuille-de-route#administrer) : la fenêtre se préremplit, l'idée passe « En cours », et son auteur est crédité et prévenu. Une idée déjà retenue porte le lien **Dans la feuille de route**.

## Le journal des erreurs {#erreurs}

Les erreurs rencontrées par l'outil, **sans aucun nom** : une même erreur, sur la même page et la même version, est regroupée avec son nombre d'occurrences. Une erreur sans nouvelle occurrence depuis 60 jours disparaît d'elle-même.

## Les statistiques d'usage {#usage}

Quand l'outil est utilisé (carte de chaleur par jour et par heure), les temps de réponse des écritures et les pages consultées. **Tout est anonyme** : chaque ouverture compte sous un identifiant tiré au hasard, regroupé par jour dès le lendemain. Le bouton « Une pause ? » n'est jamais compté.

## Archiver une année scolaire {#archives}

Les dossiers **clos** d'une année passée sont compressés dans la table Archives (avec leurs tâches, jalons, situations, discussions et leur journal), puis retirés des tables de travail : le document s'allège d'autant. Trois étapes protègent l'opération : télécharger la sauvegarde Excel de l'année, taper **ARCHIVER**, puis confirmer. Les dossiers archivés restent consultables et peuvent être **restaurés** d'un clic.

## Sauvegarder sur un poste {#sauvegarde}

Grist garde déjà l'historique du document : on peut revenir à une version antérieure (menu « Historique du document », onglet « Instantanés »). La sauvegarde de l'onglet **Export** en fait une copie de plus, chez nous, ce qui ne nuit jamais :

- **Télécharger le document complet** : un fichier .grist avec toutes les tables et tous les réglages. En cas de besoin, il se réimporte tel quel dans Grist (« Importer un document »).
- **Copie Excel de toutes les tables** : lisible sans Grist.

Le téléchargement s'ouvre dans un nouvel onglet, avec votre session Grist ; le fichier porte le nom du document. Rangez-le dans le dossier de la division sur le partage réseau, en gardant les plus récents. Une fois par semaine suffit : au-delà, la tuile « Espace technicien » de l'accueil vous le rappelle, discrètement.

Si l'onglet affiche « No view access », vous n'êtes pas connecté à Grist dans ce navigateur : reconnectez-vous, ou passez par le menu du document Grist (en haut à gauche), « Télécharger ».

## Exporter {#export}

Un classeur Excel (lisible dans LibreOffice) avec un onglet par sujet, les noms en clair et les dates au format français ; ou une synthèse imprimable, à enregistrer en PDF. Les étiquettes personnelles et les réglages ne sont jamais exportés.

## Voir l'outil en tant que… {#en-tant-que}

Pour vérifier ce que voit chaque rôle, l'outil s'affiche avec les droits d'une autre personne. Il est alors **en lecture seule**, et les **données personnelles** de cette personne restent masquées (notifications, lectures des discussions, étiquettes personnelles, réglages). Un bandeau jaune rappelle le mode et permet de revenir à son propre compte.

## Installer l'outil sur un autre document {#autre-document}

L'outil peut se brancher sur n'importe quel document Grist vierge : il y crée lui-même toutes ses tables, sous le nom et avec l'icône de votre choix (modifiables ensuite dans « Gérer l'équipe »), et la première personne qui complète sa fiche en devient l'administrateur. Sur un document qu'il ne reconnaît pas comme une base de Pilotage DPM, il demande d'abord le **mot de passe d'installation**, que seul l'auteur de l'outil connaît. Une base simplement restée quelques versions en arrière se met à jour sans mot de passe, comme toujours. Le pas-à-pas complet est dans le guide d'installation du dépôt (docs/INSTALLATION-GRIST.md).
