# Calculer : les classeurs

**Calculer** est le tableur de l'outil. Il ressemble à Excel, avec les mêmes formules en français, mais les classeurs sont rangés avec les documents de l'équipe et s'écrivent à plusieurs, en même temps : pas de fichier à s'envoyer, pas de « version finale 3 ».

![Un classeur ouvert, une formule expliquée](captures/calculer.png)

## Commencer un classeur {#nouveau}

Dans le menu, **Calculer** ouvre la liste des classeurs (c'est aussi l'onglet **Classeurs** de Rédiger). **Nouveau classeur** propose trois départs :

- **Une feuille vide** ;
- **Un fichier Excel ou CSV** : feuilles, formules, couleurs, filtres et listes déroulantes sont repris. Votre fichier n'est pas modifié ; une copie intacte est gardée à côté du classeur. Vous pouvez aussi déposer le fichier sur la page ;
- **Un modèle de l'équipe**, s'il y en a.

Avant l'import, l'outil dit ce qu'il ne sait pas reprendre (des macros, un tableau croisé dynamique). Un ancien classeur **.xls** ou un **.ods** s'enregistre d'abord en .xlsx, dans Excel ou LibreOffice.

## Écrire dans les cases {#saisir}

Cliquez sur une case et tapez. **Entrée** descend, **Tab** va à droite, **Échap** abandonne. Tout s'enregistre au fur et à mesure : « Enregistré », en haut, le confirme.

- Un nombre s'écrit à la française : 1 234,5. Une date : 01/09/2026. Un code qui commence par zéro (code postal, UAI) reste tel quel.
- **Le petit carré** en bas à droite de la sélection se tire pour recopier, ou pour continuer une série (1, 2, 3 ; lundi, mardi). Un double-clic dessus remplit jusqu'en bas du tableau.
- **Ctrl Z** défait, **Ctrl Y** refait.
- Copier et coller marchent avec Excel, dans les deux sens. **Ctrl Maj V** colle les valeurs seules. Le clic droit propose d'autres façons de coller.

## Écrire une formule {#formules}

Une formule commence par **=**. Dès les premières lettres, l'outil propose les fonctions qui correspondent ; **Tab** prend celle qui est choisie. Montrez ensuite les cases à la souris : leur adresse s'écrit toute seule, et chaque plage prend une couleur, dans la formule comme dans la grille.

![Les fonctions proposées pendant la frappe](captures/calculer-formule.png)

Sous la barre de formule, une phrase dit ce que fait la formule, avec les titres de vos colonnes : « La somme de E2:E11 (« Élèves ») ». Pendant la frappe, le résultat s'affiche à côté. Si le calcul échoue, la même ligne explique pourquoi.

Vous ne connaissez pas le nom de la fonction ? Le bouton **fx** ouvre la liste des fonctions : cherchez par ce que vous voulez faire (« compter condition », « chercher valeur »).

**Figer une adresse** : quand une formule est recopiée, ses adresses suivent. Pour qu'une adresse ne bouge pas, placez-y le curseur et appuyez sur **F4** : des $ s'ajoutent ($B$2).

### En français courant {#francais}

Vous pouvez aussi écrire ce que vous voulez, avec le titre d'une colonne :

- `= moyenne CM2` ;
- `= somme CM2 si commune = Dreux`, ou plus court `= somme CM2 à Dreux` ;
- `= nombre d'écoles si classes au moins 5 et commune = Dreux` ;
- `= nombre de communes différentes` ;
- `= élèves / classes`, au bout d'une ligne.

![Une phrase comprise, et son résultat avant de valider](captures/calculer-francais.png)

L'outil dit ce qu'il a compris et montre le résultat. **Entrée** l'accepte : une vraie formule s'écrit dans la case. **Tab** la prend aussi, mais vous laisse la retoucher. S'il ne retrouve pas la colonne, il le dit et n'écrit rien.

