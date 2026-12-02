# Pilotage DPM

Outil de pilotage des dossiers de la Division de la prospective et des moyens (DSDEN d'Eure-et-Loir).

- **Données** : un document Grist sur [grist.numerique.gouv.fr](https://grist.numerique.gouv.fr).
- **Interface** : un widget personnalisé Grist affiché en pleine page, écrit en React avec le
  Système de design de l'État (DSFR).
- **Publication** : GitHub Pages, à l'adresse <https://clement669.github.io/dpm-28/>.

Le widget n'appelle **aucune ressource extérieure** : police Marianne, icônes DSFR et API Grist
sont incluses dans la publication.

## État actuel : lot 0 (faisabilité)

Le lot 0 vérifie dans Grist que les briques de base fonctionnent : liaison avec le document,
identification de la personne connectée, police et icônes, absence de ressources extérieures.
Mode d'emploi : [docs/INSTALLATION-GRIST.md](docs/INSTALLATION-GRIST.md). Historique : [CHANGELOG.md](CHANGELOG.md).

## Organisation du code

| Dossier | Contenu |
| --- | --- |
| `src/grist/` | Tout ce qui parle à Grist : connexion, structure des tables, sessions |
| `src/lib/` | Fonctions sans interface (calculs, recherches), couvertes par des tests |
| `src/components/` | Éléments d'interface réutilisables |
| `banc-essai/` | Grist simulé dans le navigateur, pour tester sans document réel |
| `vendor/grist-plugin-api/` | Copie de l'API des widgets Grist (Apache 2.0), voir son README |

## Commandes

```bash
npm ci          # installer les dépendances
npm test        # tests automatiques
npm run build   # vérifier les types et construire dans dist/
npm run dev     # serveur local ; banc d'essai sur /banc-essai/?etat=vide|installe|complet
```

## Règles du projet

- **Non-régression** : chaque envoi sur `main` passe les tests avant publication ; un échec
  bloque la publication et la version en ligne reste la précédente.
- **Structure Grist additive** : on ajoute des tables et des colonnes, on n'en renomme ni n'en
  supprime jamais ; le widget crée lui-même ce qui manque.
- **DSFR** : les modalités d'utilisation ont été acceptées (fichier `.dsfr.yml`) ; les
  « fondamentaux » (couleurs, typographie, composants) ne sont pas modifiés.
