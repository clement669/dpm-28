# Journal des versions

Je consigne ici, version après version, ce que l'outil a gagné, ce qui a été corrigé et, le cas
échéant, ce qu'il faut faire dans le document Grist pour en profiter (le détail de ces gestes est
dans le [guide d'installation](docs/INSTALLATION-GRIST.md)). Les versions les plus récentes sont
en haut. Les lots suivent la feuille de route de la charte d'expérience ; les numéros
intermédiaires (0.14.1, 0.15.1…) sont des retouches.

## 0.120.0 — Calculer : les vues enregistrées (25 décembre 2026)

- **Vues**, dans le ruban : les filtres, les colonnes masquées et les rabats repliés se gardent sous un nom et se
  retrouvent en deux clics. La vue suit les lignes et les colonnes ajoutées ou déplacées. §CLASSEUR-VUES, §TABLEUR-VUES
- Logiciel pour Windows : 0.14.62. Rien à faire dans Grist.

## 0.119.0 — Calculer : les graphiques (25 décembre 2026)

- **Graphique**, dans le ruban et au clic droit : colonnes, barres, courbe ou secteurs. L'outil choisit seul le genre, les
  noms et les valeurs ; il additionne, compte ou fait la moyenne des lignes de même nom. §CLASSEUR-GRAPHIQUE,
  §TABLEUR-GRAPHIQUE
- Le graphique suit les chiffres, le filtre, les lignes et les colonnes. Il se déplace, s'imprime et se copie en image.
- Dans le fichier Excel, c'est un vrai graphique, modifiable. §CLASSEUR-ECRIRE-GRAPHIQUE
- Logiciel pour Windows : 0.14.61. Rien à faire dans Grist.

## 0.118.0 — Calculer : demander une formule à Albert (25 décembre 2026)

- **IA**, dans le ruban du tableur (Ctrl J) : on décrit ce qu'on veut, Albert propose une formule faite avec les
  fonctions de l'outil. Notre moteur la vérifie, montre son résultat, et écarte ce qui est inventé.
  §CLASSEUR-ASSISTANT, §TABLEUR-ALBERT
- Albert ne reçoit que les titres et la forme du classeur, jamais le contenu des cases ; le volet montre ce qui part.
- Il faut le logiciel pour Windows et une clé Albert.
- Logiciel pour Windows : 0.14.60. Rien à faire dans Grist.

## 0.117.0 — Calculer et Rédiger : des tableaux dans les documents (25 décembre 2026)

- **Des tableaux dans Rédiger** : taille au choix, lignes, colonnes, fusion, fond, bordures. Ceux d'Excel et de Calculer
  se collent avec leur mise en forme. Word et PDF les reprennent. §ECRITS-TABLEAU
- **Insérer dans un document…**, au clic droit et dans « Fichier » : le tableau reste lié au classeur (avec un avis, ou
  tout seul), ou il est figé. Le lien suit ses cases quand la feuille bouge. §TABLEAU-LIE
- Un document qui contient un tableau demande cette version à tous ceux qui l'ouvrent : rechargez la page si besoin.
- Logiciel pour Windows : 0.14.59. Rien à faire dans Grist.

## 0.116.0 — Calculer : les formules en français courant (25 décembre 2026)

- **Écrire ce qu'on veut** : « = moyenne CM2 », « = somme CM2 à Dreux », « = élèves / classes ». L'outil dit ce qu'il a
  compris, montre le résultat, puis écrit une vraie formule. Aucune intelligence artificielle. §CLASSEUR-FRANCAIS
- **Résumer et vérifier**, menu « Données » : une colonne en un coup d'œil, ce qui est à nettoyer (espaces, nombres et
  dates en texte, majuscules, doublons) et les formules qui détonnent. §CLASSEUR-VERIFIER
- Après « Effectifs[ », les colonnes du tableau se proposent.
- Corrigé : un critère contenant à la fois un joker et un tiret (« *le-roi* ») faisait échouer NB.SI et ses voisines.
- Logiciel pour Windows : 0.14.58. Rien à faire dans Grist.

## 0.115.0 — Calculer : l'annuaire des écoles (25 décembre 2026)

- **Annuaire des écoles**, menu « Données » du tableur : une liste d'écoles, de collèges ou de mairies selon des
  critères (commune, circonscription, effectifs, éducation prioritaire, RPI…), écrite en tableau. §CLASSEUR-ECOLES
- **Compléter** un tableau d'après ses UAI : effectifs, coordonnées, maire… ajoutés à droite.
- **Une école** : ses données s'écrivent d'un clic dans la case.
- **Actualiser** un tableau venu de l'annuaire, à la demande : l'outil dit d'abord ce qui diffère.
- **Survol d'un UAI** : l'école, ses effectifs, et le lien vers sa fiche. §TABLEUR-ECOLES-APERCU
- Logiciel pour Windows : 0.14.57. Rien à faire dans Grist.

## 0.114.0 — Calculer : les tableaux et les rabats (25 décembre 2026)

- **Mettre en tableau**, proposé dès qu'on se place sous des titres : couleurs, filtres, ligne de total (un total déjà
  écrit est repris). Il s'agrandit quand on écrit au bord et recopie une formule dans toute sa colonne.
  §CLASSEUR-OBJET-TABLEAU, §TABLEUR-TABLEAU
- **Titres à la place de A, B, C** quand on descend sous la ligne de titres, avec leurs boutons de filtre.
- **Déplacer une colonne** en la tirant par sa lettre : formules, filtres et règles suivent.
- **Colonnes par leur nom** dans les formules : `=SOMME(Effectifs[Élèves])`, écrit tout seul en montrant la colonne.
- **Rabats** : des colonnes voisines rangées sous un bouton, nommé ou « + » ; chacun replie pour soi. En Excel, ce
  sont des groupes de colonnes. §CLASSEUR-RABATS, §GRILLE-RABATS
- Logiciel pour Windows : 0.14.56. Rien à faire dans Grist.

## 0.113.0 — Calculer : les gestes du quotidien (25 décembre 2026)

- **Couleurs** : 60 teintes de l'État, du pâle au foncé, et en tête celles qui se lisent sur la case (texte pâle sur
  fond foncé, et l'inverse). Un fond foncé éclaircit tout seul le texte noir. §CLASSEUR-COULEURS
- **Bordures** : genre, épaisseur et couleur du trait, côté par côté, diagonales, « Recolorer les bordures déjà là ».
  Une bordure posée remplace celle de la case voisine au lieu de passer dessous. §TABLEUR-BORDURES
- **Cases à cocher** et **boutons à bascule** : clic ou barre d'espace, comptés par les formules, gardés par un
  aller-retour en Excel (où ils s'affichent VRAI ou FAUX). §CLASSEUR-COCHER
- **Figer** se trouve au clic droit sur un numéro de ligne ou une lettre de colonne, et dans « Lignes et colonnes ».
- **Plein écran** : la feuille seule, avec le bouton du menu pour changer de page. §TABLEUR-PLEIN
- **Imprimer** (Ctrl P) la sélection, la feuille ou le classeur, avec un aperçu, les titres répétés et la zone
  d'impression venue d'Excel. §TABLEUR-IMPRIMER, §CLASSEUR-PAGES
- Corrigé : Ctrl Entrée et Ctrl D s'arrêtaient à la dernière ligne déjà remplie de la feuille.
- Logiciel pour Windows : 0.14.55. Rien à faire dans Grist.

## 0.112.1 — deux corrections du tableur (25 décembre 2026)

- **Cases fusionnées** : le quadrillage ne les traverse plus, et fusionner retire les bordures intérieures (le contour
  reste, « Annuler » les remet).
- **Menu du clic droit** : il se ferme dès qu'on clique ailleurs, y compris dans la grille ou hors de l'outil.
- Logiciel pour Windows : 0.14.54. Rien à faire dans Grist.

## 0.112.0 — Calculer à plusieurs (23 décembre 2026)

- Quatrième étape de la suite bureautique : un classeur s'écrit **à plusieurs, en même temps**. Les collègues présents
  sont en haut, leur case est encadrée à leur prénom, ce qu'ils changent s'éclaire un instant (§CLASSEUR-PRESENCE).
- **Lignes insérées, supprimées ou triées pendant qu'on écrit** : la sélection, la saisie en cours et ses formules suivent
  leurs cases, et la vue ne saute pas (§CLASSEUR-SESSION-SUIVRE, §GRILLE-VUE-STABLE).
- **Deux saisies au même endroit au même moment** : la dernière reste, les deux personnes sont prévenues, l'autre
  saisie est dans l'historique (§CLASSEUR-ATELIER-CONFLIT).
- **Historique** : qui a fait quoi, par moments de travail ; le classeur se revoit tel qu'il était, et l'on peut y revenir
  pour tout le monde, retour lui-même annulable (§CLASSEUR-HISTORIQUE, §TABLEUR-HISTORIQUE).
- Corrigé : rouvrir une case puis en sortir sans rien changer remettait l'ancien contenu si un collègue l'avait modifiée
  entre-temps. Une présence s'efface dès le départ du collègue, y compris dans les documents.
- Logiciel pour Windows : 0.14.53. Rien de plus à faire dans Grist que pour la 0.111.0.

## 0.111.0 — Calculer, le tableur de l'équipe (23 décembre 2026)

- Troisième étape de la suite bureautique : **Calculer** (menu Écrire, ou onglet **Classeurs** à côté des documents,
  §MES-DOCUMENTS). On part d'une feuille vide, d'un modèle de l'équipe ou d'un fichier Excel ou CSV, dont l'original est
  gardé intact à côté du classeur. Téléchargement en Excel, en LibreOffice et en CSV.
- **Des formules en français, expliquées** : 275 fonctions, proposées pendant la frappe ; les cases se montrent à la
  souris, chaque plage a sa couleur, une phrase dit ce que fait la formule et pourquoi elle échoue (§CALCUL-EXPLIQUER).
- Les gestes d'un tableur : recopie et séries, copier-coller avec Excel, tri, filtres, volets figés, fusion, formats,
  listes déroulantes, mise en forme conditionnelle, notes, plusieurs feuilles, recherche, annulation (§GRILLE, §TABLEUR).
- Chaque saisie s'enregistre dans un journal, dès qu'elle est faite (§CLASSEUR-OUVERT). Le travail à plusieurs, avec la
  présence des collègues et l'historique, vient à la version suivante.
- Le moteur de calcul est écrit pour l'outil (§CALCUL-MOTEUR) : comparé aux résultats enregistrés par Excel dans des
  classeurs réels, sur le poste seulement, sans écart ; une feuille de 54 000 cases reste fluide.
- **Dans Grist** : quatre tables nouvelles (Classeurs, PhotosClasseurs, EtapesClasseurs, PresencesClasseurs). Un
  administrateur clique sur « Mettre à jour le document » dans les Paramètres. Logiciel pour Windows : 0.14.52.

## 0.110.0 — des classeurs Excel fidèles (23 décembre 2026)

- Deuxième étape de la suite bureautique : l'outil sait désormais **lire un classeur Excel en entier et le réécrire** sans
  Excel : formules (partagées, matricielles, dynamiques), couleurs, polices, bordures, formats, largeurs, cellules
  fusionnées, volets figés, filtres, tableaux, listes déroulantes, mises en forme conditionnelles, commentaires, liens,
  mise en page (§CLASSEUR-LIRE-XLSX, §CLASSEUR-ECRIRE-XLSX). C'est la fondation du futur tableur « Calculer ».
- Boîte à outils, **Convertir un document** : un classeur Excel devient un **OpenDocument** (.ods, pour LibreOffice), un
  classeur à macros un **Excel sans macros** (.xlsx). L'outil liste ce qui n'a pas pu suivre ; l'original reste intact.
- Vérifié sur des classeurs réels du service, sur le poste seulement : aller-retour sans une cellule changée, fichiers
  conformes au schéma officiel du format, même rendu imprimé dans LibreOffice.
- Logiciel pour Windows : 0.14.51. Rien à faire dans Grist.

## 0.109.0 — rapprocher deux tableaux (23 décembre 2026)

- Boîte à outils, famille Listes et fichiers : **Rapprocher deux tableaux**, une RECHERCHEX sans formule à écrire (première
  étape de la suite bureautique). Un tableau à compléter, un autre où chercher (fichier Excel ou CSV, autre feuille du même
  classeur, annuaire de l'outil, cellules collées) ; la colonne commune est devinée, une seconde ajoutée au besoin
  (§RAPPROCHER-DEVINER).
- Accents, majuscules, « St » pour « Saint », zéros en tête perdus ne gênent plus. Les écritures voisines sont proposées,
  jamais retenues d'office ; un code (UAI, code postal) ne se devine jamais (§RAPPROCHER-PROCHES).
- Quand plusieurs lignes répondent : la première, la dernière, la somme, ou toutes à la suite.
- Le classeur produit porte de **vraies formules** (RECHERCHEX, SOMME.SI.ENS…), dites en une phrase à l'écran, et
  recalculées avant d'être remises (§CALCUL-CONTROLE) ; ou les valeurs seules. Nombres, dates et pourcentages gardent
  leur nature. Deux feuilles listent ce qui n'a pas trouvé de réponse et ce que personne n'a cité.
- Moteur de calcul : HyperFormula 3.5.0 (GPL v3), version figée, la suivante n'étant plus libre (AUTEUR-ET-LICENCE.md).
- Logiciel pour Windows : 0.14.50. Rien à faire dans Grist.

## 0.108.0 — affecter les élèves d'après la sectorisation des rues (23 décembre 2026)

- Carte scolaire, onglet **Sectorisation**, bouton **Affecter les élèves** (lot 23, versions 2 et 3,
  demande de Clément : tout faire dans l'outil, sans passer par Excel) : l'extraction des élèves
  d'ONDE (.xlsx ou .csv) est lue sur le poste ; chaque CM2, CM1 et CE2 est placé dans son collège
  d'après son adresse et la sectorisation des rues, avec les règles de Secto (représentants légaux,
  lignes d'adresse 2 à 5, adresses identiques fusionnées, la seule trouvée ou la seule d'Eure-et-Loir).
  Une commune sans sectorisation des rues mais d'un seul collège est placée par la commune ; un
  collège dont des élèves n'ont pas pu être placés est dit incomplet.
- **Cas douteux** à trancher d'un choix, adresse par adresse : plusieurs collèges selon le numéro,
  voie absente, élève à plusieurs adresses. Une voie mal écrite se corrige pour toute l'équipe
  (table **SectoCorrections**, sans numéro) ; un collège choisi pour une adresse reste sur le poste.
- **Enregistrer** met les nombres d'élèves par collège et par rentrée dans AffectationsSecto :
  l'onglet Collèges s'en sert pour les 6e, comme d'un fichier Secto, et les remplace pour ces
  collèges. Ni nom, ni INE, ni adresse ne sont enregistrés.
- À faire dans Grist : « Mettre à jour le document » (Paramètres) crée la table SectoCorrections.
## 0.107.0 — Pilotage DPM, logiciel par défaut (23 décembre 2026)

- Logiciel pour Windows (0.14.48) : il sait ouvrir les **PDF**, les **courriels enregistrés (.eml)**, les
  **rendez-vous (.ics)** et les **liens mailto:**. Il s'inscrit auprès de Windows (registre de la session,
  sans droits d'administrateur) et apparaît dans « Ouvrir avec » et dans Paramètres › Applications par
  défaut ; c'est l'agent qui le choisit, genre par genre. La désinstallation efface ces inscriptions
  (§POSTE-PAR-DEFAUT).
- Un fichier ouvert depuis l'Explorateur a sa page (§FICHIER-OUVERT) : le PDF dans la visionneuse d'Edge,
  sous une barre « Joindre à un dossier », « Améliorer ou modifier », « Ouvrir avec… », « Afficher dans
  l'Explorateur » ; le courriel lu, à joindre ou à qui répondre ; le rendez-vous, à inscrire au calendrier
  de la division. Un lien mailto: ouvre un message déjà adressé dans la boîte mail (§MAILTO).
- Réglages du poste › **Logiciel par défaut** : ce qui est choisi, et un bouton vers la bonne page des
  Paramètres de Windows (§POSTE-PAR-DEFAUT-REGLAGES).

## 0.106.0 — un message à chacun, par la boîte mail (23 décembre 2026)

- Logiciel pour Windows (0.14.47) : le publipostage de Rédiger, Courriers et les relances d'une campagne **envoient
  eux-mêmes** leurs courriels par la boîte mail, lettre en PDF jointe si on le souhaite (§MAIL-SERIE-ECRAN). On choisit la
  boîte, on peut s'envoyer un exemple, puis on confirme. Les brouillons pour Thunderbird restent proposés.
- **Écrire à plusieurs, séparément** : dans un courriel, « Un message à chacun » remplit les champs («Formule d'appel»,
  «Commune»…) et personne ne voit les autres ; un aperçu montre le message de chacun (§MAIL-SEPARER-ECRAN).
- L'envoi se suit de toutes les pages, se suspend, se reprend ou s'arrête. Une adresse refusée est mise de côté, une panne
  suspend tout, et un message déjà parti n'est jamais renvoyé de lui-même (§MAIL-SERIE).
- Une relance de campagne se note dans le dossier dès qu'elle part.

## 0.105.0 — la boîte mail range et relance (23 décembre 2026)

- Logiciel pour Windows (0.14.46) : un clic droit sur un dossier de la boîte mail lui donne une **couleur**.
- **Filtres** en une phrase : « Si l'objet contient [EILE], ranger dans EILE ». L'écran montre aussitôt les messages
  déjà reçus qui conviennent, et peut les trier d'un coup (§MAIL-FILTRES-ECRAN, §MAIL-REGLES). Un filtre se crée aussi
  depuis un message ; au troisième rangement identique, l'outil le propose. « Annuler » remet tout en place.
- **Réponse attendue** : en écrivant, choisissez un délai. La réponse reçue efface l'attente ; sinon Windows vous
  prévient, et **Relancer** ouvre un message déjà rédigé, dans la même conversation (§MAIL-ATTENTES).

## 0.104.0 — écrire et envoyer depuis la boîte mail (23 décembre 2026)

- Logiciel pour Windows (0.14.45) : **Nouveau message**, **Répondre**, **À tous** et **Transférer** s'ouvrent dans un
  onglet de la boîte mail (§MAIL-ECRIRE-ONGLET). On choisit la boîte qui envoie ; une réponse part de celle qui a reçu.
- **Destinataires** : trois lettres proposent collègues, bureaux entiers, écoles et mairies de l'annuaire ; une liste
  collée se découpe d'elle-même (§MAIL-DESTINATAIRES).
- **Texte** : correcteur et complétion d'Albert, comme dans Rédiger ; tableaux copiés d'Excel, captures d'écran collées,
  signature propre à chaque boîte (§MAIL-EDITEUR).
- **Avant l'envoi**, l'outil relit : pièce jointe annoncée mais absente, jour qui ne tombe pas à cette date, adresses
  extérieures visibles de tous, message trop lourd (§MAIL-CONTROLES). Il propose de garder une copie dans le dossier
  reconnu, d'en joindre un document, d'inscrire le rendez-vous.
- **Dix secondes pour se raviser** après « Envoyer ». Un refus du serveur rouvre le message avec l'explication ; un envoi
  douteux n'est jamais répété de lui-même (§MAIL-ENVOYER, §POSTE-BOITE-MAIL-ENVOI).
- **Brouillons** enregistrés d'eux-mêmes sur le serveur de la boîte, donc visibles aussi dans Thunderbird.
- Les adresses de courriel cliquées ailleurs dans l'outil s'ouvrent dans la boîte mail, si une boîte est reliée.
- Corrigé : un message supprimé depuis un autre logiciel pouvait rester affiché dans un petit dossier ; une date citée
  dans un message précédent n'est plus prise pour un rendez-vous.

## 0.103.0 — la boîte mail (23 décembre 2026)

- Logiciel pour Windows (0.14.44) : la **boîte mail** s'ouvre par l'enveloppe de la barre du haut (Ctrl + 6). Plusieurs
  boîtes (la sienne, les boîtes fonctionnelles), dossiers, recherche, onglets, ouverture dans une autre fenêtre,
  clair et sombre (§MAIL-PAGE, §MAIL-MAGASIN).
- **Volet « Contexte »** : l'école ou le collègue qui écrit, le dossier reconnu ([EILE] dans l'objet, titre, sigle, ou
  lien appris), le rendez-vous proposé (texte ou invitation jointe) à inscrire au calendrier déjà rempli, la réponse
  qu'une campagne attendait. Rien ne se range sans un clic (§MAIL-CONTEXTE).
- **Pièces jointes** : aperçu, ouverture, enregistrement, envoi dans un dossier, ou passage direct dans la boîte à outils.
- **Classer** : ranger en quelques lettres, glisser sur un dossier, plusieurs messages à la fois, au clavier, et
  **Annuler** après coup.
- **Sécurité** : le message s'affiche dans un cadre sans script, les images distantes sont masquées, un lien qui ne mène
  pas où il le dit est signalé, un programme joint ne s'ouvre pas (§MAIL-ASSAINIR).
- L'enveloppe compte les non lus ; Windows prévient d'un nouveau courriel. Paramètres > Poste > **Boîte mail** : vérifier
  la connexion, modifier ou oublier une boîte.
- **Répondre** ouvre encore le logiciel de courriel habituel : l'écriture et l'envoi viendront dans une prochaine version.

## 0.102.0 — essai de la boîte mail (23 décembre 2026)

- Logiciel pour Windows (0.14.43), Paramètres > Poste : nouvelle section **Boîte mail (essai)**, premier
  pas vers la boîte mail dans l'outil. On donne son serveur, son identifiant et son mot de passe ;
  **Essayer** dit, étape par étape, si le logiciel atteint le serveur de courriel (en direct, sinon par
  le proxy de Windows), et affiche les 20 derniers messages et les dossiers.
- **Lecture seule** : la boîte est ouverte en consultation (le serveur refuse alors tout changement),
  aucun message n'est marqué comme lu, et l'essai relit leur état pour le vérifier. Rien n'est envoyé
  (§POSTE-BOITE-MAIL).
- Le mot de passe va dans le coffre de Windows ; il est effacé si l'on change de serveur ou
  d'identifiant, et si le serveur le refuse (jamais deux essais avec un mauvais mot de passe).
- **Copier le rapport** : le résultat technique, sans identifiant, adresse de courriel ni objet.

## 0.101.0 — outils image (23 décembre 2026)

- **Annoter une image**, nouvel outil : une capture d'écran collée (Ctrl + V) ou déposée, avec
  flèches, encadrés, numéros qui se suivent, texte et zones floutées pour de bon. Cinq couleurs du
  DSFR, trois épaisseurs, raccourcis clavier (F, C, N, T, B), Ctrl + Z, Suppr. L'image se copie dans
  le presse-papiers ou s'enregistre en PNG ou JPEG (§BOITE-ANNOTER-IMAGE, §IMAGE-ANNOTER).
- **Planche d'images**, nouvel outil : plusieurs images sur des pages A4, en PDF, 1 à 9 par page,
  portrait ou paysage, titre et légendes ; l'aperçu reprend la mise en page du PDF (§BOITE-PLANCHE).
- **Réduire, recadrer et convertir des images** : un cadrage commun au lot (carré, 4:3, 16:9,
  portrait, A4), pris au centre (§IMAGE-RECADRER).
- Coller une image (Ctrl + V) fonctionne dans les deux nouveaux outils (§BOITE-COLLER).

## 0.100.0 — retoucher un PDF (23 décembre 2026)

- **Retoucher un PDF**, nouvel outil de la boîte : corriger une date, un nom, un chiffre. On clique
  sur un mot (Maj + clic jusqu'à un autre, double-clic pour la ligne) ou on cherche le texte ; on
  retape, et la page montre aussitôt le résultat. L'outil reprend la taille, une police proche
  (d'après le nom de celle du PDF : sans empattement, à empattements, machine à écrire, gras,
  italique), l'encre d'origine et la couleur du papier ; il signale un nouveau texte plus long, en
  millimètres. Sur un scan, les mots viennent de la reconnaissance de texte (taille et ligne de base
  déduites de la ligne) ; ailleurs, on trace la zone. Plusieurs retouches, sur plusieurs pages.
- « Effacer l'ancien texte pour de bon » (par défaut) : les pages retouchées sont redessinées en
  image, l'ancien texte n'existe plus ; le nouveau reste un vrai texte. Décoché : la page reste
  intacte, l'ancien texte seulement caché (l'outil le dit).
- Un avis rappelle de réserver la retouche à ses propres documents ou à une copie de travail.
- Logiciel pour Windows (0.14.41) : mêmes nouveautés.

## 0.99.0 — convertir un document (23 décembre 2026)

- **Convertir un document**, nouvel outil de la boîte : on dépose un fichier, l'outil propose ce qu'il
  peut devenir, le plus demandé d'abord.
- Dans le navigateur : un PDF en images (PNG ou JPEG, 150 points par pouce, .zip au-delà d'une
  page) ; des images en un PDF ; un texte ou un Markdown en Word (titres, listes, gras, italique,
  citations) ou en PDF (A4, Marianne, titres en bleu France, numéros de page) ; le texte brut d'un
  Word, en ANSI (UTF-8 avec sa marque seulement si un signe n'existe pas en ANSI).
- Dans le logiciel pour Windows, par le Word ou l'Excel du poste, sans les afficher : Word, .doc,
  OpenDocument et RTF en PDF ; .doc, .odt, .rtf en .docx, et .docx en .odt ; un classeur Excel en
  PDF ; un PDF en Word modifiable. Word ouvre le fichier en lecture seule, sans boîte de dialogue ni
  ajout aux documents récents, puis se ferme. Le logiciel parle à Word directement (COM, comme les
  macros) : ni PowerShell ni script. Hors du logiciel, ces conversions restent visibles, grisées,
  avec la raison.
- Logiciel pour Windows (0.14.40) : la commande de conversion (§POSTE-BUREAUTIQUE).

## 0.98.0 — le drapeau retrouve ses couleurs (22 décembre 2026)

- **Remettre le drapeau en couleurs**, nouvel outil de la boîte (PDF ou image) : sur un courrier
  scanné ou imprimé en noir et blanc, l'outil repère le drapeau du bloc-marque en haut à gauche de
  chaque page (deux bandes à la même hauteur, séparées de blanc ; aussi quand elles se touchent, ou
  sur un scan tranché en noir et blanc) et l'encadre. Rien n'est collé par-dessus : chaque point est
  teinté selon son gris, à la façon d'une incrustation (bande de gauche en bleu France, de droite en
  rouge Marianne). Le grain, les bords adoucis et les taches du scan restent ; le blanc du milieu et
  le texte voisin ne bougent pas. Avant et après en grand ; cadre à glisser, à agrandir ou à tracer
  soi-même (au clavier aussi) ; « Pas de drapeau ici » pour une page.
- Dans un PDF, seule la zone du drapeau change, redessinée à la finesse du scan lui-même et posée
  exactement à sa place : le texte cherchable et le reste de la page sont intacts. Une image reste
  une image du même genre.
- **En série** et dans les recettes : chaque page reçoit le drapeau trouvé seul ; sans drapeau
  reconnu, le fichier reste tel quel. L'outil est proposé juste après « Améliorer un scan ».
- Banc d'essai : un courrier fictif scanné, avec un drapeau fictif (outils/banc/drapeau-fictif.py).
- Logiciel pour Windows (0.14.39) : mêmes nouveautés.

## 0.97.0 — améliorer un scan d'un geste (22 décembre 2026)

- **Améliorer un scan ou une photo**, nouvel outil de la boîte (PDF ou image) : l'outil choisit seul
  ses réglages pour chaque page (éclairage inégal ou papier grisé : fond blanc à fond ; encre pâle : du
  contraste ; contours mous : plus de netteté ; sans couleur : niveaux de gris). Avant et après côte à
  côte, et une loupe qui agrandit les deux au même endroit. Curseurs : fond blanc, luminosité,
  contraste, netteté (double-clic : zéro) ; rendu couleur, gris ou noir et blanc ; poids léger,
  standard ou fidèle (150, 200, 300 points par pouce). Les derniers réglages faits à la main sont
  retenus sur le poste. Un PDF garde ses dimensions de page et redevient cherchable de lui-même.
- **En série** : plusieurs scans déposés ensemble s'améliorent un par un, en automatique ; l'outil
  entre aussi dans les recettes. Il est proposé en premier après « Redresser des photos ».
- Logiciel pour Windows (0.14.38) : mêmes nouveautés.

## 0.96.0 — des PDF qu'on remplit (21 décembre 2026)

- **Créer un formulaire PDF**, nouvel outil de la boîte : un PDF ordinaire devient un formulaire à remplir
  au clavier (Acrobat Reader, Edge, Firefox). Les endroits à remplir sont repérés pour vous : lignes
  « ____ » ou « …… », cases ☐, « Libellé : » suivi d'un blanc, et sur un scan les lignes tracées (calées
  au point près ; les filets d'un tableau sont écartés). Chaque champ reçoit le nom de son libellé et un
  genre deviné (texte, paragraphe, date au format jj/mm/aaaa, nombre, case, liste de choix). On les
  vérifie sur la page : clic pour régler, glisser pour déplacer, coin pour agrandir, rectangle tracé pour
  en ajouter. La page n'est pas redessinée ; les champs que le PDF avait déjà sont gardés.
- **PDF à remplir**, dans Rédiger : un document qui a des champs à remplir encore vides sort en PDF dont
  ces champs se remplissent au clavier (un champ de même nom, à plusieurs endroits, ne se remplit qu'une
  fois). Ce PDF n'est pas déclaré PDF/A ; le bouton « PDF » garde cet usage.
- **Plusieurs fichiers d'un coup** : déposés ensemble, des fichiers passent un par un par « Rendre
  cherchable », « Alléger » ou « Créer un formulaire », ou par une recette faite de ces outils ; chaque
  résultat se télécharge, ou tous dans un .zip.
- Banc d'essai : deux formulaires fictifs (banc-essai/formulaires/, l'un numérisé), fabriqués par
  outils/banc/formulaire-fictif.mjs.
