# Boîte à outils

Des outils pour vos fichiers de tous les jours : alléger un PDF, en assembler plusieurs, tirer un tableau d'un scan, réduire une photo, comparer deux listes… Ils servent hors de tout dossier. **Tout se fait sur votre poste : aucun fichier n'est envoyé**, ni à Grist, ni ailleurs.

![La boîte à outils, ouverte depuis la barre du bord droit](captures/boite-a-outils.png)

## Ouvrir la boîte {#ouvrir}

- **Sur grand écran**, une barre fine longe le bord droit de l'outil : une icône par famille d'outils, son nom au survol. Un clic ouvre un panneau par-dessus la page en cours : vous vous servez d'un outil sans perdre ce que vous faisiez. La flèche en bas de la barre la replie en un petit onglet ; un clic sur l'onglet la rouvre.
- **Glissez un fichier sur la barre** : le panneau s'ouvre sur les outils qui lui conviennent.
- **Sur un écran plus étroit**, la boîte à outils est une page : menu **Boîte à outils**, ou la tuile de l'accueil. Glissez un fichier n'importe où sur la page pour voir les outils qui lui conviennent.

Chaque outil suit le même chemin : déposer le fichier, régler, lancer, **Télécharger** le résultat. Le fichier d'origine n'est jamais modifié.

## Enchaîner les outils {#enchainer}

Le résultat d'un outil passe directement au suivant, sans le télécharger puis le redéposer. Sous le bouton **Télécharger**, la ligne **Ensuite, sans télécharger** propose les outils qui prennent ce fichier (après un scan redressé : le rendre cherchable, l'alléger, y mettre un filigrane…). Un clic, et l'outil suivant s'ouvre avec le fichier. Quand un outil n'a rien eu à changer (un PDF déjà léger, déjà cherchable), la même ligne part du fichier d'origine.

Au-dessus de l'outil, **le fil des étapes** montre le chemin parcouru (1 Redresser › 2 Rendre cherchable › 3 Alléger). Un clic sur une étape faite y revient, avec le fichier qu'elle avait reçu : c'est la façon d'annuler les étapes suivantes.

### Les recettes {#recettes}

Une suite d'outils dont vous vous servez souvent devient une **recette** : dans le fil des étapes, **Enregistrer ces étapes comme recette**, puis un nom (« Scan pour envoi »). Vos recettes apparaissent en tête de la boîte, sous **Mes recettes**, et parmi les propositions quand vous déposez un fichier que leur premier outil accepte. **Lancer** une recette ouvre son premier outil ; à la fin de chaque étape, le bouton **Continuer** passe à la suivante (« étape 2 sur 3 »). Les outils qui n'ont rien à régler (rendre cherchable, alléger) se lancent d'eux-mêmes. La corbeille retire une recette. Les recettes sont les vôtres et vous suivent d'un poste à l'autre.

### Plusieurs fichiers d'un coup {#en-serie}

