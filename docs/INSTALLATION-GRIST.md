# Installer et mettre à jour le widget dans Grist

Adresse du widget : **https://clement669.github.io/dpm-28/**

## 1. Première installation

1. Dans votre espace sur grist.numerique.gouv.fr, créez un document vide, par exemple « Pilotage DPM ».
2. Cliquez sur **Ajouter nouveau**, puis **Ajouter une page**. Choisissez le widget **Personnalisé**,
   avec les données de n'importe quelle table pour l'instant, puis validez.
3. Dans le panneau de droite, onglet du widget, choisissez l'option d'**URL personnalisée** et collez
   l'adresse du widget. Donnez-lui l'**Accès complet au document**.
4. Le widget propose de créer ses tables : cliquez sur le bouton. Des pages techniques apparaissent dans
   Grist (Agents, Dossiers, Taches, Historique, Signal, Connexions) ; c'est normal.
5. **Rattachez le widget à la table « Signal »** : dans le panneau de droite, onglet « Données » (ou
   « Sélectionner les données »), choisissez **Signal**. C'est ce qui permet la mise à jour en direct
   entre collègues. Vérification : menu Paramètres (roue dentée) → « Mise à jour en direct ».
6. Lors de votre première visite, complétez votre fiche (prénom, nom, rôle, bureaux).

## 2. Mise à jour vers une nouvelle version

Rien à faire en général : la nouvelle version est publiée automatiquement. Si elle a besoin de nouveaux
éléments dans le document, elle affiche « Une nouvelle version est arrivée » : cliquez sur
**Mettre à jour le document**. Rien de ce qui existe n'est modifié ni supprimé.

Passage au lot 1 (version 0.2.0) : après la mise à jour du document, faites l'étape 5 ci-dessus
(rattacher le widget à « Signal »).

