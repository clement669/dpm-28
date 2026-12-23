# Installer l'application

L'outil peut s'ouvrir dans sa propre fenêtre, débarrassé des menus de Grist, comme une véritable application : sur ordinateur (Edge) comme sur téléphone (iPhone, Android). Je vous le recommande, c'est autrement plus confortable.

## Le pas-à-pas {#pas-a-pas}

Trois chemins y mènent : **Paramètres** (l'écrou) → **Installer**, le lien **Installer comme application** en bas de chaque page, ou la recherche (Ctrl K, « installer »). La page donne le lien de l'outil, un bouton pour le copier, un QR code à scanner avec le téléphone, et les étapes pour Windows, iPhone/iPad et Android. L'onglet qui correspond à votre appareil s'ouvre de lui-même.

## Le logiciel pour Windows, pas à pas {#logiciel}

Le même Pilotage DPM, en logiciel pour Windows : plusieurs fenêtres, la consultation sans réseau, les notifications de Windows, les fichiers ouverts dans Word ou Excel et renvoyés dans Grist, Albert. Dans le navigateur d'un PC Windows, l'outil vous le propose (jamais sur un téléphone) : une fenêtre au lancement tant que vous ne l'avez pas téléchargé, puis un bouton rond dans la barre du haut tant qu'il n'est pas installé.

**Ce qu'il fait, et ce qu'il ne fait pas.** Il ne collecte rien. Il ne parle qu'à Grist (le document de la division), à Albert si vous lui donnez une clé, à votre serveur de courriel si vous [y reliez une boîte mail](aide:boite-mail), et à GitHub pour ses mises à jour. Vos clés vont dans le coffre de Windows (le gestionnaire d'identification) : l'interface ne peut pas les relire. La copie des données reste sur votre poste.

### 1. Avant d'installer : votre clé Grist

Le logiciel se connecte à Grist avec une clé personnelle, qui remplace votre connexion ProConnect.

1. Ouvrez [votre profil Grist](https://grist.numerique.gouv.fr/account) (connecté comme d'habitude).
2. Dans la partie **API**, cliquez sur **Créer** : une longue suite de lettres et de chiffres apparaît.
3. Copiez-la ; vous la collerez au premier lancement du logiciel. Ne l'envoyez à personne : elle ouvre Grist en votre nom.

L'adresse du document, elle, n'est pas à chercher : ouvrez le logiciel depuis le navigateur (étape 4), il la reçoit tout seul.

### 2. Facultatif : la clé Albert

Pour les fonctions d'IA, une clé Albert : voir [Activer Albert](aide:installer#albert). Elle peut attendre ; les paramètres du logiciel vous la demanderont tant qu'elle manque.

### 3. Télécharger et installer

1. **Télécharger** (fenêtre de proposition, bouton de la barre ou **Paramètres** → **Installer**) : l'installeur arrive dans vos Téléchargements. Il vient directement du document Grist de la division (le logiciel de l'administrateur y dépose chaque nouvelle version) ; à défaut, de GitHub, où il est publié.
2. Lancez-le. L'installation se fait sans droits d'administrateur, pour vous seul.
3. **Windows affiche « Windows a protégé votre ordinateur »** (SmartScreen, l'écran bleu). Cliquez sur **Informations complémentaires**, puis sur **Exécuter quand même**.
4. **L'antivirus (Trend Micro) ouvre ensuite sa propre fenêtre, de lui-même.** Il signale un programme inconnu, parfois sous un nom inquiétant (« rançongiciel », « comportement suspect »). Cliquez sur **Afficher plus** (ou **Détails**) si les choix n'apparaissent pas, puis sur **Autoriser**.
5. C'est tout : **ces deux gestes ne se font qu'une fois par poste.** Les mises à jour du logiciel s'installent ensuite d'elles-mêmes, sans nouvelle alerte de SmartScreen ; si l'antivirus se manifeste à nouveau après une mise à jour, le même **Autoriser** suffit.

Si l'antivirus supprime l'installeur sans rien demander, prévenez-moi : je vous aiderai à le relancer.

**Pourquoi ces alertes ?** Le logiciel est neuf, il n'est pas signé par un grand éditeur (une signature coûte plusieurs centaines d'euros par an), et il parle à Internet : c'est ce profil qui alerte, pas son contenu. Il ne fait rien d'autre que ce qui est écrit plus haut. Son code est public, et chaque version publie son empreinte (EMPREINTES-SHA256.txt) : n'importe qui peut vérifier que le fichier téléchargé est bien celui qui a été publié.

### 4. Premier lancement {#premier-lancement}

