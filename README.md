# Pilotage DPM

Bienvenue dans le dépôt de **Pilotage DPM**, l'outil de pilotage des dossiers de la Division de la
prospective et des moyens (DSDEN d'Eure-et-Loir).

Je l'ai conçu pour notre division, à partir de nos besoins réels : savoir qui fait quoi et pour
quand, voir d'un coup d'œil ce qui attend une signature ou une réponse, poser ses congés sans
chercher le bon fichier Excel, trouver le numéro d'une école ou le collège de secteur d'une
commune. J'y ai aussi mis, à dessein, un peu de chaleur : un mot le matin, une blague quand on en
a besoin, un merci qui ne coûte rien. Nos moyens sont comptés et nos locaux ne sont pas de
première jeunesse ; raison de plus pour que l'outil de tous les jours, lui, soit agréable.

Cette page s'adresse à deux publics : vous, chers collègues, qui voudriez savoir comment la chose
est faite, et vous qui reprendrez un jour l'entretien de l'outil après moi. Les uns comme les
autres, vous trouverez ci-dessous l'essentiel ; le reste est dans les documents cités et, pour le
détail, dans les commentaires du code, que j'ai voulus aussi bavards que nécessaire.

## En deux mots

- **Les données** vivent dans un document Grist, sur [grist.numerique.gouv.fr](https://grist.numerique.gouv.fr),
  l'instance de l'État : c'est notre « base », que chacun peut d'ailleurs ouvrir directement.
- **L'interface** est un widget personnalisé de Grist, affiché en pleine page, écrit en React
  avec le Système de design de l'État (DSFR). Elle se présente comme un site, mais elle s'exécute
  dans le cadre du document Grist.
- **La publication** se fait sur GitHub Pages, à l'adresse <https://clement669.github.io/dpm-28/>.
  Chaque envoi sur la branche `main` est testé, puis publié automatiquement.

## Ce que l'outil lit ailleurs, et ce qu'il n'envoie pas

Le widget n'appelle **aucune ressource extérieure** pour fonctionner : la police Marianne, les
icônes du DSFR et l'API de Grist sont embarquées dans la publication.

Il lit en revanche quelques **données publiques**, toutes servies par des services de l'État,
ouverts et sans clé :

- le calendrier scolaire officiel et l'annuaire de l'éducation (data.education.gouv.fr) ;
- l'annuaire de Service-Public et le Répertoire national des élus (data.gouv.fr) ;
- le fond de carte de l'IGN (data.geopf.fr) et les contours des communes (geo.api.gouv.fr).
- les naissances par commune (Insee, API Melodi) et les logements neufs par commune (service
  statistique du ministère de la Transition écologique, plateforme DiDo).

Rien ne leur est envoyé, à une exception près, que je tiens à signaler : la recherche de la carte
transmet à la Base Adresse Nationale (api-adresse.data.gouv.fr) le texte d'une **adresse** tapée,
et seulement d'une adresse, sans nom ni autre information.

## Où en est-on

Nous en sommes au **lot 19 (transverse), version 0.115.0**. L'outil compte aujourd'hui :

- l'accueil, « Mes dossiers », la fiche d'un dossier avec ses tâches, ses jalons, ses situations
  d'attente et sa discussion ;
- les vues Bureau 1D et 2D, l'État de la division, le Pilotage et les Indicateurs ;
- les notifications, le message du jour et la pause ;
- l'aide intégrée et la visite guidée ;
- l'espace technicien (retours, erreurs, usage anonyme, archives, export, « en tant que ») ;
- la personnalisation (avatar, thème clair ou sombre, couleur d'accent, tuiles, raccourcis,
  météo des dossiers) ;
- le calendrier de la division et les congés (tableaux par période, validation, reprise du
  fichier Excel, fermetures du service, export .ics, tableaux d'une année en un clic d'après le
  calendrier scolaire officiel) ;
- les modèles annuels et l'édition suivante, les documents et liens, la résistance aux coupures
  de réseau ;
- le lien de visio sur les événements, « Envoyer par courriel », la sauvegarde locale du document ;
- l'annuaire des établissements et des mairies (sources officielles, corrections de l'équipe,
  import des civilités, petit plan IGN) ;
- l'outil Carte (Leaflet sur le Plan IGN), avec ses zones au choix : secteurs de collège
  importés, circonscriptions, bassins de formation ; la recherche d'adresse ; le 0 de sortie
  pour MiCollab ;
- les courriers (publipostage) : destinataires pris dans l'annuaire, éditeur de texte sur une
  feuille A4 où les champs sont des étiquettes, accords selon la civilité, modèles Word maison,
  un fichier Word d'une lettre par page, l'envoi par courriel un par un, et le publipostage Word
  classique (document principal et base Excel) ; les suggestions de champs selon le contexte,
  les champs posés au clic dans un modèle Word et la lettre transformée en modèle ;
- l'organigramme cliquable, avec les numéros de poste MiCollab ; la détection des modifications
  simultanées d'un même champ ;
- le correcteur, dans toutes les zones d'écriture : la langue avec Grammalecte, la charte
  rédactionnelle de l'État et les mentions des courriers (code des relations entre le public et
  l'administration), chaque remarque avec sa source ; dictionnaire de la division et
  contestations ;
- le registre du courrier départ : numéro sans collision possible, circuit du parapheur (visa,
  cabinet, signature, envoi) relié aux situations des dossiers, papillon à imprimer, signataires ;
- les documents numérisés : PDF rendus cherchables et allégés à l'ajout, tableaux extraits vers
  Excel, dates d'une note placées en jalons, le tout sur le poste ;
- la bibliothèque de procédures, écrites à plusieurs en direct (curseurs des collègues,
  paragraphe partagé signalé, historique des séances, validation constatée par la hiérarchie) ;
- la rédaction à plusieurs de documents de travail (comptes rendus, notes), avec mise en page,
  images, en-tête de courrier automatique (bloc-marque, date, « suivi par ») et export Word fidèle ;
- les repères, favoris et listes (personnelles ou partagées), le contexte des dossiers ;
- une recherche unique sur tout l'outil (Ctrl K) ;
- la messagerie entre collègues, chiffrée de bout en bout, avec les discussions des dossiers à
  portée de main : partage de repères (fixes ou en direct, avec « Suivre »), mentions, tâches,
  épingles, recherche, sondages (dont sondages de dates), événements et autocollants maison.

Le détail, lot par lot, est consigné dans le [journal des versions](CHANGELOG.md).

## Les autres documents

| Document | Pour qui, pour quoi |
| --- | --- |
| [docs/INSTALLATION-GRIST.md](docs/INSTALLATION-GRIST.md) | Installer l'outil dans un document Grist, puis le mettre à jour d'un lot à l'autre |
| [CHANGELOG.md](CHANGELOG.md) | Le journal des versions : ce qui a changé, et quand |
| [docs/REPERES.md](docs/REPERES.md) | La liste des repères « § » posés dans le code, pour s'y retrouver avec Ctrl+F |
| [public/aide/LISEZMOI.md](public/aide/LISEZMOI.md) | Les captures du pas-à-pas « Installer l'application » |
| [banc-essai/annuaire/LISEZMOI.md](banc-essai/annuaire/LISEZMOI.md) | Les données fictives du banc d'essai de l'annuaire et de la carte |
| `src/aide/*.md` | L'aide que vous lisez dans l'outil (menu Paramètres → Aide et documentation) |

Le cadrage complet du projet se trouve dans le document « Pilotage DPM - document de cadrage »,
propre à la division.

## Comment le code est rangé

| Dossier | Ce qu'on y trouve |
| --- | --- |
| `src/donnees/` | L'accès aux données : le transport vers Grist (et sa version qui résiste aux coupures), la conversion des lignes Grist en objets, le « magasin » que partagent tous les écrans, les actions avec leur historique |
| `src/grist/` | La structure des tables (le schéma) et la gestion des sessions |
| `src/lib/` | Les règles de gestion, sans aucune interface : échéances, droits, congés, annuaire, secteurs, géographie… Chaque lot y a son fichier de tests (`lotN.test.ts`) |
| `src/technique/` | Ce qui parle au monde extérieur ou au navigateur : sources officielles, lecture des fichiers Excel, réglages du poste |
| `src/ecrans/` | Les pages : accueil, dossiers, fiche, calendrier, congés, annuaire, carte, courriers, espace technicien, diagnostic… |
| `src/components/` | Les éléments d'interface réutilisables (fenêtres, panneaux, formulaires, petits plans…) |
| `src/hooks/` | Quelques crochets React d'usage général |
| `src/aide/` | Les articles de l'aide intégrée, en Markdown, livrés avec chaque version |
| `src/styles/` | La feuille de styles de l'outil, par-dessus le DSFR |
| `banc-essai/` | Un Grist simulé dans le navigateur, pour tout essayer sans toucher au document réel |
| `outils/` | Le script qui régénère les captures de l'aide |
| `vendor/grist-plugin-api/` | Une copie de l'API des widgets Grist (licence Apache 2.0), voir son README |

## Les repères « § »

Pour aller droit au but dans le code, j'ai semé des repères de la forme `§DOMAINE-SUJET`, par
exemple `§CONGES-DECOMPTE` ou `§SECTEURS-COULEURS`. Le signe « § » s'obtient sur un clavier français
avec Maj + ! ; il n'apparaît nulle part ailleurs dans le code. Un Ctrl+F sur `§CARTE` vous mène
donc à tous les points importants de la carte, et rien qu'à eux. La liste complète, avec une
ligne d'explication pour chacun, est dans [docs/REPERES.md](docs/REPERES.md) ; un test vérifie
qu'elle reste à jour.

## Les commandes utiles

```bash
npm ci          # installer les dépendances
npm test        # lancer les tests automatiques
npm run build   # vérifier les types et construire l'outil dans dist/
npm run dev     # serveur local, avec le banc d'essai sur /banc-essai/
```

Le banc d'essai se règle dans l'adresse : `/banc-essai/?etat=…` (vide, lot0 à lot14, installe ou
complet), et au besoin `&role=…&bureau=…&admin=oui&deux=oui&theme=sombre&secteurs=oui`. Toutes
les personnes et toutes les données qu'on y croise sont inventées.

## Les règles de la maison

- **Pas de régression.** Chaque envoi sur `main` passe les tests avant d'être publié ; un échec
  bloque la publication, et la version en ligne reste la précédente.
- **Vérifier la publication.** GitHub lance parfois la publication avec retard, voire l'oublie.
  Après chaque envoi, un coup d'œil à l'onglet Actions s'impose ; au besoin, relancez « Tests et
  publication » avec « Run workflow ».
- **Une documentation toujours juste.** Chaque fonction a son article dans `src/aide/`. Quand une
  version touche une fonction existante, on relit aussi les articles concernés (accueil, premiers
  pas, visite guidée, réglages, diagnostic), et pas seulement celui de la nouveauté. Les captures
  se régénèrent depuis le banc d'essai : `npm run dev`, puis `python3 outils/captures.py`.
- **Un lanceur contre le cache.** `index.html` lit `version.json` (jamais mis en cache), puis
  charge le code de la version en ligne. Les navigateurs qui s'accrochent à une ancienne page
  (Safari, application installée sur iPhone) reçoivent donc tout de même la dernière version.
- **Une structure Grist qui ne fait que s'enrichir.** On ajoute des tables et des colonnes ; on
  n'en renomme ni n'en supprime jamais. Le widget crée lui-même ce qui manque, après accord de
  l'administrateur.
- **Le DSFR, sans y toucher.** Les modalités d'utilisation ont été acceptées (fichier
  `.dsfr.yml`) ; les « fondamentaux » (couleurs, typographie, composants) ne sont pas modifiés.