Passage au lot 2 (version 0.3.0) : après la mise à jour du document, cochez **Administrateur** sur votre
ligne de la table « Agents » directement dans Grist (une seule fois : ensuite, la page « Gérer l'équipe »
du menu Paramètres permet de tout régler depuis l'outil). Vérifiez aussi les rôles : « Cheffe de bureau »
pour les cheffes, « Chef de division » pour le chef ; l'accord (Chef/Cheffe) se règle dans « Mon profil ».

Passage au lot 3 (version 0.4.0) : la mise à jour du document crée les tables Etiquettes, Jalons,
Messages et Lectures. Rien d'autre à faire.

Passage au lot 4 (version 0.5.0) : la mise à jour ajoute la colonne Parametres (table Agents) et la
table Configuration. Ensuite, dans Paramètres → **Installer l'application**, collez une fois l'adresse
de la page de l'outil (administrateur) : chacun aura alors le lien, le QR code et le pas-à-pas.

Passage au lot 5 (version 0.6.0) : la mise à jour crée les tables Situations et Notifications.
Rien d'autre à faire.

Passage au lot 7 (version 0.8.0) : la mise à jour crée la table Blagues (avec les blagues choisies
par l'équipe) et la colonne Remercie (table Notifications). Ensuite, dans Paramètres → Gérer l'équipe,
réglez les **horaires de la division** (17 h par défaut).
Pour ajouter une blague : une ligne dans la table Blagues (Debut, Milieu facultatif, Chute ; *texte*
entre astérisques pour l'italique). Cochez « Masquee » pour retirer une blague sans la supprimer, et
renseignez « PlusSouventPour » pour qu'un rôle la voie plus souvent.
Passage au lot 9 (version 0.10.0) : la mise à jour crée les tables Retours, Erreurs, Usage et
Archives. L'export Excel et la sauvegarde avant archivage se téléchargent depuis le widget : si rien
ne se télécharge, autorisez les téléchargements pour grist.numerique.gouv.fr dans le navigateur.

Passage au lot 10 (version 0.11.0) : la mise à jour crée la colonne Meteo (table Dossiers). Rien
d'autre à faire. Avatar, thème, couleur d'accent, tuiles et raccourcis sont rangés dans la colonne
Parametres de chaque agent ; une photo d'avatar y occupe quelques kilo-octets (160 × 160 pixels).

Passage au lot 11 (version 0.12.0) : la mise à jour crée les tables Periodes, Conges,
Indisponibilites, Fermetures et Evenements. Ensuite, le chef de division (ou l'administrateur) ouvre
le premier tableau dans **Congés** ; « Reprendre un tableau Excel » recopie les congés déjà posés dans
le fichier « Congés DPM ». Le nombre minimum de présents par défaut (2) se règle au même endroit
(clé « SeuilPresents » de la table Configuration).

Passage au lot 12 (version 0.13.0) : la mise à jour crée les tables Modeles, ModelesTaches,
ModelesJalons, Liens, PiecesJointes et Envois, et les colonnes Modele et Precedent de la table
Dossiers. Ensuite, ouvrez **Diagnostic technique** : la carte « Pièces jointes » doit être verte. Si
elle est orange, l'outil ne peut pas joindre de fichiers sur cette instance de Grist (les liens
fonctionnent toujours) : signalez-le, et ajoutez les fichiers directement dans la table PiecesJointes.
La table Envois ne sert qu'à éviter les doublons après une coupure de réseau ; l'outil efface lui-même
les clés de plus de 30 jours.

Passage au lot 13 (version 0.14.0) : la mise à jour crée la colonne LienVisio de la table
Evenements (et, en version 0.14.2, la colonne JourFin de la table Fermetures : une fermeture du
service peut couvrir une période ; ses jours ouvrés sont comptés comme congés à poser). Ensuite, ouvrez **Diagnostic technique** :

- « Calendrier scolaire officiel » doit être vert : les vacances (zone B, académie d'Orléans-Tours)
  sont lues sur data.education.gouv.fr, il n'y a plus de dates à saisir chaque année. Orange : le
  site du ministère ne répond pas depuis le poste (pare-feu, proxy) ; l'outil utilise alors sa copie
  ou ses dates intégrées (connues jusqu'à l'été 2028).
- « Sauvegarde du document » doit être vert : l'administrateur peut alors télécharger le document
  complet depuis **Espace technicien › Export**. Orange : utilisez le menu du document Grist,
  « Télécharger ».

Passage au lot 14 (version 0.15.0) : la mise à jour crée la table Annuaire (corrections et
compléments de l'équipe). Ensuite, l'administrateur ouvre **Annuaire** › **Importer des civilités**
et choisit le fichier des directions (colonnes UAI ou RNE, civilité, nom) ; un second fichier
(par exemple RECAP_EILE, qui a les civilités des écoles privées) complète sans rien écraser.
Le Diagnostic vérifie que les trois sources officielles répondent.

Passage au lot 15 (version 0.16.0) : la mise à jour crée la table Secteurs (collège de secteur de
chaque commune, par rentrée). Ensuite, l'administrateur ouvre **Carte** › **Importer les
secteurs de collège** (en bas du panneau, depuis la version 0.17.0) et choisit le fichier « Montants CM2 par secteur de CLG », enregistré au format .xlsx
(un .xls s'ouvre dans Excel puis « Enregistrer sous » › « Classeur Excel ») ; la feuille de chaque
rentrée s'importe à part. Le Diagnostic vérifie aussi les contours des communes (geo.api.gouv.fr).
La recherche d'adresse de la carte interroge la Base Adresse Nationale (api-adresse.data.gouv.fr) :
si le pare-feu la bloque, la carte fonctionne sans elle.

Nouvelles clés de la table Configuration, écrites par l'outil : « DerniereSauvegarde » et
« DerniereSauvegardePar » (dernière sauvegarde complète), « PeriodesEcartees » (vacances décochées
lors de l'ouverture des tableaux d'une année, pour ne plus les reproposer).

## 3. En faire une application (recommandé)

Le pas-à-pas est aussi dans l'outil : menu Paramètres → **Installer l'application** (avec le lien
et un QR code pour les téléphones). Captures d'écran : voir `public/aide/LISEZMOI.md`.

Pour ouvrir l'outil dans sa propre fenêtre, sans les menus de Grist :

1. Ouvrez la page du widget en ajoutant `?style=singlePage` à son adresse, par exemple
   `https://grist.numerique.gouv.fr/o/…/Pilotage-DPM/p/2?style=singlePage`.
2. Dans Edge : menu **…** → **Applications** → **Installer ce site en tant qu'application**.
3. L'outil apparaît dans le menu Démarrer et peut être épinglé à la barre des tâches.

Le service informatique peut aussi déployer cette application sur tous les postes par une stratégie d'Edge.

## 4. Collègues

Partagez le document avec le rôle **Éditeur** (le widget doit pouvoir écrire). Chacun complète sa
fiche à sa première visite. Le rôle et les bureaux peuvent être corrigés dans la table « Agents ».

## Si quelque chose ne va pas

| Symptôme | Cause probable |
| --- | --- |
| « Grist ne répond pas » | L'accès du widget n'est pas « Accès complet au document » |
| Page blanche | Mauvaise adresse, ou publication GitHub Pages pas encore terminée |
| Les modifications des collègues mettent 30 s à apparaître | Le widget n'est pas rattaché à « Signal » (étape 5) |
| Autre souci | Menu Paramètres → « Diagnostic technique », puis capture d'écran |
