# La carte

L'Eure-et-Loir sur le plan de l'IGN : les établissements et les mairies de l'annuaire, les communes, les secteurs de collège, les circonscriptions et les bassins de formation. Ce que nos tableaux disaient en colonnes, la carte le montre d'un regard. Tuile **Carte** de l'accueil, ou menu **Paramètres** → **Carte**. Depuis l'annuaire, **Voir sur la carte** ouvre la carte centrée sur l'établissement.

![La carte, avec les secteurs de collège](captures/carte.png)

## Chercher {#chercher}

Un seul champ, en haut à gauche : tapez le nom d'un établissement, d'une commune, ou une adresse avec sa commune (« 12 rue Jean Moulin Lucé »). Les suggestions sont rangées par sorte : **Communes**, **Établissements et mairies**, **Adresses**. Les flèches du clavier les parcourent, **Entrée** choisit, **Échap** ferme. La carte se rend aussitôt au lieu choisi, et son détail s'affiche dans le panneau.

Une adresse se reconnaît à son numéro ou à son type de voie (rue, avenue, place…) : elle seule est envoyée à la Base Adresse Nationale, service public de l'État, sans nom ni autre information. Un nom d'établissement ou de commune ne quitte pas l'outil.

## Lire la carte {#lire}

- **Survolez** une commune ou un point : son nom s'affiche.
- **Cliquez** : le détail s'affiche en tête du panneau (commune, zone, établissement ou adresse), avec des liens pour passer de l'un à l'autre. **Ouvrir la fiche complète** donne la fiche de l'annuaire, modifiable comme à l'accoutumée.
- La croix du détail le referme. La molette ou les boutons + et − rapprochent et éloignent.
- Très près (une ville, un quartier), la zone survolée n'est plus voilée : seul son contour se renforce, avec un bref éclat quand vous passez d'une zone à l'autre.

## La carte en plus grand {#agrandir}

Deux boutons en haut à droite de la carte :

- **Masquer le menu** rabat le panneau de gauche : la carte prend toute la largeur. Le même bouton le fait revenir.
- **Plein écran** : la carte occupe tout l'écran (tout le cadre de Grist dans le navigateur) ; le menu flotte par-dessus et se déplace par sa poignée **Déplacer**. **Échap** ou la croix ramènent à la vue habituelle.

Dans le logiciel pour Windows, la carte est en outre élargie d'emblée et le menu flottant prend un aspect de verre dépoli.

## Les zones {#zones}

Une seule couche de zones à la fois, à choisir dans le panneau :

- **Communes** : les contours seuls ; un clic donne la population, la mairie et les établissements de la commune.
- **Secteurs de collège** : chaque commune prend la couleur de son collège ; au survol, tout le secteur s'éclaire ; un clic donne le collège, ses communes, les habitants et les effectifs de CM2. Les communes partagées entre plusieurs collèges (Chartres, Dreux…) sont grisées et bordées de pointillés : le collège y dépend de l'adresse. Les noms des collèges apparaissent en zoomant. Quand plusieurs rentrées ont été importées, un menu **Rentrée** les propose.
- **Circonscriptions** : d'après les écoles publiques de chaque commune (annuaire de l'éducation), ce qui permet de partager une ville entre deux circonscriptions. Une commune sans école publique prend la circonscription dont le **contour officiel** la contient (contours publiés par la DRANE Centre-Val de Loire) ; ces limites officielles sont tracées d'un trait net par-dessus.
- **Bassins de formation** : déduits des établissements de chaque commune ; une commune sans établissement reste grise.
- **Territoires éducatifs ruraux** : les communes de chaque TER, d'après la DRANE.
- **Intercommunalités** : la communauté de communes ou d'agglomération de chaque commune (geo.api.gouv.fr).

Quand vous zoomez au point qu'un même territoire occupe presque toute la carte (90 % ou plus), sa couleur s'efface : seuls ses contours restent, pour que le plan reste lisible.

> 💡 Deux zones voisines n'ont jamais la même couleur. Les couleurs n'ont pas d'autre sens : c'est le nom, au survol ou sur la carte, qui fait foi.

## L'évolution des écoles {#evolution}

Le bloc **Évolution des écoles** montre comment les écoles ont évolué sur trois rentrées, de la dernière rentrée publiée à celle d'il y a trois ans :

- **Élèves** : la variation du nombre d'élèves, en pourcentage ;
- **Élèves par classe** : l'écart du nombre d'élèves par classe (sans les élèves d'ULIS ni d'UEMA).

Deux présentations :

- **Dégradé par commune** : chaque commune prend la couleur de ses écoles additionnées, du bleu (hausse) à l'orangé (baisse), en passant par le gris (stable). Les écoles fermées entre-temps comptent, pour qu'un regroupement ne passe pas pour une hausse. **Lisser avec les communes voisines** fait la moyenne de chaque commune et de ses voisines, pondérée par les élèves : on voit la tendance d'un territoire plutôt que les sauts d'une petite commune.
- **Triangles par école** : un triangle vers le haut pour une hausse, vers le bas pour une baisse, d'autant plus grand que l'évolution est forte ; un petit rond pour une école stable. Les triangles remplacent les points des écoles.

L'échelle des couleurs s'arrête à ±15 % (±2 élèves par classe) : au-delà, la couleur ne fonce plus. Le survol d'une commune ou d'un triangle donne les chiffres. Une légende, en bas à gauche de la carte, rappelle l'échelle.

![L'évolution des élèves, lissée](captures/carte-evolution.png)

## Établissements et mairies {#points}

Les cases du panneau affichent ou masquent les écoles, collèges, lycées, autres services et mairies ; la pastille de couleur tient lieu de légende. Vos choix sont retenus sur le poste, de même que la couche de zones.

## Situer une adresse {#adresse}

Choisissez une adresse dans les suggestions : un repère se pose sur la carte, et le panneau donne la mairie, la zone affichée (le collège de secteur, par exemple) et les écoles et collèges les plus proches, à vol d'oiseau. Pour une commune partagée, le collège se vérifie dans la Base de sectorisation : seule l'adresse exacte en décide.

## Importer les secteurs de collège {#secteurs}

Réservé à l'administrateur (bouton **Importer les secteurs de collège**, en bas du panneau). Choisissez le fichier « Montants CM2 par secteur de CLG », enregistré au format **.xlsx** (un fichier .xls s'ouvre dans Excel, puis **Fichier** → **Enregistrer sous** → « Classeur Excel »). L'outil propose la feuille de la dernière rentrée, reconnaît les communes (code INSEE, anciennes communes comprises) et les collèges (UAI de l'annuaire), et montre ce qu'il n'a pas su rattacher avant d'enregistrer quoi que ce soit. Une rentrée déjà importée est remplacée ; les autres demeurent.

## Si la carte ne s'affiche pas bien {#problemes}

Le fond de plan vient de l'IGN, les contours des communes de geo.api.gouv.fr. Si l'un d'eux ne répond pas depuis le poste, la carte le dit et poursuit avec le reste ; le **Diagnostic technique** (« Carte des communes ») permet de vérifier. L'annuaire, lui, fonctionne en toutes circonstances.