Déposez plusieurs fichiers sur la boîte : les outils qui n'ont rien à vous demander (**Améliorer un scan ou une photo**, en automatique, **Remettre le drapeau en couleurs**, **Rendre un PDF cherchable**, **Alléger un PDF**, **Créer un formulaire PDF**) portent la mention « Sur les N fichiers, un par un ». Un clic, et chaque fichier y passe à son tour ; une ligne par fichier dit où il en est, puis ce qui a été fait (« 85 % plus léger », « avait déjà son texte », « 11 champs »). Chaque résultat se télécharge, ou tous ensemble avec **Tout télécharger (.zip)**. Un fichier en échec n'arrête pas les autres. Une recette faite de ces seuls outils (« Peut traiter plusieurs fichiers d'un coup ») s'applique de même à un lot. Les autres outils demandent vos réglages : ils se lancent fichier par fichier.

## Outils PDF {#pdf}

> 💡 **Le texte, toujours.** Tout PDF produit par la boîte à outils dont des pages n'ont pas de texte (une photo, un scan) le reçoit de lui-même, juste après : une ligne « Texte reconnu » apparaît sous le résultat, et le fichier se cherche (Ctrl + F) et se copie. Les images ne sont pas touchées, la qualité reste la même. Vous pouvez télécharger sans attendre ; une page lue couchée ou à l'envers est remise à l'endroit.

- **Rendre un PDF cherchable** : un scan devient un PDF léger dont le texte se sélectionne, se copie et se cherche (Ctrl + F). La page est remise à l'endroit si le copieur l'a enregistrée à l'envers. Un PDF produit par un logiciel a déjà son texte : l'outil vous le dit.
- **Alléger un PDF** : un PDF produit par un logiciel est réenregistré sans perte ; un PDF numérisé voit ses pages refaites à 150 points par pouce (**Standard**) ou 100 (**Très léger**, pour un courriel). Si le fichier ne peut pas être plus léger, l'outil le dit : gardez l'original.
- **Assembler des PDF** : plusieurs PDF et images en un seul PDF. Rangez-les en les faisant glisser, ou avec les flèches ; une image occupe une page A4 entière, dans sa qualité d'origine. Le bouton de rotation fait pivoter un fichier (toutes ses pages) d'un quart de tour, sans perte ; la vignette montre le résultat.
- **Découper un PDF** : les pages choisies en un seul PDF (« 1-3, 5 », « 8- » jusqu'à la fin, dans l'ordre que vous écrivez), un PDF par page, ou un PDF toutes les N pages. Plusieurs fichiers arrivent dans une archive ZIP.
- **Pivoter et réorganiser les pages** : **Tout pivoter à gauche** ou **à droite** tourne le PDF entier d'un coup ; les pages en vignettes se déplacent en les faisant glisser, se tournent une à une d'un quart de tour, ou se retirent. La rotation se fait sans perte.
- **Améliorer un scan ou une photo** : un scan grisé, une photo prise sous la lampe, un document jauni. À l'ouverture, l'outil choisit seul ses réglages pour la page (**Automatique**) et montre l'**avant** et l'**après** côte à côte ; la **loupe** (ou un clic sur une vue) agrandit les deux au même endroit, pour comparer de près. Les curseurs affinent : **Fond blanc** (ombres, lampe et papier jauni effacés), **Luminosité**, **Contraste** (l'encre plus franche), **Netteté** (le contour des lettres ; un texte illisible le reste) ; un double-clic remet un curseur à zéro. Le **rendu** : couleur, niveaux de gris, ou noir et blanc (le plus léger pour un texte). Le **poids** : Léger (150 points par pouce, pour un courriel), Standard (200) ou Fidèle (300, pour archiver). En automatique, chaque page reçoit ses propres réglages ; réglé à la main, les mêmes valent pour toutes les pages, et l'outil les retient sur le poste (**Mes derniers réglages**). Un PDF reste un PDF aux mêmes dimensions (il redevient cherchable de lui-même), une image reste une image.
- **Remettre le drapeau en couleurs** : un courrier scanné ou imprimé en noir et blanc, dont le drapeau du bloc-marque est devenu deux bandes grises. L'outil le cherche en haut à gauche de chaque page et l'**encadre en bleu** ; à droite, l'**avant** et l'**après** en grand. Rien n'est collé par-dessus : chaque point du drapeau est teinté selon son gris (bande de gauche en bleu France, bande de droite en rouge Marianne), si bien que le grain du scan reste le même que sur le reste de la page. Si le cadre tombe à côté, glissez-le ou tirez son coin (au clavier : flèches pour le déplacer, Alt + flèches pour l'agrandir) ; s'il n'a rien trouvé, tracez-le vous-même autour des deux bandes. **Pas de drapeau ici** laisse une page telle quelle. Dans un PDF, seul le drapeau change, à la finesse du scan : le texte cherchable et le reste de la page ne sont pas touchés.
- **Convertir un document** : déposez un fichier, l'outil dit ce qu'il peut devenir, le plus demandé d'abord.
  - **Dans le navigateur, partout** : un PDF en **images** (PNG ou JPEG, une par page, plusieurs pages dans un .zip) ; des **images en un PDF** (déposez-les ensemble) ; un **texte ou un Markdown** (.txt, .md) en **Word** ou en **PDF** (titres, listes, gras et italique gardés ; le PDF est en Marianne) ; le **texte brut** d'un Word (.docx), enregistré en ANSI pour que tous les logiciels du poste le relisent sans accents abîmés ; un **classeur Excel** (.xlsx, .xlsm) en **OpenDocument** (.ods, pour LibreOffice), avec ses formules, ses couleurs, ses listes déroulantes et ses largeurs, ou, s'il porte des macros, en **Excel sans macros** (.xlsx), images et graphiques compris. L'outil dit ce qui n'a pas pu suivre ; l'original n'est jamais modifié.
  - **Par Word ou Excel, dans le logiciel pour Windows** : un **Word, un .doc, un OpenDocument (.odt) ou un RTF en PDF**, un **Word en .odt** (pour un partenaire sous LibreOffice), un **classeur Excel en PDF**, et un **PDF en Word modifiable**. Le logiciel demande la conversion au Word ou à l'Excel de votre poste, sans les afficher : c'est la mise en page la plus fidèle. L'original n'est jamais modifié. Un PDF devenu Word est à relire : Word refait les paragraphes et les tableaux, la mise en page bouge parfois. Hors du logiciel, ces conversions restent visibles, grisées.
- **Retoucher un PDF** : corriger une date, un nom, un chiffre, sans repasser par le document d'origine. Cliquez sur le mot à changer (**Maj + clic** pour aller jusqu'à un autre, **double-clic** pour toute la ligne), ou **cherchez** le texte (« 15 mars ») et appuyez sur Entrée. Retapez dans **Nouveau texte** : la page montre aussitôt le résultat. L'outil reprend la **taille**, une **police proche** (sans empattement, à empattements ou machine à écrire, gras ou italique, d'après celle du PDF), l'**encre** d'origine (un texte bleu reste bleu) et la couleur du papier (un scan crème reste crème). Si le nouveau texte est plus long, l'outil le dit, en millimètres. Sur un scan, les mots sont lus par la reconnaissance de texte ; là où rien n'est reconnu, tracez la zone à recouvrir. Plusieurs retouches, sur plusieurs pages, s'enregistrent ensemble. **Effacer l'ancien texte pour de bon** (coché d'office) redessine les pages retouchées en image : l'ancien texte ne se retrouve plus, ni en copiant ni en cherchant ; décoché, le reste de la page est intact mais l'ancien texte n'est que caché. À réserver à vos propres documents ou à une copie de travail : un document signé ou reçu ne se retouche pas.
- **Rogner un PDF** : un cadre sur l'aperçu de la page ; tirez ses coins, ou faites-le glisser tout entier (flèches du clavier aussi, Maj + flèche par grands pas). **Le même cadre pour toutes les pages**, ou **un cadre par page** (les pages non retouchées restent entières, « Page suivante » pour passer de l'une à l'autre). **Retirer les marges blanches** trouve le cadre tout seul, autour de ce qui est écrit. Rien n'est redessiné : le texte reste sélectionnable et la qualité intacte. La partie retirée est seulement cachée : pour effacer un nom ou un numéro, utilisez **Masquer des données**.
- **Redresser des photos ou un scan** : des photos de documents prises au téléphone, **ou un PDF** (un scan de travers, des photos déjà mises en PDF : chaque page y entre comme une photo). L'outil repère les coins de la feuille ; ajustez-les en les faisant glisser (ou avec les flèches du clavier), ou gardez **Toute la photo** : la page est remise à plat, comme passée au scanner, dans la finesse de la photo (jusqu'à 300 points par pouce). **Pivoter à gauche** et **à droite** tournent la page. Rendu **Couleur fidèle** par défaut : le papier est blanchi, les ombres et la teinte de la lampe s'effacent, l'encre est renforcée et les couleurs restent (un tampon bleu reste bleu) ; ou **Niveaux de gris**, ou **Noir et blanc** (le plus léger). **Netteté renforcée** durcit le contour des lettres d'une photo un peu floue ou d'un scan baveux ; elle ne rend pas lisible un texte qui ne l'est pas. Une feuille A4 donne une page A4 exacte.
- **Masquer des données** : tracez un rectangle sur chaque donnée à effacer (nom, adresse, numéro…) ; un clic sur un rectangle le retire. Les pages masquées sont refaites en image : **le texte dessous disparaît pour de bon**, alors qu'un rectangle noir posé sur un PDF le laisse souvent lisible par copier-coller. Relisez le PDF produit avant de l'envoyer.
- **Créer un formulaire PDF** : un PDF ordinaire (une demande, une fiche de renseignements, un bordereau) devient un formulaire que l'on remplit au clavier dans Acrobat Reader, Edge ou Firefox, puis que l'on enregistre. L'outil repère seul les endroits à remplir : les lignes « ______ » ou « ……… », les cases ☐, un « Libellé : » suivi d'un blanc, et sur un scan les lignes tracées (les filets d'un tableau sont laissés de côté). Ils s'affichent en bleu, avec le nom tiré de leur libellé (« Nom de l'école ») et un genre deviné : **Texte**, **Paragraphe**, **Date** (mise au format jj/mm/aaaa), **Nombre**, **Case à cocher**, **Liste de choix** (un choix par ligne). Vérifiez-les : un clic sur un champ le règle à droite ; glissez-le pour le déplacer, tirez son coin pour l'agrandir ; **Retirer** ou la touche Suppr l'enlève. Tracez un rectangle là où il en manque un (petit et carré, c'est une case). Au clavier, les flèches déplacent le champ choisi. La page n'est pas redessinée : le texte et la netteté restent ceux d'origine, les champs se posent par-dessus. Sur un scan, les cases ☐ sont rarement lues : tracez-les.
- **Filigrane et numéros de page** : « Document de travail », « Projet », « Copie »… en diagonale, plus ou moins appuyé ; numérotation « 1 », « 1 / 12 » ou « Page 1 sur 12 », en bas ou en haut, en sautant la première page si besoin, ou en partant d'un autre numéro pour une annexe. Le texte des pages reste du texte.

![Améliorer un scan : l'avant et l'après côte à côte, à la loupe, les curseurs à droite](captures/boite-ameliorer.png)

![Remettre le drapeau en couleurs : le drapeau encadré sur la page, l'avant et l'après à droite](captures/boite-drapeau.png)

![Convertir un document : les conversions proposées pour un PDF, « Par Word » pour le Word modifiable](captures/boite-convertir.png)

![Annoter une image : une capture fictive de l'accueil avec une flèche, un encadré, deux numéros, un texte et une zone floutée](captures/boite-annoter-image.png)

![Retoucher un PDF : le texte cherché, la retouche en aperçu sur la page, le nouveau texte et sa police à droite](captures/boite-retoucher.png)

![Créer un formulaire PDF : les champs repérés en bleu sur une demande fictive, le champ « Date de la sortie » choisi et réglé à droite](captures/boite-formulaire.png)

## Outils d'extraction {#extraction}

- **Extraire un tableau** : le tableau d'une page, vers Excel. Même lecture que pour une pièce jointe d'un dossier (voir [Documents numérisés](aide:numerisation#tableau)) : page remise à l'endroit, filets du tableau, cases lues une à une ; l'écriture manuscrite n'est pas lue.
- **Extraire les dates** : les dates d'une note, chacune avec un titre tiré de sa ligne. Cochez, retouchez, puis **Mettre dans mon agenda** (un fichier .ics que votre agenda ouvre d'un double clic) ou **Copier la liste**.
- **Extraire le texte** : le texte d'un scan, d'une photo ou d'un PDF, à retoucher, copier ou télécharger.
- **Relever les coordonnées** : les adresses électroniques, téléphones et UAI d'un document, dédoublonnés. Un UAI connu de l'annuaire est nommé. **Copier pour un message** met les adresses à la suite, séparées par des points-virgules, prêtes pour le champ « À » de votre messagerie.

## Outils de dates et délais {#dates}

- **Compter les jours ouvrés** entre deux dates, bornes comprises : jours calendaires, week-ends, jours fériés en semaine (nommés), et jours ouvrés pendant les vacances scolaires de la zone B.
- **Calculer une échéance** : une date à N jours, jours ouvrés, semaines ou mois d'une autre, **après** (un délai qui court : « deux mois à compter de la notification ») ou **avant** (« au plus tard 15 jours avant la commission »). Les jours se comptent à partir du lendemain ; les mois de date à date (un 31 devient le dernier jour d'un mois plus court). Une échéance qui tombe un samedi, un dimanche ou un jour férié est reportée au jour ouvré suivant (ou ramenée au précédent, à rebours) : l'outil dit pourquoi. C'est un calcul d'usage : pour un délai de recours, le texte qui le fixe fait foi. **Mettre dans mon agenda** en fait un fichier .ics.
- **Vacances et jours fériés** : les vacances des zones A, B et C d'une année scolaire, lues sur le site du ministère, et les jours fériés, en un fichier .ics pour votre agenda.
- **Âge et semaine** : l'âge à une date (au 31 décembre, pour l'âge d'entrée à l'école) en années, mois et jours ; le jour et le numéro de semaine d'une date.

## Outils de rédaction {#redaction}

- **Relire un texte** collé : orthographe, grammaire, typographie, et, pour une note ou un courrier, la charte rédactionnelle de l'État (voir [le correcteur](aide:correcteur)). Un clic sur un mot souligné propose la correction.
- **Adresse et formules** : cherchez une école, un établissement ou une mairie ; l'outil donne le bloc d'adresse, la formule d'appel accordée (« Madame la Directrice », « Monsieur le Principal ») et la formule de politesse, d'après l'annuaire complété par l'équipe. « Madame le Maire » sur demande de l'élue.
- **En toutes lettres** : un montant (« mille deux cent cinquante euros et cinquante centimes »), un nombre ou une date, en orthographe traditionnelle ou rectifiée de 1990, pour un arrêté ou une convention.
- **Sigles** : le sens d'un sigle de l'Éducation nationale, ou le sigle d'un nom ; **Copier** donne « signification (SIGLE) », comme le demande la charte à la première apparition.
- **Uniformiser une liste** : une liste collée (une ligne par élément) mise au même format, triée et sans doublons au besoin ; les doublons sont repérés sans tenir compte des accents ni des majuscules (« Lucé » et « LUCE » n'en font qu'un), et l'outil dit combien il en a retiré.
  - **Des noms de personnes** : « Marie DUPONT », « DUPONT Marie »… Le nom de famille est reconnu à ses capitales ; sinon, dites dans quel ordre est la liste. Une civilité reste devant.
  - **Autre chose** (communes, écoles, adresses) : initiale à chaque mot, à la manière des noms de lieux (« Saint-Georges-sur-Eure »), tout en capitales, tout en minuscules, initiale à la ligne seulement, ou sans changement.
- **Compter mots et caractères** : la longueur d'un texte, et ce qu'il reste avant la limite d'un formulaire.

## Outils d'images {#images}

- **Réduire, recadrer et convertir des images** : des photos trop lourdes pour un courriel, réduites à la taille choisie (1 600 pixels de grand côté suffisent pour un courriel ou un document), pivotées d'un quart de tour au besoin, **recadrées** toutes aux mêmes proportions si vous le voulez (carré pour un avatar, 4:3, 16:9 pour un diaporama, portrait, A4 ; le cadre est pris au centre et se voit déjà sur les vignettes), converties en JPEG, PNG ou WebP. Plusieurs images à la fois ; **Tout télécharger** les réunit en une archive ZIP. Les photos de téléphone sont remises à l'endroit, et leurs métadonnées (lieu de la prise de vue, appareil) ne sont pas recopiées.
- **Annoter une image** : le plus simple est de **coller** une capture d'écran (touches **Windows + Maj + S**, puis **Ctrl + V** dans l'outil). Choisissez un tracé dans la barre et tirez sur l'image : **Flèche** (F), **Encadré** (C), **Numéro** (N, ils se suivent : 1, 2, 3…), **Texte** (T, tapez-le sur l'image puis Entrée), **Flouter** (B, pour un nom ou une adresse : la zone est pixellisée pour de bon dans l'image enregistrée). Cinq couleurs du DSFR et trois épaisseurs ; un clic sur une forme la choisit (on la déplace, on change sa couleur, **Suppr** l'efface) et **Ctrl + Z** annule. **Copier l'image** la met dans le presse-papiers, prête à coller dans un courriel ; **Enregistrer l'image** la télécharge en PNG (net, pour une capture) ou JPEG (pour une photo).
- **Planche d'images** : plusieurs photos ou captures sur des pages A4, en PDF (une visite d'école, les étapes d'une procédure). 1, 2, 4, 6 ou 9 images par page, en portrait ou en paysage, un titre en haut de chaque page si vous le voulez, une légende sous chaque image (prise du nom du fichier, à corriger sur place). Les flèches changent l'ordre ; l'aperçu montre la première page exactement comme elle sortira. Les images sont réduites à ce qu'il faut pour l'impression : le PDF reste léger.
- **Détourer une signature** : une signature ou un tampon, signé au feutre sur une feuille blanche puis photographié ou numérisé, devient une image sur fond transparent, rognée au plus près, en encre d'origine, bleue ou noire. Le curseur **Traits gardés** retire les taches du papier (vers la gauche) ou rattrape les traits fins (vers la droite). L'aperçu sur damier montre ce qui est transparent.
- **Masquer une zone d'image** : tracez un rectangle sur un nom, un visage, une plaque ; il est recouvert d'un aplat noir ou de gros pixels, pour de bon. Regardez l'image produite avant de l'envoyer.

