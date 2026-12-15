# Pilotage DPM pour Windows

Le même Pilotage DPM, mais dans un logiciel Windows (.exe, sans installation) au lieu d'un widget dans
Grist. Il fait lui-même ce qu'une page web ne peut pas faire, parce que les serveurs refusent les appels
venus d'une page (CORS) :

- parler à **Grist avec une clé API** (sans passer par ProConnect ni par le navigateur) ;
- appeler **Albert**, l'IA de l'État, directement.

Pour l'instant, c'est un outil de développement, **pour le technicien de l'outil seul**. Une diffusion à
l'équipe attendra l'accord du service informatique (signature du code, liste blanche de l'antivirus).

## Où en est-on

- **0.1 (10 déc. 2026)** : le squelette. Au premier lancement, l'écran des réglages demande l'adresse du
  document, la clé Grist et la clé Albert (facultative), les range dans le coffre de Windows, puis vérifie
  chacune (clé reconnue, document lisible, Albert répond) en suivant le proxy de la DSDEN.
- **0.2 (10 déc. 2026)** : l'outil complet, par la clé. Second transport (`src/poste/transportPoste.ts`,
  §POSTE-TRANSPORT) : tables lues et écrites par l'API REST, pièces jointes, lecture ciblée par l'API SQL.
  Les changements des collègues : la ligne de « Signal » est relue toutes les 4 secondes (fenêtre
  visible). Liens extérieurs ouverts dans le navigateur habituel ; fichiers produits par l'outil
  enregistrés dans Téléchargements (bandeau « Ouvrir ») ; documents « à ouvrir » ouverts dans leur
  application ; téléchargement du document Grist par la clé (§POSTE-NAVIGATEUR). Réglages du poste
  accessibles par le pied de page.
- **0.3 (10 déc. 2026)** : Albert dans l'outil. Sur chaque pièce jointe d'un dossier, « Résumer avec
  Albert » (icône étincelles) : résumé, points essentiels, demandes et échéances, ce qui est cité
  (`src/poste/FenetreResume.tsx`, §POSTE-RESUME ; consigne et lecture dans `src/lib/albert.ts`, §ALBERT).
  Le modèle est choisi parmi ceux qu'Albert propose (gemma-4 d'abord). Rien n'est écrit dans le dossier :
  « Copier le résumé », ou « Placer les dates en jalons » (l'outil habituel, sans IA).

- **0.4 (10 déc. 2026)** : un installeur (NSIS, dans le profil de l'agent, sans droits d'administrateur) et la
  mise à jour depuis le logiciel (§POSTE-PILOTAGE-MAJ, §POSTE-MAJ) : un bandeau « Mettre à jour » quand une
  version plus récente est publiée, et une section « Mises à jour » dans les réglages du poste. Le
  téléchargement suit le proxy et le TLS de Windows ; l'installeur est vérifié par une signature propre au
  projet (clé publique dans `tauri.conf.json`, clé privée dans le secret `TAURI_SIGNING_PRIVATE_KEY`).

- **0.4.1 (10 déc. 2026)** : l'accueil profite du plein écran (à partir de 1440 px de large : toute la
  largeur, widgets à gauche contre le bord, tuiles sur quatre colonnes ; §STYLE-POSTE-PLEIN-ECRAN).

