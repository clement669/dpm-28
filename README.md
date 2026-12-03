# Pilotage DPM

Outil de pilotage des dossiers de la Division de la prospective et des moyens (DSDEN d'Eure-et-Loir).

- **Données** : un document Grist sur [grist.numerique.gouv.fr](https://grist.numerique.gouv.fr).
- **Interface** : un widget personnalisé Grist affiché en pleine page, écrit en React avec le
  Système de design de l'État (DSFR).
- **Publication** : GitHub Pages, à l'adresse <https://clement669.github.io/dpm-28/>.

Le widget n'appelle **aucune ressource extérieure** : police Marianne, icônes DSFR et API Grist
sont incluses dans la publication. Seules des **données publiques** sont lues ailleurs : le
calendrier scolaire officiel et annuaire de l'éducation (data.education.gouv.fr), annuaire de
Service-Public, Répertoire national des élus (data.gouv.fr), fond de carte de l'IGN
(data.geopf.fr) et contours des communes (geo.api.gouv.fr) : API ouvertes, sans clé ; rien n'y est
envoyé. Seule exception : « Situer une adresse » envoie le texte de l'adresse tapée à la Base
Adresse Nationale (api-adresse.data.gouv.fr).

## État actuel : lot 15 (cartes), version 0.16.0

Accueil, « Mes dossiers », fiche dossier avec tâches, jalons, situations et discussion ; vues
Bureau 1D/2D, État de la division, Pilotage et Indicateurs ; notifications ; messages du jour et
pause ; aide intégrée et visite guidée ; espace technicien (retours, erreurs, usage, archives,
export, « en tant que ») ; personnalisation (avatar, thème clair ou sombre, couleur d'accent,
tuiles, raccourcis, météo des dossiers) ; calendrier de la division et congés (tableaux par
période, validation, reprise du fichier Excel, export .ics) ; modèles annuels et édition suivante,
documents et liens, résilience hors ligne ; calendrier scolaire officiel (data.education.gouv.fr)
et tableaux de congés d'une année en un clic, lien de visio sur les événements, « Envoyer par
courriel », sauvegarde locale du document ; annuaire des établissements et des mairies (sources
officielles, corrections de l'équipe, import des civilités, plan IGN) ; carte de l'annuaire
(Leaflet, Plan IGN) avec zones au choix : secteurs de collège importés, circonscriptions, bassins
de formation, et recherche d'adresse ; 0 de sortie pour MiCollab. Détail lot par lot : [CHANGELOG.md](CHANGELOG.md).
Captures d'écran du pas-à-pas : [public/aide/LISEZMOI.md](public/aide/LISEZMOI.md).
Mode d'emploi : [docs/INSTALLATION-GRIST.md](docs/INSTALLATION-GRIST.md). Historique : [CHANGELOG.md](CHANGELOG.md).
Cadrage complet : document « Pilotage DPM - document de cadrage » (division DPM).

## Organisation du code

| Dossier | Contenu |
| --- | --- |
| `src/donnees/` | Accès aux données : transport vers Grist, conversions, modèle, magasin, actions avec historique |
| `src/grist/` | Structure des tables (schéma) et sessions |
| `src/lib/` | Règles de gestion sans interface (échéances, droits, implication…), couvertes par des tests |
| `src/ecrans/` | Pages : accueil, mes dossiers, fiche dossier, bienvenue, installation, diagnostic |
| `src/components/` | Éléments d'interface réutilisables |
| `banc-essai/` | Grist simulé dans le navigateur, pour tester sans document réel |
| `vendor/grist-plugin-api/` | Copie de l'API des widgets Grist (Apache 2.0), voir son README |

## Commandes

```bash
npm ci          # installer les dépendances
npm test        # tests automatiques
npm run build   # vérifier les types et construire dans dist/
npm run dev     # serveur local ; banc d'essai sur /banc-essai/?etat=vide|lot0|lot1|lot2|lot3|lot4|lot5|lot8|lot9|lot10|lot11|lot12|lot13|lot14|installe|complet&role=…&bureau=…&admin=oui&deux=oui&theme=sombre&secteurs=oui
```

## Règles du projet

- **Non-régression** : chaque envoi sur `main` passe les tests avant publication ; un échec
  bloque la publication et la version en ligne reste la précédente.
- **Vérifier la publication** : GitHub lance parfois la publication avec retard, voire pas du tout.
  Après chaque envoi, vérifier l'onglet Actions ; au besoin, relancer « Tests et publication »
  avec « Run workflow ».
- **Documentation** : un article Markdown par fonction dans `src/aide/` (livré avec chaque version).
  Les captures se régénèrent depuis le banc d'essai : `npm run dev`, puis `python3 outils/captures.py`.
- **Lanceur contre le cache** : `index.html` lit `version.json` (jamais en cache) puis charge le
  code de la version en ligne. Les navigateurs qui gardent une ancienne page (Safari, application
  installée sur iOS) obtiennent donc quand même la dernière version.
- **Structure Grist additive** : on ajoute des tables et des colonnes, on n'en renomme ni n'en
  supprime jamais ; le widget crée lui-même ce qui manque.
- **DSFR** : les modalités d'utilisation ont été acceptées (fichier `.dsfr.yml`) ; les
  « fondamentaux » (couleurs, typographie, composants) ne sont pas modifiés.