## Outils de listes et de fichiers {#listes}

- **Convertir un tableau** : un CSV en classeur Excel, ou une feuille d'un classeur en CSV. L'encodage (UTF-8 ou ANSI) et le séparateur du CSV sont reconnus à la lecture : fini les « Ã© » à la place des « é ». À l'écriture, l'UTF-8 convient aux Excel récents ; l'ANSI aux anciens logiciels et aux macros. Les valeurs restent du texte : les zéros en tête des codes postaux et des UAI ne se perdent pas.
- **Comparer deux listes** : collez deux listes (une colonne copiée depuis Excel convient) ; l'outil donne ce qui n'est que dans la première, que dans la seconde, et dans les deux, sans tenir compte des accents ni des majuscules. Par exemple : toutes les écoles d'un côté, celles qui ont répondu de l'autre. Chaque colonne se copie ; l'ensemble se télécharge en Excel.
- **Rapprocher deux tableaux** : compléter un tableau avec les colonnes d'un autre ; [le détail plus bas](aide:boite-a-outils#rapprocher).
- **Retirer les doublons d'un tableau** : cochez les colonnes qui font un doublon (l'UAI ; le nom et le prénom), ou aucune pour comparer des lignes entières. La première ligne de chaque série est gardée. Le classeur produit a deux feuilles : le tableau sans doublons, et les lignes retirées, avec le numéro de la ligne gardée à leur place.
- **Fusionner des tableaux** : plusieurs fichiers Excel ou CSV en un seul tableau ; les colonnes de même titre sont alignées, même écrites autrement (« UAI », « uai »), et une colonne dit de quel fichier vient chaque ligne. L'outil signale les colonnes qui n'existent que dans un fichier : c'est souvent la même sous un autre nom.
- **Archive ZIP** : plusieurs fichiers en une seule pièce jointe ; ou, en y déposant un ZIP reçu, la liste de ses fichiers, à télécharger un par un.

