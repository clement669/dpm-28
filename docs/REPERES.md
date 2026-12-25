# Les repères du code

Cette table est fabriquée par `node outils/reperes.mjs` : ne la modifiez pas à la main.

Chaque repère est posé dans un commentaire du code : `§DOMAINE-SUJET`, un tiret cadratin, puis sa description.
Pour vous y rendre, copiez son nom (signe « § » compris : Maj + ! sur un clavier français) et
cherchez-le avec Ctrl+F dans votre éditeur, ou Ctrl+Maj+F pour tout le projet. Chercher le seul
domaine (`§CARTE`, `§CONGES`…) fait défiler tous les repères qui s'y rapportent.

1563 repères, en 168 domaines.

## ACADEMIE

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§ACADEMIE-CARTE` | 0.45.0 : contours officiels des circonscriptions et TER (DRANE), relus au plus une fois par mois. | `src/ecrans/Carte.tsx` |
| `§ACADEMIE-CIRCONSCRIPTIONS` | Les circonscriptions de chaque commune : celles de ses écoles publiques | `src/lib/academie.ts` |
| `§ACADEMIE-EPCI` | Les zones « intercommunalité » : celle de chaque commune, d'après geo.api.gouv.fr. | `src/lib/academie.ts` |
| `§ACADEMIE-LECTURES` | Version 0.45.0 : les données ouvertes de la DRANE Centre-Val de Loire (data.gouv.fr), | `src/lib/academie.ts` |
| `§ACADEMIE-SOURCES` | Version 0.45.0 : la lecture des données ouvertes de la DRANE Centre-Val de Loire. | `src/technique/academie.ts` |
| `§ACADEMIE-TER` | Les zones « territoire éducatif rural » : une par TER, sur ses communes. | `src/lib/academie.ts` |

## ACCUEIL

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§ACCUEIL-CANDIDATS` | Les messages du jour possibles, avec leur poids selon le contexte et le ton choisi. | `src/lib/accueil.ts` |
| `§ACCUEIL-CELEBRATION` | Les confettis de la clôture d'un dossier (sauf si le poste demande de réduire les animations). | `src/components/Celebration.tsx` |
| `§ACCUEIL-DOSSIER-EN-COURS` | La ligne sur le dossier en cours : félicitations nuancées après une clôture, sinon ce qui vient. | `src/lib/accueil.ts` |
| `§ACCUEIL-EN-TETE` | L'en-tête de l'accueil : salutation, mot du jour, dossier en cours, victoires, retour d'absence. | `src/components/EnTeteAccueil.tsx` |
| `§ACCUEIL-MESSAGES` | L'accueil personnalisé : message du jour, ligne sur le dossier en cours, | `src/lib/accueil.ts` |
| `§ACCUEIL-PAGE` | L'accueil : l'en-tête personnel, les tuiles, « À faire pour moi », « Ma semaine » et les raccourcis. | `src/ecrans/Accueil.tsx` |
| `§ACCUEIL-RENDRE` | Applique la syntaxe des textes : tutoiement, accords, valeurs. | `src/lib/accueil.ts` |
| `§ACCUEIL-TIRAGE` | Le tirage au sort sans répétition, pour les messages d'accueil et les blagues. | `src/lib/tirage.ts` |
| `§ACCUEIL-VICTOIRES` | Les petites victoires du jour, lues dans le journal. | `src/lib/accueil.ts` |

## ACTIONS

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§ACTIONS-SELECTION` | 0.79.0 (souhait de Clément) : ce que le clic droit propose sur les mots | `src/lib/actionsSelection.ts` |
| `§ACTIONS-SELECTION-MENU` | 0.79.0 : le champ sous la souris, pour « Remettre en texte ». | `src/components/AlbertRediger.tsx` |

## AGENDA

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§AGENDA-ELEMENTS` | Les éléments datés du calendrier et de la frise : échéances des dossiers et des | `src/lib/agenda.ts` |
| `§AGENDA-ICS` | Les fichiers .ics de « Ajouter à mon agenda ». | `src/lib/ics.ts` |
| `§AGENDA-PISTES` | Range les éléments de la frise sur des pistes, pour qu'aucun ne chevauche son voisin. | `src/lib/agenda.ts` |
| `§AGENDA-SELECTEUR` | Le choix Liste, Calendrier ou Frise, avec sa pastille qui glisse en rebondissant. | `src/components/SelecteurAffichage.tsx` |
| `§AGENDA-VUES` | Les vues Calendrier et Frise de « Mes dossiers » et des vues Bureau. | `src/components/Agenda.tsx` |

## AGENTS

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§AGENTS-FICHES` | Les membres de la division : lecture de leurs fiches, rôles, noms, anniversaires. | `src/lib/agents.ts` |
| `§AGENTS-POSTE` | Le numéro de poste d'un collègue, et le lien qui l'appelle par MiCollab. | `src/lib/agents.ts` |
| `§AGENTS-ROLES` | Les questions de rôle : chef de division, cheffe de bureau, encadrant, administrateur. | `src/lib/agents.ts` |
| `§AGENTS-TROUVER` | La fiche d'une personne d'après son adresse (sans souci des majuscules). | `src/lib/agents.ts` |

## AIDE

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§AIDE-AFFICHAGE` | L'affichage d'un article de l'aide (aucun HTML n'y est interprété, voir §AIDE-MARKDOWN). | `src/components/Markdown.tsx` |
| `§AIDE-MARKDOWN` | Un Markdown minimal et sûr, pour la documentation intégrée. | `src/lib/markdown.ts` |
| `§AIDE-PAGE` | La documentation intégrée : le sommaire par rubrique, la recherche sans accents, l'article. | `src/ecrans/Aide.tsx` |
| `§AIDE-PANNEAU` | Le « ? » d'aide contextuelle : un extrait au survol, l'article complet dans un panneau au clic. | `src/components/Aide.tsx` |
| `§AIDE-SOMMAIRE` | Le sommaire de la documentation intégrée : un article Markdown par fonction, | `src/aide/index.ts` |
| `§AIDE-VISITE` | La visite guidée : l'écran s'assombrit, sauf l'élément présenté, et une bulle l'explique. | `src/components/Visite.tsx` |

## ALBERT

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§ALBERT` | Albert, l'IA de l'État, dans le logiciel pour Windows : le choix du modèle, la consigne | `src/lib/albert.ts` |
| `§ALBERT-COMPLETION` | La suite proposée au fil de la saisie, validée par Tab : la demande, et la réponse | `src/lib/albertCompletion.ts` |
| `§ALBERT-CONSIGNE` | La demande de résumé : la consigne, puis le document. | `src/lib/albert.ts` |
| `§ALBERT-LECTURE` | La réponse d'Albert : le JSON demandé, même entouré de texte ou de ```json. | `src/lib/albert.ts` |
| `§ALBERT-REDACTION` | Albert dans Rédiger : les demandes, et la lecture des réponses. | `src/lib/albertRedaction.ts` |
| `§ALBERT-REDACTION-DEMANDE` | Les messages envoyés à Albert. | `src/lib/albertRedaction.ts` |
| `§ALBERT-REDACTION-ECARTS` | Ce qui change, mot à mot (plus longue sous-suite commune). Au-delà de 1 500 | `src/lib/albertRedaction.ts` |
| `§ALBERT-REDACTION-LECTURE` | La réponse, débarrassée de ce qu'un modèle ajoute parfois autour du texte. | `src/lib/albertRedaction.ts` |
| `§ALBERT-RELECTURE` | Albert en relecteur discret, à côté de Grammalecte et des règles maison (§CORRECTEUR). | `src/lib/albertRelecture.ts` |
| `§ALBERT-RELECTURE-CONSTANCE` | Albert ne se contredit pas. Une IA relue deux fois peut critiquer sa propre | `src/lib/albertRelecture.ts` |