- **Aucune donnée réelle dans le dépôt.** Le dépôt est public : pas un nom de collègue, de
  directeur ou d'élu n'y figure. Les vraies données ne vivent que dans le document Grist.

## Auteur et licence

**Pilotage DPM a été conçu et développé par Clément Gagnot** (DPM, DSDEN d'Eure-et-Loir) —
clement.gagnot@ac-orleans-tours.fr.

Le code est publié sous licence libre **GNU AGPL v3 ou ultérieure** (fichier [LICENSE](LICENSE)),
complétée de conditions prévues par son article 7 et détaillées dans
[AUTEUR-ET-LICENCE.md](AUTEUR-ET-LICENCE.md). En substance :

- la mention de l'auteur et de ses coordonnées doit rester **clairement visible dans l'interface**
  de toute copie ou version modifiée (elle figure en bas de chaque page et dans « À propos ») ;
- une version modifiée doit se présenter comme telle et ne peut porter le nom « Pilotage DPM »
  sans mon accord ;
- comme l'exige l'AGPL, toute version modifiée mise à la disposition d'utilisateurs, même en
  ligne, doit publier son code source sous la même licence.

Avant toute reprise, je vous serais reconnaissant de m'écrire : je serais ravi d'en parler, et
disposé, dans le respect des règles qui s'imposent aux agents publics, à accompagner une
administration qui voudrait s'approprier l'outil.

— Clément Gagnot, DPM, DSDEN d'Eure-et-Loir
