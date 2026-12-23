# La carte scolaire

Les écoles d'Eure-et-Loir dans le temps : élèves, classes et élèves par classe, de la rentrée 2009 à aujourd'hui, pour tout le département ou pour l'ensemble d'écoles que vous choisissez. Tuile **Carte scolaire** de l'accueil, ou [Rechercher partout](aide:recherche).

![La carte scolaire](captures/carte-scolaire.png)

## Rentrée et période {#periode}

En haut de la page :

- **Rentrée** : la rentrée de référence. Par défaut, la dernière rentrée **complète**, connue pour presque toutes les écoles. Une rentrée qui n'existe que par le constat importé (écoles publiques seulement) est marquée **partielle** : on peut la choisir, mais ses totaux ne se comparent pas aux autres rentrées, puisque les écoles privées y manquent.
- **Comparer** : 1 an, 3 ans, 5 ans, 10 ans, 15 ans, ou **Tout** (depuis 2009). Chaque école est comparée à elle-même autant d'années plus tôt.

## Filtrer {#filtres}

Le bouton **Filtres** les montre ou les cache ; ils sont visibles d'emblée quand l'un d'eux est actif. Les filtres se **cumulent** : une école doit passer chacun d'eux. Dans un même filtre, l'une ou l'autre valeur suffit (« REP » et « REP+ » cochés : les écoles de l'un ou de l'autre).