## AMELIORER

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§AMELIORER` | Version 0.97.0 : « Améliorer automatiquement » un scan ou une photo de document, | `src/lib/amelioration.ts` |
| `§AMELIORER-AUTO` | Les réglages que l'outil choisit seul, d'après l'image : | `src/lib/amelioration.ts` |
| `§AMELIORER-FICHIER` | Version 0.97.0 : un scan (PDF) ou une photo de document, amélioré d'après | `src/technique/amelioration.ts` |

## ANNUAIRE

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§ANNUAIRE-ACTUALISER` | Relit les sources (au plus une fois par jour, sauf si l'on force) et garde la copie. | `src/technique/annuaire.ts` |
| `§ANNUAIRE-ADRESSES` | Les adresses exactes des trois sources, avec les seules colonnes utiles. | `src/technique/annuaire.ts` |
| `§ANNUAIRE-ASSEMBLER` | Les fiches officielles, les maires et les corrections de l'équipe, réunis en un seul annuaire. | `src/lib/annuaire.ts` |
| `§ANNUAIRE-EDUCATION` | Un établissement de l'annuaire de l'éducation devient une fiche. | `src/lib/annuaire.ts` |
| `§ANNUAIRE-FICHE-DISPARUE` | 0.26.0 : un lien vers une fiche qui n'est plus dans l'annuaire officiel | `src/ecrans/Annuaire.tsx` |
| `§ANNUAIRE-FORMULES` | La formule d'appel accordée : « Madame la Directrice », « Monsieur le Principal »… | `src/lib/annuaire.ts` |
| `§ANNUAIRE-IMPORT-CIVILITES` | Lit un fichier des directions : colonne UAI, colonne de civilité, et éventuellement les noms. | `src/lib/annuaire.ts` |
| `§ANNUAIRE-IMPORT-FENETRE` | La fenêtre d'import des civilités des directions : lecture sur le poste, aperçu, puis écriture. | `src/components/ImportAnnuaire.tsx` |
| `§ANNUAIRE-JOLI-NOM` | Remet en forme un nom écrit en capitales, sans toucher aux sigles ni aux chiffres romains. | `src/lib/annuaire.ts` |
| `§ANNUAIRE-MAIRIES` | Une mairie de Service-Public devient une fiche. | `src/lib/annuaire.ts` |
| `§ANNUAIRE-PAGE` | L'annuaire : la recherche, la liste, et la fiche détaillée que chacun peut compléter. | `src/ecrans/Annuaire.tsx` |
| `§ANNUAIRE-PETIT-PLAN` | Le petit plan de situation des fiches de l'annuaire, sans bibliothèque. | `src/components/CarteIGN.tsx` |
| `§ANNUAIRE-PIAL-EPCI` | 0.45.0 : le PIAL (par l'établissement qui le pilote) et l'intercommunalité. | `src/ecrans/Annuaire.tsx` |
| `§ANNUAIRE-PREFIXE-SORTIE` | Lot 15 : le préfixe de sortie de la téléphonie (le « 0 » de MiCollab). | `src/technique/telephone.ts` |
| `§ANNUAIRE-RECHERCHE` | La recherche instantanée : sans accents, mot à mot, les meilleures correspondances d'abord. | `src/lib/annuaire.ts` |
| `§ANNUAIRE-REGLES` | Lot 14 : l'annuaire des établissements scolaires et des mairies d'Eure-et-Loir. | `src/lib/annuaire.ts` |
| `§ANNUAIRE-SOURCES` | Lot 14 : la lecture des sources officielles de l'annuaire. | `src/technique/annuaire.ts` |
| `§ANNUAIRE-SOUVENIRS` | Lot L : l'annuaire qui se souvient. Quand la recherche est vide, deux rangées | `src/components/SouvenirsAnnuaire.tsx` |
| `§ANNUAIRE-TELEPHONE` | Le lien d'appel d'un numéro, avec le 0 de sortie de MiCollab si le poste le demande. | `src/lib/annuaire.ts` |
| `§ANNUAIRE-TRI` | 0.33.0 : les ordres de la liste ; « pertinence » garde celui de la recherche. | `src/ecrans/Annuaire.tsx` |
| `§ANNUAIRE-VUES-POSTE` | Lot B du logiciel pour Windows : l'annuaire en liste (comme dans le widget), en | `src/ecrans/Annuaire.tsx` |

## ARCHIVES

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§ARCHIVES-ARCHIVER` | Les actions qui rangent un dossier dans Archives et le retirent des tables de travail. | `src/technique/archives.ts` |
| `§ARCHIVES-PRINCIPE` | L'archivage des années passées (lot 9). | `src/technique/archives.ts` |
| `§ARCHIVES-RESTAURER` | Recrée un dossier archivé et tout ce qui l'accompagne, en recousant les références. | `src/technique/archives.ts` |

## ARRETE

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§ARRETE` | Version 0.92.0 : l'arrêté des mesures de carte scolaire, tel que la division le signe. | `src/lib/arrete.ts` |
| `§ARRETE-DECHARGES` | Les décharges de direction que les mesures de postes appellent et que | `src/lib/arreteMesures.ts` |
| `§ARRETE-FENETRE` | Version 0.92.0 : la fenêtre « Arrêté et courriers aux maires ». | `src/components/ArreteCS.tsx` |
| `§ARRETE-MESURES` | Version 0.92.0 : des mesures décidées (§MESURES-DECIDEES) aux lignes de l'arrêté | `src/lib/arreteMesures.ts` |
| `§ARRETE-TEXTES` | Les textes de l'arrêté, réglables une fois et gardés d'une année sur l'autre. | `src/lib/arrete.ts` |
| `§ARRETE-XLSX` | Version 0.92.0 : le classeur de l'arrêté, à la mise en page de la division. | `src/lib/arreteXlsx.ts` |
| `§ARRETE-XLSX-FEUILLE` | Une feuille : des lignes de cellules stylées, des fusions, une mise en page. | `src/lib/arreteXlsx.ts` |
| `§ARRETE-XLSX-STYLES` | Les styles, déclarés par leur sens ; je les numérote à la volée. | `src/lib/arreteXlsx.ts` |

## AUTEUR

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§AUTEUR-MENTION` | La mention d'auteur de l'outil, en un seul endroit. | `src/lib/auteur.ts` |
| `§AUTEUR-PIED` | Mention d'auteur exigée par la licence (AGPL v3, article 7) : à laisser visible. | `src/App.tsx` |
| `§AUTEUR-PIED-STYLE` | la mention d'auteur, sur sa propre ligne, lisible sans être criarde. | `src/styles/app.css` |

## AVANCEMENT

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§AVANCEMENT-DIFFERE` | La règle des 3 secondes : la logique. | `src/lib/differe.ts` |
| `§AVANCEMENT-MINUTEURS` | Les minuteurs de la règle des 3 secondes, côté interface. | `src/hooks/useDifferes.ts` |
| `§AVANCEMENT-SELECTEUR` | Le choix de l'avancement, et le cercle qui se vide pendant les 3 secondes d'annulation. | `src/components/SelecteurAvancement.tsx` |

## BANC

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§BANC-ACTIONS` | Les actions Grist simulées : AddRecord, BulkAddRecord, UpdateRecord, RemoveRecord, AddTable… | `banc-essai/banc.ts` |
| `§BANC-ARRETE` | Essai de l'arrêté et des courriers aux maires (version 0.92.0) : onglet Mesures, fenêtre | `outils/banc/essai_arrete.py` |
| `§BANC-BALAYAGE` | 0.82.0 (passe qualité) : faire le tour de toutes les pages et en rapporter ce qui cloche. | `outils/banc/balayage.py` |
| `§BANC-BRANCHER` | Relie un widget (une iframe) au faux document, au nom d'une personne. | `banc-essai/banc.ts` |
| `§BANC-CALCULER` | Le tableur (version 0.111.0), de bout en bout : saisir, pointer une plage, recopier, trier, | `outils/banc/essai_calculer.py` |
| `§BANC-CALCULER-ALBERT` | Demander une formule à Albert (version 0.118.0), réponses simulées. Le volet complet n'existe | `outils/banc/essai_calculer_albert.py` |
| `§BANC-CALCULER-DEUX` | Calculer à plusieurs (version 0.112.0) : deux postes côte à côte sur le même classeur. Se voir, | `outils/banc/essai_calculer_deux.py` |
| `§BANC-CALCULER-DOCUMENT` | Un tableau du tableur dans Rédiger (version 0.117.0) : nouveau document lié, avis et mise à | `outils/banc/essai_calculer_document.py` |
| `§BANC-CALCULER-ECOLES` | L'annuaire dans le tableur (version 0.115.0) : liste selon des critères, colonnes complétées, | `outils/banc/essai_calculer_ecoles.py` |
| `§BANC-CALCULER-GESTES` | Le lot « gestes du quotidien » du tableur (version 0.113.0) : couleurs assorties, bordures, | `outils/banc/essai_calculer_gestes.py` |
| `§BANC-CALCULER-GRAPHIQUE` | Les graphiques du tableur (version 0.119.0). | `outils/banc/essai_calculer_graphique.py` |
| `§BANC-CALCULER-TABLEAUX` | Les tableaux et les rabats du tableur (version 0.114.0) : proposition en un clic, réglages, | `outils/banc/essai_calculer_tableaux.py` |
| `§BANC-CALCULER-VERIFIER` | Formules en français courant et volet « Résumer et vérifier » (version 0.116.0). | `outils/banc/essai_calculer_verifier.py` |
| `§BANC-CALCULER-VUES` | Les vues enregistrées du tableur (version 0.120.0). | `outils/banc/essai_calculer_vues.py` |
| `§BANC-CAMPAGNES` | Essai de la version 0.91.0 (§CAMPAGNES) : la campagne fictive du dossier « Enquête | `outils/banc/essai_campagnes.py` |
| `§BANC-CLASSEUR-FIDELE` | « Convertir un document » sur un classeur Excel (version 0.110.0) : vers | `outils/banc/essai_classeur_fidele.py` |
| `§BANC-CLASSEURS` | Un classeur fictif, tel que l'outil les range : des effectifs par école, avec formules, | `banc-essai/banc.ts` |
| `§BANC-ESSAI` | Le banc d'essai : un faux document Grist, dans le navigateur, pour essayer le | `banc-essai/banc.ts` |
| `§BANC-ETATS` | Les états de départ, du document vide au document « complet » de démonstration. | `banc-essai/banc.ts` |
| `§BANC-EXEMPLE` | Un script d'essai type (version 0.43.0) : ouvrir le banc, aller sur la carte scolaire, | `outils/banc/exemple_courbes.py` |
| `§BANC-FORMULAIRE` | 0.96.0 : fabrique le PDF fictif du banc d'essai pour « Créer un formulaire PDF » | `outils/banc/formulaire-fictif.mjs` |
| `§BANC-MAIL` | Un serveur de courriel simulé, pour la boîte mail du logiciel (§MAIL-PAGE) : deux boîtes, leurs | `banc-essai/mail.ts` |
| `§BANC-PIECES-JOINTES` | Les pièces jointes et le téléchargement simulés du banc d'essai. | `vite.config.ts` |
| `§BANC-POSTE` | Le logiciel pour Windows au banc : avec « npm run dev -- --mode poste », l'outil se croit | `banc-essai/banc.ts` |
| `§BANC-PROCEDURES` | Trois procédures fictives. La première a un vrai journal (trois personnes, trois | `banc-essai/banc.ts` |
| `§BANC-RAPPROCHER` | « Rapprocher deux tableaux » (version 0.109.0) dans un navigateur piloté : les deux | `outils/banc/essai_rapprocher.py` |
| `§BANC-SOURCES` | Les sources publiques simulées, pour essayer l'outil dans un navigateur piloté (Playwright). | `outils/banc/sources.py` |

## BARRE

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§BARRE-HAUTE` | La barre du haut : le menu et le nom de l'outil, puis la pause, la cloche, les paramètres | `src/components/BarreHaute.tsx` |
| `§BARRE-MENU` | Lot I : le menu, à gauche. Le bouton à trois traits devient une croix quand le menu est | `src/components/BarreHaute.tsx` |
| `§BARRE-PARAMETRES` | Lot I (0.61.0) : sous l'écrou, les seuls paramètres. Les liens vers les pages | `src/components/BarreHaute.tsx` |
| `§BARRE-PARAMETRES-GROUPES` | Version 0.29.6 : le plan du site, rangé en familles. | `src/components/BarreHaute.tsx` |
| `§BARRE-SORTIE` | 0.86.0 : le panneau qu'on vient de fermer reste un instant, le temps de repartir. | `src/components/BarreHaute.tsx` |

## BOITE

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§BOITE-ALLEGER` | Version 0.22.0 : un PDF trop lourd pour un courriel (§BOITE-PDF-ALLEGER). | `src/outils/Alleger.tsx` |
| `§BOITE-AMELIORER` | Version 0.97.0 : améliorer un scan ou une photo de document. À l'ouverture, | `src/outils/Ameliorer.tsx` |
| `§BOITE-ANNOTER` | Version 0.22.0 : un filigrane en diagonale (« Document de travail »…) et la | `src/outils/Annoter.tsx` |
| `§BOITE-ANNOTER-IMAGE` | Version 0.101.0 : « Annoter une image » (§IMAGE-ANNOTER). On colle une capture | `src/outils/AnnoterImage.tsx` |
| `§BOITE-ANNUAIRE` | Version 0.24.1 : la logique de la famille « Annuaire » de la boîte à outils. | `src/lib/annuaireOutils.ts` |
| `§BOITE-ANNUAIRE-CHAMPS` | Les colonnes qu'on peut tirer de l'annuaire, dans l'ordre d'un tableau. | `src/lib/annuaireOutils.ts` |
| `§BOITE-ANNUAIRE-COLONNES` | La colonne qui contient le plus d'UAI (au moins un tiers des lignes), ou -1. | `src/lib/annuaireOutils.ts` |
| `§BOITE-ANNUAIRE-COMMUN` | Version 0.24.1 : ce que partagent les outils de la famille « Annuaire » : | `src/outils/annuaire.tsx` |
| `§BOITE-ANNUAIRE-RAPPROCHER` | L'établissement d'une ligne de tableau : par l'UAI d'abord (sûr), | `src/lib/annuaireOutils.ts` |
| `§BOITE-ASSEMBLER` | Version 0.22.0 : plusieurs PDF ou images en un seul PDF (§BOITE-PDF-ASSEMBLER). | `src/outils/Assembler.tsx` |
| `§BOITE-BARRE` | Version 0.22.0 : la boîte à outils, toujours à portée de main. | `src/components/BoiteAOutils.tsx` |
| `§BOITE-CATALOGUE` | Version 0.22.0 : le catalogue de la boîte à outils (0.22.1 : dates et délais, | `src/lib/boiteOutils.ts` |
| `§BOITE-CHERCHABLE` | Version 0.22.0 : rendre un PDF (ou une image) cherchable, hors de tout dossier. | `src/outils/Cherchable.tsx` |
| `§BOITE-COLLER` | 0.101.0 : coller une image (Ctrl + V), par exemple une capture d'écran faite avec | `src/outils/commun.tsx` |
| `§BOITE-COMMUN` | Version 0.22.0 : les pièces communes aux écrans de la boîte à outils. | `src/outils/commun.tsx` |
| `§BOITE-COMPARER` | Ce qui n'est que dans la première liste, que dans la seconde, dans les deux. | `src/lib/listes.ts` |
| `§BOITE-CONTENU` | Le contenu de la boîte, dans le panneau comme sur la page. | `src/components/BoiteAOutils.tsx` |
| `§BOITE-CONVERTIR` | Version 0.99.0 : « Convertir un document ». On dépose un fichier ; l'outil | `src/outils/Convertir.tsx` |
| `§BOITE-COORDONNEES` | Version 0.22.0 : les adresses électroniques, numéros de téléphone et UAI | `src/lib/coordonnees.ts` |
| `§BOITE-COPIER` | Version 0.22.1 : un bouton « Copier » qui dit « Copié » deux secondes. | `src/outils/Copier.tsx` |
| `§BOITE-CSV-DECODER` | Les octets d'un fichier texte, en texte : UTF-8 s'il en est (avec ou sans | `src/lib/listes.ts` |
| `§BOITE-CSV-ECRIRE` | Des lignes en CSV, au séparateur voulu (point-virgule par défaut, comme Excel en France). | `src/lib/listes.ts` |
| `§BOITE-CSV-LIRE` | Un CSV en lignes de cellules (guillemets doublés, retours à la ligne entre guillemets). | `src/lib/listes.ts` |
| `§BOITE-DATES` | Version 0.22.0 : les dates d'une note (calendrier DGESCO, circulaire…), relevées | `src/outils/Dates.tsx` |
| `§BOITE-DECOUPER` | Version 0.22.0 : extraire des pages, ou faire un fichier par page ou par lot | `src/outils/Decouper.tsx` |
| `§BOITE-DEDOUBLONNER` | Les lignes d'un tableau, sans les doublons sur les colonnes choisies | `src/lib/listes.ts` |
| `§BOITE-DELAIS` | Version 0.22.1 : les calculs de dates de la boîte à outils (jours ouvrés, | `src/lib/delais.ts` |
| `§BOITE-DEPOT` | La zone où l'on dépose (ou choisit) les fichiers à traiter. | `src/outils/commun.tsx` |
| `§BOITE-DRAPEAU` | Version 0.98.0 : rendre ses couleurs au drapeau du bloc-marque d'un document | `src/outils/Recolorer.tsx` |
| `§BOITE-ECHEANCE` | Une date à N jours, jours ouvrés, semaines ou mois d'une autre, après ou | `src/lib/delais.ts` |
| `§BOITE-ECRITURE` | Version 0.22.1 : les petits outils de rédaction (nombres et dates en toutes | `src/lib/ecriture.ts` |
| `§BOITE-EN-SERIE` | 0.96.0 : les outils qui savent travailler sans écran, donc sur plusieurs fichiers | `src/lib/boiteOutils.ts` |
| `§BOITE-ENSUITE` | 0.95.0 (souhait de Clément : « jonction des outils ») : le résultat d'un outil passe à un | `src/outils/commun.tsx` |
| `§BOITE-FIL` | Le fil des étapes d'un enchaînement : chaque étape faite se rouvre d'un clic, avec le fichier | `src/components/BoiteAOutils.tsx` |
| `§BOITE-FORMULAIRE` | Version 0.96.0 : faire d'un PDF ordinaire un formulaire à remplir. | `src/outils/Formulaire.tsx` |
| `§BOITE-FUSIONNER` | Plusieurs tableaux (première ligne = en-têtes) mis bout à bout : les colonnes | `src/lib/listes.ts` |
| `§BOITE-IMAGE-MASQUER` | Des zones d'une image recouvertes pour de bon : en noir, ou floutées par | `src/technique/retouche.ts` |
| `§BOITE-IMAGE-REDUIRE` | Réduire, convertir, pivoter. | `src/technique/retouche.ts` |
| `§BOITE-IMAGES` | Version 0.24.0 : réduire, convertir, pivoter, détourer une signature, masquer une | `src/technique/retouche.ts` |
| `§BOITE-IMAGES-CALCULS` | Version 0.24.0 : les calculs de la famille « Images » de la boîte à | `src/lib/retouche.ts` |
| `§BOITE-JOURS-OUVRES` | Les jours entre deux dates, bornes comprises, détaillés. | `src/lib/delais.ts` |
| `§BOITE-LETTRES` | Un nombre entier en toutes lettres, selon l'orthographe traditionnelle (traits | `src/lib/ecriture.ts` |
| `§BOITE-LISTE` | Version 0.22.2 : une liste quelconque (communes, écoles, adresses) mise au même | `src/lib/ecriture.ts` |
| `§BOITE-LISTES` | Version 0.24.0 : la logique de la famille « Listes et fichiers » de la boîte à | `src/lib/listes.ts` |
| `§BOITE-LISTES-CLE` | La forme de comparaison d'une valeur. | `src/lib/listes.ts` |
| `§BOITE-MASQUER` | Version 0.22.0 : effacer pour de bon des données avant un envoi | `src/outils/Masquer.tsx` |
| `§BOITE-NOMS` | Une liste de noms mise au même format. Le nom de famille est reconnu à ses | `src/lib/ecriture.ts` |
| `§BOITE-OUTIL-ADRESSE` | Version 0.22.1 : le bloc d'adresse, la formule d'appel et la formule de | `src/outils/Adresse.tsx` |
| `§BOITE-OUTIL-AGE` | Version 0.22.1 : l'âge à une date (au 31 décembre de l'année, pour la | `src/outils/AgeSemaine.tsx` |
| `§BOITE-OUTIL-COMPARER` | Version 0.24.0 : deux listes collées (une colonne d'Excel, une liste de | `src/outils/Comparer.tsx` |
| `§BOITE-OUTIL-COMPLETER` | Version 0.24.1 : un tableau d'établissements (une liste d'UAI reçue, des | `src/outils/CompleterTableau.tsx` |
| `§BOITE-OUTIL-COMPTER` | Version 0.22.1 : mots, caractères, phrases d'un texte, et ce qu'il reste | `src/outils/Compter.tsx` |
| `§BOITE-OUTIL-CONVERTIR` | Version 0.24.0 : un CSV en classeur Excel, ou une feuille d'un classeur | `src/outils/ConvertirTableau.tsx` |
| `§BOITE-OUTIL-DEDOUBLONNER` | Version 0.24.0 : les lignes en double d'un tableau, repérées sur les | `src/outils/Dedoublonner.tsx` |
| `§BOITE-OUTIL-ECHEANCE` | Version 0.22.1 : une échéance (« deux mois à compter de la | `src/outils/Echeance.tsx` |
| `§BOITE-OUTIL-FUSIONNER` | Version 0.24.0 : plusieurs fichiers de même nature (les réponses de | `src/outils/Fusionner.tsx` |
| `§BOITE-OUTIL-IMAGE-MASQUER` | Version 0.24.0 : recouvrir pour de bon une zone d'une image (un nom | `src/outils/ImageMasquer.tsx` |
| `§BOITE-OUTIL-IMAGE-REDUIRE` | Version 0.24.0 : des photos trop lourdes pour un courriel ou pour | `src/outils/ImageReduire.tsx` |
| `§BOITE-OUTIL-LETTRES` | Version 0.22.1 : un nombre, un montant ou une date en toutes lettres, | `src/outils/EnLettres.tsx` |
| `§BOITE-OUTIL-LISTE-ETAB` | Version 0.24.1 : une liste d'écoles, de collèges, de lycées ou de | `src/outils/ListeEtablissements.tsx` |
| `§BOITE-OUTIL-NOMS` | Version 0.22.1 : une liste (une ligne par élément) mise au même format, triée | `src/outils/Noms.tsx` |
| `§BOITE-OUTIL-OUVRES` | Version 0.22.1 : les jours ouvrés entre deux dates, bornes comprises, | `src/outils/JoursOuvres.tsx` |
| `§BOITE-OUTIL-RAPPROCHER` | Version 0.109.0 : « Rapprocher deux tableaux » (première étape de la suite | `src/outils/Rapprocher.tsx` |
| `§BOITE-OUTIL-RELIRE` | Version 0.22.1 : relire un texte collé (un message, un paragraphe d'une | `src/outils/Relire.tsx` |
| `§BOITE-OUTIL-SECTEUR` | Version 0.24.1 : la réponse rapide à deux questions fréquentes au | `src/outils/CollegeSecteur.tsx` |
| `§BOITE-OUTIL-SIGLES` | Version 0.22.1 : les sigles de l'Éducation nationale, dans les deux sens | `src/outils/Sigles.tsx` |
| `§BOITE-OUTIL-SIGNATURE` | Version 0.24.0 : une signature ou un tampon scanné (ou photographié), | `src/outils/Signature.tsx` |
| `§BOITE-OUTIL-VACANCES` | Version 0.22.1 : les vacances scolaires des zones A, B et C et les jours | `src/outils/Vacances.tsx` |
| `§BOITE-OUTIL-ZIP` | Version 0.24.0 : plusieurs fichiers en une seule archive ZIP (une pièce jointe | `src/outils/Zip.tsx` |
| `§BOITE-OUTILS` | Version 0.22.0 : les écrans des outils, chargés seulement quand on les ouvre | `src/outils/index.tsx` |
| `§BOITE-OUVRIR` | 0.103.0 : ouvrir la boîte à outils d'ailleurs, un fichier en main (une pièce jointe d'un courriel). | `src/components/BoiteAOutils.tsx` |
| `§BOITE-PAGE` | Version 0.22.0 : la boîte à outils en page (#/outils), pour les écrans étroits, le | `src/ecrans/Outils.tsx` |
| `§BOITE-PAGES` | Version 0.22.0 : les numéros de pages tels qu'on les tape (« 1-3, 5, 8- »). | `src/lib/pages.ts` |
| `§BOITE-PDF` | Version 0.22.0 : les travaux sur les PDF de la boîte à outils. | `src/technique/pdfOutils.ts` |
| `§BOITE-PDF-ALLEGER` | Un PDF « numérique » est réenregistré, sans perte (le texte reste du texte). | `src/technique/pdfOutils.ts` |
| `§BOITE-PDF-AMELIORER` | Version 0.32.0 : la couleur fidèle (ou les niveaux de gris) d'un document | `src/technique/pdfOutils.ts` |
| `§BOITE-PDF-ANNOTER` | Un filigrane en diagonale, et la numérotation des pages. | `src/technique/pdfOutils.ts` |
| `§BOITE-PDF-ASSEMBLER` | Des PDF et des images, dans l'ordre donné, en un seul PDF. | `src/technique/pdfOutils.ts` |
| `§BOITE-PDF-EXTRAIRE` | Les pages choisies (numérotées à partir de 1), dans l'ordre donné. | `src/technique/pdfOutils.ts` |
| `§BOITE-PDF-MASQUER` | Un masquage qui efface pour de bon. Poser un rectangle noir sur un PDF ne | `src/technique/pdfOutils.ts` |
| `§BOITE-PDF-NETTETE` | Version 0.44.0 : l'accentuation « forte », pour une photo un peu floue ou | `src/technique/pdfOutils.ts` |
| `§BOITE-PDF-PAGES-PHOTOS` | Version 0.44.0 : chaque page d'un PDF (un scan, des photos mises en | `src/technique/pdfOutils.ts` |
| `§BOITE-PDF-PHOTOS` | Une photo de feuille, remise à plat d'après ses quatre coins (haut gauche, | `src/technique/pdfOutils.ts` |
| `§BOITE-PDF-REORGANISER` | Un nouvel ordre de pages, chacune avec un quart de tour éventuel. | `src/technique/pdfOutils.ts` |
| `§BOITE-PDF-ROGNER` | Version 0.44.0 : rogne chaque page d'après son cadre (§ROGNAGE), sans | `src/technique/pdfOutils.ts` |
| `§BOITE-PDF-VIGNETTES` | Les pages en petites images, pour les choisir, les ranger, les masquer. | `src/technique/pdfOutils.ts` |
| `§BOITE-PERSPECTIVE` | Version 0.22.0 : une feuille photographiée de biais, remise à plat. | `src/lib/perspective.ts` |
| `§BOITE-PHOTOS` | Version 0.22.0 : des photos de documents prises au téléphone, en un PDF propre | `src/outils/Photos.tsx` |
| `§BOITE-PLANCHE` | Version 0.101.0 : « Planche d'images » (§IMAGE-PLANCHE). On dépose (ou colle) des | `src/outils/Planche.tsx` |
| `§BOITE-PROPOSER` | Les outils qui conviennent à des fichiers déposés sur la boîte : chacun doit | `src/lib/boiteOutils.ts` |
| `§BOITE-RECETTES` | Une suite d'outils enregistrée par l'agent (« Scan pour envoi »), rejouée d'un geste. | `src/lib/boiteOutils.ts` |
| `§BOITE-RELEVE` | Version 0.22.0 : les adresses électroniques, téléphones et UAI d'un document, | `src/outils/Coordonnees.tsx` |
| `§BOITE-REORGANISER` | Version 0.22.0 : les pages en vignettes, à déplacer (en les glissant, ou avec | `src/outils/Reorganiser.tsx` |
| `§BOITE-RESULTAT` | Le fichier produit : son nom, son poids, le bouton pour le télécharger. | `src/outils/commun.tsx` |
| `§BOITE-RETOUCHER` | Version 0.100.0 : retoucher un PDF (§RETOUCHE-PDF). On clique sur un mot (Maj + | `src/outils/Retoucher.tsx` |
| `§BOITE-ROGNER` | Version 0.44.0 : rogner un PDF. Un cadre se pose sur l'aperçu de la page (ses | `src/outils/Rogner.tsx` |
| `§BOITE-SIGNATURE` | Une signature ou un tampon scanné sur fond transparent, rogné au plus près, | `src/technique/retouche.ts` |
| `§BOITE-SIGNATURE-ALPHA` | L'opacité d'un pixel de signature ou de tampon scanné, d'après sa | `src/lib/retouche.ts` |
| `§BOITE-TABLEAU` | Version 0.22.0 : le tableau d'une page, hors de tout dossier. Même lecture que | `src/outils/Tableau.tsx` |
| `§BOITE-TABLEAUX-COMMUN` | Version 0.24.0 : les pièces communes aux outils qui partent d'un | `src/outils/tableaux.tsx` |
| `§BOITE-TABLEURS` | Version 0.24.0 : lire un tableau déposé dans la boîte à outils, qu'il soit un | `src/technique/tableurs.ts` |
| `§BOITE-TEXTE` | Version 0.22.0 : le texte d'un scan, d'une photo ou d'un PDF, à copier ou à | `src/outils/Texte.tsx` |
| `§BOITE-TEXTE-AUTO` | Version 0.32.0 : tout PDF produit par la boîte à outils dont des pages n'ont | `src/outils/commun.tsx` |

## BULLE

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§BULLE-FLOTTANTE` | Version 0.21.0 : une petite fenêtre accrochée à un élément (le calendrier de la | `src/components/BulleFlottante.tsx` |

## CALCUL

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§CALCUL` | Version 0.109.0 : le moteur de calcul de l'outil, derrière une porte à nous. | `src/technique/calcul.ts` |
| `§CALCUL-ARBRE` | Version 0.111.0 : une formule lue comme un arbre d'opérations, prête à être calculée | `src/lib/calcul/ast.ts` |
| `§CALCUL-ATTENTE` | Les formules encore à calculer dans une plage. Rangées par colonne puis par ligne au début du | `src/lib/calcul/moteur.ts` |
| `§CALCUL-CATALOGUE` | Version 0.111.0 : les fonctions du tableur expliquées en français, pour l'assistant, la | `src/lib/calcul/catalogue.ts` |
| `§CALCUL-CATALOGUE-CHERCHER` | Les fonctions qui répondent à quelques mots : leur nom d'abord, puis leur explication. | `src/lib/calcul/catalogue.ts` |
| `§CALCUL-CONTROLE` | Les formules du classeur, recalculées par le moteur et comparées à ce qu'on annonce. | `src/technique/calcul.ts` |
| `§CALCUL-CRITERE` | « >10 », « <>fait », « Ferry* » : le test d'un NB.SI, d'un SOMME.SI. | `src/lib/calcul/valeurs.ts` |
| `§CALCUL-DEMANDE-TABLEAU` | Cette formule peut-elle remplir plusieurs cases, ou faire travailler une fonction | `src/lib/calcul/evaluer.ts` |
| `§CALCUL-DYNAMIQUES` | Les fonctions qui remplissent plusieurs cases | `src/lib/calcul/fonctionsPlages.ts` |
| `§CALCUL-EVALUER` | Version 0.111.0 : le résultat d'une formule, lue comme un arbre (§CALCUL-ARBRE). | `src/lib/calcul/evaluer.ts` |
| `§CALCUL-EXPLIQUER` | Version 0.111.0 : une formule dite en une phrase (« Cherche D2 dans… et rapporte… »). | `src/lib/calcul/expliquer.ts` |
| `§CALCUL-EXPLIQUER-PHRASE` | La phrase, ou "" si la formule n'en gagne pas (trop simple, trop longue, fausse). | `src/lib/calcul/expliquer.ts` |
| `§CALCUL-FONCTIONS-PLAGES` | Version 0.111.0 : les fonctions qui reçoivent des plages : totaux et | `src/lib/calcul/fonctionsPlages.ts` |
| `§CALCUL-FONCTIONS-SIMPLES` | Version 0.111.0 : les fonctions qui travaillent valeur par valeur : nombres, | `src/lib/calcul/fonctionsSimples.ts` |
| `§CALCUL-INDEX` | Une colonne classée par valeur, gardée tant que rien n'y change. | `src/lib/calcul/moteur.ts` |
| `§CALCUL-MOTEUR` | Version 0.111.0 : le moteur de calcul du tableur. Il sait quelle formule dépend de quelle | `src/lib/calcul/moteur.ts` |
| `§CALCUL-REGISTRE` | Version 0.111.0 : le registre des fonctions du tableur, et les trois façons d'en écrire | `src/lib/calcul/registre.ts` |
| `§CALCUL-SI-ENS` | NB.SI, SOMME.SI.ENS et leurs cousines | `src/lib/calcul/fonctionsPlages.ts` |
| `§CALCUL-VALEURS` | Version 0.111.0 : ce que manipule le moteur de calcul : une valeur seule, un tableau de | `src/lib/calcul/valeurs.ts` |

## CALENDRIER

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§CALENDRIER-ACTUALISER` | Relit le calendrier officiel (une fois par jour au plus, sauf si l'on force). | `src/technique/calendrierScolaire.ts` |
| `§CALENDRIER-BARRES` | Version 0.90.0 : dans le calendrier de la division, une absence de plusieurs | `src/lib/barresAbsences.ts` |
| `§CALENDRIER-EVENEMENT` | Le détail et la saisie d'un événement du calendrier (visio, courriel, agenda compris). | `src/components/FenetreEvenement.tsx` |
| `§CALENDRIER-JEU-DE-DONNEES` | Lot 13 : la conversion du calendrier scolaire officiel en vacances de l'outil. | `src/lib/calendrierScolaire.ts` |
| `§CALENDRIER-OFFICIEL` | Lot 13 : le calendrier scolaire officiel, lu sur data.education.gouv.fr. | `src/technique/calendrierScolaire.ts` |
| `§CALENDRIER-PAGE` | Le calendrier de la division : événements, absences, échéances, fériés et vacances. | `src/ecrans/Calendrier.tsx` |
| `§CALENDRIER-ZONES` | Version 0.22.1 : les vacances d'une zone (A, B ou C) pour une année scolaire, | `src/lib/calendrierScolaire.ts` |

## CAMPAGNES

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§CAMPAGNES` | Version 0.91.0 (piste 3 du 15 déc.) : les campagnes auprès des écoles. | `src/lib/campagnes.ts` |
| `§CAMPAGNES-AJOUT` | Les lignes à créer pour des destinataires choisis : une par fiche, sans doublon | `src/lib/campagnes.ts` |
| `§CAMPAGNES-BLOC` | Version 0.91.0 : le bloc « Campagnes » de la fiche d'un dossier (§CAMPAGNES). | `src/components/Campagnes.tsx` |
| `§CAMPAGNES-CANAL` | Un message prêt à partir, quel que soit le canal. | `src/lib/campagnes.ts` |
| `§CAMPAGNES-CANAL-EML` | Le canal du navigateur : un brouillon .eml par destinataire (§COURRIEL-EML), | `src/components/Campagnes.tsx` |
| `§CAMPAGNES-DEPOT` | Une réponse arrivée : jointe au dossier, puis la ligne passe à « reçue ». | `src/components/Campagnes.tsx` |
| `§CAMPAGNES-DOSSIER` | L'avancement des campagnes ouvertes d'un dossier, additionnées (pour sa carte). | `src/lib/campagnes.ts` |
| `§CAMPAGNES-ETAT` | Répondu l'emporte ; sinon relancé dès la première relance ; sinon pas encore. | `src/lib/campagnes.ts` |
| `§CAMPAGNES-FENETRE` | Lancer une campagne (titre, ce que l'on attend, date de réponse, destinataires | `src/components/Campagnes.tsx` |
| `§CAMPAGNES-MESSAGERIE` | Le point de branchement de la future messagerie intégrée : pour un | `src/lib/campagnes.ts` |
| `§CAMPAGNES-RECONNAITRE` | À quel destinataire de la campagne revient une réponse ? Dans l'ordre : | `src/lib/campagnes.ts` |
| `§CAMPAGNES-RELANCE-FENETRE` | « Relancer les 12 qui n'ont pas répondu » : le message proposé, à | `src/components/Campagnes.tsx` |
| `§CAMPAGNES-RELANCE-MODELE` | Le message de relance proposé, à relire et modifier avant l'envoi. | `src/lib/campagnes.ts` |

## CAPTURES

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§CAPTURES` | Les captures d'écran de la documentation intégrée (public/aide/captures). | `outils/captures.py` |

## CARTE

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§CARTE-ADRESSE-OU-PAS` | Une adresse se reconnaît à un numéro ou à un type de voie ; seule celle-ci part vers la BAN. | `src/lib/carte.ts` |
| `§CARTE-AGRANDIR` | Menu de gauche rabattable, carte en plein écran avec le menu flottant et déplaçable. | `src/ecrans/Carte.tsx` |
| `§CARTE-ANCIENNES-COMMUNES` | Les anciennes communes (déléguées, associées), pour lire les fichiers d'avant les fusions. | `src/technique/geo.ts` |
| `§CARTE-APLAT-ZOOM` | 0.45.1 : quand un même territoire occupe au moins 90 % de la vue, l'à-plat de la couche | `src/ecrans/Carte.tsx` |
| `§CARTE-BAN` | Cherche une adresse dans la Base Adresse Nationale, limitée à la commune reconnue. | `src/technique/geo.ts` |
| `§CARTE-CALCULS` | Lot 15 : les calculs géographiques, purs et testés. | `src/lib/geo.ts` |
| `§CARTE-COMMANDES` | Menu rabattable et plein écran (§STYLE-CARTE-AGRANDIR). | `src/ecrans/Carte.tsx` |
| `§CARTE-COMMUNE-CITEE` | La commune d'Eure-et-Loir citée dans une adresse tapée, pour limiter la recherche de la BAN. | `src/lib/geo.ts` |
| `§CARTE-COMMUNES` | Charge les contours des communes (au plus une fois par mois, sauf si l'on force). | `src/technique/geo.ts` |
| `§CARTE-COUVERTURE` | 0.45.1 : la part de la vue occupée par le territoire le plus présent (0 à 1). | `src/lib/academie.ts` |
| `§CARTE-EVOLUTION` | Version 0.37.0 (lot 22) : l'évolution des écoles sur la carte. | `src/lib/evolutionCarte.ts` |
| `§CARTE-LIENS` | Lit la fin d'un lien vers la carte : « fiche/… », « commune/…[/couche] », « zone/couche/… ». | `src/lib/carte.ts` |
| `§CARTE-LIRE-COMMUNES` | Le GeoJSON de geo.api.gouv.fr devient une liste de communes aux contours simplifiés (≈ 30 m). | `src/lib/geo.ts` |
| `§CARTE-PAGE` | L'outil Carte (lot 15 bis) : la carte pleine page et son panneau. | `src/ecrans/Carte.tsx` |
| `§CARTE-PLUS-PROCHES` | Les établissements les plus proches d'un point, à vol d'oiseau. | `src/lib/geo.ts` |
| `§CARTE-REGLES` | Lot 15 bis : les règles de l'outil Carte, sans interface. | `src/lib/carte.ts` |
| `§CARTE-REPERE-VUE` | La vue du moment, comme repère : centre, zoom, zones, catégories, sélection. | `src/ecrans/Carte.tsx` |
| `§CARTE-SCOLAIRE` | Version 0.34.0 (lot 22) : les règles de la page « Carte scolaire ». | `src/lib/carteScolaire.ts` |
| `§CARTE-SCOLAIRE-MOUVEMENTS` | Version 0.35.4 : les écoles ouvertes et fermées sur une période. | `src/lib/carteScolaire.ts` |
| `§CARTE-SCOLAIRE-PAGE` | Version 0.34.0 (lot 22) : la page « Carte scolaire ». | `src/ecrans/CarteScolaire.tsx` |
| `§CARTE-SCOLAIRE-REGLAGES` | Les réglages de la page, communs à l'équipe (l'administrateur les modifie). | `src/ecrans/CarteScolaire.tsx` |
| `§CARTE-SCOLAIRE-RPI` | Les RPI d'une rentrée de constat, une ligne par RPI : les écoles qui le | `src/lib/carteScolaire.ts` |
| `§CARTE-SCOLAIRE-STATISTIQUES` | Les chiffres de l'ensemble filtré, à la rentrée de référence. | `src/lib/carteScolaire.ts` |
| `§CARTE-SIMPLIFIER` | La simplification de Douglas-Peucker, sans récursion : un contour allégé de ses points superflus. | `src/lib/geo.ts` |
| `§CARTE-SOURCES` | Lot 15 : les communes d'Eure-et-Loir et la recherche d'adresses. | `src/technique/geo.ts` |
| `§CARTE-SURVOL-PROCHE` | Très près (zoom 12 et plus), une zone couvre souvent toute la vue : la colorer au | `src/ecrans/Carte.tsx` |
| `§CARTE-VOISINAGES` | Les communes voisines, à 150 m près, pour que deux zones contiguës n'aient pas la même couleur. | `src/lib/geo.ts` |

## CHAMP

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§CHAMP-A-REMPLIR` | 0.76.0 (souhait de Clément) : « né le [date de naissance] ». Bien visible ; un clic | `src/components/EditeurCourrier.tsx` |
| `§CHAMP-A-REMPLIR-BANDEAU` | 0.77.0 (idées de Clément) : | `src/components/ChampsARemplir.tsx` |
| `§CHAMP-AUTEUR` | 0.76.0 (souhait de Clément) : l'auteur du document, pour les champs qui le concernent | `src/lib/publipostage.ts` |
| `§CHAMP-AUTEUR-LIEN` | 0.76.0 : l'auteur d'un document (§CHAMP-AUTEUR), tiré de la fiche Agents. | `src/components/AuteurDocument.ts` |
| `§CHAMP-COURRIELS` | Version 0.53.0 : l'onglet « Courriels ». Un objet et un message à part, qui | `src/components/PublipostageEcrit.tsx` |
| `§CHAMP-EN-DUR` | Les valeurs d'un tableur écrites en toutes lettres dans un texte (« 24 élèves » | `src/lib/tableurDocument.ts` |
| `§CHAMP-EN-DUR-ECRIT` | « En faire une variable ? » : dans un document rempli pour un destinataire | `src/components/PublipostageEcrit.tsx` |
| `§CHAMP-MENU` | Le menu des champs d'un éditeur : son extension (les déclencheurs) et ce qu'il | `src/components/EditeurCourrier.tsx` |
| `§CHAMP-NOEUD` | Version 0.50.0 : le champ d'un courrier (« «Formule d'appel» », un accord…), | `src/lib/noeudChamp.ts` |
| `§CHAMP-POLICE` | 0.93.0 (souhait de Clément) : un champ posé prend la police, la taille, la couleur, le | `src/lib/noeudChamp.ts` |
| `§CHAMP-PUBLIPOSTAGE` | Version 0.51.0 : publiposter un document de « Rédiger ». | `src/lib/publipostageEcrit.ts` |
| `§CHAMP-PUBLIPOSTAGE-FENETRE` | Version 0.51.0 : la fenêtre « Publiposter » de « Rédiger ». | `src/components/PublipostageEcrit.tsx` |
| `§CHAMP-PUBLIPOSTAGE-REGISTRE` | Un numéro du registre pour tout le publipostage (§COURRIERS-REGISTRE). | `src/components/PublipostageEcrit.tsx` |
| `§CHAMP-REMPLIR` | 0.50.0 : l'établissement pour lequel les champs d'un document se remplissent | `src/components/EditeurProcedure.tsx` |
| `§CHAMP-RUBAN` | Version 0.50.0 : les champs dans le ruban de « Rédiger ». | `src/components/RemplirPour.tsx` |
| `§CHAMP-SIGNATAIRE` | Version 0.52.0 : le bloc d'un signataire du registre (prénom, nom, qualité), | `src/components/RemplirPour.tsx` |
| `§CHAMP-TABLEUR` | Version 0.51.0 : les colonnes d'un tableur, comme champs d'un document. | `src/lib/tableurDocument.ts` |

## CHIFFREMENT

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§CHIFFREMENT` | Version 0.27.0 (lot 17b) : le chiffrement de bout en bout de la messagerie. | `src/technique/chiffrement.ts` |
| `§CHIFFREMENT-ENVELOPPE` | La clé d'une conversation, scellée pour un poste. Format (base64 de | `src/technique/chiffrement.ts` |
| `§CHIFFREMENT-MESSAGE` | Un contenu (objet JSON) chiffré : « vecteur.texte », en base64. | `src/technique/chiffrement.ts` |
| `§CHIFFREMENT-PAIRE` | Une paire de clés de poste ; `exportable` seulement pour la clé de secours. | `src/technique/chiffrement.ts` |

## CLASSEUR

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§CLASSEUR-ASSISTANT` | Version 0.118.0 : demander une formule à Albert. Logique pure, sans réseau. | `src/lib/classeur/assistant.ts` |
| `§CLASSEUR-ASSISTANT-DECRIRE` | Tout ce qu'Albert saura du classeur : sa forme, sans aucune valeur. | `src/lib/classeur/assistant.ts` |
| `§CLASSEUR-ASSISTANT-DEMANDE` | Les messages envoyés à Albert. | `src/lib/classeur/assistant.ts` |
| `§CLASSEUR-ASSISTANT-LECTURE` | La réponse d'Albert, même entourée de texte ou mal formée. | `src/lib/classeur/assistant.ts` |
| `§CLASSEUR-ASSISTANT-PLACES` | La case choisie si elle est vide ; sinon, juste à côté des données. | `src/lib/classeur/assistant.ts` |
| `§CLASSEUR-ASSISTANT-VERIFIER` | Une formule d'Albert, relue et calculée par notre moteur, sans rien écrire. | `src/lib/classeur/assistant.ts` |
| `§CLASSEUR-ATELIER` | Version 0.111.0 : un classeur ouvert. L'écran lui demande des gestes ; il les applique tout | `src/lib/classeur/atelier.ts` |
| `§CLASSEUR-ATELIER-CONFLIT` | Les cases que `gestes`, venus après, ont écrites par-dessus `entre` sans les avoir vues. | `src/lib/classeur/atelier.ts` |
| `§CLASSEUR-AXES` | Version 0.111.0 : où commence chaque ligne et chaque colonne de la grille, en pixels, sans | `src/lib/classeur/axes.ts` |
| `§CLASSEUR-AXES-FEUILLE` | L'échelle d'une feuille ; `auto` : les hauteurs que le contenu réclame (texte sur plusieurs lignes) ; `zoom` : 1 pour 100 %. | `src/lib/classeur/axes.ts` |
| `§CLASSEUR-BILAN` | Ce que dit la barre du bas : nombre de cases remplies, somme, moyenne. | `src/lib/classeur/parcourir.ts` |
| `§CLASSEUR-COCHER` | Version 0.113.0 : les cases à cocher et les boutons à bascule. Une telle case contient VRAI ou | `src/lib/classeur/cocher.ts` |
| `§CLASSEUR-COLLER` | Les gestes qui collent, et la plage remplie. `interne` : ce qui a été copié dans l'outil. | `src/lib/classeur/pressePapiers.ts` |
| `§CLASSEUR-COLLER-HTML` | Un tableau HTML (Excel, LibreOffice, une page, un courriel) en cases ; null s'il n'y en a pas. | `src/lib/classeur/pressePapiers.ts` |
| `§CLASSEUR-CONDITIONNEL` | Version 0.111.0 : les mises en forme conditionnelles, calculées pour l'écran : ce | `src/lib/classeur/conditionnel.ts` |
| `§CLASSEUR-CONDITIONNEL-CASE` | Ce que les règles ajoutent à cette case ; la première qui parle l'emporte. | `src/lib/classeur/conditionnel.ts` |
| `§CLASSEUR-CONSTAT` | Ce que la traduction n'a pas su garder, dit en français. | `src/lib/classeur/lireXlsx.ts` |
| `§CLASSEUR-CONTROLER` | Version 0.111.0 : les règles de saisie d'une feuille (listes déroulantes, nombres bornés), | `src/lib/classeur/controler.ts` |
| `§CLASSEUR-CONTROLER-SAISIE` | Pourquoi cette valeur est refusée ici, ou "". | `src/lib/classeur/controler.ts` |
| `§CLASSEUR-COULEURS` | Version 0.113.0 : les couleurs du tableur, tirées du DSFR, et celles qui vont ensemble : un | `src/lib/classeur/couleurs.ts` |
| `§CLASSEUR-COULEURS-ASSORTIES` | Les couleurs lisibles avec celle-ci : celles de sa famille d'abord, puis le noir ou le blanc. | `src/lib/classeur/couleurs.ts` |
| `§CLASSEUR-ECOLES` | Version 0.115.0 : les écoles de l'annuaire dans le tableur. Une liste d'établissements qui | `src/lib/classeur/ecoles.ts` |
| `§CLASSEUR-ECOLES-ACTUALISER` | Ce qui a changé dans l'annuaire depuis que ce tableau a été rempli ; null s'il n'en vient pas. | `src/lib/classeur/ecoles.ts` |
| `§CLASSEUR-ECOLES-CHAMPS` | Une donnée qu'on peut écrire dans une colonne, ou dont on peut faire un critère. | `src/lib/classeur/ecoles.ts` |
| `§CLASSEUR-ECOLES-COMPLETER` | Les établissements qu'on reconnaît autour de cette case, ligne par ligne ; null s'il n'y en a aucun. | `src/lib/classeur/ecoles.ts` |
| `§CLASSEUR-ECOLES-INSERER` | La liste, en tableau, à partir d'une case. `f` peut être une feuille qui vient d'être créée. | `src/lib/classeur/ecoles.ts` |
| `§CLASSEUR-ECRIRE-DESSINS` | Les images, formes et graphiques du fichier d'origine, recopiés sans y toucher. | `src/lib/classeur/ecrireXlsx.ts` |
| `§CLASSEUR-ECRIRE-GRAPHIQUE` | Version 0.119.0 : un graphique de l'outil, écrit en graphique d'Excel. Il reste relié à | `src/lib/classeur/ecrireGraphique.ts` |
| `§CLASSEUR-ECRIRE-GRAPHIQUES` | Les graphiques faits ici, en vrais graphiques d'Excel, avec ceux du fichier d'origine. | `src/lib/classeur/ecrireXlsx.ts` |
| `§CLASSEUR-ECRIRE-ODS` | Version 0.110.0 : un classeur de l'outil → un fichier OpenDocument (.ods), pour | `src/lib/classeur/ecrireOds.ts` |
| `§CLASSEUR-ECRIRE-ODS-FORMATS` | Un format d'affichage, dans les mots de la norme. | `src/lib/classeur/ecrireOds.ts` |
| `§CLASSEUR-ECRIRE-XLSX` | Version 0.110.0 : un classeur de l'outil → un fichier Excel (.xlsx), formules et mise | `src/lib/classeur/ecrireXlsx.ts` |
| `§CLASSEUR-FILTRER` | Pose (ou retire, avec null) un filtre et cache les lignes qui n'y passent pas. | `src/lib/classeur/trierFiltrer.ts` |
| `§CLASSEUR-FONCTIONS-NOMS` | Version 0.110.0 : le nom de chaque fonction, en anglais (dans les fichiers) et en | `src/lib/classeur/nomsFonctions.ts` |
| `§CLASSEUR-FORMAT-DEVINE` | Le format à donner à une formule écrite dans une case qui n'en a pas. | `src/lib/classeur/controler.ts` |
| `§CLASSEUR-FORMATS` | Version 0.110.0 : ce qu'une cellule montre, d'après son format d'affichage (« #,##0.00 € », | `src/lib/classeur/formats.ts` |
| `§CLASSEUR-FORMATS-MONTRER` | La valeur, telle qu'elle se lit dans la cellule. | `src/lib/classeur/formats.ts` |
| `§CLASSEUR-FORMATS-NUMEROS` | Version 0.110.0 : les formats qu'Excel désigne par un numéro, sans les écrire dans | `src/lib/classeur/formatsNumeros.ts` |
| `§CLASSEUR-FRANCAIS` | Version 0.116.0 : « = moyenne CM2 si commune = Dreux », compris et réécrit en vraie formule. | `src/lib/classeur/francais.ts` |
| `§CLASSEUR-FRANCAIS-LIRE` | Ce que veut dire ce texte ; null si ce n'est pas du français courant. | `src/lib/classeur/francais.ts` |
| `§CLASSEUR-GRAPHIQUE` | Version 0.119.0 : les graphiques d'une feuille. Un graphique cite des colonnes et des lignes ; | `src/lib/classeur/graphique.ts` |
| `§CLASSEUR-GRAPHIQUE-DONNEES` | Les chiffres à dessiner : lignes visibles, regroupées et triées s'il le faut. | `src/lib/classeur/graphique.ts` |
| `§CLASSEUR-GRAPHIQUE-PROPOSER` | Un graphique tout fait d'après la sélection, ou la raison pour laquelle il n'y en a pas. | `src/lib/classeur/graphique.ts` |
| `§CLASSEUR-GRAPHIQUE-SUIVRE` | Les graphiques après une insertion ou une suppression de lignes ou de colonnes. | `src/lib/classeur/graphique.ts` |
| `§CLASSEUR-GUIDE` | Version 0.111.0 : aider pendant qu'on tape une formule. À partir du texte et de la place du | `src/lib/classeur/guide.ts` |
| `§CLASSEUR-GUIDE-COLONNE` | Version 0.114.0 : dans un tableau, on écrit le nom de la colonne plutôt que son adresse. | `src/lib/classeur/guide.ts` |
| `§CLASSEUR-GUIDE-FAUTE` | Relit une formule avant de l'accepter ; ferme les parenthèses oubliées à la fin. | `src/lib/classeur/guide.ts` |
| `§CLASSEUR-HISTORIQUE` | Version 0.112.0 : l'histoire d'un classeur, lue dans son journal. On la montre par moments | `src/lib/classeur/historique.ts` |
| `§CLASSEUR-HISTORIQUE-ALORS` | Le classeur juste après la ligne `jusqua` du journal ; null s'il est trop ancien. | `src/lib/classeur/historique.ts` |
| `§CLASSEUR-HISTORIQUE-REVENIR` | Les gestes qui font de `cl` ce qu'était `alors`. Les mêmes feuilles ? Seules les | `src/lib/classeur/historique.ts` |
| `§CLASSEUR-JETONS` | Version 0.110.0 : une formule découpée en jetons, et tout ce qui s'en déduit sans la | `src/lib/classeur/jetons.ts` |
| `§CLASSEUR-JETONS-FICHIER` | Dans un .xlsx, les fonctions arrivées après Excel 2007 portent un préfixe (sans | `src/lib/classeur/jetons.ts` |
| `§CLASSEUR-JETONS-FRANCAIS` | L'écriture commune → « =RECHERCHEX($B2;Effectifs!$A:$A) », et retour. | `src/lib/classeur/jetons.ts` |
| `§CLASSEUR-JETONS-ODF` | L'écriture d'un classeur LibreOffice : « of:=SUM([.A1:.B2];['Mes écoles'.C1]) ». | `src/lib/classeur/jetons.ts` |
| `§CLASSEUR-LIRE` | Lit un .xlsx ou un .xlsm. Lève une erreur claire si ce n'en est pas un. | `src/lib/classeur/lireXlsx.ts` |
| `§CLASSEUR-LIRE-XLSX` | Version 0.110.0 : un classeur Excel (.xlsx, .xlsm) → un classeur de l'outil | `src/lib/classeur/lireXlsx.ts` |
| `§CLASSEUR-MODELE` | Version 0.110.0 : un classeur en mémoire, tel que l'outil le garde. Les fichiers Excel et | `src/lib/classeur/modele.ts` |
| `§CLASSEUR-OBJET-TABLEAU` | Version 0.114.0 : le tableau comme objet, à la façon d'Excel : il porte un nom, ses | `src/lib/classeur/objetTableau.ts` |
| `§CLASSEUR-OPERATIONS` | Version 0.111.0 : tout ce qu'on peut faire à un classeur, sous forme de petits gestes | `src/lib/classeur/operations.ts` |
| `§CLASSEUR-OUVERT` | Version 0.111.0 : ouvre un classeur, le tient à jour et l'enregistre au fil de l'eau. | `src/hooks/useClasseurOuvert.ts` |
| `§CLASSEUR-PAGES` | Version 0.113.0 : découper une feuille en pages à imprimer. Aucune ligne ni colonne n'est coupée | `src/lib/classeur/pages.ts` |
| `§CLASSEUR-PAGES-TITRES` | Les lignes à répéter : celles qu'Excel répète, sinon les lignes figées, sinon la ligne de titres du tableau. | `src/lib/classeur/pages.ts` |
| `§CLASSEUR-PARCOURIR` | Version 0.111.0 : se déplacer dans une feuille et y reconnaître un tableau, comme on en | `src/lib/classeur/parcourir.ts` |
| `§CLASSEUR-PARCOURIR-TOTAL` | Le même tableau, sans ses lignes de total : triées avec les autres, elles se | `src/lib/classeur/parcourir.ts` |
| `§CLASSEUR-PRESENCE` | Version 0.112.0 : qui d'autre a ce classeur ouvert, sur quelle case, et ce que chacun vient | `src/hooks/usePresenceClasseur.ts` |
| `§CLASSEUR-PRESSE-PAPIERS` | Version 0.111.0 : copier et coller, dans l'outil comme depuis et vers Excel. | `src/lib/classeur/pressePapiers.ts` |
| `§CLASSEUR-RABATS` | Version 0.114.0 : des colonnes voisines qu'on range et qu'on ressort d'un clic, sous un bouton | `src/lib/classeur/rabats.ts` |
| `§CLASSEUR-RECALER` | Version 0.111.0 : deux personnes agissent en même temps, sans se voir. L'une insère une | `src/lib/classeur/recaler.ts` |
| `§CLASSEUR-RECALER-TOUCHE` | Version 0.112.0 : les cases qu'un geste a changées, là où elles sont une fois le geste | `src/lib/classeur/recaler.ts` |
| `§CLASSEUR-REFS` | Version 0.110.0 : les adresses d'un tableur (« B2 », « A1:C9 »), dans les deux sens. | `src/lib/classeur/refs.ts` |
| `§CLASSEUR-REGION` | Le tableau autour d'une case : on s'étend tant qu'une voisine, même en diagonale, est remplie. | `src/lib/classeur/parcourir.ts` |
| `§CLASSEUR-REMPLIR` | Version 0.111.0 : la poignée de recopie. On tire le coin d'une sélection, et la suite se | `src/lib/classeur/remplir.ts` |
| `§CLASSEUR-REMPLIR-GESTE` | Le geste qui étend `de` jusqu'à `vers` (qui le contient, plus loin dans un seul sens). | `src/lib/classeur/remplir.ts` |
| `§CLASSEUR-SAISIE` | Version 0.111.0 : ce qu'une personne tape dans une case, compris comme elle l'entend : | `src/lib/classeur/saisie.ts` |
| `§CLASSEUR-SERIE` | Version 0.111.0 : un classeur écrit en texte (JSON), pour l'enregistrer dans Grist et le | `src/lib/classeur/serie.ts` |
| `§CLASSEUR-SESSION` | Version 0.111.0 : tout ce qu'on peut faire devant un classeur ouvert, sans rien savoir de | `src/lib/classeur/session.ts` |
| `§CLASSEUR-SESSION-COCHER` | Transforme la sélection en cases à cocher ou en bascules (null : les retire, les VRAI et FAUX restent). | `src/lib/classeur/session.ts` |
| `§CLASSEUR-SESSION-COLONNE` | Une colonne prend la place d'une autre. Dans un tableau, elle ne bouge que là. | `src/lib/classeur/session.ts` |
| `§CLASSEUR-SESSION-ECOLES` | Une liste d'établissements, ici ou sur une nouvelle feuille. | `src/lib/classeur/session.ts` |
| `§CLASSEUR-SESSION-FOND` | Pose un fond ; un texte qui y deviendrait illisible change de couleur dans le même geste. | `src/lib/classeur/session.ts` |
| `§CLASSEUR-SESSION-FRANCAIS` | La saisie en cours, lue comme du français courant (« = moyenne CM2 »). | `src/lib/classeur/session.ts` |
| `§CLASSEUR-SESSION-GRAPHIQUE` | Un graphique de la sélection ; vrai s'il est posé. | `src/lib/classeur/session.ts` |
| `§CLASSEUR-SESSION-PROPOSEE` | Écrit une formule d'Albert, vérifiée (§CLASSEUR-ASSISTANT) : une case, ou toute sa colonne. | `src/lib/classeur/session.ts` |
| `§CLASSEUR-SESSION-SUIVRE` | Version 0.112.0 : un collègue a inséré, supprimé, trié ou déplacé des cases. Ma | `src/lib/classeur/session.ts` |
| `§CLASSEUR-SESSION-TABLEAU` | Le tableau de la case active. | `src/lib/classeur/session.ts` |
| `§CLASSEUR-SESSION-VALIDER` | Accepte la saisie. Faux si elle est refusée : on reste dedans, et l'on dit pourquoi. | `src/lib/classeur/session.ts` |
| `§CLASSEUR-SESSION-VUES` | Montre une vue, ou toute la feuille (null). | `src/lib/classeur/session.ts` |
| `§CLASSEUR-STYLES` | Un seul objet par allure. Un style vide n'existe pas (undefined). | `src/lib/classeur/modele.ts` |
| `§CLASSEUR-TABLEAU-ACCORDER` | Un titre vient d'être retapé, collé ou effacé ? La colonne prend ce nom, et les | `src/lib/classeur/objetTableau.ts` |
| `§CLASSEUR-TABLEAU-COLONNES` | La colonne `de` prend la place `vers` ; celles d'entre les deux se décalent. Formules, | `src/lib/classeur/objetTableau.ts` |
| `§CLASSEUR-TABLEAU-LIGNES` | La plus longue ligne d'un titre, une fois renvoyé à la ligne dans cette largeur. | `src/lib/classeur/objetTableau.ts` |
| `§CLASSEUR-TABLEAU-PROPOSER` | Un titre et des valeurs en dessous, autour de cette case, et pas encore de tableau ? | `src/lib/classeur/objetTableau.ts` |
| `§CLASSEUR-TABLEAU-STYLES` | Deux genres dans les couleurs de l'État : titres sur fond foncé, ou titres sur fond pâle. | `src/lib/classeur/objetTableau.ts` |
| `§CLASSEUR-TABLEAUX` | Version 0.110.0 : ce que désigne « Écoles[Élèves] » ou « [@Élèves] » : le rectangle de | `src/lib/classeur/tableaux.ts` |
| `§CLASSEUR-TRIER` | Version 0.111.0 : trier un tableau et le filtrer. Trier déplace vraiment les lignes, formules | `src/lib/classeur/trierFiltrer.ts` |
| `§CLASSEUR-TRIER-GESTE` | Trie les lignes de `p` (sans sa ligne de titres). Rien si c'est déjà dans l'ordre. | `src/lib/classeur/trierFiltrer.ts` |
| `§CLASSEUR-TYPE` | Version 0.109.0 : lire un classeur Excel en gardant la nature de chaque cellule | `src/technique/classeurType.ts` |
| `§CLASSEUR-VERIFIER` | Version 0.116.0 : ce qu'un regard attentif verrait dans une feuille : le résumé d'une | `src/lib/classeur/verifier.ts` |
| `§CLASSEUR-VERIFIER-FORMULES` | Les erreurs, et ce qui rompt une suite de formules : un oubli le plus souvent. | `src/lib/classeur/verifier.ts` |
| `§CLASSEUR-VERIFIER-NETTOYER` | Les corrections possibles, genre par genre, avec des exemples. Les formules ne sont jamais touchées. | `src/lib/classeur/verifier.ts` |
| `§CLASSEUR-VERIFIER-RESUME` | Une colonne en un coup d'œil. Les lignes filtrées ou masquées ne comptent pas. | `src/lib/classeur/verifier.ts` |
| `§CLASSEUR-VUES` | Version 0.120.0 : les vues enregistrées d'une feuille. Une vue retient, sous un nom, les filtres, | `src/lib/classeur/vues.ts` |
| `§CLASSEUR-VUES-APPLIQUER` | Les gestes qui mettent la feuille dans l'état d'une vue. | `src/lib/classeur/vues.ts` |
| `§CLASSEUR-XML` | Version 0.110.0 : un petit lecteur de XML, pour les fichiers d'un classeur (le navigateur a le | `src/lib/classeur/xml.ts` |

## CLASSEURS

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§CLASSEURS-A-PLUSIEURS` | Version 0.112.0 : les collègues présents, leurs cases, l'historique et le retour en arrière. | `src/ecrans/Classeurs.tsx` |
| `§CLASSEURS-CREER` | Range un classeur neuf ; rend son numéro. `signal` prévient les autres postes. | `src/technique/classeurs.ts` |
| `§CLASSEURS-CSV` | Une feuille en texte, comme Excel l'enregistre en français : point-virgule, virgule décimale, ANSI. | `src/technique/echangesClasseur.ts` |
| `§CLASSEURS-ECHANGES` | Version 0.111.0 : un fichier devient un classeur de « Calculer », et l'inverse. Le fichier | `src/technique/echangesClasseur.ts` |
| `§CLASSEURS-EMBALLAGE` | Un objet en texte ; compressé (et marqué « gz: ») dès qu'il y gagne. | `src/lib/classeurs.ts` |
| `§CLASSEURS-EXPORTER` | Télécharge le classeur. Images et graphiques du fichier d'origine reviennent dans l'Excel. | `src/technique/echangesClasseur.ts` |
| `§CLASSEURS-FICHE` | Version 0.111.0 : la fiche d'un classeur de « Calculer » (table Classeurs), et la façon | `src/lib/classeurs.ts` |
| `§CLASSEURS-HISTORIQUE` | Toutes les photos gardées et tout le journal qui les suit (§CLASSEURS-MENAGE : un mois). | `src/technique/classeurs.ts` |
| `§CLASSEURS-IMPORTER` | Lit un classeur Excel ou un fichier CSV. | `src/technique/echangesClasseur.ts` |
| `§CLASSEURS-LIRE` | Le contenu d'un classeur : la dernière photo complète, et le journal écrit depuis. | `src/technique/classeurs.ts` |
| `§CLASSEURS-MENAGE` | Les photos à garder : les trois dernières, et la dernière de chaque jour pendant un mois. | `src/lib/classeurs.ts` |
| `§CLASSEURS-NOUVEAU` | Une feuille vide, un modèle de l'équipe, ou un fichier. | `src/ecrans/Classeurs.tsx` |
| `§CLASSEURS-PAGE` | Version 0.111.0 : « Calculer », le tableur de l'équipe. La liste des classeurs (à côté de celle | `src/ecrans/Classeurs.tsx` |
| `§CLASSEURS-PHOTOGRAPHIER` | Écrit une photo du classeur ouvert, puis fait le ménage des anciennes. `final` (on | `src/technique/classeurs.ts` |
| `§CLASSEURS-PHOTOS` | Les photos complètes, de la plus ancienne à la plus récente ; une photo à trous est ignorée. | `src/lib/classeurs.ts` |
| `§CLASSEURS-RANGEMENT` | Version 0.111.0 : lire et écrire les classeurs de « Calculer » dans Grist. | `src/technique/classeurs.ts` |

## COLLABORATION

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§COLLABORATION` | Le moteur de l'édition à plusieurs (règle commune : §PROCEDURES-JOURNAL). | `src/lib/collaboration.ts` |

## COLLEGES

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§COLLEGES` | Version 0.36.1 (lot 22) : les collèges dans le temps, et leurs projections. | `src/lib/colleges.ts` |
| `§COLLEGES-CONTROLE` | La justesse, rejouée : la dernière rentrée connue projetée à partir de la | `src/lib/colleges.ts` |
| `§COLLEGES-ONGLET` | Version 0.36.1 : l'onglet « Collèges » de la carte scolaire. | `src/components/CollegesCS.tsx` |

## COMPLETION

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§COMPLETION-CHAMPS` | La suite proposée par Albert dans les zones de texte de tout l'outil (descriptions, | `src/poste/CompletionChamps.tsx` |
| `§COMPLETION-EDITEUR` | La suite proposée par Albert, en gris après le curseur, dans les éditeurs (Rédiger, | `src/components/ExtensionCompletion.ts` |

## CONDITIONNELLES

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§CONDITIONNELLES` | Le mot de la condition dans l'observation : « ouverture conditionnelle Ph2 », | `src/lib/mesuresDecidees.ts` |
| `§CONDITIONNELLES-ARRETE` | La ligne qu'une conditionnelle tranchée met dans l'arrêté du constat de | `src/lib/mesuresDecidees.ts` |
| `§CONDITIONNELLES-CONSTAT` | La décision que propose le constat de rentrée pour une conditionnelle en | `src/lib/mesuresDecidees.ts` |
| `§CONDITIONNELLES-FENETRE` | Trancher les conditionnelles au constat. Chaque mesure arrive avec la | `src/components/MesuresDecideesCS.tsx` |
| `§CONDITIONNELLES-MOYENS` | Une ouverture conditionnelle bloque un moyen (un poste réservé, pas encore | `src/lib/mesuresDecidees.ts` |

## CONGES

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§CONGES-ANNEE` | La fenêtre « Toute une année d'un coup » : ouvrir les tableaux de congés d'une année scolaire. | `src/components/FenetreAnnee.tsx` |
| `§CONGES-DECOMPTE` | Les dates de la phrase de décompte, à la manière du fichier Excel. | `src/lib/conges.ts` |
| `§CONGES-FERIES` | Les jours fériés d'une année, calculés (Pâques et ses suites comprises). | `src/lib/conges.ts` |
| `§CONGES-FERMETURES` | Un jour de fermeture du service est un congé imposé : compté, non modifiable. | `src/lib/conges.ts` |
| `§CONGES-LIRE-TABLEAU` | Retrouve, dans une feuille, la ligne des jours, les noms, et les croix de chaque demi-journée. | `src/technique/importConges.ts` |
| `§CONGES-NOUVEAU-TABLEAU` | Nouveau tableau de congés (ou modification) : intitulé, dates, nombre minimum de présents. | `src/components/FenetrePeriode.tsx` |
| `§CONGES-PAGE` | La page Congés : la liste des tableaux, l'ouverture d'une année entière, et les réglages communs. | `src/ecrans/Conges.tsx` |
| `§CONGES-RAPPROCHER-NOMS` | Rapproche un nom écrit dans Excel d'une fiche agent, sans souci des accents ni de l'ordre. | `src/technique/importConges.ts` |
| `§CONGES-REGLES` | Les congés de la division (lot 11), repris du tableau Excel « Congés DPM ». | `src/lib/conges.ts` |
| `§CONGES-REPRISE-EXCEL` | La reprise des tableaux du fichier Excel « Congés DPM » (.xlsm ou .xlsx). | `src/technique/importConges.ts` |
| `§CONGES-REPRISE-FENETRE` | La fenêtre de reprise des tableaux du fichier « Congés DPM » : lecture, aperçu, rapprochement. | `src/components/RepriseExcel.tsx` |
| `§CONGES-TABLEAU` | Un tableau de congés : la grille des demi-journées, la ligne des présents, la validation. | `src/ecrans/TableauConges.tsx` |

## CONSTAT

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§CONSTAT` | Version 0.30.0 : le constat des effectifs des écoles, rattaché à l'annuaire. | `src/lib/constat.ts` |
| `§CONSTAT-COLONNES` | Chaque donnée : sa colonne Grist, son genre, et les intitulés du fichier qui la | `src/lib/constat.ts` |
| `§CONSTAT-ECOLE` | Ce que la fiche d'une école en montre. | `src/lib/constat.ts` |
| `§CONSTAT-FICHE` | Version 0.30.0 : les effectifs d'une école, sur sa fiche de l'annuaire (§CONSTAT). | `src/components/EffectifsEcole.tsx` |
| `§CONSTAT-IMPORT` | Version 0.30.0 : la fenêtre d'import du constat des effectifs (§CONSTAT). | `src/components/ImportConstat.tsx` |
| `§CONSTAT-LECTURE` | Une feuille du fichier : la ligne d'intitulés est la première qui porte « UAI » et | `src/lib/constat.ts` |
| `§CONSTAT-TER` | Les territoires éducatifs ruraux d'Eure-et-Loir, désignés par une lettre dans le | `src/lib/constat.ts` |

## CONSTRUCTION

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§CONSTRUCTION` | La configuration de Vite (construction du widget) et de Vitest (tests). | `vite.config.ts` |
| `§CONSTRUCTION-LANCEUR` | Le lanceur, qui charge toujours la dernière version publiée. | `vite.config.ts` |
| `§CONSTRUCTION-OCR` | Version 0.20.1 : la reconnaissance de texte (Tesseract.js) servie par l'outil | `vite.config.ts` |
| `§CONSTRUCTION-POSTE` | « vite build --mode poste » (npm run build:poste) construit l'interface du logiciel | `vite.config.ts` |

## CONTEXTE

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§CONTEXTE` | Version 0.26.1 (lot 17a) : le contexte des dossiers. | `src/components/Contexte.tsx` |
| `§CONTEXTE-CHOIX` | Choisir ce qu'on ajoute : une recherche unique (établissements, communes, | `src/components/Contexte.tsx` |
| `§CONTEXTE-DEPUIS-RANGER` | 0.26.1 : ranger dans le contexte d'un dossier (ou d'une de ses tâches, | `src/components/Reperes.tsx` |
| `§CONTEXTE-GLOBAL` | La rubrique « Contexte » de la fiche d'un dossier. | `src/components/Contexte.tsx` |
| `§CONTEXTE-LOCAL` | Le contexte d'une tâche ou d'un jalon : des pastilles compactes, et le bouton pour en ajouter. | `src/components/Contexte.tsx` |
| `§CONTEXTE-REPRISE` | Les actions qui reprennent un contexte dans un nouveau dossier (édition | `src/lib/reperes.ts` |

## CONVERSIONS

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§CONVERSIONS` | Version 0.99.0 : « Convertir un document ». Ce que chaque fichier peut devenir, | `src/lib/conversions.ts` |
| `§CONVERSIONS-FICHIER` | Version 0.99.0 : faire la conversion choisie (§CONVERSIONS). Dans le | `src/technique/conversions.ts` |

## CORRECTEUR

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§CORRECTEUR` | Le correcteur : Grammalecte et les règles maison, réunis. | `src/lib/correcteur.ts` |
| `§CORRECTEUR-BULLE` | La bulle d'une remarque (ou de plusieurs au même endroit). | `src/components/Correcteur.tsx` |
| `§CORRECTEUR-COMPLEMENT` | Un relecteur de plus, branché par le logiciel pour Windows (§POSTE-ALBERT-RELECTEUR) : | `src/lib/correcteur.ts` |
| `§CORRECTEUR-CONTEXTE` | Le correcteur dans l'interface : ce qui est commun à toutes les zones. | `src/components/Correcteur.tsx` |
| `§CORRECTEUR-EDITEUR` | Le texte d'un éditeur riche, paragraphe par paragraphe, avec ses positions. | `src/lib/correcteur.ts` |
| `§CORRECTEUR-ESSAIS` | Le travailleur du correcteur, lancé hors navigateur pour les essais. | `src/lib/correcteur-noeud.ts` |
| `§CORRECTEUR-EXTENSION` | Les soulignements dans l'éditeur des courriers (ProseMirror). | `src/components/ExtensionCorrecteur.ts` |
| `§CORRECTEUR-PAGE` | La page du correcteur : ses règles, le dictionnaire de la division, les contestations. | `src/ecrans/Correcteur.tsx` |
| `§CORRECTEUR-RELECTURE` | Relecture, un instant après la dernière frappe. Le résultat n'est posé que | `src/components/EditeurCourrier.tsx` |
| `§CORRECTEUR-ZONE` | Une zone de saisie ordinaire (textarea ou input), soulignée. | `src/components/Correcteur.tsx` |

## COURBE

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§COURBE-PROJECTION` | Version 0.35.4 : une courbe qui se prolonge dans l'avenir. | `src/components/CourbeProjection.tsx` |

## COURBES

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§COURBES` | Version 0.36.0 (lot 22) : les séries de la vue en courbes plein écran. | `src/lib/courbes.ts` |
| `§COURBES-COUCHES` | Version 0.49.0 : des couches superposées dans la vue en courbes plein écran. | `src/lib/couches.ts` |
| `§COURBES-SERIE` | La série d'un ensemble d'écoles : les rentrées publiées (`completes`, écoles | `src/lib/courbes.ts` |
| `§COURBES-VUE` | Version 0.36.0 (lot 22) : la vue en courbes plein écran de la carte scolaire. | `src/components/VueCourbes.tsx` |

## COURRIEL

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§COURRIEL-DEPOSE` | Version 0.54.0 : un courriel (.eml, enregistré depuis Thunderbird) déposé | `src/components/CourrielDepose.tsx` |
| `§COURRIEL-EML` | Version 0.53.0 : un courriel prêt à partir, pièce jointe comprise, en fichier .eml. | `src/lib/eml.ts` |
| `§COURRIEL-FENETRE` | La fenêtre « Envoyer par courriel » : destinataires, objet et texte, puis la messagerie de l'agent. | `src/components/Courriel.tsx` |
| `§COURRIEL-LU` | Version 0.54.0 : lire un courriel enregistré depuis Thunderbird (.eml), sur le | `src/lib/courrielLu.ts` |
| `§COURRIEL-PDF` | La page d'archive : l'en-tête du courriel puis son texte, sans le HTML d'origine. | `src/components/CourrielDepose.tsx` |
| `§COURRIEL-PREPARER` | Lot 13 : « Envoyer par courriel ». | `src/lib/courriel.ts` |

## COURRIER

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§COURRIER-VERS-ECRIT` | Version 0.52.0 : un courrier de « Courriers » devient un document de | `src/lib/courrierVersEcrit.ts` |
| `§COURRIER-VERS-ECRIT-BOUTON` | Version 0.52.0 : « Ouvrir dans Rédiger », depuis « Courriers ». | `src/components/OuvrirDansRediger.tsx` |

## COURRIERS

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§COURRIERS-ALERTES` | Ce qu'il faut savoir avant d'envoyer : civilités inconnues, champs vides. | `src/lib/publipostage.ts` |
| `§COURRIERS-BROUILLON` | Tout ce qu'on a choisi et écrit, gardé sur le poste à chaque changement. | `src/ecrans/Courriers.tsx` |
| `§COURRIERS-BROUILLONS` | 0.58.0 : plusieurs brouillons de courrier, gardés sur le poste. | `src/lib/brouillonsCourriers.ts` |
| `§COURRIERS-BROUILLONS-LISTE` | Le bouton « Mes brouillons (n) » et sa fenêtre : reprendre, | `src/ecrans/Courriers.tsx` |
| `§COURRIERS-CHAMPS` | La liste des champs : leur nom tel qu'on l'écrit, une aide et un exemple. | `src/lib/publipostage.ts` |
| `§COURRIERS-CHOIX-CHAMP` | Le sélecteur de champ : un champ de recherche, la liste classée selon le | `src/components/EditeurCourrier.tsx` |
| `§COURRIERS-CONTEXTE` | Ce que les suggestions savent du courrier : ses destinataires, son texte, et | `src/ecrans/Courriers.tsx` |
| `§COURRIERS-COURRIELS` | L'envoi par courriel, un destinataire après l'autre. | `src/components/EnvoiCourriels.tsx` |
| `§COURRIERS-DEPUIS-CAMPAGNE` | 0.91.0 : « Écrire à tous » d'une campagne (§CAMPAGNES) : ses destinataires. | `src/ecrans/Courriers.tsx` |
| `§COURRIERS-DEPUIS-DOSSIER` | Lot L : arrivé depuis un dossier, un nouveau brouillon s'ouvre avec, pour | `src/ecrans/Courriers.tsx` |
| `§COURRIERS-DESTINATAIRE` | Un destinataire : une fiche de l'annuaire, et pour un courrier par | `src/lib/publipostage.ts` |
| `§COURRIERS-EDITEUR` | L'éditeur des courriers : un vrai traitement de texte, où les champs sont | `src/components/EditeurCourrier.tsx` |
| `§COURRIERS-EDITEUR-CHAMP` | Le champ (§CHAMP-NOEUD), avec son étiquette à l'écran. | `src/components/EditeurCourrier.tsx` |
| `§COURRIERS-EDITEUR-CONVERSION` | Du format rangé (§COURRIERS-FORMAT) au document ProseMirror, et | `src/lib/noeudChamp.ts` |
| `§COURRIERS-EDITEUR-SUGGESTION` | Deux déclencheurs, « { » et « « », un seul menu. | `src/components/EditeurCourrier.tsx` |
| `§COURRIERS-ENTETE` | Version 0.48.0 : le même en-tête sur la feuille d'un courrier en nombre. | `src/components/VueEnTete.tsx` |
| `§COURRIERS-ENTETE-WORD` | Version 0.48.0 : l'en-tête seul, pour un courrier en nombre. | `src/lib/exportWord.ts` |
| `§COURRIERS-FILTRES` | Les filtres de l'étape « Destinataires ». Une valeur vide ne filtre pas. | `src/lib/publipostage.ts` |
| `§COURRIERS-FORMAT` | Le format du texte rédigé dans l'outil, tel qu'il est rangé dans Grist. | `src/lib/publipostage.ts` |
| `§COURRIERS-FUSION` | Un texte, rempli pour un destinataire. | `src/lib/publipostage.ts` |
| `§COURRIERS-JETONS` | « «Nom» » ou « <<Nom>> », sur une seule ligne. | `src/lib/publipostage.ts` |
| `§COURRIERS-MAIRES` | Version 0.92.0 : les courriers aux maires, tirés des mesures de l'arrêté. | `src/lib/courriersMaires.ts` |
| `§COURRIERS-PAGE` | Lot 16 : les courriers (publipostage), en trois étapes. | `src/ecrans/Courriers.tsx` |
| `§COURRIERS-PALETTE` | La palette, à côté de la feuille : les champs suggérés à l'endroit du | `src/components/EditeurCourrier.tsx` |
| `§COURRIERS-PAR-COMMUNE` | Un courrier par commune : au maire, avec la liste des établissements choisis. | `src/lib/publipostage.ts` |
| `§COURRIERS-POLITESSE` | La formule de politesse, selon à qui l'on écrit. Aux élus, la « considération | `src/lib/publipostage.ts` |
| `§COURRIERS-RECONNAISSANCE` | Transformer une vraie lettre en modèle. | `src/lib/reconnaissance.ts` |
| `§COURRIERS-REGISTRE` | Version 0.20.0 : enregistrer le courrier au registre du courrier départ. | `src/ecrans/Courriers.tsx` |
| `§COURRIERS-REGLAGES` | L'expéditeur et le lieu des courriers rédigés dans l'outil, communs à l'équipe. | `src/components/EditeurCourrier.tsx` |
| `§COURRIERS-REGLES` | Lot 16 : le publipostage, côté règles (sans écran ni réseau). | `src/lib/publipostage.ts` |
| `§COURRIERS-RUBAN` | Le ruban d'outils, sur la zone active. | `src/components/EditeurCourrier.tsx` |
| `§COURRIERS-SUGGESTIONS` | Quels champs proposer d'abord, et pourquoi. | `src/lib/suggestions.ts` |
| `§COURRIERS-TYPOGRAPHIE` | Les espaces insécables de la typographie française : avant « : », « ; », | `src/lib/publipostage.ts` |
| `§COURRIERS-VERS-REDIGER` | 0.57.0 : l'étape « Courrier » d'un courrier écrit (et non d'un modèle Word) ouvre Rédiger. | `src/components/OuvrirDansRediger.tsx` |
| `§COURRIERS-WORD` | Lot 16 : les fichiers Word (.docx), lus, remplis et assemblés dans le navigateur. | `src/lib/word.ts` |
| `§COURRIERS-WORD-ASSEMBLER` | Un seul fichier Word, une lettre par destinataire. | `src/lib/word.ts` |
| `§COURRIERS-WORD-CLASSIQUE` | Le nom de colonne d'un champ dans la base Excel, et donc dans Word. | `src/lib/publipostage.ts` |
| `§COURRIERS-WORD-CLIC` | Le modèle Word, préparé à la souris. | `src/components/ModeleWordInteractif.tsx` |
| `§COURRIERS-WORD-DOCUMENT-FUSION` | Le document principal d'un publipostage Word : le modèle, avec | `src/lib/word.ts` |
| `§COURRIERS-WORD-FUSION-WORD` | Les champs de fusion d'un ancien publipostage Word deviennent du texte « «Nom» ». | `src/lib/word.ts` |
| `§COURRIERS-WORD-INTEGRE` | Ce que l'éditeur intégré met dans un courrier. | `src/lib/word.ts` |
| `§COURRIERS-WORD-LIRE` | Un modèle Word, tel qu'on l'a lu : ses fichiers, et ce qu'on y a trouvé. | `src/lib/word.ts` |
| `§COURRIERS-WORD-POSITIONS` | Le texte d'un document Word, paragraphe par paragraphe, avec l'adresse | `src/lib/word.ts` |
| `§COURRIERS-WORD-RECOLLER` | Rassemble dans une seule balise <w:t> chaque champ que Word a éparpillé. | `src/lib/word.ts` |

## DATE

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§DATE-JOUR-LOCAL` | 0.87.0 : la date du jour « AAAA-MM-JJ » à l'heure du poste. `toISOString()` la donne | `src/lib/dates.ts` |

## DATES

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§DATES-ECHEANCES` | Les dates d'échéance. | `src/lib/dates.ts` |

## DECHARGES

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§DECHARGES-DIRECTION` | Version 0.92.0 : le barème des décharges de direction d'école, et la ligne | `src/lib/decharges.ts` |

## DEMARRAGE

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§DEMARRAGE-APP` | L'application : son démarrage, ses états successifs, et le cadre de toutes les pages. | `src/App.tsx` |
| `§DEMARRAGE-BIENVENUE` | La première visite : la personne complète sa fiche (prénom, nom, rôle, bureaux). | `src/ecrans/Bienvenue.tsx` |
| `§DEMARRAGE-CONSTANTES` | Les valeurs que Vite inscrit dans le code au moment de la construction. | `src/global.d.ts` |
| `§DEMARRAGE-COQUILLE` | Le cadre commun de toutes les pages : barre du haut, bandeaux, contenu et pied. | `src/App.tsx` |
| `§DEMARRAGE-ECRAN-INSTALLATION` | L'écran affiché quand le document ne contient pas encore tout ce qu'attend cette version. | `src/ecrans/Installation.tsx` |
| `§DEMARRAGE-ERREUR` | Passe qualité (0.82.0) : un message humain (principe 9 de la charte), le détail | `src/App.tsx` |
| `§DEMARRAGE-ERREUR-RESEAU` | Passe qualité (0.82.0) : si le démarrage a échoué faute de réseau (sans copie du | `src/App.tsx` |
| `§DEMARRAGE-INSTALLATION` | L'administrateur a accepté la mise à jour du document : on crée ce qui manque, | `src/App.tsx` |
| `§DEMARRAGE-PAGES-A-PART` | Lot 16, puis 0.29.3 (lot 19) : les pages lourdes ou rares se chargent à | `src/App.tsx` |
| `§DEMARRAGE-PHASES` | Les états possibles de l'application, du chargement à l'outil prêt. | `src/App.tsx` |
| `§DEMARRAGE-POINT-ENTREE` | Le tout premier fichier exécuté : il monte l'application dans la page. | `src/main.tsx` |
| `§DEMARRAGE-POSTE` | Dans le logiciel pour Windows (construction « poste », voir poste/pilotage), le | `src/main.tsx` |
| `§DEMARRAGE-PREMIER-ADMIN` | Sur un document tout neuf, personne n'est encore administrateur : la | `src/ecrans/Bienvenue.tsx` |
| `§DEMARRAGE-SEQUENCE` | Les étapes 1 à 6 décrites en tête de fichier. Rappelée après une installation, | `src/App.tsx` |

## DEPOT

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§DEPOT-DOSSIERS` | Version 0.46.0 : un dossier entier déposé depuis l'Explorateur. | `src/technique/depot.ts` |

## DESTINATAIRES

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§DESTINATAIRES-CHOIX` | Version 0.51.0 : le choix des destinataires dans l'annuaire, sorti de | `src/components/ChoixDestinataires.tsx` |

## DIAGNOSTIC

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§DIAGNOSTIC-ACADEMIE` | 0.45.0 : les données de la DRANE sur data.gouv.fr (§ACADEMIE-SOURCES). | `src/ecrans/Diagnostic.tsx` |
| `§DIAGNOSTIC-CARTE` | Une carte de vérification du Diagnostic : titre, statut coloré, explication, action. | `src/components/Verification.tsx` |
| `§DIAGNOSTIC-NAVIGATEUR` | Les vérifications faites dans le navigateur, pour la page Diagnostic : | `src/lib/navigateur.ts` |
| `§DIAGNOSTIC-PAGE` | Le Diagnostic technique : toutes les vérifications utiles en cas de souci, ou au service informatique. | `src/ecrans/Diagnostic.tsx` |
| `§DIAGNOSTIC-POSTE` | Dans le logiciel pour Windows, le cœur de l'outil voyage dans le logiciel : pas de | `src/ecrans/Diagnostic.tsx` |
| `§DIAGNOSTIC-REDEMARRAGES` | Version 0.29.11 : les redémarrages de l'outil sur ce poste (§REPRISE). | `src/ecrans/Diagnostic.tsx` |
| `§DIAGNOSTIC-RESSOURCES` | Les ressources chargées depuis une autre adresse que celle du widget. | `src/lib/diagnostic.ts` |

## DISCUSSIONS

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§DISCUSSIONS-FIL` | Le mini-tchat d'un dossier, d'une tâche ou d'un jalon. | `src/components/FilDiscussion.tsx` |
| `§DISCUSSIONS-FILS` | Le mini-tchat : un fil par dossier, par tâche et par jalon. | `src/lib/discussions.ts` |
| `§DISCUSSIONS-NON-LUS` | Le nombre de messages non lus d'un fil, pour une personne. | `src/lib/discussions.ts` |

## DOCUMENTS

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§DOCUMENTS-ALBERT` | Dans le logiciel pour Windows seulement : le résumé par Albert. | `src/components/Documents.tsx` |
| `§DOCUMENTS-BLOC` | Le bloc « Documents et liens » d'une fiche : liens, pièces jointes, glisser-déposer. | `src/components/Documents.tsx` |
| `§DOCUMENTS-BUREAUTIQUE` | Lot D du logiciel pour Windows : l'application qui modifiera une pièce jointe, | `src/lib/documents.ts` |
| `§DOCUMENTS-DEPOT-DOSSIER` | 0.46.0 : un dossier déposé se parcourt, puis on demande avant de tout joindre. | `src/components/Documents.tsx` |
| `§DOCUMENTS-DOSSIER-DEPOSE` | Version 0.46.0 : les fichiers d'un dossier déposé que l'on ne joint pas : | `src/lib/documents.ts` |
| `§DOCUMENTS-IMPRIMER` | 0.46.0 : l'aperçu avant impression d'un PDF ou d'une image, sans téléchargement. | `src/components/Documents.tsx` |
| `§DOCUMENTS-LIENS` | Les documents d'un dossier (lot 12) : liens (Docs, Tchap, Grist, sites…) et | `src/lib/documents.ts` |
| `§DOCUMENTS-MODIFIER-POSTE` | Lot D du logiciel pour Windows : modifier dans Word ou Excel, renvoyer. | `src/components/Documents.tsx` |
| `§DOCUMENTS-PREPARER` | Un PDF numérisé devient cherchable et léger avant l'envoi (§NUMERISATION-PREPARER). | `src/technique/joindre.ts` |
| `§DOCUMENTS-TEXTE-AUTO` | Version 0.32.0 : un PDF joint sans texte (avant la 0.20.1, ou dont la | `src/components/Documents.tsx` |

## DONNEES

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§DONNEES-ACTIONS` | La fabrique des actions Grist d'une modification. | `src/donnees/actions.ts` |
| `§DONNEES-APPLIQUER` | Une écriture : envoyée tout de suite si possible, sinon mise en file sur le poste. | `src/donnees/transportResilient.ts` |
| `§DONNEES-CHARGER` | Lit toutes les tables d'un coup. Une table absente revient vide, sans erreur. | `src/donnees/magasin.tsx` |
| `§DONNEES-COLONNES` | Grist renvoie les tables « en colonnes » : { id: [1, 2], Email: ["a", "b"] }. | `src/lib/colonnes.ts` |
| `§DONNEES-COPIE-LOCALE` | Version 0.29.12 : une copie des données sur le poste, pour s'ouvrir tout | `src/donnees/copieLocale.ts` |
| `§DONNEES-COPIE-REGLAGES` | 0.29.12 : des réglages enregistrés pendant que la copie du poste est | `src/donnees/magasin.tsx` |
| `§DONNEES-COPIE-RELAIS` | 0.29.12 : l'outil peut s'ouvrir sur la copie du poste (provisoire) ; les | `src/donnees/magasin.tsx` |
| `§DONNEES-DIRECT` | Version 0.20.2 : l'édition à plusieurs en direct écrit une frappe par seconde | `src/donnees/magasin.tsx` |
| `§DONNEES-FILE-ATTENTE` | Le transport résilient (lot 12) : la mécanique de la résilience hors ligne. | `src/donnees/transportResilient.ts` |
| `§DONNEES-FOURNISSEUR` | Le composant qui porte le magasin et le met à disposition de tous les écrans. | `src/donnees/magasin.tsx` |
| `§DONNEES-HORS-LIGNE` | La résilience hors ligne (lot 12) : le principe. | `src/donnees/resilience.ts` |
| `§DONNEES-INDICATEUR-RESEAU` | Le petit indicateur « Hors ligne — 3 modifications en attente », en bas à gauche. | `src/components/IndicateurReseau.tsx` |
| `§DONNEES-INSTALLATION` | La lecture de la structure du document, et la création de ce qui manque. | `src/donnees/installation.ts` |
| `§DONNEES-MAGASIN` | Le magasin : toutes les données de l'outil, en mémoire, et toutes les écritures. | `src/donnees/magasin.tsx` |
| `§DONNEES-MAGASIN-HORS-ARBRE` | 0.72.1 : les réglages du logiciel s'affichent par-dessus l'outil, hors | `src/donnees/magasin.tsx` |
| `§DONNEES-MODELE` | Les objets manipulés par l'interface, et leur lecture depuis les lignes Grist. | `src/donnees/modele.ts` |
| `§DONNEES-MODIFIER` | La modification ordinaire d'une ligne, et sa trace champ par champ. | `src/donnees/actions.ts` |
| `§DONNEES-NUMEROS-PROVISOIRES` | Numéros provisoires : négatifs et très grands, impossibles à confondre avec une vraie ligne. | `src/donnees/resilience.ts` |
| `§DONNEES-PIECES-ENVOI` | Version 0.21.2 : Grist protège ses écritures contre les requêtes | `src/donnees/transport.ts` |
| `§DONNEES-REPERES` | Version 0.26.0 : listes, repères et placements (§REPERES). | `src/donnees/modele.ts` |
| `§DONNEES-RESILIENT` | La classe elle-même : même interface que le transport du widget, plus la file. | `src/donnees/transportResilient.ts` |
| `§DONNEES-SQL` | Version 0.20.2 : la lecture ciblée passe par l'API SQL de Grist (lecture seule), | `src/donnees/transport.ts` |
| `§DONNEES-TCHAT` | Version 0.27.0 : la messagerie chiffrée (§TCHAT). | `src/donnees/modele.ts` |
| `§DONNEES-TRANSPORT` | Le transport : la seule porte d'entrée vers les données du document Grist. | `src/donnees/transport.ts` |
| `§DONNEES-TRANSPORT-WIDGET` | L'implémentation par le widget Grist. | `src/donnees/transport.ts` |
| `§DONNEES-VALEURS` | La conversion des valeurs entre Grist et le widget. | `src/donnees/valeurs.ts` |
| `§DONNEES-VIDER` | Envoie les modifications gardées, dans l'ordre, sans jamais en doubler une. | `src/donnees/transportResilient.ts` |

## DOSSIERS

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§DOSSIERS-BADGES` | Les petits badges des dossiers : échéance, bureau, avancement, barre de progression. | `src/components/Badges.tsx` |
| `§DOSSIERS-CARTE` | La carte d'un dossier, commune à « Mes dossiers », aux vues Bureau et au Pilotage. | `src/components/CarteDossier.tsx` |
| `§DOSSIERS-ECRIRE-AUX-CITES` | Lot L : quand un dossier cite des établissements, une ligne discrète propose | `src/components/DossiersVoisins.tsx` |
| `§DOSSIERS-FICHE` | La fiche d'un dossier : avancement, météo, situations, personnes, tâches, jalons, documents, | `src/ecrans/FicheDossier.tsx` |
| `§DOSSIERS-IMPLICATION` | Ma place dans un dossier : responsable, en appui, tâche confiée, ou rien. | `src/lib/dossiers.ts` |
| `§DOSSIERS-MA-SEMAINE` | Ce qui m'attend : les retards, et les échéances et jalons des 7 prochains jours. | `src/lib/dossiers.ts` |
| `§DOSSIERS-MES-DOSSIERS` | « Mes dossiers » : ceux dont je suis responsable, ceux où j'aide, ceux où une tâche m'est confiée. | `src/ecrans/MesDossiers.tsx` |
| `§DOSSIERS-METEO` | La météo d'un dossier (☀️ ⛅ 🌧️) : un ressenti de l'équipe, jamais une note. | `src/components/Meteo.tsx` |
| `§DOSSIERS-NOUVEAU` | La création d'un dossier ; l'encadrement peut le confier d'emblée à quelqu'un. | `src/components/NouveauDossier.tsx` |
| `§DOSSIERS-NOUVEAU-DEPUIS` | Lot L : ce que l'on regardait en ouvrant « Nouveau dossier » (une fiche de | `src/components/NouveauDossier.tsx` |
| `§DOSSIERS-ORIGINE-ECHEANCE` | 0.87.0 : la tâche qui donne sa « prochaine échéance » au dossier, ou null | `src/lib/dossiers.ts` |
| `§DOSSIERS-REGLES` | Les règles de gestion autour des dossiers : implication, progression, | `src/lib/dossiers.ts` |
| `§DOSSIERS-VOISINS` | Lot L (0.64.0) : les autres dossiers en cours qui citent le même établissement | `src/lib/voisins.ts` |
| `§DOSSIERS-VOISINS-ENCART` | Lot L : l'encart « Dossiers voisins » d'un dossier (règles : §DOSSIERS-VOISINS). | `src/components/DossiersVoisins.tsx` |
| `§DOSSIERS-VUE` | La vue commune à « Mes dossiers » et aux vues Bureau : filtres, affichage, et les dossiers. | `src/components/VueDossiers.tsx` |
| `§DOSSIERS-VUE-BUREAU` | Les vues Bureau 1D et 2D : tous les dossiers pilotés par un bureau, ceux des autres en résumé. | `src/ecrans/VueBureau.tsx` |
| `§DOSSIERS-VUE-DIVISION` | 0.87.0 : la troisième carte de l'État de la division mène aussi quelque part. | `src/ecrans/VueBureau.tsx` |

## DRAPEAU

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§DRAPEAU` | Version 0.98.0 : rendre ses couleurs au drapeau du bloc-marque d'un document | `src/lib/drapeau.ts` |
| `§DRAPEAU-FICHIER` | Version 0.98.0 : le drapeau d'un PDF ou d'une image, repéré puis teinté | `src/technique/drapeau.ts` |
| `§DRAPEAU-REPERER` | Le drapeau d'une page : en haut à gauche, deux bandes à la même hauteur, | `src/lib/drapeau.ts` |
| `§DRAPEAU-TEINTER` | Teinte, dans l'image RVBA, les deux bandes du cadre (en points d'image). | `src/lib/drapeau.ts` |

## DROITS

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§DROITS-AFFECTER` | Les personnes qu'on peut affecter à un dossier de tel bureau. | `src/lib/droits.ts` |
| `§DROITS-REGLES` | Les droits : qui voit et qui modifie quoi. | `src/lib/droits.ts` |
| `§DROITS-VOIR-DETAIL` | Peut-on voir (et donc modifier) le détail de ce dossier ? | `src/lib/droits.ts` |

## ECRAN

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§ECRAN-CHARGEMENT` | Lot H : l'écran d'ouverture de l'outil (navigateur et logiciel). | `src/components/EcranChargement.tsx` |
| `§ECRAN-ETROIT` | Version 0.24.2 : l'écran est-il celui d'un téléphone (moins de 48 em de large) ? | `src/hooks/useEcranEtroit.ts` |

## ECRITS

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§ECRITS-ECHELLE-EN-TETE` | Version 0.24.2 : l'en-tête de courrier est composé pour la largeur du | `src/components/EditeurProcedure.tsx` |
| `§ECRITS-ENREGISTRER-MODELE` | « Enregistrer comme modèle de courrier » : pour toute l'équipe, dans Courriers comme dans Rédiger. | `src/components/PaletteEcrit.tsx` |
| `§ECRITS-ENTETE` | Le nœud en-tête (schéma). Ses valeurs vides se remplissent automatiquement à | `src/lib/editeurProcedure.ts` |
| `§ECRITS-ENTETE-VUE` | Version 0.21.0 : l'en-tête d'un courrier, inséré d'un clic. | `src/components/VueEnTete.tsx` |
| `§ECRITS-FEUILLE` | Les réglages du document, appliqués à la feuille : une page A4 (21 cm), les | `src/components/EditeurProcedure.tsx` |
| `§ECRITS-ICONE-NOEUD` | Version 0.29.8 : une icône dans le texte, comme une lettre. Elle garde son | `src/lib/editeurProcedure.ts` |
| `§ECRITS-ICONES` | Version 0.29.8 : les icônes qu'on insère dans un document ou une procédure. | `src/lib/icones.ts` |
| `§ECRITS-ICONES-CHOIX` | Version 0.29.8 : la fenêtre pour choisir une icône à insérer dans le texte. | `src/components/CatalogueIcones.tsx` |
| `§ECRITS-IMAGES` | Le nœud image (schéma). | `src/lib/editeurProcedure.ts` |
| `§ECRITS-IMAGES-FICHIERS` | Version 0.21.0 : préparer une image avant de la ranger, et la relire. | `src/technique/images.ts` |
| `§ECRITS-IMAGES-SVG` | Version 0.21.1 : un SVG (le bloc-marque d'origine, par exemple) est un dessin | `src/technique/images.ts` |
| `§ECRITS-IMAGES-VUE` | Version 0.21.0 : une image dans un écrit. | `src/components/VueImage.tsx` |
| `§ECRITS-LISTES-MELANGEES` | Version 0.29.7 : des listes à plusieurs niveaux, mélangées. | `src/lib/editeurProcedure.ts` |
| `§ECRITS-MA-POLICE` | 0.93.0 (souhait de Clément) : la police, la taille et l'interligne qu'un agent préfère, | `src/lib/maPolice.ts` |
| `§ECRITS-MISE-EN-PAGE` | Les réglages du document : partagés en direct, comme le texte. | `src/components/RubanEcrit.tsx` |
| `§ECRITS-MODELES-COURRIER` | 0.56.0 : les modèles de courrier de l'équipe (table Courriers, source Texte). | `src/ecrans/Procedures.tsx` |
| `§ECRITS-MODELES-DOCUMENT` | « Enregistrer comme modèle » : un document de Rédiger, tel quel, devient un | `src/components/ModeleDocument.tsx` |
| `§ECRITS-PALETTE` | Version 0.56.0 (fin de la réunion de Courriers et Rédiger) : la palette de | `src/components/PaletteEcrit.tsx` |
| `§ECRITS-PDF` | Version 0.29.9 : un document ou une procédure, téléchargé en PDF, d'un clic. | `src/lib/exportPdf.ts` |
| `§ECRITS-PDF-BOUTON` | Version 0.29.9 : le PDF de la feuille, tel qu'à l'écran (§ECRITS-PDF). Le | `src/ecrans/Procedures.tsx` |
| `§ECRITS-PDF-FORMULAIRE` | 0.96.0 : la place d'un champ à remplir dans un « PDF à remplir » : une ligne | `src/styles/app.css` |
| `§ECRITS-PDF-LETTRE` | Le PDF d'une lettre : la feuille à l'écran, chaque champ rempli pour le | `src/components/PublipostageEcrit.tsx` |
| `§ECRITS-POLICE-DOCUMENT` | 0.93.0 (souhait de Clément) : changer la police de tout un document, facilement. | `src/components/RubanEcrit.tsx` |
| `§ECRITS-RECADRAGE` | La fenêtre de recadrage. | `src/components/VueImage.tsx` |
| `§ECRITS-REGLAGES` | Les réglages du document. | `src/lib/editeurProcedure.ts` |
| `§ECRITS-TABLEAU` | Version 0.117.0 : les tableaux de Rédiger, écrits à la main ou venus de « Calculer » : le schéma, | `src/lib/noeudTableau.ts` |
| `§ECRITS-TABLEAU-INSERER` | Choisir la taille d'un nouveau tableau en passant la souris, comme dans Word. | `src/components/TableauxEcrit.tsx` |
| `§ECRITS-TABLEAU-OUTILS` | Version 0.117.0 : les tableaux dans Rédiger. Une barre au-dessus du tableau où l'on est ; | `src/components/TableauxEcrit.tsx` |
| `§ECRITS-VERS-COURRIER` | Le document redevient un modèle de Courriers : l'objet (« Objet : … »), le | `src/components/PaletteEcrit.tsx` |
| `§ECRITS-VERS-COURRIERS` | 0.57.2 : Courriers n'a plus de tuile ; on y entre d'ici (choisir les destinataires, ou un modèle Word). | `src/ecrans/Procedures.tsx` |
| `§ECRITS-WORD` | Un document ou une procédure, téléchargé en Word (.docx). | `src/lib/exportWord.ts` |

## ENTETE

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§ENTETE-POLICE` | 0.78.0 : les polices proposées pour l'en-tête (les mêmes que celles du document). | `src/components/VueEnTete.tsx` |

## ENVELOPPE

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§ENVELOPPE` | Version 0.35.3 : les classes du premier degré, l'enveloppe à prévoir. | `src/components/EnveloppeCS.tsx` |
| `§ENVELOPPE-BANDEAU` | Version 0.39.0 : les classes du premier degré, toujours visibles dans l'onglet | `src/components/EnveloppeCS.tsx` |

## EQUIPE

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§EQUIPE-PAGE` | Gérer l'équipe : rôles, bureaux, administration, activation, horaires de la division. | `src/ecrans/Equipe.tsx` |

## ERREURS

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§ERREURS-AFFICHAGE` | L'affichage des erreurs : humain d'abord, détails techniques repliés pour l'administrateur. | `src/components/Erreur.tsx` |

## ETIQUETTES

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§ETIQUETTES-PAGE` | La gestion des étiquettes : officielles, d'équipe, et les miennes. | `src/ecrans/Etiquettes.tsx` |
| `§ETIQUETTES-PUCE` | L'affichage d'une étiquette : aplat clair, ou aspect « solide » avec drapeau pour les officielles. | `src/components/Etiquette.tsx` |
| `§ETIQUETTES-SAISIE` | La pose des étiquettes d'un dossier, avec autocomplétion. | `src/components/ChampEtiquettes.tsx` |
| `§ETIQUETTES-SUGGESTIONS` | Les étiquettes proposées pendant la saisie. | `src/lib/etiquettes.ts` |
| `§ETIQUETTES-TYPES` | Les étiquettes, en trois sortes : | `src/lib/etiquettes.ts` |
| `§ETIQUETTES-VISIBLE` | Telle étiquette est-elle visible de telle personne ? | `src/lib/etiquettes.ts` |

## EXPERIENCE

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§EXPERIENCE` | Version 0.25.0 : les niveaux d'expérience (décisions du 4 décembre 2026). | `src/lib/experience.ts` |
| `§EXPERIENCE-BAREME` | Ce que rapporte la première action du jour, et tous les combien elle vaut moitié moins. | `src/lib/experience.ts` |
| `§EXPERIENCE-ECRAN` | Version 0.25.0 : ce que l'agent voit de son expérience. | `src/components/Experience.tsx` |
| `§EXPERIENCE-ECRITURES` | Les écritures de l'agent, traduites en gestes : une tâche passée à | `src/lib/experience.ts` |
| `§EXPERIENCE-GAGNER` | Un geste de l'agent. | `src/technique/experience.ts` |
| `§EXPERIENCE-NIVEAUX` | Les points qu'il faut pour atteindre un niveau (niveau 1 : zéro). | `src/lib/experience.ts` |
| `§EXPERIENCE-PROFIL` | Le niveau, dans le panneau du profil. | `src/components/Experience.tsx` |
| `§EXPERIENCE-SUIVI` | Version 0.25.0 : l'expérience de l'agent pendant qu'il travaille. | `src/technique/experience.ts` |

## EXPORT

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§EXPORT-EXCEL` | L'export Excel des données de la division (lot 9). | `src/technique/export.ts` |
| `§EXPORT-FEUILLES` | Les onglets du classeur, un par sujet. Pour exporter une nouvelle table, c'est ici. | `src/technique/export.ts` |
| `§EXPORT-XLSX` | L'écriture d'un classeur Excel (.xlsx) dans le navigateur, sans service extérieur. | `src/technique/xlsx.ts` |

## EXTRACTION

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§EXTRACTION` | Ce que l'on tire d'un document : un tableau, des dates. | `src/lib/extraction.ts` |
| `§EXTRACTION-CALENDRIER` | Les dates d'un texte (une note, un calendrier de campagne), chacune | `src/lib/extraction.ts` |
| `§EXTRACTION-GRILLE` | Version 0.21.8 : un tableau à filets (traits de la grille repérés sur | `src/lib/extraction.ts` |
| `§EXTRACTION-TABLEAU` | Le plus grand tableau de la page : la plus longue suite de lignes à | `src/lib/extraction.ts` |

## FEUILLE

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§FEUILLE-DE-ROUTE` | Les règles de la feuille de route (version 0.31.0). | `src/lib/feuilleDeRoute.ts` |
| `§FEUILLE-DE-ROUTE-BLOC` | Lit une étape préparée, collée d'un coup dans le formulaire : | `src/lib/feuilleDeRoute.ts` |
| `§FEUILLE-DE-ROUTE-CHAPITRES` | Icône, lot et résumé de chaque numéro intermédiaire. À compléter à | `src/lib/feuilleDeRoute.ts` |
| `§FEUILLE-DE-ROUTE-FENETRE` | Ajouter ou modifier une étape à venir (administrateur). | `src/components/FenetreEtape.tsx` |
| `§FEUILLE-DE-ROUTE-PAGE` | La feuille de route : une frise verticale, du premier lot à ce qui vient. | `src/ecrans/FeuilleDeRoute.tsx` |

## FICHE

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§FICHE-COURRIERS` | Version 0.20.0 : les courriers du dossier au registre du courrier départ, | `src/ecrans/FicheDossier.tsx` |

## FICHES

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§FICHES` | Version 0.38.0 (lot 22) : les fiches de la carte scolaire, en PDF. | `src/components/FicheCS.tsx` |

## FICHIER

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§FICHIER-OUVERT` | Lot 10 (0.107.0) : un fichier ouvert depuis l'Explorateur, quand l'agent a choisi | `src/ecrans/FichierOuvert.tsx` |

## FILTRES

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§FILTRES-ETIQUETTES` | Le filtre par étiquette : un dossier est gardé s'il porte au moins une des étiquettes choisies. | `src/lib/filtres.ts` |
| `§FILTRES-PUCES` | Les puces de filtre par étiquette, au-dessus des listes de dossiers. | `src/components/FiltreEtiquettes.tsx` |

## FORMULAIRE

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§FORMULAIRE-PDF` | Version 0.96.0 : de quoi faire d'un PDF ordinaire un formulaire à remplir. | `src/lib/formulairePdf.ts` |
| `§FORMULAIRE-PDF-ECRIRE` | Version 0.96.0 : un PDF ordinaire devient un formulaire à remplir | `src/technique/formulairePdf.ts` |
| `§FORMULAIRE-PDF-REPERER` | Les champs proposés pour tout le PDF : les mots de chaque page (lus | `src/technique/formulairePdf.ts` |
| `§FORMULAIRE-REPERER` | Les champs d'une page, repérés d'après : | `src/lib/formulairePdf.ts` |
| `§FORMULAIRE-TRAITS` | Les traits horizontaux d'une image en niveaux de gris (une valeur de 0 à | `src/lib/formulairePdf.ts` |

## FORMULES

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§FORMULES` | Version 0.109.0 : une même formule, dans ses trois écritures. | `src/lib/formules.ts` |

## FRAGILITE

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§FRAGILITE` | Version 0.39.0 (lot 22) : les écoles fragiles, et la tolérance de leurs seuils. | `src/lib/fragilite.ts` |
| `§FRAGILITE-MARQUE` | 0.39.0 : les critères de fragilité d'une école, en une étiquette discrète. | `src/components/ProjectionsCS.tsx` |

## GLISSER

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§GLISSER-FERMER` | Version 0.86.0 : un panneau ouvert sur la droite se referme en le poussant vers la | `src/hooks/useGlisserPourFermer.ts` |
| `§GLISSER-FERMER-CALCUL` | Version 0.86.0 : quand un panneau poussé vers la droite (deux doigts sur le | `src/lib/glisser.ts` |
| `§GLISSER-MATIERE` | 0.81.0 (souhait de Clément) : glisser un champ sur la page à la souris, sans le | `src/lib/glisserMatiere.ts` |

## GRILLE

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§GRILLE` | Version 0.111.0 : la grille du tableur : défilement, sélection à la souris et au clavier, saisie, | `src/components/tableur/Grille.tsx` |
| `§GRILLE-CASES` | Version 0.111.0 : le dessin des cases d'un volet de la grille. Seules les cases visibles, et | `src/components/tableur/Cases.tsx` |
| `§GRILLE-CASES-COCHER` | Version 0.113.0 : VRAI et FAUX dessinés en case à cocher ou en bascule, à la couleur du texte de la case. | `src/components/tableur/Cases.tsx` |
| `§GRILLE-CHAMP` | Version 0.111.0 : le champ où l'on tape, dans la case comme dans la barre de formule. Une | `src/components/tableur/ChampFormule.tsx` |
| `§GRILLE-CHAMP-FRANCAIS` | Version 0.116.0 : « = moyenne CM2 », lu comme du français, avec son résultat avant d'écrire. | `src/components/tableur/ChampFormule.tsx` |
| `§GRILLE-COLONNE` | Version 0.114.0 : une colonne déjà choisie se prend par sa lettre et se dépose ailleurs. | `src/components/tableur/Grille.tsx` |
| `§GRILLE-HAUTEURS` | Les lignes que leur contenu oblige à grandir : texte à la ligne, police plus grande. | `src/components/tableur/mesure.ts` |
| `§GRILLE-MESURE` | Version 0.111.0 : la largeur des textes, telle que le navigateur les dessinera : pour savoir | `src/components/tableur/mesure.ts` |
| `§GRILLE-RABATS` | Version 0.114.0 : la bande au-dessus des lettres. Un rabat ouvert souligne ses colonnes ; plié, | `src/components/tableur/Rabats.tsx` |
| `§GRILLE-SORTIR` | Après Échap, Tab quitte la grille : on n'y est jamais prisonnier au clavier. | `src/components/tableur/Grille.tsx` |
| `§GRILLE-TITRES` | Version 0.114.0 : plus bas que ses titres, un tableau montre le nom de ses colonnes à la place des lettres. | `src/components/tableur/Grille.tsx` |
| `§GRILLE-VUE-STABLE` | Version 0.112.0 : un collègue insère des lignes plus haut ? Ce que je lis ne bouge pas. | `src/components/tableur/Grille.tsx` |

## HISTORIQUE

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§HISTORIQUE` | Version 0.33.0 (lot 22, carte scolaire) : la série historique de chaque école. | `src/lib/historique.ts` |
| `§HISTORIQUE-ACTUALISER` | Relit le jeu (au plus une fois par semaine, sauf si l'on force). Ne lève jamais. | `src/technique/historique.ts` |
| `§HISTORIQUE-BADGES` | Les marques d'une école : éducation prioritaire (annuaire, constat ou données | `src/lib/historique.ts` |
| `§HISTORIQUE-COURBE` | La courbe d'une école (une mesure à la fois ; le passage de l'une à l'autre est animé). | `src/components/HistoriqueEcole.tsx` |
| `§HISTORIQUE-FENETRE` | « Voir dans le temps » : la courbe et le tableau rentrée par rentrée. | `src/components/HistoriqueEcole.tsx` |
| `§HISTORIQUE-FERMEES` | Version 0.35.4 : les établissements fermés (jeu « fr-en-etablissements-fermes »). | `src/lib/historique.ts` |
| `§HISTORIQUE-FICHE` | Version 0.33.0 : l'école dans le temps, sur sa fiche de l'annuaire. | `src/components/HistoriqueEcole.tsx` |
| `§HISTORIQUE-HOOK` | Version 0.33.0 : les séries de toutes les écoles (données publiées + constats), | `src/hooks/useSeries.ts` |
| `§HISTORIQUE-RANGS` | Les 10 plus fortes hausses et les 10 plus fortes baisses du département, en | `src/lib/historique.ts` |
| `§HISTORIQUE-SERIES` | Les séries de toutes les écoles, chacune rangée par rentrée. | `src/lib/historique.ts` |
| `§HISTORIQUE-SOURCE` | Version 0.33.0 : la lecture des effectifs publiés par le ministère. | `src/technique/historique.ts` |

## ICI

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§ICI` | Version 0.28.0 (lot 17c) : « où j'en suis », pour le partager dans la messagerie. | `src/lib/ici.ts` |
| `§ICI-ADRESSE` | Version 0.29.5 (lot 19) : le repère que désigne une adresse de l'outil (« #/dossiers/12 »), | `src/lib/ici.ts` |

## IMAGE

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§IMAGE-ANNOTER` | Version 0.101.0 : annoter une capture d'écran (pour une procédure, un signalement à | `src/lib/annotation.ts` |
| `§IMAGE-ANNOTER-DESSIN` | Version 0.101.0 : l'image annotée (§IMAGE-ANNOTER), aplatie en un seul | `src/technique/annotation.ts` |
| `§IMAGE-PLANCHE` | Version 0.101.0 : une planche de plusieurs images sur une page A4 (des photos d'une | `src/lib/planche.ts` |
| `§IMAGE-PLANCHE-PDF` | Version 0.101.0 : la planche écrite en PDF (§IMAGE-PLANCHE), en Marianne. | `src/technique/planche.ts` |
| `§IMAGE-RECADRER` | 0.101.0 : le cadre centré d'une image à ces proportions (largeur / hauteur) : on | `src/lib/retouche.ts` |

## IMPORT

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§IMPORT-CLASSEUR-BRUT` | Toutes les feuilles d'un classeur, en simples tableaux de textes (imports de l'annuaire et des secteurs). | `src/technique/importConges.ts` |

## IMPRESSION

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§IMPRESSION-PIECE` | Version 0.46.0 : imprimer une pièce jointe (PDF ou image) sans la télécharger. | `src/technique/impressionPiece.ts` |

## INDICATEURS

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§INDICATEURS-CALCULS` | Les indicateurs (lot 6), tous calculés dans le widget à partir des tables | `src/lib/indicateurs.ts` |
| `§INDICATEURS-PAGE` | La page des indicateurs : périmètre, période, et les graphiques. | `src/ecrans/Indicateurs.tsx` |
| `§INDICATEURS-TEMPS` | Les jours de travail, d'attente interne et d'attente extérieure, sur une période. | `src/lib/indicateurs.ts` |
| `§INDICATEURS-TENUES-OUVERTES` | 0.87.0 : comptent aussi, comme non tenues, les échéances de la période | `src/lib/indicateurs.ts` |

## INSTALLER

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§INSTALLER-APPLICATION` | L'installation de l'outil comme application : Edge sous Windows, écran | `src/lib/application.ts` |
| `§INSTALLER-PAGE` | Installer l'application : le lien, le QR code et le pas-à-pas par appareil. | `src/ecrans/Installer.tsx` |
| `§INSTALLER-QR` | Le QR code de l'installation sur téléphone, dessiné en SVG, sans ressource extérieure. | `src/components/CodeQR.tsx` |

## INTERFACE

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§INTERFACE-FENETRE` | La fenêtre de dialogue de l'outil : Échap ou un clic sur le fond la referment. | `src/components/Fenetre.tsx` |
| `§INTERFACE-PANNEAU` | Le panneau qui glisse depuis la droite (discussions, fiches de l'annuaire). | `src/components/PanneauLateral.tsx` |
| `§INTERFACE-VERROU` | Version 0.35.4 : tant qu'une fenêtre ou un panneau est ouvert, la page | `src/hooks/useVerrouDefilement.ts` |

## JOINDRE

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§JOINDRE` | Version 0.103.0 : joindre un fichier à un dossier, d'où que vienne le geste (la fiche du dossier, | `src/technique/joindre.ts` |

## LARGEUR

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§LARGEUR-PAGE` | 0.83.1 : sur un grand écran (à partir de 1600 px), les pages de listes et de tableaux | `src/lib/largeurPage.ts` |
| `§LARGEUR-PAGE-CHOIX` | La largeur d'une page. Les procédures et les documents sont larges en liste, mais une | `src/lib/largeurPage.ts` |

## LISTE

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§LISTE-MESURES` | Version 0.40.0 (lot 22) : la liste des mesures, pour le CTSD et le CDEN. | `src/lib/listeMesures.ts` |
| `§LISTE-MESURES-FENETRE` | Version 0.40.0 : la fenêtre « Liste des mesures » (§LISTE-MESURES). | `src/components/ListeMesuresCS.tsx` |

## LISTES

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§LISTES` | Version 0.26.0 (lot 17a) : « Mes listes ». | `src/ecrans/Listes.tsx` |

## LOGEMENTS

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§LOGEMENTS` | Version 0.43.0 (lot 22) : les logements neufs par commune (Sitadel). | `src/lib/logements.ts` |
| `§LOGEMENTS-ACTUALISER` | Relit les logements (au plus une fois par mois, sauf si l'on force). Ne lève jamais. | `src/technique/logements.ts` |
| `§LOGEMENTS-BLOC` | Version 0.43.0 : les logements neufs par commune dans « Méthode et paramètres » : | `src/components/LogementsCS.tsx` |
| `§LOGEMENTS-SOURCE` | Version 0.43.0 : la lecture des logements neufs par commune auprès du SDES. | `src/technique/logements.ts` |

## LOGICIEL

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§LOGICIEL-COPIE-GRIST` | La copie de l'installeur dans Grist (Configuration « InstalleurLogiciel »). | `src/lib/logiciel.ts` |
| `§LOGICIEL-COPIE-GRIST-POSTE` | Le logiciel de l'administrateur, à jour, dépose son installeur dans Grist quand | `src/poste/SignalLogiciel.tsx` |
| `§LOGICIEL-LIEN` | Le lien « Ouvrir dans le logiciel » (§POSTE-LIEN-PROFOND) : la page à ouvrir et, pour un | `src/lib/logiciel.ts` |
| `§LOGICIEL-OUVRIR` | Lot H : « Ouvrir dans le logiciel », depuis le navigateur (§LOGICIEL-LIEN). Le navigateur | `src/components/OuvrirDansLogiciel.tsx` |
| `§LOGICIEL-PROPOSER` | Lot H (0.66.0) : proposer le logiciel pour Windows depuis le navigateur. | `src/lib/logiciel.ts` |
| `§LOGICIEL-PROPOSER-BARRE` | Lot H : dans le navigateur, le bouton « Logiciel pour Windows » de la | `src/components/ProposerLogiciel.tsx` |
| `§LOGICIEL-RELIER` | Relier ce poste au navigateur : la demande est notée, puis l'outil s'ouvre dans le navigateur. | `src/poste/SignalLogiciel.tsx` |
| `§LOGICIEL-SIGNAL` | Lot H : côté logiciel, le signal de vie et l'appairage avec le navigateur | `src/poste/SignalLogiciel.tsx` |
| `§LOGICIEL-TELECHARGER` | La copie gardée dans Grist d'abord (téléchargement direct) ; GitHub sinon. | `src/components/ProposerLogiciel.tsx` |

## LOT105

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§LOT105` | Version 0.105.0 : les filtres de la boîte mail et les réponses attendues. | `src/lib/lot105.test.ts` |

## LOT106

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§LOT106` | Version 0.106.0 : les envois en nombre par la boîte mail. | `src/lib/lot106.test.ts` |

## MAIL

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§MAIL-ADRESSE` | Un message ouvert par son adresse (une autre fenêtre) : ses en-têtes se lisent dans son corps. | `src/poste/mail/magasin.ts` |
| `§MAIL-APERCU` | Une pièce sous les yeux, sans la télécharger ; les flèches passent à la suivante. | `src/poste/mail/PiecesMail.tsx` |
| `§MAIL-ASSAINIR` | Version 0.103.0 : le HTML d'un courriel, rendu inoffensif avant d'être montré. | `src/poste/mail/assainir.ts` |
| `§MAIL-ATTENTES` | Un message envoyé dont on attend la réponse. | `src/lib/mailRegles.ts` |
| `§MAIL-ATTENTES-ECRAN` | Version 0.105.0 : les messages envoyés dont on attend la réponse. Une réponse reçue les | `src/poste/mail/AttentesMail.tsx` |
| `§MAIL-AVATAR` | Version 0.103.0 : la pastille d'un expéditeur. Un collègue garde l'avatar qu'il a choisi ; une | `src/poste/mail/AvatarMail.tsx` |
| `§MAIL-BROUILLON-REPRENDRE` | Rouvre un brouillon, écrit ici ou dans un autre logiciel. | `src/poste/mail/redactions.ts` |
| `§MAIL-CADRE` | Version 0.103.0 : le corps d'un message, dans un cadre isolé où rien ne s'exécute | `src/poste/mail/CorpsMessage.tsx` |
| `§MAIL-CHERCHER` | Une recherche ou un filtre, faits par le serveur : il voit tout le dossier, pas seulement ce qui est chargé. | `src/poste/mail/magasin.ts` |
| `§MAIL-CHOIX-DOSSIER` | Choisir un dossier en quelques lettres ; les miens d'abord. | `src/poste/mail/VoletContexte.tsx` |
| `§MAIL-CITATION` | Le texte neuf d'un message, et l'historique cité en dessous (« Le … a écrit : », | `src/lib/mail.ts` |
| `§MAIL-CITER` | 0.104.0 : le corps d'un message, prêt à être cité dans une réponse ou un transfert. Même tri que pour | `src/poste/mail/assainir.ts` |
| `§MAIL-CLASSER` | Déplace des messages (classer, archiver, mettre à la corbeille). L'annonce propose | `src/poste/mail/magasin.ts` |
| `§MAIL-CLAVIER` | Les raccourcis de la boîte mail, muets dans un champ ou quand une fenêtre est ouverte. | `src/poste/mail/BoiteMail.tsx` |
| `§MAIL-COLONNE` | Version 0.103.0 : les boîtes et leurs dossiers. Chaque boîte a sa couleur ; on y dépose des | `src/poste/mail/ColonneDossiers.tsx` |
| `§MAIL-COMPOSER` | Un message simple, sans onglet : un envoi en nombre en fabrique un par personne. | `src/poste/mail/redactions.ts` |
| `§MAIL-COMPTE` | Version 0.103.0 : ajouter ou corriger une boîte. Les serveurs de l'académie sont déjà remplis, | `src/poste/mail/FormulaireCompte.tsx` |
| `§MAIL-CONTEXTE` | Version 0.103.0 : ce que l'outil comprend d'un courriel. C'est la plus-value sur un logiciel | `src/lib/mailContexte.ts` |
| `§MAIL-CONTEXTE-DOSSIERS` | De quel dossier parle ce courriel ? Du plus sûr au moins sûr : | `src/lib/mailContexte.ts` |
| `§MAIL-CONTEXTE-ICS` | Une invitation jointe (« invite.ics », envoyée par Outlook ou Thunderbird) : la source la | `src/lib/mailContexte.ts` |
| `§MAIL-CONTEXTE-QUI` | Qui écrit : un collègue, une école (« ce.0280001a@ » porte son UAI), une mairie, ou un inconnu. | `src/lib/mailContexte.ts` |
| `§MAIL-CONTEXTE-RDV` | Les rendez-vous d'un courriel : une date et une heure proches l'une de l'autre, dans un | `src/lib/mailContexte.ts` |
| `§MAIL-CONTROLES` | Ce qu'on regrette d'avoir laissé passer, relu avant l'envoi. | `src/lib/mailEcrire.ts` |
| `§MAIL-DEPARTS` | Version 0.104.0 : les messages sur le départ, visibles de toutes les pages. Dix secondes pour | `src/poste/mail/DepartsMail.tsx` |
| `§MAIL-DESTINATAIRES` | Version 0.104.0 : une ligne « À », « Copie » ou « Copie cachée ». Trois lettres proposent | `src/poste/mail/ChampDestinataires.tsx` |
| `§MAIL-DOSSIERS` | L'arbre des dossiers, dans l'ordre où on les cherche : les habituels (réception, brouillons, | `src/lib/mail.ts` |
| `§MAIL-ECRIRE` | Version 0.104.0 : composer un courriel (logique pure, testée dans lot104.test.ts). | `src/lib/mailEcrire.ts` |
| `§MAIL-ECRIRE-ONGLET` | Version 0.104.0 : un message en cours d'écriture, dans un onglet de la boîte mail. À | `src/poste/mail/EcrireMail.tsx` |
| `§MAIL-EDITEUR` | Version 0.104.0 : le texte d'un courriel. Le même moteur que Rédiger, avec son correcteur et la | `src/poste/mail/EditeurMail.tsx` |
| `§MAIL-EDITEUR-CORRECTEUR` | Le correcteur de l'outil : orthographe, grammaire, charte et relecture d'Albert. | `src/poste/mail/EditeurMail.tsx` |
| `§MAIL-ENVOYER` | Le message part dans dix secondes, sauf si l'agent se ravise. « apres » reçoit le message envoyé (la copie pour un dossier). | `src/poste/mail/redactions.ts` |
| `§MAIL-ESSAI` | Version 0.102.0 : l'essai de connexion de la boîte mail (logiciel pour Windows). | `src/lib/mailEssai.ts` |
| `§MAIL-ESSAI-ETAPES` | Ce que l'agent lit, étape par étape ; celles que l'essai n'a pas atteintes n'y sont pas. | `src/lib/mailEssai.ts` |
| `§MAIL-ESSAI-RAPPORT` | Le texte à copier pour rendre compte de l'essai. Ni messages, ni noms de dossiers ; | `src/lib/mailEssai.ts` |
| `§MAIL-FABRIQUER` | Le message entier, prêt pour le serveur d'envoi. « Bcc » y figure : le programme l'ôte à l'envoi. | `src/lib/mailEcrire.ts` |
| `§MAIL-FILTRER` | Version 0.105.0 : les filtres et les réponses attendues, gardés sur le poste et appliqués à la | `src/poste/mail/regles.ts` |
| `§MAIL-FILTRES-ECRAN` | Version 0.105.0 : régler un filtre de la boîte mail, et les voir tous. Le filtre se lit | `src/poste/mail/FiltresMail.tsx` |
| `§MAIL-GESTES` | Version 0.103.0 : ce que plusieurs écrans de la boîte mail se partagent : le volet ouvert ou | `src/poste/mail/gestes.ts` |
| `§MAIL-JOINDRE-DOSSIER` | Les documents d'un dossier de l'outil, à joindre sans les télécharger d'abord. | `src/poste/mail/EcrireMail.tsx` |
| `§MAIL-JOUR-FAUX` | « mardi 14 janvier » quand le 14 est un jeudi : l'erreur qui fait manquer un rendez-vous. | `src/lib/mailEcrire.ts` |
| `§MAIL-LIEN-TROMPEUR` | Un lien dont le texte affiche une adresse et qui mène ailleurs : le procédé habituel de | `src/lib/mail.ts` |
| `§MAIL-LIENS` | Version 0.103.0 : ce que l'agent a appris à l'outil (« [EILE], c'est ce dossier »), et la | `src/poste/mail/liens.ts` |
| `§MAIL-LIRE` | Le message entier, lu une fois puis gardé (les 40 derniers). Le lire ne le marque pas comme lu. | `src/poste/mail/magasin.ts` |
| `§MAIL-LISTE` | Version 0.103.0 : la liste des messages d'un dossier. Un message par ligne, groupés par | `src/poste/mail/ListeMail.tsx` |
| `§MAIL-LISTE-SUITE` | La page suivante part avant d'atteindre le bas. | `src/poste/mail/ListeMail.tsx` |
| `§MAIL-MAGASIN` | Version 0.103.0 : la mémoire de la boîte mail, dans une fenêtre du logiciel. | `src/poste/mail/magasin.ts` |
| `§MAIL-MENU` | Version 0.103.0 : un petit menu d'actions (« ⋯ »). Les flèches vont d'une entrée à l'autre ; | `src/poste/mail/MenuMail.tsx` |
| `§MAIL-MESSAGE` | Version 0.103.0 : un message ouvert. En haut, qui et quoi, et les gestes ; dessous, les | `src/poste/mail/MessageMail.tsx` |
| `§MAIL-MODELE` | Version 0.103.0 : la boîte mail du logiciel, côté logique (rien ici ne touche à la page ni au | `src/lib/mail.ts` |
| `§MAIL-OUBLI` | « Avez-vous oublié la pièce jointe ? » : le geste qui répare d'abord, l'envoi quand même ensuite. | `src/poste/mail/EcrireMail.tsx` |
| `§MAIL-PAGE` | Version 0.103.0 : la boîte mail du logiciel pour Windows. Les boîtes et leurs dossiers à gauche, | `src/poste/mail/BoiteMail.tsx` |
| `§MAIL-PAGE-DEPART` | Les comptes, puis le dossier où l'on était, sinon la réception de la première boîte. | `src/poste/mail/BoiteMail.tsx` |
| `§MAIL-PERIODES` | Les messages par période : aujourd'hui, hier, cette semaine, puis par mois. | `src/lib/mail.ts` |
| `§MAIL-PIECE-OUBLIEE` | Le texte annonce-t-il une pièce jointe ? Rend les mots qui le disent, ou une chaîne vide. | `src/lib/mailEcrire.ts` |
| `§MAIL-PIECES` | Version 0.103.0 : les pièces jointes d'un courriel, au-dessus du message. Chacune se regarde | `src/poste/mail/PiecesMail.tsx` |
| `§MAIL-RANGER` | Vers quel dossier de la boîte ? Quelques lettres suffisent ; les derniers utilisés d'abord. | `src/poste/mail/BoiteMail.tsx` |
| `§MAIL-REDACTIONS` | Version 0.104.0 : les messages en cours d'écriture, et leur départ. | `src/poste/mail/redactions.ts` |
| `§MAIL-REGLES` | Version 0.105.0 : les filtres de la boîte mail, et les réponses attendues. Un filtre se lit comme | `src/lib/mailRegles.ts` |
| `§MAIL-RELANCER` | Le ton reste courtois ; l'agent relit et corrige avant d'envoyer. | `src/poste/mail/AttentesMail.tsx` |
| `§MAIL-REPONDRE` | À qui répondre. « Moi » : toutes les adresses de l'agent, pour ne pas s'écrire à soi-même. | `src/lib/mailEcrire.ts` |
| `§MAIL-REPONDRE-ONGLET` | Répondre, répondre à tous ou transférer. La réponse part de la boîte qui a reçu le message. | `src/poste/mail/redactions.ts` |
| `§MAIL-SEPARER` | Un message à chacun, champs remplis. L'onglet se ferme ; s'il reste des personnes à qui rien n'est | `src/poste/mail/redactions.ts` |
| `§MAIL-SEPARER-ECRAN` | Un message à chacun : possible tant que personne n'est en copie. | `src/poste/mail/EcrireMail.tsx` |
| `§MAIL-SERIE` | Version 0.106.0 : envoyer un message à chacun, l'un après l'autre. Dix secondes pour se raviser, | `src/poste/mail/serie.ts` |
| `§MAIL-SERIE-ECRAN` | Version 0.106.0 : « Envoyer les 12 messages », là où l'outil prépare des courriels | `src/poste/mail/EnvoiParBoite.tsx` |
| `§MAIL-SERIE-LOGIQUE` | Version 0.106.0 : les envois en nombre par la boîte mail. Un message par personne, à son | `src/lib/mailSerie.ts` |
| `§MAIL-STYLE` | Version 0.103.0 : la boîte mail (src/poste/mail). Elle occupe toute la fenêtre sous l'en-tête ; | `src/styles/mail.css` |
| `§MAIL-STYLE-ECRIRE` | 0.104.0 | `src/styles/mail.css` |
| `§MAIL-STYLE-RANGER` | 0.105.0 : couleurs, filtres, réponses attendues | `src/styles/mail.css` |
| `§MAIL-STYLE-SERIE` | 0.106.0 : un message à chacun | `src/styles/mail.css` |
| `§MAIL-SUGGERER` | Les contacts dont chaque mot tapé commence un mot du nom, de l'adresse ou du détail ; les plus écrits d'abord. | `src/lib/mailEcrire.ts` |
| `§MAIL-VEILLE` | Version 0.103.0 : la boîte mail depuis le reste de l'outil. L'enveloppe de l'en-tête compte les | `src/poste/mail/VeilleMail.tsx` |
| `§MAIL-VOLET` | Version 0.103.0 : le volet « Contexte ». À côté du message, ce que l'outil en comprend : qui | `src/poste/mail/VoletContexte.tsx` |

## MAILTO

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§MAILTO` | Lot 10 (0.107.0) : un lien « mailto: » cliqué ailleurs (une page web, un PDF, Word) devient | `src/lib/mailto.ts` |

## MARQUE

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§MARQUE` | Version 0.84.0 : le nom, le sous-titre et l'icône de l'outil, propres à chaque document. | `src/lib/marque.ts` |
| `§MARQUE-APPLIQUER` | Retient la marque du document, sur le poste aussi, et renomme l'onglet. | `src/lib/marque.ts` |
| `§MARQUE-COMPOSANTS` | L'icône de l'outil (d'origine ou choisie), et le formulaire qui choisit nom, | `src/components/Marque.tsx` |
| `§MARQUE-EQUIPE` | 0.84.0 : le nom, le sous-titre et l'icône de l'outil, modifiables après l'installation. | `src/ecrans/Equipe.tsx` |
| `§MARQUE-FORMULAIRE` | Nom, sous-titre et icône, avec l'aperçu de l'en-tête tel qu'il sera. | `src/components/Marque.tsx` |
| `§MARQUE-INSTALLATION` | 0.84.0 : le mot de passe accepté, on choisit le nom et l'icône avant de tout créer. | `src/ecrans/Installation.tsx` |
| `§MARQUE-LIRE` | La marque d'après la valeur de Configuration ; l'origine si elle manque ou est abîmée. | `src/lib/marque.ts` |
| `§MARQUE-PIED` | Un outil renommé garde la mention d'origine, après son propre nom. | `src/App.tsx` |

## MATIERE

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§MATIERE` | 0.82.0 (passe qualité, souhait de Clément) : la matière de l'outil. | `src/styles/matiere.css` |
| `§MATIERE-CHOIX` | Les cartes à choisir (thème, affichage, modèle d'un nouveau document) : des touches posées ; | `src/styles/matiere.css` |
| `§MATIERE-COMPOSANTS` | 0.82.0 : les matériaux de l'outil en composants (styles : §MATIERE, guide : | `src/components/Matiere.tsx` |
| `§MATIERE-DATE` | Le jour choisi du calendrier de date (§SAISIE-DATE-CALENDRIER) : la même lentille bleue | `src/styles/matiere.css` |
| `§MATIERE-GESTES` | 0.82.0 : les gestes de la matière (styles : src/styles/matiere.css, §MATIERE). | `src/lib/matiere.ts` |
| `§MATIERE-PISTES` | La perle qui glisse dans les groupes de choix. | `src/lib/matiere.ts` |
| `§MATIERE-REFRACTION` | Dans le logiciel (Chromium), le verre courbe la lumière sur ses bords : le décor | `src/styles/matiere.css` |
| `§MATIERE-REUTILISER` | Pour un nouvel élément, ne pas réinventer la matière : prendre une classe ci-dessous | `src/styles/matiere.css` |

## MENU

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§MENU-CLAVIER` | 0.86.0 : dans le menu, les flèches vont d'une vignette à sa voisine (haut et bas d'une | `src/components/BarreHaute.tsx` |
| `§MENU-CLAVIER-CALCUL` | Version 0.86.0 : se déplacer dans le menu principal au clavier (calculs purs, | `src/lib/navigationMenu.ts` |

## MES

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§MES-DOCUMENTS` | Version 0.111.0 : le socle commun de ce que l'équipe écrit. Documents, classeurs et modèles | `src/components/OngletsEcrits.tsx` |

## MESSAGERIE

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§MESSAGERIE-ALERTE` | Les postes déjà connus de ce navigateur ; un nouveau venu est signalé. | `src/hooks/useMessagerie.tsx` |
| `§MESSAGERIE-ANNONCES` | Version 0.28.4 : prévenir de l'arrivée d'un message. | `src/components/messagerie/Annonces.tsx` |
| `§MESSAGERIE-APERCUS` | Version 0.29.5 : un lien de l'outil collé dans un message s'affiche aussi sous la bulle, | `src/components/messagerie/ConversationTchat.tsx` |
| `§MESSAGERIE-AUTOCOLLANTS` | Version 0.28.3 (lot 17c) : les autocollants maison. | `src/components/messagerie/Autocollants.tsx` |
| `§MESSAGERIE-BANDEAU-DIRECT` | Version 0.28.1 (lot 17c) : le bandeau d'un partage en direct. | `src/components/messagerie/Direct.tsx` |
| `§MESSAGERIE-CLAVIER` | 0.86.0 : ouverte d'un geste, la fenêtre prend le focus ; rouverte au lancement | `src/components/messagerie/Messagerie.tsx` |
| `§MESSAGERIE-COMPLETER` | Remettre les clés que je tiens aux postes fiables qui ne les ont pas. | `src/hooks/useMessagerie.tsx` |
| `§MESSAGERIE-CONVERSATION` | Version 0.27.0 (lot 17b) : une conversation ouverte. | `src/components/messagerie/ConversationTchat.tsx` |
| `§MESSAGERIE-DEPOT` | 0.28.0 : un repère lâché sur la liste attend qu'on choisisse sa conversation. | `src/components/messagerie/Messagerie.tsx` |
| `§MESSAGERIE-DIRECT` | 0.28.1 : « en direct, jusqu'à l'arrêt ». Le message du partage est réécrit | `src/hooks/useMessagerie.tsx` |
| `§MESSAGERIE-ETAT` | Version 0.27.0 (lot 17b) : la messagerie chiffrée, côté poste. | `src/hooks/useMessagerie.tsx` |
| `§MESSAGERIE-FENETRE` | Version 0.27.0 (lot 17b) : la fenêtre flottante de la messagerie. | `src/components/messagerie/Messagerie.tsx` |
| `§MESSAGERIE-GLISSER` | Déplacer la fenêtre, puis la ranger dans le coin le plus proche. | `src/components/messagerie/Messagerie.tsx` |
| `§MESSAGERIE-LIENS` | Les adresses web et les liens de l'outil (#/…) d'un message, cliquables. | `src/components/messagerie/ConversationTchat.tsx` |
| `§MESSAGERIE-MENTIONS` | Version 0.28.2 (lot 17c) : « @ » et « # » dans les messages. | `src/components/messagerie/Mentions.tsx` |
| `§MESSAGERIE-MISE-EN-FORME` | 0.29.2 : entourer la sélection (**gras**, *italique*, ~~barré~~), ou poser des puces. | `src/components/messagerie/ConversationTchat.tsx` |
| `§MESSAGERIE-MOTS-DE-PASSE` | Version 0.29.14 : la clé de secours dans le gestionnaire de mots de | `src/technique/motsDePasse.ts` |
| `§MESSAGERIE-OBJET` | Version 0.28.0 (lot 17c) : un repère partagé dans la messagerie. | `src/components/messagerie/ObjetRepere.tsx` |
| `§MESSAGERIE-OBJET-DIRECT` | 0.28.1 : un partage en direct, avec « Suivre » ou « Arrêter ». | `src/components/messagerie/ConversationTchat.tsx` |
| `§MESSAGERIE-PARTAGER` | 0.28.0 : un repère (où j'en suis, ou un élément choisi), avec le texte en cours comme mot. | `src/components/messagerie/ConversationTchat.tsx` |
| `§MESSAGERIE-POSTE` | La clé de ce poste : relue, ou créée et publiée. | `src/hooks/useMessagerie.tsx` |
| `§MESSAGERIE-POSTES` | Version 0.27.0 (lot 17b) : vos postes et votre clé de secours. | `src/components/messagerie/Postes.tsx` |
| `§MESSAGERIE-RECHERCHE` | 0.28.2 : chercher dans la conversation (les messages déchiffrés sur ce poste). | `src/components/messagerie/ConversationTchat.tsx` |
| `§MESSAGERIE-SONDAGE` | Version 0.28.3 (lot 17c) : les sondages, et les événements planifiés. | `src/components/messagerie/Sondage.tsx` |
| `§MESSAGERIE-TACHE` | Version 0.28.2 (lot 17c) : un message devient une tâche. | `src/components/messagerie/VersTache.tsx` |
| `§MESSAGERIE-TEXTE-FORMATE` | 0.29.2 : la mise en forme légère d'un message, à l'affichage. | `src/components/messagerie/ConversationTchat.tsx` |

## MESURES

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§MESURES-DECIDEES` | Version 0.89.0 (piste 3) : les mesures de carte scolaire décidées, une par | `src/lib/mesuresDecidees.ts` |
| `§MESURES-DEPUIS-SIMULATION` | Les mesures d'un jeu simulé (vos mesures ou un scénario), prêtes à | `src/lib/mesuresDecidees.ts` |
| `§MESURES-FENETRE` | Saisir ou modifier une mesure. L'école se choisit dans l'annuaire (le libellé de | `src/components/MesuresDecideesCS.tsx` |
| `§MESURES-HOOK` | Les mesures décidées, lues à la demande (cette page seule s'en sert). | `src/components/MesuresDecideesCS.tsx` |
| `§MESURES-ONGLET` | Version 0.89.0 (piste 3) : l'onglet « Mesures » de la carte scolaire. | `src/components/MesuresDecideesCS.tsx` |
| `§MESURES-REPRENDRE` | Inscrire d'un geste les mesures simulées (les vôtres ou celles d'un scénario). | `src/components/MesuresDecideesCS.tsx` |

## MINI

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§MINI-CALENDRIER` | Un mois, du lundi au dimanche ; flèches du clavier, Entrée pour choisir. | `src/components/BulleFlottante.tsx` |

## MISE

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§MISE-A-JOUR` | Les mises à jour du widget. | `src/lib/miseAJour.ts` |
| `§MISE-A-JOUR-BANDEAU` | Le bandeau discret « Une nouvelle version est disponible ». | `src/components/BandeauMiseAJour.tsx` |

## MODELE

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§MODELE-AUTEUR` | 0.76.0 (idée de Clément) : à l'enregistrement d'un modèle, ce qui se rapporte à son | `src/lib/modeleAuteur.ts` |
| `§MODELE-CLASSEUR` | Version 0.111.0 : la fiche d'un classeur de « Calculer ». | `src/donnees/modele.ts` |
| `§MODELE-CORRECTEUR` | Lot 18 : un mot du dictionnaire de la division. | `src/donnees/modele.ts` |
| `§MODELE-PROCEDURE` | Version 0.20.2 : une procédure de la bibliothèque. | `src/donnees/modele.ts` |
| `§MODELE-REGISTRE` | Lot 16 (0.20.0) : une ligne du registre du courrier départ. | `src/donnees/modele.ts` |

## MODELES

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§MODELES-ASSISTANT` | L'assistant « Préparer l'édition suivante » et la fenêtre des modèles. | `src/components/Editions.tsx` |
| `§MODELES-DECALER` | Une date décalée d'un an (ou plus), ramenée au jour ouvré précédent si besoin. | `src/lib/modeles.ts` |
| `§MODELES-EDITIONS` | Les modèles de dossiers annuels (lot 12). | `src/lib/modeles.ts` |
| `§MODELES-GESTION` | 0.81.0 (souhait de Clément) : l'onglet « Modèles » de Rédiger, à côté de la liste | `src/components/GestionModeles.tsx` |
| `§MODELES-PAGE` | Les modèles de dossiers annuels : la liste, l'édition suivante en un clic, l'entretien. | `src/ecrans/Modeles.tsx` |
| `§MODELES-SUIVANTE` | La proposition d'édition suivante : tâches, jalons et dates, prêts à être revus. | `src/lib/modeles.ts` |

## MOMENTS

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§MOMENTS-JOURNEE` | Le moment de la journée : matin, midi, après-midi, vendredi, après l'heure, week-end… | `src/lib/moments.ts` |
| `§MOMENTS-PAQUES` | La date de Pâques (algorithme de Meeus), dont dépendent trois jours fériés. | `src/lib/moments.ts` |
| `§MOMENTS-TEMPS` | Le temps qui passe : vacances scolaires (zone B, académie d'Orléans-Tours), jours | `src/lib/moments.ts` |

## NAISSANCES

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§NAISSANCES` | Version 0.41.0 (lot 22) : les naissances par commune, pour projeter la petite section. | `src/lib/naissances.ts` |
| `§NAISSANCES-ACTUALISER` | Relit les naissances (au plus une fois par mois, sauf si l'on force). Ne lève jamais. | `src/technique/naissances.ts` |
| `§NAISSANCES-BLOC` | Version 0.41.0 : les naissances par commune dans « Méthode et paramètres » : | `src/components/NaissancesCS.tsx` |
| `§NAISSANCES-RAPPORT` | Le rapport des naissances entre deux années pour une ou plusieurs communes | `src/lib/naissances.ts` |
| `§NAISSANCES-SOURCE` | Version 0.41.0 : la lecture des naissances par commune auprès de l'Insee. | `src/technique/naissances.ts` |

## NAVIGATION

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§NAVIGATION-ENVELOPPE` | Le changement de page passe par cette enveloppe. Dans le widget, elle ne fait | `src/navigation.ts` |
| `§NAVIGATION-LIEN` | Page → adresse. Toujours passer par cette fonction pour fabriquer un lien interne : | `src/navigation.ts` |
| `§NAVIGATION-LIRE` | Adresse → page. Les morceaux de l'adresse sont décodés ici, et ici seulement. | `src/navigation.ts` |
| `§NAVIGATION-ROUTES` | La navigation par l'adresse : « #/dossiers/12 », « #/carte/commune/28218 »… | `src/navigation.ts` |

## NOTIFICATIONS

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§NOTIFICATIONS-CENTRE` | Le centre de notifications (la cloche) et la création des rappels d'échéance à l'ouverture. | `src/components/CentreNotifications.tsx` |
| `§NOTIFICATIONS-ECRIRE` | Les notifications à écrire avec une modification, en respectant les choix de chacun. | `src/lib/notifications.ts` |
| `§NOTIFICATIONS-MODIFICATION` | Qui prévenir d'une modification, et de quoi. | `src/lib/notifications.ts` |
| `§NOTIFICATIONS-RAPPELS` | Les rappels d'échéance que mon widget doit créer pour moi (3 jours avant, et le dépassement). | `src/lib/notifications.ts` |
| `§NOTIFICATIONS-REGLES` | Les notifications, affichées dans l'outil seulement (un courriel | `src/lib/notifications.ts` |

## NUMERISATION

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§NUMERISATION` | Les documents numérisés, sur le poste : lire, reconnaître, alléger. | `src/technique/numerisation.ts` |
| `§NUMERISATION-ANALYSER` | Le PDF a-t-il son texte ? Moins de 30 caractères par page en moyenne : c'est un scan. | `src/technique/numerisation.ts` |
| `§NUMERISATION-CASES` | Version 0.21.8 : sur un scan, chaque case d'un tableau à filets est lue à | `src/technique/numerisation.ts` |
| `§NUMERISATION-CHERCHABLE` | Un PDF numérisé (ou une image) devient un PDF léger dont le texte | `src/technique/numerisation.ts` |
| `§NUMERISATION-COUCHE-TEXTE` | Version 0.32.0 : le texte reconnu, posé sous les pages d'un PDF | `src/technique/numerisation.ts` |
| `§NUMERISATION-DATES` | Les dates d'une note, à placer en jalons du dossier. | `src/components/Numerisation.tsx` |
| `§NUMERISATION-DATES-CHOIX` | 0.54.0 : la liste des dates à cocher, partagée par un document joint | `src/components/Numerisation.tsx` |
| `§NUMERISATION-FENETRES` | Tirer d'un document un tableau (vers Excel) ou des dates (vers les | `src/components/Numerisation.tsx` |
| `§NUMERISATION-GRILLE` | Version 0.21.8 : les traits d'un tableau, repérés sur l'image d'une page. | `src/technique/grille.ts` |
| `§NUMERISATION-MOTS` | Les mots d'une page, avec leur position : lus dans le PDF s'il est numérique, reconnus sinon. | `src/technique/numerisation.ts` |
| `§NUMERISATION-PREPARER` | Ce que l'outil fait d'un fichier avant de le joindre : un PDF numérisé | `src/technique/numerisation.ts` |
| `§NUMERISATION-REDRESSER` | Version 0.21.8 : une page numérisée de travers. | `src/technique/numerisation.ts` |
| `§NUMERISATION-TABLEAU` | Le tableau d'une page, à copier dans Excel ou à télécharger. | `src/components/Numerisation.tsx` |
| `§NUMERISATION-TEXTE` | Le texte de tout le document (pour en tirer des dates). | `src/technique/numerisation.ts` |

## OBJET

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§OBJET-GRAS` | 0.93.0 (souhait de Clément) : toute la ligne d'objet en gras, pas seulement « Objet : ». | `src/lib/courrierVersEcrit.ts` |

## ONGLET

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§ONGLET` | Reconnaître cet onglet (ou cette fenêtre du logiciel) après un rechargement. Sert à la présence dans | `src/technique/onglet.ts` |

## ORGANIGRAMME

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§ORGANIGRAMME-PAGE` | L'organigramme de la division : qui fait quoi, et comment le joindre. | `src/ecrans/Organigramme.tsx` |
| `§ORGANIGRAMME-REGLES` | L'organigramme de la division, déduit de la table Agents. | `src/lib/organigramme.ts` |

## OUTILS

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§OUTILS-ICONES` | Version 0.29.8 : fabrique le catalogue des icônes insérables dans les écrits | `outils/icones.mjs` |
| `§OUTILS-REPERES` | Fabrique docs/REPERES.md, la table des repères « § » semés dans le code. | `outils/reperes.mjs` |

## PAGE

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§PAGE-HOTE` | La page qui accueille le widget dans Grist. | `index.html` |

## PANNEAU

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§PANNEAU-DEPLACABLE` | 0.79.0 (souhait de Clément) : les outils de Rédiger et le bandeau des champs à | `src/components/PanneauDeplacable.tsx` |
| `§PANNEAU-PETIT-ECRAN` | 0.93.0 (remarque de Clément : sur petit écran, les panneaux « se font la malle »). | `src/components/PanneauDeplacable.tsx` |

## PAPIER

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§PAPIER-ENTETE` | Version 0.21.0 : le papier à en-tête de la division, et l'en-tête qu'on en tire. | `src/lib/papierEnTete.ts` |
| `§PAPIER-ENTETE-REGLAGES` | Le papier à en-tête de la division (l'administrateur le règle). | `src/components/VueEnTete.tsx` |
| `§PAPIER-LARGEUR-UTILE` | Version 0.21.6 : avec une mention, la première rangée de l'en-tête tient | `src/lib/papierEnTete.ts` |
| `§PAPIER-LIGNE-AGENT` | 0.72.0 : dans « Affaire suivie par », le numéro de chaque agent est mis | `src/lib/papierEnTete.ts` |
| `§PAPIER-MENTION-PROPORTIONS` | Version 0.21.3 : la mention suit le logo, quelle que soit sa taille. | `src/lib/papierEnTete.ts` |
| `§PAPIER-SERVICE-PROPORTIONS` | Version 0.21.4 : avec une mention, le nom du service suit lui | `src/components/VueEnTete.tsx` |

## PARTICULES

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§PARTICULES` | Version 0.25.0 : la gerbe de particules autour de l'avatar, quand on monte d'un | `src/components/Particules.tsx` |
| `§PARTICULES-LANCER` | Une gerbe autour d'un élément (l'avatar). `intensite` multiplie le nombre de | `src/components/Particules.tsx` |

## PASTILLE

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§PASTILLE-GLISSANTE` | Version 0.86.0 : la brique commune de « l'entrée active qui glisse ». Dans un | `src/hooks/usePastilleGlissante.ts` |

## PAUSE

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§PAUSE-BLAGUES` | Le bouton « Une pause ? » : les blagues de la table Blagues, tirées sans répétition. | `src/lib/blagues.ts` |
| `§PAUSE-BLAGUES-INITIALES` | Les blagues livrées avec l'outil, ajoutées une seule fois à un document. | `src/lib/blagues.ts` |
| `§PAUSE-BOUTON` | Le bouton « Une pause ? » : une blague racontée en trois temps. | `src/components/Pause.tsx` |

## PDF

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§PDF-ASSEMBLER` | Un PDF numérisé, refait : plus léger, et dont le texte se sélectionne et se cherche. | `src/lib/pdfCherchable.ts` |
| `§PDF-COUCHE-TEXTE` | Version 0.32.0 : pose le texte reconnu, invisible, sur les pages d'un PDF | `src/lib/pdfCherchable.ts` |

## PERSONNALISATION

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§PERSONNALISATION-APPARENCE` | Applique le thème (clair ou sombre) et la couleur d'accent de la personne, sur ce poste. | `src/components/Apparence.tsx` |
| `§PERSONNALISATION-AVATAR` | L'avatar d'une personne : celui qu'elle a choisi, ou celui tiré au sort à son arrivée. | `src/components/Avatar.tsx` |
| `§PERSONNALISATION-NUANCIER` | Le choix d'une couleur illustrative du DSFR (pastilles rondes, utilisables au clavier). | `src/components/Nuancier.tsx` |
| `§PERSONNALISATION-PHOTO` | La photo d'avatar, recadrée au centre et réduite sur l'appareil avant d'être rangée | `src/lib/photo.ts` |
| `§PERSONNALISATION-RACCOURCIS` | « Mes raccourcis » sur l'accueil, et l'étoile qui en ajoute un depuis une fiche. | `src/components/Raccourcis.tsx` |
| `§PERSONNALISATION-REGLES` | La personnalisation visuelle (lot 10) : avatar, thème, couleur | `src/lib/personnalisation.ts` |

## PHOTOS

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§PHOTOS` | Version 0.35.2 (lot 22) : les « photos » des projections de la carte scolaire. | `src/lib/photos.ts` |
| `§PHOTOS-PANNEAU` | Version 0.35.2 : le tiroir des photos de la carte scolaire (§PHOTOS). On y | `src/components/PhotosCS.tsx` |

## PIECES

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§PIECES-VERSIONS` | 0.47.0 : les versions précédentes, de la plus récente à la plus ancienne. Elles | `src/donnees/modele.ts` |
| `§PIECES-VERSIONS-CELLULE` | 0.47.0 : la cellule « Fichier » d'une pièce qui reçoit une nouvelle version : | `src/lib/documents.ts` |
| `§PIECES-VERSIONS-LISTE` | 0.47.0 : les versions précédentes, à télécharger ou à rétablir. | `src/components/Documents.tsx` |
| `§PIECES-VERSIONS-RETABLIR` | 0.47.0 : une version précédente repasse en tête (la courante est gardée). | `src/components/Documents.tsx` |

## PIEGE

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§PIEGE-FOCUS` | Version 0.86.0 : la brique commune qui garde le clavier dans ce qui est ouvert | `src/hooks/usePiegeFocus.ts` |

## PILOTAGE

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§PILOTAGE-CALCULS` | Les calculs de la tour de contrôle (une carte par personne encadrée) et des vues | `src/lib/pilotage.ts` |
| `§PILOTAGE-ETAT-DIVISION` | L'état de la division, ouvert à tous : chiffres par bureau et dossiers en retard, en résumé. | `src/ecrans/EtatDivision.tsx` |
| `§PILOTAGE-PAGE` | La tour de contrôle de l'encadrement : une carte par personne, sa charge, ses alertes, ses coups de main. | `src/ecrans/Pilotage.tsx` |
| `§PILOTAGE-RESERVE` | 0.87.0 : l'état vide de la charte (icône, une phrase, une sortie), au lieu d'une ligne seule. | `src/ecrans/Pilotage.tsx` |

## POSTE

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§POSTE-ALBERT-COMPLETION` | Le moteur de la complétion au fil de la saisie (§ALBERT-COMPLETION), dans le | `src/poste/completionAlbert.ts` |
| `§POSTE-ALBERT-MODELE` | Le modèle d'Albert retenu, demandé une fois par ouverture du logiciel (choisirModele, dans lib/albert.ts), | `src/poste/albertPoste.ts` |
| `§POSTE-ALBERT-REDIGER` | Albert dans Rédiger, à la manière des meilleurs éditeurs : là où l'on écrit. | `src/components/AlbertRediger.tsx` |
| `§POSTE-ALBERT-RELECTEUR` | Dans le logiciel pour Windows, Albert relit en arrière-plan (§ALBERT-RELECTURE). | `src/poste/relecteurAlbert.ts` |
| `§POSTE-BARRE` | Dans le logiciel pour Windows, l'en-tête sert aussi à déplacer la fenêtre (double-clic : | `src/components/BarreHaute.tsx` |
| `§POSTE-BOITE-MAIL-ENVOYER` | Remet un message au serveur d'envoi ; faux : parti, mais la copie n'a pas pu être rangée dans « Envoyés ». | `src/poste/pont.ts` |
| `§POSTE-BOUTON-MAJ` | Le bouton rond de l'en-tête : « Rechercher une mise à jour ». La réponse arrive | `src/poste/MiseAJour.tsx` |
| `§POSTE-BOUTON-PLEIN-ECRAN` | Fenêtre ordinaire : un bouton rond dans l'en-tête, à côté de la cloche, pour | `src/poste/CommandesFenetre.tsx` |
| `§POSTE-BUREAU` | Lot C du logiciel pour Windows : ce qui en fait un vrai logiciel de bureau. | `src/poste/bureau.tsx` |
| `§POSTE-BUREAU-COQUILLE` | Dans le logiciel pour Windows : notifications de Windows et raccourcis clavier. | `src/App.tsx` |
| `§POSTE-BUREAUTIQUE` | 0.99.0 : un document converti par Word ou Excel du poste, sans les afficher | `src/poste/pont.ts` |
| `§POSTE-CLE-ALBERT-RAPIDE` | Lot I : la clé Albert, demandée dans le panneau des paramètres tant | `src/poste/CleAlbertRapide.tsx` |
| `§POSTE-CLE-FORME` | Une clé Grist a-t-elle la bonne forme ? 40 caractères hexadécimaux (chiffres, a à f). | `src/lib/poste.ts` |
| `§POSTE-CLE-RECONNUE` | Je dis tout de suite si la clé collée a la bonne forme, sans jamais l'afficher. | `src/poste/ReglagesPoste.tsx` |
| `§POSTE-COMMANDES-FENETRE` | Les commandes de la fenêtre, au bout de l'en-tête, en plein écran fenêtré | `src/poste/CommandesFenetre.tsx` |
| `§POSTE-COPIES` | Lot D du logiciel pour Windows : modifier une pièce jointe dans Word ou Excel. | `src/poste/copies.tsx` |
| `§POSTE-DEFILEMENT` | Le défilement doux à la molette, dans le logiciel pour Windows seulement. | `src/poste/defilement.ts` |
| `§POSTE-DEMARRAGE` | Le démarrage du logiciel du poste : les réglages d'abord s'il en manque, puis l'outil. | `src/poste/Poste.tsx` |
| `§POSTE-DIAGNOSTIC-CI` | Fabrique le .exe du diagnostic du poste (poste/diagnostic) sur un Windows de | `.github/workflows/diagnostic-poste.yml` |
| `§POSTE-ECRAN-MAJ` | 0.9.1 : l'écran d'installation d'une mise à jour, aux couleurs de l'outil, à la | `src/poste/MiseAJour.tsx` |
| `§POSTE-ECRAN-REGLAGES` | Les réglages du logiciel du poste : l'adresse du document, la clé Grist, la clé | `src/poste/ReglagesPoste.tsx` |
| `§POSTE-FENETRE` | Le « plein écran fenêtré » du logiciel pour Windows : sans barre de titre, agrandie. | `src/poste/fenetre.ts` |
| `§POSTE-FENETRES` | Lot F : une page de l'outil dans une autre fenêtre du logiciel. | `src/poste/fenetres.ts` |
| `§POSTE-FENETRES-BOUTON` | Lot F : la page affichée dans une nouvelle fenêtre (Ctrl Maj N). | `src/poste/CommandesFenetre.tsx` |
| `§POSTE-FLUIDITE` | Lot A du logiciel pour Windows : des mouvements plus doux, sans rien changer au widget. | `src/poste/fluidite.ts` |
| `§POSTE-HORS-LIGNE` | Lot G : le logiciel pour Windows sans réseau (ou sans Grist). Plutôt qu'un | `src/App.tsx` |
| `§POSTE-HORS-LIGNE-BANDEAU` | Lot G : le bandeau de la consultation hors ligne (logiciel pour Windows). | `src/components/BandeauHorsLigne.tsx` |
| `§POSTE-LECTURES` | Pour le logiciel du poste (poste/pilotage) : lire l'adresse d'un document Grist, et | `src/lib/poste.ts` |
| `§POSTE-LECTURES-VERDICT` | Ce que veut dire la réponse d'une vérification. | `src/lib/poste.ts` |
| `§POSTE-LIAISONS` | Lot E du logiciel pour Windows : les fichiers liés synchronisés. | `src/poste/liaisons.tsx` |
| `§POSTE-LIAISONS-CONFLIT` | Quelqu'un a remplacé la pièce dans l'outil : on garde les deux. | `src/poste/liaisons.tsx` |
| `§POSTE-LIAISONS-LIER` | « Lier un fichier de mon poste » : choisir, joindre, se souvenir. | `src/poste/liaisons.tsx` |
| `§POSTE-LIAISONS-SYNCHRO` | Le relevé régulier et les envois ; monté une fois, dans la coquille de l'outil. | `src/poste/liaisons.tsx` |
| `§POSTE-LIEN-RECU` | Côté page, ce que fait le logiciel d'un lien « Ouvrir dans le logiciel » (§POSTE-LIEN-PROFOND) : | `src/poste/lienProfond.ts` |
| `§POSTE-MAIL-ESSAI` | La section « Boîte mail » des réglages du poste (0.102.0 : un essai de connexion ; | `src/poste/BoiteMailEssai.tsx` |
| `§POSTE-MAJ` | Les mises à jour du logiciel, côté interface (§POSTE-PILOTAGE-MAJ pour le programme). | `src/poste/MiseAJour.tsx` |
| `§POSTE-MAJ-ETAT` | 0.55.0 : un seul état partagé (toast, bouton de l'en-tête, réglages), pour que | `src/poste/MiseAJour.tsx` |
| `§POSTE-MAJ-FAITE` | 0.9.1 : au redémarrage, « Pilotage DPM est à jour », avec les nouveautés. | `src/poste/MiseAJour.tsx` |
| `§POSTE-MAJ-NOUVEAUTES` | Les nouveautés à montrer : les versions du journal (CHANGELOG) plus récentes | `src/poste/MiseAJour.tsx` |
| `§POSTE-NAVIGATEUR` | Ce que le navigateur faisait pour l'outil, refait pour le logiciel du poste. | `src/poste/navigateur.ts` |
| `§POSTE-NOTIFICATIONS-WINDOWS` | Les nouvelles notifications de la cloche, en notifications de Windows. | `src/poste/bureau.tsx` |
| `§POSTE-NOUVEAUTES` | 0.55.0 : le toast déployé en fenêtre. La carte part de la place et de la taille | `src/poste/MiseAJour.tsx` |
| `§POSTE-PAR-DEFAUT-PAGE` | Lot 10 (0.107.0) : ce que la page fait de ce que Windows confie au logiciel | `src/poste/ouverture.ts` |
| `§POSTE-PAR-DEFAUT-PONT` | Lot 10 (0.107.0) : ce que Windows a confié au logiciel (un PDF, un .eml, un .ics | `src/poste/pont.ts` |
| `§POSTE-PAR-DEFAUT-REGLAGES` | Lot 10 (0.107.0) : ce que le logiciel sait ouvrir, et où l'agent le choisit. | `src/poste/ReglagesPoste.tsx` |
| `§POSTE-PARAMETRES` | Dans le logiciel pour Windows, « Installer » n'a pas de sens : à sa place, les réglages | `src/components/BarreHaute.tsx` |
| `§POSTE-PIED` | Dans le logiciel pour Windows, rien à installer : ses réglages à la place. | `src/App.tsx` |
| `§POSTE-PILOTAGE-CI` | Fabrique Pilotage DPM pour Windows (poste/pilotage) sur un Windows de GitHub : d'abord | `.github/workflows/poste-pilotage.yml` |
| `§POSTE-PILOTAGE-PUBLICATION` | Quand la version de tauri.conf.json est nouvelle (pas encore d'étiquette | `.github/workflows/poste-pilotage.yml` |
| `§POSTE-POLICE-SYSTEME-LIEN` | 0.73.3 : le logiciel pour Windows fournit l'Arial du poste au PDF de | `src/lib/policeSysteme.ts` |
| `§POSTE-PONT` | Le pont entre l'interface et le programme du logiciel du poste (poste/pilotage). | `src/poste/pont.ts` |
| `§POSTE-PONT-ALBERT` | Albert | `src/poste/pont.ts` |
| `§POSTE-PONT-BUREAU` | Lot C : Windows natif | `src/poste/pont.ts` |
| `§POSTE-PONT-EDITION` | Lot D : modifier une pièce | `src/poste/pont.ts` |
| `§POSTE-PONT-FICHIERS` | Fichiers et liens | `src/poste/pont.ts` |
| `§POSTE-PONT-GRIST` | Grist par la clé | `src/poste/pont.ts` |
| `§POSTE-PONT-LIAISONS` | Lot E : fichiers liés | `src/poste/pont.ts` |
| `§POSTE-PONT-MAIL` | La boîte mail | `src/poste/pont.ts` |
| `§POSTE-PONT-MAJ` | Mises à jour | `src/poste/pont.ts` |
| `§POSTE-PREMIER-LANCEMENT` | Lot H : le tout premier lancement du logiciel, en trois temps. | `src/poste/PremierLancement.tsx` |
| `§POSTE-RACCOURCIS` | Les raccourcis clavier du logiciel. | `src/poste/bureau.tsx` |
| `§POSTE-REGLAGE-VERSIONS` | Lot E : combien de versions précédentes garder pour une pièce mise à jour. | `src/poste/ReglagesPoste.tsx` |
| `§POSTE-RESUME` | « Résumer avec Albert » : le résumé d'une pièce jointe, dans le logiciel pour Windows. | `src/poste/FenetreResume.tsx` |
| `§POSTE-TOAST-FICHIER` | 0.72.0 : « Enregistré dans Téléchargements », en toast centré en haut de la | `src/poste/navigateur.ts` |
| `§POSTE-TOAST-MAJ` | 0.55.0 : le toast des mises à jour, en haut à droite (0.55.2). Il entre en glissant, se | `src/poste/MiseAJour.tsx` |
| `§POSTE-TRANSPORT` | Le second transport (§DONNEES-TRANSPORT) : Grist par la clé API, pour le logiciel | `src/poste/transportPoste.ts` |

## PRESENCE

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§PRESENCE` | Version 0.88.0 : qui a l'outil ouvert en ce moment, pour le statut automatique « En ligne » | `src/donnees/presence.ts` |

## PRESENTATION

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§PRESENTATION` | Version 0.38.1 (lot 22) : la carte scolaire à présenter. | `src/components/PresentationCS.tsx` |
| `§PRESENTATION-AUTONOME` | Le fichier « Emporter pour présenter ». | `src/components/PresentationCS.tsx` |

## PREVISIONS

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§PREVISIONS` | Version 0.35.2 (lot 22) : les prévisions d'effectifs des directeurs d'école. | `src/lib/previsions.ts` |
| `§PREVISIONS-ECARTS` | Un écart notable entre deux effectifs : au moins `eleves` élèves ET au moins | `src/lib/previsions.ts` |
| `§PREVISIONS-HOOK` | Version 0.35.2 : les prévisions des directeurs et les photos de la carte | `src/hooks/useTablesCS.ts` |
| `§PREVISIONS-IMPORT` | Version 0.35.2 : la fenêtre d'import des prévisions des directeurs | `src/components/ImportPrevisions.tsx` |
| `§PREVISIONS-LECTURE` | Une feuille du tableau des prévisions. `ecoles` sert à retrouver une école | `src/lib/previsions.ts` |
| `§PREVISIONS-ONDE` | Version 0.42.0 : l'extraction « Consultation des prévisions au niveau | `src/lib/previsions.ts` |

## PROCEDURES

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§PROCEDURES` | La bibliothèque de procédures : ce que fait la division, écrit une fois, à plusieurs. | `src/lib/procedures.ts` |
| `§PROCEDURES-EDITEUR` | L'éditeur d'une procédure, à plusieurs en direct. | `src/components/EditeurProcedure.tsx` |
| `§PROCEDURES-HISTORIQUE` | Les séances de travail : qui a écrit, quand. | `src/lib/procedures.ts` |
| `§PROCEDURES-JOURNAL` | L'édition à plusieurs en direct. Chaque modification d'un texte est une | `src/lib/procedures.ts` |
| `§PROCEDURES-MOTS` | Ce qui change, dans les phrases, entre une procédure et un document. | `src/ecrans/Procedures.tsx` |
| `§PROCEDURES-NATURES` | Version 0.20.3 : la même table, le même éditeur, deux usages. Une procédure | `src/lib/procedures.ts` |
| `§PROCEDURES-PAGE` | La bibliothèque de procédures et les documents : la liste et la recherche, un | `src/ecrans/Procedures.tsx` |
| `§PROCEDURES-PLIER` | La règle commune à tous les postes. | `src/lib/procedures.ts` |
| `§PROCEDURES-PRESENCE` | Qui a la procédure ouverte, et où est son curseur. | `src/lib/procedures.ts` |
| `§PROCEDURES-PRESENCE-ONGLET` | Version 0.21.7 : la présence est rattachée à l'onglet, pas à la | `src/technique/onglet.ts` |
| `§PROCEDURES-RUBAN` | Le ruban des écrits (procédures et documents). | `src/components/RubanEcrit.tsx` |
| `§PROCEDURES-SCHEMA` | Ce qu'un écrit (procédure ou document) peut contenir. Tous les postes doivent | `src/lib/editeurProcedure.ts` |
| `§PROCEDURES-TEXTE` | Le texte brut d'une procédure, sa recherche, et le modèle de départ. | `src/lib/procedures.ts` |

## PROJECTIONS

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§PROJECTIONS` | Version 0.35.0 (lot 22) : la projection des effectifs des rentrées suivantes. | `src/lib/projections.ts` |
| `§PROJECTIONS-CALCUL` | Projette toutes les écoles jusqu'à la rentrée `cible`, rentrée par rentrée | `src/lib/projections.ts` |
| `§PROJECTIONS-CONTROLE` | Refait la projection de chacune des `combien` dernières rentrées connues à | `src/lib/projections.ts` |
| `§PROJECTIONS-JUSTESSE-ECOLE` | 0.39.1 : la justesse passée de l'école dans son détail : ses écarts | `src/components/ProjectionsCS.tsx` |
| `§PROJECTIONS-LIGNES` | Version 0.35.1 : une ligne du tableau des projections, pour une école ou | `src/lib/projections.ts` |
| `§PROJECTIONS-LIGNES-TOUTES` | Version 0.35.3 : les lignes de toutes les écoles projetées (un RPI | `src/lib/projections.ts` |
| `§PROJECTIONS-MARGE-ECOLE` | 0.39.1 : la justesse passée d'une école, et la marge qui en découle. | `src/lib/projections.ts` |
| `§PROJECTIONS-NAISSANCES` | 0.41.0 : le rapport des naissances de la commune de l'école entre les | `src/lib/projections.ts` |
| `§PROJECTIONS-ONGLET` | Version 0.35.0 : l'onglet « Projections » de la carte scolaire. | `src/components/ProjectionsCS.tsx` |

## PROTECTION

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§PROTECTION-DOCUMENT` | Reconnaître un document de l'outil, et demander un mot de passe avant | `src/grist/protection.ts` |
| `§PROTECTION-ECRAN` | Document inconnu : on explique, puis on demande le mot de passe avant de créer | `src/ecrans/Installation.tsx` |
| `§PROTECTION-NATURE` | Complet, en retard (mise à jour libre) ou inconnu (mot de passe). | `src/grist/protection.ts` |
| `§PROTECTION-VERIFIER` | Le mot de passe donne-t-il l'empreinte attendue ? | `src/grist/protection.ts` |

## PUBLICATION

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§PUBLICATION` | La publication du widget sur GitHub Pages, à chaque envoi sur « main ». | `.github/workflows/publication.yml` |

## PUBLIPOSTAGE

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§PUBLIPOSTAGE-MENTIONS` | 0.57.0 : les mentions que le droit impose, à l'aperçu de « Publiposter ». | `src/components/MentionsCourrier.tsx` |

## RAPPROCHER

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§RAPPROCHER` | Version 0.109.0 : « Rapprocher deux tableaux », la RECHERCHEX sans formule à écrire. | `src/lib/rapprochement.ts` |
| `§RAPPROCHER-ANNUAIRE` | L'annuaire de l'outil, comme un classeur à deux feuilles. | `src/outils/Rapprocher.tsx` |
| `§RAPPROCHER-CLASSEUR` | Version 0.109.0 : le résultat de « Rapprocher deux tableaux » (§RAPPROCHER), en | `src/lib/rapprochementClasseur.ts` |
| `§RAPPROCHER-CLE` | La forme de comparaison d'une cellule. | `src/lib/rapprochement.ts` |
| `§RAPPROCHER-DEVINER` | La colonne commune : celle dont les valeurs se retrouvent le plus en face, et qui | `src/lib/rapprochement.ts` |
| `§RAPPROCHER-FEUILLES` | Les feuilles du classeur produit. | `src/lib/rapprochementClasseur.ts` |
| `§RAPPROCHER-LIGNES` | Chaque ligne du tableau, avec ce qu'elle trouve dans la référence. | `src/lib/rapprochement.ts` |
| `§RAPPROCHER-PHRASE` | La formule d'une colonne, dite en une phrase. | `src/lib/rapprochementClasseur.ts` |
| `§RAPPROCHER-PLAN` | Où va chaque chose, et la formule de chaque colonne. | `src/lib/rapprochementClasseur.ts` |
| `§RAPPROCHER-PROCHES` | Les écritures voisines (« Chateaudin » pour « Châteaudun »). Deux garde-fous : un | `src/lib/rapprochement.ts` |
| `§RAPPROCHER-VALEUR` | Ce qu'une ligne rapporte (le même résultat que la formule, calculé ici). | `src/lib/rapprochementClasseur.ts` |

## RECHERCHE

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§RECHERCHE-BONUS` | Le coup de pouce du contexte pour un résultat déjà trouvé (score > 0). | `src/lib/contexteRecherche.ts` |
| `§RECHERCHE-CLASSEMENT` | Un score : 0 si un mot manque, plus haut si le titre commence par un mot. | `src/components/RecherchePartout.tsx` |
| `§RECHERCHE-COLLER` | Lot L : une UAI ou un numéro du registre collé tel quel mène droit à sa fiche, | `src/components/RecherchePartout.tsx` |
| `§RECHERCHE-CONTEXTE` | Lot K (0.63.0) : « Rechercher partout » tient compte de ce que l'on fait. | `src/lib/contexteRecherche.ts` |
| `§RECHERCHE-COURRIERS` | 0.44.2 : le registre du courrier départ (objet, destinataires) et les modèles de courrier. | `src/components/RecherchePartout.tsx` |
| `§RECHERCHE-ENTETE-POSTE` | Lot B du logiciel pour Windows : quand l'en-tête a la place (§STYLE-POSTE-RECHERCHE), | `src/components/RecherchePartout.tsx` |
| `§RECHERCHE-NOTER` | Lot K : toute recherche (la barre, la carte, l'annuaire…) est notée sur le poste | `src/components/Reprendre.tsx` |
| `§RECHERCHE-OUVERTURE` | Lot K : avant de taper, ce que j'ai fait récemment, puis ce qui presse. | `src/components/RecherchePartout.tsx` |
| `§RECHERCHE-PARTOUT` | Depuis 0.29.0 (lot 19), Ctrl + K (ou la loupe de la barre du haut) est pour | `src/components/Console.tsx` |
| `§RECHERCHE-PIECES` | 0.44.2 : les pièces jointes des dossiers visibles, par leur nom et le début de leur | `src/components/RecherchePartout.tsx` |
| `§RECHERCHE-SOURCES` | Version 0.29.0 (lot 19) : ce que « Rechercher partout » sait trouver. | `src/components/RecherchePartout.tsx` |

## REDACTION

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§REDACTION` | Les règles maison du correcteur : la manière d'écrire de l'administration. | `src/lib/redaction.ts` |
| `§REDACTION-ACCENTS` | Les mots dont la majuscule porte un accent. La liste vise l'usage courant de la division. | `src/lib/redaction.ts` |
| `§REDACTION-CHARTE-JO` | 0.72.0 : la charte orthotypographique du Journal officiel (DILA, janvier 2021), | `src/lib/redaction.ts` |
| `§REDACTION-FONCTIONS` | Les fonctions, qui s'écrivent en minuscules. | `src/lib/redaction.ts` |
| `§REDACTION-MENTIONS` | Ce que le droit impose à certains courriers. | `src/lib/redaction.ts` |
| `§REDACTION-SIGLES` | Les sigles de l'éducation et leur signification. | `src/lib/redaction.ts` |

## REFERENTIELS

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§REFERENTIELS` | Les listes de valeurs partagées par le schéma Grist et l'interface : rôles, | `src/lib/referentiels.ts` |

## REGISTRE

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§REGISTRE` | Le registre du courrier départ : un numéro par courrier, et son circuit de signature. | `src/lib/registre.ts` |
| `§REGISTRE-ENREGISTRER` | La fenêtre qui enregistre un courrier au registre et donne son numéro. | `src/components/Registre.tsx` |
| `§REGISTRE-GESTES` | Ce que l'on fait du registre, où qu'on soit : enregistrer un courrier, faire | `src/components/Registre.tsx` |
| `§REGISTRE-NUMERO` | Les numéros de tout le registre : le rang de chaque ligne dans son année. | `src/lib/registre.ts` |
| `§REGISTRE-PAGE` | Le registre du courrier départ : la liste, le détail d'un courrier, les signataires. | `src/ecrans/Registre.tsx` |
| `§REGISTRE-PAPILLON` | Le papillon du parapheur, à imprimer : ce que le chef vise avant le dépôt | `src/ecrans/Registre.tsx` |
| `§REGISTRE-SIGNATAIRES` | Les signataires habituels, réglés par l'administrateur dans | `src/lib/registre.ts` |
| `§REGISTRE-SIGNATAIRES-PAGE` | La liste des signataires : lue par tous, modifiée par l'administrateur. | `src/ecrans/Registre.tsx` |

## REGLAGES

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§REGLAGES-AFFICHAGE` | L'affichage d'une page (liste, calendrier, frise), selon les réglages de la personne. | `src/hooks/useAffichage.ts` |
| `§REGLAGES-CORRECTEUR` | Lot 18 : le correcteur, pour soi (activé, niveau, ce qu'on a écarté). | `src/ecrans/Reglages.tsx` |
| `§REGLAGES-LIRE` | Lit les réglages, en remplaçant prudemment tout ce qui manque ou paraît douteux. | `src/lib/parametres.ts` |
| `§REGLAGES-MA-POLICE` | 0.93.0 : ma police pour les nouveaux documents de Rédiger (§ECRITS-MA-POLICE). | `src/ecrans/Reglages.tsx` |
| `§REGLAGES-MESSAGERIE` | 0.28.4 : comment la messagerie vous prévient (§TCHAT-ALERTES). Réglages | `src/ecrans/Reglages.tsx` |
| `§REGLAGES-PAGE` | Mes réglages : apparence, affichage, messages, notifications, appels téléphoniques. | `src/ecrans/Reglages.tsx` |
| `§REGLAGES-PARAMETRES` | Les réglages personnels de l'agent, rangés en JSON dans la colonne | `src/lib/parametres.ts` |
| `§REGLAGES-PROFIL` | Mon profil : prénom, nom, accord des titres, anniversaire, avatar. | `src/ecrans/Profil.tsx` |
| `§REGLAGES-STATUT-AUTO` | 0.88.0 : le statut automatique (§STATUT-AUTO). Tout est activé par défaut ; un | `src/ecrans/Reglages.tsx` |
| `§REGLAGES-SUGGESTIONS` | Lot L : un seul interrupteur coupe toutes les suggestions. | `src/ecrans/Reglages.tsx` |

## REPERES

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§REPERES` | Version 0.26.0 (lot 17a) : les repères. | `src/lib/reperes.ts` |
| `§REPERES-BOUTONS` | L'étoile, « Ranger… » et « Envoyer… ». | `src/components/Reperes.tsx` |
| `§REPERES-CLE` | Ce qui identifie la chose désignée : deux repères de même clé sont le même, une | `src/lib/reperes.ts` |
| `§REPERES-ECRAN` | Version 0.26.0 : les repères à l'écran (§REPERES). | `src/components/Reperes.tsx` |
| `§REPERES-ECRITURES` | Version 0.26.0 : poser, ranger, retirer et envoyer des repères (§REPERES). | `src/hooks/useReperes.ts` |
| `§REPERES-ENVOYER` | Envoie un repère à des collègues : une notification qui y mène d'un clic. | `src/hooks/useReperes.ts` |
| `§REPERES-ENVOYER-ECRAN` | Envoyer un repère à des collègues. Depuis 0.28.0, par la messagerie (chiffrée : | `src/components/Reperes.tsx` |
| `§REPERES-FABRIQUES` | Les repères des choses courantes. | `src/lib/reperes.ts` |
| `§REPERES-RANGER` | Range un repère (rien si il y est déjà). | `src/hooks/useReperes.ts` |
| `§REPERES-REORDONNER` | Les actions qui déplacent un élément d'une liste à la position voulue | `src/lib/reperes.ts` |
| `§REPERES-RESOUDRE` | Le repère tel qu'il s'affiche aujourd'hui : titre et détail à jour quand la | `src/lib/reperes.ts` |
| `§REPERES-VUE-CARTE` | Une vue de la carte, dans l'adresse : « #/carte/vue/<JSON encodé> ». | `src/lib/reperes.ts` |

## REPRENDRE

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§REPRENDRE` | Lot J (0.62.0) : la zone « Reprendre », au-dessus des tuiles de l'accueil. | `src/lib/reprendre.ts` |
| `§REPRENDRE-CARNET` | Note, toutes les deux secondes et à chaque changement de page, la page où l'on | `src/components/Reprendre.tsx` |
| `§REPRENDRE-CHOIX` | Les cartes à montrer, dans l'ordre : document, dossier, page, suggestion. | `src/lib/reprendre.ts` |
| `§REPRENDRE-ZONE` | Lot J : la zone « Reprendre » de l'accueil, et le carnet qui la nourrit. | `src/components/Reprendre.tsx` |

## REPRISE

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§REPRISE` | Version 0.29.11 : après un redémarrage imprévu, l'outil reprend là où l'on en était. | `src/lib/reprise.ts` |
| `§REPRISE-A-LA-DEMANDE` | Lot J : rouvrir une page notée plus tôt (zone « Reprendre » de l'accueil), | `src/lib/reprise.ts` |
| `§REPRISE-CHAMP-REPERE` | Lot J : les identifiants fabriqués par React changent quand une page est | `src/lib/reprise.ts` |
| `§REPRISE-DEMARRAGE` | À appeler avant d'afficher quoi que ce soit : si l'outil vient d'être | `src/lib/reprise.ts` |
| `§REPRISE-SUIVI` | Le relevé continu : toutes les secondes, et à chaque changement. Tant que la vue | `src/lib/reprise.ts` |
| `§REPRISE-VUE` | Une fois l'outil prêt : le défilement, puis le champ en cours. On attend que la page | `src/lib/reprise.ts` |

## RETOUCHE

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§RETOUCHE-PDF` | Version 0.100.0 : retoucher un PDF, pour corriger une date, un nom, un chiffre. Modifier | `src/lib/retouchePdf.ts` |
| `§RETOUCHE-PDF-FICHIER` | Version 0.100.0 : lire les mots d'une page (avec leur police, leur taille | `src/technique/retouchePdf.ts` |

## ROGNAGE

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§ROGNAGE` | Version 0.44.0 : les calculs du rognage d'un PDF (outil « Rogner un PDF », | `src/lib/rognage.ts` |

## SAISIE

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§SAISIE-CONFLIT` | Depuis la version 0.18.1, le champ surveille les modifications venues d'ailleurs | `src/components/ChampTexte.tsx` |
| `§SAISIE-DATE` | Un champ de date qui n'enregistre qu'une date plausible. | `src/components/ChampDate.tsx` |
| `§SAISIE-DATE-CALENDRIER` | Le calendrier déroulant, en verre léger, accroché au champ ou à la pastille. | `src/components/SaisieDate.tsx` |
| `§SAISIE-DATE-CHAMP` | Version 0.90.0 : le champ de date unique de l'outil, à la française. | `src/components/SaisieDate.tsx` |
| `§SAISIE-DATE-LECTURE` | Version 0.90.0 : ce que comprend le champ de date à la française | `src/lib/saisieDate.ts` |
| `§SAISIE-DATE-PASTILLE` | 0.87.0 : au lieu du champ, ce qui montre déjà la date (une pastille | `src/components/ChampDate.tsx` |
| `§SAISIE-DATE-REMARQUE` | Un mot discret quand une date tombe mal : un week-end, un jour férié, une | `src/lib/saisieDate.ts` |
| `§SAISIE-TEXTE` | Un texte modifiable sur place : un clic, on écrit, Entrée enregistre, Échap annule. | `src/components/ChampTexte.tsx` |

## SAUVEGARDE

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§SAUVEGARDE-RAPPEL` | Lot 13 : la sauvegarde locale du document, et le rappel discret à l'administrateur | `src/lib/sauvegarde.ts` |

## SCENARIOS

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§SCENARIOS` | Version 0.40.0 (lot 22) : les scénarios de mesures, partagés par l'équipe. | `src/lib/scenarios.ts` |
| `§SCENARIOS-COMPARER` | La comparaison côte à côte : le bilan de chaque jeu de mesures (ouvertures, | `src/components/ScenariosCS.tsx` |
| `§SCENARIOS-PANNEAU` | Version 0.40.0 : le tiroir des scénarios de mesures (§SCENARIOS), et leur | `src/components/ScenariosCS.tsx` |

## SCHEMA

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§SCHEMA-AGENTS` | Les membres de la division : identité, rôle, bureaux, et leurs réglages personnels | `src/grist/schema.ts` |
| `§SCHEMA-CAMPAGNES` | Version 0.91.0 : les campagnes auprès des écoles (§CAMPAGNES). Une campagne est | `src/grist/schema.ts` |
| `§SCHEMA-CLASSEURS` | Version 0.111.0 : les classeurs de « Calculer » (§CLASSEUR-ATELIER). La table Classeurs n'a que | `src/grist/schema.ts` |
| `§SCHEMA-CONNEXIONS` | Une ligne par ouverture du widget ; voir §SESSION-GRIST pour le procédé. | `src/grist/schema.ts` |
| `§SCHEMA-CORRECTEUR` | Lot 18 : le dictionnaire de la division et les contestations. | `src/grist/schema.ts` |
| `§SCHEMA-COURRIERS` | Lot 16 : les modèles de courrier de l'équipe (publipostage). | `src/grist/schema.ts` |
| `§SCHEMA-DOSSIERS` | Le cœur de l'outil : un dossier, son bureau pilote, son responsable, ses personnes en appui, | `src/grist/schema.ts` |
| `§SCHEMA-ETIQUETTES` | Les étiquettes : personnelles, d'équipe ou officielles (voir §ETIQUETTES-TYPES). | `src/grist/schema.ts` |
| `§SCHEMA-FINITIONS` | Finitions d'affichage dans Grist : une colonne de référence affiche un nom | `src/grist/schema.ts` |
| `§SCHEMA-HISTORIQUE` | Le journal : une ligne par modification (qui, quand, avant, après). La mémoire des | `src/grist/schema.ts` |
| `§SCHEMA-IMAGES` | Version 0.21.0 : les images des écrits (et le bloc-marque du papier à en-tête, | `src/grist/schema.ts` |
| `§SCHEMA-INSTALLATION` | Les actions Grist qui créent ce qui manque. Une table absente est créée vide, puis | `src/grist/schema.ts` |
| `§SCHEMA-LISTE` | Toutes les tables, dans l'ordre où l'installation les crée. Une nouvelle table s'ajoute | `src/grist/schema.ts` |
| `§SCHEMA-MANQUANTS` | La liste de ce qui manque, en français lisible, pour l'écran d'installation. | `src/grist/schema.ts` |
| `§SCHEMA-PROCEDURES` | Version 0.20.2 : la bibliothèque de procédures (§PROCEDURES). La ligne | `src/grist/schema.ts` |
| `§SCHEMA-REGISTRE` | Lot 16 (version 0.20.0) : le registre du courrier départ (§REGISTRE). | `src/grist/schema.ts` |
| `§SCHEMA-REGLE` | La structure des tables que l'outil attend dans le document Grist. | `src/grist/schema.ts` |
| `§SCHEMA-REPERES` | Version 0.26.0 (lot 17a) : les repères, ces pointeurs vers un endroit précis de | `src/grist/schema.ts` |
| `§SCHEMA-TACHES` | Les étapes d'un dossier, chacune avec son responsable, son échéance et son avancement. | `src/grist/schema.ts` |
| `§SCHEMA-TCHAT` | Version 0.27.0 (lot 17b) : la messagerie chiffrée de bout en bout (§CHIFFREMENT, | `src/grist/schema.ts` |

## SECTEURS

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§SECTEURS-COLLEGES` | Libellé de collège du fichier → UAI de l'annuaire, seulement s'il n'y a qu'une possibilité. | `src/lib/secteurs.ts` |
| `§SECTEURS-COMMUNES` | Commune du fichier → code INSEE, par essais successifs du plus sûr au plus tolérant. | `src/lib/secteurs.ts` |
| `§SECTEURS-COULEURS` | Le coloriage des zones : deux zones voisines n'ont jamais la même couleur. | `src/lib/secteurs.ts` |
| `§SECTEURS-IMPORT-FENETRE` | La fenêtre d'import des secteurs de collège : une feuille par rentrée, aperçu, puis écriture. | `src/components/ImportSecteurs.tsx` |
| `§SECTEURS-LIRE-FICHIER` | Lit une feuille du fichier : collège reporté, commune, effectif de CM2. | `src/lib/secteurs.ts` |
| `§SECTEURS-REGLES` | Lot 15 : les secteurs de collège par commune, et les zones de la carte. | `src/lib/secteurs.ts` |
| `§SECTEURS-ZONES` | Les collèges de secteur de chaque commune, pour une rentrée. | `src/lib/secteurs.ts` |

## SECTO

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§SECTO` | Version 0.41.1 (lot 22) : les 6e attendues d'après les fichiers de sectorisation (Secto). | `src/lib/secto.ts` |
| `§SECTO-ELEVES` | Version 0.108.0 (lot 23, versions b et c) : affecter les élèves de CM2 (et de CM1, | `src/lib/sectoEleves.ts` |
| `§SECTO-ELEVES-ADRESSE` | Le collège d'une adresse : choix du poste, puis correction de voie, puis la sectorisation. | `src/lib/sectoEleves.ts` |
| `§SECTO-ELEVES-AFFECTER` | Le collège d'un élève, d'après ses adresses (règles de Secto_Doublons). | `src/lib/sectoEleves.ts` |
| `§SECTO-ELEVES-BILAN` | Les élèves comptés par collège et par rentrée, et ce qui manque. | `src/lib/sectoEleves.ts` |
| `§SECTO-ELEVES-DOUTES` | Les cas douteux, regroupés par adresse, les plus nombreux d'abord. | `src/lib/sectoEleves.ts` |
| `§SECTO-ELEVES-ENTETES` | Les en-têtes reconnus (ceux de RoleEntete dans Secto_Import). | `src/lib/sectoEleves.ts` |
| `§SECTO-ELEVES-FENETRE` | Version 0.108.0 (lot 23) : « Affecter les élèves », dans l'onglet | `src/components/SectoElevesCS.tsx` |
| `§SECTO-ELEVES-INDEX` | Les règles et secteurs rangés par commune, une fois pour toutes. | `src/lib/sectoEleves.ts` |
| `§SECTO-ELEVES-LIGNES` | L'adresse parmi les lignes 2, 3, 4 et 5 (ChoisirAdresse de Secto) : la ligne 4 | `src/lib/sectoEleves.ts` |
| `§SECTO-ELEVES-LIRE` | L'extraction des élèves d'ONDE (classeur ou CSV), feuille par feuille. | `src/lib/sectoEleves.ts` |
| `§SECTO-ELEVES-TRANCHER` | Un élève à plusieurs adresses tranché dans la fenêtre : son choix ne se garde | `src/lib/sectoEleves.ts` |
| `§SECTO-IMPORT` | Version 0.41.1 : l'import des fichiers Secto dans l'onglet Collèges (§SECTO). | `src/components/ImportSecto.tsx` |
| `§SECTO-LIRE` | Les affectations d'un classeur Secto (ses feuilles en lignes de cellules). Une feuille | `src/lib/secto.ts` |
| `§SECTO-RAPPROCHER` | Le collège publié qui correspond à un libellé de Secto : les mots du nom en | `src/lib/secto.ts` |
| `§SECTO-RUES` | Version 0.80.0 (lot 23) : la sectorisation des collèges rue par rue, d'après le | `src/lib/sectoRues.ts` |
| `§SECTO-RUES-BASE` | Les lignes de la feuille Base de Secto (ÉTABLISSEMENT, COMMUNE, CP, ADRESSE) : | `src/lib/sectoRues.ts` |
| `§SECTO-RUES-CHANGEMENTS` | Les voies dont le ou les collèges changent d'une rentrée à l'autre. | `src/lib/sectoRues.ts` |
| `§SECTO-RUES-CHERCHER` | Le collège d'une adresse, parmi les portions d'une rentrée. On cherche la | `src/lib/sectoRues.ts` |
| `§SECTO-RUES-HOOK` | Les portions de rue enregistrées, lues à la demande (cette page seule s'en sert). | `src/components/SectoRuesCS.tsx` |
| `§SECTO-RUES-IMPORT` | L'import du fichier du Département : une colonne de collège = une rentrée. | `src/components/SectoRuesCS.tsx` |
| `§SECTO-RUES-LIRE` | Le fichier du Département dans un classeur (ses feuilles en lignes de cellules) : | `src/lib/sectoRues.ts` |
| `§SECTO-RUES-ONGLET` | Version 0.80.0 (lot 23) : l'onglet « Sectorisation » de la carte scolaire. | `src/components/SectoRuesCS.tsx` |
| `§SECTO-RUES-REGLES` | Les portions de rue d'une colonne de collège du fichier. | `src/lib/sectoRues.ts` |

## SESSION

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§SESSION-GRIST` | Les sessions : savoir qui utilise l'outil, sans lui demander de se présenter. | `src/grist/session.ts` |
| `§SESSION-OUVRIR` | Ouvre une session en trois temps : ménage des sessions abandonnées, création de la | `src/grist/session.ts` |
| `§SESSION-REGLES` | Les règles des sessions : heure courante, clé unique, et connexions abandonnées | `src/lib/session.ts` |
| `§SESSION-SIGNAL` | Signale régulièrement que le widget est toujours ouvert. Renvoie la fonction d'arrêt. | `src/grist/session.ts` |

## SEUILS

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§SEUILS` | Version 0.35.1 (lot 22) : les seuils d'ouverture et de fermeture de classe. | `src/lib/seuils.ts` |
| `§SEUILS-DIAGNOSTIC` | Où en est une école face à ses seuils, avec `eleves` élèves (classes | `src/lib/seuils.ts` |

## SIGNATURE

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§SIGNATURE-POSTE` | 0.72.0 : la signature manuscrite de chaque agent, gardée sur son poste. | `src/lib/signature.ts` |
| `§SIGNATURE-VUE` | 0.72.0 : signer un document de sa main (§SIGNATURE-POSTE). | `src/components/Signature.tsx` |
| `§SIGNATURE-ZONE` | 0.78.0 (souhait de Clément) : qui, sur ce document, ouvre aussi le document en ce moment | `src/components/Signature.tsx` |

## SITUATIONS

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§SITUATIONS-A-FAIRE` | Le bloc « À faire pour moi » de l'accueil : les demandes de mes collègues, et celles que j'attends. | `src/components/AFairePourMoi.tsx` |
| `§SITUATIONS-DEMANDES` | Les demandes qui m'attendent (« À faire pour moi »). | `src/lib/situations.ts` |
| `§SITUATIONS-PASTILLES` | Les situations d'une tâche ou d'un dossier, en pastilles cumulables. | `src/components/Situations.tsx` |
| `§SITUATIONS-PROPOSER` | La personne proposée d'office : la cheffe du bureau pour une validation, le chef pour une signature. | `src/lib/situations.ts` |
| `§SITUATIONS-REGLES` | Les situations (« à envoyer », « en attente de signature »…) et les demandes internes. | `src/lib/situations.ts` |

## SORTIE

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§SORTIE-ANIMEE` | Version 0.86.0 : la brique commune des sorties en douceur (fenêtres, panneaux | `src/hooks/useSortie.ts` |

## STATUT

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§STATUT` | Version 0.29.1 (lot 19) : le statut que chacun choisit, s'il le veut. | `src/lib/statut.ts` |
| `§STATUT-AFFICHE` | Version 0.88.0 : le statut d'une personne tel qu'il s'affiche partout (avatar, | `src/hooks/useStatut.ts` |
| `§STATUT-AUTO` | Version 0.88.0 : le statut automatique, quand rien n'est choisi. | `src/lib/statut.ts` |
| `§STATUT-CHOIX` | Version 0.29.1 (lot 19) : choisir son statut, depuis son avatar. | `src/components/Statut.tsx` |
| `§STATUT-EN-LIGNE` | « En ligne » ne se choisit pas : l'outil le constate (outil ouvert). | `src/lib/statut.ts` |

## STRUCTURES

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§STRUCTURES` | Version 0.39.0 (lot 22) : la structure pédagogique d'une école. | `src/lib/structures.ts` |
| `§STRUCTURES-DETAIL` | 0.39.0 : la structure pédagogique d'une école dans le détail de sa projection : | `src/components/ProjectionsCS.tsx` |
| `§STRUCTURES-LIMITE` | Le nombre de niveaux admis par classe : le maximum réglé, ou davantage quand l'école n'a pas assez | `src/lib/structures.ts` |

## STYLE

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§STYLE-ACCESSIBILITE` | Version 0.29.4 (lot 19) : corrections de l'audit d'accessibilité (RGAA 4.1). | `src/styles/app.css` |
| `§STYLE-ACCUEIL-PERSONNALISE` | Lot 7 : accueil personnalisé | `src/styles/app.css` |
| `§STYLE-AFFECTATION-DANS-FICHE` | Affectation dans la fiche | `src/styles/app.css` |
| `§STYLE-AIDE-CONTEXTUELLE` | Lot 8 : aide contextuelle | `src/styles/app.css` |
| `§STYLE-ALBERT-REDIGER` | Albert dans Rédiger (§POSTE-ALBERT-REDIGER) : le bouton « IA », le panneau sous le | `src/styles/app.css` |
| `§STYLE-AMELIORER` | 0.97.0 : « Améliorer un scan ou une photo » (§BOITE-AMELIORER). L'avant et l'après | `src/styles/app.css` |
| `§STYLE-ANNOTER` | 0.101.0 : « Annoter une image » (§BOITE-ANNOTER-IMAGE). Une barre de tracés façon | `src/styles/app.css` |
| `§STYLE-ANNUAIRE` | Lot 14 : annuaire | `src/styles/app.css` |
| `§STYLE-ANNUAIRE-VUES` | Lot B : les vues Grille, Compacte et Tableau de l'annuaire (logiciel pour Windows). | `src/styles/app.css` |
| `§STYLE-ARRETE` | 0.92.0 : l'arrêté des mesures et les courriers aux maires (§ARRETE-FENETRE). | `src/styles/app.css` |
| `§STYLE-AVANCEMENT-CERCLE-ANNULATION` | Avancement + cercle d'annulation | `src/styles/app.css` |
| `§STYLE-BADGES` | Badges | `src/styles/app.css` |
| `§STYLE-BAISSE` | 0.87.0 : une baisse d'effectif n'est ni un retard ni une erreur ; le rouge leur est réservé (charte). | `src/styles/app.css` |
| `§STYLE-BARRE-HAUT` | Barre du haut | `src/styles/app.css` |
| `§STYLE-BLOCS` | Blocs | `src/styles/app.css` |
| `§STYLE-BUREAUX-DIVISION-PILOTAGE` | Lot 2 : bureaux, division, pilotage, équipe, profil | `src/styles/app.css` |
| `§STYLE-CALENDRIER` | Calendrier | `src/styles/app.css` |
| `§STYLE-CALENDRIER-FRISE-TRANSITIONS` | Lot 4 : calendrier, frise, transitions, réglages, installation | `src/styles/app.css` |
| `§STYLE-CAMPAGNES` | 0.89.0 : les campagnes auprès des écoles (§CAMPAGNES-BLOC). Une campagne est une | `src/styles/app.css` |
| `§STYLE-CARTE` | Lot 15 : l'outil Carte, ses zones colorées et leurs étiquettes | `src/styles/app.css` |
| `§STYLE-CARTE-AGRANDIR` | La carte en plus grand (src/ecrans/Carte.tsx, §CARTE-AGRANDIR), dans le widget comme | `src/styles/app.css` |
| `§STYLE-CARTE-APLAT-ZOOM` | Un même territoire occupe presque toute la vue (§CARTE-APLAT-ZOOM) : plus d'à-plat de couleur, | `src/styles/app.css` |
| `§STYLE-CARTE-EVOLUTION` | Version 0.37.0 : l'évolution des écoles sur la carte. | `src/styles/app.css` |
| `§STYLE-CARTE-FOCUS` | Un clic sur une commune lui donnait le focus, et le navigateur traçait alors un rectangle | `src/styles/app.css` |
| `§STYLE-CARTE-SCOLAIRE` | Version 0.34.0 : la page « Carte scolaire ». | `src/styles/app.css` |
| `§STYLE-CARTE-SURVOL-PROCHE` | Très près (zoom 12 et plus, §CARTE-SURVOL-PROCHE) : au survol, un contour renforcé et un | `src/styles/app.css` |
| `§STYLE-CARTES-DOSSIERS` | Cartes de dossiers | `src/styles/app.css` |
| `§STYLE-CELEBRATION-ERREURS` | Lot 7 : célébration et erreurs | `src/styles/app.css` |
| `§STYLE-CHARGEMENT-PAGE` | Version 0.29.3 : une page chargée à part, le temps d'arriver. | `src/styles/app.css` |
| `§STYLE-CLE-ALBERT-RAPIDE` | La clé Albert, tant qu'elle manque (logiciel pour Windows). | `src/styles/app.css` |
| `§STYLE-COMPLETION` | La suite proposée par Albert (§COMPLETION-EDITEUR, §COMPLETION-CHAMPS) : du texte en gris, | `src/styles/app.css` |
| `§STYLE-CONGES-CALENDRIER-DIVISION` | Lot 11 : congés et calendrier de la division | `src/styles/app.css` |
| `§STYLE-CONSTAT` | Version 0.30.0 : les effectifs d'une école, sur sa fiche de l'annuaire. | `src/styles/app.css` |
| `§STYLE-CONTENU` | Contenu | `src/styles/app.css` |
| `§STYLE-CONVERTIR` | 0.99.0 : « Convertir un document » (§BOITE-CONVERTIR). Les conversions possibles, | `src/styles/app.css` |
| `§STYLE-COPIE-LOCALE` | Version 0.29.12 : une fine barre en haut de l'écran, le temps que les données | `src/styles/app.css` |
| `§STYLE-COPIE-TRAVAIL` | Lot D du logiciel : une pièce en cours de modification dans Word (src/poste/copies.tsx). | `src/styles/app.css` |
| `§STYLE-CORRECTEUR` | Lot 18 : soulignements, bulle de correction, zones corrigées, page du correcteur. | `src/styles/app.css` |
| `§STYLE-CORRECTIONS-0-31-2` | Version 0.31.2 : trois défauts d'affichage relevés par Clément. | `src/styles/app.css` |
| `§STYLE-COURBE-PROJECTION` | Version 0.35.4 : les courbes prolongées par la projection. | `src/styles/app.css` |
| `§STYLE-COURBES-VUE` | Version 0.36.0 : la vue en courbes plein écran. | `src/styles/app.css` |
| `§STYLE-COURRIERS` | Lot 16 : la page des courriers, sa feuille A4, son ruban et ses étiquettes | `src/styles/app.css` |
| `§STYLE-COURRIERS-SUGGESTIONS` | Version 0.18.1 : la palette, le sélecteur de champ, le modèle Word au clic, les conflits | `src/styles/app.css` |
| `§STYLE-CURSEUR-TON` | Lot 7 : curseur de ton | `src/styles/app.css` |
| `§STYLE-DATE-PASTILLE` | 0.87.0 : la pastille d'échéance qui ouvre le calendrier (§SAISIE-DATE-PASTILLE). | `src/styles/app.css` |
| `§STYLE-DEMARRAGE-ERREUR` | Passe qualité (0.82.0) : l'écran d'échec au démarrage, au milieu de la fenêtre. | `src/styles/app.css` |
| `§STYLE-DOCUMENTATION` | Lot 8 : documentation | `src/styles/app.css` |
| `§STYLE-DOCUMENTS-DEPOT-DOSSIER` | 0.46.0 : la question avant de joindre tout un dossier déposé. | `src/styles/app.css` |
| `§STYLE-DRAPEAU` | 0.98.0 : « Remettre le drapeau en couleurs » (§BOITE-DRAPEAU). Le cadre du drapeau | `src/styles/app.css` |
| `§STYLE-ECRAN-CHARGEMENT` | Lot H : l'écran d'ouverture (§ECRAN-CHARGEMENT). Un anneau qui se dessine et | `src/styles/app.css` |
| `§STYLE-ECRITS-021` | Version 0.21.0 : ruban enrichi, images, en-tête, bulles. | `src/styles/app.css` |
| `§STYLE-ECRITS-ICONES` | Version 0.29.8 : les icônes dans le texte, et la fenêtre pour les choisir. | `src/styles/app.css` |
| `§STYLE-ECRITS-IMPRESSION` | Version 0.29.7 : on n'imprime que la feuille, telle qu'elle est. | `src/styles/app.css` |
| `§STYLE-ECRITS-LISTES` | Version 0.29.7 : listes à plusieurs niveaux, puces et numéros mélangés. Les | `src/styles/app.css` |
| `§STYLE-ECRITS-PDF` | Version 0.29.9 : la copie de la feuille, hors de l'écran, d'où l'on tire le PDF. | `src/styles/app.css` |
| `§STYLE-ECRITS-TABLEAU` | Version 0.117.0 : les tableaux de Rédiger. | `src/styles/app.css` |
| `§STYLE-ELEMENTS-DATES` | Éléments datés | `src/styles/app.css` |
| `§STYLE-EN-SERIE` | 0.96.0 : une recette sur plusieurs fichiers (§BOITE-EN-SERIE). | `src/styles/app.css` |
| `§STYLE-ENSUITE` | 0.95.0 : l'enchaînement des outils (§BOITE-ENSUITE), le fil des étapes et les recettes (§BOITE-RECETTES). | `src/styles/app.css` |
| `§STYLE-ENVELOPPE` | Version 0.35.3 : les classes du premier degré et les mesures simulées. | `src/styles/app.css` |
| `§STYLE-ENVELOPPE-BANDEAU` | 0.39.0 : le total des classes, collé au bas de l'écran dans l'onglet Projections. | `src/styles/app.css` |
| `§STYLE-EQUIPE` | Équipe | `src/styles/app.css` |
| `§STYLE-ESPACE-TECHNICIEN` | Lot 9 : espace technicien | `src/styles/app.css` |
| `§STYLE-ETAT-DIVISION` | État de la division | `src/styles/app.css` |
| `§STYLE-ETIQUETTES` | Étiquettes | `src/styles/app.css` |
| `§STYLE-ETIQUETTES-JALONS-MINI` | Lot 3 : étiquettes, jalons, mini-tchat | `src/styles/app.css` |
| `§STYLE-FAIRE-POUR-MOI` | Lot 5 : À faire pour moi | `src/styles/app.css` |
| `§STYLE-FENETRE-DIALOGUE` | Fenêtre de dialogue | `src/styles/app.css` |
| `§STYLE-FEUILLE-DE-ROUTE` | Version 0.31.0 : la frise verticale. Le passé en trait plein, aux couleurs | `src/styles/app.css` |
| `§STYLE-FICHE-DOSSIER` | Fiche dossier | `src/styles/app.css` |
| `§STYLE-FICHES` | Version 0.38.0 : les fiches de la carte scolaire, toujours en clair, à la largeur d'une page A4. | `src/styles/app.css` |
| `§STYLE-FICHIER-OUVERT` | 0.107.0 : un fichier ouvert depuis Windows (§FICHIER-OUVERT). Le PDF prend | `src/styles/app.css` |
| `§STYLE-FILTRES` | Filtres | `src/styles/app.css` |
| `§STYLE-FORMULAIRE` | 0.96.0 : l'atelier « Créer un formulaire PDF » (§BOITE-FORMULAIRE). La page à | `src/styles/app.css` |
| `§STYLE-FRISE` | Frise | `src/styles/app.css` |
| `§STYLE-GENERAL` | La feuille de style du widget, une seule, rangée par lot dans l'ordre où les | `src/styles/app.css` |
| `§STYLE-HISTORIQUE` | Version 0.33.0 : l'école dans le temps (badges, évolution, courbe, tri). | `src/styles/app.css` |
| `§STYLE-HORS-LIGNE-DOCUMENTS` | Lot 12 : hors ligne, documents et liens, modèles | `src/styles/app.css` |
| `§STYLE-IMPRESSION-PIECE` | 0.46.0 : une pièce jointe imprimée (src/technique/impressionPiece.ts). Invisible à | `src/styles/app.css` |
| `§STYLE-INDICATEURS` | Lot 6 : indicateurs | `src/styles/app.css` |
| `§STYLE-INSTALLER-APPLICATION` | Installer l'application | `src/styles/app.css` |
| `§STYLE-JALONS` | Jalons | `src/styles/app.css` |
| `§STYLE-JOURNAL` | Journal | `src/styles/app.css` |
| `§STYLE-LANCEUR` | Version 0.29.6 : le menu des paramètres en familles et en vignettes, quatre par ligne. | `src/styles/app.css` |
| `§STYLE-LARGEUR-PAGE` | 0.83.1 : deux largeurs de contenu, en jetons réutilisables. La largeur de lecture | `src/styles/app.css` |
| `§STYLE-LIAISONS` | Lot E du logiciel : une pièce liée à un fichier du poste, et les versions précédentes (0.47.0). | `src/styles/app.css` |
| `§STYLE-LIMITES-CIRCONSCRIPTIONS` | Les limites officielles des circonscriptions (DRANE), par-dessus les communes. | `src/styles/app.css` |
| `§STYLE-LISTE-MESURES` | 0.40.0 : la liste des mesures (CTSD, CDEN), sur le modèle des fiches. | `src/styles/app.css` |
| `§STYLE-LOGICIEL` | Lot H : le logiciel pour Windows proposé dans le navigateur. Le bouton de la barre, | `src/styles/app.css` |
| `§STYLE-LOGICIEL-OUVRIR` | Lot H : « Ouvrir dans le logiciel » (§LOGICIEL-OUVRIR), dans le menu et la fenêtre de proposition. | `src/styles/app.css` |
| `§STYLE-MA-POLICE` | 0.93.0 : la police de tout le document (Mise en page) et la mienne (Mes réglages). | `src/styles/app.css` |
| `§STYLE-MENU` | Lot I (0.61.0) : le menu à gauche, séparé des paramètres. | `src/styles/app.css` |
| `§STYLE-MES-REGLAGES` | Mes réglages | `src/styles/app.css` |
| `§STYLE-MESSAGERIE` | Version 0.27.0 (lot 17b) : la messagerie flottante. | `src/styles/app.css` |
| `§STYLE-MESSAGERIE-ANNONCES` | Version 0.28.4 : l'arrivée d'un message. | `src/styles/app.css` |
| `§STYLE-MESSAGERIE-DIRECT` | Version 0.28.1 : partage en direct et suivi. | `src/styles/app.css` |
| `§STYLE-MESSAGERIE-FORME` | Version 0.29.2 : correcteur et mise en forme dans la saisie de la messagerie. | `src/styles/app.css` |
| `§STYLE-MESSAGERIE-MENTIONS` | Version 0.28.2 : mentions, épingles, recherche, tâche. | `src/styles/app.css` |
| `§STYLE-MESSAGERIE-OBJET` | Version 0.28.0 (lot 17c) : le repère partagé, un objet « intelligent ». | `src/styles/app.css` |
| `§STYLE-MESSAGERIE-SONDAGES` | Version 0.28.3 : sondages, autocollants. | `src/styles/app.css` |
| `§STYLE-MINI-TCHAT` | Mini-tchat | `src/styles/app.css` |
| `§STYLE-MISES-JOUR` | Mises à jour | `src/styles/app.css` |
| `§STYLE-MODELES-DOCUMENT` | « Enregistrer comme modèle » (§ECRITS-MODELES-DOCUMENT). | `src/styles/app.css` |
| `§STYLE-NOTIFICATIONS` | Lot 5 : notifications | `src/styles/app.css` |
| `§STYLE-NUMERISATION` | Version 0.20.1 : lecture des documents, tableaux et dates extraits. | `src/styles/app.css` |
| `§STYLE-ORGANIGRAMME` | L'organigramme : la tête, les bureaux, et les traits qui les relient | `src/styles/app.css` |
| `§STYLE-OUTILS-0-32` | Version 0.32.0 : rotation, vignettes et texte reconnu dans la boîte à outils. | `src/styles/app.css` |
| `§STYLE-PAGES-APPLICATION` | Lot 1 : pages de l'application | `src/styles/app.css` |
| `§STYLE-PANNEAU-LATERAL` | Panneau latéral | `src/styles/app.css` |
| `§STYLE-PAR-DEFAUT` | 0.107.0 : « Logiciel par défaut » dans les réglages du poste (§POSTE-PAR-DEFAUT-REGLAGES). | `src/styles/app.css` |
| `§STYLE-PARAMETRES` | Paramètres | `src/styles/app.css` |
| `§STYLE-PERSONNALISATION-VISUELLE` | Lot 10 : personnalisation visuelle | `src/styles/app.css` |
| `§STYLE-PERSONNE-MARGES` | Passe qualité (0.82.0) : dans cette colonne, un texte DSFR (fr-text--sm…) devient un | `src/styles/app.css` |
| `§STYLE-PETITE-PAUSE` | Lot 7 : une petite pause | `src/styles/app.css` |
| `§STYLE-PILOTAGE` | Pilotage | `src/styles/app.css` |
| `§STYLE-PLANCHE` | 0.101.0 : « Planche d'images » (§BOITE-PLANCHE). À droite, la première page telle | `src/styles/app.css` |
| `§STYLE-POSTE` | Les réglages du logiciel Pilotage DPM pour Windows (src/poste/ReglagesPoste.tsx) | `src/styles/app.css` |
| `§STYLE-POSTE-ECRAN-MAJ` | 0.9.1 : l'écran d'installation d'une mise à jour (src/poste/MiseAJour.tsx), sobre, | `src/styles/app.css` |
| `§STYLE-POSTE-FENETRE` | Les commandes de la fenêtre en plein écran fenêtré (src/poste/CommandesFenetre.tsx) | `src/styles/app.css` |
| `§STYLE-POSTE-FLUIDITE` | Lot A du logiciel pour Windows (src/poste/fluidite.ts). Tout est coupé si le poste | `src/styles/app.css` |
| `§STYLE-POSTE-MAIL` | L'essai de la boîte mail (src/poste/BoiteMailEssai.tsx) | `src/styles/app.css` |
| `§STYLE-POSTE-PLEIN-ECRAN` | L'accueil profite du grand écran : à partir de 90em (1440 px), toute la | `src/styles/app.css` |
| `§STYLE-POSTE-RACCOURCIS` | La liste des raccourcis clavier du logiciel (touche « ? », src/poste/bureau.tsx). | `src/styles/app.css` |
| `§STYLE-POSTE-RECHERCHE` | Lot B : la barre de recherche de l'en-tête (logiciel pour Windows), à la façon d'un | `src/styles/app.css` |
| `§STYLE-POSTE-RESUME` | Le résumé d'une pièce jointe par Albert (src/poste/FenetreResume.tsx) | `src/styles/app.css` |
| `§STYLE-PREMIER-LANCEMENT` | Lot H : le premier lancement du logiciel (§POSTE-PREMIER-LANCEMENT). | `src/styles/app.css` |
| `§STYLE-PRESENTATION` | Version 0.38.1 : le mode présentation de la carte scolaire. | `src/styles/presentation.css` |
| `§STYLE-PREVISIONS` | Version 0.35.2 : prévisions des directeurs et photos de la carte scolaire. | `src/styles/app.css` |
| `§STYLE-PROCEDURES` | Version 0.20.2 : la bibliothèque de procédures, et l'édition à plusieurs. | `src/styles/app.css` |
| `§STYLE-PROFIL-PANNEAUX` | Profil et panneaux | `src/styles/app.css` |
| `§STYLE-PROGRESSION` | Progression | `src/styles/app.css` |
| `§STYLE-PROJECTIONS` | Version 0.35.0 : l'onglet Projections de la carte scolaire. | `src/styles/app.css` |
| `§STYLE-RAPPROCHER` | 0.109.0 : « Rapprocher deux tableaux » (§BOITE-OUTIL-RAPPROCHER). Les lettres A et B | `src/styles/app.css` |
| `§STYLE-RECHERCHE-PARTOUT` | Version 0.29.0 : Rechercher partout (Ctrl K), pour tout le monde. | `src/styles/app.css` |
| `§STYLE-RECHERCHE-SUGGESTION` | Lot K : dans « Rechercher partout », une suggestion porte une étincelle | `src/styles/app.css` |
| `§STYLE-REGISTRE` | Version 0.20.0 : le registre du courrier départ, son circuit, le papillon. | `src/styles/app.css` |
| `§STYLE-REPRENDRE` | Lot J (0.62.0) : la zone « Reprendre », au-dessus des tuiles. Des cartes basses, | `src/styles/app.css` |
| `§STYLE-RETOUCHER` | 0.100.0 : « Retoucher un PDF » (§BOITE-RETOUCHER). Les mots de la page se | `src/styles/app.css` |
| `§STYLE-ROGNER` | Version 0.44.0 : le cadre de rognage posé sur la page (§BOITE-ROGNER). | `src/styles/app.css` |
| `§STYLE-SCENARIOS` | 0.40.0 : les scénarios de mesures et leur comparaison. | `src/styles/app.css` |
| `§STYLE-SEUILS` | Version 0.35.1 : les seuils d'ouverture et de fermeture, les RPI projetés. | `src/styles/app.css` |
| `§STYLE-SITUATIONS` | Lot 5 : situations | `src/styles/app.css` |
| `§STYLE-SOUVENIRS` | Lot L : les raccourcis de l'annuaire quand la recherche est vide. | `src/styles/app.css` |
| `§STYLE-STATUT` | Version 0.29.1 : le statut choisi, en pastille sur l'avatar. | `src/styles/app.css` |
| `§STYLE-STATUT-AUTO` | 0.88.0 : la mention « automatique » du statut, et les horaires personnels de Mes réglages. | `src/styles/app.css` |
| `§STYLE-STRUCTURES` | 0.39.0 : la structure des classes dans le détail d'une projection. | `src/styles/app.css` |
| `§STYLE-SUGGESTION` | Une suggestion se signale par un liseré de couleur qui tourne lentement autour | `src/styles/app.css` |
| `§STYLE-SUPERPOSITION` | 0.43.0 : la courbe de contexte (naissances, logements), en pointillés ronds, sans points. | `src/styles/app.css` |
| `§STYLE-TABLEUR` | Version 0.111.0 : « Calculer » (src/components/tableur). Le tableur occupe la fenêtre sous | `src/styles/tableur.css` |
| `§STYLE-TABLEUR-ALBERT` | 0.118.0 : la conversation avec Albert, et la demande au pied du volet. | `src/styles/tableur.css` |
| `§STYLE-TABLEUR-DOCUMENT` | Version 0.117.0 | `src/styles/tableur.css` |
| `§STYLE-TABLEUR-ECOLES` | Version 0.115.0 : l'annuaire dans le volet, et l'école sous la souris. | `src/styles/tableur.css` |
| `§STYLE-TABLEUR-GRAPHIQUE` | 0.119.0 : les graphiques sur la feuille, et leur volet. | `src/styles/tableur.css` |
| `§STYLE-TABLEUR-IMPRIMER` | Version 0.113.0 : l'aperçu, et les pages imprimées. Toujours sur du papier blanc. | `src/styles/tableur.css` |
| `§STYLE-TABLEUR-OPAQUE` | Sur la feuille blanche, le verre des bulles deviendrait gris en thème sombre et l'on n'y lirait plus rien. | `src/styles/tableur.css` |
| `§STYLE-TABLEUR-PLEIN` | Version 0.113.0 : la feuille seule. De l'en-tête de l'outil, il ne reste que le bouton du menu. | `src/styles/tableur.css` |
| `§STYLE-TABLEUR-PLUSIEURS` | Version 0.112.0 : les collègues présents, l'historique, deux saisies au même moment. | `src/styles/tableur.css` |
| `§STYLE-TABLEUR-PROPOSE` | « Mettre en tableau », à côté des données. | `src/styles/tableur.css` |
| `§STYLE-TABLEUR-RABATS` | La bande des rabats : un trait sur les colonnes ouvertes, un bouton pour celles qui sont pliées. | `src/styles/tableur.css` |
| `§STYLE-TABLEUR-VERIFIER` | Version 0.116.0 | `src/styles/tableur.css` |
| `§STYLE-TABLEUR-VUES` | 0.120.0 : les vues enregistrées. | `src/styles/tableur.css` |
| `§STYLE-TACHES` | Tâches | `src/styles/app.css` |
| `§STYLE-TUILES-ACCUEIL` | Tuiles de l'accueil | `src/styles/app.css` |
| `§STYLE-VERROU` | Version 0.35.4 : fenêtres et panneaux défilent seuls, la page derrière reste immobile (téléphone compris). | `src/styles/app.css` |
| `§STYLE-VISIO-COURRIEL-CALENDRIER` | Lot 13 : visio, courriel, calendrier officiel, sauvegarde | `src/styles/app.css` |
| `§STYLE-VISITE-GUIDEE` | Lot 8 : visite guidée | `src/styles/app.css` |
| `§STYLE-VOISINS` | Lot L : l'encart des dossiers voisins, une suggestion (même liseré que §STYLE-SUGGESTION). | `src/styles/app.css` |
| `§STYLE-WIDGETS-0-94` | 0.94.0 : les widgets de liste (Ma semaine, Prochaine réunion, L'équipe, À signer, une liste). | `src/styles/app.css` |
| `§STYLE-ZOOM-ANNEES` | 0.42.0 : le curseur des rentrées sous l'axe (§ZOOM-ANNEES). | `src/styles/app.css` |

## SUPERPOSITION

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§SUPERPOSITION` | Version 0.43.0 (lot 22) : une courbe de contexte (naissances, logements neufs) | `src/lib/superposition.ts` |

## SVG

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§SVG-AUTONOME` | Version 0.38.1 : un dessin SVG de la page, détaché de la feuille de style. | `src/lib/svgStyles.ts` |

## TABLEAU

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§TABLEAU-DEPUIS-CLASSEUR` | Version 0.117.0 : un morceau de classeur changé en tableau de Rédiger (§ECRITS-TABLEAU), | `src/lib/tableauEcrit.ts` |
| `§TABLEAU-EN-ATTENTE` | Un tableau de « Calculer » en route vers un document existant. | `src/components/TableauxEcrit.tsx` |
| `§TABLEAU-TYPE` | Version 0.109.0 : un tableau dont les cellules gardent leur nature (texte, nombre, | `src/lib/tableauType.ts` |
| `§TABLEAU-TYPE-CSV` | Un CSV n'est fait que de textes : une colonne entière de nombres redevient des | `src/lib/tableauType.ts` |
| `§TABLEAU-TYPE-ENTETE` | La ligne des titres, devinée : une extraction porte souvent un ou deux | `src/lib/tableauType.ts` |
| `§TABLEAU-TYPE-TEXTE` | Ce qu'une cellule montre, à la française. | `src/lib/tableauType.ts` |

## TABLEUR

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§TABLEUR` | Version 0.111.0 : le tableur ouvert : ruban, barre de formule, grille, onglets, et les fenêtres qui | `src/components/tableur/Tableur.tsx` |
| `§TABLEUR-ALBERT` | Version 0.118.0 : le volet « Demander à Albert ». On décrit ce qu'on veut ; Albert propose une | `src/components/tableur/Albert.tsx` |
| `§TABLEUR-BARRE` | Version 0.111.0 : la barre de formule. À gauche, où l'on est (tapez-y une adresse pour y | `src/components/tableur/BarreFormule.tsx` |
| `§TABLEUR-BORDURES` | Version 0.113.0 : les bordures. On règle le trait (genre, couleur), puis on montre où le | `src/components/tableur/Bordures.tsx` |
| `§TABLEUR-BULLES` | Version 0.111.0 : les petites fenêtres accrochées à une case : le filtre d'une colonne, les | `src/components/tableur/Bulles.tsx` |
| `§TABLEUR-CHERCHER` | Chercher dans tout le classeur, et remplacer dans les cases trouvées. | `src/components/tableur/Volets.tsx` |
| `§TABLEUR-ECOLES` | Version 0.115.0 : l'annuaire à droite de la grille : une liste d'établissements selon des | `src/components/tableur/Ecoles.tsx` |
| `§TABLEUR-ECOLES-ACTUALISER` | Ce que l'annuaire dit de neuf sur le tableau où l'on est. | `src/components/tableur/Ecoles.tsx` |
| `§TABLEUR-ECOLES-APERCU` | La souris s'arrête sur un UAI : l'école, en quelques lignes. | `src/components/tableur/Ecoles.tsx` |
| `§TABLEUR-FIGER` | Les entrées « figer » d'un menu ; `axe` : le menu d'une ligne ou d'une colonne choisie par son en-tête. | `src/components/tableur/RubanTableur.tsx` |
| `§TABLEUR-FILTRE` | Trier la colonne, cocher les valeurs à garder, ou poser une condition. | `src/components/tableur/Bulles.tsx` |
| `§TABLEUR-FONCTIONS` | Trouver une fonction par ce qu'elle fait, et l'écrire dans la case. | `src/components/tableur/Volets.tsx` |
| `§TABLEUR-GRAPHIQUE` | Version 0.119.0 : les graphiques posés sur la feuille. Le dessin (colonnes, barres, courbe, | `src/components/tableur/Graphique.tsx` |
| `§TABLEUR-GRAPHIQUE-COUCHE` | Les graphiques au-dessus des cases. Ceux des lignes figées ne défilent pas. | `src/components/tableur/Graphique.tsx` |
| `§TABLEUR-GRAPHIQUE-DESSIN` | Le graphique en SVG. `vise` : l'étiquette sous la souris. | `src/components/tableur/Graphique.tsx` |
| `§TABLEUR-GRAPHIQUE-IMAGE` | Le graphique en image nette, sur fond blanc quel que soit le thème. | `src/components/tableur/Graphique.tsx` |
| `§TABLEUR-GRAPHIQUE-REGLER` | Le volet : le genre, les colonnes, le regroupement. Chaque réglage se voit aussitôt. | `src/components/tableur/Graphique.tsx` |
| `§TABLEUR-HISTORIQUE` | Version 0.112.0 : le volet « Historique » : qui a travaillé sur le classeur, quand, et ce | `src/components/tableur/Historique.tsx` |
| `§TABLEUR-IMPRIMER` | Version 0.113.0 : l'aperçu avant impression du tableur. Les pages montrées sont celles qui | `src/components/tableur/Imprimer.tsx` |
| `§TABLEUR-MENU` | Version 0.111.0 : les menus du tableur (ruban, clic droit, onglets), sur la bulle commune | `src/components/tableur/Menu.tsx` |
| `§TABLEUR-ONGLETS` | Version 0.111.0 : le bas du tableur : les feuilles, et ce que dit la sélection (somme, | `src/components/tableur/Onglets.tsx` |
| `§TABLEUR-PALETTE` | Version 0.113.0 : le choix d'une couleur dans le tableur. En tête, celles qui se lisent bien | `src/components/tableur/Palette.tsx` |
| `§TABLEUR-PLEIN` | Version 0.113.0 : le tableur en plein écran. L'en-tête de l'outil et celui du classeur s'effacent ; | `src/hooks/usePleinTableur.ts` |
| `§TABLEUR-REGLE-SAISIE` | La liste déroulante, et les autres règles de saisie. | `src/components/tableur/Volets.tsx` |
| `§TABLEUR-REGLES-ALLURE` | La mise en forme conditionnelle : les règles des cases choisies, et une nouvelle. | `src/components/tableur/Volets.tsx` |
| `§TABLEUR-RUBAN` | Version 0.111.0 : le ruban du tableur. Une seule rangée sur un écran d'ordinateur, dans l'ordre | `src/components/tableur/RubanTableur.tsx` |
| `§TABLEUR-TABLEAU` | Version 0.114.0 : les réglages du tableau où l'on est : son nom, ses couleurs, sa ligne de | `src/components/tableur/BulleTableau.tsx` |
| `§TABLEUR-TRI` | Trier sur plusieurs colonnes, dans l'ordre qu'on veut. | `src/components/tableur/Bulles.tsx` |
| `§TABLEUR-VERIFIER` | Version 0.116.0 : le volet « Résumer et vérifier ». La colonne où l'on est, en un coup d'œil ; | `src/components/tableur/Verifier.tsx` |
| `§TABLEUR-VERS-DOCUMENT` | Version 0.117.0 : « Insérer dans un document… » : la sélection du tableur dans un document | `src/components/tableur/VersDocument.tsx` |
| `§TABLEUR-VOLETS` | Version 0.111.0 : ce qui s'ouvre à droite de la grille sans la cacher, pour qu'on puisse | `src/components/tableur/Volets.tsx` |
| `§TABLEUR-VUES` | Version 0.120.0 : passer d'une vue enregistrée à l'autre, et garder celle qu'on a sous les yeux | `src/components/tableur/BulleVues.tsx` |

## TCHAT

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§TCHAT` | Version 0.27.0 (lot 17b) : les règles de la messagerie, sans interface ni chiffrement | `src/lib/tchat.ts` |
| `§TCHAT-ACCUSES` | Qui a lu un message (les membres, hors son auteur, dont la lecture va jusqu'à | `src/lib/tchat.ts` |
| `§TCHAT-ALERTES` | Version 0.28.4 : le son et les notifications du système, pour la messagerie. | `src/technique/alertesTchat.ts` |
| `§TCHAT-ALERTES-POSTE` | Dans le logiciel pour Windows, rien à autoriser : c'est Windows qui affiche | `src/technique/alertesTchat.ts` |
| `§TCHAT-ENVELOPPES-MANQUANTES` | Pour une conversation et une version de clé, les postes fiables des | `src/lib/tchat.ts` |
| `§TCHAT-HORAIRES` | L'envoi différé suggéré (décision du 5 décembre 2026) : le week-end, un jour | `src/lib/tchat.ts` |
| `§TCHAT-MENTIONS` | 0.28.2 : « @ » et « # » dans un message | `src/lib/tchat.ts` |
| `§TCHAT-POSTES-FIABLES` | Les postes (et la clé de secours) auxquels on peut remettre les clés d'un | `src/lib/tchat.ts` |
| `§TCHAT-SONDAGES` | 0.28.3 | `src/lib/tchat.ts` |

## TECHNICIEN

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§TECHNICIEN-CONSOLE` | La console de l'administrateur (Ctrl + K) : toutes les commandes au clavier. | `src/components/Console.tsx` |
| `§TECHNICIEN-JOURNAL-ERREURS` | Le journal des erreurs (lot 9), anonyme : aucune personne n'y figure. | `src/technique/journal.ts` |
| `§TECHNICIEN-JOURNALISER` | Note une erreur (regroupée avec ses semblables), sans jamais en provoquer une. | `src/technique/journal.ts` |
| `§TECHNICIEN-PAGE` | L'espace technicien : retours, erreurs, usage, archives, export, sauvegarde et « en tant que ». | `src/ecrans/Technicien.tsx` |
| `§TECHNICIEN-REGROUPER` | Regroupe les lignes de la veille et d'avant par jour, et efface les identifiants. | `src/technique/usage.ts` |
| `§TECHNICIEN-RETOURS` | La fenêtre « Un avis, un souci ? » : idée, souci, question ou merci, adressés à l'administrateur. | `src/components/Retour.tsx` |
| `§TECHNICIEN-RETOURS-PAGES` | 0.31.0 : les pages qu'une idée peut concerner. | `src/components/Retour.tsx` |
| `§TECHNICIEN-USAGE` | Les statistiques d'usage anonymes (lot 9). | `src/technique/usage.ts` |

## TESTS

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§TESTS-0-100` | Version 0.100.0 : retoucher un PDF (§RETOUCHE-PDF). La police proche d'après son | `src/lib/lot100.test.ts` |
| `§TESTS-0-101` | Version 0.101.0 : les outils image. Annoter (§IMAGE-ANNOTER) : tailles, pointe des | `src/lib/lot101.test.ts` |
| `§TESTS-0-102` | Version 0.102.0 : l'essai de la boîte mail (§MAIL-ESSAI) : étapes, messages, noms des | `src/lib/lot102.test.ts` |
| `§TESTS-0-104` | Version 0.104.0 : écrire un courriel (§MAIL-ECRIRE) : le message fabriqué se relit à l'identique, | `src/lib/lot104.test.ts` |
| `§TESTS-0-107` | Version 0.107.0 : le logiciel par défaut. Les liens mailto: (§MAILTO) et la page d'un | `src/lib/lot107.test.ts` |
| `§TESTS-0-108` | Version 0.108.0 (lot 23) : affecter les élèves d'après la sectorisation des rues | `src/lib/lot108.test.ts` |
| `§TESTS-0-109` | Version 0.109.0 : « Rapprocher deux tableaux » (§RAPPROCHER). La colonne commune devinée, | `src/lib/lot109.test.ts` |
| `§TESTS-0-110` | Version 0.110.0 : les classeurs fidèles. Une formule traduite dans tous les sens, un format | `src/lib/lot110.test.ts` |
| `§TESTS-0-111` | Version 0.111.0 : « Calculer », le tableur. Le moteur de calcul (§CALCUL-MOTEUR), la saisie à la | `src/lib/lot111.test.ts` |
| `§TESTS-0-111-SESSION` | Version 0.111.0 : ce que l'on fait devant un classeur, sans navigateur. | `src/lib/lot111b.test.ts` |
| `§TESTS-0-112` | Version 0.112.0 : à plusieurs dans un classeur. La sélection et la saisie suivent les gestes des | `src/lib/lot112.test.ts` |
| `§TESTS-0-113` | Version 0.113.0 : les gestes du quotidien du tableur : couleurs assorties, bordures, cases à | `src/lib/lot113.test.ts` |
| `§TESTS-0-114` | Version 0.114.0 : les tableaux (noms, formules, extension, total, colonnes déplacées) et les | `src/lib/lot114.test.ts` |
| `§TESTS-0-115` | Version 0.115.0 : l'annuaire des écoles dans le tableur : critères, liste en tableau, colonnes | `src/lib/lot115.test.ts` |
| `§TESTS-0-116` | Version 0.116.0 : les formules en français courant, le résumé d'une colonne, le nettoyage et les | `src/lib/lot116.test.ts` |
| `§TESTS-0-117` | Version 0.117.0 : les tableaux de Rédiger, leur Word, et le lien avec un classeur. Données fictives. | `src/lib/lot117.test.ts` |
| `§TESTS-0-118` | Version 0.118.0 : l'assistant du tableur. Ce qui part chez Albert, la lecture de sa réponse, et les | `src/lib/lot118.test.ts` |
| `§TESTS-0-119` | Version 0.119.0 : les graphiques. Ce que l'outil propose seul, les chiffres dessinés, le suivi des | `src/lib/lot119.test.ts` |
| `§TESTS-0-120` | Version 0.120.0 : les vues enregistrées. Garder, retrouver, annuler, et suivre la feuille quand ses | `src/lib/lot120.test.ts` |
| `§TESTS-0-31` | Tests de la version 0.31.0 : la feuille de route. | `src/lib/lot031.test.ts` |
| `§TESTS-0-32` | Tests de la version 0.32.0 : couche de texte et rendu des photos de documents. | `src/lib/lot032.test.ts` |
| `§TESTS-0-33` | Tests de la version 0.33.0 : la série historique des écoles. | `src/lib/lot033.test.ts` |
| `§TESTS-0-35` | Tests des versions 0.35 : les projections de la carte scolaire, les seuils, les RPI. | `src/lib/lot035.test.ts` |
| `§TESTS-0-36` | Tests des versions 0.36 : les séries des courbes en plein écran, les collèges, l'évolution sur la carte (0.37). | `src/lib/lot036.test.ts` |
| `§TESTS-0-38` | Tests de la version 0.38.1 : le fichier de présentation autonome, hors ligne. | `src/lib/lot038.test.ts` |
| `§TESTS-0-39` | Tests des versions 0.39 : écoles fragiles, structures pédagogiques, marge par école. | `src/lib/lot039.test.ts` |
| `§TESTS-0-40` | Tests des versions 0.40 : la liste des mesures et les scénarios partagés. | `src/lib/lot040.test.ts` |
| `§TESTS-0-41` | Tests des versions 0.41 : les naissances par commune, les collèges par Secto. | `src/lib/lot041.test.ts` |
| `§TESTS-0-42` | Tests de la version 0.42 : le zoom des courbes, l'extraction ONDE des prévisions. | `src/lib/lot042.test.ts` |
| `§TESTS-0-43` | Tests de la version 0.43 : les logements neufs (Sitadel), la superposition des courbes. | `src/lib/lot043.test.ts` |
| `§TESTS-0-44` | Tests de la version 0.44 : le rognage d'un PDF (cadres, pivotement, marges blanches). | `src/lib/lot044.test.ts` |
| `§TESTS-0-45` | Tests de la version 0.45 : les données de la DRANE (circonscriptions, TER) et les EPCI. | `src/lib/lot045.test.ts` |
| `§TESTS-0-46` | Version 0.46.0 (lot D « Fichiers ») : dossier déposé, documents à modifier. | `src/lib/lot046.test.ts` |
| `§TESTS-0-49` | Les couches superposées de la vue en courbes (§COURBES-COUCHES). | `src/lib/lot049.test.ts` |
| `§TESTS-0-50` | Les champs dans « Rédiger » (§CHAMP-NOEUD, §CHAMP-REMPLIR). | `src/lib/lot050.test.ts` |
| `§TESTS-0-51` | Publiposter un document de « Rédiger » (§CHAMP-PUBLIPOSTAGE), les colonnes d'un | `src/lib/lot051.test.ts` |
| `§TESTS-0-52` | Courriers rejoint Rédiger : un courrier devient un document (§COURRIER-VERS-ECRIT), | `src/lib/lot052.test.ts` |
| `§TESTS-0-53` | Les courriels préparés avec la lettre en PDF jointe (§COURRIEL-EML). Données fictives. | `src/lib/lot053.test.ts` |
| `§TESTS-0-80` | Version 0.80.0 (lot 23) : la sectorisation des rues du Département (§SECTO-RUES). | `src/lib/lot080.test.ts` |
| `§TESTS-0-82` | Version 0.82.0 (passe qualité) : l'aimant des boutons d'icône (§MATIERE-GESTES) et le chemin | `src/lib/lot082.test.ts` |
| `§TESTS-0-85` | Version 0.85.0 : la perle des groupes de choix (§MATIERE-PISTES). | `src/lib/lot085.test.ts` |
| `§TESTS-0-86` | Version 0.86.0 : le menu au clavier (§MENU-CLAVIER-CALCUL) et le geste qui range un | `src/lib/lot086.test.ts` |
| `§TESTS-0-87` | Version 0.87.0 : des indicateurs qui disent vrai, et l'heure de Paris pour « aujourd'hui ». | `src/lib/lot087.test.ts` |
| `§TESTS-0-88` | Version 0.88.0 : le statut automatique (§STATUT-AUTO) et la présence (§PRESENCE). | `src/lib/lot088.test.ts` |
| `§TESTS-0-90` | Version 0.90.0 : le champ de date à la française (§SAISIE-DATE-LECTURE) et les absences | `src/lib/lot090.test.ts` |
| `§TESTS-0-91` | Version 0.91.0 : les campagnes auprès des écoles (§CAMPAGNES). | `src/lib/lot091.test.ts` |
| `§TESTS-0-93` | Version 0.93.0 : les quatre finitions de Rédiger. La police des champs (§CHAMP-POLICE), ma | `src/lib/lot093.test.ts` |
| `§TESTS-0-94` | Version 0.94.0 : les widgets (§WIDGETS-0-94). Données fictives uniquement. | `src/lib/lot094.test.ts` |
| `§TESTS-0-95` | Version 0.95.0 : enchaîner les outils (§BOITE-ENSUITE) et les recettes (§BOITE-RECETTES). | `src/lib/lot095.test.ts` |
| `§TESTS-0-96` | Version 0.96.0 : les formulaires PDF à remplir (§FORMULAIRE-PDF, §BOITE-FORMULAIRE), | `src/lib/lot096.test.ts` |
| `§TESTS-0-97` | Version 0.97.0 : améliorer un scan ou une photo (§AMELIORER, §BOITE-AMELIORER). | `src/lib/lot097.test.ts` |
| `§TESTS-0-98` | Version 0.98.0 : le drapeau du bloc-marque, repéré et teinté (§DRAPEAU). Les pages | `src/lib/lot098.test.ts` |
| `§TESTS-0-99` | Version 0.99.0 : « Convertir un document » (§CONVERSIONS). Ce que chaque fichier | `src/lib/lot099.test.ts` |
| `§TESTS-ALBERT` | Tests d'Albert dans le logiciel du poste : modèle, consigne, lecture de la réponse. | `src/lib/albert.test.ts` |
| `§TESTS-ARRETE` | Version 0.92.0 : l'arrêté des mesures (tri, parties, classeur), les décharges de | `src/lib/arrete.test.ts` |
| `§TESTS-LARGEUR-PAGE` | Version 0.83.1 : la largeur des pages sur grand écran (§LARGEUR-PAGE). | `src/lib/largeurPage.test.ts` |
| `§TESTS-LOT1` | Tests du lot 1 : valeurs Grist, noms, échéances, droits, règle des 3 secondes, historique. | `src/lib/lot1.test.ts` |
| `§TESTS-LOT10` | Tests du lot 10 : avatar, thème, accent, tuiles, raccourcis, météo. | `src/lib/lot10.test.ts` |
| `§TESTS-LOT103` | La boîte mail : dossiers, listes, contexte d'un courriel. Données fictives. | `src/lib/lot103.test.ts` |
| `§TESTS-LOT11` | Tests du lot 11 : tableaux de congés, calendrier, reprise du fichier Excel. | `src/lib/lot11.test.ts` |
| `§TESTS-LOT12` | Tests du lot 12 : la résilience hors ligne (file d'attente comprise), les modèles annuels et les documents. | `src/donnees/lot12.test.ts` |
| `§TESTS-LOT13` | Tests du lot 13 : calendrier officiel, année entière, visio, courriel, sauvegarde, fermetures. | `src/lib/lot13.test.ts` |
| `§TESTS-LOT14` | Tests du lot 14 : l'annuaire (sources, formules d'appel, corrections, recherche, import). | `src/lib/lot14.test.ts` |
| `§TESTS-LOT15` | Tests du lot 15 : téléphone, géographie, fichier des secteurs, zones, outil Carte. | `src/lib/lot15.test.ts` |
| `§TESTS-LOT16` | Tests du lot 16 : le publipostage (champs, accords, destinataires, filtres) et | `src/lib/lot16.test.ts` |
| `§TESTS-LOT2` | Tests du lot 2 : rôles, affectation, tour de contrôle, vues d'ensemble. | `src/lib/lot2.test.ts` |
| `§TESTS-LOT3` | Tests du lot 3 : étiquettes, mini-tchat, jalons, traces. | `src/lib/lot3.test.ts` |
| `§TESTS-LOT4` | Tests du lot 4 : agenda, calendrier, frise, réglages, filtres, installation, mises à jour. | `src/lib/lot4.test.ts` |
| `§TESTS-LOT5` | Tests du lot 5 : situations et notifications. | `src/lib/lot5.test.ts` |
| `§TESTS-LOT6` | Tests du lot 6 : indicateurs. | `src/lib/lot6.test.ts` |
| `§TESTS-LOT7` | Tests du lot 7 : tirage sans répétition, temps qui passe, messages, victoires, blagues. | `src/lib/lot7.test.ts` |
| `§TESTS-LOT8` | Tests du lot 8 : la documentation intégrée (articles, ancres, captures, liens). | `src/lib/lot8.test.ts` |
| `§TESTS-LOT9` | Tests du lot 9 : classeur Excel, export, archives, usage anonyme et erreurs. | `src/lib/lot9.test.ts` |
| `§TESTS-MARQUE` | Le nom et l'icône propres à un document. | `src/lib/marque.test.ts` |
| `§TESTS-MESURES-DECIDEES` | Les mesures décidées, leurs phases et les conditionnelles (données fictives). | `src/lib/mesuresDecidees.test.ts` |
| `§TESTS-POSTE` | Tests du logiciel du poste : lecture de l'adresse du document, verdict des vérifications. | `src/lib/poste.test.ts` |
| `§TESTS-PROTECTION` | Reconnaître une base de l'outil (même en retard) et vérifier le mot de passe. | `src/grist/protection.test.ts` |
| `§TESTS-REPERES` | Garde-fou des repères « § » : chacun est unique, et la table docs/REPERES.md | `src/lib/reperes.test.ts` |
| `§TESTS-SCHEMA` | Tests du schéma : installation des tables sur un document vide, et mises à niveau d'une version à l'autre. | `src/grist/schema.test.ts` |
| `§TESTS-SOCLE` | Tests du socle : sessions, connexions périmées, agents, absence de ressources extérieures. | `src/lib/lib.test.ts` |

## TEXTE

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§TEXTE-OUTILS` | Petits outils de texte : liens cliquables dans un message, libellé d'un jour (« hier », « lundi »…). | `src/lib/texte.ts` |

## VISIO

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§VISIO-LIENS` | Lot 13 : les liens de visioconférence des événements (Visio de l'État, Webconférence, | `src/lib/visio.ts` |

## WIDGETS

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§WIDGETS` | Version 0.23.0 : les widgets de l'accueil (réglages et calculs). | `src/lib/widgets.ts` |
| `§WIDGETS-0-94` | 0.94.0 (souhaits de Clément) : le compteur des vacances compte d'abord jusqu'à MES congés | `src/lib/widgets.ts` |
| `§WIDGETS-ACCUEIL` | Version 0.23.0 : les widgets, à droite du bandeau d'accueil (§WIDGETS). | `src/components/WidgetsAccueil.tsx` |
| `§WIDGETS-DATE` | Jours avant une date choisie (« J-12 »). | `src/lib/widgets.ts` |
| `§WIDGETS-EQUIPE` | Qui est là aujourd'hui : les statuts (jamais un motif d'absence). | `src/components/WidgetsAccueil.tsx` |
| `§WIDGETS-LISTE` | Une liste épinglée (Mes listes) : ses premiers éléments, à un clic. | `src/components/WidgetsAccueil.tsx` |
| `§WIDGETS-MA-SEMAINE` | Mes échéances (dossiers et tâches dont je suis responsable ou contributeur) et les | `src/lib/widgets.ts` |
| `§WIDGETS-MES-CONGES` | Jours avant MES prochains congés (souhait de Clément : les agents ne sont pas en | `src/lib/widgets.ts` |
| `§WIDGETS-REUNION` | Le prochain événement du calendrier où je suis attendu (invité, ou toute la division), | `src/lib/widgets.ts` |
| `§WIDGETS-SIGNER` | Mes courriers du registre en route : au visa, au cabinet, signés et pas encore partis. | `src/lib/widgets.ts` |
| `§WIDGETS-SORTIE` | Le temps avant l'heure de sortie de la division (réglée dans « Gérer l'équipe »). | `src/lib/widgets.ts` |
| `§WIDGETS-VACANCES` | Jours avant les prochaines vacances (ou la reprise, pendant). | `src/lib/widgets.ts` |
| `§WIDGETS-WEEKEND` | Le temps avant le week-end, compté jusqu'à l'heure de sortie du vendredi. | `src/lib/widgets.ts` |

## ZOOM

| Repère | De quoi il s'agit | Fichier |
| --- | --- | --- |
| `§ZOOM-ANNEES` | Version 0.42.0 : zoomer sur les années d'une courbe, directement sur son axe. | `src/components/CurseurAnnees.tsx` |
| `§ZOOM-FENETRE` | L'intervalle affiché, d'après les rentrées disponibles (triées) et le choix : une | `src/components/CurseurAnnees.tsx` |
