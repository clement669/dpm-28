# Journal des versions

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
