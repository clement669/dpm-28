# L'annuaire

Les écoles, collèges, lycées et mairies d'Eure-et-Loir, réunis au même endroit : trouver, appeler, écrire. Fini les numéros glanés dans trois fichiers et un vieux carnet. Tuile **Annuaire** de l'accueil, ou **Menu** → **Annuaire**.

![L'annuaire](captures/annuaire.png)

## Rechercher {#recherche}

Tapez quelques lettres : le nom, la commune, l'UAI, ou le nom d'une directrice ou d'un maire. Les résultats s'affichent à mesure, sans souci des accents ni des majuscules (« luce » trouve Lucé). Les flèches du clavier parcourent les suggestions, **Entrée** ouvre la fiche, **Échap** efface. La touche **/** place le curseur dans la recherche depuis n'importe où sur la page.

Les boutons **Écoles**, **Collèges**, **Lycées**, **Autres services** et **Mairies** restreignent la liste. Sur chaque ligne, le numéro de téléphone lance l'appel et l'enveloppe ouvre un courriel.

**Trier par** range la liste par nom, par **nombre d'élèves**, par **élèves par classe (E/D)** ou par **évolution sur 3 ans** ; le bouton d'à côté passe de l'ordre décroissant au croissant. Pour un tri chiffré, la valeur s'affiche sur chaque ligne, et les établissements sans chiffre vont en fin de liste. L'ordre choisi est retenu sur le poste.

À côté du nom d'une école, de petites marques la situent :

- **rep** ou **rep+** : éducation prioritaire ;
- **ter** : territoire éducatif rural ; **r** : école en milieu rural (ou rurale éloignée) ;
- **RPI** : regroupement pédagogique intercommunal ;
- **classe unique** : une seule classe à la dernière rentrée.

Le territoire, le milieu et le RPI viennent du dernier constat importé ; le survol d'une marque en donne le sens.

Quand la recherche est vide, deux rangées de raccourcis s'affichent au-dessus de la liste : les fiches **consultées récemment** sur ce poste, puis celles que citent **vos dossiers en cours** (une suggestion, avec son étincelle).

## La fiche {#fiche}

Un clic sur une ligne ouvre la fiche complète : direction ou maire, adresse avec un plan (fond de carte de l'IGN), téléphone, courriel, site, horaires d'ouverture des mairies, circonscription, et les liens vers la mairie de la commune et ses autres établissements.

- **Appeler** : le numéro est cliquable. Sur le poste, il ouvre MiCollab (s'il est l'application d'appel par défaut) ; sur un téléphone, il lance l'appel. Voir [Appeler depuis le poste](aide:annuaire#appeler).
- **Copier l'adresse** : l'adresse postale complète, destinataire compris (« Madame la Directrice… »), prête à coller dans un courrier.
- **Écrire un courriel** : un courriel s'ouvre avec la bonne formule d'appel et la formule de politesse.
- **Voir sur la carte** (ou le bouton d'agrandissement du plan) : ouvre l'outil [Carte](aide:carte), centré sur l'établissement.

La fiche indique aussi la circonscription, le bassin de formation et, quand les secteurs ont été importés, le **collège de secteur de la commune**, avec un lien vers son secteur sur la carte. Pour une école, elle montre ses [effectifs](aide:annuaire#effectifs) quand le constat a été importé.

## Appeler depuis le poste {#appeler}

Pour appeler l'extérieur, MiCollab demande un **0 de sortie** devant le numéro. L'outil l'ajoute de lui-même sur les ordinateurs ; sur un téléphone portable, il s'en garde bien (l'appel partirait à l'étranger). Le réglage se change poste par poste dans **Mes réglages** → **Appels téléphoniques** : « Composer le 0 de sortie avant les numéros extérieurs ».

## Sur la carte {#carte}

La carte est un outil à part, dans le menu et sur l'accueil : établissements, mairies, secteurs de collège, circonscriptions et recherche d'adresse. Voir [La carte](aide:carte). Le lien **Voir sur la carte**, au-dessus des résultats, l'ouvre ; depuis une fiche, **Voir sur la carte** ou le bouton d'agrandissement du petit plan l'ouvrent centrée sur l'établissement.

## Madame la Maire ou Madame le Maire {#formule}

L'outil écrit « Madame la Maire », « Madame la Directrice », « Madame la Proviseure » : c'est la forme recommandée par la circulaire du Premier ministre du 21 novembre 2017. Si une maire préfère « Madame le Maire », et certaines y tiennent, un interrupteur dans la fenêtre du courriel remplace la formule **partout** dans le courriel, d'un seul geste.

## Compléter et corriger {#corriger}

Les sources officielles ne disent pas tout : les directeurs et directrices d'école, par exemple, n'y figurent pas. Chacun peut compléter ou corriger une fiche, en une seconde :

- un champ vide propose « Compléter » ; un champ rempli a son crayon ✏️ ;
- la correction est enregistrée **pour toute l'équipe**, avec son auteur et sa date (« Mis à jour par Hélène le 3 décembre ») ;
- la flèche de retour rétablit la donnée officielle ;
- la **note de l'équipe** garde les informations utiles (accès, interlocuteur, habitudes).

> 💡 Une petite correction par-ci, une autre par-là, chacun à son tour : l'annuaire reste juste sans que personne n'y passe ses journées.

## D'où viennent les données {#sources}

- **Établissements** : l'annuaire de l'éducation du ministère de l'Éducation nationale (data.education.gouv.fr).
- **Mairies** : l'annuaire de l'administration de Service-Public (adresse, téléphone, courriel, horaires).
- **Maires** : le Répertoire national des élus du ministère de l'Intérieur (civilité et nom ; la date de naissance n'est jamais lue).
- **Directions d'école et compléments** : l'équipe elle-même (import d'un fichier par l'administrateur, puis corrections au fil de l'eau).
- **Effectifs dans le temps** : le jeu « Effectifs d'élèves par niveau et nombre de classes par école » de la DEPP (data.education.gouv.fr, licence ouverte), de la rentrée 2009 à la dernière publiée, relevé chaque année à la mi-septembre ; écoles publiques et privées. La maternelle n'y est pas détaillée par niveau. Le constat importé fait foi pour sa rentrée. Cette source est relue une fois par semaine au plus.

L'outil relit les sources officielles une fois par jour au plus et en garde une copie sur le poste : l'annuaire s'ouvre instantanément, même si un site ne répond pas. Le lien **Actualiser** les relit sur-le-champ.

## Les effectifs des écoles {#effectifs}

Quand le **constat des effectifs** a été importé, la fiche d'une école montre, sous ses coordonnées :

- le nombre d'**élèves**, de **classes** et d'**élèves par classe**, et l'écart avec la rentrée précédente si elle a été importée aussi ;
- les élèves **par niveau**, de la TPS au CM2, avec l'UEMA et l'ULIS quand il y en a ;
- le détail maternelle, élémentaire et ULIS (classes et moyennes, hors TPS en maternelle) ;
- les **liens entre écoles** : l'école où vont ensuite ses élèves (une maternelle vers son élémentaire, une école de RPI vers la suivante), et celles d'où viennent ses élèves, avec leur nombre de grandes sections ; un clic ouvre leur fiche ;
- le contexte : IPS, éducation prioritaire, milieu (urbain, rural, école rurale éloignée), territoire éducatif rural (Toury, Authon-du-Perche ou Brezolles), RPI ;
- les dispositifs : TPS, UEMA (unité d'enseignement en maternelle autisme : « UEMA » compte les élèves, « Dispo UEMA » les dispositifs), regroupements ULIS.

Quand plusieurs rentrées ont été importées, des pastilles permettent de passer de l'une à l'autre.

![Les effectifs sur la fiche d'une école](captures/annuaire-effectifs.png)

## L'école dans le temps {#dans-le-temps}

Sous les trois chiffres, l'**évolution** des effectifs : en pourcentage et en élèves, **sur 1 an** ou **sur 3 ans** (le choix est retenu sur le poste). Une flèche verte monte, une rouge descend. Si l'école figure parmi les **10 plus fortes hausses ou baisses** du département, son rang s'affiche (« 2e plus forte baisse du département sur 3 ans »). Seules les écoles d'au moins 30 élèves sont classées (seuil réglable dans les [réglages de la carte scolaire](aide:carte-scolaire#reglages)) : dans une très petite école, cinq élèves de plus font +40 %.

Le bouton **Voir dans le temps** ouvre l'histoire de l'école depuis la rentrée 2009 :

- une **courbe** des élèves, des classes ou des élèves par classe, à choisir d'un clic ; pour les élèves par classe, la moyenne du département en pointillés sert de repère ; le survol d'un point en donne la valeur ;
- le **tableau** rentrée par rentrée : élèves (et l'écart avec la rentrée d'avant), classes, élèves par classe, maternelle, chaque niveau, ULIS, et la source.

Une école sans constat importé (une école privée, par exemple) montre ses derniers chiffres publiés, avec la même évolution et le même bouton.

![L'histoire d'une école depuis 2009](captures/annuaire-temps.png)

> 💡 **Élèves par classe (E/D)** : élèves par division, c'est-à-dire par classe, comptés sans les élèves d'ULIS, d'UEEA ou d'UEMA et sans ces dispositifs eux-mêmes dans les classes, comme le fait la DEPP. Pour une rentrée de constat, ce sont ses classes de maternelle et d'élémentaire qui sont comptées (la « Moy. Ecole » du constat, elle, compte la classe d'ULIS et ses élèves).

## Importer un constat des effectifs {#import-constat}

Réservé à l'administrateur de l'outil (bouton **Importer un constat**). Choisissez le fichier du constat de rentrée (par exemple « Constat PUBLIC 2026 diffusion ») : l'outil reconnaît ses colonnes par leur intitulé (UAI, TYPE, NOM, TPS à CM2, classes, moyennes, IPS, RPI…, et « ALIMENTE (UAI) » pour les liens entre écoles), même si l'ordre change d'une année à l'autre, et lit la rentrée dans le titre. Il prend d'office la feuille la plus complète (la feuille de travail plutôt que celle d'impression) ; la ligne des totaux est laissée de côté.

Avant d'enregistrer, il dit ce qu'il a trouvé : le nombre d'écoles et d'élèves, les écoles retrouvées dans l'annuaire, les liens entre écoles, les colonnes absentes. Une rentrée déjà importée est remplacée d'un bloc ; les autres rentrées restent, pour comparer. Le fichier est lu sur le poste ; seules ses données vont dans le document Grist (table **Constats**, une ligne par école et par rentrée), où elles servent aussi aux tableaux croisés.

## Importer des civilités {#import}

Réservé à l'administrateur de l'outil (bouton **Importer des civilités**). Le classeur Excel doit avoir une colonne **UAI** (ou RNE) et une colonne de **civilité de la direction** (« Madame la Directrice »…), et peut avoir une colonne de **noms**. L'outil montre ce qu'il a trouvé avant d'enregistrer quoi que ce soit ; par défaut, il ne remplace pas ce que l'équipe a déjà saisi. Le fichier est lu sur le poste : seules les civilités et les noms retenus vont dans le document Grist, et nulle part ailleurs.