## Rapprocher deux tableaux {#rapprocher}

C'est la fonction RECHERCHEX (ou RECHERCHEV) d'Excel, sans formule à écrire : vous avez une liste, il lui manque des colonnes, et elles sont dans un autre tableau.

![Rapprocher deux tableaux : une enquête et des effectifs fictifs, les colonnes communes devinées, le bilan](captures/boite-rapprocher.png)

1. **Les deux tableaux.** À gauche (**A**), celui à compléter ; à droite (**B**), celui où chercher. Chacun vient d'un fichier Excel ou CSV, de cellules collées, ou d'une autre feuille du même classeur ; B peut aussi être l'annuaire de l'outil (établissements ou mairies). Les flèches les échangent. Si les titres des colonnes ne sont pas sur la première ligne, l'outil les cherche ; vous pouvez le corriger.
2. **Ce qui les relie.** L'outil devine la colonne commune (un UAI, une commune, un nom), et en ajoute une seconde quand une seule ne suffit pas : le nom de l'école et sa commune. **Vérifiez-la** : tout en dépend. Les accents, les majuscules, « St » pour « Saint » et les zéros en tête perdus par Excel ne gênent pas.
3. **Est-ce la même chose ?** Les valeurs sans réponse, avec les écritures qui leur ressemblent (« La Valée » et « La Vallée »). Un clic retient une proposition, **Chercher** en trouve une autre. Rien n'est retenu sans vous, et un code (UAI, code postal) n'est jamais deviné.
4. **Ce que je rapporte.** Cochez les colonnes voulues. Si plusieurs lignes de B répondent (une école y a une ligne par niveau), dites laquelle garder, ou demandez **la somme**, ou **toutes, à la suite**.
5. **Préparer le classeur Excel**, puis **Télécharger**.

