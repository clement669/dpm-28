# Journal des versions

## 0.3.0 — lot 2 : bureaux, division, pilotage (2 décembre 2026)

- Vues **Bureau 1D** et **Bureau 2D** : tous les dossiers pilotés par le bureau, avec leur responsable ;
  ceux dont on n'est pas chargé s'affichent en résumé.
- **État de la division** : chiffres par bureau pilote (en cours, en retard, cette semaine, terminés)
  et liste des dossiers en retard.
- **Pilotage** (cheffes de bureau, chef de division) : une carte par personne encadrée et soi-même
  (dossiers, tâches, retards, échéances de la semaine), fiche détaillée, « Confier un dossier ».
  Agent rattaché à deux bureaux : chaque cheffe voit le détail de son bureau et le nombre pour l'autre.
- **Affectation** par l'encadrement : responsable du dossier et des tâches, personnes en appui ;
  choix limité aux agents du bureau pilote pour une cheffe, à tous pour le chef de division.
  L'historique trace les personnes par leur nom.
- **Gérer l'équipe** (administrateur de l'outil, chef de division) : rôle, bureaux, administration, activation.
- **Mon profil** : prénom, nom, accord des titres (Cheffe/Chef), anniversaire (jour et mois, visible de soi seul).
- Table Agents : colonnes Administrateur, Genre, Anniversaire (ajoutées par la mise à niveau).
- Accueil : tuiles Pilotage, Bureau 1D/2D et État de la division actives, avec compteurs ; message d'anniversaire.

## 0.2.0 — lot 1 : mes dossiers (2 décembre 2026)

- Nouvelles tables : Dossiers, Taches, Historique, Signal ; colonne calculée NomComplet dans Agents.
  Un document du lot 0 est mis à niveau d'un clic, sans rien modifier ni supprimer.
- Colonnes de référence affichées par nom dans Grist (« Clément Gagnot » plutôt que « Agents[3] »).
- Première visite : écran de bienvenue pour compléter sa fiche (prénom, nom, rôle, bureaux).
- Accueil : tuiles (Mes dossiers ; Bureau 1D/2D, État de la division et Outils annoncés), bloc « Ma semaine ».
- Mes dossiers : cartes avec bureau pilote, implication (responsable, en appui, tâche confiée),
  échéance (en retard, proche), progression ; filtres En cours / Terminés / Tous ; création d'un dossier.
- Fiche dossier : titre et description modifiables sur place, bureau pilote, type, échéance,
  encadrement calculé, tâches (ajout en une ligne, avancement, échéance), journal des modifications.
- Règle des 3 secondes : un changement d'avancement s'annule d'un clic sur le cercle qui se vide.
- Historique de chaque modification (qui, quand, avant, après).
- Mise à jour en direct si le widget est rattaché à la table « Signal », sinon toutes les 30 s.
- Page « Diagnostic technique » (menu Paramètres) reprenant les vérifications du lot 0.
- Corrections : bureau en choix multiple (affichait « L,1D ») ; nom « Prénom.Nom » de ProConnect.
- Technique : couche d'accès aux données unique (transport), droits calculés dans le widget.

## 0.1.0 — lot 0 : faisabilité (2 décembre 2026)

- Widget React + DSFR publié sur GitHub Pages, sans aucune ressource extérieure.
- Connexion à Grist en accès complet (API des widgets intégrée au code).
- Création automatique des tables « Connexions » et « Agents » si elles manquent.
- Sessions : une ligne par ouverture du widget dans « Connexions » ; Grist y inscrit l'adresse et
  le nom de la personne (formules de déclenchement `user.Email`, `user.Name`). Signal toutes les
  5 minutes, nettoyage des connexions sans signal depuis 12 heures, bouton « Se déconnecter ».
- Fiche agent : recherche par adresse dans « Agents », formulaire pour s'y ajouter.
- Barre du haut : notifications, paramètres et profil (panneaux de démonstration).
- Écran de vérifications : liaison, tables, identification, fiche, police, icônes, ressources.