- **0.4.2 (10 déc. 2026)** : défilement doux à la molette (Lenis, §POSTE-DEFILEMENT) ; coupé si Windows
  réduit les animations, arrêté sous une fenêtre ouverte ; la carte et les zones qui défilent seules gardent
  leur défilement (attribut `data-defilement-natif` pour en exclure d'autres).

- **0.4.3 (10 déc. 2026)** : plein écran fenêtré (§POSTE-FENETRE) : sans barre de titre, fenêtre agrandie,
  barre des tâches visible ; F11 ou réglages du poste ; réduire, quitter ce mode et fermer au bout de
  l'en-tête (§POSTE-COMMANDES-FENETRE), qui sert aussi à déplacer la fenêtre (double-clic : agrandir).
- **0.4.4 (10 déc. 2026)** : plein écran fenêtré plus facile à trouver : bouton rond dans l'en-tête
  (§POSTE-BOUTON-PLEIN-ECRAN) et entrée « Poste » dans Paramètres, à la place d'« Installer »
  (§POSTE-PARAMETRES). Diagnostic adapté au logiciel (§DIAGNOSTIC-POSTE) : versions du cœur et de Windows,
  « Recharger l'outil » seul, messages Grist, Signal et sauvegarde propres au logiciel.
- **0.4.5 (10 déc. 2026)** : bouton rond « Rechercher une mise à jour » dans l'en-tête (§POSTE-BOUTON-MAJ) ;
  le bandeau du bas répond alors toujours : à jour (6 s), disponible, ou l'erreur.
- **0.5.0 (10 déc. 2026)** : lot A « fluidité » (§POSTE-FLUIDITE, §STYLE-POSTE-FLUIDITE) : transitions
  entre les pages (View Transitions, par §NAVIGATION-ENVELOPPE), fenêtres, panneaux et menus qui s'effacent
  en douceur (copie inerte le temps de la sortie), listes qui glissent (auto-animate, MIT), survols adoucis.
  Rien si Windows demande moins d'animations.
- **0.6.0 (10 déc. 2026)** : lot B « en-tête et annuaire » : barre « Rechercher partout » dans l'en-tête dès
  75em (§RECHERCHE-ENTETE-POSTE, §STYLE-POSTE-RECHERCHE), annuaire en liste, grille, compacte ou tableau
  (§ANNUAIRE-VUES-POSTE, §STYLE-ANNUAIRE-VUES ; choix retenu sur le poste).
- **0.6.1 (10 déc. 2026)** : carte en plus grand (cœur 0.44.1, §CARTE-AGRANDIR, §STYLE-CARTE-AGRANDIR) : élargie
  d'emblée dans le logiciel, menu rabattable, plein écran avec menu flottant « verre » déplaçable ; survol
  moins envahissant à fort zoom (§CARTE-SURVOL-PROCHE).
- **0.6.2 (10 déc. 2026)** : cœur 0.44.2 (recherche élargie, plus de rectangle noir sur la carte).
- **0.7.0 (10 déc. 2026)** : cœur 0.45.0 (données de l'académie : circonscriptions officielles, TER, EPCI, PIAL).
- **0.7.1 (11 déc. 2026)** : cœur 0.45.1 (à-plat des couches effacé quand un territoire remplit la vue).
- **0.8.0 (11 déc. 2026)** : lot C « Windows natif » (§POSTE-PILOTAGE-BUREAU, §POSTE-BUREAU) : icône près de
  l'horloge (la croix y range la fenêtre, réglable), notifications de Windows (cloche et messagerie), fenêtre
  qui retient sa taille et sa place (window-state), lancement à l'ouverture de session au choix (autostart,
  « --fond »), un seul logiciel ouvert à la fois (single-instance), raccourcis clavier (aide par « ? »).
- **0.9.0 (11 déc. 2026)** : lot D « Fichiers », cœur 0.46.0 : glisser-déposer de l'Explorateur rendu à la page
  (dragDropEnabled false), dossier entier compris (§DEPOT-DOSSIERS) ; impression d'une pièce (§IMPRESSION-PIECE) ;
  modifier une pièce dans Word ou Excel et renvoyer la version modifiée (§POSTE-PILOTAGE-EDITION, §POSTE-COPIES ;
  copies dans %LOCALAPPDATA%\fr.dsden28.pilotage-dpm\Pièces en cours).
- **0.9.1 (11 déc. 2026)** : mises à jour dans l'outil (§POSTE-ECRAN-MAJ : barre de progression DSFR, vérification,
  installation), installeur en mode silencieux (« quiet ») qui relance le logiciel, note « à jour » au redémarrage
  (§POSTE-MAJ-FAITE) ; installeur habillé (icons/nsis-cote.bmp, icons/nsis-bandeau.bmp, Marianne).
- **0.10.0 (11 déc. 2026)** : lot E « fichiers liés synchronisés », cœur 0.47.0 : boîte « Ouvrir » (plugin dialog),
  liste des fichiers liés dans fichiers-lies.json (seuls lisibles), relevé de date toutes les 4 s, envoi quand la
  date est stable (§POSTE-PILOTAGE-LIAISONS, §POSTE-LIAISONS) ; conflit : version jointe à côté + pause + notification ;
  versions précédentes dans la cellule Fichier (§PIECES-VERSIONS, réglage §POSTE-REGLAGE-VERSIONS).
