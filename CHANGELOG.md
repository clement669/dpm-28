# Journal des versions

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