- **Rechercher** : le nom de l'école, sa commune ou son UAI ;
- **Circonscription** et **Secteur de collège** (d'après les secteurs importés sur la carte) ;
- **École** : publiques, privées ; maternelles, élémentaires, primaires ;
- **Territoire** : REP+, REP, hors éducation prioritaire ; rurales, TER, en RPI, classe unique (le milieu, le TER et le RPI viennent du constat importé) ;
- **Évolution** : en hausse, en baisse, stables (moins de 2 % d'écart sur la période) ; **Avec les écoles fermées** ajoute celles qui ont fermé depuis 2009.

**Tout effacer** retire tous les filtres. La page retient sur votre poste la rentrée, la période, les filtres, le tri et l'onglet : vous la retrouvez telle que vous l'avez laissée.

## Les chiffres {#chiffres}

Pour l'ensemble filtré, à la rentrée de référence :

- **Élèves**, **Classes** (classes ordinaires, les regroupements ULIS à part), **Élèves par classe** et **Écoles**, avec l'écart sur la période (et les écoles fermées ou ouvertes entre-temps) ;
- les **statistiques** : écoles en hausse, en baisse et stables ; part en éducation prioritaire ; part d'écoles rurales, en TER et en RPI (parmi les écoles du dernier constat) ; classes uniques ; IPS le plus bas et le plus haut, leur écart et la médiane (d'après le constat) ;
- la **courbe** de l'ensemble depuis 2009 : élèves, classes ou élèves par classe, à choisir d'un clic (avec la moyenne du département en pointillés pour les élèves par classe).

### Les écoles fermées et ouvertes {#fermetures}

Le chiffre **Écoles** dit combien d'écoles ont fermé ou ouvert sur la période, et **Voir lesquelles** en donne la liste. Le compte se fait **école par école**, d'après les effectifs publiés : une école est fermée à la première rentrée où elle n'apparaît plus, ouverte à la première où elle apparaît. Le nom de l'école fermée, sa commune et sa nature viennent du jeu des établissements fermés du ministère.

Beaucoup de fermetures sont des **regroupements** administratifs : une maternelle et une élémentaire qui deviennent une école primaire, par exemple. Quand une autre école de la même commune reprend au moins la moitié des élèves de l'école disparue, la même rentrée, la liste l'indique, avec le nom de l'école qui les a repris. De même, une ouverture dont les élèves viennent pour moitié au moins d'une école de la commune est marquée **scission**.

Les écoles fermées depuis comptent dans les totaux d'une rentrée passée et dans les courbes : sans elles, le passé paraîtrait plus petit qu'il n'était. Elles restent aussi dans le tableau des écoles pour une rentrée de référence où elles existaient encore.

> 💡 Les écoles privées **hors contrat** ne figurent pas dans les effectifs publiés par le ministère : elles ne comptent dans aucun chiffre de la page, ni comme ouvertures.

## Les courbes en plein écran {#courbes}

Le bouton **Courbes**, en haut de la page (ou **Plein écran** sur la courbe), ouvre les courbes sur tout l'écran. Elles portent sur les écoles de la page, filtres compris.

![Les courbes en plein écran](captures/carte-scolaire-courbes.png)

- **Mesures** : élèves, classes, élèves par classe, ou un niveau (maternelle, élémentaire, CP à CM2, ULIS). Cochez-en jusqu'à six : elles se superposent, chacune avec son dessin de trait (plein, tirets, points…). La première fixe l'axe de gauche ; une mesure d'une autre unité (des élèves par classe à côté d'élèves, par exemple) passe sur l'axe de droite.
- **Comparer** : l'ensemble, ou jusqu'à dix circonscriptions, communes ou écoles. Les plus grandes circonscriptions et communes sont proposées d'emblée ; ajoutez ou retirez les autres d'un clic (le champ « Ajouter… » cherche par nom, commune ou UAI). Chaque territoire garde sa couleur tant qu'il reste affiché : la couleur dit le territoire, le trait dit la mesure.
- **Depuis** : 2009, les 10 ou les 5 dernières années. Pour un intervalle plus fin, faites glisser les **ronds** sous l'axe des années (voir [le zoom](#zoom)).
- **Projection** et **Fourchette** : la suite en pointillés jusqu'à la rentrée projetée (onglet Projections), avec les mesures simulées, et la bande de la fourchette.
- **Base 100** : chaque courbe vaut 100 à sa première rentrée, sur un seul axe ; on compare alors des évolutions (une commune qui perd 20 % de ses élèves, des CP qui baissent plus vite que l'ensemble), et non des tailles.
- **Superposer** : les naissances, les logements autorisés et les logements commencés des mêmes communes, un ou plusieurs à la fois, en pointillés sur chaque territoire (voir ci-dessous).

**La légende**, sous le graphique, sert aussi à trier : un clic sur un territoire, une mesure ou un contexte le masque (le graphique se recalcule), un second clic l'affiche à nouveau ; le survol le met en avant en estompant le reste. Avec beaucoup de couches, les points et la bande de la fourchette s'effacent pour garder la lecture claire ; la bulle les donne toujours.

Survolez la courbe (ou, au clavier, utilisez les flèches gauche et droite) : une bulle donne, pour la rentrée visée, la valeur de chaque couche, rangée par territoire. **Voir le tableau** donne tous les chiffres. Échap ou la croix referme la vue ; vos choix sont retenus sur votre poste.

## Les collèges {#colleges}

L'onglet **Collèges** donne les collèges du département depuis la rentrée 2019 (effectifs publiés par le ministère, SEGPA et ULIS comprises), et leur projection jusqu'à la rentrée choisie dans l'onglet Projections.

![Les collèges](captures/carte-scolaire-colleges.png)

- Les **6e** d'un collège public viennent des **CM2 des communes de son secteur** l'année d'avant (connus, ou projetés école par école), pondérés par la part de chaque commune qui va dans ce collège, d'après les secteurs importés sur la carte. Le tout est multiplié par le **taux d'arrivée** du collège : ses 6e réelles divisées par les CM2 attendus, sur ses trois dernières rentrées ; il tient compte des élèves qui partent vers le privé ou hors du département.
- Les **5e, 4e et 3e** glissent d'une année à l'autre avec les taux de passage du collège.
- Un collège sans secteur connu (un collège privé, ou tant que les secteurs ne sont pas importés) garde la moyenne de ses trois dernières 6e.
- La **justesse** est vérifiée comme pour les écoles : la dernière rentrée publiée, projetée à partir de la précédente et comparée au réel.

Un clic sur un collège ouvre son détail : ses niveaux année par année, sa courbe, **d'où viennent ses 6e** (les CM2 attendus de chaque commune du secteur) et les taux appliqués.

![Le détail d'un collège](captures/carte-scolaire-college.png)

### Les 6e d'après Secto {#secto}

Les parts de commune donnent une bonne idée des 6e à venir ; **Secto** fait mieux : il affecte chaque élève de CM2 à son collège de secteur d'après son adresse. Le bouton **Importer Secto** de l'onglet Collèges lit un ou plusieurs classeurs Secto, une fois l'affectation faite :

- un **fichier de bassin** (une feuille par école) ou **départemental** (sa feuille CM2 ; les feuilles CM1, CE2 et les copies « -28 » sont écartées) ;
- l'outil compte les élèves affectés à chaque collège, et rapproche chaque libellé de Secto d'un collège publié, par son nom et sa commune ; un libellé qui ne se rapproche pas (un collège en projet, par exemple) se choisit à la main, sinon il n'est pas compté ;
- vous indiquez la **rentrée des 6e** (celle qui suit l'année des CM2).

![L'import d'un fichier Secto](captures/carte-scolaire-secto.png)

Pour cette rentrée, les 6e d'un collège couvert par Secto deviennent ses **élèves affectés × son taux d'arrivée** (à défaut de secteur connu, le taux moyen des collèges) ; les autres collèges gardent les parts de commune. Le détail d'un collège le dit. **Seuls les nombres d'élèves par collège sont enregistrés** (table AffectationsSecto, créée par « Mettre à jour le document ») : ni nom, ni INE, ni adresse ne quittent le classeur. Importez tous les fichiers de bassin qui touchent un collège : sinon, il serait sous-estimé. Réimporter un fichier du même nom remplace le précédent.

Dans les **courbes en plein écran**, **Établissements : Collèges** compare l'ensemble des collèges, des communes ou des collèges choisis (élèves, 6e à 3e, SEGPA, ULIS).

## La sectorisation des rues {#sectorisation}

Le Conseil départemental fixe le collège de secteur **rue par rue** et l'envoie dans un classeur Excel : une ligne par rue ou portion de rue (numéros de début et de fin, pairs, impairs ou les deux), avec l'école de secteur et le collège de chaque rentrée. L'onglet **Sectorisation** l'enregistre dans le document, pour que la sectorisation se consulte et se tienne sans passer par Excel.

**Importer le fichier du Département** ouvre une fenêtre :

- chaque **colonne de collège** du fichier (par exemple « collège de secteur rentrée 2026 » et « NOUVELLE SECTORISATION 2027 ») est une **rentrée** ; l'année est lue dans l'en-tête, vous la corrigez si besoin, ou décochez une colonne pour ne pas l'importer ;
- l'outil signale les lignes **sans collège** (ignorées) et les lignes **sans commune** (rattachées à la commune des lignes voisines) ;
- chaque libellé de collège est **rapproché d'un collège publié**, pour que les projections et la carte le reconnaissent ; un collège en projet peut rester sans correspondance ;
- l'enregistrement remplace, pour chaque rentrée, **les communes du fichier** ; les autres communes ne bougent pas. Un fichier par commune, ou un seul pour le département : les deux marchent.

![L'import du fichier du Département](captures/carte-scolaire-sectorisation-import.png)

L'onglet montre ensuite, pour la rentrée choisie :

- **Quel collège pour cette adresse ?** : tapez une adresse (« 12 bis rue de la Gare », les abréviations comme « av » ou « bd » sont comprises) ; la commune est facultative si la voie n'existe que dans une commune. La réponse est **verte** quand le collège est sûr, **jaune** quand il faut vérifier : voie rapprochée d'une orthographe voisine, ou plusieurs collèges selon le numéro ;
- **Ce qui change** depuis la rentrée précédente : les voies qui changent de collège ;
- **Toutes les rues**, à filtrer par commune, par collège ou par nom de voie. Un astérisque marque un collège qui n'a pas été rapproché d'un collège publié.

![L'onglet Sectorisation](captures/carte-scolaire-sectorisation.png)

**Exporter pour Secto** donne la feuille **Base** de l'outil Excel Secto (établissement, commune, code postal, adresse), prête à coller : une voie qui va entièrement au même collège tient en une ligne, sinon une ligne par portion, comme « RUE DU LAVOIR (du 21 au 999 PI) ».

Seule la sectorisation est enregistrée (table SectoRues, créée par « Mettre à jour le document ») : aucune donnée d'élève.

### Affecter les élèves {#affecter}

**Affecter les élèves** fait, dans l'outil, ce que fait Secto dans Excel : chaque élève de **CM2**, **CM1** ou **CE2** est placé dans son collège de secteur d'après son adresse. Choisissez l'**extraction des élèves d'ONDE**, avec les adresses des responsables (.xlsx ou .csv, telle quelle), et la **rentrée en 6e des CM2** (les CM1 la suivante, les CE2 encore après).

- Les colonnes sont reconnues par leur en-tête, comme dans Secto : INE, nom, prénom, date de naissance, niveau, « Ligne 2 » à « Ligne 5 », code postal, « Commune responsable », niveau de responsabilité.
- Un élève a une ligne par responsable : seules comptent les adresses des **représentants légaux**. Deux adresses identiques n'en font qu'une ; s'il en reste plusieurs, celle qu'on trouve dans la sectorisation l'emporte, puis la seule d'Eure-et-Loir.
- L'adresse se lit en « Ligne 4 », ou en lignes 2, 3, 5 quand la ligne 4 n'est qu'un complément (« Appt 12 ») ou un numéro seul.
- Un élève d'une commune **sans sectorisation des rues** est placé par sa commune quand elle n'a qu'un collège (secteurs de la carte) ; sinon il est « hors sectorisation » et le collège concerné est dit **incomplet**, non coché.

![Affecter les élèves](captures/carte-scolaire-affecter.png)

Les **cas douteux** se tranchent d'un choix, adresse par adresse : plusieurs collèges selon le numéro, voie absente de la sectorisation, élève à plusieurs adresses qui mènent à des collèges différents. Pour une voie mal écrite, choisissez **la bonne voie** : la correction est partagée avec l'équipe et resservira (table SectoCorrections, sans numéro). Un collège choisi pour **une adresse précise** reste sur ce poste. Le choix pour un élève à plusieurs adresses ne vaut que pour cet import. Un cas laissé de côté n'est pas compté.

**Enregistrer** met le nombre d'élèves de chaque collège coché, par rentrée, dans la table AffectationsSecto : l'onglet **Collèges** s'en sert pour les 6e, comme pour un fichier Secto (voir [Les 6e d'après Secto](#secto)). Pour ces collèges et ces rentrées, il remplace ce qui était déjà enregistré, pour ne pas compter deux fois les mêmes élèves. **Le fichier n'est envoyé nulle part** : ni nom, ni INE, ni adresse ne sont enregistrés.

## Les fiches en PDF {#fiches}

Le bouton **Fiches**, en haut de la page, prépare une fiche d'une page ou deux, à télécharger en PDF :

- **Département** : les chiffres clés, la courbe des élèves depuis 2009 prolongée par la projection, une ligne par circonscription, et les collèges ;
- **Circonscription** : les mêmes chiffres, et une ligne par école (élèves, évolution sur trois ans, projection, classes, élèves par classe, seuil) ;
- **École** : ses chiffres, sa projection et la prévision du directeur, sa situation face aux seuils, sa courbe et ses effectifs par niveau. Le bouton **Fiche PDF** du détail d'une école (onglet Projections) l'ouvre directement.

![La fiche d'une école](captures/carte-scolaire-fiche.png)

La fiche ne dépend pas des filtres de la page ; elle reprend la rentrée projetée, la fourchette, la correction du biais et les mesures simulées de l'onglet Projections. Elle est toujours en clair, à la largeur d'une page A4. Le PDF contient du vrai texte (il se cherche et se copie) ; les courbes y sont des images nettes.

La **mention de diffusion** (« Document de travail — diffusion restreinte » par défaut) figure en tête de chaque fiche ; elle se règle dans les [réglages](#reglages), et disparaît si on la laisse vide.

## Présenter {#presenter}

Le bouton **Présenter**, en haut de la page, montre la carte scolaire en grand, une vue à la fois, pour une réunion ou un écran partagé : le titre, les chiffres clés, les élèves dans le temps, les classes du premier degré, les circonscriptions, les écoles à un seuil et, pour le département entier, les collèges.

![Le mode présentation](captures/carte-scolaire-presentation.png)

- **Passer d'une vue à l'autre** : les flèches du clavier (ou Page suivante, Espace), les boutons **Précédente** et **Suivante**, les points sous la vue ; sur une tablette, en glissant du doigt.
- **Plein écran** : tout l'écran est pris par la vue ; Échap en sort, puis quitte la présentation.
- La présentation porte sur l'ensemble filtré (une circonscription, par exemple) et reprend les réglages de l'onglet Projections (rentrée projetée, mesures simulées).

**Emporter pour présenter** enregistre un fichier HTML qui contient la présentation entière : les mêmes vues, les mêmes courbes, la police Marianne et la mention de diffusion. Il s'ouvre d'un double clic dans n'importe quel navigateur, **sans réseau ni connexion à Grist** : on peut le copier sur l'ordinateur d'une salle de réunion ou l'envoyer par messagerie. Il ne contient que des chiffres agrégés et des noms d'écoles. La touche F y bascule en plein écran.

## Les classes du premier degré {#classes}

Le bloc **Classes du premier degré** compte les classes de maternelle et d'élémentaire, sans les dispositifs ULIS ou UEMA : c'est l'ordre de grandeur des postes d'enseignant devant élèves (ETP), donc de l'**enveloppe** nécessaire. Il porte sur l'ensemble filtré (le département sans filtre).

![Les classes du premier degré](captures/carte-scolaire-classes.png)

- **Rentrée** de référence : les classes, et leur écart sur la période ;
- **Dernière rentrée connue** : celle du constat le plus récent, quand il est plus récent que la rentrée de référence ;
- **Projection** : les classes de la rentrée projetée (onglet Projections, **Projeter jusqu'à**) et les élèves par classe qui en résultent ;
- la **courbe** : les classes depuis 2009 (données publiées), puis la dernière rentrée connue et la projection, en pointillés.

La projection se règle **en direct** :

- **Mesures simulées** : chaque ouverture ou fermeture de classe simulée dans une école (boutons − et + de la colonne **Classes** de l'onglet Projections, ou du détail d'une école) s'y ajoute aussitôt. **Voir les mesures** ouvre l'onglet Projections sur les seules écoles concernées.
- **Ajustement global** : un curseur pour les classes non encore affectées à une école (réserve, moyens à répartir…), de −30 à +30.
- **Suivre les seuils** (dès que des [seuils](#reglages) sont saisis) : une ouverture pour chaque école au-delà du seuil d'ouverture (ou dont la [structure](#structures) l'exige), une fermeture pour chaque école en deçà du seuil de fermeture, sauf si la fermeture est « à revoir » ; les mesures déjà simulées ne sont pas touchées. Recliquez pour les écoles qui restent au-delà d'un seuil après une première mesure.
- **Tout annuler** remet les mesures et l'ajustement à zéro.

Les mesures sont retenues sur votre poste ; une [photo](#photos) les garde aussi, pour les retrouver ou les partager avec l'équipe.

Dans l'onglet Projections, un **bandeau collé au bas de l'écran** redit ce total pendant qu'on fait défiler le tableau : les classes de la rentrée projetée (≈ les postes devant élèves), l'écart avec la dernière rentrée connue, le solde des mesures (ouvertures, fermetures, ajustement) et les élèves par classe qui en résultent. Il porte sur toutes les écoles filtrées, même quand **Afficher seulement** en masque une partie.

> 💡 **Élèves par classe (E/D)** : élèves par division, comme le fait la DEPP : sans les élèves d'ULIS, d'UEEA ou d'UEMA, et sans ces dispositifs dans les classes (le ministère et le constat comptent chaque regroupement ULIS comme une classe). Les données publiées ne disant pas combien de regroupements a une école, on en compte un dès qu'elle a des élèves d'ULIS ; le constat, lui, le précise. Pour plusieurs écoles, c'est le total de leurs élèves divisé par le total de leurs classes.

## Les écoles {#ecoles}

L'onglet **Écoles** donne une ligne par école : ses marques (rep, ter, RPI…), sa commune, sa circonscription, ses élèves, son évolution en pourcentage et en élèves, ses classes, ses élèves par classe et leur écart. Un clic sur un **en-tête de colonne** trie le tableau ; un second clic inverse l'ordre. Un clic sur le **nom** d'une école ouvre son histoire depuis 2009 ([l'école dans le temps](aide:annuaire#dans-le-temps)) ; le lien **fiche** ouvre sa fiche de l'annuaire.

## Les RPI {#rpi}

L'onglet **RPI** donne une ligne par regroupement pédagogique intercommunal, d'après le dernier constat importé : les écoles qui le composent, et leurs effectifs additionnés, niveau par niveau, avec les classes et les élèves par classe. C'est le tableau à remplir pour l'enquête CUE.

**Copier le tableau** copie l'onglet affiché, tel qu'il est filtré et trié : collez-le dans un tableur.

### Superposer les naissances ou les logements neufs {#superposer}

**Superposer** pose sur chaque territoire, dans sa couleur et en **pointillés** (un dessin de points propre à chacune), une ou plusieurs courbes de contexte pour **les mêmes communes** :

- **Naissances** : les naissances domiciliées (Insee), **décalées de l'âge d'entrée**. Pour les écoles, un enfant né en 2023 entre en petite section à la rentrée 2026 : la courbe des naissances est donc posée trois ans plus loin. Pour les collèges, onze ans plus loin (l'entrée en 6e). On voit d'un coup d'œil si les effectifs suivent les naissances, ou s'en écartent (une école qui attire, un quartier qui vieillit).
- **Logements autorisés** (permis délivrés) et **logements commencés** (mis en chantier) : les logements neufs de la base Sitadel (voir [les logements neufs](#logements)), à leur année civile. Une poussée de constructions se lit ensuite, souvent un ou deux ans plus tard, dans les effectifs.

Élèves, naissances et logements ne se comptent pas à la même échelle : chaque courbe de contexte **part du même point** que la première couche affichée de son territoire, à leur première rentrée commune, puis suit ses propres variations. Ce qui compte, c'est l'écart qui se creuse ensuite. Avec **Base 100**, tout se lit en évolution. La bulle et **Voir le tableau** donnent les vrais nombres (naissances de telle année, logements de telle année).

Pour une courbe de collèges, les communes sont celles de son secteur, chacune pour la part de ses élèves qui va au collège ; pour l'ensemble du département non filtré, toutes les communes d'Eure-et-Loir.

![Les naissances superposées aux élèves de trois communes](captures/carte-scolaire-superposition.png)

### Zoomer sur des années {#zoom}

Sous l'axe des années de chaque courbe (projections, détail d'une école, collèges, courbes en plein écran), un trait porte **deux ronds** : la première et la dernière rentrée affichées. **Faites-les glisser** pour resserrer la courbe sur les années qui vous intéressent ; l'échelle des élèves s'ajuste aux seules années visibles.

![Une courbe resserrée sur les dernières rentrées](captures/carte-scolaire-zoom.png)

- Quand l'intervalle ne va pas jusqu'au bout, la **rentrée suivante** est écrite juste au-delà du trait (« ‹ 2016 », « 2028 › »), sans sa valeur : cliquez-la, ou glissez le rond vers elle, pour élargir d'une année.
- Au clavier : Tab jusqu'à un rond, puis les flèches (une année), Page précédente ou suivante (cinq années), Début et Fin (le bout).
- **Tout afficher** remet toutes les années. Trois rentrées au moins restent toujours affichées.
- Le zoom est retenu sur votre poste et vaut pour toutes les courbes de la même sorte (les projections et le détail des écoles, par exemple). Une borne laissée au bout suit l'horizon : projeter une année plus loin l'ajoute à la courbe. Les fiches PDF et la présentation reprennent l'intervalle choisi.

## Les projections {#projections}

L'onglet **Projections** prolonge les écoles filtrées jusqu'à l'une des trois rentrées suivantes (**Projeter jusqu'à**). Une projection est un **calcul**, pas une prévision : elle reconduit ce qui s'est passé ces trois dernières années.

![Les projections](captures/carte-scolaire-projections.png)

- Les **chiffres** : les élèves projetés de l'ensemble et leur écart avec la dernière rentrée connue ; la **justesse du calcul** (voir ci-dessous) ; le nombre d'écoles projetées, ou celles qui sont à un seuil.
- La **courbe** des élèves de l'ensemble : les rentrées publiées depuis 2009, la dernière rentrée connue, puis la projection en pointillés, avec la fourchette en bande claire. Le détail d'une école a la même courbe, pour elle seule.
- Le **tableau** : pour chaque école, sa dernière rentrée connue, la projection, l'écart, ses classes (sans les dispositifs ULIS ou UEMA) et ses élèves par classe **à classes constantes**. Les écoles qui baissent le plus viennent en premier.
- **Fourchette** : affiche autour de chaque projection la marge propre de l'école (son erreur passée, voir [la justesse du calcul](#justesse)), par rentrée projetée.
- **Corriger du biais passé** : si les projections des rentrées passées prévoyaient en moyenne trop (ou pas assez) d'élèves, la projection est corrigée d'autant.
- **RPI comme un tout** : les écoles d'un même RPI (d'après le dernier constat) sont additionnées sur une seule ligne, classes comprises, et jugées ensemble face aux seuils (ceux des écoles primaires). Un clic sur le RPI montre ses niveaux additionnés et la liste de ses écoles.
- La colonne **Classes** porte les boutons − et + : chaque clic simule une fermeture ou une ouverture de classe, et recalcule les élèves par classe (« au lieu de… »), le seuil et le total des [classes du premier degré](#classes).
- **Afficher seulement** : les écoles à un seuil (au-delà d'un seuil ou proches de l'un d'eux), les mesures simulées, les écarts avec les prévisions ; à combiner.

Ces choix sont retenus sur votre poste avec le reste de la page.

### Les prévisions des directeurs {#previsions}

**Importer des prévisions** lit l'**extraction d'ONDE** ou le tableau Excel des prévisions des directeurs, tel que vous l'avez reçu ou consolidé : il n'a pas besoin d'un format précis.

- **L'extraction d'ONDE** (« Consultation des prévisions au niveau départemental pour l'année suivante », fichier .csv) se choisit telle quelle, sans l'ouvrir ni la retoucher. Pour chaque école, la ligne « Hors ULIS » donne les niveaux, la ligne « ULIS » l'effectif de l'ULIS (tous niveaux additionnés), et la ligne « Total » les dispositifs (UEMA, UEEA…) et le total. La rentrée est l'année qui suit la période de traitement. Le bilan dit combien d'écoles ont été validées par le directeur, l'IEN et le DASEN ; les écoles sans aucune saisie sont citées et laissées de côté, et des élèves de maternelle inscrits sur la ligne ULIS sont signalés (une erreur de saisie probable, à vérifier dans ONDE).

- Les **colonnes** sont reconnues par leur intitulé, même rédigé librement : « CP », « Prév. CP 2027 », « Nombre de classes », « Effectif total »… Si le tableau donne à la fois le constat de l'année et la prévision (par exemple sous deux intitulés fusionnés « Constat 2026 » et « Prévisions 2027 »), ce sont les colonnes de **prévision** qui sont retenues.
- Les **écoles** sont reconnues par leur **UAI** ; à défaut, par leur **nom et leur commune**. Une ligne qui ne correspond à aucune école est signalée et laissée de côté : ajoutez son UAI au tableau pour la reprendre.
- Toutes les **feuilles** du fichier sont lues (un onglet par circonscription, par exemple). La **rentrée** est lue dans le titre ou les intitulés ; vérifiez-la avant d'importer.
- Rien n'est enregistré avant votre confirmation. Les prévisions déjà enregistrées pour les **mêmes écoles** et la même rentrée sont remplacées ; celles des autres écoles sont gardées.

Une fois importées, et dès que vous projetez jusqu'à cette rentrée :

- la colonne **Prévision** donne le total prévu par le directeur, et l'écart de la projection ; un **écart notable** est mis en avant (icône d'alerte et liseré) ;
- le chiffre clé des élèves projetés rappelle le total des prévisions et le nombre d'écarts notables ; **Afficher seulement les écarts avec les prévisions** ne garde que ceux-là ;
- le détail d'une école rappelle ses prévisions, celle de la rentrée projetée comme celles des années passées.

Quand une rentrée prévue est ensuite **connue** (par les données publiées ou le constat), le bandeau **Prévisions face au constat** dit l'écart moyen entre prévisions et réalité, et celui de la projection pour comparer ; **Voir le détail** les donne école par école, les plus grands écarts d'abord.

> 💡 Ce qui fait un « écart notable » se règle dans les [réglages](#reglages) : par défaut, au moins 5 élèves **et** au moins 5 % de l'effectif, pour ne pas alerter sur trois élèves dans une grande école.

### La liste des mesures {#liste-mesures}

Le bouton **Liste des mesures** de l'onglet Projections présente les mesures simulées comme un document de séance (CTSD, CDEN) : une ligne par école, regroupées par circonscription, avec ce qui justifie la mesure :

- la mesure (ouverture, fermeture), les élèves projetés, les classes et les élèves par classe **avant → après** ;
- le seuil, la [fragilité](#fragiles) et la prévision du directeur ;
- la [structure des classes](#structures) après la mesure.

En tête, le bilan : ouvertures, fermetures, ajustement global et solde. **Ajouter les écoles à un seuil sans mesure** les fait figurer « pour mémoire ». La liste porte sur les écoles filtrées.

![La liste des mesures](captures/carte-scolaire-liste-mesures.png)

Trois façons de la sortir de l'outil : **Excel** (un classeur avec la liste et une feuille « Bilan »), **Copier** (pour la coller dans un tableur ou un document), **PDF** (page A4, en clair, avec la mention de diffusion).

### Les scénarios {#scenarios}

Vos mesures simulées restent sur votre poste tant que vous les essayez. Le bouton **Scénarios** les **nomme et les partage** avec l'équipe (« Hypothèse basse », « Proposition au DASEN »…) :

- **Enregistrer mes mesures comme scénario**, avec un commentaire facultatif ;
- **Charger** un scénario : ses mesures remplacent les vôtres, que vous pouvez ensuite modifier ;
- **Mettre à jour avec mes mesures** : le scénario prend vos mesures du moment (après confirmation) ;
- **Comparer** : vos mesures et jusqu'à trois scénarios cochés, côte à côte. Le bilan de chacun (ouvertures, fermetures, solde, classes, élèves par classe, écoles encore à un seuil), puis les seules écoles où ils diffèrent.

![La comparaison des scénarios](captures/carte-scolaire-scenarios.png)

Un scénario ne garde que les mesures, pour une rentrée : comparé ou chargé, il est recalculé sur la projection du jour (derniers constats et prévisions compris). Pour figer aussi la projection, prenez une [photo](#photos). La table des scénarios se crée avec « Mettre à jour le document » (Paramètres).

### Les photos {#photos}

Une projection change dès qu'arrivent un constat ou des prévisions. Le bouton **Photos** permet de **figer** celle du moment : toutes les écoles (pas seulement celles des filtres), pour la rentrée projetée, avec la correction du biais si elle est active. Donnez-lui un nom parlant (« Avant le comité technique »).

Une photo garde aussi les **mesures simulées** et l'ajustement global : **Reprendre ses mesures** les rétablit. Le menu **Comparer à une photo** ajoute au tableau la colonne **Photo** : ce que la photo retenait, et l'écart de la projection du jour. Les photos sont communes à toute l'équipe ; on les supprime depuis le même tiroir.

![Les prévisions et la photo comparée](captures/carte-scolaire-previsions.png)

### Les seuils d'ouverture et de fermeture {#seuils}

Une fois les seuils saisis dans les [réglages](#reglages), la colonne **Seuil** signale chaque école projetée :

- **Ouverture** : ses élèves par classe dépassent le seuil d'ouverture ; **Fermeture** : ils sont en deçà du seuil de fermeture ;
- **Ouverture à 3**, **Fermeture à 2** : l'école n'a pas franchi le seuil, mais elle en est proche (à moins de la marge de vigilance) ; le chiffre dit combien d'élèves de plus (ou de moins) la feraient basculer.

Le survol du badge donne le détail. Le chiffre clé **À un seuil** compte ces écoles. Dans le détail d'une école, la **simulation** d'une classe de plus ou de moins redit aussitôt où elle en serait face à ses seuils.

### Les écoles fragiles {#fragiles}

Une école rurale éloignée, en territoire éducatif rural ou au public défavorisé mérite plus de tolérance avant une fermeture. L'outil repère ces **critères de fragilité** :

- **REP+**, **REP** (éducation prioritaire) ;
- **Rural éloigné**, **Rural** (colonnes U/R et Rural éloigné du constat) ;
- **TER** : territoire éducatif rural ;
- **IPS faible** : un indice de position sociale sous le seuil réglé (90 par défaut).

Le constat importé fait foi ; à défaut, l'IPS et les territoires éducatifs ruraux viennent des données publiées (data.education.gouv.fr). Sous le nom d'une école fragile, une étiquette mauve donne ses critères et la tolérance appliquée (« Rural éloigné, TER · −2 ») ; **Afficher seulement les écoles fragiles** ne garde qu'elles.

Chaque critère apporte une **tolérance**, en élèves par classe : les seuils de l'école sont abaissés d'autant (le seuil d'ouverture aussi, si on le choisit). Les tolérances s'additionnent, jusqu'à un plafond. Par défaut : rural éloigné 1, rural 0,5, TER 1, IPS faible 1, plafond 2 ; REP et REP+ à 0, puisqu'ils ont déjà leurs propres seuils. Tout se règle dans les [réglages](#reglages). Le badge du seuil le dit au survol (« seuil abaissé de 19 à 17 pour une école fragile »), comme le détail de l'école et sa fiche.

### La structure des classes {#structures}

La moyenne d'élèves par classe ne suffit pas : une école de 3 PS, 20 MS, 15 GS… et 2 CM2 a une moyenne basse, mais on ne fait pas une classe « PS-CM2 ». Pour chaque école projetée, l'outil cherche donc une **répartition réaliste** des élèves dans ses classes :

- une classe réunit des **niveaux voisins** (PS-MS, CE2-CM1-CM2…), 3 au plus par défaut ; davantage seulement quand le nombre de classes l'impose (une classe unique réunit tous ses niveaux) ;
- un niveau peut se partager entre deux classes (une partie des CE1 en CP-CE1, l'autre en CE1-CE2) ;
- une classe ne dépasse pas l'**effectif maximal** : 28 élèves, 25 pour un cours à trois niveaux ou plus ;
- en éducation prioritaire, la GS, le CP et le CE1 sont **dédoublés** (classes d'un seul niveau, 12 élèves au plus), si on le garde ;
- parmi les répartitions possibles, la plus équilibrée, avec le moins de cours multiples (une classe à cheval sur la maternelle et l'élémentaire compte double).

Ce que cela change dans la colonne **Seuil** :

- **Fermeture à revoir** : la moyenne est sous le seuil de fermeture, mais aucune répartition en une classe de moins ne respecte ces règles ; **Suivre les seuils** ne la propose pas ;
- **Ouverture (structure)** : la moyenne reste sous le seuil d'ouverture, mais les classes actuelles ne suffisent pas à répartir les niveaux.

Le détail d'une école montre la répartition proposée (avec la mesure simulée), puis avec une classe de moins et une de plus, et le nombre de classes que demandent les règles. Une classe presque pleine est en orangé ; le survol d'une classe donne ses élèves niveau par niveau.

![La structure des classes d'une école](captures/carte-scolaire-structure.png)

> 💡 Les règles (niveaux par classe, effectifs maximaux, dédoublement) se changent dans les [réglages](#reglages). La répartition part des élèves projetés ; quand la maternelle n'est connue qu'en total (sans constat), elle est répartie à parts égales et la structure est à lire avec prudence.

### Le détail d'une école {#projection-ecole}

Un clic sur le nom d'une école ouvre sa projection **niveau par niveau**, de la dernière rentrée connue à la rentrée choisie, avec :

- **Simuler une classe de plus ou de moins** : les boutons − et + recalculent les élèves par classe et la situation face aux seuils ; c'est la même mesure que dans le tableau, reprise dans le total des classes du premier degré ;
- **Structure des classes** : la répartition proposée des élèves dans les classes (voir [la structure des classes](#structures)) ;
- **D'où viennent les CP** : un camembert des grandes sections qui arrivent au CP, celles de l'école et celles des maternelles qui l'alimentent ;
- **Les taux appliqués** : chaque passage d'un niveau au suivant, sa valeur, et d'où il vient (l'école elle-même, le département, ou 1 par défaut).

![Le détail d'une projection](captures/carte-scolaire-projection-ecole.png)

### La justesse du calcul {#justesse}

Pour savoir ce que vaut le calcul, il est **rejoué sur le passé** : l'outil se place à la rentrée précédente, ne garde que les données connues à ce moment-là, projette la rentrée suivante, et compare le résultat aux effectifs réellement constatés. Ce n'est pas la comparaison avec les prévisions des directeurs (elle a son propre bandeau, une fois les prévisions importées).

- **± N élèves par école** : l'écart moyen entre l'effectif projeté et l'effectif réel d'une école. Les écarts des écoles ne se compensent pas : c'est la précision à attendre pour une école prise seule.
- **Sur le total** : l'écart du total projeté avec le total réel, en pourcentage. Là, les écarts se compensent : le total est bien plus juste que chaque école. « 1,6 % trop bas » veut dire que le calcul prévoyait 1,6 % d'élèves de moins qu'il n'y en a eu.

Le calcul est rejoué sur les **cinq** dernières rentrées connues. Chaque école a ainsi **sa propre marge** (la fourchette du tableau et des courbes) : son écart moyen passé, tempéré par l'écart habituel d'une école de sa taille tant qu'elle a peu de rentrées vérifiées (avec deux rentrées, moitié-moitié ; avec cinq, surtout l'école). Le détail d'une école donne ses écarts rentrée par rentrée et la marge retenue, et prévient si la projection s'est toujours trompée dans le même sens (« toujours en dessous du réel »).

### Les naissances {#naissances}

Les enfants qui entrent en petite section à la rentrée 2027 sont nés en 2024. La PS projetée d'une école suit donc les **naissances domiciliées de sa commune** (Insee, au domicile de la mère) : si la commune a eu 10 % de naissances de moins en 2024 qu'en 2023, la PS de 2027 est 10 % plus petite que celle de 2026. Pour une petite commune, quelques naissances font de grands écarts : son rapport est tempéré par celui du département, d'autant plus qu'elle a peu de naissances (et tenu entre 0,6 et 1,6). La TPS suit de même les naissances de deux ans plus tôt.

Les naissances sont lues par votre navigateur auprès de l'Insee (API Melodi, données ouvertes, sans compte), une fois par mois ; **Méthode et paramètres** dit d'où elles viennent, les années couvertes, et permet de les **actualiser**. Si le site de l'Insee n'est pas joignable depuis votre réseau, téléchargez sur insee.fr le fichier des naissances par commune (.csv ou .xlsx) et **importez-le** au même endroit : il sert alors à toute l'équipe (table Naissances, créée par « Mettre à jour le document »).

![Les naissances dans « Méthode et paramètres »](captures/carte-scolaire-naissances.png)

Le détail d'une école montre, rentrée par rentrée, le rapport appliqué à sa PS et les naissances dont il vient. Quand les naissances d'une année ne sont pas encore publiées (la projection à trois ans, par exemple), la tendance de l'école prend le relais. La [justesse du calcul](#justesse) tient compte des naissances : elle est rejouée avec les naissances connues à l'époque.

### Les logements neufs {#logements}

Les logements **autorisés** (permis de construire délivrés) et **commencés** (mis en chantier), commune par commune depuis 2002, viennent de **Sitadel**, la base du service statistique du ministère de la Transition écologique (SDES) — et non de l'Insee. Ils sont lus par votre navigateur sur la plateforme ouverte **DiDo** du SDES, une fois par mois, et gardés sur votre poste. Les mises en chantier de l'année la plus récente ne sont pas encore connues : elles manquent plutôt que de valoir zéro.

Ils ne changent pas la projection : ils servent à la [superposition des courbes](#superposer). **Méthode et paramètres** dit les années couvertes et permet de les **actualiser** ; si le site n'est pas joignable depuis votre réseau, le lien donné au même endroit télécharge le fichier des communes d'Eure-et-Loir, à **importer** ensuite (la copie reste sur votre poste).

### La méthode {#methode}

Le bouton **Méthode et paramètres** explique tout le calcul et donne les taux du département et le contrôle a posteriori. En bref :

1. Les élèves d'un niveau passent au suivant, multipliés par le **taux de passage** de l'école, calculé sur ses trois derniers passages additionnés. Un taux qui repose sur moins de 10 élèves est remplacé par celui du département.
2. Le **CP** vient des grandes sections de l'école et de celles des maternelles qui l'alimentent (colonne « ALIMENTE » du dernier constat importé).
3. La **TPS** et la **PS** suivent les **naissances de la commune** de l'école, trois ans plus tôt pour la PS (deux pour la TPS) : voir [les naissances](#naissances). Faute de naissances connues, elles prolongent la tendance de la maternelle de l'école sur trois ans (entre −15 % et +15 % par an).
4. Les ULIS, l'UEMA et les classes restent à leur niveau de la dernière rentrée.

> 💡 La maternelle n'est détaillée par niveau que dans les constats importés. Pour une école sans constat (une école privée, par exemple), son effectif de maternelle est réparti également entre PS, MS et GS : la projection est alors marquée « maternelle estimée ». Plus vous importerez de constats, plus les taux de la maternelle seront justes.

## Les mesures décidées {#mesures}

L'onglet **Mesures** garde les mesures telles qu'elles sont présentées puis votées, pour une rentrée : ajouts et retraits de postes, décharges de direction, exceptionnelles et complémentaires (TER). Elles sont rangées comme dans l'arrêté, en sept parties, avec le N° UAI, le libellé « COMMUNE - École … », le + ou le −, et l'observation (« 6e poste - école à 6 classes »), que l'outil propose et que vous pouvez réécrire.

![Les mesures décidées](captures/carte-scolaire-mesures.png)

- **Reprendre des mesures simulées** inscrit d'un geste vos ouvertures et fermetures de l'onglet Projections, ou celles d'un [scénario](#scenarios), avec le rang du poste et les classes après la mesure. Une école déjà inscrite pour la même phase est laissée telle quelle.
- **Ajouter une mesure** pour tout le reste (une décharge, une mesure décidée en séance) ; le crayon d'une ligne la modifie ou la supprime.
- Chaque mesure a sa **phase** : la carte scolaire de la rentrée suivante (phase 1, en février), les ajustements de printemps (phase 2, vers avril) ou les ajustements d'après la rentrée de septembre (phase 3). Les boutons du haut filtrent par phase.

### Les mesures conditionnelles {#conditionnelles}

Une mesure peut être **conditionnelle** : une ouverture conditionnelle **bloque un poste** pour des effectifs attendus mais incertains (de nouvelles familles annoncées par la mairie, par exemple), sans que la DPE y nomme encore d'enseignant. Elle sera **levée** (elle devient ferme) ou **annulée** quand les effectifs sont connus. Indiquez son seuil d'effectif (les élèves de l'école au constat) ou, si la condition est autre, écrivez-la en mots.

Les chiffres du haut comptent les **postes bloqués** par les conditionnelles en attente et, une fois des annulations faites, les **postes libérés**, disponibles pour d'autres ajustements.

Quand le constat de la rentrée est importé (onglet Écoles), un encart l'annonce : **Trancher les conditionnelles** compare l'effectif de chaque école au seuil et coche la décision qu'il propose (« 87 élèves au constat pour un seuil de 85 : la condition est remplie »). Rien n'est décidé seul : changez ce que vous voulez, puis enregistrez. « Plus tard » laisse une mesure en attente.

![Trancher les conditionnelles](captures/carte-scolaire-conditionnelles.png)

L'observation suit le sort de la mesure, comme dans l'arrêté : « 6e poste (ouverture conditionnelle Ph2) - école à 6 classes », ou « (ouverture conditionnelle Ph1 annulée) ». La case **Déjà inscrite à un arrêté** dit ce que l'arrêté de rentrée en fera : une mesure levée qui n'était pas encore arrêtée y entre en ajout, une mesure annulée qui l'était déjà y fait un retrait. Par défaut, une conditionnelle de phase 1 est cochée, une de phase 2 ne l'est pas.

La table des mesures se crée avec « Mettre à jour le document » (Paramètres).

## L'arrêté et les courriers aux maires {#arrete}

Le bouton **Arrêté et courriers** de l'onglet Mesures prépare, à partir des mesures décidées, l'arrêté que la division signe et les courriers aux maires. On choisit la **rentrée** et la **phase** : la carte scolaire (phase 1), les ajustements de juin (phase 2) ou le constat de rentrée.

![L'arrêté et les courriers aux maires](captures/carte-scolaire-arrete.png)

- **L'arrêté** se télécharge en classeur Excel, à la mise en page habituelle : la première page (les « Vu », « ARRÊTE »), puis l'article 1 et son tableau N° UAI · Commune - école · + · − · Observations, en sept parties séparées par une bande grise (ajouts et retraits en préélémentaire, puis en élémentaire, décharges de direction, exceptionnelles et complémentaires). Dans chaque partie, les écoles sont rangées par niveau (maternelle, élémentaire, primaire), puis par commune de A à Z, puis par nom. Le bloc-marque est celui du papier à en-tête.
- **Les conditionnelles** n'entrent à l'arrêté de leur phase qu'une fois inscrites (case « Déjà inscrite à un arrêté », voir [les conditionnelles](#conditionnelles)) ; au constat de rentrée, une conditionnelle levée s'ajoute, et une conditionnelle arrêtée puis annulée devient un retrait (« ph1 annulée »).
- **Les décharges de direction** suivent les ouvertures et les fermetures : quand une mesure fait passer l'école d'un palier à un autre (4 classes : un quart ; 6 : un tiers ; 9 : une demie ; 12 : décharge totale ; ULIS comprises), l'outil propose la ligne (« suite ouverture 6e poste - décharge à 0,33 ») et l'ajoute en un geste.
- **Les textes de l'arrêté** (les « Vu », l'article 2, la date de signature, la qualité et le nom du signataire) se règlent une fois dans l'onglet **Textes de l'arrêté** et sont repris d'une année sur l'autre. Pensez aux dates des avis du CSA-SD et du CDEN. Sans date de signature, la ligne « Fait à Chartres, le » reste en blanc pour la dater à la main.
- **Les courriers aux maires** : un courrier par commune, au maire, qui reprend les mesures de postes de toutes ses écoles (les décharges de direction n'y sont pas). **Préparer les courriers dans Rédiger** ouvre un document tout prêt : les écoles sont déjà choisies, et le champ « Mesures de carte scolaire » porte, dans chaque lettre, les mesures de la commune. On relit le texte une fois, puis **Publiposter** donne l'aperçu lettre par lettre, le Word, les PDF, les courriels et le registre.

![Les courriers aux maires, un par commune](captures/carte-scolaire-arrete-courriers.png)

Tant qu'une mesure n'est pas votée, l'outil le signale : l'arrêté qui sort est alors un projet, pour la séance.

## Réglages {#reglages}

Le bouton **Réglages** (l'icône à curseurs) ouvre les réglages de la page, communs à toute l'équipe ; seul l'administrateur de l'outil les modifie.

- **Seuils d'ouverture et de fermeture**, en élèves par classe (sans les élèves d'ULIS ni d'UEMA, sur les classes ordinaires) : une ligne par genre d'école (maternelle, élémentaire, primaire), et deux lignes facultatives pour les écoles **REP** et **REP+**, qui l'emportent sur le genre quand elles sont remplies (une valeur laissée vide reprend celle du genre). Laissez vide un seuil que vous n'appliquez pas ; les décimales sont permises (25,5). Le seuil de fermeture doit rester inférieur au seuil d'ouverture.
- **Mention de diffusion** : le texte porté en tête des fiches PDF et des présentations (vide : aucune) ; trois propositions d'un clic.
- **Prévisions des directeurs** : à partir de quel écart une prévision s'écarte notablement de la projection ou du constat (en élèves **et** en pourcentage de l'effectif ; 5 et 5 % par défaut).
- **Marge de vigilance** : en élèves par classe, l'écart sous lequel une école est dite « proche » d'un seuil (1 par défaut ; 0 pour ne signaler que les seuils franchis).
- **Écoles fragiles** : la tolérance de chaque critère, en élèves par classe, le seuil d'IPS faible, le plafond de la tolérance, et si elle abaisse aussi le seuil d'ouverture (voir [les écoles fragiles](#fragiles)).
- **Structure des classes** : les niveaux par classe au plus, les effectifs maximaux (un ou deux niveaux ; trois niveaux ou plus), le dédoublement en éducation prioritaire et son effectif (voir [la structure des classes](#structures)).
- **Taille minimale d'une école classée** parmi les 10 plus fortes hausses ou baisses (30 élèves par défaut).

![Les réglages de la carte scolaire](captures/carte-scolaire-reglages.png)

Depuis l'onglet Projections, le lien **Saisir les seuils** ouvre directement ces réglages tant qu'aucun seuil n'est saisi.

## D'où viennent les chiffres {#sources}

Les effectifs publiés par la DEPP (data.education.gouv.fr, « Effectifs d'élèves par niveau et nombre de classes par école », licence ouverte), relevés chaque année à la mi-septembre, de la rentrée 2009 à la dernière publiée, pour les écoles publiques et privées ; et les constats de rentrée importés dans l'annuaire, qui font foi pour leur rentrée. Les naissances domiciliées par commune viennent de l'Insee (état civil) ; les logements autorisés et commencés, de Sitadel (SDES, « Logements autorisés et commencés, séries annuelles communales », licence ouverte). Les données publiées ne détaillent pas la maternelle par niveau : ce détail vient du constat. Voir aussi [les sources de l'annuaire](aide:annuaire#sources).
