# Qui voit quoi

L'outil sépare les responsabilités, non les personnes : toute l'équipe voit l'état général, chacun voit le détail de ce qui le concerne. J'ai tenu à ce que tout cela soit dit noir sur blanc ; la confiance se nourrit de clarté.

## Les dossiers {#dossiers}

- **Agent** : le détail de ses dossiers (responsable, en appui, ou tâche confiée) ; pour les autres, le titre, l'avancement et l'échéance.
- **Cheffe de bureau** : tout le détail des dossiers de son bureau.
- **Chef de division** : tout.

Voir le détail d'un dossier permet de le modifier. Changer le responsable ou les personnes en appui demeure réservé à l'encadrement.

## Documents et liens {#documents}

Les liens et les pièces jointes d'un dossier s'affichent pour les personnes qui voient le dossier en détail. Les fichiers sont rangés dans le document Grist de la division et ne sont envoyés nulle part ailleurs ; comme le reste des données, ils restent consultables dans Grist par l'équipe.

## Congés et calendrier {#conges}

- Les **tableaux de congés** sont visibles de toute l'équipe, comme l'était le fichier Excel partagé : chacun voit qui est absent, pour s'organiser.
- Le **calendrier** indique seulement « absent » : jamais s'il s'agit d'un congé ou d'une indisponibilité.
- Les **indisponibilités longues** n'ont pas de motif : il n'est ni demandé ni enregistré.
- On ne pose des congés que pour soi, ou pour les personnes qu'on encadre (elles en sont alors prévenues).

## La messagerie {#messagerie}