- Logiciel pour Windows (0.14.37) : mêmes nouveautés.

## 0.95.0 — enchaîner les outils (21 décembre 2026)

- **Ensuite, sans télécharger** : sous le résultat d'un outil de la boîte, les outils qui prennent ce fichier.
  Un clic, et l'outil suivant s'ouvre avec lui (un scan redressé → cherchable → allégé → filigrane). Quand
  un outil n'a rien changé (PDF déjà léger, déjà cherchable), on enchaîne avec le fichier d'origine.
- **Le fil des étapes**, au-dessus de l'outil : le chemin parcouru, chaque étape se rouvre avec le fichier
  qu'elle avait reçu (ce qui annule les suivantes).
- **Les recettes** : une suite d'étapes s'enregistre sous un nom (« Scan pour envoi ») et se relance depuis
  « Mes recettes » ou sur un fichier déposé. « Continuer » passe d'une étape à la suivante ; « Rendre
  cherchable » et « Alléger » se lancent d'eux-mêmes.
- Logiciel pour Windows (0.14.36) : mêmes nouveautés.

## 0.94.0 — des widgets qui servent (21 décembre 2026)

- **Avant mes congés** : le compteur des vacances compte désormais jusqu'à vos prochains congés posés dans
  les tableaux de congés (souhait de Clément : on n'est pas en vacances avec les élèves). Il dit quand (« du
  mer. 23 déc. au lun. 28 déc. »), saute les week-ends et les jours fériés, et donne la date de reprise
  pendant les congés. Sans congé posé, ou au choix, les vacances scolaires comme avant.
- **Cinq nouveaux widgets**, tirés de ce que l'outil sait déjà : **Ma semaine** (mes échéances et jalons
  d'ici sept jours, et les échéances dépassées), **Prochaine réunion** (avec « Rejoindre la visio »),
  **L'équipe aujourd'hui** (les avatars et leur statut, sans motif d'absence), **À signer, à envoyer** (mes
  courriers du registre au visa, au cabinet ou signés), **Une liste épinglée**.
- Six suppléments au plus (quatre avant).
- Logiciel pour Windows (0.14.35) : mêmes nouveautés.

## 0.93.0 — les finitions de Rédiger (21 décembre 2026)

