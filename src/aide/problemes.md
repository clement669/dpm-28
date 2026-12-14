# En cas de souci

Un souci peut toujours survenir : le réseau qui coupe, Grist qui tarde à répondre. L'outil est conçu pour que rien ne se perde, et pour vous dire honnêtement ce qui se passe.

## Le réseau coupe {#hors-ligne}

Continuez à travailler. Si le réseau coupe alors que l'outil est ouvert, un bandeau **Hors ligne** apparaît en bas à gauche : vos modifications s'affichent aussitôt et sont gardées sur ce poste, avec l'heure où vous les avez faites, même si vous fermez la page. Au retour du réseau, elles sont envoyées dans l'ordre (« Réseau retrouvé : envoi de 3 modifications… »), puis le bandeau indique **Tout est enregistré**.

Chaque modification porte une clé unique : un renvoi ne crée jamais de doublon. Si une modification ne peut plus s'appliquer (le dossier a été supprimé entre-temps par un collègue, par exemple), le bandeau vous le dit.

Deux limites, que je préfère ne pas vous cacher : sans réseau, la page Grist elle-même ne peut pas s'ouvrir ; et les fichiers ne s'envoient qu'avec du réseau (les liens, eux, sont gardés comme le reste).

## Un message d'erreur {#erreur}

L'outil explique ce qui s'est passé et vous rassure : vos données sont dans Grist. Réessayez dans un instant. Si le souci persiste, cliquez sur **Signaler ce souci à l'administrateur** : les informations techniques sont jointes à votre place, et je m'en occupe.

## L'outil ne se met pas à jour {#mise-a-jour}

**Paramètres** (l'écrou) → **Diagnostic** → **Recharger l'outil (dernière version)**. Sur iPhone, vous pouvez aussi fermer complètement l'application (balayer vers le haut dans le sélecteur d'apps), puis la rouvrir.

## « Une nouvelle version de l'outil est en ligne » {#nouvelle-version}

Pour s'ouvrir plus vite, l'outil ne charge certaines pages qu'à leur première visite : la carte, les procédures et documents, les courriers, le registre, les congés, le calendrier, l'espace technicien… Si une mise à jour est arrivée pendant que l'outil était ouvert, l'ancienne version de la page n'existe plus en ligne : l'outil vous le dit et propose **Recharger**. Ce que vous étiez en train d'écrire est gardé sur votre poste.

## L'outil a redémarré tout seul {#redemarrage}

L'outil ne se recharge jamais de lui-même. Mais Grist recrée parfois son cadre (après une coupure de réseau ou la mise en veille de l'ordinateur, ou quand le serveur recharge le document), et le navigateur recharge un onglet qu'il avait mis en veille pour économiser la mémoire.

Dans ces cas, l'outil **reprend là où vous en étiez**, sans rien vous demander : la même page, au même endroit de la page, et le texte du champ que vous étiez en train de remplir, curseur compris. Il le fait si l'outil tournait encore moins de 30 secondes plus tôt, ou s'il s'est arrêté pendant que vous étiez sur un autre onglet (jusqu'à deux heures). Au-delà, ou dans un nouvel onglet, il s'ouvre normalement sur l'accueil.

L'outil s'ouvre d'ailleurs presque aussitôt, à chaque ouverture : il affiche d'abord la copie des données gardée sur votre poste (une fine barre bleue en haut de l'écran le signale), relit Grist pendant ce temps, et passe aux données fraîches dès qu'elles arrivent, une seconde ou deux plus tard. Si vous modifiez quelque chose pendant cet instant, la modification attend les données fraîches, puis part normalement ([ce qui est gardé sur le poste](aide:confidentialite#poste)).

Ce qui est repris reste dans votre onglet : rien ne part vers Grist, rien ne reste quand vous fermez l'onglet, et jamais une clé ou un mot de passe. Ce que vous aviez enregistré, lui, ne se perd jamais : chaque modification part vers Grist (ou attend sur le poste si le réseau est coupé).

Le **diagnostic technique** (Paramètres → Diagnostic) liste les derniers redémarrages de votre poste, avec leur cause probable : s'ils sont fréquents, faites-en une capture d'écran et signalez-le avec « Un avis, un souci ? ».

## Le diagnostic technique {#diagnostic}

La page **Diagnostic technique** permet aussi de **tester les particules** qui fêtent un nouveau niveau ([Mon niveau](aide:reglages#niveau)). Elle vérifie la liaison avec Grist, l'accès aux pièces jointes, la sauvegarde du document, la lecture du calendrier scolaire officiel, les sources de l'annuaire, les contours des communes de la carte, l'état du réseau, la police, les icônes et la version. En cas de carte orange ou rouge, faites-en une capture d'écran et envoyez-la-moi : c'est souvent tout ce qu'il me faut pour comprendre.
