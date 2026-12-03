# L'annuaire

Les écoles, collèges, lycées et mairies d'Eure-et-Loir au même endroit : trouver, appeler, écrire. Tuile **Annuaire** de l'accueil, ou menu **Paramètres** → **Annuaire**.

![L'annuaire](captures/annuaire.png)

## Rechercher {#recherche}

Tapez quelques lettres : le nom, la commune, l'UAI, ou le nom d'une directrice ou d'un maire. Les résultats s'affichent à mesure, sans accents ni majuscules à respecter (« luce » trouve Lucé). Les flèches du clavier parcourent les suggestions, **Entrée** ouvre la fiche, **Échap** efface. La touche **/** place le curseur dans la recherche depuis n'importe où sur la page.

Les boutons **Écoles**, **Collèges**, **Lycées**, **Autres services** et **Mairies** limitent la liste. Sur chaque ligne, le numéro de téléphone lance l'appel et l'enveloppe ouvre un courriel.

## La fiche {#fiche}

Un clic sur une ligne ouvre la fiche complète : direction ou maire, adresse avec un plan (fond de carte de l'IGN), téléphone, courriel, site, horaires d'ouverture des mairies, circonscription, et les liens vers la mairie de la commune et ses autres établissements.

- **Appeler** : le numéro est cliquable. Sur le poste, il ouvre MiCollab (s'il est l'application d'appel par défaut) ; sur un téléphone, il lance l'appel. Voir [Appeler depuis le poste](aide:annuaire#appeler).
- **Copier l'adresse** : l'adresse postale complète, destinataire compris (« Madame la Directrice… »), prête à coller dans un courrier.
- **Écrire un courriel** : un courriel s'ouvre avec la bonne formule d'appel et la formule de politesse.

- **Voir sur la carte** : passe à la vue Carte, centrée sur l'établissement.

La fiche indique aussi la circonscription, le bassin de formation et, quand les secteurs ont été importés, le **collège de secteur de la commune**.

## Appeler depuis le poste {#appeler}

Pour appeler l'extérieur, MiCollab demande un **0 de sortie** devant le numéro. L'outil l'ajoute tout seul sur les ordinateurs ; sur un téléphone portable, il ne l'ajoute pas (l'appel partirait à l'étranger). Le réglage se change poste par poste dans **Réglages** → **Téléphone** : « Composer le 0 de sortie avant les numéros extérieurs ».

## La carte {#carte}

Le bouton **Carte**, à droite au-dessus des résultats, affiche l'annuaire sur le plan de l'IGN ; **Liste** revient à la liste. L'outil retient votre choix. La recherche et les boutons Écoles, Collèges… s'appliquent aussi à la carte.

![La carte, avec les secteurs de collège](captures/annuaire-carte.png)

- Les **points** sont les établissements et les mairies : survol pour le nom, clic pour la fiche. La case **Établissements et mairies** les masque.
- Les **zones** se choisissent au-dessus de la carte :
  - **Communes** : les contours seuls ; un clic donne la population, la mairie et les établissements de la commune ;
  - **Secteurs de collège** : chaque commune prend la couleur de son collège ; au survol, tout le secteur s'éclaire ; un clic donne le collège, ses communes et les effectifs de CM2. Les communes partagées entre plusieurs collèges (Chartres, Dreux…) sont grisées, bordées de pointillés : le collège y dépend de l'adresse. Les noms des collèges apparaissent en zoomant ;
  - **Circonscriptions** et **Bassins de formation** : déduits des écoles de chaque commune (annuaire de l'éducation). Une commune sans école publique reste grise : sa circonscription n'est écrite nulle part.

> 💡 Deux secteurs voisins n'ont jamais la même couleur. Les couleurs n'ont pas d'autre sens : c'est le nom, au survol ou sur la carte, qui fait foi.

## Situer une adresse {#adresse}

Au-dessus de la carte, tapez une adresse avec sa commune (« 12 rue Jean Moulin Lucé ») et choisissez-la dans la liste. Un repère se pose sur la carte, avec la mairie, la zone affichée (le collège de secteur, par exemple) et les écoles et collèges les plus proches, à vol d'oiseau.

Seul le texte de l'adresse est envoyé à la Base Adresse Nationale, service public de l'État ; aucun nom n'accompagne la recherche. Le collège indiqué pour une commune partagée est à vérifier dans la Base de sectorisation : seule l'adresse exacte le détermine.

## Importer les secteurs de collège {#secteurs}

Réservé à l'administrateur (bouton **Importer les secteurs**). Choisissez le fichier « Montants CM2 par secteur de CLG », enregistré au format **.xlsx** (un fichier .xls s'ouvre dans Excel, puis **Fichier** → **Enregistrer sous** → « Classeur Excel »). L'outil propose la feuille de la dernière rentrée, reconnaît les communes (code INSEE, anciennes communes comprises) et les collèges (UAI de l'annuaire), et montre ce qu'il n'a pas su rattacher avant d'enregistrer. Une rentrée déjà importée est remplacée ; les autres rentrées restent, et se choisissent au-dessus de la carte.

## Madame la Maire ou Madame le Maire {#formule}

L'outil écrit « Madame la Maire », « Madame la Directrice », « Madame la Proviseure » : c'est la forme recommandée par la circulaire du Premier ministre du 21 novembre 2017. Si une maire préfère « Madame le Maire », un interrupteur dans la fenêtre du courriel remplace la formule **partout** dans le courriel, d'un seul geste.

## Compléter et corriger {#corriger}

Les sources officielles ne disent pas tout : les directeurs et directrices d'école, par exemple, n'y figurent pas. Chacun peut compléter ou corriger une fiche, en une seconde :

- un champ vide propose « Compléter » ; un champ rempli a son crayon ✏️ ;
- la correction est enregistrée **pour toute l'équipe**, avec son auteur et sa date (« Mis à jour par Florence le 3 décembre ») ;
- la flèche de retour rétablit la donnée officielle ;
- la **note de l'équipe** garde les informations utiles (accès, interlocuteur, habitudes).

> 💡 Une petite correction par-ci par-là, par chacun, et l'annuaire reste juste sans que personne n'y passe des heures.

## D'où viennent les données {#sources}

- **Établissements** : l'annuaire de l'éducation du ministère de l'Éducation nationale (data.education.gouv.fr).
- **Mairies** : l'annuaire de l'administration de Service-Public (adresse, téléphone, courriel, horaires).
- **Maires** : le Répertoire national des élus du ministère de l'Intérieur (civilité et nom ; la date de naissance n'est jamais lue).
- **Directions d'école et compléments** : l'équipe (import d'un fichier par l'administrateur, puis corrections au fil de l'eau).

L'outil relit les sources officielles une fois par jour au plus et en garde une copie sur le poste : l'annuaire s'ouvre instantanément, même si un site ne répond pas. Le lien **Actualiser** les relit tout de suite.

## Importer des civilités {#import}

Réservé à l'administrateur de l'outil (bouton **Importer des civilités**). Le classeur Excel doit avoir une colonne **UAI** (ou RNE) et une colonne de **civilité de la direction** (« Madame la Directrice »…), et peut avoir une colonne de **noms**. L'outil montre ce qu'il a trouvé avant d'enregistrer quoi que ce soit ; par défaut, il ne remplace pas ce que l'équipe a déjà saisi. Le fichier est lu sur le poste : seules les civilités et les noms retenus vont dans le document Grist, jamais ailleurs.
