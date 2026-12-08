# Les documents numérisés

Un PDF sorti du copieur n'est qu'une suite d'images : on ne peut ni y chercher un mot, ni en copier une ligne, et il pèse lourd. L'outil le relit et le refait, sur votre poste, sans rien envoyer nulle part.

![Les dates d'une note, prêtes à devenir des jalons](captures/numerisation.png)

## À l'ajout d'un PDF {#ajout}

Quand vous joignez un PDF à un dossier (ou la version signée d'un courrier au [registre](aide:registre#papillon)), l'outil regarde s'il contient déjà son texte :

- **un PDF numérisé** est relu page par page. Il devient un PDF dont le texte se **sélectionne**, se **copie** et se **cherche** (Ctrl + F). S'il est d'un poids raisonnable, ses images restent **exactement celles d'origine** : seul le texte, invisible, est ajouté. S'il est lourd (plus de 350 Ko par page), il est aussi **allégé** : chaque page est refaite à 200 points par pouce, bien nette à l'écran comme à l'impression, et un scan à 300 ou 600 points par pouce perd souvent les trois quarts de son poids ;
- **un PDF « numérique »** (produit par Word, par exemple) a déjà son texte : il est seulement allégé, s'il y gagne nettement.

Une page numérisée **à l'envers ou couchée** est remise à l'endroit, et une page légèrement de travers est redressée : le PDF produit se lit droit. La ligne du document dit ce qui a été fait, par exemple « Texte reconnu · 8,4 Mo → 1,9 Mo ». Si la lecture échoue, le fichier part tel quel : un envoi n'est jamais bloqué. La toute première fois, l'outil charge sa bibliothèque de lecture (quelques secondes) ; ensuite, une page se lit en une ou deux secondes.

> 💡 Un PDF joint sans texte (avant la version 0.20.1, ou dont la lecture avait échoué) est relu **de lui-même**, en arrière-plan, quand vous ouvrez le dossier : la ligne du document montre l'avancement, puis « Texte reconnu ». Le bouton **Rendre le texte cherchable** (icône de scanner) reste là pour le relancer à la main.

## Extraire un tableau {#tableau}

Le bouton **Extraire un tableau** (icône de tableau, sur la ligne d'un PDF ou d'une image) repère le plus grand tableau de la page et en range les cellules en colonnes. Choisissez la page si le document en a plusieurs, relisez, puis **Copier pour Excel** (à coller dans une feuille) ou **Télécharger en Excel** (les nombres y sont de vrais nombres).

- **Un tableau à filets** (le cas de la plupart de nos formulaires) est découpé selon ses traits : une case garde tout son contenu, sur plusieurs lignes au besoin (une école, son adresse et son téléphone), et les titres qui couvrent plusieurs colonnes restent d'un seul tenant. Sur un scan, chaque case est lue à part, ce qui rend bien mieux les petits nombres.
- **Un tableau sans filets** est reconstitué à l'alignement des mots.
- **L'écriture manuscrite n'est pas lue.** Une case écrite à la main, cochée ou tamponnée est laissée vide plutôt que remplie de signes au hasard ; leur nombre est indiqué au-dessus du tableau.

Sur un scan, un chiffre imprimé peut encore être mal lu : un coup d'œil s'impose avant de s'en servir.

## Placer les dates en jalons {#dates}

Le bouton **Placer les dates du document en jalons** (icône de calendrier) lit le document, une note de cadrage ou un calendrier de campagne par exemple, et en tire les dates :

- chacune avec un titre tiré de sa ligne : « lundi 11 janvier 2027 : ouverture de la saisie » donne le 11 janvier 2027, « Ouverture de la saisie » ;
- une période (« du 8 au 19 mars ») donne son premier jour, avec la fin en note ;
- « avant le », « jusqu'au » font une date limite ;
- une date sans année prend l'année qui la place dans l'année scolaire en cours.

Les dates passées et celles déjà en jalon sont décochées. Retouchez les titres si besoin, puis **Créer les jalons** : chacun garde en note le document d'où il vient.

## Sur quoi l'outil s'appuie {#outils}

Trois logiciels libres, servis par l'outil lui-même : **Tesseract** (reconnaissance de texte, avec les données du français), **pdf.js** (lecture des PDF, de la fondation Mozilla) et **pdf-lib** (fabrication des PDF). Aucun document ne quitte le poste.
