# Les données fictives de l'annuaire et de la carte

Ce dossier contient de quoi faire tourner l'annuaire et la carte sur le banc d'essai, sans
interroger les vrais services en ligne : les tests automatiques et le script des captures servent
ces fichiers à la place des API officielles.

Tout y est inventé, et je tiens à ce qu'il en reste ainsi, le dépôt étant public :

- `education.json` : quelques établissements, avec des UAI fictifs (0289901A, 0289902B…) ;
- `mairies.json` et `maires.json` : des mairies et des maires imaginaires ;
- `communes.json` : quatre communes dont les contours sont de simples rectangles, et non les
  vrais ; les noms et les codes INSEE, eux, sont réels, car ils sont publics ;
- `ban.json` : une adresse inventée, telle que la renverrait la Base Adresse Nationale ;
- `tuile.png` : une tuile de fond de carte de remplacement, répétée à l'infini ;
- `effectifs.json` (0.33.0) : les effectifs de ces écoles inventées, de 2009 à 2025, tels que les
  renverrait le jeu « Effectifs d'élèves par niveau et nombre de classes par école », plus une école
  fermée en 2015 ; les tendances sont tirées au hasard (graine fixe).
- `colleges.json` (0.36.1) : les effectifs par niveau, de 2019 à 2025, des deux collèges inventés
  de Chartres (et une 3e de lycée, à écarter), tels que les renverrait le jeu « Effectifs d'élèves
  par niveau, sexe et langue des collèges » ;
- `fermees.json` (0.35.4) : l'école fermée de `effectifs.json` (et un collège, à écarter), telle
  que la décrirait le jeu « Établissements fermés » ;
- `ips.json` (0.39.0) : un IPS inventé pour les écoles inventées, sur deux rentrées (dont un IPS
  « NS », non significatif, à écarter), tel que le renverrait le jeu « IPS des écoles » ;
- `ter.json` (0.39.0) : une école inventée dans un territoire éducatif rural inventé ;
- `naissances.json` (0.41.0) : des naissances inventées, de 2008 à 2024, pour quatre communes, telles
  que les renverrait l'API Melodi de l'Insee (jeu « Nombre de naissances par commune »).

Si vous ajoutez des données ici, gardez la même règle : des noms de personnes et d'écoles
inventés, jamais repris de la réalité.
- `logements.json` (0.43.0) : des logements autorisés et commencés inventés, de 2002 à 2025, pour les
  quatre mêmes communes (un quartier neuf à Lucé de 2019 à 2021), tels que les renverrait la plateforme
  DiDo du SDES (fichier « Données annuelles communales - Logements », type « Tous Logements »).
