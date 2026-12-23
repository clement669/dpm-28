# Installer et mettre à jour l'outil dans Grist

Ce guide s'adresse à qui installe l'outil dans un document Grist, ou le fait passer d'un lot au
suivant : moi aujourd'hui, peut-être vous demain. Rien n'y est difficile, mais l'ordre des
étapes compte ; je les ai donc consignées une fois pour toutes.

L'adresse du widget est **https://clement669.github.io/dpm-28/**.

## 1. Première installation

1. Dans votre espace sur grist.numerique.gouv.fr, créez un document vide, par exemple
   « Pilotage DPM ».
2. Cliquez sur **Ajouter nouveau**, puis **Ajouter une page**. Choisissez le widget
   **Personnalisé**, avec les données de n'importe quelle table pour l'instant, et validez.
3. Dans le panneau de droite, onglet du widget, choisissez l'**URL personnalisée** et collez
   l'adresse du widget. Accordez-lui l'**Accès complet au document** : sans cela, il ne peut ni
   lire ni écrire quoi que ce soit.
4. Le widget propose de créer ses tables. Sur un document neuf, il demande d'abord le **mot de passe
   d'installation**, que seul l'auteur connaît (voir « Le mot de passe d'installation » plus bas), puis
   vous laisse choisir le nom, le sous-titre et l'icône de l'outil (modifiables ensuite dans « Gérer
   l'équipe »), puis il crée tout. Des pages techniques
   apparaissent alors dans Grist (Agents, Dossiers, Taches, Historique, Signal, Connexions…). Ne
   vous en inquiétez pas, c'est l'arrière-boutique de l'outil.
5. **Rattachez le widget à la table « Signal »** : dans le panneau de droite, onglet « Données »
   (ou « Sélectionner les données »), choisissez **Signal**. C'est grâce à elle que les
   modifications des uns apparaissent aussitôt chez les autres. Pour vérifier : menu Paramètres
   (la roue dentée) → « Mise à jour en direct ».
6. À votre première visite, complétez votre fiche : prénom, nom, rôle, bureaux. Sur un document
   neuf, la première fiche devient administrateur d'office (depuis la version 0.83.0).

### Le mot de passe d'installation (depuis la version 0.83.0)

L'outil distingue trois cas en s'ouvrant. Un document complet s'ouvre directement. Une base de
l'outil restée quelques versions en arrière (elle contient toutes les tables de la version 0.41)
propose « Mettre à jour le document », sans mot de passe. Tout autre document (vierge, ou d'une autre
structure) demande le mot de passe d'installation avant de créer quoi que ce soit.

Le code ne contient que l'**empreinte** du mot de passe (constante `REFERENCE_SOCLE` de
`src/grist/protection.ts`). Pour en changer : ouvrez `https://clement669.github.io/dpm-28/empreinte.html`,
saisissez la nouvelle phrase de passe (le calcul se fait sur le poste, rien n'est envoyé), puis
remplacez la constante par l'empreinte obtenue et publiez une version.

Ce que cette protection vaut : elle arrête une personne qui voudrait utiliser l'outil sans vous. Elle
n'arrête pas un développeur décidé, puisque le code est public et libre : il peut retirer ce contrôle
d'une version modifiée (la licence l'y autorise, à condition de garder la mention d'auteur et de
signaler la modification). Et l'empreinte étant publique, un mot de passe court se retrouve par essais
successifs : choisissez une phrase de passe d'au moins quatre mots sans lien entre eux.

## 2. Passer à une nouvelle version

En général, il n'y a rien à faire : la nouvelle version est publiée automatiquement et chacun la
reçoit à la prochaine ouverture. Si elle a besoin de nouveaux éléments dans le document, elle
l'annonce (« Une nouvelle version est arrivée ») : cliquez sur **Mettre à jour le document**. Rien
de ce qui existe n'est modifié ni supprimé ; la mise à jour ne fait qu'ajouter.

Certains lots demandent toutefois un petit geste après la mise à jour. Les voici, dans l'ordre.

**Lot 1 (version 0.2.0).** Faites l'étape 5 ci-dessus : rattacher le widget à « Signal ».

**Lot 2 (version 0.3.0).** Cochez **Administrateur** sur votre propre ligne de la table « Agents »,
directement dans Grist. On ne le fait qu'une fois : ensuite, la page « Gérer l'équipe » du menu
Paramètres permet de tout régler depuis l'outil. Vérifiez aussi les rôles : « Cheffe de bureau »
pour les cheffes, « Chef de division » pour le chef. L'accord (Chef ou Cheffe) se règle dans
« Mon profil ».

**Lot 3 (version 0.4.0).** La mise à jour crée les tables Etiquettes, Jalons, Messages et
Lectures. Rien d'autre à faire.

**Lot 4 (version 0.5.0).** La mise à jour ajoute la colonne Parametres (table Agents) et la table
Configuration. Ensuite, dans Paramètres → **Installer l'application**, l'administrateur colle une
fois l'adresse de la page de l'outil : chacun disposera alors du lien, du QR code et du
pas-à-pas.

**Lot 5 (version 0.6.0).** La mise à jour crée les tables Situations et Notifications. Rien
d'autre à faire.

**Lot 7 (version 0.8.0).** La mise à jour crée la table Blagues (garnie des blagues choisies par
l'équipe) et la colonne Remercie (table Notifications). Réglez ensuite les **horaires de la
division** dans Paramètres → Gérer l'équipe (17 h par défaut). Pour ajouter une blague, il suffit
d'une ligne dans la table Blagues : Debut, Milieu (facultatif), Chute ; un *texte* entre
astérisques passe en italique. Cochez « Masquee » pour retirer une blague sans la supprimer, et
renseignez « PlusSouventPour » si un rôle doit la voir plus souvent que les autres.

**Lot 9 (version 0.10.0).** La mise à jour crée les tables Retours, Erreurs, Usage et Archives.
L'export Excel et la sauvegarde qui précède un archivage se téléchargent depuis le widget ; si
rien ne vient, autorisez les téléchargements pour grist.numerique.gouv.fr dans le navigateur.

**Lot 10 (version 0.11.0).** La mise à jour crée la colonne Meteo (table Dossiers). Rien d'autre à
faire. Avatar, thème, couleur d'accent, tuiles et raccourcis sont rangés dans la colonne
Parametres de chaque agent ; une photo d'avatar n'y pèse que quelques kilo-octets (160 × 160
pixels).

**Lot 11 (version 0.12.0).** La mise à jour crée les tables Periodes, Conges, Indisponibilites,
Fermetures et Evenements. Le chef de division (ou l'administrateur) ouvre ensuite le premier
tableau dans **Congés** ; « Reprendre un tableau Excel » y recopie les congés déjà posés dans le
fichier « Congés DPM ». Le nombre minimum de présents (2 par défaut) se règle au même endroit ; il
est rangé sous la clé « SeuilPresents » de la table Configuration.

**Lot 12 (version 0.13.0).** La mise à jour crée les tables Modeles, ModelesTaches,
ModelesJalons, Liens, PiecesJointes et Envois, ainsi que les colonnes Modele et Precedent de la
table Dossiers. Ouvrez ensuite le **Diagnostic technique** : la carte « Pièces jointes » doit être
verte. Si elle est orange, l'outil ne peut pas joindre de fichiers sur cette instance de Grist ;
les liens fonctionnent toujours. Signalez-le, et ajoutez les fichiers directement dans la table
PiecesJointes. La table Envois ne sert qu'à éviter les doublons après une coupure de réseau ;
l'outil efface lui-même les clés de plus de 30 jours.

**Lot 13 (version 0.14.0).** La mise à jour crée la colonne LienVisio de la table Evenements (et,
depuis la version 0.14.2, la colonne JourFin de la table Fermetures : une fermeture du service
peut couvrir une période, et ses jours ouvrés comptent comme congés à poser). Ouvrez ensuite le
**Diagnostic technique** :

- « Calendrier scolaire officiel » doit être vert : les vacances (zone B, académie
  d'Orléans-Tours) sont lues sur data.education.gouv.fr, et il n'y a plus de dates à saisir
  chaque année. S'il est orange, le site du ministère ne répond pas depuis le poste (pare-feu,
  proxy) ; l'outil se rabat alors sur sa copie, ou sur ses dates intégrées, connues jusqu'à
  l'été 2028.
- « Sauvegarde du document » doit être vert : l'administrateur peut alors télécharger le document
  complet depuis **Espace technicien › Export**. S'il est orange, passez par le menu du document
  Grist, « Télécharger ».

**Lot 14 (version 0.15.0).** La mise à jour crée la table Annuaire, où sont rangées les
corrections et les compléments de l'équipe. L'administrateur ouvre ensuite **Annuaire** ›
**Importer des civilités** et choisit le fichier des directions (colonnes UAI ou RNE, civilité,
nom). Un second fichier (RECAP_EILE, par exemple, qui connaît les civilités des écoles privées)
complète le premier sans rien écraser. Le Diagnostic vérifie que les trois sources officielles
répondent.

**Lot 15 (versions 0.16.0 et 0.17.0).** La mise à jour crée la table Secteurs : le collège de
secteur de chaque commune, par rentrée. L'administrateur ouvre ensuite **Carte** › **Importer les
secteurs de collège** (en bas du panneau) et choisit le fichier « Montants CM2 par secteur de
CLG », enregistré au format .xlsx ; un .xls s'ouvre dans Excel, puis « Enregistrer sous » ›
« Classeur Excel ». La feuille de chaque rentrée s'importe à part. Le Diagnostic vérifie aussi
les contours des communes (geo.api.gouv.fr). La recherche d'adresse de la carte interroge la Base
Adresse Nationale (api-adresse.data.gouv.fr) ; si le pare-feu la bloque, la carte s'en passe.

**Lot 16 (version 0.18.0).** La mise à jour crée la table Courriers : les modèles de courrier de
l'équipe, rédigés dans l'outil ou rangés en fichier Word (pièce jointe). Rien d'autre à faire : la
page Courriers prend ses destinataires dans l'annuaire. L'expéditeur et le lieu des courriers se
règlent depuis le ruban (bouton **En-tête**) et s'enregistrent dans Configuration.

**Version 0.18.1.** La mise à jour ajoute deux colonnes à la table Agents : Poste (le numéro
MiCollab de chacun, quatre chiffres en général) et HorsOrganigramme (une case, pour retirer
quelqu'un de l'organigramme sans toucher à sa fiche).

**Lot 18 (version 0.19.0).** La mise à jour crée deux tables : Dictionnaire (les mots appris par
l'équipe) et Contestations (les règles du correcteur contestées, et les décisions prises). Le
correcteur lui-même ne demande rien : Grammalecte est publié avec l'outil (dossier
`correcteur/`, environ 9 Mo, chargés au premier texte relu puis gardés par le navigateur) et
travaille sur le poste, sans aucun appel extérieur.

**Version 0.20.0.** La mise à jour crée la table Registre (le registre du courrier départ). Sa
colonne Numero est une formule : Grist y calcule le même numéro que l'outil (le rang de la ligne
dans son année). Ne supprimez pas de ligne de cette table : les numéros suivants changeraient ;
l'outil, lui, ne supprime jamais, il annule. Ensuite, l'administrateur saisit les signataires
habituels et leur bloc de signature : registre, lien « Les signataires et leurs blocs de
signature » en bas de page (clé « Signataires » de Configuration).

**Version 0.20.1.** La mise à jour crée les colonnes Texte (le texte lu dans le document, pour
la recherche) et Traitement (ce qui a été fait : texte reconnu, allègement) de la table
PiecesJointes. La lecture des scans ne demande rien d'autre : Tesseract, pdf.js et pdf-lib sont
publiés avec l'outil (dossier `ocr/` ; un poste en charge environ 7 Mo à la première lecture, gardés
par le navigateur) et travaillent sur le poste, sans aucun appel extérieur. Si un pare-feu
bloquait les fichiers WebAssembly (`.wasm.js`), les PDF partiraient simplement tels quels.

**Version 0.20.2.** La mise à jour crée les tables Procedures (la bibliothèque), EtapesProcedures
(le journal de l'édition à plusieurs) et PresencesProcedures (qui a une procédure ouverte), et
la colonne Direct de la table Signal. Le widget doit rester rattaché à « Signal » : c'est par
cette colonne que les collègues voient les frappes des autres dans la seconde, sans que tout
l'outil se relise. **Ne supprimez aucune ligne d'EtapesProcedures** : le texte des procédures et
leur historique se reconstruisent à partir d'elles. PresencesProcedures, elle, se vide toute
seule. Ouvrez ensuite le **Diagnostic technique** : la carte « Procédures à plusieurs » doit être
verte (l'outil lit le journal par l'API SQL de Grist). Orange, tout fonctionne quand même, en
relisant plus de données à chaque modification.

**Version 0.20.3.** La mise à jour crée la colonne Nature de la table Procedures : « Procédure »
ou « Document ». Les lignes déjà présentes, sans nature, restent des procédures.

**Version 0.21.0.** La mise à jour crée la table ImagesEcrits : elle tient les images des
documents (et le bloc-marque) dans une colonne « Pièces jointes », sans quoi Grist les effacerait
un jour comme inutilisées. Ne la videz pas. Réglez ensuite le **papier à en-tête** : ouvrez un
document, insérez l'en-tête, sélectionnez-le, puis **Papier à en-tête…** (bloc-marque : le fichier
SVG d'origine de l'académie, ou l'image de votre modèle Word ; la mention « Direction des services
départementaux… » si l'image ne la contient pas ; service, adresse, indicatif des lignes
directes, bureaux). Il est rangé
dans Configuration, clé « PapierEnTete ». Après la mise à jour, chacun recharge l'outil une fois
avant d'écrire dans un document partagé : un outil resté ouvert sur l'ancienne version ne
reconnaîtrait pas les nouvelles mises en forme de ses collègues.

**Version 0.27.0.** La mise à jour crée les tables de la messagerie : ClesPostes, Conversations,
Enveloppes, MessagesTchat et LecturesTchat. Leur contenu est chiffré : n'y touchez pas à la main
(une ligne de ClesPostes modifiée ou supprimée empêcherait un collègue de lire ses conversations).
Si vous posez des règles d'accès dans Grist, laissez chacun lire et ajouter des lignes dans ces
cinq tables : la confidentialité tient au chiffrement, pas aux droits.

**Version 0.29.1.** La mise à jour ajoute la colonne Statut (table Agents) : le statut que chacun
choisit (en réunion, en déplacement…). Chacun doit pouvoir modifier sa propre ligne, comme pour
ses réglages.

**Clés de la table Configuration écrites par l'outil lui-même.** « DerniereSauvegarde » et
« DerniereSauvegardePar » retiennent la dernière sauvegarde complète ; « PeriodesEcartees » garde
les vacances décochées lors de l'ouverture des tableaux d'une année, pour ne plus les reproposer ;
« CourrierExpediteur » et « CourrierLieu » portent l'en-tête des courriers rédigés dans l'outil ;
« Signataires » et « PapierEnTete » (0.21.0) se règlent depuis l'outil, par l'administrateur.
Inutile d'y toucher dans Grist.

**Version 0.111.0.** La mise à jour crée les quatre tables de Calculer : Classeurs (la liste), PhotosClasseurs
(l'état d'un classeur, en morceaux), EtapesClasseurs (le journal des saisies) et PresencesClasseurs (qui a un
classeur ouvert). **Ne supprimez aucune ligne de PhotosClasseurs ni d'EtapesClasseurs** : le contenu des classeurs
et leur historique se reconstruisent à partir d'elles.

## 3. En faire une application (je le recommande)

Le pas-à-pas figure aussi dans l'outil : menu Paramètres → **Installer l'application**, avec le
lien et un QR code pour les téléphones. Les captures d'écran sont décrites dans
`public/aide/LISEZMOI.md`.

Pour ouvrir l'outil dans sa propre fenêtre, sans les menus de Grist :

1. Ouvrez la page du widget en ajoutant `?style=singlePage` à son adresse, par exemple
   `https://grist.numerique.gouv.fr/o/…/Pilotage-DPM/p/2?style=singlePage`.
2. Dans Edge : menu **…** → **Applications** → **Installer ce site en tant qu'application**.
3. L'outil apparaît dans le menu Démarrer et peut être épinglé à la barre des tâches.

Le service informatique peut aussi déployer cette application sur tous les postes par une
stratégie d'Edge, ce qui épargne la manœuvre à chacun.

## 4. Les collègues

Partagez le document avec le rôle **Éditeur** : le widget doit pouvoir écrire. Chacun complète sa
fiche à sa première visite ; le rôle et les bureaux se corrigent ensuite dans « Gérer l'équipe »,
ou dans la table « Agents ».

## Si quelque chose ne va pas

| Ce que l'on constate | La cause la plus probable |
| --- | --- |
| « Grist ne répond pas » | L'accès du widget n'est pas « Accès complet au document » |
| Une page blanche | Une mauvaise adresse, ou une publication GitHub Pages pas encore terminée |
| Les modifications des collègues mettent 30 secondes à apparaître | Le widget n'est pas rattaché à « Signal » (étape 5) |
| Tout autre souci | Menu Paramètres → « Diagnostic technique », puis une capture d'écran à l'administrateur |
