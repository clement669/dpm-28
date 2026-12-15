# Le correcteur

Partout où l'on écrit dans l'outil (un courrier, la description d'un dossier, un message de discussion), le correcteur souligne ce qui mérite un second regard. Il ne corrige jamais rien de lui-même : il propose, vous décidez.

![Le correcteur dans un courrier](captures/correcteur.png)

## Trois soulignements {#soulignements}

- **Ondulé rouge** : une faute d'orthographe, d'accord ou de conjugaison.
- **Pointillé bleu** : un détail de typographie (une majuscule sans accent, un mois avec majuscule, des guillemets droits…).
- **Tirets violets** : une question de style ou de rédaction administrative (une abréviation, un anglicisme, une phrase très longue, un sigle jamais expliqué…).

Un clic sur le mot souligné ouvre la bulle : ce qui ne va pas, la ou les corrections proposées (un clic suffit pour remplacer), et le bouton **Pourquoi ?**.

## Pourquoi, et sur quelle base {#pourquoi}

Chaque remarque dit sur quoi elle s'appuie, avec un lien vers le texte :

- la **langue** : Grammalecte, correcteur grammatical libre, qui connaît plusieurs centaines de milliers de formes et des milliers de règles d'accord, de conjugaison et de typographie ;
- la **charte des grands principes rédactionnels de l'État** (2024) : abréviations, anglicismes, dates et horaires, majuscules des fonctions et des institutions, négations, nombres, ponctuation, sigles ;
- le **droit** : le code des relations entre le public et l'administration et le code de justice administrative, pour les mentions que certains courriers doivent porter ;
- la **charte orthotypographique du Journal officiel** (DILA, 2021), pour ce qu'elle ajoute sans contredire la charte de l'État : ordinaux (« 2e », jamais « 2ème »), trimestres et semestres en lettres, « etc. » sans points de suspension, parenthèses collées au texte, sigles sans points, « Mr » et « Melle », « n° », code postal sans espace, symboles des unités (« km », « kg », « 37 °C »). Là où les deux chartes divergent (majuscules accentuées, « 12h30 »), c'est la charte de l'État, faite pour les courriers, qui l'emporte : le correcteur ne se contredit jamais ;
- deux **circulaires** : celle du Premier ministre du 21 février 2012 (« Madame » plutôt que « Mademoiselle ») et celle du 5 mai 2021 (pas de point médian ; féminisation des fonctions).

Quand la charte ne fixe pas de seuil, l'outil le dit : il signale les phrases de plus de quarante mots et les phrases de trois conjonctions ou plus, et ces seuils sont les siens.

> 💡 Grammalecte et les règles de la charte travaillent sur votre poste : aucun texte n'est envoyé à un service extérieur. La première fois, Grammalecte charge son dictionnaire (quelques secondes) ; ensuite, il le garde. Seule exception, dans le logiciel pour Windows : la [relecture par Albert](aide:correcteur#albert), que vous pouvez couper.

## Ignorer, ajouter, contester {#gestes}

En bas de chaque bulle :

- **Ignorer** : cette remarque, sur ce mot, ne vous sera plus faite.
- **Ajouter au dictionnaire** (mots inconnus) : le mot entre dans le dictionnaire de la division et n'est plus signalé, pour personne. Les noms des agents, des établissements, des communes et des maires de l'annuaire sont connus d'office.
- **Contester** : vous pensez que la règle se trompe, ici ou en général. Dites pourquoi en une phrase ; la contestation, avec le passage cité, apparaît dans la page du correcteur. Vous pouvez aussi cocher **Ne plus me signaler cette règle**, pour vous seul.

## Les courriers : la relecture {#relecture}

Dans Rédiger, à l'aperçu de **Publiposter**, l'outil vérifie ce qui ne se voit pas au fil des mots : les mentions que le droit impose à certains courriers.

- Un **refus**, un **retrait** ou toute autre **décision** : les voies et délais de recours (sans elles, le délai de deux mois ne court pas), le prénom, le nom et la qualité du signataire, et, pour une décision défavorable, la motivation en droit et en fait.
- Un **accusé de réception** : la date de réception, la date à laquelle la demande sera réputée acceptée ou rejetée, le téléphone du service.
- Une **demande de pièces manquantes** : la liste des pièces et le délai pour les fournir.
- Pour tout courrier : l'agent qui suit l'affaire (« Affaire suivie par… »), obligatoire envers un particulier, conseillé envers une autre administration.

L'outil reconnaît la nature du courrier à ses tournures ; il peut se tromper. Une mention qui ne s'applique pas se déclare **Sans objet** d'un clic. Pour les voies de recours, **Ajouter le paragraphe** insère un texte prêt à l'emploi (tribunal administratif d'Orléans, Télérecours citoyens), juste avant la formule de politesse. À l'étape d'envoi, un rappel signale les mentions encore manquantes.

## Albert, en relecteur discret (logiciel pour Windows) {#albert}

Dans le logiciel pour Windows, Albert, l'IA de l'État, relit aussi vos textes, en arrière-plan, sans rien vous demander. Il ne lit que les paragraphes achevés (terminés par un point), quelques secondes après la dernière frappe, et cherche ce que les règles ne voient pas : une tournure lourde ou orale, un mot impropre, une répétition, un accord de genre éloigné, une majuscule de l'usage administratif.

Ses remarques sont soulignées comme les autres, en pointillé, et signées **Albert (IA)** dans la bulle. Là où Grammalecte ou une règle de la charte ont déjà parlé, il se tait. Un clic sur sa proposition l'applique ; **Ignorer** l'écarte.

Chaque paragraphe relu part chez Albert, hébergé en France, avec votre clé Albert ; rien d'autre. Pour l'arrêter : **Mes réglages** → **Correcteur** → **Relecture discrète par Albert**. Sans clé Albert, ou sans réseau, il se tait simplement.

## La suite proposée au fil de la saisie (logiciel pour Windows) {#completion}

Quand vous marquez une courte pause au milieu d'une phrase, Albert propose de la finir, en gris après le curseur (dans Rédiger et Courriers) ou dans une petite étiquette sous la zone de texte (descriptions, notes, messages).

- **Tab** prend toute la suite ;
- **Ctrl + →** en prend un mot ;
- **Échap**, ou simplement continuer d'écrire, la laisse.

Il ne propose qu'au bout d'un texte et au milieu d'une phrase commencée, jamais dans un champ d'une ligne (recherche, nom, date). S'il voit que vous laissez ses suites de côté, il se tait un moment. Le texte qui précède le curseur part chez Albert, hébergé en France, avec votre clé. Pour l'arrêter : **Mes réglages** → **Correcteur** → **Suite proposée par Albert au fil de la saisie**.

## Vos réglages {#reglages}

Dans [Mes réglages](aide:reglages), rubrique **Correcteur** :

- l'activer ou le désactiver ;
- choisir ce qu'il signale : **la langue** seulement (orthographe et grammaire), ou **la langue et la rédaction** (aussi la typographie et la charte de l'État) ;
- rétablir les règles que vous avez écartées pour vous, et les remarques que vous avez ignorées.

Les [procédures](aide:procedures) sont relues comme des documents, langue et rédaction. Les discussions et les titres ne sont relus que pour la langue : la charte de l'État vise les courriers et les documents, pas les échanges entre collègues.

## La page du correcteur {#page}

**Paramètres** (l'écrou) → **Correcteur** : toutes les règles maison, avec leur texte de référence ; le dictionnaire de la division (on y ajoute ou retire un mot) ; les contestations.

Le chef de division et l'administrateur tranchent les contestations : **Écarter la règle pour la division** (elle ne s'applique plus à personne) ou **Maintenir la règle**, avec une réponse si besoin. Ils peuvent aussi écarter ou rétablir une règle directement. La dernière décision sur une règle fait foi.