- **0.14.20 (15 déc. 2026)** : outil 0.81.0 (onglet des modèles, glisser-déposer qui suit la souris, matières).
- **0.14.19 (15 déc. 2026)** : outil 0.80.0 (sectorisation des rues du Département dans la carte scolaire).
- **0.14.18 (15 déc. 2026)** : outil 0.79.0 (bandeau des champs dans sa colonne, outils et bandeau déplaçables, clic droit sur les mots).
- **0.14.17 (15 déc. 2026)** : outil 0.78.0 (champ à remplir à glisser, zone de signature réactive, police de l'en-tête).
- **0.14.16 (15 déc. 2026)** : outil 0.77.0 (champs à remplir reliés, bandeau, glisser-déposer).
- **0.14.15 (15 déc. 2026)** : outil 0.76.1 (champs sans blanc devant leur valeur).
- **0.14.14 (15 déc. 2026)** : outil 0.76.0 (modèles adaptés à leur auteur, champs à remplir).
- **0.14.13 (15 déc. 2026)** : outil 0.75.0 (nom et horodatage autour de la signature).
- **0.14.12 (15 déc. 2026)** : outil 0.74.0 (signature tracée sur la page, scan nettoyé).
- **0.14.11 (15 déc. 2026)** : outil 0.73.4 (PDF fidèle à l'écran, « Affaire suivie par » en gras).
- **0.14.10 (15 déc. 2026)** : avec l'outil 0.73.3. PDF : l'Arial du poste (commande police_systeme, quatre fichiers de C:\Windows\Fonts, rien d'autre) ; plus de curseur fantôme après une mise à jour.
- **0.14.9 (15 déc. 2026)** : avec l'outil 0.73.2. Signature : un scan en PDF accepté.
- **0.14.8 (15 déc. 2026)** : avec l'outil 0.73.1. Rédiger sur grand écran : les boutons de droite un par ligne.
- **0.14.7 (15 déc. 2026)** : avec l'outil 0.73.0. Sur grand écran, les barres latérales (aide, Mes listes) contre le bord.
- **0.14.6 (15 déc. 2026)** : avec l'outil 0.72.1. Les réglages du poste, ouverts depuis l'outil, ne donnent plus de page blanche.
- **0.14.5 (15 déc. 2026)** : avec l'outil 0.72.0. « Enregistré dans Téléchargements » en toast centré en haut ; sur grand écran, Rédiger range titre et outils à gauche, boutons à droite ; signature manuscrite gardée sur le poste.
- **0.14.4 (15 déc. 2026)** : cœur 0.71.0, modèles de document ; Albert relecteur ne se contredit plus (§ALBERT-RELECTURE-CONSTANCE).
- **0.14.3 (15 déc. 2026) — complétion** : cœur 0.70.0, suite proposée par Albert au fil de la saisie, Tab pour la prendre (§COMPLETION-EDITEUR, §COMPLETION-CHAMPS).
- **0.14.2 (15 déc. 2026) — Albert relecteur** : cœur 0.69.0, relecture discrète des paragraphes achevés (§POSTE-ALBERT-RELECTEUR, §ALBERT-RELECTURE).
- **0.14.1 (15 déc. 2026) — Albert dans Rédiger** : cœur 0.68.0, Albert au ruban, au clic droit et à Ctrl J dans Rédiger (§POSTE-ALBERT-REDIGER, §ALBERT-REDACTION).
- **0.14.0 (14 déc. 2026) — lot H, 2e partie** : cœur 0.67.0, liens pilotage-dpm:// (module deep-link, §POSTE-LIEN-PROFOND) vérifiés avant usage ; premier lancement guidé (§POSTE-PREMIER-LANCEMENT).
- **0.13.1 (14 déc. 2026) — lot H** : cœur 0.66.1, commande installeur_vers_grist (§POSTE-INSTALLEUR-VERS-GRIST) : le logiciel de l’administrateur dépose son installeur dans Grist.
- **0.13.0 (14 déc. 2026) — lot H, 1re partie** : cœur 0.66.0, signal de vie et appairage avec le navigateur (§LOGICIEL-SIGNAL, §LOGICIEL-RELIER) ; installeur aussi publié sous le nom fixe Pilotage-DPM-setup.exe.
- **0.12.5 (14 déc. 2026) — lot L, 2e partie** : cœur 0.65.0, préremplir selon d’où l’on vient (§DOSSIERS-NOUVEAU-DEPUIS, §COURRIERS-DEPUIS-DOSSIER).
- **0.12.4 (14 déc. 2026) — lot L, 1re partie** : cœur 0.64.0, dossiers voisins, coller pour trouver, annuaire qui se souvient, interrupteur des suggestions.
- **0.12.3 (14 déc. 2026) — lot K** : cœur 0.63.0, recherche contextuelle (§RECHERCHE-CONTEXTE, recherches récentes notées sur le poste).
- **0.12.2 (14 déc. 2026) — lot J** : cœur 0.62.0, zone « Reprendre » de l’accueil (§REPRENDRE, carnet sur le poste).
- **0.12.1 (14 déc. 2026) — lot I** : cœur 0.61.0, menu séparé des paramètres ; clé Albert demandée dans les paramètres tant qu’elle manque (§POSTE-CLE-ALBERT-RAPIDE, coffre de Windows).
- **0.12.0 (14 déc. 2026) — lot G** : cœur 0.60.0, consultation hors ligne (§POSTE-HORS-LIGNE dans App.tsx : copie du poste jusqu’à 31 jours si Grist est injoignable, écritures refusées par le magasin avec MESSAGE_HORS_LIGNE, nouvel essai toutes les 30 s ; bandeau §POSTE-HORS-LIGNE-BANDEAU ; banc : ?reseau=coupe et banc.reseau(false)).
- **0.11.0 (14 déc. 2026) — lot F** : cœur 0.59.0, plusieurs fenêtres (commande ouvrir_fenetre, src-tauri/src/fenetres.rs §POSTE-PILOTAGE-FENETRES ; src/poste/fenetres.ts §POSTE-FENETRES : Ctrl+clic, clic molette, bouton de l’en-tête, Ctrl Maj N ; événement poste-donnees entre fenêtres ; mises à jour, notifications, fichiers liés et rangement près de l’horloge dans la fenêtre principale seulement).
- **0.10.19 (14 déc. 2026)** : cœur 0.58.0 (plusieurs brouillons dans Courriers, §COURRIERS-BROUILLONS).
- **0.10.18 (14 déc. 2026)** : cœur 0.57.2 (une seule tuile Rédiger ; Courriers s’ouvre depuis Rédiger, §ECRITS-VERS-COURRIERS).
- **0.10.17 (14 déc. 2026)** : cœur 0.57.1 (boutons du toast de mise à jour lisibles au survol : --hover-tint du DSFR).
- **0.10.16 (14 déc. 2026)** : cœur 0.57.0 (Courriers ouvre Rédiger pour un courrier écrit ; modèle Word gardé ; mentions obligatoires au complet dans « Publiposter »).
- **0.10.15 (14 déc. 2026)** : cœur 0.56.0 (Rédiger : modèles de courrier de l’équipe, palette des champs, « Enregistrer comme modèle de courrier »).
- **0.10.14 (14 déc. 2026)** : cœur 0.55.4 (aperçu des courriers en page A4).
- **0.10.13 (14 déc. 2026)** : cœur 0.55.3 (menu de l’icône près de l’horloge : « Rechercher une mise à jour », « Mettre à jour vers … » ; commande regler_menu_maj, événement poste-menu-maj, §POSTE-MENU-MAJ).
- **0.10.12 (14 déc. 2026)** : cœur 0.55.2 (toast des mises à jour en haut à droite, sous l’en-tête).
- **0.10.11 (14 déc. 2026)** : cœur 0.55.1 (nouveautés bornées aux 3 dernières versions après une mise à jour depuis un logiciel d’avant la 0.10.10).
- **0.10.10 (14 déc. 2026)** : cœur 0.55.0 (toasts de mise à jour, recherche au lancement puis toutes les 4 h, « Voir les nouveautés » ; la publication met le haut du CHANGELOG dans les notes de latest.json, §POSTE-MAJ-NOUVEAUTES).
- **0.10.9 (14 déc. 2026)** : cœur 0.54.0 (déposer un courriel .eml dans un dossier : PDF, pièces jointes, jalons, annuaire, tableaux).
- **0.10.8 (14 déc. 2026)** : cœur 0.53.1 (mode d’emploi Thunderbird des courriels préparés).
- **0.10.7 (14 déc. 2026)** : cœur 0.53.0 (lettres en PDF dans un zip, courriels préparés avec la lettre jointe).
- **0.10.6 (14 déc. 2026)** : cœur 0.52.0 (Courriers rejoint Rédiger : ouvrir un courrier dans Rédiger, modèle Courrier, adresse et signature).
- **0.10.5 (14 déc. 2026)** : cœur 0.51.0 (Rédiger : publipostage, tableur en champs, « En faire une variable ? »).
- **0.10.4 (14 déc. 2026)** : cœur 0.50.0 (Rédiger : champs par « / » et « Remplir pour »).
- **0.10.3 (14 déc. 2026)** : cœur 0.49.0 (courbes de la carte scolaire : couches superposées, deux axes, légende cliquable).
- **0.10.2 (11 déc. 2026)** : cœur 0.48.0 (les courriers prennent le papier à en-tête de la division, à l'écran comme dans le Word).
- **0.10.1 (11 déc. 2026)** : cœur 0.47.1 (import des civilités : colonnes PRENOM et NOM séparées).

## Publier une nouvelle version

Changer la version dans `src-tauri/tauri.conf.json` **et** `src-tauri/Cargo.toml`, puis pousser : la CI
publie l'installeur dans les Releases (étiquette `poste-vX.Y.Z`) avec `latest.json`, et les postes équipés
le proposent. Sans changement de version, rien n'est publié (l'installeur reste dans l'onglet Actions).
L'interface est embarquée : une nouveauté du widget n'arrive aux postes qu'avec une nouvelle version.

**Antivirus** (Trend Micro Apex One, géré par le serveur académique) : chaque version a une nouvelle
empreinte, donc une réputation inconnue. Une liste blanche durable passe par une signature du code
(certificat de l'académie) ou une exception par dossier d'installation
(`%LOCALAPPDATA%\Pilotage DPM`), à demander au service informatique.

## Comment il marche

- **Interface** : celle du widget, construite en mode « poste » (`npm run build:poste`, dans
  `poste/pilotage/dist`). Dans ce mode, `__POSTE__` vaut true et l'interface commence par les réglages du
  poste (`src/poste/ReglagesPoste.tsx`). Elle appelle le programme par `src/poste/pont.ts`.
- **Programme** (Rust, Tauri 2) : `src-tauri/src/main.rs` (§POSTE-PILOTAGE-COEUR, les commandes),
  `coffre.rs` (§POSTE-PILOTAGE-COFFRE), `reseau.rs` (§POSTE-PILOTAGE-RESEAU). La découverte du proxy
  (WinHTTP, détection automatique WPAD comprise) est celle du diagnostic du poste, partagée telle quelle
  (`poste/diagnostic/src-tauri/src/reseau_windows.rs`).
- **Les clés** sont rangées dans le **Gestionnaire d'identification de Windows** (Panneau de configuration >
  Gestionnaire d'identification > Informations d'identification Windows, entrées « Pilotage DPM »),
  chiffré par la session Windows. Elles ne quittent le programme que pour partir vers Grist ou Albert ;
  l'interface sait seulement si elles sont là. La clé Grist ne part que vers le serveur du document.

## Au banc d'essai

`npm run dev -- --mode poste`, puis la page habituelle du banc (`/banc-essai/?etat=complet&admin=oui`) :
l'outil se croit dans le logiciel, et le banc joue le rôle du programme avec le faux document
(§BANC-POSTE ; les gestes sont notés dans `banc.poste`, dans la console de la page). Avec `&albert=oui`,
le banc a une clé Albert et répond un résumé fictif.

## Fabrication

Le logiciel et son installeur sont fabriqués par GitHub (`.github/workflows/poste-pilotage.yml`) sur un
Windows. Première installation : l'installeur de la dernière version, dans les **Releases** du dépôt
(`Pilotage-DPM_X.Y.Z_x64-setup.exe`). Chaque exécution laisse aussi, dans l'onglet **Actions**,
« Pilotage-DPM-Windows » : l'installeur, le .exe seul et leurs empreintes SHA-256.

En local (Windows, Rust et Node installés), depuis la racine du dépôt : `npm run build:poste`, puis
`npx @tauri-apps/cli@2 build` dans ce dossier (avec la clé privée dans `TAURI_SIGNING_PRIVATE_KEY`).

Au premier lancement, Windows (SmartScreen) et l'antivirus peuvent alerter : le .exe n'est pas signé.
« Informations complémentaires », puis « Exécuter quand même ».