Le plus simple : une fois l'installation finie, revenez dans le navigateur et cliquez sur **Une fois installé : l'ouvrir d'ici** (fenêtre du logiciel) ou **Ouvrir dans le logiciel** (**Paramètres** → **Installer**). Le navigateur demande s'il peut ouvrir Pilotage DPM : acceptez (cochez **Toujours autoriser** pour ne plus le voir). Le logiciel s'ouvre et reçoit l'adresse du document ; jamais votre clé, qui ne passe par aucun lien.

Le logiciel vous guide alors en trois temps :

1. **Bienvenue** : ce qu'il fait, et ce qu'il ne fait pas (rien n'est collecté, rien ne sort de votre poste ni de Grist).
2. **Vos réglages** : l'adresse du document est déjà là, vérifiez-la ; collez votre clé Grist. Le logiciel dit aussitôt si elle a la bonne forme (40 caractères), sans jamais l'afficher. Le bouton **Ouvrir mon profil Grist** ouvre la bonne page si vous ne l'avez pas encore copiée. **Enregistrer et vérifier** : tout doit passer au vert.
3. **C'est prêt** : épinglez le logiciel à la barre des tâches (clic droit sur son icône, en bas de l'écran, puis **Épingler à la barre des tâches** ; Windows réserve ce geste à l'utilisateur), choisissez s'il s'ouvre avec Windows, puis **Ouvrir Pilotage DPM**.

Ce parcours ne revient plus ensuite. Pour que le navigateur cesse de vous proposer le logiciel, reliez-les une fois : dans le logiciel, **Paramètres** → **Poste** → **Relier à mon navigateur**, puis **Relier ce navigateur** dans la page qui s'ouvre.

**Ouvrir une page dans le logiciel.** Une fois les deux reliés, le **Menu** du navigateur propose **Ouvrir cette page dans le logiciel** : le logiciel s'ouvre (ou revient au premier plan) exactement sur la page où vous étiez.

## Sur iPhone : se reconnecter, et la messagerie {#iphone}

Sur iPhone, l'application de l'écran d'accueil a son propre espace, séparé de Safari : à l'installation, elle reprend la connexion ouverte dans Safari, puis vit sa vie. Quand Grist vous déconnecte, la connexion ProConnect ne passe pas dans l'application ; on se reconnecte alors dans Safari et l'on réinstalle l'application.

Réinstaller l'application en fait un nouveau poste pour la messagerie chiffrée : il faut le confirmer. Gardez donc votre [clé de secours dans vos mots de passe](aide:messagerie#secours-mots-de-passe) : l'iPhone la remplit avec Face ID, et la confirmation tient en deux touchers. Dans **Mes postes**, retirez de temps en temps les anciens postes de l'iPhone, qui ne servent plus.

Autre possibilité : en ajoutant l'outil à l'écran d'accueil, décochez **Ouvrir en tant qu'app web**. L'icône ouvre alors Safari : la reconnexion se fait sur place, sans réinstaller, et la messagerie reste confirmée ; en échange, l'outil s'affiche dans Safari, avec sa barre d'adresse.

## Plusieurs fenêtres (logiciel pour Windows) {#fenetres}

Le logiciel pour Windows peut montrer plusieurs pages à la fois, chacune dans sa fenêtre : un dossier à côté de la liste, deux documents côte à côte, la carte près d'un dossier.

- **Ctrl+clic** (ou clic de la molette) sur un lien de l'outil, une carte de dossier par exemple : il s'ouvre dans une nouvelle fenêtre, et la page en cours ne bouge pas ;
- le bouton rond **Nouvelle fenêtre** de l'en-tête, ou **Ctrl Maj N** : la page affichée, dans une nouvelle fenêtre.

Une page déjà ouverte dans une autre fenêtre reprend simplement la main. Les fenêtres se suivent : une modification faite dans l'une se voit aussitôt dans les autres. Chaque fenêtre porte le nom de sa page dans la barre des tâches, et retient sa taille et sa place.

La fenêtre du lancement reste la **principale** : elle seule se range près de l'horloge, cherche les mises à jour, envoie les notifications de Windows et surveille les fichiers liés. Les autres se ferment pour de bon ; fermer la principale (sans rangement près de l'horloge) les ferme toutes.

## Sans réseau (logiciel pour Windows) {#hors-ligne}

Le logiciel garde sur le poste une copie des données, tenue à jour pendant que vous travaillez. S'il s'ouvre sans réseau (ou si Grist ne répond pas), il n'affiche plus d'erreur : il ouvre cette copie, jusqu'à un mois après, et un bandeau gris sous l'en-tête le dit, avec la date de la copie.

- On y **consulte** tout : dossiers, calendrier, annuaire, documents, carte scolaire…
- On n'y **modifie** rien : une modification tentée est annulée, avec un message. Les pièces jointes, elles, restent dans Grist.
- L'outil **réessaie seul** toutes les 30 secondes, ou tout de suite avec **Réessayer**. Dès que Grist répond, les données fraîches remplacent la copie, sans quitter la page.