Le classeur contient votre tableau complété (les colonnes ajoutées ont un titre sur fond clair, la dernière dit comment chaque ligne a été retrouvée), le tableau B, les **Introuvables**, et les lignes de B **Jamais citées**.

**Avec les formules**, ce sont de vraies RECHERCHEX : corrigez une valeur dans la feuille B, le résultat suit. L'outil les recalcule avant de vous les remettre (un échantillon, sur un grand tableau). Quand les deux tableaux n'écrivent pas tout pareil, une colonne **Clé de rapprochement** apparaît des deux côtés : c'est elle que les formules comparent. **Lire les formules** les explique en une phrase. Il faut Excel 2021 ou plus récent ; pour un Excel plus ancien, ou pour un envoi, préférez **Valeurs seules**.

> Vos fichiers d'origine ne sont jamais modifiés. Les couleurs et les macros ne sont pas reprises dans le classeur produit ; d'une formule de vos tableaux, il garde le résultat.

## Outils de l'annuaire {#annuaire}

Ils partent de l'[annuaire](aide:annuaire), tel que l'équipe l'a complété.

- **Liste d'établissements** : les écoles, collèges, lycées ou mairies d'une circonscription, d'un secteur de collège, d'un bassin, publics ou privés, d'une nature donnée. **Télécharger en Excel** avec les colonnes choisies (jusqu'au bloc d'adresse et à la formule d'appel), ou **Copier les adresses électroniques**, à coller dans le champ « Cci » de votre messagerie.
- **Compléter un tableau par l'annuaire** : déposez un tableau qui contient des UAI (une liste reçue, des réponses à une enquête) ; l'outil y ajoute les colonnes choisies : nom officiel, commune, courriel, circonscription, direction… Sans UAI, il cherche par le nom et la commune ; ces lignes sont marquées **à vérifier**, et une dernière colonne dit pour chaque ligne comment elle a été retrouvée (ou qu'elle ne l'a pas été).
- **Collège de secteur** : d'une commune, son collège de secteur (plusieurs pour une ville partagée, où tout dépend de la rue), sa circonscription, son bassin, ses établissements et sa mairie ; d'un collège, ses communes et ses écoles, à copier ou à télécharger. Les secteurs sont ceux de la dernière rentrée importée dans la [carte](aide:carte).

> Un fichier .xls (Excel 97-2003) ne se lit pas ici : ouvrez-le dans Excel, **Enregistrer sous** au format .xlsx, puis recommencez.

> 💡 La lecture d'un scan se fait sur le poste : la première fois, environ 7 Mo sont chargés, puis gardés par le navigateur. Une page prend quelques secondes.