- **La police des champs** : un champ posé (tapé entre « », choisi avec /, glissé depuis la palette ou le
  bandeau, ou fait d'une sélection) prend la police, la taille et le gras du texte où il arrive. Avant, il
  retombait dans la taille du document au milieu d'une phrase en 14 pt. Il se change ensuite comme un mot,
  et le Word et le PDF le suivent.
- **Ma police** : Mes réglages › Mes documents retient la police, la taille et l'interligne de vos nouveaux
  documents (un modèle de l'équipe qui a les siens les garde). Dans un document, Mise en page propose
  **Tout le texte suit** (les passages qui gardaient leur propre police ou taille s'alignent sur le
  document ; gras, italique et couleurs restent), **Prendre ma police** et **En faire ma police par défaut**.
- **L'objet en gras** : toute la ligne d'objet d'un courrier, et pas seulement « Objet : » (courrier ouvert
  dans Rédiger, courrier Word, modèle « Note »).
- **Les panneaux de Rédiger sur un autre écran** : leur place est retenue en proportion de la fenêtre (rangés
  contre le bord droit, ils y restent), ils tiennent toujours entiers dans la fenêtre, et sur un petit écran
  (moins de 1 100 × 640) ils reprennent leur place dans la page, sans oublier la vôtre.
- Logiciel pour Windows (0.14.34) : mêmes nouveautés.

## 0.92.1 — les trois phases et les postes que bloquent les conditionnelles (16 décembre 2026)

- **Les trois phases**, telles que Clément les décrit : la carte scolaire de la rentrée suivante (Ph1, en
  février), les ajustements de printemps (Ph2, vers avril) et les ajustements d'après la rentrée de
  septembre (Ph3, qui remplace « constat de rentrée » ; les mesures déjà enregistrées gardent leur phase).
  L'observation d'une conditionnelle de phase 3 dit « Ph3 ».
- **Onglet Mesures** : « Postes bloqués (conditionnelles) » compte les postes réservés par les ouvertures
  conditionnelles en attente (la DPE n'y nomme encore personne) ; « Postes libérés (annulations) » ceux
  que les annulations ont rendus, pour d'autres ajustements. En tranchant les conditionnelles, l'outil dit
  combien de postes les annulations cochées rendent.
- Logiciel pour Windows (0.14.33) : mêmes nouveautés.

## 0.92.0 — l'arrêté des mesures et les courriers aux maires (16 décembre 2026)

- **Carte scolaire, onglet Mesures, bouton « Arrêté et courriers »** : l'arrêté d'une rentrée et d'une
  phase (carte scolaire, ajustements de juin, constat de rentrée), produit depuis les mesures décidées.
- **L'arrêté se télécharge en classeur Excel**, à la mise en page du fichier que la division signe : la
  feuille « 1ère page Arrêté » (bloc-marque du papier à en-tête, les « Vu », « ARRÊTE », l'objet) et la
  feuille « Arrêté Mesures ajustements » (article 1, tableau N° UAI · Commune - école · + · − ·
  Observations en sept parties à bande grise, article 2, « Fait à Chartres, le … », signature), en
  Marianne, A4 portrait ajusté à la largeur. Dans chaque partie : niveau (maternelle, élémentaire,
  primaire), puis commune de A à Z (l'article compte, les accents non), puis école. Les styles sont
  écrits une fois pour toutes : plus de cellule restée en rouge ni de bordure plus fine.
- **Les conditionnelles** : une conditionnelle n'entre à l'arrêté de sa phase qu'une fois inscrite ;
  au constat, la levée s'ajoute et l'annulation d'une mesure arrêtée devient un retrait. Une décharge
  de direction liée à une mesure la suit (elle n'entre pas avant elle).
- **Les décharges de direction proposées** : quand une ouverture ou une fermeture fait changer l'école de
  palier (4 classes : un quart ; 6 : un tiers ; 9 : une demie ; 12 : totale ; ULIS comprises), l'outil
  propose la ligne (« suite ouverture 6e poste - décharge à 0,33 », « suite fermeture du 6e poste -
  décharge à 0,25 ») et l'ajoute en un geste, liée à sa mesure.
- **Les textes de l'arrêté** (les « Vu », l'autorité, l'objet, les articles, le lieu, la date de signature,
  la qualité et le nom du signataire) se règlent dans l'onglet « Textes de l'arrêté » et se gardent pour
  l'équipe d'une année sur l'autre (Configuration, clé « Arrete »). Sans date, « Fait à Chartres, le »
  reste en blanc pour la signature.
- **Les courriers aux maires** : « Préparer les courriers dans Rédiger » ouvre un document tout prêt, un
  courrier par commune au maire, avec les écoles déjà choisies et un tableur rangé dans le document : le
  champ « Mesures de carte scolaire » porte, dans chaque lettre, les ouvertures et fermetures de toutes
  les écoles de la commune (une conditionnelle est dite « sous condition »). Les décharges n'y sont pas.
  Puis « Publiposter » comme d'habitude (Word, PDF, courriels, registre).
- Un projet d'arrêté (mesures pas encore votées) est signalé, et le courrier dit alors « envisagées ».

## 0.91.0 — les campagnes auprès des écoles (16 décembre 2026)

- **Campagnes** (fiche d'un dossier, nouveau bloc) : quand la division écrit à plusieurs écoles ou mairies
  et attend leur réponse (prévisions d'effectifs, enquête de rentrée, structures), une campagne garde les
  destinataires, choisis dans l'annuaire comme pour un courrier (les établissements cités par le dossier
  sont proposés cochés), et montre où l'on en est : « 38 / 50 réponses », une jauge répondu / relancé /
  pas encore, ceux qui n'ont pas répondu en tête de liste.
- **Une réponse se note d'une case**, ou en **déposant le fichier reçu** sur la campagne : l'école est
  reconnue par son UAI, son nom ou sa commune dans le nom du fichier, ou par l'adresse de l'expéditeur
  d'un courriel .eml ; le fichier est joint au dossier. En cas de doute, l'outil demande à qui il revient.
- **« Relancer les 12 qui n'ont pas répondu »** : un message personnalisé par destinataire (formule
  d'appel, titre, date attendue, signature), modifiable avec les champs du publipostage, un aperçu pour
  chacun, puis un brouillon par destinataire pour Thunderbird (un zip s'il y en a plusieurs). Chacun est
  noté relancé, avec la date et le nombre de relances. Les destinataires sans adresse sont signalés.
- **Écrire à tous** ouvre Courriers avec les destinataires de la campagne ; **Copier les adresses sans
  réponse**, pour un message unique en copie cachée ; clore, rouvrir, supprimer une campagne.
- La carte du dossier affiche l'avancement de ses campagnes ouvertes (« 2 / 5 réponses »).
- Prévu pour la messagerie intégrée : la relance passe par un « canal » (aujourd'hui les brouillons,
  demain l'envoi direct) et un courriel reçu pourra proposer de cocher la réponse qu'il apporte.
- **Dans le document Grist** : deux nouvelles tables, Campagnes et ReponsesCampagnes. Le technicien
  clique sur « Mettre à jour le document » à l'ouverture.

## 0.90.0 — un seul champ de date, à la française (16 décembre 2026)

- **Tous les champs de date** de l'outil (24 : échéances, jalons, événements, congés, fermetures, outils de
  la boîte à outils…) deviennent un seul champ, qui se lit **toujours jj/mm/aaaa**, même sur un poste qui
  n'est pas en français (il affichait « mm/dd/yyyy »).
- **On écrit la date comme on la dit** : « 18/12 », « vendredi », « demain », « dans 2 semaines »,
  « fin janvier » (le dernier jour ouvré), « début mars », « J-15 ». L'outil montre ce qu'il a compris
  avant de l'enregistrer ; une date impossible (31 avril) est refusée avec un exemple.
- **Un calendrier de l'outil** remplace celui de Windows : jours fériés et fermetures du service rayés,
  vacances de la zone B en ruban, absences de la personne concernée (pour l'échéance d'une tâche ou d'un
  dossier), raccourcis « Aujourd'hui », « Dans une semaine », « Avant les vacances de… ». Il se pilote
  entièrement au clavier et se lit au lecteur d'écran (« Vendredi 25 décembre 2026, Férié : Noël »).
- **Une échéance qui tombe mal** (week-end, férié, fermeture) reçoit un mot discret : « C'est un
  dimanche : le vendredi 18 décembre ? », la proposition en un clic.
- **Calendrier de la division** : une absence de plusieurs jours est une **barre continue** sur la semaine,
  avec le nom une fois, au lieu d'une pastille par jour ; une demi-journée au bord n'en remplit que la
  moitié. Au-delà de trois absences le même jour (vue Mois), un « + 2 absences » les résume.
- Les petites fenêtres accrochées à un élément (calendrier, signataire…) ne débordent plus de l'écran.
- Logiciel pour Windows (0.14.30) : mêmes nouveautés.

## 0.89.0 — les mesures décidées et les conditionnelles levées au constat (16 décembre 2026)

- **Carte scolaire, nouvel onglet « Mesures »** : les mesures telles qu'elles sont présentées puis votées,
  pour une rentrée (ajouts et retraits de postes, décharges de direction, exceptionnelles et
  complémentaires TER), rangées comme dans l'arrêté, en sept parties, avec l'observation que l'outil
  propose (« 6e poste - école à 6 classes ») et que l'on peut réécrire.
- **Reprendre des mesures simulées** : les ouvertures et fermetures de l'onglet Projections, ou d'un
  scénario, s'inscrivent d'un geste, avec le rang du poste et les classes après la mesure.
- **Les phases** : chaque mesure appartient à la carte scolaire (phase 1), aux ajustements de juin
  (phase 2) ou au constat de rentrée ; on filtre par phase.
- **Les mesures conditionnelles** : une mesure peut attendre le constat de rentrée, avec un seuil
  d'effectif ou une condition en mots. Une fois le constat importé, « Trancher les conditionnelles »
  propose de lever ou d'annuler chacune (« 87 élèves au constat pour un seuil de 85 : la condition est
  remplie ») ; l'agent valide. L'observation suit, au format de l'arrêté (« ouverture conditionnelle Ph2 »,
  « ph1 annulée »), et l'outil sait ce que l'arrêté de rentrée doit en dire (un ajout pour une mesure levée
  pas encore arrêtée, un retrait pour une mesure annulée déjà arrêtée).
- **À faire dans le document Grist** : « Mettre à jour le document » (Paramètres) crée la table
  MesuresCarteScolaire.
- Logiciel pour Windows (0.14.29) : mêmes nouveautés.

## 0.88.0 — le statut automatique (16 décembre 2026)

- **Le statut se met tout seul** quand personne n'en a choisi (souhait de Clément) : « Pas joignable » le
  week-end, les jours fériés, les jours de fermeture du service et en dehors des horaires (« jusqu'à lundi
  8 h »), « Absence » un jour de congé posé ou d'indisponibilité (jamais le motif), « En ligne » pendant
  les horaires quand l'outil est ouvert. Outil fermé, rien ne s'affiche : jamais « déconnecté », jamais
  « vu à 14 h 03 ». Il se voit partout où le statut se voyait (avatars, organigramme, messagerie,
  Rechercher partout) ; dans le panneau de votre avatar, il est marqué « automatique ».
- **Un statut choisi l'emporte toujours** (un samedi où l'on veut être joignable : « Disponible »), et un
  nouveau statut au choix : « Pas joignable ».
- **Mes réglages › Mon statut automatique** : un interrupteur pour tout, un par règle, et vos horaires s'ils
  diffèrent de ceux de la division.
- **Gérer l'équipe** : l'heure d'arrivée de la division (8 h par défaut), à côté des heures de sortie.
- « En ligne » se lit dans la table Connexions, qui existait déjà : rien de nouveau n'est enregistré.
- Le bouton « Indiquer un statut » retrouve son icône (elle n'existait pas dans le DSFR).
- Logiciel pour Windows (0.14.28) : mêmes nouveautés.

## 0.87.0 — des indicateurs qui disent vrai, et des finitions (16 décembre 2026)

- **Échéances tenues** (Indicateurs) : le pourcentage compte aussi, comme non tenues, les échéances déjà
  passées de dossiers ou de tâches encore ouverts. Il affichait « 100 % » à côté de « 2 en retard », parce
  qu'un dossier en retard et toujours ouvert n'entrait pas dans le calcul. Le détail le dit : « 3 tenues
  sur 7 · 4 encore ouvertes après l'échéance ».
- **Cartes des dossiers** : quand la date affichée est celle d'une tâche et non celle du dossier, la
  pastille le dit (« Tâche · 21 déc. », « Tâche en retard ») et le nom de la tâche s'affiche au survol.
  Même chose dans la liste des retards de l'État de la division.
- **Tâches et jalons** : la date ne s'écrit plus deux fois sur la ligne. On clique sur la pastille d'une
  tâche pour ouvrir le calendrier ; pour un jalon, sur la petite icône de calendrier.
- **Carte scolaire et annuaire** : une baisse d'effectifs s'affiche en bleu et plus en rouge, que la charte
  réserve aux retards et aux erreurs.
- **État de la division** : la carte « Division » mène, comme celles des bureaux, à ses dossiers.
- **Pilotage** : la page réservée à l'encadrement explique à quoi elle sert et propose « Voir mes dossiers ».
- **Congés** : « 2 demi-journées avec moins de 2 personnes présentes » remplace une phrase qui se lisait mal.
- La date du jour se calcule à l'heure du poste : entre minuit et 1 h, elle valait la veille à deux endroits
  (dates proposées à partir d'un document joint, outil Dates et délais).
- Logiciel pour Windows (0.14.27) : mêmes nouveautés.

## 0.86.0 — le clavier et les panneaux latéraux (15 décembre 2026)

- **Le clavier reste dans ce qui est ouvert** : dans les panneaux latéraux (fiche de l'annuaire,
  discussions, aide, photos et scénarios de la carte scolaire…), les panneaux de la barre (menu,
  notifications, paramètres, profil) et la messagerie, Tab tourne à l'intérieur au lieu de filer vers la
  page cachée derrière ; à la fermeture, le focus revient sur le bouton qui avait ouvert. Échap ne ferme
  plus que l'élément du dessus (une fenêtre ouverte depuis un panneau ne ferme plus le panneau avec elle).
  La messagerie, qui peut rester ouverte dans son coin, ne prend pas le focus d'elle-même : **F6** passe
  d'elle à la page et inversement.
- **Menu principal au clavier** : flèches d'une vignette à l'autre (haut et bas d'une famille à la
  suivante), Début et Fin, et une lettre pour sauter à la page qui commence par elle (plusieurs lettres
  tapées vite : le début du nom). À l'ouverture, le focus est sur la page où l'on est.
- **Une pastille qui glisse** sous l'entrée survolée ou choisie au clavier, d'une vignette à l'autre (menu
  et paramètres) ; brique commune réutilisable (§PASTILLE-GLISSANTE).
- **Sorties en douceur** : un panneau latéral repart vers la droite, la messagerie rentre dans sa bulle, les
  panneaux de la barre se replient vers leur bouton (dans le navigateur comme dans le logiciel).
- **Glisser pour fermer** : un panneau ouvert sur la droite (fiche, discussion, notifications) se range en
  le poussant vers la droite, deux doigts sur le pavé tactile, ou du doigt sur un téléphone ; lâché trop
  tôt, il revient à sa place avec un léger ressort.
- Aide : deux captures refaites (le correcteur, désormais montré dans Rédiger ; le modèle Word des
  courriers), « Premiers pas » et « Messagerie » complétés.
- Briques communes pour la suite : `usePiegeFocus`, `useSortie`, `useGlisserPourFermer`,
  `usePastilleGlissante` (src/hooks), utilisées aussi par la fenêtre commune.
- Logiciel pour Windows (0.14.26) : mêmes nouveautés.

## 0.85.0 — la matière jusqu'au bout des doigts (15 décembre 2026)

- **Groupes de choix** (filtres des dossiers, périodes de l'agenda, bascules, choix de la carte scolaire,
  segments) : une rainure creusée dans la matière, et une perle en relief qui glisse jusqu'au choix
  avec un léger ressort. Dans le thème sombre, la perle est plus claire que sa rainure.
- **Interrupteurs** : la bille roule avec un ressort, porte une petite ombre et s'écrase un peu à l'appui.
- **Cases et boutons radio** : la coche se pose d'un petit bond ; au survol, la case s'éclaire.
- **Jauges de progression** : une jauge en verre dans une rainure.
- **Onglets** (carte scolaire) : survol et onglet actif adoucis.
- **Pour la suite** : classes `.m-piste` et `.m-fantome`, composants `<Piste>` et `<Fantome>`
  (emplacement qui attend ses données, traversé d'une lueur lente), décrits dans docs/MATIERE.md.
- Tout s'arrête si Windows demande moins d'animations.
- Logiciel pour Windows : 0.14.25.

## 0.84.0 — le nom et l'icône de l'outil, au choix de chaque document (15 décembre 2026)

- **Installation sur un document neuf** : après le mot de passe, une étape « Le nom et l'icône de votre
  outil » : nom (« Pilotage DPM » par défaut), sous-titre (le service) et icône, prise dans le catalogue
  du DSFR et de Remix Icon, avec l'en-tête en aperçu.
- **Gérer l'équipe** : un bloc « Nom et icône de l'outil » pour les changer ensuite ; chacun voit le
  changement aussitôt. Le choix est rangé dans Configuration (clé « Marque ») ; un document qui n'en a
  pas garde le nom et l'icône d'origine.
- Le nom choisi remplace « Pilotage DPM » dans l'en-tête, l'écran d'ouverture, la visite guidée, le titre
  des fenêtres du logiciel, les notifications, les noms des fichiers exportés et les courriels. La mention
  d'auteur reste en pied de page (« Outil X · Pilotage DPM, conçu et développé par Clément Gagnot »).
- Logiciel pour Windows (0.14.24) : mêmes nouveautés. Le programme lui-même (menu Démarrer, barre des
  tâches) garde le nom et l'icône de Pilotage DPM.

## 0.83.1 — les listes profitent du grand écran (15 décembre 2026)

- **Largeur sur grand écran** : à partir de 1600 px de large, les pages de listes, de tableaux et de
  tableaux de bord (annuaire, équipe, registre, procédures et documents, mes dossiers, bureaux, état de la
  division, indicateurs, calendrier, congés, modèles, courriers, organigramme, étiquettes, carte scolaire,
  espace technicien) passent de 78 à 106 rem (≈ 1 700 px) au lieu de laisser environ 330 px vides de chaque
  côté. Les pages de lecture (fiche d'un dossier, procédure ou document ouvert, réglages, profil, correcteur,
  feuille de route…) gardent leur largeur, et les textes d'introduction leur longueur de ligne. Deux jetons
  réutilisables (`--largeur-lecture`, `--largeur-large`) et une seule règle de choix (§LARGEUR-PAGE). Logiciel
  et widget dans Grist ; rien ne change en dessous de 1600 px.
- Gérer l'équipe : les cases « Administrateur de l'outil » et « Dans l'organigramme » ne se touchent plus
  quand la colonne s'élargit.
- Logiciel pour Windows (0.14.23) : mêmes nouveautés.

## 0.83.0 — un outil qui s'installe sur n'importe quel document Grist (15 décembre 2026)

- **Installation sur un document neuf** : l'outil (widget comme logiciel pour Windows) se branche sur
  n'importe quel document Grist vierge et y crée toutes ses tables et colonnes. La première personne qui
  complète sa fiche devient administrateur d'office : plus besoin de cocher la case dans la table Agents.
- **Protection** : sur un document que l'outil ne reconnaît pas (vierge, ou d'une autre structure), il
  demande le mot de passe d'installation de l'auteur avant de créer quoi que ce soit. Seule une empreinte
  du mot de passe figure dans le code (PBKDF2, 600 000 tours) ; Grist n'en garde rien. Une base de l'outil
  restée en arrière, même de plusieurs dizaines de versions, se met à jour comme avant, sans mot de passe
  (elle est reconnue à ses tables de la version 0.41).
- Page `empreinte.html` (à côté du widget) : calcule sur le poste l'empreinte d'un nouveau mot de passe,
  sans rien envoyer.
- Logiciel pour Windows (0.14.22) : mêmes nouveautés.

## 0.82.0 — la matière, et une passe qualité sur tout l'outil (15 décembre 2026)

- **La matière** (souhait de Clément) : les blocs, tuiles et cartes ont un grain de papier très fin, un
  rebord éclairé et une ombre en deux couches ; un reflet suit la souris sur les tuiles et les cartes.
  Les boutons pleins sont légèrement bombés et s'enfoncent vraiment sous le clic ; les champs de saisie
  sont creusés dans la page. Les menus, fenêtres, panneaux, bulles et l'en-tête sont en verre dépoli ;
  dans le logiciel pour Windows, le verre courbe aussi la lumière sur ses bords. Derrière une fenêtre, la
  page se floute au lieu de seulement s'assombrir ; une fenêtre se pose avec un léger ressort et repart en
  douceur. Les boutons d'icône de l'en-tête se penchent vers la souris. Barres de défilement fines.
  Tout s'arrête si Windows demande moins d'animations, et le verre devient opaque s'il demande moins de
  transparence. Pour la suite : des classes et des composants réutilisables (guide : docs/MATIERE.md).
- **Démarrage sans réseau** : au lieu de « Erreur réseau : … », un message clair (« Grist ne répond pas pour
  l'instant »), un nouvel essai automatique toutes les 30 secondes et au retour du réseau, les infos
  techniques repliées pour l'administrateur et, dans le logiciel, un bouton « Réglages du poste ». La carte
  est au milieu de la fenêtre (elle restait collée en haut dans le logiciel).
- **En-tête** : il va désormais jusqu'au bord droit sur toutes les pages ; il laissait un carré gris au-dessus
  de la boîte à outils et sautait vers la droite en ouvrant la page Boîte à outils.
- **Gérer l'équipe** : l'avatar est de nouveau en face du nom, le courriel ne se coupe plus au tiret, le rôle
  « Chef ou cheffe de bureau » se lit en entier.
- Logiciel pour Windows (0.14.21) : une seule relecture des changements par fenêtre (un remontage de
  l'outil pouvait la doubler) ; un document ouvert depuis un lien s'ouvre dans son application au lieu d'être
  seulement enregistré ; noms de fichiers sans espace avant l'extension et sans nom réservé de Windows
  (CON, PRN…) ; contrôle des adresses de Grist renforcé (« %2e%2e » et « \ » refusés).
- Une fenêtre a désormais un titre propre (deux fenêtres ouvertes l'une sur l'autre ne se le disputaient plus).
## 0.81.0 — gérer les modèles, glisser-déposer qui suit la souris (15 décembre 2026)

- Onglet « Modèles de l'équipe » dans Rédiger (souhait de Clément) : utiliser, modifier (par une
  copie de travail, puis « Mettre à jour le modèle »), renommer et supprimer chaque modèle de
  document ; ce qu'il contient se lit sur sa carte. Les modèles de courrier s'y utilisent aussi.
- Glisser-déposer des champs refait (Clément : le champ ne suivait pas la souris, curseur en
  « saisie ») : le champ suit vraiment la souris, la main le tient, un trait montre où il se pose,
  Échap annule. Pour le bandeau, la palette « Champs » et les champs de la page.
- Des matières (idée de Clément) : les panneaux en plastique doux (sombre en mode sombre), qui se
  soulèvent quand on les tire et se reposent avec un léger amorti ; les champs souples comme une
  gelée, qui s'étirent dans le sens du geste et rebondissent quand on les pose. Tout s'efface si
  Windows demande de réduire les animations.
## 0.80.0 — la sectorisation des rues du Département (15 décembre 2026)

- Carte scolaire, nouvel onglet **Sectorisation** (lot 23, demande de Clément) : il enregistre le
  fichier de sectorisation des rues du Conseil départemental (une ligne par rue ou portion de rue),
  pour gérer la secto sans passer par Excel. Chaque colonne de collège du fichier est une rentrée ;
  l'import remplace les communes du fichier et garde les autres ; chaque libellé est rapproché d'un
  collège publié (un collège en projet peut rester sans correspondance).
- « Quel collège pour cette adresse ? » : numéro, bis/ter, abréviations (av, bd…) et petites fautes
  compris ; la commune est facultative ; la réponse dit quand il faut vérifier.
- « Ce qui change » entre deux rentrées, toutes les rues filtrables, et **Exporter pour Secto** : la
  feuille Base de l'outil Excel, prête à coller.
- À faire dans Grist : « Mettre à jour le document » (Paramètres) crée la table **SectoRues**.

## 0.79.0 — panneaux mobiles, clic droit sur les mots (15 décembre 2026)

- Le bandeau « Champs à remplir » est là où Clément l'attendait : sur un grand écran, dans sa
  colonne entre les outils et la feuille, et il reste visible quand la page défile (il ne glisse
  plus sous les outils). Sur un écran un peu moins large, outils et bandeau défilent ensemble.
- Outils et bandeau se déplacent et se redimensionnent à la souris (souhait de Clément) : une
  poignée au-dessus de chacun, le coin pour la taille, « À sa place » pour les ramener. Retenu
  sur le poste ; flèches du clavier sur la poignée.
- Clic droit sur des mots (souhait de Clément), aussi dans le navigateur : transformer en champ
  à remplir, rendre accordable selon l'auteur (formes devinées, à vérifier), remplacer une
  coordonnée de l'auteur par son champ, changer la casse ; « Remettre ce champ en texte » sur un
  champ à remplir ou un accord.

## 0.78.0 — champ à glisser, zone de signature, police de l'en-tête (15 décembre 2026)

- Bloc « Champ à remplir » en tête du bandeau (idée de Clément : `[[…]]` est trop technique) : on
  le glisse sur la page, ou un clic le pose au curseur, puis on tape son nom. `[[…]]` marche toujours.
  « Renommer » change le nom d'un champ partout dans le document.
- Zone de signature réactive (demande de Clément) : « Signer », puis « Tracer une zone de
  signature ». La zone prend la signature de qui ouvre le document (nom et horodatage compris),
  à l'écran, au Word et au PDF ; elle attend quand plusieurs personnes ont le document ouvert. Sans
  signature sur le poste, un clic dans la zone la fait créer.
- Police de l'en-tête (demande de Clément) : il suit d'office la police du document (un document
  en Marianne n'a plus son en-tête en Arial) ; bouton « Police » sur l'en-tête sélectionné pour
  choisir Marianne ou Arial, la taille de « Affaire suivie par » et celle de la date et de
  l'adresse. Le nom du service reste en Marianne grasse. Word à l'identique.

## 0.77.0 — champs à remplir reliés, bandeau, glisser-déposer (15 décembre 2026)

- Les champs à remplir de même nom sont reliés (idée de Clément) : en remplir un remplit tous les
  autres, en une seule étape (Ctrl Z les ramène tous).
- Bandeau « Champs à remplir » à côté de la feuille : la liste des champs du document et leur
  nombre, à remplir d'un coup ; « Nouveau champ » pour en créer au curseur ; les noms déjà employés
  sur ce poste, pour les réutiliser d'un modèle à l'autre.
- Les champs du bandeau se glissent sur la page.

## 0.76.1 — champs sans blanc (15 décembre 2026)

- Un champ qui montre sa valeur (« Mon nom complet », par exemple) n'a plus d'icône devant lui :
  elle laissait un blanc à l'écran et dans le PDF. Le soulignement et la bulle au survol suffisent.

## 0.76.0 — modèles qui s'adaptent à leur auteur, champs à remplir (15 décembre 2026)

- Champs de l'auteur : Mon prénom, Mon nom, Mon nom complet (Prénom NOM), Ma fonction, Mon
  téléphone, Mon courriel, Mon bureau. L'auteur est qui a créé le document ; un collègue qui l'ouvre
  ne le voit pas changer. Aussi au publipostage, au Word et au PDF.
- Champs à remplir (idée de Clément) : « né le [date de naissance] ». En jaune, bien visibles ; un
  clic, on tape, le texte prend leur place. `[[…]]` au clavier, ou « À remplir » dans le menu des champs.
- Accords selon l'auteur : `@soussignée|soussigné`. À l'enregistrement d'un modèle, la fenêtre
  propose les mots qui s'accordent avec l'auteur (dans les phrases en « je ») et ses coordonnées
  écrites en toutes lettres ; seuls les mots cochés deviennent des champs, et l'on peut en ajouter.
- Une signature posée dans un modèle devient un emplacement « Signer ici », rempli d'un clic par
  l'auteur de chaque nouveau document (rien ne s'imprime tant qu'il est vide).

## 0.75.0 — nom et horodatage de la signature (15 décembre 2026)

- Signer : le nom en toutes lettres (Prénom NOM) au-dessus, en dessous ou sur la signature, et un
  horodatage « le JJ/MM/AAAA à HHhMM » au-dessus, en Marianne fine et plus petite (idée de
  Clément). Les choix se font dans la bulle « Signer » et sont retenus ; un clic sur une
  signature posée les change. Le PDF (Marianne fine intégrée) et le Word les reprennent.

## 0.74.0 — signature tracée comme dans Adobe, scan nettoyé (15 décembre 2026)

- Signer, « Tracer la zone » : on dessine à la souris le cadre de la signature, n'importe où sur la
  page. Elle passe par-dessus le texte sans le pousser, se déplace en la faisant glisser et change
  de taille par son coin. Le PDF et le Word la reprennent à sa place exacte (dans Word, une image
  posée devant le texte). « Au curseur » garde l'ancienne façon.
- Signature importée (scan, photo) : le bord de la feuille, l'ombre du scanner et les poussières
  sont retirés ; seul le trait reste, avec ses points et ses accents. Le fichier est détouré à sa
  pleine taille, puis réduit : une signature dans un coin de page A4 reste nette.

## 0.73.4 — PDF fidèle à l'écran, « Affaire suivie par » en gras (15 décembre 2026)

- « Affaire suivie par » est en gras dans l'en-tête de Rédiger, à l'écran comme dans le PDF et le
  Word (seul Courriers l'avait).
- PDF : chaque mot y prend exactement la largeur qu'il a à l'écran. La police du PDF était un
  souffle plus large que celle du navigateur et avalait parfois l'espace suivante
  (« GAGNOT,né », « Domicileen »).
- PDF : la première ligne du nom du service, posée dans la marge du haut, n'est plus perdue.

## 0.73.3 — signature détourée, PDF plus fidèle, curseur fantôme (15 décembre 2026)

- Signature importée : le fond part même sur une photo grise ou mal éclairée. Le papier et l'encre
  sont mesurés sur l'image elle-même, le papier devient transparent, les bords du trait restent
  doux, et le trait prend la couleur de l'encre, sans halo.
- PDF de Rédiger, dans le logiciel : la police Arial est celle du poste (et non plus Liberation
  Sans, au dessin un peu différent) ; le bloc-marque passe à 600 points par pouce, réduit par
  étapes : ses petites lettres restent nettes.
- Logiciel : après une mise à jour, votre propre curseur ne reste plus figé dans le document ouvert
  (la présence est rattachée à la fenêtre, qui survit au redémarrage).

## 0.73.2 — signature : un scan en PDF accepté (15 décembre 2026)

- « Ma signature » accepte un PDF : sa première page est dessinée en image, puis détourée comme une
  photo (papier transparent, recadrage sur le trait).

## 0.73.1 — Rédiger : les boutons de droite en colonne (15 décembre 2026)

- Sur grand écran, les boutons à droite de la page (Historique, Discussion, Word, PDF…) sont un par
  ligne, de la même largeur, texte à gauche ; l'étoile et les repères en dessous, après un filet.

## 0.73.0 — grand écran : les barres contre le bord (15 décembre 2026)

- Sur un grand écran (dès 1 440 pixels de large), dans le logiciel comme dans le widget : le
  sommaire de l'aide et le menu de « Mes listes » se placent contre le bord gauche, le contenu prend
  le reste de la largeur ; les lignes de l'aide restent lisibles (90 signes au plus).
- L'accueil pleine largeur (widgets à gauche, tuiles sur quatre colonnes) et Rédiger en trois
  colonnes (outils à gauche, boutons à droite), jusqu'ici réservés au logiciel, valent aussi dans
  le widget.

## 0.72.1 — réglages du logiciel sans page blanche (15 décembre 2026)

- Logiciel : ouvrir les réglages du poste depuis l'outil donnait une page blanche depuis la 0.66.0
  (la section « Mon navigateur » cherchait les données de l'outil, hors de sa portée). Corrigé.

## 0.72.0 — signer de sa main, page plus haute, charte du Journal officiel (15 décembre 2026)

- Rédiger : bouton « Signer ». Chaque agent dessine ou importe sa signature manuscrite (le papier
  devient transparent) ; elle reste sur son poste, jamais dans Grist. Le document ne garde que
  « signé par qui, et quel jour » : l'image n'apparaît que chez le signataire, qui télécharge le PDF
  ou le Word signé ; les autres voient « Signé par … le … ». Un modèle ne garde pas de signature.
- « Affaire suivie par » en gras ; le téléphone est mis d'office : « 02 36 15 » et le poste de
  l'agent, ou le standard (« 11 00 ») s'il n'est pas renseigné.
- Logiciel : « Enregistré dans Téléchargements » s'affiche dans un toast centré en haut, du même
  dessin que celui des mises à jour (il était en bas de page, hors de vue).
- Logiciel, grand écran : dans Rédiger, le titre et les outils passent dans une colonne à gauche,
  les boutons (Word, PDF…) en haut à droite, l'état d'enregistrement au centre : la page du document
  prend toute la hauteur.
- Correcteur : les règles de la charte orthotypographique du Journal officiel (DILA, 2021) qui ne
  contredisent pas la charte de l'État : ordinaux, trimestres, « etc. », parenthèses, sigles sans
  points, « Mr » et « Melle », « n° », code postal, symboles des unités.

## 0.71.0 — faire d'un document un modèle (15 décembre 2026)

- Rédiger : « Enregistrer comme modèle », dans la barre d'actions du document. Le document entier
  (titres, mise en page, en-tête, images, champs, signature) devient un modèle proposé en tête de
  « Nouveau document » à toute l'équipe ; un document né d'un modèle peut le mettre à jour, ou le retirer.
- Albert relecteur : il ne se contredit plus. Une remarque sur une formulation qu'il a lui-même proposée,
  ou qui ramènerait au texte de départ, est écartée ; il ne signale plus une tournure correcte au seul
  motif qu'une autre serait possible.

## 0.70.0 — la suite proposée par Albert, Tab pour la prendre (15 décembre 2026)

- Dans le logiciel pour Windows, après une courte pause au milieu d'une phrase, Albert propose la fin :
  en gris dans Rédiger et Courriers, dans une petite étiquette sous les zones de texte ailleurs.
  Tab la prend, Ctrl + → un mot, Échap ou une autre frappe la laisse.
- Discret : seulement au bout du texte, jamais dans un champ d'une ligne ; il se tait un moment si ses
  suites restent de côté. Un interrupteur dans Mes réglages → Correcteur.

## 0.69.0 — Albert, relecteur discret (15 décembre 2026)

- Dans le logiciel pour Windows, Albert relit aussi, en arrière-plan, les paragraphes achevés : tournures,
  vocabulaire, répétitions, accords éloignés, majuscules de l'usage administratif. Ses remarques sont
  soulignées comme les autres et signées « Albert (IA) » ; là où Grammalecte ou la charte ont parlé, il se tait.
- Un interrupteur dans Mes réglages → Correcteur ; l'aide « Qui voit quoi » dit ce qui part chez Albert.

## 0.68.0 — Albert dans Rédiger (15 décembre 2026)

- Dans le logiciel pour Windows, Albert aide là où l'on écrit : bouton « IA » du ruban, clic droit dans le
  texte, Ctrl J au curseur, ou l'étincelle au bout d'une sélection.
- Corriger, style administratif, raccourcir, développer, plus courtois, votre consigne, ou écrire à partir
  de notes. Sur la sélection, sinon sur le paragraphe du curseur.
- La proposition s'affiche sous le texte, changements marqués ; rien n'est appliqué sans un clic
  (Remplacer, Insérer après, Retoucher, demander une retouche). Les champs «…» sont gardés et vérifiés.
- Dans le navigateur, le bouton « IA » explique pourquoi Albert passe par le logiciel, et propose d'y ouvrir le document.

## 0.67.0 — le logiciel pour Windows, du premier lancement à l'ouvrir d'un clic (14 décembre 2026)

- « Ouvrir dans le logiciel », depuis le navigateur : le logiciel s'ouvre (ou revient au premier plan) sur la
  page où l'on était. Au premier lancement, il reçoit ainsi l'adresse du document ; jamais une clé.
- Le premier lancement guide en trois temps : bienvenue (rien n'est collecté), réglages, « C'est prêt »
  (épingler à la barre des tâches, ouvrir avec Windows).
- La clé Grist collée est reconnue aussitôt (40 caractères), sans être affichée ; un bouton ouvre le profil Grist.
- Un nouvel écran d'ouverture : un anneau qui se dessine autour du logo, une phrase qui rassure si l'attente dure.
- Logiciel 0.14.0 : liens « pilotage-dpm:// » (module officiel deep-link), vérifiés avant tout usage.

## 0.66.1 — l'installeur gardé dans Grist (14 décembre 2026)

- Le logiciel de l'administrateur, une fois à jour, dépose son installeur dans le document Grist :
  « Télécharger » le prend là, directement, sans passer par GitHub (qui reste en secours).

## 0.66.0 — le logiciel pour Windows proposé à tous (14 décembre 2026)

- Dans le navigateur d'un PC Windows (jamais sur un téléphone), l'outil propose le logiciel : une
  fenêtre au lancement tant qu'il n'a pas été téléchargé (Télécharger, Plus tard, Ne plus me
  demander), puis un bouton rond dans la barre, qui respire doucement tant qu'il n'est pas installé.
  Paramètres → Installer le présente aussi.
- Le logiciel note son passage, et se relie une fois au navigateur du poste (Paramètres → Poste →
  Relier à mon navigateur) : le navigateur cesse alors de le proposer.
- Un pas-à-pas complet dans l'aide : la clé Grist, la clé Albert, SmartScreen et l'antivirus (une
  seule fois par poste), et ce que le logiciel fait, ou ne fait pas.
- L'installeur de la dernière version se télécharge sous un nom fixe.

## 0.65.0 — préremplir selon d'où l'on vient (14 décembre 2026)

- **Nouveau dossier avec « … »** depuis la fiche d'un établissement ou d'une commune (Ranger…) :
  le dossier naît avec elle dans son contexte. Dans le logiciel, Ctrl N sur une fiche fait de même.
- Un dossier qui cite des établissements propose **Leur écrire un courrier** : Courriers s'ouvre sur
  un nouveau brouillon, ces établissements déjà choisis.

## 0.64.0 — anticipation douce : dossiers voisins, coller pour trouver (14 décembre 2026)

- Dans un dossier, l'encart **Dossiers voisins** liste les autres dossiers en cours qui citent le
  même établissement ou la même commune, en disant pourquoi (liseré lumineux de suggestion).
- **Coller pour trouver** : une UAI ou un numéro du registre collé dans Rechercher partout mène droit
  à sa fiche ou à son courrier.
- L'**annuaire se souvient** : sans recherche, les fiches consultées récemment et celles de vos
  dossiers en cours, en raccourcis.
- Un interrupteur **Suggestions** dans Mes réglages les coupe toutes ; chacune dit d'où elle vient.

## 0.63.0 — une recherche qui tient compte du contexte (14 décembre 2026)

- « Rechercher partout » propose, avant de taper, vos **Récents** (dernières recherches à relancer,
  derniers endroits visités) et des **Suggérés** (vos dossiers à échéance proche, avec une étincelle).
- Pendant la frappe, à pertinence égale, passent devant vos dossiers en cours et ce qui leur
  appartient, ce qui touche une recherche faite dans l'heure (barre, carte, annuaire…) et les
  communes citées par vos dossiers. Une meilleure correspondance, ou le titre exact, gagne toujours.

## 0.62.0 — « Reprendre », au-dessus des tuiles (14 décembre 2026)

- Sur l'accueil, la zone **Reprendre** propose en un clic, quand c'est utile : le dernier document
  modifié (pas s'il est parti), le dernier dossier ouvert, la dernière page visitée à l'état exact
  (la carte sur la même vue ; ailleurs le défilement et la recherche en cours), et une suggestion :
  un dossier en retard ou à échéance dans les deux jours, qui dit pourquoi.
- La suggestion se signale par un liseré de couleur qui tourne doucement.
- Chaque carte se ferme d'un geste (« Pas maintenant ») ; fermée trois fois de suite, une sorte de
  carte se tait un mois. Tout reste sur le poste.

## 0.61.0 — un menu à part, des paramètres à part (14 décembre 2026)

- Nouveau bouton **Menu**, en haut à gauche : ses trois traits se replient en croix à l'ouverture.
  Il range toutes les pages par familles (Les dossiers, La division, Écrire, Ranger et outiller,
  Aide), met en couleur la page où l'on est, et commence par **Rechercher partout**.
- L'**écrou** ne garde que les paramètres : thème clair, sombre ou auto et couleur d'accent en un
  clic, puis Mes réglages, Mon profil, le correcteur, l'installation (ou le poste), le diagnostic
  et, pour l'administrateur, l'équipe et l'espace technicien.
- Logiciel pour Windows : tant que la clé **Albert** manque, les paramètres la demandent, avec le
  pas à pas pour l'obtenir et le guide officiel. Elle va dans le coffre de Windows, et n'est plus
  redemandée une fois reconnue.
- La visite guidée et l'aide suivent ce nouveau rangement.

## 0.60.0 — logiciel pour Windows : consulter sans réseau (14 décembre 2026)

- Sans réseau, ou si Grist ne répond pas, le logiciel s'ouvre sur la **copie gardée sur le poste**
  (jusqu'à un mois) au lieu d'un écran d'erreur. Un bandeau dit de quand elle date.
- Consultation seule : une modification tentée est annulée, avec un message clair.
- Nouvel essai toutes les 30 secondes et bouton **Réessayer** ; au retour de Grist, les données
  fraîches remplacent la copie sans quitter la page.

## 0.59.0 — logiciel pour Windows : plusieurs fenêtres (14 décembre 2026)

- **Ctrl+clic** ou clic de la molette sur un lien de l'outil (une carte de dossier…) l'ouvre dans une
  nouvelle fenêtre du logiciel ; le bouton **Nouvelle fenêtre** de l'en-tête (ou **Ctrl Maj N**) y ouvre
  la page affichée. Une page déjà ouverte reprend la main.
- Les fenêtres se préviennent après chaque modification : ce qui change dans l'une se voit aussitôt
  dans les autres. Chaque fenêtre porte le nom de sa page et retient sa taille et sa place.
- La fenêtre principale garde seule les mises à jour, les notifications de Windows, les fichiers liés
  et le rangement près de l'horloge.

## 0.58.0 — plusieurs brouillons dans Courriers (14 décembre 2026)

- **Courriers › Nouveau courrier** ne remplace plus le brouillon en cours : il le range dans
  **Mes brouillons**, d'où l'on peut le reprendre, le renommer ou le supprimer. Les brouillons
  restent sur le poste ; l'ancien brouillon unique est repris tel quel.
- Un courrier envoyé dans Rédiger quitte les brouillons : il y est devenu un document.

## 0.57.2 — une seule tuile pour Rédiger et Courriers (14 décembre 2026)

- **Accueil** : la tuile **Courriers** disparaît ; **Rédiger** couvre les documents et les courriers.
- **Rédiger** : bouton **Courrier à plusieurs destinataires**, à côté de **Nouveau document** : il
  ouvre Courriers (choix des destinataires dans l'annuaire, puis Rédiger ou votre modèle Word).
  Courriers a un lien **Retour aux documents** ; le menu Paramètres et la recherche y mènent toujours.

## 0.57.1 — les boutons du toast restent lisibles au survol (14 décembre 2026)

- **Logiciel › toast de mise à jour** : au survol, « Mettre à jour » et « Voir les nouveautés »
  gardent leur couleur (le survol du DSFR effaçait le fond du bouton plein et son texte blanc).

## 0.57.0 — Courriers ouvre Rédiger : la fusion est terminée (14 décembre 2026)

- **Courriers › Courrier** : **Écrire dans Rédiger** crée le document avec les destinataires choisis
  (filtres et courrier par commune compris), le modèle de l'équipe s'il y en a un, la case « Madame le
  Maire », le suivi et le numéro du registre. L'ancienne feuille de Courriers s'efface : tout ce
  qu'elle offrait se retrouve dans Rédiger (champs, palette, accords, en-tête, correcteur, « En faire
  une variable ? »), avec en plus l'écriture à plusieurs, les PDF et les courriels avec lettre jointe.
- **Mon modèle Word** reste dans Courriers, avec son aperçu, son envoi et le publipostage Word classique.
- **Rédiger › Publiposter › Aperçu et envoi** : la relecture des mentions de Courriers au complet :
  mentions obligatoires et conseillées, **Pourquoi ?** (avec les textes de référence), **Sans objet**,
  et **Ajouter le paragraphe** posé avant la formule de politesse.

## 0.56.0 — Rédiger reprend ce qui restait propre à Courriers (14 décembre 2026)

- **Rédiger › Nouveau document** : **Ou un modèle de courrier de l'équipe** ; les modèles de
  Courriers s'ouvrent dans Rédiger, avec leurs champs, leur signature et leurs destinataires habituels.
- **Rédiger › Champs** : la palette de Courriers, en panneau flottant : champs suggérés à l'endroit
  du curseur, blocs tout faits (formule d'appel, de politesse, établissements concernés, vos
  coordonnées, pièces jointes), tous les champs ; un clic ou un glisser-déposer sur la page.
- **Enregistrer comme modèle de courrier**, depuis la palette : le document rejoint les modèles de
  l'équipe, visibles dans Courriers comme dans Rédiger ; **Mettre à jour « … »** remplace le modèle
  d'origine.

## 0.55.4 — l'aperçu des courriers en page A4 (14 décembre 2026)

- **Courriers › Aperçu et envoi** : la lettre s'affiche sur une vraie page A4, comme à l'étape
  Courrier, au lieu d'une feuille ajustée à la hauteur du texte.

## 0.55.3 — les mises à jour depuis l'icône près de l'horloge (14 décembre 2026)

- **Logiciel pour Windows** : le clic droit sur l'icône de Pilotage DPM, près de l'horloge, propose
  **Rechercher une mise à jour** ; quand une version attend, **Mettre à jour vers la version …**
  s'y ajoute, et l'infobulle de l'icône le dit. La fenêtre se rouvre pour montrer la réponse ou
  l'avancement de l'installation.

## 0.55.2 — le toast des mises à jour en haut à droite (14 décembre 2026)

- **Logiciel pour Windows** : le toast des mises à jour apparaît en haut à droite, juste sous
  l'en-tête et son bouton de mise à jour, loin de la bulle du tchat (en bas à droite).

## 0.55.1 — nouveautés après une mise à jour depuis une ancienne version (14 décembre 2026)

- **Logiciel pour Windows** : après une mise à jour lancée depuis une version d'avant la 0.10.10,
  « Voir les nouveautés » s'en tient aux trois dernières versions au lieu de tout le journal.

## 0.55.0 — des toasts plus soignés pour les mises à jour (14 décembre 2026)

- **Logiciel pour Windows** : les mises à jour s'annoncent par un **toast** en bas à droite, aux
  angles arrondis, légèrement translucide, qui entre en glissant et **se retire de lui-même**
  (4 s quand tout est à jour, 12 s pour une nouvelle version) ; un filet montre le temps qui reste,
  et la souris posée dessus le retient.
- **Voir les nouveautés** : le toast se déploie en fenêtre et résume, version par version, ce que
  la mise à jour apporte (tiré de ce journal). Après l'installation, le toast « Mise à jour faite »
  propose aussi les nouveautés.
- **Recherche automatique** au lancement, puis toutes les 4 heures : on n'est prévenu que s'il y a
  du nouveau. Le bouton rond de l'en-tête répond toujours, même « à jour » ; un **point bleu**
  y signale qu'une nouvelle version attend.
- Les animations se réduisent à un simple fondu quand Windows le demande (effets d'animation désactivés).

## 0.54.0 — déposer un courriel dans un dossier (14 décembre 2026)

- **Documents et liens** : un courriel enregistré depuis Thunderbird (**.eml**) se dépose comme un
  fichier (glisser-déposer ou **Joindre un fichier**). Il est lu sur le poste, rien ne part
  ailleurs. Une fenêtre propose quoi joindre : **le courriel en PDF** (objet, expéditeur,
  destinataires, date, pièces jointes, puis le texte ; cherchable), ses **pièces jointes** (la carte
  de visite et les images de signature sont décochées) et le **fichier d'origine**, au choix.
- Puis **Et ensuite ?** : les **dates** du message en jalons (y compris « le 27/11 », sans année,
  lues d'après la date d'envoi), les **établissements cités** (UAI ou nom complet, la commune
  départage les homonymes) en liens vers leur fiche de l'annuaire, et les **tableaux** du message
  en Excel (à télécharger ou à joindre). Tout est proposé, rien n'est créé sans être coché.
- Dates trouvées dans un texte : « 28310 Janville » n'est plus lu comme le 10 janvier.

## 0.53.1 — courriels préparés : le mode d'emploi pour Thunderbird (14 décembre 2026)

- **Publiposter › Courriels** : la division utilise Thunderbird ; l'écran et l'aide disent
  maintenant comment ouvrir un brouillon préparé : ouvrir le fichier, puis **Modifier en tant que
  nouveau message** (adresse, objet, message et lettre jointe sont repris).

## 0.53.0 — les lettres en PDF, et par courriel avec leur PDF joint (14 décembre 2026)

- **Publiposter › Aperçu et envoi** : **Télécharger les PDF (zip)**, un PDF par destinataire, à
  son nom, fait par le même moteur que le bouton PDF (texte cherchable, en-tête, adresse).
- **Publiposter › Courriels**, un onglet à part : l'objet et le message du courriel, avec leurs
  champs (formule d'appel, établissement, colonnes du tableur…), l'aperçu pour chaque
  destinataire, et la lettre **jointe en PDF** (ou écrite dans le message). Chaque clic prépare un
  brouillon (.eml) adressé au bon destinataire, sa lettre déjà jointe : Outlook l'ouvre prêt à
  envoyer. **Tous les brouillons** les prépare d'un coup, dans un zip. Pour une messagerie web,
  le lien de messagerie reste là, la lettre se téléchargeant à côté.

## 0.52.0 — Courriers rejoint Rédiger (14 décembre 2026)

- **Ouvrir dans Rédiger**, dans Courriers : le courrier à l'écran (ou le modèle de l'équipe qu'on
  vient d'ouvrir) devient un document de Rédiger, avec son objet, son texte et ses champs, sa mise
  en forme, sa signature, les destinataires cochés, le courrier par commune, « Madame le Maire » et
  le numéro du registre. « Mon modèle Word » reste dans Courriers, comme tout le reste.
- **Rédiger** : nouveau modèle de départ **Courrier** (en-tête, adresse du destinataire, objet,
  formules d'appel et de politesse, signature) ; dans l'en-tête, **Adresse du destinataire** sous
  la date, remplie pour chaque lettre ; bouton **Bloc de signature** (décalé à droite, comme dans
  Courriers) et menu **Signataire** (les signataires du registre).
- **Publiposter** : les mentions obligatoires manquantes s'ajoutent d'un clic, la **base Excel**
  des destinataires (colonnes du tableur comprises) se télécharge, et un document à champs est relu
  par le correcteur comme un courrier.

## 0.51.0 — publiposter depuis Rédiger, tableurs et « En faire une variable ? » (14 décembre 2026)

- **Rédiger** : **Publiposter**, à côté de Word et PDF, fait d'un document un courrier par
  destinataire. Les destinataires se choisissent dans l'annuaire exactement comme dans Courriers
  (filtres, listes, un courrier par commune au maire), puis l'aperçu de chaque lettre, les alertes
  (civilités, champs vides, mentions obligatoires), le **Word une lettre par page** sur le papier à
  en-tête du document, l'enregistrement au **registre** (champ «Référence») et l'**envoi par
  courriel**. Le choix est rangé dans le document, pour toute l'équipe.
- **Tableur** : un tableau Excel ou CSV importé dans le document ; chaque colonne devient un champ,
  à insérer avec « / » (« Effectif », « Nombre de classes »…). Les lignes se rattachent aux
  destinataires par l'UAI, ou à défaut par la commune ; « Les cocher » prend ses destinataires.
- **En faire une variable ?** : une valeur écrite en toutes lettres (« Chartres », « Madame la
  Directrice », une valeur du tableur…) dans un document rempli pour un établissement ou publiposté
  est repérée, et devient le champ d'un clic. C'est l'étape b de la réunion de Courriers et de
  Rédiger ; Courriers ne perd rien.

## 0.50.0 — les champs de Courriers dans Rédiger (14 décembre 2026)

- **Rédiger** : tapez **/** (ou **Champ** dans le ruban) pour insérer un champ de Courriers : formule
  d'appel, établissement, commune, « de + commune », adresse postale, fonction, UAI… Le même menu,
  avec ses suggestions, et les mêmes étiquettes. **Remplir pour…** choisit dans l'annuaire l'école,
  l'établissement ou la mairie à qui l'on écrit : chaque champ prend sa valeur à l'écran, dans le
  Word et dans le PDF, pour toute l'équipe. C'est l'étape a de la réunion de Courriers et de
  Rédiger ; Courriers ne perd rien.

## 0.49.0 — des couches superposées dans les courbes (14 décembre 2026)

- **Carte scolaire, Courbes en plein écran** : on superpose maintenant **plusieurs mesures** (jusqu'à
  six : élèves, classes, élèves par classe, maternelle, CP…) sur **jusqu'à dix territoires**, et
  **plusieurs contextes** à la fois (naissances, logements autorisés, logements commencés). La couleur
  dit le territoire, le dessin du trait dit la mesure. **Deux axes** : à gauche l'unité de la première
  mesure, à droite les autres ; **Base 100** ramène tout sur un seul axe. **La légende se clique** :
  un territoire, une mesure ou un contexte se masque ou s'affiche, et le survol le met en avant. La
  bulle range les valeurs par territoire ; le tableau donne toutes les couches. Vos anciens choix
  sont repris. Rien à faire dans Grist.

## 0.48.0 — le papier à en-tête dans les courriers (11 décembre 2026)

- **Courriers** : la lettre prend le papier à en-tête de la division, comme les documents de
  « Rédiger » : bloc-marque, mention et nom du service aux proportions de la charte, bloc « Affaire
  suivie par » (vous par défaut ; un clic pour choisir d'autres agents ou retoucher le texte) et date
  en lettres. L'adresse du destinataire se place sous la date, à côté du bloc « suivi par », pour la
  fenêtre de l'enveloppe. Le fichier Word produit (une lettre par page) porte exactement le même
  en-tête, logo compris. Tant que le papier à en-tête n'a pas de bloc-marque, l'ancien en-tête en
  texte reste en place. Rien à faire dans Grist.

## 0.47.1 — import des civilités : prénom et nom (11 décembre 2026)

- **Annuaire, Importer des civilités** : un fichier qui sépare les colonnes PRENOM et NOM est enfin bien
  lu. Avant, la colonne des prénoms était prise pour celle des noms : seul le prénom s'affichait. Le nom
  complet est maintenant « Prénom NOM ». Pour corriger un import déjà fait, réimporter le fichier en
  cochant « Remplacer aussi les informations déjà connues ».

## 0.47.0 — versions et fichiers liés (11 décembre 2026)

- **Versions précédentes** : une pièce jointe mise à jour garde ses versions d'avant (« 2 versions
  précédentes » sous son nom) ; chacune se télécharge ou se rétablit. Rien à ajouter dans Grist : les
  versions suivent la version courante dans la même cellule.
- **Logiciel pour Windows** (0.10.0) : **Lier un fichier du poste** joint un fichier de votre ordinateur
  et envoie de lui-même chaque enregistrement, tant que le logiciel tourne (même rangé près de
  l'horloge). Si la pièce a été remplacée dans l'outil entre-temps, les deux versions sont gardées, la
  synchronisation se met en pause et vous êtes prévenu. Nombre de versions gardées réglable (3 par
  défaut) dans Réglages du poste › Fichiers.

## 0.46.0 — des fichiers plus simples (11 décembre 2026)

- **Documents et liens** : on peut déposer **un dossier entier** depuis l'Explorateur (sous-dossiers
  compris, fichiers cachés et de verrou écartés) ; l'outil dit combien de fichiers il a trouvés et
  demande avant de tout joindre.
- **Imprimer** une pièce jointe PDF ou image : l'aperçu avant impression s'ouvre directement, sans
  passer par les Téléchargements.
- **Logiciel pour Windows** (0.9.0) : **Modifier dans Word** (ou Excel, PowerPoint) une pièce jointe,
  puis **Envoyer la version modifiée** ; rien n'est écrasé sans le demander si quelqu'un l'a remplacée
  entre-temps. Le glisser-déposer depuis l'Explorateur fonctionne aussi dans le logiciel (pièces
  jointes, messagerie, imports).

## 0.45.1 — l'à-plat s'efface au zoom (11 décembre 2026)

- **Carte** : quand un même territoire (intercommunalité, circonscription, secteur, TER…) occupe au moins
  90 % de la vue, son à-plat de couleur s'efface ; les contours, le survol et la sélection restent.

## 0.45.0 — les données de l'académie (10 décembre 2026)

- **Carte, circonscriptions** : les contours officiels publiés par la DRANE Centre-Val de Loire
  (data.gouv.fr) tracent les limites et rattachent les communes sans école publique, qui restaient
  grises. Les villes partagées entre deux circonscriptions le restent, d'après leurs écoles.
- **Carte, deux nouvelles couches** : **Territoires éducatifs ruraux** (DRANE) et **Intercommunalités**
  (geo.api.gouv.fr).
- **Annuaire** : chaque fiche donne son **PIAL** (par l'établissement qui le pilote, avec un lien) et
  son **intercommunalité** ; la recherche trouve les écoles d'un PIAL (« pial » et le nom du collège)
  et les communes d'une intercommunalité.
- Ces fichiers sont relus au plus une fois par mois et gardés sur le poste ; sans réponse de
  data.gouv.fr, la carte fait comme avant.

## 0.44.2 — rechercher partout, vraiment (10 décembre 2026)

- **Rechercher partout** trouve aussi les **personnes de l'annuaire** (directeurs, directrices, maires,
  par leur nom), la note de l'équipe sur une fiche, la **description** des dossiers, leurs **pièces
  jointes** (nom et début du texte) et leurs **liens**, le **registre du courrier départ** et les
  **modèles de courrier**. Toujours selon les droits habituels.
- **Carte** : plus de rectangle noir autour d'une commune cliquée ; au clavier, c'est le contour de la
  commune qui se renforce.

## 0.44.1 — la carte en plus grand (10 décembre 2026)

- **Carte** : le menu de gauche se rabat (bouton en haut à droite de la carte), et un **plein écran**
  fait flotter le menu par-dessus la carte, déplaçable par sa poignée ; Échap pour revenir. Les
  bascules glissent en douceur (sauf si le poste demande moins d'animations).
- **Survol à fort zoom** : très près, la zone survolée n'assombrit plus toute la vue ; seul son
  contour se renforce, avec un bref éclat au passage d'une zone à l'autre.

## 0.44.0 — rogner un PDF, redresser un scan (10 décembre 2026)

- **Rogner un PDF** (boîte à outils, outils PDF) : un cadre posé sur l'aperçu de la page, dont on
  tire les coins ou que l'on déplace (souris ou flèches du clavier), pour toutes les pages ou page
  par page ; **Retirer les marges blanches** le trouve tout seul. Rien n'est redessiné : le texte
  reste sélectionnable, la qualité intacte, les pages pivotées sont respectées. La partie retirée
  n'est que cachée : l'outil renvoie vers « Masquer des données » pour effacer.
- **Redresser des photos ou un scan** (ancien « Photos en PDF ») : l'outil prend aussi un PDF ;
  chaque page (scan de travers, photo déjà mise en PDF) se redresse comme une photo, coins
  proposés, perspective corrigée, papier blanchi, à 300 points par pouce.
- **Netteté renforcée** : une case qui durcit l'accentuation (voisinage plus large, effet doublé)
  pour une photo un peu floue ou un scan baveux.

## 0.43.0 — naissances et logements neufs superposés aux courbes (9 décembre 2026)

- **Logements neufs** : les logements autorisés et commencés de chaque commune depuis 2002 (Sitadel,
  SDES), lus sur la plateforme ouverte DiDo une fois par mois, gardés sur le poste ; « Actualiser » et
  import du fichier DiDo en secours dans « Méthode et paramètres ».
- **Superposer** (courbes plein écran) : les naissances (décalées de 3 ans pour les écoles, de 11 ans
  pour les collèges), les logements autorisés ou commencés des mêmes communes, en pointillés fins sur
  chaque courbe. Lecture en base 100, la courbe de contexte partant du même point que celle des élèves ;
  vrais nombres dans la bulle et le tableau. Collèges : communes du secteur, à leur part.

## 0.42.0 — le zoom des courbes, l'extraction ONDE (9 décembre 2026)

- **Zoomer sur des années** : sous l'axe de chaque courbe (projections, détail d'une école, collèges,
  courbes en plein écran), deux ronds à faire glisser donnent la première et la dernière rentrée
  affichées ; l'échelle s'ajuste aux années visibles. La rentrée suivante est écrite juste au-delà,
  pour élargir d'un clic ; **Tout afficher** remet tout. Clavier : flèches, Page préc./suiv., Début, Fin.
  Le zoom est retenu sur le poste ; fiches PDF et présentation le reprennent.
- **Importer des prévisions** lit l'**extraction d'ONDE** (.csv) telle quelle : niveaux hors ULIS,
  ULIS, dispositifs et total ; rentrée déduite de la période de traitement ; validations directeur,
  IEN et DASEN comptées ; écoles sans saisie écartées ; élèves de maternelle sur la ligne ULIS signalés.
- Sur un téléphone, la courbe des projections prend la largeur de l'écran.

## 0.41.1 — les 6e d'après Secto (9 décembre 2026)

- **Importer Secto** (onglet Collèges) : un ou plusieurs classeurs Secto (bassin, ou départemental
  avec sa feuille CM2) ; les élèves de CM2 affectés à chaque collège donnent les **6e de la rentrée
  suivante** (× le taux d'arrivée du collège). Libellés rapprochés des collèges publiés, à corriger
  au besoin. Seuls les nombres par collège sont enregistrés.
- Le détail d'un collège dit quand ses 6e viennent de Secto.
- À faire dans Grist : **Mettre à jour le document** crée la table `AffectationsSecto`.

## 0.41.0 — les naissances par commune (9 décembre 2026)

- La **PS** et la **TPS** projetées suivent les **naissances domiciliées de la commune** de l'école
  (trois et deux ans plus tôt), tempérées par le département pour une petite commune. Faute de
  naissances connues, la tendance de l'école prend le relais.
- Les naissances sont lues par le navigateur auprès de l'**Insee** (API Melodi, ouverte), une fois par
  mois ; **Actualiser** et **Importer un fichier de l'Insee** (si le site n'est pas joignable) dans
  « Méthode et paramètres ». La justesse du calcul est rejouée avec les naissances.
- Le détail d'une école montre le rapport des naissances appliqué à sa PS.
- À faire dans Grist : **Mettre à jour le document** crée la table `Naissances` (pour l'import).

## 0.40.0 — la liste des mesures et les scénarios (9 décembre 2026)

- **Liste des mesures** (onglet Projections) : les mesures simulées comme un document de séance
  (CTSD, CDEN), par circonscription : classes et élèves par classe avant → après, seuil,
  fragilité, prévision, structure après la mesure ; bilan en tête. Écoles à un seuil sans mesure
  « pour mémoire » à la demande. **Excel**, **Copier** ou **PDF**.
- **Scénarios** partagés par l'équipe : enregistrer ses mesures sous un nom, charger celles d'un
  collègue, mettre à jour, **comparer** jusqu'à trois scénarios et ses mesures côte à côte (bilan,
  puis les écoles où ils diffèrent). Recalculés sur la projection du jour.
- À faire dans Grist : **Mettre à jour le document** (Paramètres) crée la table
  `ScenariosCarteScolaire`.

## 0.39.0 — des mesures plus justes (9 décembre 2026)

- **Écoles fragiles** dans les projections : REP+, REP, rural éloigné, rural, territoire éducatif
  rural, IPS faible. Le constat fait foi ; à défaut, l'IPS et les TER viennent des données
  publiées. Étiquette sous le nom de l'école, filtre **Afficher seulement les écoles fragiles**.
  - Une **tolérance** par critère, en élèves par classe, abaisse les seuils de l'école
    (additionnée, plafonnée ; l'ouverture aussi si on le choisit). Réglable dans les réglages.
- **Structure des classes** : pour chaque école, la répartition réaliste des élèves en classes de
  niveaux voisins (3 niveaux au plus sauf classe unique, 28 élèves ou 25 en cours triple,
  dédoublement de la GS, du CP et du CE1 en éducation prioritaire), dans le détail de l'école avec
  une classe de moins et une de plus.
  - **Fermeture à revoir** quand aucune répartition en une classe de moins ne tient ;
    **Ouverture (structure)** quand les classes actuelles ne suffisent pas. « Suivre les seuils »
    en tient compte.
- **Marge propre à chaque école** : la justesse est rejouée sur cinq rentrées ; la fourchette d'une
  école part de ses propres écarts, tempérés par l'écart habituel d'une école de sa taille quand
  elle a peu de rentrées vérifiées. Le détail d'une école donne ses écarts année par année et
  signale une projection qui se trompe toujours dans le même sens.
- **Bandeau des classes** collé au bas de l'onglet Projections : le total des classes (≈ postes
  devant élèves), l'écart, le solde des mesures et les élèves par classe, en direct.

## 0.38.1 — présenter la carte scolaire (9 décembre 2026)

- Bouton **Présenter** dans la carte scolaire : les vues clés en grand, une à la fois (titre,
  chiffres clés, élèves dans le temps, classes du premier degré, circonscriptions, écoles à un
  seuil, collèges), au clavier, à la souris ou du doigt, en plein écran si on le souhaite.
- **Emporter pour présenter** : un fichier HTML autonome, identique à l'écran (polices Marianne et
  courbes comprises), qui s'ouvre hors ligne dans n'importe quel navigateur, avec la mention de
  diffusion.

## 0.38.0 — les fiches en PDF (9 décembre 2026)

- Bouton **Fiches** dans la carte scolaire : la fiche du **département**, d'une
  **circonscription** ou d'une **école**, prévisualisée puis téléchargée en **PDF** (vrai texte,
  courbes en images nettes, page A4, toujours en clair).
  - Chiffres clés, courbe depuis 2009 prolongée par la projection, détail par circonscription,
    par école ou par niveau ; prévision du directeur et seuils pour une école ; collèges pour le
    département.
  - **Fiche PDF** dans le détail d'une école (onglet Projections).
- **Mention de diffusion** réglable (réglages de la page), en tête des fiches.
- Export PDF des documents et des procédures : le texte en Marianne (en-têtes, titres) sortait
  invisible dans le PDF ; il s'affiche désormais.

## 0.37.0 — l'évolution des écoles sur la carte (9 décembre 2026)

- Bloc **Évolution des écoles** dans la carte : les **élèves** (en pourcentage) ou les **élèves
  par classe** (en écart), sur trois rentrées.
  - **Dégradé par commune** (écoles additionnées, fermées comprises), avec un **lissage** facultatif
    par les communes voisines ; couleurs divergentes, du bleu (hausse) à l'orangé (baisse).
  - **Triangles par école**, orientés et dimensionnés selon l'évolution.
  - Légende sur la carte ; chiffres au survol d'une commune ou d'une école.

## 0.36.1 — les collèges (9 décembre 2026)

- Onglet **Collèges** dans la carte scolaire : les collèges depuis 2019 (effectifs publiés par
  niveau, SEGPA et ULIS comprises) et leur projection jusqu'à la rentrée choisie.
  - **6e** d'après les CM2 des communes du secteur (connus ou projetés école par école), pondérés
    par les secteurs importés et le taux d'arrivée observé du collège ; 5e à 3e par glissement.
  - Chiffres clés, courbe, justesse vérifiée sur la dernière rentrée publiée.
  - Détail d'un collège : niveaux, courbe, **d'où viennent les 6e** (par commune), taux appliqués.
- Courbes en plein écran : **Établissements : Écoles ou Collèges** (élèves, 6e à 3e, SEGPA, ULIS ;
  l'ensemble, des communes ou des collèges).

## 0.36.0 — les courbes en plein écran (9 décembre 2026)

- Bouton **Courbes** (et **Plein écran** sur la courbe de la page) : les courbes de la carte
  scolaire sur tout l'écran, pour les écoles de la page (filtres compris).
  - **Mesure** : élèves, classes, élèves par classe, maternelle, élémentaire, CP à CM2, ULIS.
  - **Comparer** l'ensemble, ou jusqu'à six circonscriptions, communes ou écoles (recherche par
    nom, commune ou UAI) ; couleurs dans un ordre fixe, vérifiées pour les daltonismes.
  - **Projection** et **Fourchette** jusqu'à la rentrée projetée, mesures simulées comprises ;
    **Base 100** pour comparer des évolutions ; période depuis 2009, 10 ou 5 ans.
  - Bulle de lecture au survol (ou aux flèches du clavier), étiquettes en bout de courbe, légende,
    **Voir le tableau** ; les courbes glissent d'une mesure à l'autre.

## 0.35.4 — courbes, justesse, écoles fermées, fenêtres sur téléphone (9 décembre 2026)

- **Courbes des projections** : celle des élèves de l'ensemble dans l'onglet Projections, et celle
  d'une école dans son détail ; le passé en trait plein, la projection en pointillés, la fourchette
  en bande claire. Les classes du premier degré utilisent la même courbe.
- **Justesse du calcul** au lieu de « Fiabilité passée » : « ± N élèves par école » et l'écart sur
  le total, dits en clair, avec « Comment c'est vérifié ? » (le calcul rejoué sur la dernière
  rentrée connue, comparé au constat ; pas aux prévisions des directeurs).
- **Écoles fermées et ouvertes** comptées école par école (première rentrée sans l'école, première
  avec), avec leur nom, leur commune et leur nature (jeu des établissements fermés du ministère),
  et les **regroupements** et scissions repérés ; liste par **Voir lesquelles**.
- Les totaux d'une rentrée passée et les courbes comptent les écoles **fermées depuis** : le passé
  n'est plus sous-estimé (les évolutions sur la période en sont corrigées).
- **Fenêtres et panneaux sur téléphone** : la page derrière ne défile plus ; c'est la fenêtre qui
  défile, jusqu'en bas.

## 0.35.3 — les classes du premier degré (9 décembre 2026)

- Nouveau bloc **Classes du premier degré** dans la carte scolaire : les classes de maternelle et
  d'élémentaire (sans les dispositifs ULIS ou UEMA), l'ordre de grandeur des postes d'enseignant
  devant élèves, donc de l'enveloppe nécessaire, pour le département ou l'ensemble filtré.
  - À la rentrée de référence avec son évolution, à la dernière rentrée connue, et projetée, avec
    les élèves par classe qui en résultent ; courbe depuis 2009 prolongée en pointillés.
  - **Mesures simulées** : boutons − et + dans la colonne Classes des projections et dans le détail
    d'une école ; tout se recalcule en direct (classes, élèves par classe, seuils, total).
  - **Ajustement global** par un curseur (classes non affectées), **Suivre les seuils** (une
    ouverture ou une fermeture pour chaque école au-delà d'un seuil), **Tout annuler**.
  - Les mesures sont retenues sur le poste et gardées par les photos (**Reprendre ses mesures**).
- Chiffre clé **Classes** : les classes ordinaires, les regroupements ULIS à part.
- Onglet Projections : boutons d'outils regroupés, filtres **Afficher seulement** (écoles à un
  seuil, mesures simulées, écarts avec les prévisions) à combiner.

## 0.35.2 — les prévisions des directeurs et les photos (8 décembre 2026)

- **Importer des prévisions** (onglet Projections) : le tableau Excel des prévisions des
  directeurs, quel que soit son format. Colonnes reconnues par leur intitulé, même libre (« Prév.
  CP 2027 », « Nombre de classes »), colonnes de prévision préférées à celles du constat, écoles
  reconnues par leur UAI ou leur nom et leur commune, toutes les feuilles lues, rentrée détectée ;
  aperçu avant enregistrement, remplacement école par école.
- Colonne **Prévision** dans les projections, avec l'écart de la projection et la mise en avant des
  **écarts notables** (seuil réglable en élèves et en pourcentage) ; interrupteur **Seulement les
  écarts avec les prévisions** ; prévisions rappelées dans le détail d'une école.
- Bandeau **Prévisions face au constat** : quand une rentrée prévue est connue, l'écart moyen des
  prévisions et de la projection, et le détail école par école.
- **Photos** : figer la projection de toutes les écoles pour une rentrée, la nommer, et comparer
  le calcul du jour à une photo (colonne **Photo**) ; photos communes à l'équipe.
- Dans Grist : tables **Previsions** et **PhotosCarteScolaire** (« Mettre à jour le document » au
  premier lancement).

## 0.35.1 — les seuils et les RPI (8 décembre 2026)

- **Seuils d'ouverture et de fermeture** dans les réglages de la carte scolaire (icône à curseurs),
  en élèves par classe : maternelle, élémentaire, primaire, et des seuils facultatifs pour les
  écoles REP et REP+ ; une **marge de vigilance** pour les écoles proches d'un seuil.
- Projections : colonne **Seuil** (ouverture, fermeture, ou « à 3 élèves » d'un seuil), chiffre clé
  **À un seuil**, filtre **Seulement les écoles à un seuil**, lien **Saisir les seuils** tant qu'il
  n'y en a pas.
- La **simulation** d'une classe de plus ou de moins redit la situation face aux seuils.
- **RPI comme un tout** : les écoles d'un RPI additionnées sur une ligne, jugées ensemble face aux
  seuils, avec le détail de leurs niveaux et la liste de leurs écoles.
- Onglet RPI : élèves par classe calculés sur les classes ordinaires (les regroupements ULIS à
  part, dans le tableau comme dans la copie).

## 0.35.0 — les projections (8 décembre 2026)

- Nouvel onglet **Projections** dans la carte scolaire : les écoles filtrées, projetées jusqu'à
  l'une des trois rentrées suivantes.
  - **Glissement des cohortes** avec des taux de passage propres à chaque école, lissés sur ses
    trois derniers passages ; le taux du département quand l'école a moins de 10 élèves au départ.
  - **CP** formé des grandes sections de l'école et de celles des maternelles qui l'alimentent
    (colonne « ALIMENTE » du constat) ; **TPS et PS** prolongés par la tendance de la maternelle.
  - **Fiabilité passée** : chaque rentrée déjà connue est projetée à partir de la précédente et
    comparée au réel (erreur moyenne par école, biais).
  - **Fourchette** autour de chaque projection, ou **correction du biais passé**, au choix ; ces
    choix sont retenus avec la vue.
  - **Détail d'une école** : niveau par niveau, simulation d'une classe de plus ou de moins,
    camembert de l'origine des futurs CP, taux appliqués et leur provenance.
  - Tiroir **Méthode et paramètres** : le calcul expliqué, les taux du département, le contrôle a
    posteriori.
- **Élèves par classe** : les classes comptées sont désormais les classes ordinaires, sans les
  regroupements ULIS (que le ministère et le constat comptent comme des classes). Les moyennes
  augmentent un peu (environ +0,3 élève par classe pour le département).
- Aide : section « Les projections » de la carte scolaire ; deux captures.

## 0.34.0 — la carte scolaire (8 décembre 2026)

- Nouvelle tuile **Carte scolaire** : les écoles d'Eure-et-Loir de la rentrée 2009 à aujourd'hui.
  - **Rentrée de référence** (par défaut la dernière publiée ; une rentrée connue par le seul
    constat est dite « partielle ») et **période** de comparaison : 1, 3, 5, 10, 15 ans ou tout.
  - **Filtres cumulables** : recherche, circonscription, secteur de collège, publiques ou privées,
    maternelles, élémentaires ou primaires, REP+, REP ou hors éducation prioritaire, rurales, TER,
    RPI, classe unique, en hausse, en baisse ou stables, avec ou sans les écoles fermées.
  - **Chiffres clés** (élèves, classes, élèves par classe, écoles, avec leur écart),
    **statistiques** (hausses et baisses, part en éducation prioritaire et en milieu rural, classes
    uniques, IPS le plus bas et le plus haut) et **courbe** de l'ensemble.
  - Onglet **Écoles** : tableau trié d'un clic sur un en-tête, histoire de chaque école d'un clic
    sur son nom. Onglet **RPI** : une ligne par RPI, effectifs additionnés du constat (enquête CUE).
    **Copier le tableau** pour un tableur.
  - **Réglages** communs à l'équipe (icône à curseurs) : taille minimale d'une école classée.
  - La vue (rentrée, période, filtres, tri, onglet) est retenue sur le poste.
- Aide : nouvel article « La carte scolaire » ; nouvelle capture.

## 0.33.0 — carte scolaire, premier temps : les écoles dans le temps (8 décembre 2026)

- **Effectifs depuis 2009** : l'outil lit les effectifs publiés par la DEPP (data.education.gouv.fr,
  « Effectifs d'élèves par niveau et nombre de classes par école »), de la rentrée 2009 à la
  dernière publiée, pour toutes les écoles d'Eure-et-Loir, publiques et privées ; une copie est
  gardée sur le poste et relue chaque semaine. Les constats importés s'y ajoutent et font foi pour
  leur rentrée.
- **Fiche d'une école** : l'évolution en pourcentage et en élèves, sur 1 an ou sur 3 ans ; le rang
  parmi les 10 plus fortes hausses ou baisses du département (écoles d'au moins 30 élèves) ;
  **Voir dans le temps** : courbe des élèves, des classes ou des élèves par classe (avec la moyenne
  du département), et tableau rentrée par rentrée. Une école sans constat montre ses derniers
  chiffres publiés.
- **Liste de l'annuaire** : marques **rep**, **rep+**, **ter**, **r**, **RPI** et **classe
  unique** ; **Trier par** nom, nombre d'élèves, élèves par classe ou évolution sur 3 ans, en ordre
  croissant ou décroissant, la valeur affichée sur chaque ligne.
- Aide : « L'annuaire » (tri, marques, l'école dans le temps, sources) ; nouvelle capture.

## 0.32.0 — outils PDF et images : qualité, rotation, texte automatique (8 décembre 2026)

- **Photos en PDF**, plus lisible que la photo : la finesse de la photo est gardée (de 200 à 300
  points par pouce, au lieu de 200 d'office), la photo est réduite proprement avant d'être remise à
  plat (plus de lettres crénelées), et le rendu par défaut devient **Couleur fidèle** : éclairage
  égalisé (papier blanc, ombres et teinte de la lampe effacées), encre renforcée, légère
  accentuation, couleurs gardées. JPEG à 88 % (80 % avant), PNG pour le noir et blanc.
  **Pivoter à gauche / à droite** et **Toute la photo** (sans recadrage).
- **Assembler** : vignette de chaque image, rotation d'un quart de tour par fichier, sans perte ;
  images converties à 90 %.
- **Pivoter et réorganiser les pages** (nouveau nom) : **Tout pivoter à gauche / à droite**.
- **Texte automatique** : tout PDF produit par la boîte à outils dont des pages n'ont pas de texte
  le reçoit en arrière-plan, sous ses images d'origine (rien n'est recompressé) ; une page lue
  couchée ou à l'envers, avec assurance, est remise à l'endroit. Téléchargement possible sans attendre.
- **Pièces jointes et registre** : un scan d'un poids raisonnable garde ses images d'origine et
  reçoit seulement son texte (les scans lourds sont toujours allégés) ; les PDF joints sans texte
  sont relus d'eux-mêmes, en arrière-plan, à l'ouverture du dossier.
- Aide : « Boîte à outils » et « Les documents numérisés » mis à jour.

## 0.31.2 — retouches d'affichage (8 décembre 2026)

- Plus de numéros « 1. », « 2. », « 3. » ajoutés d'office par le DSFR sur les listes mises en forme
  par l'outil (étapes des Courriers, circuits, vignettes…).
- Interrupteurs : le bouton rond reste sur son rail partout (Courriers, réglages des notifications,
  correcteur, boîte à outils) ; les titres des notifications alignés à gauche avec leur icône.
- Mon profil : le jour et le mois de l'anniversaire ne débordent plus sur le numéro de poste.
- Courriers : le bouton « Écrire le courrier » n'est plus caché par le bouton de la messagerie.
- Feuille de route : la mention « nouveau » du pied de page s'efface après trois secondes passées
  sur la page (un passage éclair ne compte pas).

## 0.31.1 — la frise monte vers l'avenir (8 décembre 2026)

- Feuille de route dans l'autre sens : ce qui vient en haut (les étapes les plus lointaines tout en
  haut, sous « Et ensuite ? »), puis « Vous êtes ici », puis le passé du plus récent au plus ancien.

## 0.31.0 — la feuille de route (8 décembre 2026)

- **Feuille de route** (lien en bas de chaque page, signalé « nouveau » tant qu'une version n'y a pas
  été vue ; aussi dans Rechercher partout) : une frise verticale. Le passé, lu dans ce journal des
  versions, en trait plein aux couleurs de l'accent : une pastille par grande étape, avec sa date,
  son lot, un résumé et ses versions à déplier ; **Vous êtes ici** ; puis l'avenir, en pointillés
  et en gris, avec une période indicative. Ce qui est paru depuis votre dernière visite porte la
  mention **Nouveau**.
- **Moi aussi** sur chaque étape à venir : le nombre de personnes qui l'attendent (leurs noms pour
  l'administrateur) ; elles sont prévenues quand l'étape est publiée.
- **Suggérer une fonctionnalité** : la fenêtre « Un avis, un souci ? », sur Idée, avec la **page
  concernée** (ou « Une nouvelle page ») et le **thème** (ou « Autre : … »), facultatifs.
- Administrateur : **Ajouter une étape** (titre, période, statut, thème, icône, résumé), ou la
  **coller** d'un bloc préparé « Étape : … / Période : … / Résumé : … » ; modifier, déplacer,
  supprimer ; **Ajouter à la feuille de route** depuis une idée de l'espace technicien (auteur
  crédité et prévenu) ; reprise des étapes prévues par la charte quand la liste est vide.
- Dans Grist : tables **FeuilleDeRoute** et **Soutiens**, colonnes **PageConcernee**, **Theme** et
  **Etape** dans Retours (« Mettre à jour le document » au premier lancement).
- Aide : nouvel article « La feuille de route » ; « Espace technicien » et « Premiers pas » mis à
  jour ; nouvelle capture.

## 0.30.1 — libellés du constat (8 décembre 2026)

- Territoire éducatif rural nommé : Toury (T), Authon-du-Perche (A), Brezolles (B).
- Dispositifs en toutes lettres : « 1 dispositif TPS », « 1 dispositif UEMA », « 1 regroupement
  ULIS » ; les élèves d'UEMA comptés à part, comme ceux d'ULIS.

## 0.30.0 — le constat des effectifs dans l'annuaire (8 décembre 2026)

- **Importer un constat** (administrateur, page Annuaire) : le fichier du constat de rentrée des
  écoles (« Constat PUBLIC … diffusion ») est lu sur le poste, ses colonnes reconnues par leur
  intitulé, la rentrée lue dans le titre, la feuille la plus complète choisie d'office ; aperçu
  (écoles, élèves, écoles retrouvées dans l'annuaire, liens entre écoles, colonnes absentes) avant
  tout enregistrement. Nouvelle table Grist **Constats** : une ligne par école et par rentrée ; une
  rentrée réimportée est remplacée d'un bloc, les autres restent.
- **Fiche d'une école** : partie **Effectifs** (élèves, classes, élèves par classe, écart avec la
  rentrée précédente ; élèves par niveau en barres ; maternelle, élémentaire, ULIS ; IPS, éducation
  prioritaire, milieu, TER, RPI) et **liens entre écoles** d'après la colonne « ALIMENTE (UAI) » :
  où vont ensuite ses élèves, d'où ils viennent (avec leurs grandes sections), en liens vers les
  fiches.
- Aide (Annuaire) : « Les effectifs des écoles », « Importer un constat des effectifs » ; nouvelle
  capture.

## 0.29.14 — la clé de secours dans les mots de passe (8 décembre 2026)

- La clé de secours de la messagerie se garde dans le **gestionnaire de mots de passe** (Apple Mots
  de passe sur iPhone, celui du navigateur ailleurs) : bouton **Enregistrer dans mes mots de
  passe** à sa création ; à la confirmation d'un poste, le champ de la clé se remplit par le
  gestionnaire (Face ID sur iPhone), et l'appareil propose de garder une clé saisie à la main.
  Boutons **Coller** et **Afficher**. Rien ne quitte l'appareil par ce chemin.
- Aide : « Sur iPhone : se reconnecter, et la messagerie » (Installer l'application) et « Dans vos
  mots de passe » (Messagerie).

## 0.29.13 — copie du poste : relais plus sûr (8 décembre 2026)

- Passage de la copie du poste aux données fraîches en un seul temps : aucun composant ne voit plus
  la fin de l'affichage provisoire avec les données de la copie. Sans cela, la messagerie pouvait
  préparer la clé du poste sur la copie et rester en « chargement ».
- La messagerie attend les données fraîches pour préparer la clé du poste et remettre les clés.
- Des réglages enregistrés pendant l'affichage de la copie (message du jour, dernière visite…)
  n'écrasent plus un réglage changé depuis sur un autre poste : seuls les changements sont reportés
  sur les réglages frais.

## 0.29.12 — ouverture immédiate (8 décembre 2026)

- **Copie des données sur le poste** : à l'ouverture comme après un redémarrage imprévu, l'outil
  affiche aussitôt les données de sa dernière ouverture, relit Grist pendant ce temps et passe aux
  données fraîches dès qu'elles arrivent (fine barre bleue en haut de l'écran). Une modification
  faite pendant cet instant attend les données fraîches, puis part. Au banc d'essai, avec un Grist
  ralenti : page affichée en 1 s au lieu de 8,5 s.
- Copie gardée dans la base du navigateur (IndexedDB), écrite d'un seul tenant (une coupure pendant
  l'écriture laisse la précédente intacte), au plus toutes les deux secondes et seulement quand les
  données changent ; ignorée après sept jours ou d'une version à l'autre ; effacée à la déconnexion.
- Aide : « Ce qui est gardé sur votre poste » (Qui voit quoi).
- Banc d'essai : `?lent=oui` simule un Grist lent (1,5 s par table).

## 0.29.11 — reprise après un redémarrage (7 décembre 2026)

- Quand Grist recrée le cadre du widget (reconnexion, document rechargé) ou que le navigateur
  recharge un onglet mis en veille, l'outil **reprend là où l'on en était**, sans rien dire : la
  même page, le même défilement, le texte du champ en cours et son curseur. Il le fait si l'outil
  tournait encore moins de 30 secondes plus tôt, ou s'il s'est arrêté pendant qu'on était sur un
  autre onglet (deux heures au plus). Tout reste dans l'onglet (sessionStorage), jamais un secret.
- Le **Diagnostic** liste les derniers redémarrages du poste, l'écart et la cause probable.
- L'outil ne se recharge toujours jamais de lui-même : seuls les boutons « Recharger » le font.

## 0.29.10 — marges à l'impression (7 décembre 2026)

- Impression des écrits : les marges sont celles du document, comme à l'écran, et l'en-tête de
  courrier occupe toute la largeur du texte. Le navigateur imprimait avec ses propres marges ; la
  page, plus étroite, prenait alors la mise en page « téléphone » (marges étroites). La page A4
  sans marge du navigateur est désormais posée par la page du document elle-même.
- Export PDF depuis un téléphone : mêmes marges que sur ordinateur.

## 0.29.9 — export PDF des écrits (7 décembre 2026)

- Bouton **PDF** sur les documents et les procédures : la feuille telle qu'à l'écran, page A4 par
  page A4, en un clic. Du vrai texte (sélectionnable, cherchable, sans reconnaissance de
  caractères), polices intégrées et réduites aux lettres utilisées (Marianne ; Liberation Sans à
  la place d'Arial, mêmes largeurs), images à 300 points par pouce à leur taille sur la page,
  icônes en dessin vectoriel, liens cliquables ; pas de ligne coupée ni de titre seul en bas de
  page. Structure PDF/A-2b : métadonnées XMP, profil sRVB (écrit par l'outil), identifiant,
  langue ; non passé par un validateur officiel (veraPDF).
- Impression et PDF : plus de pictogramme « lien externe » après les liens, ni de « cliquez pour
  choisir » ou de bloc-marque vide dans l'en-tête.

## 0.29.8 — icônes dans les écrits (7 décembre 2026)

- **Insérer une icône** dans un document ou une procédure : un catalogue d'environ 3 000 icônes, celles
  du DSFR et celles de Remix Icon 4.5.0 (licence Apache 2.0) qui n'y sont pas, avec une recherche en
  français ou en anglais, les familles, contour ou plein, et les dernières choisies en tête. Le
  catalogue ne se charge qu'à la première ouverture.
- L'icône prend la couleur et la taille du texte, garde son dessin dans le document (historique,
  impression), et devient une petite image dans Word.
- Catalogue fabriqué par `node outils/icones.mjs`.

## 0.29.7 — listes à plusieurs niveaux, impression des écrits (7 décembre 2026)

- **Listes mélangées** dans les documents et les procédures : sous « 1. Titre », une sous-liste à
  puces (taper « - » puis une espace au début de l'élément, ou le bouton Liste à puces) ; l'inverse
  avec « 1. ». Seule la sous-liste change de genre. Boutons **Descendre d'un niveau** et **Remonter
  d'un niveau** dans le ruban (Tab et Maj + Tab), aussi sur téléphone.
- Signes par niveau, identiques à l'écran, dans Word et à l'impression : 1. a. i. et – • ◦.
  Word : le premier numéro d'une sous-liste s'applique désormais à son niveau.
- **Impression** : seule la feuille s'imprime, page A4 par page A4, avec les marges du document en
  haut et en bas de chaque page ; plus de titre, de résumé, de date de modification, de bulle de
  messagerie ni de fond gris. Les soulignements du correcteur ne s'impriment pas.

## 0.29.6 — menu des paramètres en familles (6 décembre 2026)

- Le **menu des paramètres** est rangé en familles (La division, Écrire, Ranger et outiller,
  Réglages, Administration pour l'administrateur, Aide) et présenté en **vignettes**, quatre par
  ligne : il tient sur l'écran d'un téléphone (vingt-deux liens les uns sous les autres en
  dépassaient). Libellés raccourcis, nom complet au survol ; sur téléphone, le menu occupe la
  largeur de l'écran et passe au-dessus de la bulle de la messagerie. L'état de la mise à jour
  remonte sur la ligne du titre. Le Diagnostic a sa propre icône.
- **Installer comme application** en bas de chaque page, avec les autres liens du pied, désormais
  sur leur ligne ; sur téléphone, le pied laisse la place à la bulle de la messagerie.
- **Rechercher partout** trouve aussi les pages Installer comme application, Le correcteur,
  Modèles de dossiers, Étiquettes et Diagnostic technique (Gérer l'équipe et Espace technicien
  pour l'administrateur), et les gestes Visite guidée et Un avis, un souci ?, pour tout le monde.
- Aide mise à jour (Premiers pas, Installer l'application, Rechercher partout et les articles qui
  citent le menu).

## 0.29.5 — aperçus des liens de l'outil (5 décembre 2026)

- Dans la messagerie, un lien de l'outil collé dans un message (dossier, procédure ou document,
  fiche de l'annuaire, commune, page) s'affiche aussi sous la bulle comme un repère, avec son titre
  à jour ; trois au plus par message. Les adresses de sites extérieurs restent de simples liens :
  rien n'est lu chez eux.

## 0.29.4 — accessibilité (5 décembre 2026)

- Toutes les pages ont été contrôlées avec axe-core, en thème clair et en thème sombre (34 pages,
  référentiel RGAA 4.1) ; il ne relève plus aucune anomalie.
- **Contrastes** : les jalons passés, les filtres inactifs, les jours hors du mois du calendrier
  et les postes vacants de l'organigramme sont écrits dans un gris plus foncé ; la recherche
  partout est lisible en thème sombre.
- **Lecteurs d'écran** : le nom des boutons reprend le texte affiché (avatar, fiches de
  l'annuaire, bouton Discussion des procédures) ; les résultats de la recherche partout ne
  contiennent plus de bouton dans l'option.
- Une section **Accessibilité** dans l'aide (À propos) dit ce que l'on peut attendre de l'outil et
  comment signaler une page qui résiste.

## 0.29.3 — ouverture plus rapide (5 décembre 2026)

- Les pages lourdes ou rares se chargent à part, à leur première visite : carte (et sa
  bibliothèque de cartographie), procédures et documents (et leur éditeur), registre, congés,
  calendrier, indicateurs, pilotage, modèles, organigramme, correcteur, étiquettes, profil,
  installation, diagnostic, gestion de l'équipe, espace technicien. Le fichier principal passe de
  2,17 Mo à 1,15 Mo (de 655 à 351 Ko compressé) : l'outil s'ouvre environ deux fois plus vite sur
  une connexion lente.
- Le temps d'arriver, une page chargée à part affiche « Ouverture… » ; après une mise à jour en
  cours de visite, un bouton **Recharger** (aide : Un souci ?).
- Une bibliothèque de l'interface de Grist n'est plus embarquée en entier.

## 0.29.2 — correcteur et mise en forme dans la messagerie (5 décembre 2026)

- Le **correcteur** souligne les fautes dans la saisie de la messagerie (la langue seulement).
- **Mise en forme légère** : une barre apparaît quand on sélectionne des mots (gras, italique,
  barré, liste à puces), Ctrl B et Ctrl I ; à l'affichage, les messages la respectent. Les aperçus
  (liste des conversations, encadrés, recherche) restent en texte simple.

## 0.29.1 — le statut choisi par chacun (5 décembre 2026)

- **Mon statut** (clic sur son avatar, en haut à droite) : Disponible, En réunion, Concentration,
  En déplacement, Télétravail ou Absence, avec un mot facultatif et une fin (30 minutes, ce soir,
  prochain jour ouvré, fin de la semaine…). Il s'efface de lui-même à la fin choisie.
- Pastille de couleur sur l'avatar dans l'organigramme, la messagerie et les mentions ; le statut
  en toutes lettres dans la fiche de l'organigramme, l'en-tête d'une conversation à deux et
  Rechercher partout.
- Jamais de présence automatique : sans statut choisi, rien ne s'affiche.

À faire dans Grist : **Mettre à jour le document** (colonne Statut dans Agents).

## 0.29.0 — rechercher partout (5 décembre 2026)

Début du lot 19 (transverse).

- **Ctrl K** (ou la **loupe** de la barre du haut) ouvre, pour tout le monde, **Rechercher
  partout** : pages, dossiers, tâches et jalons, écrits, calendrier et congés, établissements et
  communes, collègues (Entrée ouvre une conversation), conversations, listes, outils, articles
  d'aide. Sans accents ni majuscules, résultats groupés, au clavier ; chacun ne trouve que ce qu'il
  peut voir ailleurs.
- Les commandes de la console de l'administrateur s'y ajoutent, en fin de liste.
- Aide : nouvel article « Rechercher partout » ; « Espace technicien » mis à jour.

## 0.28.4 — être prévenu d'un message (5 décembre 2026)

- **Encadré** à l'arrivée d'un message dans une conversation qui n'est pas ouverte : qui écrit, le
  début du message, mention signalée ; un clic ouvre la conversation, il s'efface seul après
  quelques secondes (le survol le retient).
- Le **nombre** du bouton de la messagerie rebondit à chaque arrivée.
- La **cloche** compte les messages non lus de la messagerie, avec une ligne en tête de sa liste
  (calculée sur le poste, rien n'est enregistré).
- **Mes réglages › Messagerie**, propre à chaque appareil : un **son** discret (désactivé par
  défaut) et les **notifications de l'ordinateur** quand l'outil est en arrière-plan. La permission
  se donne dans un onglet de l'outil (autorisation-notifications.html), le cadre de Grist ne
  pouvant pas la demander ; **Essayer** vérifie que le navigateur les laisse passer.

## 0.28.3 — sondages, événements et autocollants (5 décembre 2026)

Fin du lot 17 (repères et messagerie).

- **Sondages** dans la messagerie : une question (une réponse ou plusieurs), ou un **sondage de
  dates** (jours et créneaux) ; votes chiffrés, qui a voté quoi, clôture par l'auteur.
- **Planifier** : depuis un sondage de dates (le créneau en tête) ou depuis le bouton + ; l'événement
  du calendrier s'ouvre prérempli, membres invités, puis s'annonce dans la conversation.
- **Autocollants maison** (douze, dessinés pour l'outil dans les couleurs de l'État).
- Les fenêtres de dialogue passent au-dessus de la messagerie.

## 0.28.2 — mentions, tâches, épingles et recherche (5 décembre 2026)

- **@** propose les membres de la conversation, **#** les dossiers, établissements et communes ;
  choix au clavier ou à la souris, pastilles dans le message (un « # » y mène d'un clic). Le
  message qui vous mentionne est surligné ; un « @ » le signale dans la liste.
- **En faire une tâche** : un message devient la tâche d'un dossier (titre, responsable,
  échéance retouchables).
- **Épingler** : barre des messages épinglés en haut de la conversation, chez tous les membres.
- **Chercher** dans la conversation (la loupe du bandeau), sur le poste.
- La pastille d'envoi différé ne recouvre plus le haut de la conversation.
- Les petites fenêtres (« bulles ») ne reprennent plus le focus à chaque rafraîchissement de la
  page ; Échap les ferme sans fermer, en plus, la messagerie.

## 0.28.1 — en direct, et suivre (5 décembre 2026)

- **En direct, jusqu'à l'arrêt** (bouton + de la messagerie) : le repère partagé suit vos
  déplacements dans l'outil (fiche, dossier, vue de la carte…), réécrit et chiffré au plus une
  fois par seconde et demie. Un bandeau reste en haut de l'écran tant que le partage dure, avec
  qui vous suit et **Arrêter**. Sans nouvelles depuis deux minutes, le partage apparaît interrompu.
- **Suivre** : l'écran de votre collègue va là où vous en êtes, à chaque changement ; bandeau
  « Vous suivez … » et arrêt d'un clic. La personne suivie voit qui la suit.

## 0.28.0 — partager un endroit de l'outil dans la messagerie (5 décembre 2026)

Première étape du lot 17c (le tchat « intelligent »).

- Bouton **+** de la messagerie : **Où j'en suis** (la fiche, le dossier, l'écrit ou la vue de la
  carte que vous avez sous les yeux ; à défaut, la page) ou **Un élément de l'outil…** (recherche).
  Le texte en cours part avec, comme un mot.
- Le repère arrive en **carte « intelligente »** (bordure en dégradé animé bleu France, glycine et
  or, reflet, étincelles ; immobile si le poste demande moins d'animations) : un clic y mène. En
  plein écran ou sur téléphone, la fenêtre s'efface pour laisser voir.
- **Envoyer…** propose la messagerie (chiffrée) ou, comme avant, une notification.
- Une pastille (liste, contexte d'un dossier) se **glisse** jusqu'à la messagerie.
- Liens web et liens de l'outil (« #/… ») cliquables dans les messages.
- La messagerie passe au-dessus des panneaux latéraux (pour partager la fiche ouverte) ; Échap
  dans la messagerie ne ferme plus le panneau du dessous ; déplacement de la fenêtre plus fiable.

## 0.27.0 — la messagerie chiffrée (5 décembre 2026)

Deuxième étape du lot 17 : une messagerie entre collègues, **chiffrée de bout en bout**.

- Un **bouton rond** en bas à droite ouvre une fenêtre flottante, avec le nombre de messages non
  lus. Sur ordinateur, on la déplace par son bandeau et elle se range dans le coin le plus proche ;
  un bouton l'agrandit en plein écran. Sur téléphone, elle prend tout l'écran.
- Conversations à deux ou en **groupe** (avec un nom), réponses citées, **réactions**, message
  retiré, **Vu** sous le dernier message en tête-à-tête et, en groupe, la pastille de chaque
  lecteur sous le dernier message qu'il a lu.
- Le week-end, un jour férié ou hors de 7 h 30 – 17 h 30, une pastille **propose** (sans jamais
  l'imposer) d'envoyer le message au prochain jour ouvré à 8 h 30.
- Zone **Discussions des dossiers** : les fils des dossiers, tâches et jalons, lisibles et
  ouverts au même endroit, avec « Ouvrir le dossier » dans leur bandeau et au survol. Ceux-là ne
  sont pas chiffrés, et la fenêtre le dit.
- Chaque navigateur a sa **clé**, qui ne le quitte jamais : le premier poste est reconnu d'office,
  les suivants se confirment depuis un poste déjà reconnu (après comparaison d'une empreinte) ou
  avec la **clé de secours** (40 caractères, montrés une fois). Un poste retiré ne lit plus rien :
  les conversations changent de clé. Un nouveau poste confirmé est signalé sur les autres.
- **Message** sur la fiche d'une personne, dans l'organigramme.
- Aide : nouvel article « Messagerie » ; « Qui voit quoi », « Discussions » et « L'organigramme »
  mis à jour.

À faire dans Grist : **Mettre à jour le document** (cinq nouvelles tables : ClesPostes,
Conversations, Enveloppes, MessagesTchat, LecturesTchat).

## 0.26.2 — les listes comme destinataires (5 décembre 2026)

- Filtre **Une de mes listes** dans les Courriers (destinataires) et dans l'outil « Liste
  d'établissements » de la boîte à outils.
- « 1 école » au lieu de « 1 écoles » dans l'outil « Liste d'établissements ».

## 0.26.1 — le contexte des dossiers (5 décembre 2026)

- Rubrique **Contexte** sur la fiche d'un dossier : établissements, communes, vues de la carte,
  points, procédures, documents, autres dossiers, ajoutés par une recherche unique (ou repris de
  vos listes et des autres dossiers). Un clic y mène.
- **Contexte local** d'une tâche ou d'un jalon (la boussole à droite de la ligne), en pastilles
  sous l'intitulé.
- Depuis n'importe où (carte, fiche, écrit) : **Ranger › Contexte d'un dossier…**, avec le choix
  d'une tâche ou d'un jalon.
- Dans un dossier, ce qui a disparu reste lisible, en grisé. **Préparer l'édition suivante**
  reprend le contexte (ce qui a disparu est décoché d'office) et le contexte local suit sa tâche
  ou son jalon ; un **modèle** garde le contexte global de son dossier.

## 0.26.0 — repères, favoris et listes (5 décembre 2026)

- Première étape du lot 17 : les **repères**, ces pointeurs vers un endroit précis de l'outil (une
  fiche de l'annuaire, une commune, une vue de la carte, un point, un dossier, un écrit). Un clic y
  ramène, exactement au même endroit ; une vue de la carte retient centre, zoom, zones,
  catégories et sélection.
- Sur les fiches de l'annuaire, les dossiers, les écrits et dans la carte : l'**étoile** (favoris),
  **Ranger** (listes, et raccourci sur l'accueil) et **Envoyer** (à des collègues, par une
  notification qui y mène ; nouveau type de notification « Envois de collègues »).
- Page **Mes listes** : favoris, listes nommées, listes partagées avec l'équipe ; éléments
  réordonnés au glisser-déposer ou au clavier, annotés d'une note, exportés en Excel pour les
  établissements. Dans l'annuaire, un filtre par liste.
- Ce qui disparaît (école fermée, dossier supprimé) sort des listes sans bruit ; un lien vers une
  fiche qui n'est plus dans l'annuaire montre ce que l'outil en avait retenu, sans page d'erreur.
- Trois tables : Listes, Reperes, Placements (à installer depuis l'écran d'installation).

## 0.25.0 — les niveaux d'expérience (5 décembre 2026)

- Chaque geste dans l'outil rapporte, en silence, un peu d'expérience : un clic presque rien,
  une page un peu plus, une tâche terminée, un message, un coup de main, un dossier bouclé ou un
  publipostage davantage. Une même action répétée dans la journée rapporte de moins en moins.
- Un clic sur l'avatar montre le **niveau** et une barre sobre vers le suivant. Visible du seul
  agent, sans classement ; rangé avec ses réglages (il le suit d'un poste à l'autre).
- À chaque niveau, une **gerbe de particules** autour de l'avatar et une petite bulle « Niveau N »
  (un halo si le poste demande moins d'animations). Bouton **Tester les particules** dans le
  diagnostic technique, et une petite surprise cachée quelque part.
- Banc d'essai : paramètre `xp=…` pour partir d'une expérience donnée.

## 0.24.2 — les écrits sur téléphone (4 décembre 2026)

- **Ruban en une ligne** sur téléphone : annuler, rétablir, gras, italique, souligné, et trois
  menus qui se déplient (Texte, Paragraphe, Insérer), à grandes cases pour le doigt ; un toucher
  sur la feuille les referme. Le ruban complet occupait la moitié de l'écran.
- **L'en-tête de courrier garde ses proportions** quand la feuille est plus étroite qu'une page
  A4 (téléphone, fenêtre réduite) : il est réduit d'un bloc, au lieu de se recomposer en colonnes
  écrasées. Sur téléphone, la feuille a des marges étroites : le texte se lit sans zoomer.

## 0.24.1 — boîte à outils : annuaire (4 décembre 2026)

- **Liste d'établissements** : écoles, collèges, lycées ou mairies filtrés comme dans les courriers
  (circonscription, secteur de collège, bassin, statut, nature), en Excel avec les colonnes
  choisies, ou leurs adresses électroniques à copier pour le champ « Cci ».
- **Compléter un tableau par l'annuaire** : un tableau d'UAI (ou de noms et de communes, alors
  marqués « à vérifier ») complété par le nom officiel, la commune, le courriel, la
  circonscription, la direction… ; une colonne dit comment chaque ligne a été retrouvée.
- **Collège de secteur** : le collège, la circonscription, le bassin, les établissements et la
  mairie d'une commune ; les communes et les écoles d'un collège.

## 0.24.0 — boîte à outils : images, listes et fichiers (4 décembre 2026)

- Famille **Images** : réduire et convertir des images (plusieurs à la fois, quart de tour,
  JPEG, PNG ou WebP, archive ZIP ; photos de téléphone remises à l'endroit, métadonnées non
  recopiées) ; détourer une signature ou un tampon (fond transparent, encre bleue ou noire) ;
  masquer une zone d'image (aplat noir ou gros pixels).
- Famille **Listes et fichiers** : convertir un CSV en Excel et inversement (encodage UTF-8 ou
  ANSI reconnu, zéros en tête gardés) ; comparer deux listes ; retirer les doublons d'un tableau
  (lignes retirées listées à part) ; fusionner plusieurs tableaux en alignant les colonnes ;
  créer une archive ZIP ou ouvrir celle qu'on a reçue.
- Les tableaux Excel et CSV, et tout autre fichier pour l'archive, se déposent sur la barre de
  la boîte à outils.
- Le bouton « Télécharger » des résultats retrouve son libellé (il n'en montrait que l'icône).

## 0.23.0 — les widgets de l'accueil (4 décembre 2026)

- **Widgets** à droite du bandeau d'accueil et des tuiles (sur téléphone : une rangée sous le
  bandeau, qui défile du doigt et se replie). Par défaut, le combo **horloge et date du jour**.
- Réglages dans **Personnaliser l'accueil** : horloge numérique ou à aiguilles, avec ou sans
  secondes ; date longue ou courte, numéro de semaine ; l'une ou l'autre peut être retirée.
- Jusqu'à quatre **suppléments** : jours avant les prochaines vacances (zone B), temps avant le
  week-end (compté jusqu'à l'heure de sortie du vendredi) ou avant l'heure de sortie, compte à
  rebours vers une date choisie, petit calendrier du mois (fériés, vacances). Les réglages suivent
  l'agent d'un poste à l'autre.

## 0.22.2 — uniformiser n'importe quelle liste (4 décembre 2026)

- **Uniformiser une liste** (anciennement « Uniformiser des noms ») : en plus des noms de
  personnes, un mode **Autre chose** pour les communes, écoles ou adresses : initiale à chaque mot
  à la manière des noms de lieux (« Saint-Georges-sur-Eure »), capitales, minuscules, initiale à la
  ligne, ou sans changement. Doublons repérés malgré les accents et les majuscules, et comptés.

## 0.22.1 — boîte à outils : dates et délais, rédaction (4 décembre 2026)

- **Dates et délais** : compter les jours ouvrés entre deux dates (fériés nommés, jours en
  vacances de la zone B) ; calculer une échéance (jours, jours ouvrés, semaines, mois ; après ou
  avant ; report au jour ouvré expliqué ; fichier .ics) ; vacances des zones A, B et C et jours
  fériés d'une année scolaire, en .ics ; âge à une date et numéro de semaine.
- **Rédaction** : relire un texte collé avec le correcteur ; bloc d'adresse, formule d'appel et
  formule de politesse d'un établissement ou d'une mairie, d'après l'annuaire ; montants, nombres
  et dates en toutes lettres (orthographe traditionnelle ou rectifiée) ; sigles de l'Éducation
  nationale dans les deux sens ; liste de noms uniformisée, triée, sans doublons ; mots et
  caractères comptés, avec une limite.

## 0.22.0 — la boîte à outils : PDF et extraction (4 décembre 2026)

- **Boîte à outils** : des outils pour les fichiers de tous les jours, hors de tout dossier. Tout
  se fait sur le poste : aucun fichier n'est envoyé.
  - Sur grand écran, une **barre fine le long du bord droit** (une icône par famille, le nom au
    survol ou au clavier), qui décale la page au lieu de la recouvrir et se replie en onglet. Un
    clic ouvre un **panneau** par-dessus la page en cours. Un **fichier glissé sur la barre** ouvre
    les outils qui lui conviennent.
  - Sur un écran étroit, une **page** (#/outils), ouverte depuis le menu ou la nouvelle tuile de
    l'accueil ; chaque outil a son adresse.
- **Outils PDF** : rendre un PDF cherchable ; alléger (sans perte pour un PDF numérique, pages
  refaites à 150 ou 100 points par pouce pour un scan) ; assembler des PDF et des images, dans
  l'ordre voulu ; découper (pages choisies, une page par fichier, lots de N pages, en ZIP) ;
  réorganiser les pages sur leurs vignettes (déplacer, pivoter, retirer) ; **photos de documents
  en PDF** (coins de la feuille repérés, ajustables, page remise à plat, niveaux de gris ou noir et
  blanc) ; **masquer des données pour de bon** (pages masquées refaites en image : rien ne reste
  dessous) ; filigrane en diagonale et numérotation des pages.
- **Outils d'extraction** : tableau vers Excel, dates d'une note (liste à copier ou fichier .ics
  pour l'agenda), texte d'un scan ou d'une photo, relevé des adresses électroniques, téléphones et
  UAI d'un document (UAI nommés d'après l'annuaire, courriels prêts pour le champ « À »).
- Aide : nouvel article « Boîte à outils », tuile ajoutée à l'article de l'accueil.

## 0.21.8 — des tableaux numérisés bien mieux lus (4 décembre 2026)

- **Pages à l'envers ou couchées** : le copieur enregistre souvent une page dans le mauvais sens ;
  lue telle quelle, elle ne donnait que des signes sans suite. L'outil essaie désormais les quatre
  sens et garde le bon, puis corrige la légère inclinaison du scan. Le PDF rendu cherchable se lit
  droit.
- **Tableaux à filets** : les traits du tableau sont repérés sur l'image ; chaque case garde tout
  son contenu, sur plusieurs lignes au besoin, et les titres fusionnés restent d'un seul tenant.
  Sur un scan, chaque case est lue à part : les petits nombres imprimés sont bien mieux lus. Un
  cadre accolé au tableau (coordonnées de l'agent) est écarté.
- **Écriture manuscrite** : elle n'est pas lue par l'outil. Une case manuscrite, cochée ou tamponnée
  est laissée vide (et comptée) plutôt que remplie de signes au hasard.
- Copier pour Excel garde les cases sur plusieurs lignes.
- Un scan déjà joint (rendu cherchable par une version précédente) est relu comme un scan quand on
  en extrait un tableau : inutile de le joindre à nouveau.

## 0.21.7 — plus de curseur fantôme après un rechargement (4 décembre 2026)

- Quand l'outil se rechargeait avec un écrit ouvert (bannière de mise à jour, F5), la page
  partante n'avait pas le temps d'effacer sa présence : un curseur à votre propre nom restait
  figé, jusqu'à 45 secondes. La présence est désormais rattachée à l'onglet : la page rechargée
  reconnaît l'ancienne comme la sienne, l'ignore et l'efface. Les curseurs des collègues ne
  changent pas.

## 0.21.6 — un en-tête qui tient toujours dans la page (4 décembre 2026)

- Avec une mention, si le logo réglé est trop large pour la largeur du texte, **tout l'en-tête
  est réduit d'autant** (logo, mention, nom du service) : le nom du service ne passe plus sur
  trois lignes ni ne grossit au-delà de la place disponible. Les retours à la ligne saisis dans
  le nom du service sont seuls gardés.

## 0.21.5 — « Éducation nationale » (4 décembre 2026)

- **Éducation nationale** avec une capitale à « Éducation » et une minuscule à « nationale »,
  comme le veut la charte rédactionnelle de l'État pour une institution (et comme le correcteur le
  demandait déjà) : expéditeur par défaut des courriers, exemple de mention du bloc-marque,
  signification des sigles proposée par le correcteur (DSDEN, DASEN, IEN, CDEN, BOEN…).

## 0.21.4 — l'en-tête aux proportions de la charte graphique (4 décembre 2026)

- Le **nom du service** (« Division de la Prospective et des Moyens ») suit lui aussi la largeur
  du logo : 12 points pour un logo de 3,9 cm, comme dans le modèle de courrier de la charte
  graphique, le haut de ses capitales aligné sur celui de la mention. Même rendu dans Word.
- **Taille de la charte** : un bouton du papier à en-tête règle le logo à 3,9 cm, sa largeur
  dans la charte. La colonne de gauche de l'en-tête Word ne prend plus que la place du
  bloc-marque : l'écart avec le nom du service est celui du modèle.

## 0.21.3 — un bloc-marque aux proportions officielles (4 décembre 2026)

- La **mention à droite du bloc-marque** suit désormais la largeur du logo : écart, épaisseur et
  hauteur du filet, taille et interligne du texte (Marianne grasse) sont calculés d'après le
  bloc-marque officiel de la DSDEN. Le haut des capitales de la mention s'aligne sur celui
  d'« ACADÉMIE », sa dernière ligne sur celle d'« ORLÉANS-TOURS ». Même rendu dans Word.
- Apostrophes typographiques dans la mention (« d’Eure-et-Loir »).

## 0.21.2 — les fichiers partent bien vers Grist (4 décembre 2026)

- **Envoi des fichiers réparé** : sur grist.numerique.gouv.fr, tout dépôt de fichier échouait
  avec « Failed to fetch » (bloc-marque, images des écrits, pièces jointes des dossiers, documents
  numérisés, lettres du registre). Grist exige un en-tête particulier pour accepter un envoi
  depuis un widget ; il est désormais joint. Le banc d'essai, qui simule Grist, ne pouvait pas le
  montrer.
- En cas d'échec réseau, un message clair remplace « Failed to fetch ».

## 0.21.1 — le bloc-marque d'origine, en SVG (4 décembre 2026)

- **Images SVG** acceptées, dans les écrits comme pour le bloc-marque : l'outil les dessine une
  fois en très haute définition (2 400 pixels de large) et garde une image PNG, que Word et
  l'impression rendent sans difficulté.
- **Bloc-marque** : ses marges blanches sont rognées à l'import, pour qu'il s'aligne sur la marge
  de la page comme sur nos courriers.
- **Mention à droite du bloc-marque** (papier à en-tête) : « Direction des services
  départementaux de l'éducation nationale d'Eure-et-Loir », derrière un filet vertical, quand
  l'image ne la contient pas, ce qui est le cas du bloc-marque d'origine de l'académie. Reprise
  dans Word.

## 0.21.0 — mettre en page, images, en-tête de courrier (4 décembre 2026)

Pour les documents comme pour les procédures :

- **Mise en forme** : police (Arial ou Marianne), taille au point près, couleur du texte,
  alignements (dont justifié), interligne par paragraphe. Les mises en forme rapides « Titre » et
  « Sous-titre » restent en tête du ruban.
- **Mise en page** du document, partagée en direct : police, taille et interligne par défaut,
  marges (Normales, Étroites, Larges, ou au centimètre). La feuille est une vraie page A4.
- **Images** : insérer (bouton, coller, glisser), déplacer, redimensionner par les poignées,
  aligner ou faire couler le texte à côté, recadrer (proportions libres, carré, 4:3, 16:9,
  toujours réversible), texte de remplacement. Les images sont réduites à 2 000 pixels et rangées
  dans Grist (table ImagesEcrits, qui les garde en vie).
- **En-tête de courrier** en un clic : bloc-marque, nom du service, bloc « suivi par » et
  « Chartres, le … ». Tout se remplit seul et reste modifiable : un calendrier pour la date, la
  liste des agents pour le « suivi par » (bureau, noms, lignes directes « 11 91/93 », adresses
  fonctionnelles, adresse), une retouche libre si besoin.
- **Papier à en-tête** de la division, réglé une fois par l'administrateur : bloc-marque,
  service, adresse, ville, indicatif des lignes directes, et pour chaque bureau son intitulé, son
  téléphone et ses adresses fonctionnelles. Rien de tout cela n'est dans le code public.
- **Word** : tout est repris (styles du document, marges, mises en forme, images avec recadrage
  et habillage, en-tête en tableau sans bordure).
- Dans Grist : **Mettre à jour le document** (table ImagesEcrits). Les collègues dont l'outil
  était ouvert pendant la mise à jour doivent le recharger avant d'écrire dans un document.

## 0.20.3 — rédiger à plusieurs (4 décembre 2026)

- **Documents** : l'éditeur des procédures sert aussi aux écrits de tous les jours (comptes
  rendus, notes, ordres du jour), rédigés à plusieurs en direct, sans bureau ni validation.
  Tuile **Rédiger** sur l'accueil (à ranger comme les autres), entrée **Documents** dans le menu.
- **Points de départ** : page blanche, compte rendu de réunion, ordre du jour, note.
- **Word** : un document ou une procédure se télécharge en .docx, avec de vrais titres (volet de
  navigation de Word), de vraies listes (une liste numérotée repart à 1), les liens et l'encadré
  « À retenir ».
- Dans Grist : **Mettre à jour le document** (colonne Nature de Procedures ; les lignes existantes
  restent des procédures).

## 0.20.2 — la bibliothèque de procédures (4 décembre 2026)

Lot 16, fin : ce que fait la division, écrit une fois, à plusieurs, en direct.

- **Procédures** (menu Paramètres) : recherche dans les titres et les textes, sans souci des
  accents ; filtres par bureau et « à valider » ; sur chaque carte, qui l'écrit en ce moment.
- **Écrire à plusieurs en même temps** : chaque mot part au fur et à mesure, sans rien à
  enregistrer. Les curseurs des collègues s'affichent, de leur couleur, avec leur prénom. Deux
  personnes peuvent écrire dans le même paragraphe : rien n'est jamais écrasé. Quand cela
  arrive, le paragraphe s'entoure chez l'une comme chez l'autre, avec **En parler**, qui ouvre la
  discussion de la procédure en citant le paragraphe. Ctrl + Z ne défait que ses propres
  modifications ; hors ligne, on continue d'écrire, et tout part au retour du réseau.
- **Validation** : une procédure nouvelle est soumise au chef de bureau et au chef de division,
  prévenus à sa création. Le bouton **Procédure validée par la hiérarchie**, ouvert à toute
  l'équipe, constate l'accord : qui, quand, quelle version. Une modification ultérieure est
  signalée, et la version validée reste consultable.
- **Historique** : les séances de travail (qui, quand, à plusieurs le cas échéant) ; le texte à
  la fin de chacune, et **Revenir à ce texte**, sans rien perdre.
- Un plan de départ (à quoi elle sert, quand, qui fait quoi, étapes, textes de référence,
  contacts), un ruban simple (titres, listes numérotées, encadré « À retenir », liens), le
  correcteur, l'impression, et le retrait de la bibliothèque, réversible.
- **Sous le capot** : un journal des modifications (table EtapesProcedures), où l'emporte
  toujours la première arrivée sur une version donnée ; les suivantes sont recalées et renvoyées
  par leur auteur. Tous les postes appliquent la même règle aux mêmes lignes : tous voient le
  même texte. Les écritures de l'édition passent par un canal léger (colonne Direct de
  « Signal ») : les autres pages ne se relisent pas à chaque frappe.
- **Diagnostic** : nouvelle carte « Procédures à plusieurs ».
- Dans Grist : **Mettre à jour le document** (tables Procedures, EtapesProcedures,
  PresencesProcedures ; colonne Direct de Signal).

## 0.20.1 — les documents numérisés (4 décembre 2026)

Lot 16, suite : un scan devient un vrai document, sans quitter le poste.

- **À l'ajout d'un PDF** (dans un dossier, ou la version signée d'un courrier au registre) :
  un PDF numérisé est relu page par page et devient **cherchable** (le texte se sélectionne, se
  copie, se trouve avec Ctrl + F) ; il est aussi **allégé**, chaque page gardée à 200 points par
  pouce, sans perte visible (une note de deux pages : 602 Ko → 178 Ko). Un PDF déjà numérique
  n'est qu'allégé, s'il y gagne. La ligne du document dit ce qui a été fait ; en cas d'échec, le
  fichier part tel quel.
- **Rendre le texte cherchable** après coup, pour les PDF joints avant cette version.
- **Extraire un tableau** d'un PDF ou d'une image : les cellules rangées en colonnes, à copier
  pour Excel ou à télécharger en fichier Excel (les nombres y sont de vrais nombres).
- **Placer les dates du document en jalons** : une note de cadrage ou un calendrier de campagne
  donne ses dates, chacune avec un titre tiré de sa ligne ; les périodes, les dates limites et les
  dates sans année sont comprises. On coche, on retouche, on crée.
- Tout se fait **sur le poste** : Tesseract (reconnaissance de texte), pdf.js et pdf-lib sont
  publiés avec l'outil (dossier `ocr/` ; environ 7 Mo chargés à la première lecture).
- Dans Grist : **Mettre à jour le document** (colonnes Texte et Traitement de PiecesJointes).

## 0.20.0 — le registre du courrier départ (4 décembre 2026)

Lot 16, suite : un numéro pour chaque courrier, et le chemin du parapheur, visible de tous.

- **Registre du courrier départ** (menu Paramètres) : chaque courrier reçoit un numéro
  **DPM-2026-0042** (division, année, rang dans l'année). Le numéro est le rang de la ligne :
  deux enregistrements simultanés ne peuvent jamais recevoir le même, et un numéro n'est jamais
  réattribué (un courrier abandonné reste, « Annulé »).
- **Le circuit du parapheur** : en préparation, au visa du chef de division, au cabinet, signé,
  envoyé ; un courriel, signé par son auteur, part directement. Chacun fait avancer le circuit
  d'un bouton ; l'outil note qui et quand. En haut du registre, ce qui attend (au visa, au
  cabinet, signé à envoyer), d'un clic.
- **Dans le dossier** : une situation « En attente de signature » s'ouvre au visa et au dépôt au
  cabinet, et se lève au retour signé ; sans dossier, le chef de division est prévenu au moment
  du visa. La fiche du dossier liste ses courriers départ.
- **Papillon du parapheur** à imprimer (numéro, objet, destinataires, rédacteur et son poste,
  signataire, cases du visa et des observations) ; **version signée** jointe à la ligne du registre.
- **Signataires** : l'administrateur saisit les signataires habituels et leur bloc de signature
  (ces noms ne vivent que dans le document Grist) ; le bouton **Signataire** du ruban des
  courriers pose le bloc d'un clic.
- **Courriers** : « Enregistrer au registre » à l'étape d'envoi, avec l'objet, les destinataires
  et le signataire repris ; nouveau champ **«Référence»** (le numéro, le même pour toutes les
  lettres).
- **Correcteur** : dans le bloc de signature, les titres gardent les majuscules de l'usage.
- Dans Grist : **Mettre à jour le document** (table Registre créée). L'administrateur saisit les
  signataires depuis le registre (lien en bas de page).

## 0.19.0 — le correcteur (4 décembre 2026)

Lot 18 : un correcteur dans toutes les zones d'écriture, qui dit toujours pourquoi, et sur quel texte.

- **La langue** avec Grammalecte 2.1.2, correcteur grammatical libre (GPL v3) : orthographe,
  accords, conjugaison, typographie. Il travaille dans le navigateur, à part de la page : aucun
  texte ne quitte le poste, et la saisie ne ralentit jamais.
- **La manière d'écrire de l'État** : dix-neuf règles maison, chacune avec son explication et sa
  source. La charte des grands principes rédactionnels de l'État (abréviations, anglicismes,
  guillemets, dates et horaires, majuscules des fonctions et des institutions, majuscules
  accentuées, texte tout en majuscules, négations, nombres, ponctuation, phrases longues, sigles
  de l'éducation expliqués à leur première apparition), la circulaire du 21 février 2012
  (« Madame » plutôt que « Mademoiselle ») et celle du 5 mai 2021 (pas de point médian,
  féminisation des fonctions, sauf « Madame le Maire » quand la case est cochée).
- **Trois soulignements** (la faute, la typographie, le style) et une **bulle** au clic : le
  message, les corrections d'un clic, « Pourquoi ? » avec le lien vers le texte, et trois gestes :
  **Ignorer**, **Ajouter au dictionnaire**, **Contester**.
- **Les mentions des courriers** : un panneau « Relecture » sous la feuille repère un refus, une
  décision, un accusé de réception, une demande de pièces, et vérifie ce que le droit impose
  (voies et délais de recours, signataire, motivation, mentions de l'accusé de réception, pièces
  et délai, agent chargé de l'affaire), d'après le code des relations entre le public et
  l'administration et le code de justice administrative. Le paragraphe des voies de recours
  s'insère d'un clic ; une mention qui ne s'applique pas se déclare « sans objet ».
- **Partout où l'on écrit** : courriers, titres et descriptions des dossiers, tâches et jalons,
  discussions, événements du calendrier, courriels préparés, retours. Les discussions et les titres
  ne sont relus que pour la langue.
- **La page du correcteur** (menu Paramètres) : toutes les règles et leur source, le dictionnaire
  de la division, les contestations, que le chef de division ou l'administrateur tranche (règle
  écartée pour tous, ou maintenue, avec une réponse).
- **Mes réglages** : activer ou non, choisir « la langue » ou « la langue et la rédaction »,
  rétablir ce qu'on a écarté pour soi.
- Dans Grist : **Mettre à jour le document** (deux tables créées : Dictionnaire et Contestations).

## 0.18.1 — suggestions, modèles Word au clic, organigramme (3 décembre 2026)

Des courriers plus intelligents, une équipe plus facile à joindre, et la fin des écrasements silencieux.

- **Suggestions de champs selon le contexte**, chacune avec sa raison : la place dans la lettre,
  les mots qui précèdent (« agréer, » appelle la formule d'appel), les modèles de l'équipe (ce
  qui suit les mêmes mots, ce qu'emploient les modèles semblables), les destinataires, vos
  habitudes. Elles ordonnent le menu de l'accolade avant même la première lettre tapée.
- **Palette** à côté de la feuille : les champs suggérés à l'endroit du curseur, des **blocs**
  (formule d'appel, formule de politesse, établissements concernés, vos coordonnées, pièces
  jointes) et tous les champs ; un clic insère, on peut aussi glisser sur la feuille.
- Nouveau champ **«Formule de politesse»**, accordé au destinataire (considération distinguée
  pour un élu, salutations distinguées pour une direction ou un chef d'établissement).
- **Valeurs écrites en toutes lettres** repérées dans un courrier à plusieurs destinataires, avec
  le champ proposé (« Remplacer » ou « Laisser »).
- **Modèle Word au clic** : le texte du modèle s'affiche ; un clic pose un champ, une sélection se
  remplace par un champ ; chaque modification s'annule ; le modèle préparé se télécharge.
- **Une vraie lettre transformée en modèle** : bloc d'adresse, formules, établissements, communes,
  personnes, UAI et dates reconnus, chacun avec sa raison ; on coche, puis tout devient champ
  d'un seul geste. La ville d'où l'on écrit n'est jamais prise pour celle du destinataire.
- **Organigramme** cliquable (menu Paramètres, et lien en pied de page) : la division et ses
  bureaux, une fiche par personne (dossiers en cours, appui, courriel), absences sans motif.
- **Numéros de poste** dans Mon profil et Gérer l'équipe : appel MiCollab d'un clic, sans préfixe.
- **Modifications simultanées** : si un collègue modifie le texte que vous êtes en train d'écrire,
  les deux versions s'affichent et vous choisissez, au lieu que la dernière écrase l'autre.
- Dans Grist : **Mettre à jour le document** (deux colonnes ajoutées à Agents : Poste et
  HorsOrganigramme).

## 0.18.0 — les courriers (3 décembre 2026)

Le publipostage, enfin sans Excel tenu à la main ni sueurs froides : premier volet du hub métier.

- Nouvelle page **Courriers** (tuile de l'accueil, à la place de « Outils, bientôt » ; menu
  Paramètres), en trois étapes : destinataires, courrier, aperçu et envoi.
- **Destinataires** pris dans l'annuaire : écoles, collèges, lycées, services, mairies ; filtres
  par circonscription, secteur de collège, bassin, statut, nature ; sélection gardée d'un filtre
  à l'autre. **Un courrier par commune**, au maire, avec la liste des établissements cochés.
- **Éditeur de texte** sur une feuille A4 fidèle à la lettre produite : gras, italique,
  souligné, listes, annuler et rétablir ; ruban qui reste en vue ; les champs sont des
  étiquettes insécables, insérées en tapant `{` (liste filtrée, avec la valeur de chaque champ
  pour le destinataire choisi), cliquables pour les remplacer ou les corriger ; affichage des
  noms ou des valeurs ; repère de fin de première page.
- **Accords** selon la civilité (`{chère|cher}`), et les deux formes si elle est inconnue ; case
  **« Madame le Maire »** appliquée d'un geste à tout le courrier ; espaces insécables de la
  typographie française posées d'office.
- **Modèles Word maison** : champs tapés entre chevrons (le ruban les copie), anciens modèles
  de publipostage repris, champs inconnus rapprochés d'un champ connu et retenus avec le modèle.
- **Sorties** : un seul fichier Word, une lettre par section (le papier à en-tête reparaît sur
  chaque lettre, les numéros de page repartent à 1) ; l'envoi par courriel, un message
  personnalisé par destinataire ; le **publipostage Word classique**, document principal à vrais
  champs de fusion (accords en champs conditionnels) et base Excel assortie.
- **Modèles de l'équipe**, rangés dans le document (nouvelle table Courriers) ; brouillon gardé
  sur le poste à chaque frappe.
- La page et son éditeur (ProseMirror, par TipTap, licence MIT) se chargent à part, à la première
  visite : l'ouverture de l'outil n'en est pas alourdie.
- Dans Grist : **Mettre à jour le document** (une table ajoutée, Courriers), comme d'habitude.

## 0.17.1 — auteur, licence et documentation (3 décembre 2026)

L'outil dit désormais qui l'a fait, et à quelles conditions on peut le reprendre.

- Licence : GNU AGPL v3 ou ultérieure (au lieu d'Apache 2.0), complétée selon son article 7 :
  mention de l'auteur et de ses coordonnées visible dans l'interface de toute copie ou version
  modifiée, versions modifiées signalées comme telles, nom « Pilotage DPM » réservé. Détail dans
  AUTEUR-ET-LICENCE.md.
- Pied de page : « Pilotage DPM, conçu et développé par Clément Gagnot », avec l'adresse de
  contact et un lien « À propos » ; nouvel article d'aide « À propos ».
- Documentation réécrite de ma plume : README, guide d'installation, journal, LISEZMOI et
  articles de l'aide.
- Code source commenté de bout en bout : chaque fichier dit ce qu'il fait et pourquoi, à
  l'intention de qui reprendra l'outil. Des repères « § » (par exemple §CONGES-DECOMPTE) se
  retrouvent par Ctrl + F ; leur liste, tenue à jour par un script et vérifiée par un test, est
  dans docs/REPERES.md. Aucune ligne de code n'a changé : le paquet publié est identique.
- Données d'essai : un prénom réel remplacé par un prénom inventé.

## 0.17.0 — la carte devient un outil (3 décembre 2026)

À l'usage, la carte méritait mieux qu'un onglet de l'annuaire : elle devient un outil à part entière, avec sa place dans le menu.

- **Carte** : outil à part entière, dans le menu et sur l'accueil (tuile Carte). La carte occupe
  la page ; un panneau à gauche porte la recherche, le détail de la sélection, les zones et les
  établissements affichés (cases par catégorie, pastilles de couleur en guise de légende, choix
  retenus sur le poste) ; sur téléphone, le panneau passe sous la carte.
- **Recherche unique** : établissement, commune ou adresse, suggestions rangées par sorte. Seul ce
  qui ressemble à une adresse (numéro, type de voie) part vers la Base Adresse Nationale.
- Détail d'un établissement dans le panneau (adresse, direction, téléphone, courriel, zone ;
  « Voir son secteur » pour un collège) et « Ouvrir la fiche complète » de l'annuaire.
- Liens vers une vue précise de la carte : un établissement, une commune, un secteur.
- Annuaire : retour à la liste seule ; « Voir sur la carte » au-dessus des résultats, dans la
  fiche et sur le petit plan (bouton d'agrandissement) ; lien vers le secteur de la commune.
  L'import des secteurs passe dans la carte.

## 0.16.0 — lot 15 : cartes (3 décembre 2026)

Le lot des cartes : l'annuaire prend place sur le plan de l'IGN, et les secteurs de collège quittent enfin nos tableaux pour s'y dessiner.

- Annuaire en **Liste** ou en **Carte** (choix retenu sur le poste). Carte Leaflet sur le Plan IGN
  (Géoplateforme) : contours des communes (geo.api.gouv.fr, simplifiés et gardés un mois sur le
  poste), établissements et mairies en points de couleur (survol : nom ; clic : fiche), légende,
  thème sombre.
- Zones au choix au-dessus de la carte : **Communes**, **Secteurs de collège**, **Circonscriptions**,
  **Bassins de formation**. Deux zones voisines n'ont jamais la même couleur ; au survol, toute la
  zone s'éclaire ; un clic donne le détail (collège, communes, habitants, effectifs de CM2). Les
  communes partagées entre plusieurs collèges sont signalées (le collège y dépend de l'adresse).
  Circonscriptions et bassins sont déduits des écoles de l'annuaire de l'éducation.
- **Import des secteurs** (administrateur) depuis le fichier « Montants CM2 par secteur de CLG » :
  une feuille par rentrée, communes reconnues par leur nom (abréviations, anciennes communes,
  communes nouvelles, faute d'une lettre), collèges reconnus par l'annuaire (UAI), communes
  d'autres départements gardées pour les totaux ; aperçu avant enregistrement, rentrée remplacée
  d'un bloc. Table Secteurs.
- **Situer une adresse** (Base Adresse Nationale, recherche limitée à la commune tapée) : repère,
  mairie, zone de l'adresse, écoles et collèges les plus proches à vol d'oiseau.
- Fiche : bassin de formation, collège de secteur de la commune, « Voir sur la carte ».
- Téléphone : 0 de sortie ajouté pour MiCollab sur les ordinateurs (pas sur les téléphones),
  réglable poste par poste dans Mes réglages › Appels téléphoniques.
- Diagnostic : contours des communes.

## 0.15.1 — annuaire : écoles sans nom propre (3 décembre 2026)

Petite retouche, mais qui comptait : une école sans nom propre ne s'appelle plus seulement « École primaire ».

- Une école sans nom propre dans l'annuaire officiel (« École primaire ») prend celui de sa
  commune : « École primaire d'Ymonville ».

## 0.15.0 — lot 14 : annuaire (3 décembre 2026)

Fini les numéros cherchés dans trois fichiers : l'annuaire réunit écoles, collèges, lycées et mairies, d'après les sources officielles, et chacun peut le compléter au fil de l'eau.

- Annuaire des écoles, collèges, lycées, autres services et mairies d'Eure-et-Loir, d'après les
  sources officielles lues directement par l'outil (annuaire de l'éducation, annuaire de
  Service-Public, Répertoire national des élus — sans jamais lire la date de naissance) ; copie sur
  le poste, relue au plus une fois par jour, consultable hors ligne.
- Recherche instantanée (nom, commune, UAI, nom d'une directrice ou d'un maire ; sans accents),
  suggestions au clavier, filtres par catégorie, touche « / ». Lignes avec appel direct (lien
  tel:, MiCollab) et courriel.
- Fiche détaillée : direction ou maire avec la formule d'appel accordée (« Madame la Directrice »,
  « Monsieur le Principal », « Madame la Proviseure », « Madame la Maire »), adresse avec plan
  (fond Plan IGN de la Géoplateforme) et copie de l'adresse postale, téléphone, courriel, site,
  horaires des mairies, circonscription, liens commune ↔ mairie ↔ établissements, note de l'équipe.
- Complété et corrigé par toute l'équipe, champ par champ (table Annuaire : auteur et date de
  chaque correction, retour à la donnée officielle d'un clic).
- Import des civilités et des noms des directions depuis un classeur Excel (colonnes UAI ou RNE,
  civilité, nom ; colonnes des enseignants ignorées), avec aperçu et sans écraser l'existant par
  défaut.
- Courriel : formule d'appel et de politesse prêtes ; interrupteur « Madame le Maire » qui
  remplace la formule partout dans le courriel d'un seul geste.
- Diagnostic : sources de l'annuaire.

## 0.14.2 — fermetures du service sur une période (3 décembre 2026)

Une précision de règle, signalée à juste titre : les jours de fermeture du service se posent bel et bien à la pointeuse.

- Une fermeture du service se saisit du… au… (colonne JourFin de la table Fermetures). Pendant une
  fermeture, toute l'équipe est en congé : ses jours ouvrés (hors week-ends et jours fériés) sont
  comptés dans le décompte de chacun, puisqu'ils sont à poser à la pointeuse, sans alerte de
  permanence. Cases hachurées en bleu dans les tableaux, nombre de jours à poser affiché dans les
  réglages, chevauchements refusés. Ces jours suivent aussi dans « Mes congés dans mon agenda ».
- Auparavant, un jour de fermeture était retiré du décompte (comme un jour férié) : ce n'était pas
  la règle de la division.

## 0.14.1 — sauvegarde par la session Grist (3 décembre 2026)

Grist s'est montré plus pointilleux que prévu sur le téléchargement du document ; j'ai donc fait passer la sauvegarde par la session de l'administrateur.

- Sauvegarde locale : grist.numerique.gouv.fr refuse le jeton du widget pour télécharger le
  document (403). Les boutons ouvrent désormais le téléchargement dans un nouvel onglet, avec la
  session Grist de l'administrateur. Le Diagnostic l'indique comme « non vérifié » (l'outil ne
  peut pas le tester lui-même) au lieu d'un faux échec.

## 0.14.0 — lot 13 : calendrier officiel, visio, courriel, sauvegarde (3 décembre 2026)

Un lot de commodités : les vacances officielles sans rien saisir, le lien de visio, l'envoi par courriel et la sauvegarde chez nous.

- Calendrier scolaire officiel : les vacances de la zone B (académie d'Orléans-Tours) sont lues
  sur data.education.gouv.fr (une fois par jour au plus, copie gardée sur le poste, dates intégrées
  en secours). Plus de dates à saisir chaque année ; calendrier, accueil et congés s'en servent.
- Congés : dès qu'une année est publiée, un encadré propose d'ouvrir tous ses tableaux en un clic
  (vacances décochables, nombre minimum de présents par tableau, une seule notification à
  l'équipe ; « Plus tard » pendant une semaine ; les vacances décochées ne sont plus reproposées).
  Fin de l'été estimée et signalée quand seul son début est publié.
- Événements : lien de visioconférence (Visio de l'État, Teams… reconnus), bouton « Rejoindre la
  visio » dans le détail et le jour même dans « Ma semaine », lien repris dans l'export .ics et la
  feuille Excel ; raccourci « Créer une salle sur Visio ».
- « Envoyer par courriel » : point d'étape d'un dossier (avancement, météo, personnes, échéance,
  prochaines étapes) ou invitation à un événement, destinataires proposés et modifiables, texte
  modifiable ; ouvre la messagerie de l'agent, l'outil n'envoie rien lui-même.
- Sauvegarde locale (espace technicien › Export) : document complet (.grist, réimportable dans
  Grist) et copie Excel de toutes les tables ; date de la dernière sauvegarde rappelée sur la tuile
  de l'espace technicien au-delà d'une semaine.
- Diagnostic : lecture du calendrier officiel et téléchargement du document ; la carte « Aucune
  ressource extérieure » ne compte plus les échanges de données.
- Corrections : boutons avec icône et texte réduits à leur icône dans certaines fenêtres
  (« Ajouter à mon agenda ») ; messages de saisie (« Donnez un titre… ») affichés comme une erreur
  technique ; dates d'une période d'un seul jour (« le 7 mai 2027 »).

## 0.13.0 — lot 12 : modèles annuels, documents, coupures de réseau (3 décembre 2026)

Pour les dossiers qui reviennent chaque année, pour les pièces qu'on ne savait où ranger, et pour les jours où le réseau nous fait faux bond.

- « Préparer l'édition suivante » sur un dossier annuel : le dossier de l'an prochain avec les mêmes
  tâches, jalons et étiquettes (d'équipe et officielles), dates de l'édition précédente décalées
  d'un an (un jour non travaillé est avancé au jour ouvré précédent), tout modifiable avant la
  création. Éditions précédente et suivante reliées sur la fiche.
- Modèles de dossiers (menu Paramètres) : « Enregistrer comme modèle » depuis une fiche, mise à jour,
  modification (tâches, jalons), suppression sans toucher aux dossiers ; proposés dans « Nouveau
  dossier ». Les dates viennent toujours de la dernière édition.
- « Documents et liens » sur la fiche : liens (Docs, Tchap, Grist, Resana… reconnus, avec icône et
  titre proposé ; tâche concernée), pièces jointes rangées dans Grist (20 Mo au plus, glisser-déposer,
  téléchargement d'un clic) ; ajouts et retraits tracés dans le journal et signalés aux personnes du
  dossier. Onglet « Documents » dans l'export Excel ; liens et pièces jointes suivent l'archivage.
- Coupures de réseau : les modifications faites hors ligne s'affichent aussitôt, sont gardées sur le
  poste (même si la page se ferme) avec leur heure réelle, puis envoyées dans l'ordre au retour du
  réseau ; une clé unique par envoi (table Envois) empêche tout doublon ; les éléments créés hors
  ligne prennent leur vrai numéro. Indicateur discret en bas à gauche.
- Diagnostic : accès aux pièces jointes et état du réseau.

## 0.12.0 — lot 11 : calendrier de la division et congés (3 décembre 2026)

Le fichier « Congés DPM » rend les armes : les congés et le calendrier de la division entrent dans l'outil.

- Congés, repris du fichier Excel « Congés DPM » : un tableau par période, une ligne par personne,
  deux cases par jour (matin, après-midi). Clic pour poser ou retirer, glisser à la souris pour en
  poser plusieurs, « toute la période », annulation de la dernière action. Phrase de décompte
  identique au fichier Excel (« 3 jours à poser, du lundi 21 au mercredi 23 décembre »).
- Jours fériés calculés, fermetures de service et ponts, indisponibilités longues (sans motif) :
  cases grisées. Ligne « Présents » et alerte de permanence sous le nombre minimum (2 par défaut,
  réglable pour chaque tableau).
- Validation par le chef de division (verrouillage, avec rappel des demi-journées sous le seuil),
  réouverture ; l'équipe est prévenue. Nouveau tableau en un clic depuis les vacances scolaires.
- Reprise des tableaux du fichier Excel (lecture dans le navigateur, aperçu, rapprochement des noms,
  aucun doublon).
- Calendrier de la division : événements (réunions, commissions, formations ; invités prévenus),
  absences (« absent », jamais le motif), échéances et jalons, jours fériés, vacances scolaires ;
  bandeau « Aujourd'hui ». Événements de la semaine dans « Ma semaine » sur l'accueil.
- « Ajouter à mon agenda » : fichiers .ics pour un événement, ses congés, ou une sélection
  (événements, congés, échéances et jalons). Pas de synchronisation dans les deux sens.
- Tuiles « Calendrier » et « Congés », liens dans le menu Paramètres et dans « Mes raccourcis ».
  Deux types de notification : « Congés » et « Calendrier de la division ». Onglets « Congés » et
  « Événements » dans l'export Excel.

## 0.11.0 — lot 10 : personnalisation visuelle (3 décembre 2026)

Parce qu'on travaille mieux dans un lieu qui nous ressemble, chacun peut désormais habiller l'outil à sa façon.

- Avatar (Mon profil) : initiales, emoji, icône ou photo, sur une couleur au choix ; bouton « Au
  hasard ». Tant que rien n'est choisi, un avatar est tiré au sort une fois pour toutes. Visible de
  toute l'équipe. La photo est recadrée et réduite à 160 × 160 pixels sur l'appareil.
- Thème clair, sombre ou « comme mon appareil » (Mes réglages → Apparence), retenu sur chaque
  appareil dès l'ouverture suivante, sans éclair blanc.
- Couleur d'accent personnelle : bandeau de l'accueil et icônes des titres seulement ; boutons et
  liens restent bleu France.
- « Personnaliser l'accueil » : tuiles réordonnées par glisser-déposer ou par flèches (au clavier
  aussi), tuiles masquées et réaffichées, retour à l'accueil d'origine.
- « Mes raccourcis » sur l'accueil : pages de l'outil, dossiers (étoile sur la fiche) et sites web
  (nouvelle fenêtre, adresses vérifiées) ; douze au plus.
- Météo des dossiers (☀️ ⛅ 🌧️) sur la fiche, les cartes et l'État de la division ; changement tracé
  dans le journal et signalé aux personnes du dossier ; colonne « Météo » dans l'export Excel.
- Corrections : « a changé l'avancement du dossier » (et non « de le dossier ») dans les
  notifications ; pastilles des situations lisibles en thème sombre.

## 0.10.0 — lot 9 : espace technicien (3 décembre 2026)

De quoi entretenir l'outil sans jamais surveiller personne : retours, erreurs et usage, tous anonymes, et l'archivage des années passées.

- Espace technicien (administrateur : tuile d'accueil, Paramètres → Espace technicien) : aperçu
  (retours à lire, erreurs de la semaine, archives, poids du document table par table).
- « Un avis, un souci ? » (Paramètres, et depuis tout message d'erreur) : idée, souci, question ou
  merci, contexte technique joint au choix et montré avant l'envoi ; l'administrateur répond, la
  personne est notifiée et retrouve ses retours et les réponses. Table Retours.
- Journal des erreurs anonyme (erreurs regroupées par message, page et version ; effacées après
  60 jours sans nouvelle occurrence). Table Erreurs.
- Statistiques d'usage anonymes : carte de chaleur jour × heure, temps de réponse des écritures,
  pages consultées et temps moyen ; identifiant de session tiré au hasard puis effacé par le
  regroupement quotidien. Le bouton « Une pause ? » n'est jamais compté. Table Usage.
- Archivage d'une année scolaire passée : dossiers clos compressés en JSON (tâches, jalons,
  situations, discussions, lectures, journal) dans la table Archives, en une opération ; sauvegarde
  Excel et mot « ARCHIVER » exigés ; consultation en lecture seule et restauration d'un clic.
- Export Excel (un onglet par sujet, noms en clair, dates françaises, sans étiquettes personnelles)
  et synthèse imprimable (PDF).
- « En tant que » : voir l'outil avec les droits d'une autre personne, en lecture seule, ses
  notifications, lectures, étiquettes personnelles et réglages masqués ; bandeau de retour.
- Console de l'administrateur (Ctrl + K) : navigation, « en tant que », entretien (notifications
  lues anciennes, références orphelines, contenus livrés, comptage des lignes), confirmation des
  commandes sensibles et trace dans le journal.
- Nouveau type de notification « Réponses à mes retours ». Documentation : article « Espace
  technicien » et compléments à « Qui voit quoi ».

## 0.9.0 — lot 8 : aide, documentation, visite guidée (2 décembre 2026)

Un outil n'est vraiment à tous que si chacun peut s'en servir seul : voici l'aide, et une visite guidée.

- Documentation intégrée (Paramètres → Aide et documentation) : 17 articles par rubrique, recherche
  sans accents ni majuscules, liens entre articles, captures d'écran ; sur téléphone, l'article
  passe d'abord et le sommaire se déplie à la demande.
- Aide contextuelle : un « ? » à côté des titres (extrait au survol, article complet dans un
  panneau au clic, « Ouvrir dans la documentation »).
- Visite guidée : écran assombri sauf l'élément présenté, bulles courtes, clavier (flèches, Échap) ;
  lancée d'elle-même à la première visite, rejouable (Paramètres → Visite guidée, ou depuis l'aide).
- Captures d'écran générées automatiquement depuis le banc d'essai (outils/captures.py), sans
  aucune donnée réelle.
- Blagues 45 et 48 ajoutées ; les nouvelles blagues d'une version sont ajoutées une seule fois aux
  documents existants (lot de contenus, sans doublon).

## 0.8.0 — lot 7 : l'humain d'abord (2 décembre 2026)

Le lot qui me tenait le plus à cœur : un peu de chaleur humaine dans nos journées.

- Accueil : message du jour (un par jour, stable, qui change aux moments marquants : vendredi à
  partir de 16 h, après l'heure de sortie, week-end), accordé au genre et au tutoiement, tiré sans
  répétition et favorisant le contexte (charge, vacances scolaires de la zone B, rentrée, rôle).
- Ligne sur le dossier en cours : félicitations nuancées après une clôture (avance, pile à l'heure,
  malgré l'attente extérieure, gros dossier, en retard sans reproche), sinon ce qui est prévu.
- « Ta journée » : petites victoires du jour. « Quel plaisir de te revoir ! » : résumé au retour
  d'une absence (au moins deux jours ouvrés).
- Bouton « Une pause ? » : blagues racontées en trois temps (table Blagues, 38 actives et 8
  remplaçantes masquées), tirage sans répétition, « Une autre », « Copier », 👍 / 👎 (une blague
  rejetée ne revient plus). Aucune trace de l'usage.
- « Dire merci » sur une demande traitée ou une proposition d'aide (notification « Merci ! »).
- Célébration à la clôture d'un dossier (confettis, sauf si les animations sont réduites).
- Coups de main (appui, tâches sur les dossiers des autres, demandes traitées, aides proposées) dans
  la charge des indicateurs et dans les cartes Pilotage.
- Mes réglages : tutoiement ou vouvoiement, curseur de ton (désactivés, sobres, chaleureux,
  pétillants), type de notification « Remerciements ».
- Gérer l'équipe : horaires de la division (heure de sortie, et le vendredi).
- Erreurs : messages rassurants, détails techniques repliés et copiables ; filet de sécurité si une
  page plante.
- Téléphone : barre du haut compacte (quatre boutons ronds).

## 0.7.0 — lot 6 : indicateurs (2 décembre 2026)

Des indicateurs pour comprendre où passe le temps, et non pour compter les points.

- Page « Indicateurs » (tuile d'accueil, lien depuis « État de la division »), filtres périmètre
  (division, 1D, 2D, pilotés par la division) et période (année scolaire, 12 mois, depuis le début).
- Chiffres clés : dossiers ouverts, en retard, à échéance dans 7 jours, part des échéances tenues
  (dates de clôture lues dans le journal).
- « Où passe le temps ? » : jours cumulés de travail, d'attente interne et d'attente externe ;
  interlocuteurs qui font le plus attendre ; durée moyenne par type de situation.
- Délai moyen par étiquette (équipe et officielles) ; saisonnalité des échéances et jalons sur
  l'année scolaire.
- Indicateurs nominatifs réservés à la personne et à sa hiérarchie : dossiers sans mouvement depuis
  3 semaines, charge par personne (responsable, appui, tâches, retards, attentes).
- Pastilles « attente externe » en violet, cohérentes avec les graphiques (palette vérifiée pour
  les daltonismes).

## 0.6.0 — lot 5 : situations, demandes internes, notifications (2 décembre 2026)

Les attentes, les demandes entre collègues et les notifications : ce qui se perdait dans les couloirs a désormais sa place.

- Situations cumulables sur un dossier ou une tâche : à envoyer, en attente de réponse (auprès d'un
  interlocuteur extérieur), de validation, de signature, demande à un collègue. Pastilles colorées par
  famille (travail, attente interne, attente externe), durée affichée, règle des 3 secondes à l'ajout
  et à la fin. Tracées dans le journal ; table Situations (base des futurs indicateurs d'attente).
- Validation adressée automatiquement à la cheffe du bureau pilote (ou au chef de division) ;
  signature au chef de division par défaut ; modifiables.
- Accueil : bloc « À faire pour moi » (demandes reçues, bouton « C'est signé », « Valider »…) et
  « Vous attendez N réponses ».
- Centre de notifications (cloche) : affectations, demandes et réponses, propositions d'aide,
  échéances à 3 jours ou dépassées (et retards de l'équipe pour l'encadrement), modifications de mes
  dossiers (regroupées par dossier), messages non lus. Pastille du nombre de non-lues, « Tout marquer
  comme lu ». Notifications lues effacées après 30 jours. Table Notifications.
- Mes réglages : chaque type de notification s'active ou se désactive.
- « Proposer mon aide » sur un dossier vu en résumé : prévient le responsable et l'encadrement.
- Téléphone : les choix d'avancement passent sur deux lignes au lieu de déborder.

## 0.5.2 — lanceur contre le cache (2 décembre 2026)

Safari aime trop ses vieilles pages ; un petit lanceur le ramène à la raison.

- index.html devient un lanceur : il lit version.json (jamais en cache) puis charge le code de la
  version en ligne. Un navigateur qui garde une ancienne page en cache (Safari, application installée
  sur iOS) obtient quand même la dernière version. Secours : si version.json est inaccessible ou pointe
  vers un fichier absent, la version de la page est chargée.

## 0.5.1 — rechargement et mises à jour (2 décembre 2026)

Pour que chacun dispose sans délai de la dernière version.

- Diagnostic : boutons « Recharger l'outil (dernière version) », qui contourne le cache, et
  « Recharger toute la page Grist » ; carte « Version » comparant la version chargée à celle en ligne.
- Bandeau « Une nouvelle version est disponible — Mettre à jour » : vérification à l'ouverture, tous
  les quarts d'heure et au retour de l'application au premier plan (application installée sur iOS).
- Publication : fichier version.json produit à chaque construction.

## 0.5.0 — lot 4 : calendrier, frise, réglages, installation (2 décembre 2026)

Trois façons de voir ses dossiers, ses réglages à soi, et l'outil installé comme une vraie application.

- **Trois affichages** dans « Mes dossiers » et les vues Bureau : Liste, **Calendrier** (mois ou
  semaine, navigation, « Aujourd'hui ») et **Frise** (ligne du temps centrée sur aujourd'hui, passé à
  gauche, à venir à droite, glisser pour faire défiler, échelles semaines/mois/trimestres).
  Échéances de dossiers, tâches et jalons, couleur du bureau pilote, retards en rouge.
- Passage d'un affichage à l'autre animé : pastille qui glisse avec un rebond, entrée en cascade.
  Animations réduites si le poste le demande.
- **Filtre par étiquette** (au moins une des étiquettes choisies), dans les trois affichages.
- **Mes réglages** (menu Paramètres) : affichage par défaut, et choix de rouvrir le dernier affichage
  utilisé. Enregistrés en JSON dans la nouvelle colonne Agents.Parametres.
- **Installer l'application** (menu Paramètres) : pas-à-pas Windows (Edge), iPhone/iPad (Safari),
  Android (Chrome) ; adresse de l'application (avec style=singlePage) enregistrée par l'administrateur,
  bouton Ouvrir, copie, QR code ; emplacements pour des captures d'écran (dossier public/aide).
- Nouvelle table Configuration (réglages communs à la division).

## 0.4.0 — lot 3 : mini-tchat, étiquettes, jalons (2 décembre 2026)

On se parle, on range, on jalonne : le mini-tchat, les étiquettes et les jalons.

- **Mini-tchat** sur chaque dossier (dans la fiche), chaque tâche et chaque jalon (panneau latéral) :
  messages en direct, horodatés, auteur inscrit par Grist ; mention « Lu » / « Lu par … » sous mon
  dernier message ; liens cliquables ; réservé aux personnes affectées et à leur encadrement.
  Nombre de messages non lus sur les cartes de dossiers et les boutons de discussion.
- **Étiquettes** : personnelles (visibles de leur auteur), d'équipe (visibles de ceux qui voient le
  dossier), officielles (visibles de tous, aspect « solide » avec bordure et drapeau). Saisie avec
  autocomplétion sans tenir compte des accents ; création en tapant Entrée, avec choix Équipe/Perso.
  Page « Étiquettes » (menu Paramètres) : création des officielles (cheffes pour leur bureau, chef,
  administrateur), renommage, couleur (palette DSFR étendue), fusion des doublons, suppression.
- **Jalons** : dates clés d'un dossier (titre, date, note), affichés dans la fiche et dans « Ma semaine ».
- Historique : colonne Dossier (retrouve aussi les éléments supprimés) ; les étiquettes personnelles
  n'apparaissent jamais dans le journal.
- Nouvelles tables : Etiquettes, Jalons, Messages (une ligne par message), Lectures ; colonnes
  Dossiers.Etiquettes et Historique.Dossier (ajoutées par la mise à niveau).

## 0.3.0 — lot 2 : bureaux, division, pilotage (2 décembre 2026)

Les bureaux, la division et l'encadrement trouvent leur place.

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

Le premier vrai service rendu : chacun retrouve ses dossiers et ses tâches.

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

Tout commence par une question simple : un widget Grist peut-il faire tout cela ? La réponse fut oui.

- Widget React + DSFR publié sur GitHub Pages, sans aucune ressource extérieure.
- Connexion à Grist en accès complet (API des widgets intégrée au code).
- Création automatique des tables « Connexions » et « Agents » si elles manquent.
- Sessions : une ligne par ouverture du widget dans « Connexions » ; Grist y inscrit l'adresse et
  le nom de la personne (formules de déclenchement `user.Email`, `user.Name`). Signal toutes les
  5 minutes, nettoyage des connexions sans signal depuis 12 heures, bouton « Se déconnecter ».
- Fiche agent : recherche par adresse dans « Agents », formulaire pour s'y ajouter.
- Barre du haut : notifications, paramètres et profil (panneaux de démonstration).
- Écran de vérifications : liaison, tables, identification, fiche, police, icônes, ressources.