La copie reste sur ce poste, comme les autres données gardées par l'outil ; « Se déconnecter » l'efface. Une copie faite par une version précédente du logiciel n'est pas reprise : la première ouverture avec le réseau après une mise à jour en refait une.

## Activer Albert, l'IA de l'État (logiciel pour Windows) {#albert}

Albert est l'intelligence artificielle de l'État, tenue par la DINUM. Le logiciel pour Windows s'en sert avec votre propre clé API ; tant qu'elle manque, les **Paramètres** (l'écrou, en haut à droite) vous la demandent, puis n'en reparlent plus.

1. Ouvrez [le Playground d'Albert](https://albert.playground.etalab.gouv.fr/) et connectez-vous.
2. Allez dans la page **API Keys**, puis cliquez sur **Create key**. Choisissez une durée : une clé vaut au plus un an.
3. **Copiez la clé tout de suite** : elle ne s'affiche qu'une fois.
4. Dans le logiciel, ouvrez les **Paramètres**, collez-la dans **Activer Albert**, puis **Enregistrer**. L'outil vérifie aussitôt qu'Albert la reconnaît.

La clé va dans le coffre de Windows (le gestionnaire d'identification), sur ce poste seulement : ni dans Grist, ni ailleurs. Elle se change dans **Paramètres** → **Poste**. Le détail officiel : [le guide des clés d'Albert](https://guides.ia.numerique.gouv.fr/albert-api/compte-and-usage/api-keys).

## La boîte mail (logiciel pour Windows) {#boite-mail}

Le logiciel lit aussi vos courriels : voir [la boîte mail](aide:boite-mail). Pour vérifier qu'il atteint votre serveur, ouvrez **Paramètres** → **Poste** → **Boîte mail**, puis cliquez sur **Vérifier la connexion** : réseau, identification, lecture et serveur d'envoi s'affichent un par un.

La vérification **ne modifie rien et n'envoie rien**. **Copier le rapport** garde le résultat technique, sans mot de passe, identifiant, adresse ni objet de message.

## Ouvrir les PDF, courriels et rendez-vous avec le logiciel {#par-defaut}

Le logiciel pour Windows sait ouvrir, d'un double-clic dans l'Explorateur ou dans une pièce jointe :

- **les PDF** : ils s'affichent dans la visionneuse d'Edge (recherche, impression, miniatures, surlignage, formulaires à remplir, comme d'habitude), sous une barre qui ajoute ce que seul l'outil sait faire : **Joindre à un dossier**, **Améliorer ou modifier** (la boîte à outils) ;
- **les courriels enregistrés (.eml)** : ils se lisent, se joignent à un dossier, ou reçoivent une réponse depuis la boîte mail ;
- **les rendez-vous (.ics)** : **Ajouter au calendrier de la division** les inscrit en un clic ;
- **les liens « écrire à… » (mailto:)** d'une page web ou d'un document : un message déjà adressé s'ouvre dans la boîte mail.

Windows ne laisse aucun logiciel se choisir lui-même : c'est vous qui décidez, genre par genre. Dans **Réglages du poste › Logiciel par défaut**, **Choisir dans les Paramètres de Windows** ouvre la bonne page : cliquez sur « .pdf » (ou « .eml », « .ics », « MAILTO ») et choisissez Pilotage DPM. La rubrique montre ensuite ce que vous avez choisi. Pour revenir à Edge, Acrobat ou Outlook, même chemin. Sans rien choisir, Pilotage DPM figure quand même dans **Ouvrir avec** (clic droit sur le fichier). **Ouvrir avec…** et **Afficher dans l'Explorateur**, en haut de chaque fichier ouvert, renvoient vers les autres applications. Sur un poste géré par l'académie, une règle peut imposer une autre application : si votre choix ne tient pas, voyez avec l'assistance informatique. La désinstallation du logiciel efface tout ce qu'il avait inscrit.

## Les mises à jour {#mises-a-jour}

L'application se met à jour d'elle-même à l'ouverture. Le logiciel pour Windows, lui, cherche une nouvelle version au lancement puis toutes les 4 heures : un toast en haut à droite, sous l'en-tête, l'annonce, avec **Mettre à jour** et **Voir les nouveautés** ; le bouton rond de l'en-tête (un point bleu y signale une version en attente) lance la recherche à la demande, tout comme le clic droit sur l'icône de Pilotage DPM près de l'horloge (**Rechercher une mise à jour**, puis **Mettre à jour vers la version …** quand une version attend). Si elle reste ouverte longtemps, un bandeau **Une nouvelle version est disponible** propose de la charger.