CM2 est aussi l'adresse d'une case (colonne CM, ligne 2). Après un mot comme « moyenne », l'outil comprend toujours la colonne. Dans `=CM2/CE1`, il garde le sens habituel, celui de deux cases, et propose l'autre : cliquez dessus si c'est lui que vous vouliez.

Dans une formule, un crochet ouvert après le nom d'un tableau (`Effectifs[`) propose ses colonnes.

## Trier et filtrer {#trier}

Menu **Données** du ruban, une case du tableau étant choisie :

- **Trier** déplace les lignes entières. La ligne de titres et une ligne de total restent à leur place ;
- **Filtrer** ajoute une flèche sur chaque titre : cochez les valeurs à garder, ou posez une condition. Un filtre cache des lignes, il n'en supprime aucune ;

**Figer** garde les titres à l'écran pendant le défilement : clic droit sur le numéro d'une ligne (ou la lettre d'une colonne), puis **Figer les lignes 1 à 3**. Le menu **Lignes et colonnes** du ruban le propose aussi.

## Vues enregistrées {#vues}

Une vue retient sous un nom **les filtres, les colonnes masquées et les rabats repliés**. Vous passez ainsi des « Maternelles » à « Ce qui part au CSA » en deux clics.

1. Filtrez, masquez ce qui ne sert pas.
2. Cliquez sur **Vues** dans le ruban, donnez un nom, puis **Garder**.
3. Pour la retrouver : **Vues**, puis son nom. **Toute la feuille** remontre tout.

![La liste des vues d'une feuille](captures/calculer-vues.png)

Une vue filtre la feuille **pour tous ceux qui l'ont ouverte** ; seuls les rabats restent propres à chacun. Elle ne retient pas le tri, et ne part pas dans le fichier Excel. Pour la changer, modifiez l'affichage, puis cliquez sur la flèche ronde à côté de son nom.

## Tableaux {#tableaux}

Des titres et des valeurs en dessous ? Placez-vous dedans : l'outil propose **Mettre en tableau**. Un clic suffit. Le bouton **Tableau** du ruban fait la même chose, puis ouvre les réglages (nom, couleurs, ligne de total).

![Les réglages d'un tableau](captures/calculer-tableau.png)

Un tableau s'occupe de lui-même :

- **Il s'agrandit** quand vous écrivez juste en dessous ou juste à droite. **Tab**, dans la dernière case, ajoute une ligne.
- **Une formule écrite dans une colonne vide** remplit toute la colonne.
- **Les titres remplacent A, B, C** en haut de la feuille quand vous descendez.
- **La flèche d'un titre** trie, filtre, et choisit le total de la colonne (somme, moyenne, nombre…). Le total ne compte que les lignes visibles.

**Déplacer une colonne** : cliquez sur sa lettre, puis tirez-la. Les formules suivent.

**Dans les formules**, une colonne s'appelle par son titre : `=SOMME(Effectifs[Élèves])`, où « Effectifs » est le nom du tableau. Montrez la colonne à la souris, l'outil l'écrit pour vous. Cette formule reste juste quand le tableau s'agrandit ou que la colonne change de place.

## L'annuaire dans la feuille {#ecoles}

Menu **Données**, **Annuaire des écoles** (ou clic droit). Un volet s'ouvre à droite, avec trois usages :

- **Une liste** : choisissez vos critères (commune, circonscription, nombre d'élèves, éducation prioritaire, RPI…) et les colonnes voulues. Le nombre d'écoles trouvées s'affiche ; **Insérer** les écrit en tableau, à partir de votre case ou sur une nouvelle feuille. Pour plusieurs communes, passez de « est » à « contient » et séparez-les par un point-virgule.
- **Compléter** : dans un tableau qui contient des UAI, cochez ce qui manque (effectifs, téléphone, maire…). Les colonnes s'ajoutent à droite. Sans UAI, l'outil cherche par le nom et la commune ; vérifiez alors le résultat.
- **Une école** : cherchez-la, puis cliquez sur une donnée pour l'écrire dans la case.

![Une liste d'écoles choisie par critères](captures/calculer-ecoles.png)

**Actualiser** : les valeurs sont écrites une fois pour toutes, elles ne bougent pas seules. Pour les remettre à jour, placez-vous dans le tableau et rouvrez le volet : il dit ce qui diffère de l'annuaire et propose d'**Actualiser**. Vos autres colonnes restent. Cela marche tant que la colonne UAI est là, et dans l'outil seulement (pas après un passage par Excel).

**Survol** : arrêtez la souris sur un UAI, l'école s'affiche, avec un lien vers sa fiche.

## Résumer et vérifier {#verifier}

Menu **Données**, ou clic droit, puis **Résumer et vérifier**. Le volet suit la case où vous êtes.

![Le résumé d'une colonne et ce qui est à nettoyer](captures/calculer-verifier.png)

- **La colonne** : somme, moyenne, médiane, extrêmes et répartition, ou les valeurs les plus fréquentes. Les lignes filtrées ne comptent pas ;
- **À nettoyer** : espaces en trop, nombres et dates écrits comme du texte (ils manquent alors aux sommes), noms tout en majuscules, lignes en double. Un exemple montre l'avant et l'après. Les codes postaux, téléphones et numéros restent tels quels ;
- **Formules à vérifier** : les erreurs, une formule différente de ses voisines, un nombre tapé au milieu de formules, un total qui oublie les dernières lignes.

Rien ne change sans votre clic, et **Ctrl Z** défait tout. Une formule signalée n'est pas forcément fausse : c'est à vous d'en juger.

## Demander à Albert {#albert}

Dans le logiciel pour Windows, **IA**, dans le ruban (ou **Ctrl J**), ouvre une conversation avec Albert, l'IA de l'État. Décrivez ce que vous cherchez : « la moyenne d'élèves par classe des écoles primaires ».

- Albert propose une ou plusieurs formules. L'outil les **vérifie** avant de vous les montrer, avec leur résultat : une fonction ou une colonne qui n'existe pas fait écarter la formule, et Albert en cherche une autre.
- **Écrire en…** pose la formule à côté de vos données ; **Remplir la colonne…** la recopie sur chaque ligne, avec un titre. Rien ne s'écrit sans votre clic, et **Ctrl Z** défait.
- Albert reçoit votre demande, les **titres** des colonnes, leur sorte (nombres, textes, dates) et, s'il y en a une, la formule de la case choisie. Il ne reçoit **jamais le contenu des autres cases**. « Ce qu'Albert reçoit », au bas du volet, montre le texte exact.

> ⚠️ Une formule juste peut répondre à côté de la question. Lisez l'explication et vérifiez le résultat sur un cas que vous connaissez.

Il faut une [clé Albert](aide:installer#albert). Sans elle, l'outil comprend déjà des [phrases simples](aide:calculer#formules).

## Graphiques {#graphiques}

1. Placez-vous dans la colonne à montrer.
2. Cliquez sur le petit graphique du ruban, ou clic droit puis **Graphique**.
3. L'outil choisit le genre, les noms et les valeurs. Corrigez dans le volet de droite : chaque réglage se voit aussitôt.

![Un graphique et son volet de réglages](captures/calculer-graphique.png)

- **Lignes qui portent le même nom** : additionnées, en moyenne ou comptées. Une colonne de communes donne ainsi une barre par commune, sans formule.
- **Déplacer** : tirez le graphique. **Agrandir** : tirez son coin bleu. **Régler** : double-cliquez. **Supprimer** : touche Suppr.
- **Copier l'image** : à coller dans un document, un courriel ou une présentation. C'est une photo : elle ne changera plus.
- Le graphique suit les chiffres, le filtre et les lignes ajoutées au tableau. Dans Excel, il devient un vrai graphique, que l'on peut modifier.

Deux valeurs d'ordres de grandeur différents, comme des élèves et des classes, se lisent mieux sur deux graphiques.

## Rabats {#rabats}

Un rabat range des colonnes voisines sous un bouton, pour les montrer ou les cacher d'un clic. Choisissez les colonnes, puis clic droit, **Ranger ces colonnes sous un rabat**, et donnez un nom (« Données élèves »). Sans nom, le bouton porte juste un **+**.

![Deux rabats, l'un replié et l'autre ouvert](captures/calculer-rabats.png)

Vous repliez pour vous seul : vos collègues gardent leur propre affichage. Les colonnes repliées comptent toujours dans les calculs. Le clic droit sur un rabat permet de le renommer, de le retirer, ou de tout replier.

Dans Excel, un rabat devient un groupe de colonnes, avec son bouton + ; Excel n'affiche pas les noms, mais l'outil les retrouve si le fichier revient.

## Couleurs et bordures {#couleurs}

Les couleurs proposées sont celles de l'État. En tête, l'outil place celles qui se lisent bien avec la case : un texte pâle sur un fond foncé, et l'inverse. Si vous posez un fond foncé, le texte noir passe tout seul en clair.

![Les couleurs lisibles sur le fond de la case, en premier](captures/calculer-couleurs.png)

**Bordures** : choisissez le trait (épaisseur, tirets, double) et sa couleur, puis montrez où le tracer. La fenêtre reste ouverte : on peut encadrer en épais, puis quadriller en fin.

## Cases à cocher {#cocher}

Choisissez des cases, puis **Données**, **Cases à cocher** (ou **Boutons à bascule**). Un clic sur le carré coche ; la barre d'**espace** aussi, sur toute la sélection à la fois. Les « oui », « x » et « non » déjà écrits sont convertis.

Une case cochée vaut VRAI : `=NB.SI(C2:C40;VRAI)` les compte. Dans Excel, elles s'affichent en VRAI et FAUX.

## Listes déroulantes et couleurs automatiques {#regles}

Deux réglages s'ouvrent à droite de la feuille, sans la cacher : on choisit les cases, puis la règle.

- **Liste déroulante et règles de saisie** : n'accepter que quelques choix, un nombre ou une date dans des limites. Les choix s'écrivent là, ou se montrent dans d'autres cases (**Dans des cases**, puis **Montrer les cases**).
- **Mise en forme conditionnelle** : colorer une case selon sa valeur, repérer les doublons, afficher un dégradé ou une barre.

![Une règle de couleur sur une colonne](captures/calculer-regles.png)

## Feuilles, lignes et colonnes {#feuilles}

Les feuilles sont en bas. Un double-clic renomme, la petite flèche ou le clic droit propose de dupliquer, masquer, colorer ou supprimer ; un onglet se tire pour changer de place. Les lignes et colonnes s'insèrent par clic droit sur leur numéro ou leur lettre ; leur bord se tire pour les agrandir, et un double-clic dessus les ajuste au contenu.

Quand plusieurs cases sont choisies, leur somme et leur moyenne s'affichent en bas à droite.

## À plusieurs {#plusieurs}

Ouvrez le même classeur que vos collègues : leurs photos s'affichent en haut, et la case où se trouve chacun est encadrée à sa couleur, avec son prénom. Un clic sur une photo vous mène à sa case. Ce qu'un collègue change apparaît chez vous en une seconde environ, d'un bref éclair de couleur.

![Une collègue sur le même classeur, et deux saisies au même moment](captures/calculer-plusieurs.png)

- **Personne ne bloque personne.** Si un collègue insère ou supprime des lignes pendant que vous écrivez, votre saisie et vos formules suivent leurs cases.
- **Deux saisies dans la même case, au même moment** : la dernière arrivée reste, et l'outil vous prévient tous les deux. L'autre est dans l'historique.
- **Annuler** (Ctrl Z) ne défait que vos propres gestes, jamais ceux des autres.
- Sans réseau, vous pouvez continuer dans la page ouverte : tout part au retour de la connexion. Ne fermez pas la page avant de lire « Enregistré ».

## L'historique {#historique}

L'horloge, en haut à droite, ouvre l'**historique** : qui a travaillé sur le classeur, quand, et ce qui a été fait. Cliquez sur un moment : la feuille montre le classeur tel qu'il était alors, et encadre ce qui venait de changer. Quand un moment compte plusieurs gestes, ils se consultent un par un.

![Le classeur tel qu'il était à un moment de l'historique](captures/calculer-historique.png)

**Revenir à cette version** remet le classeur dans cet état, pour tout le monde. Rien n'est perdu : ce qu'il contenait reste dans l'historique, et « Annuler » le rétablit. L'historique remonte à un mois.

## Plein écran {#plein}

Le bouton en bas à droite donne toute la place à la feuille. L'en-tête disparaît ; le bouton bleu, en haut à gauche, ouvre le menu pour aller sur une autre page. **Quitter**, en bas à droite, revient à l'affichage normal.

## Imprimer {#imprimer}

**Ctrl P**, ou l'imprimante en bas à droite. L'aperçu montre les pages telles qu'elles sortiront : la sélection, la feuille ou tout le classeur. Par défaut, toutes les colonnes tiennent sur la largeur d'une page et les titres reviennent en tête de chacune. Pour un PDF, choisissez « Enregistrer au format PDF » comme imprimante.

![L'aperçu avant impression](captures/calculer-imprimer.png)

## Insérer dans un document {#document}

Un tableau du classeur peut prendre place dans un compte rendu ou une note de [Rédiger](aide:documents), avec ses couleurs, ses bordures et ses polices.

1. Choisissez les cases, ou cliquez simplement dans le tableau.
2. Clic droit, ou bouton **Fichier**, puis **Insérer dans un document…**
3. Prenez un nouveau document, ou cherchez-en un qui existe : dans ce cas, cliquez à l'endroit voulu du texte, puis sur **Insérer ici**.

![Choisir le document et le lien](captures/calculer-document.png)

La fenêtre demande ensuite ce que devient le tableau :

- **Lié, avec un avis** : quand le classeur change, le document le signale et se met à jour d'un clic ;
- **Lié, automatique** : les changements arrivent d'eux-mêmes dès que quelqu'un ouvre le document ;
- **Figé** : le tableau reste tel quel et se modifie dans le document.

Le lien suit ses cases, même si vous insérez des lignes au-dessus ou renommez la feuille. Un copier-coller vers un document fonctionne aussi ; le tableau collé est figé.

## Télécharger {#telecharger}

Le bouton **Fichier** donne le classeur en **Excel**, en **LibreOffice** (.ods), ou la feuille affichée en texte (**.csv**). Les images et les graphiques du fichier importé ne se voient pas dans l'outil, mais ils reviennent dans l'Excel téléchargé. Les graphiques faits ici partent dans l'Excel, pas dans le .ods. Le même menu rend aussi le fichier d'origine, duplique le classeur, en fait un modèle, ou le retire de la liste (rien n'est effacé).

## Ses limites {#limites}

- Jusqu'à 50 000 cases remplies environ, la feuille reste fluide ; au-delà, Excel est plus à l'aise.
- Les macros, et les tableaux croisés dynamiques n'existent pas ici. Pour regrouper des lignes, un graphique ou **SOMME.SI.ENS** font souvent l'affaire.

## Les raccourcis {#raccourcis}

- **F2** : modifier la case ; **Suppr** : la vider
- **Ctrl** et une flèche : sauter au bout des données ; avec **Maj**, les choisir
- **Ctrl A** : tout le tableau, puis toute la feuille
- **Ctrl G**, **Ctrl I**, **Ctrl U** : gras, italique, souligné
- **Alt =** : somme ; **Ctrl L** : filtre ; **Ctrl F** : rechercher
- **Maj F2** : note ; **Alt ↓** : ouvrir la liste d'une case
- **Espace** : cocher ou décocher ; **Ctrl P** : imprimer
- **Alt Entrée** : aller à la ligne dans une case
- **Échap** puis **Tab** : quitter la grille au clavier