- Votre **statut** (en réunion, en déplacement…) : celui que vous choisissez, jusqu'à la fin que vous avez fixée ; sinon, un statut automatique (« Pas joignable » le week-end, les jours fériés et en dehors de vos horaires, « Absence » un jour de congé, sans le motif, « En ligne » quand l'outil est ouvert). Toute l'équipe le voit. Vous pouvez régler ou couper le statut automatique dans [Mes réglages](aide:reglages#statut). L'outil n'affiche jamais l'heure à laquelle quelqu'un s'est connecté.
- Les **conversations** de la messagerie sont chiffrées de bout en bout : seuls leurs membres les lisent. Le document Grist ne contient du texte, des réactions et des noms de groupe que des suites de caractères illisibles ; personne d'autre, l'administrateur compris, ne peut les lire. Restent visibles dans Grist les membres de chaque conversation, l'heure des messages et l'avancée de la lecture (voir [la messagerie](aide:messagerie#confidentialite)).
- Les **discussions des dossiers**, regroupées dans la même fenêtre, ne sont pas chiffrées : elles sont visibles des personnes du dossier et de leur encadrement, comme le dossier.

## L'annuaire et la carte {#annuaire}

- Les établissements, mairies et maires viennent des sources officielles publiques ; l'outil les lit sans rien leur envoyer.
- Les noms des directeurs et directrices, et les compléments de l'équipe, sont rangés dans le document Grist de la division, visibles de l'équipe comme le reste. Chaque correction garde son auteur et sa date.
- Du Répertoire national des élus, l'outil ne lit que la commune, le nom, le prénom et la civilité : jamais la date de naissance, ni la profession.
- **Carte** : le fond de plan vient de l'IGN, les contours des communes de geo.api.gouv.fr ; l'outil les lit sans rien envoyer. La **recherche de la carte** n'envoie à la Base Adresse Nationale que ce qui ressemble à une adresse (un numéro, un type de voie), sans nom ni autre information ; un nom d'établissement ou de commune ne quitte pas l'outil.
- **Secteurs de collège** : le fichier importé est lu sur le poste ; seuls les collèges, les communes et les effectifs de CM2 (des nombres, aucun nom d'élève) vont dans le document Grist.

## Ce qui sort de l'outil {#sorties}

- **Calendrier scolaire** : l'outil lit les dates des vacances sur le site du ministère (data.education.gouv.fr). Il ne lui envoie aucune donnée de la division.
- **Effectifs des écoles dans le temps** : l'outil lit sur le même site les effectifs publiés par école depuis 2009 (des chiffres agrégés, sans aucun nom d'élève), la liste des écoles fermées du département (commune, nature, date de fermeture) et les effectifs des collèges par niveau. Il ne lui envoie aucune donnée de la division.
- **Albert, l'IA de l'État** (logiciel pour Windows seulement, avec votre clé Albert) : le texte que vous lui confiez part chez Albert, hébergé en France. Cela vaut pour le résumé d'une pièce jointe, les demandes faites dans Rédiger (bouton **IA**, clic droit, Ctrl J) la [relecture discrète](aide:correcteur#albert) des paragraphes achevés et la [suite proposée au fil de la saisie](aide:correcteur#completion), toutes deux désactivables dans Mes réglages. Rien d'autre n'est envoyé.
- **Boîte mail** (logiciel pour Windows) : les messages sont lus directement sur votre serveur de courriel. Rien n'en va dans Grist, sauf ce que vous joignez à un dossier ; les mots de passe restent dans le coffre de Windows.
- **Écrire depuis la boîte mail** : le message part de votre serveur de courriel, seulement quand vous cliquez sur « Envoyer ». Vos signatures et la liste des adresses auxquelles vous avez écrit restent sur votre poste, comme vos filtres et les réponses que vous attendez.
- **Courriels** : dans le navigateur, l'outil prépare un texte ou un brouillon, que vous envoyez depuis votre messagerie. Dans le logiciel, les envois en nombre partent de votre boîte mail, après votre confirmation et la liste des destinataires. Pour ne jamais envoyer deux fois, le poste retient trois jours ce qui est parti.
- **Sauvegardes** : le document téléchargé par l'administrateur contient toutes les données de la division, noms compris. Il se range dans un dossier à accès restreint du partage réseau, comme les autres fichiers de travail de la division.

## Ce qui reste personnel {#personnel}

- Vos **réglages**, vos **étiquettes personnelles**, votre **anniversaire** et votre **niveau d'expérience** ne sont visibles que de vous.
- Le **message du jour**, les **félicitations** et les **blagues** ne sont ni tracés ni visibles de la hiérarchie.
- Les **indicateurs par personne** ne sont visibles que de la personne et de sa hiérarchie.

## Ce qui est gardé sur votre poste {#poste}

- Une **copie des données** que l'outil affiche, pour s'ouvrir tout de suite (depuis la version 0.29.12) : dans le navigateur de votre poste seulement, jamais envoyée ailleurs ; les messages de la messagerie y restent chiffrés. Elle est remplacée à chaque changement, oubliée au bout de sept jours sans ouverture, effacée quand vous vous déconnectez de l'outil ou que vous effacez les données du site dans votre navigateur.
- Les **modifications faites pendant une coupure de réseau**, le temps de les envoyer.
- L'**endroit où vous en étiez**, dans l'onglet seulement, pour reprendre après un redémarrage imprévu.

Sur un poste partagé par plusieurs personnes, déconnectez-vous de l'outil (menu de votre profil) avant de laisser la place.

## Ce que voit l'administrateur de l'outil {#administrateur}

Je suis, à ce jour, cet administrateur ; voici donc ce que je vois, et ce que je ne vois pas.

- Les **statistiques d'usage** et le **journal des erreurs** sont anonymes : personne n'y figure.
- Les **retours** que vous envoyez (« Un avis, un souci ? ») me parviennent avec votre nom ; le contexte technique n'est joint que si vous le laissez coché.
- La vue **« en tant que »**, qui sert à vérifier l'affichage de chaque rôle, est en lecture seule et masque vos données personnelles (notifications, lectures, étiquettes personnelles, réglages). Elle n'ouvre pas la messagerie.

## Ce qui est tracé {#trace}

Le journal de chaque dossier garde les modifications (qui, quoi, quand) : c'est la mémoire du dossier et le fondement des indicateurs. Les changements annulés dans les 3 secondes n'y apparaissent jamais.
