/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §CALCUL-CATALOGUE — Version 0.111.0 : les fonctions du tableur expliquées en français, pour l'assistant, la
 * saisie guidée et la phrase sous la barre de formule (§CALCUL-EXPLIQUER).
 *
 * Une fonction par ligne : nom | arguments (entre crochets : facultatifs ; « … » : répétables) | ce qu'elle fait |
 * comment la dire dans une phrase (facultatif ; {1} est le premier argument, « [ … {3} … ] » ne se dit que si le
 * troisième est donné, {*} les énumère tous). Un test vérifie que chaque fonction du moteur est ici.
 */
export interface FicheFonction {
  nom: string;
  famille: string;
  args: { nom: string; facultatif: boolean; repete: boolean }[];
  aide: string;
  dit?: string;
}
const FAMILLES: [string, string][] = [
  ["Les plus utiles", `
SOMME|nombre1;[nombre2];…|Additionne des nombres ou des plages.|la somme de {*}
MOYENNE|nombre1;[nombre2];…|Fait la moyenne ; les cases vides et les textes ne comptent pas.|la moyenne de {*}
SI|test;valeur si vrai;[valeur si faux]|Choisit entre deux résultats selon qu'une condition est remplie ou non.|si {1} : {2}[ ; sinon : {3}]
RECHERCHEX|valeur cherchée;plage où chercher;plage à rapporter;[si non trouvé];[correspondance];[sens]|Cherche une valeur dans une colonne (ou une ligne) et rapporte ce qui se trouve en face, dans une autre.|la valeur de {3} en face de {1} dans {2}[ (ou {4} si rien n'est trouvé)]
NB.SI|plage;critère|Compte les cases qui remplissent une condition : "Primaire", ">24", "École*".|le nombre de cases de {1} qui valent {2}
SOMME.SI|plage;critère;[plage à additionner]|Additionne seulement les lignes qui remplissent une condition.|la somme[ de {3}] pour les lignes où {1} vaut {2}
SIERREUR|valeur;valeur si erreur|Remplace une erreur (#N/A, #DIV/0!…) par ce que vous voulez.|{1}, ou {2} en cas d'erreur
NB|valeur1;[valeur2];…|Compte les cases qui contiennent un nombre.|combien de nombres dans {*}
NBVAL|valeur1;[valeur2];…|Compte les cases qui ne sont pas vides.|combien de cases remplies dans {*}
MAX|nombre1;[nombre2];…|Donne le plus grand nombre.|le plus grand de {*}
MIN|nombre1;[nombre2];…|Donne le plus petit nombre.|le plus petit de {*}
ARRONDI|nombre;nombre de décimales|Arrondit au plus proche ; 0 pour un entier, -1 pour la dizaine.|{1}, arrondi (chiffres après la virgule : {2})
AUJOURDHUI||Donne la date du jour ; elle change chaque jour.|la date du jour
`],
  ["Conditions", `
SI.CONDITIONS|test1;résultat1;[test2];[résultat2];…|Essaie plusieurs conditions dans l'ordre et donne le résultat de la première qui est vraie. Finissez par VRAI pour « dans tous les autres cas ».
SI.MULTIPLE|valeur;cas1;résultat1;[cas2];[résultat2];…|Compare une valeur à une liste de cas ; un dernier résultat, seul, sert quand aucun ne convient.
SI.NON.DISP|valeur;valeur si non trouvé|Remplace seulement l'erreur #N/A (« introuvable »), et laisse voir les autres.|{1}, ou {2} si c'est introuvable
ET|test1;[test2];…|Vrai si toutes les conditions sont vraies.|{*:et}
OU|test1;[test2];…|Vrai si au moins une condition est vraie.|{*:ou}
OUX|test1;[test2];…|Vrai si un nombre impair de conditions sont vraies (l'une ou l'autre, pas les deux).
NON|test|Inverse vrai et faux.|il est faux que {1}
VRAI||La valeur VRAI.|vrai
FAUX||La valeur FAUX.|faux
CHOISIR|numéro;valeur1;[valeur2];…|Donne la valeur dont on indique le numéro d'ordre.|la valeur numéro {1} d'une liste
LET|nom1;valeur1;calcul;…|Donne un nom à un résultat intermédiaire, pour ne l'écrire qu'une fois.
LAMBDA|paramètre;calcul;…|Fabrique une petite fonction, à utiliser avec MAP, REDUCE…
`],
  ["Compter et additionner", `
NB.SI.ENS|plage1;critère1;[plage2];[critère2];…|Compte les lignes qui remplissent plusieurs conditions à la fois.|{*:compte}
SOMME.SI.ENS|plage à additionner;plage1;critère1;[plage2];[critère2];…|Additionne les lignes qui remplissent plusieurs conditions à la fois.|{*:somme}
MOYENNE.SI|plage;critère;[plage à moyenner]|Fait la moyenne des lignes qui remplissent une condition.|la moyenne[ de {3}] pour les lignes où {1} vaut {2}
MOYENNE.SI.ENS|plage à moyenner;plage1;critère1;[plage2];[critère2];…|Fait la moyenne des lignes qui remplissent plusieurs conditions.|{*:moyenne}
MAX.SI.ENS|plage;plage1;critère1;[plage2];[critère2];…|Le plus grand nombre parmi les lignes qui remplissent les conditions.|{*:max}
MIN.SI.ENS|plage;plage1;critère1;[plage2];[critère2];…|Le plus petit nombre parmi les lignes qui remplissent les conditions.|{*:min}
NB.VIDE|plage|Compte les cases vides.|combien de cases vides dans {1}
SOMMEPROD|plage1;[plage2];…|Multiplie ligne par ligne, puis additionne le tout (effectifs × coût, par exemple).|la somme des produits, ligne par ligne, de {*}
SOUS.TOTAL|numéro de calcul;plage1;[plage2];…|Un total qui ignore les lignes filtrées : 9 pour la somme, 1 la moyenne, 3 le nombre, 109 pour ignorer aussi les lignes masquées.|le total de {2}, sans les lignes filtrées
AGREGAT|numéro de calcul;option;plage;[rang]|Comme SOUS.TOTAL, avec le choix d'ignorer aussi les erreurs (option 6).
PRODUIT|nombre1;[nombre2];…|Multiplie des nombres.|le produit de {*}
SOMME.CARRES|nombre1;[nombre2];…|Additionne les carrés des nombres.
SOMME.X2MY2|plage x;plage y|Somme des différences de carrés.
SOMME.X2PY2|plage x;plage y|Somme des sommes de carrés.
SOMME.XMY2|plage x;plage y|Somme des carrés des différences.
AVERAGEA|valeur1;[valeur2];…|Moyenne où un texte compte pour zéro et VRAI pour un.
MAXA|valeur1;[valeur2];…|Le plus grand, en comptant les textes pour zéro et VRAI pour un.
MINA|valeur1;[valeur2];…|Le plus petit, en comptant les textes pour zéro et VRAI pour un.
FREQUENCE|données;bornes|Compte combien de nombres tombent dans chaque tranche ; le résultat remplit plusieurs cases.
`],
  ["Rechercher", `
RECHERCHEV|valeur cherchée;tableau;numéro de colonne;[valeur proche]|Cherche dans la première colonne d'un tableau et rapporte la colonne indiquée. Mettez FAUX à la fin pour une recherche exacte ; RECHERCHEX est plus simple.|la valeur de la colonne n° {3} de {2}, sur la ligne où se trouve {1}
RECHERCHEH|valeur cherchée;tableau;numéro de ligne;[valeur proche]|Comme RECHERCHEV, mais cherche dans la première ligne.|la valeur de la ligne n° {3} de {2}, dans la colonne où se trouve {1}
RECHERCHE|valeur cherchée;plage où chercher;[plage à rapporter]|Recherche ancienne, dans une liste triée. Préférez RECHERCHEX.|la valeur[ de {3}] en face de {1} dans {2} (liste triée)
INDEX|plage;numéro de ligne;[numéro de colonne]|Donne la case située à une ligne et une colonne d'une plage.|la ligne n° {2} de {1}[, colonne n° {3}]
EQUIV|valeur cherchée;plage;[type]|Donne la position d'une valeur dans une colonne ; mettez 0 à la fin pour une recherche exacte.|la position de {1} dans {2}
EQUIVX|valeur cherchée;plage;[correspondance];[sens]|Donne la position exacte d'une valeur dans une colonne ou une ligne.|la position de {1} dans {2}
DECALER|départ;lignes;colonnes;[hauteur];[largeur]|Désigne une plage à une certaine distance d'une case.
INDIRECT|texte;[A1]|Transforme un texte (« B4 ») en référence à cette case.|la case dont l'adresse est écrite dans {1}
LIGNE|[référence]|Donne un numéro de ligne.|le numéro de ligne[ de {1}]
COLONNE|[référence]|Donne un numéro de colonne.|le numéro de colonne[ de {1}]
LIGNES|plage|Combien de lignes dans une plage.|le nombre de lignes de {1}
COLONNES|plage|Combien de colonnes dans une plage.|le nombre de colonnes de {1}
ADRESSE|ligne;colonne;[type];[A1];[feuille]|Écrit l'adresse d'une case, en texte.
FEUILLE|[valeur]|Donne le numéro d'une feuille.
FEUILLES|[référence]|Donne le nombre de feuilles.
LIEN_HYPERTEXTE|adresse;[texte affiché]|Crée un lien vers une page ou un fichier.|un lien vers {1}
`],
  ["Listes qui se remplissent seules", `
FILTRE|tableau;condition;[si vide]|Rapporte seulement les lignes qui remplissent une condition : =FILTRE(A2:F40;D2:D40="Primaire").|les lignes de {1} pour lesquelles {2}[ ; s'il n'y en a pas, {3}]
TRIER|tableau;[colonne];[ordre];[par colonne]|Rapporte un tableau trié ; ordre 1 croissant, -1 décroissant.|{1}, trié[ selon sa colonne n° {2}]
TRIERPAR|tableau;plage1;[ordre1];[plage2];[ordre2];…|Trie un tableau d'après une autre plage.|{1}, trié d'après {2}
UNIQUE|plage;[par colonne];[une seule fois]|Rapporte la liste sans les doublons.|{1}, sans les doublons
SEQUENCE|lignes;[colonnes];[début];[pas]|Fabrique une suite de nombres.|une suite de {1} nombres
TRANSPOSE|tableau|Échange lignes et colonnes.|{1}, lignes et colonnes échangées
PRENDRE|tableau;lignes;[colonnes]|Garde les premières lignes (ou les dernières, avec un nombre négatif).|les {2} premières lignes de {1}
EXCLURE|tableau;lignes;[colonnes]|Retire les premières lignes (ou les dernières, avec un nombre négatif).|{1}, sans ses {2} premières lignes
CHOISIRLIGNES|tableau;ligne1;[ligne2];…|Rapporte les lignes indiquées par leur numéro.
CHOISIRCOLS|tableau;colonne1;[colonne2];…|Rapporte les colonnes indiquées par leur numéro.
ASSEMB.V|tableau1;[tableau2];…|Met des tableaux l'un sous l'autre.|{*}, l'un sous l'autre
ASSEMB.H|tableau1;[tableau2];…|Met des tableaux côte à côte.|{*}, côte à côte
DANSCOL|tableau;[ignorer];[par colonne]|Met tout un tableau dans une seule colonne.
DANSLIGNE|tableau;[ignorer];[par colonne]|Met tout un tableau dans une seule ligne.
ORGA.LIGNES|liste;taille;[remplissage]|Range une liste en lignes de la longueur voulue.
ORGA.COLS|liste;taille;[remplissage]|Range une liste en colonnes de la hauteur voulue.
ETENDRE|tableau;lignes;[colonnes];[remplissage]|Agrandit un tableau jusqu'à la taille voulue.
TABLEAU.ALEAT|[lignes];[colonnes];[min];[max];[entier]|Fabrique un tableau de nombres au hasard.
MAP|tableau;…;fonction|Applique une fonction LAMBDA à chaque case.
REDUCE|[départ];tableau;fonction|Accumule un résultat en parcourant un tableau.
SCAN|[départ];tableau;fonction|Comme REDUCE, en montrant chaque étape.
BYROW|tableau;fonction|Applique une fonction LAMBDA à chaque ligne.
BYCOL|tableau;fonction|Applique une fonction LAMBDA à chaque colonne.
MAKEARRAY|lignes;colonnes;fonction|Fabrique un tableau, case par case.
`],
  ["Texte", `
CONCAT|texte1;[texte2];…|Met des textes bout à bout. Le signe & fait la même chose : =A2&" "&B2.|{*}, bout à bout
CONCATENER|texte1;[texte2];…|Met des textes bout à bout.|{*}, bout à bout
JOINDRE.TEXTE|séparateur;ignorer les vides;texte1;[texte2];…|Réunit des textes en glissant un séparateur entre eux.|{3} réunis, séparés par {1}
FRACTIONNER.TEXTE|texte;séparateur de colonnes;[séparateur de lignes];[ignorer les vides];[casse];[remplissage]|Découpe un texte à chaque séparateur, une case par morceau.|{1}, découpé à chaque {2}
GAUCHE|texte;[nombre]|Garde les premiers caractères.|les {2} premiers caractères de {1}
DROITE|texte;[nombre]|Garde les derniers caractères.|les {2} derniers caractères de {1}
STXT|texte;début;nombre|Extrait un morceau du milieu d'un texte.|{3} caractères de {1}, à partir du n° {2}
TEXTE.AVANT|texte;séparateur;[occurrence];[casse];[jusqu'à la fin];[si non trouvé]|Garde ce qui précède un séparateur.|ce qui précède {2} dans {1}
TEXTE.APRES|texte;séparateur;[occurrence];[casse];[jusqu'à la fin];[si non trouvé]|Garde ce qui suit un séparateur.|ce qui suit {2} dans {1}
MAJUSCULE|texte|Met tout en majuscules.|{1} en majuscules
MINUSCULE|texte|Met tout en minuscules.|{1} en minuscules
NOMPROPRE|texte|Met une majuscule à chaque mot.|{1}, une majuscule à chaque mot
SUPPRESPACE|texte|Retire les espaces en trop, au début, à la fin et entre les mots.|{1}, sans les espaces en trop
EPURAGE|texte|Retire les caractères invisibles.
SUBSTITUE|texte;ancien;nouveau;[occurrence]|Remplace un texte par un autre, partout où il apparaît.|{1}, où {2} est remplacé par {3}
REMPLACER|texte;début;nombre;nouveau|Remplace des caractères d'après leur position.
NBCAR|texte|Compte les caractères.|le nombre de caractères de {1}
TROUVE|texte cherché;texte;[début]|Donne la position d'un texte dans un autre ; majuscules et minuscules comptent.|la position de {1} dans {2}
CHERCHE|texte cherché;texte;[début]|Donne la position d'un texte dans un autre, sans tenir compte des majuscules ; accepte * et ?.|la position de {1} dans {2}
EXACT|texte1;texte2|Vrai si deux textes sont rigoureusement identiques.|{1} et {2} sont identiques
REPT|texte;nombre|Répète un texte.
TEXTE|valeur;format|Écrit un nombre ou une date dans le format voulu, en texte : =TEXTE(A2;"jj/mm/aaaa").|{1}, écrit au format {2}
CNUM|texte|Transforme en nombre un nombre écrit comme du texte.|{1}, lu comme un nombre
VALEURNOMBRE|texte;[décimale];[milliers]|Transforme un texte en nombre, en précisant les séparateurs.
CTXT|nombre;[décimales];[sans séparateur]|Écrit un nombre arrondi, en texte.
DEVISE|nombre;[décimales]|Écrit un montant en euros, en texte.
CAR|nombre|Le caractère qui porte ce numéro ; CAR(10) est un retour à la ligne.
CODE|texte|Le numéro du premier caractère.
UNICAR|nombre|Le caractère Unicode qui porte ce numéro.
UNICODE|texte|Le numéro Unicode du premier caractère.
T|valeur|Garde un texte, et rend un vide pour le reste.
TABLEAU.EN.TEXTE|tableau;[format]|Écrit tout un tableau dans un seul texte.
URLENCODAGE|texte|Prépare un texte pour une adresse internet.
`],
  ["Dates et heures", `
MAINTENANT||Donne la date et l'heure du moment.|la date et l'heure du moment
DATE|année;mois;jour|Fabrique une date.|la date du {3}/{2}/{1}
ANNEE|date|L'année d'une date.|l'année de {1}
MOIS|date|Le mois d'une date, de 1 à 12.|le mois de {1}
JOUR|date|Le jour du mois.|le jour de {1}
JOURSEM|date;[type]|Le jour de la semaine ; avec le type 2, lundi vaut 1.|le jour de la semaine de {1}
NO.SEMAINE|date;[type]|Le numéro de la semaine dans l'année.
NO.SEMAINE.ISO|date|Le numéro de semaine en usage en France.|le numéro de semaine de {1}
DATEDIF|début;fin;unité|L'écart entre deux dates : "y" en années, "m" en mois, "d" en jours. Pratique pour un âge.|l'écart entre {1} et {2}
JOURS|fin;début|Combien de jours entre deux dates.|le nombre de jours entre {2} et {1}
NB.JOURS.OUVRES|début;fin;[jours fériés]|Combien de jours travaillés (lundi à vendredi) entre deux dates.|le nombre de jours ouvrés entre {1} et {2}
NB.JOURS.OUVRES.INTL|début;fin;[jours de repos];[jours fériés]|Comme NB.JOURS.OUVRES, en choisissant les jours de repos.
SERIE.JOUR.OUVRE|départ;jours;[jours fériés]|La date située un certain nombre de jours ouvrés plus tard.|{2} jours ouvrés après {1}
SERIE.JOUR.OUVRE.INTL|départ;jours;[jours de repos];[jours fériés]|Comme SERIE.JOUR.OUVRE, en choisissant les jours de repos.
MOIS.DECALER|départ;mois|La même date, un certain nombre de mois plus tard.|{1}, {2} mois plus tard
FIN.MOIS|départ;mois|Le dernier jour d'un mois ; 0 pour le mois même.|le dernier jour du mois, {2} mois après {1}
JOURS360|début;fin;[méthode]|Écart en jours sur une année de 360 jours.
FRACTION.ANNEE|début;fin;[base]|La part d'année entre deux dates.
DATEVAL|texte|Transforme en date une date écrite comme du texte.|{1}, lu comme une date
HEURE|heure|L'heure, de 0 à 23.
MINUTE|heure|Les minutes.
SECONDE|heure|Les secondes.
TEMPS|heures;minutes;secondes|Fabrique une heure.
TEMPSVAL|texte|Transforme en heure une heure écrite comme du texte.
`],
  ["Arrondir et calculer", `
ARRONDI.SUP|nombre;nombre de décimales|Arrondit toujours vers le haut.|{1}, arrondi au-dessus
ARRONDI.INF|nombre;nombre de décimales|Arrondit toujours vers le bas.|{1}, arrondi au-dessous
ENT|nombre|Garde la partie entière (l'entier juste en dessous).|la partie entière de {1}
TRONQUE|nombre;[décimales]|Coupe les décimales sans arrondir.
ARRONDI.AU.MULTIPLE|nombre;multiple|Arrondit au multiple le plus proche (au quart : 0,25).|{1}, arrondi au multiple de {2} le plus proche
PLAFOND|nombre;multiple|Arrondit au multiple supérieur.
PLANCHER|nombre;multiple|Arrondit au multiple inférieur.
PLAFOND.MATH|nombre;[multiple];[mode]|Arrondit au multiple supérieur.
PLANCHER.MATH|nombre;[multiple];[mode]|Arrondit au multiple inférieur.
PLAFOND.PRECIS|nombre;[multiple]|Arrondit au multiple supérieur, quel que soit le signe.
ISO.PLAFOND|nombre;[multiple]|Arrondit au multiple supérieur, quel que soit le signe.
PLANCHER.PRECIS|nombre;[multiple]|Arrondit au multiple inférieur, quel que soit le signe.
PAIR|nombre|Arrondit à l'entier pair supérieur.
IMPAIR|nombre|Arrondit à l'entier impair supérieur.
EST.PAIR|nombre|Vrai si le nombre est pair.|{1} est pair
EST.IMPAIR|nombre|Vrai si le nombre est impair.|{1} est impair
ABS|nombre|Retire le signe moins.|{1}, sans son signe
MOD|nombre;diviseur|Le reste d'une division.|le reste de {1} divisé par {2}
QUOTIENT|nombre;diviseur|La partie entière d'une division.|combien de fois {2} entre dans {1}
PUISSANCE|nombre;exposant|Élève un nombre à une puissance.|{1} à la puissance {2}
RACINE|nombre|La racine carrée.|la racine carrée de {1}
SIGNE|nombre|1, 0 ou -1 selon le signe.
PGCD|nombre1;[nombre2];…|Le plus grand diviseur commun.
PPCM|nombre1;[nombre2];…|Le plus petit multiple commun.
ALEA||Un nombre au hasard entre 0 et 1.|un nombre au hasard entre 0 et 1
ALEA.ENTRE.BORNES|min;max|Un entier au hasard entre deux bornes.|un entier au hasard entre {1} et {2}
FACT|nombre|La factorielle.
COMBIN|ensemble;taille|Le nombre de combinaisons.
PERMUTATION|ensemble;taille|Le nombre d'arrangements.
PI||Le nombre π.|π
EXP|nombre|L'exponentielle.
LN|nombre|Le logarithme népérien.
LOG|nombre;[base]|Le logarithme ; base 10 par défaut.
LOG10|nombre|Le logarithme en base 10.
ROMAIN|nombre;[forme]|Écrit un nombre en chiffres romains.
ARABE|texte|Lit un nombre en chiffres romains.
BASE|nombre;base;[longueur]|Écrit un nombre dans une autre base.
DECIMAL|texte;base|Lit un nombre écrit dans une autre base.
N|valeur|Transforme en nombre ; un texte vaut zéro.
`],
  ["Statistiques", `
MEDIANE|nombre1;[nombre2];…|La valeur du milieu : autant de nombres au-dessus qu'au-dessous.|la médiane de {*}
RANG|nombre;plage;[ordre]|Le classement d'un nombre dans une liste (1 pour le plus grand).|le classement de {1} dans {2}
EQUATION.RANG|nombre;plage;[ordre]|Le classement d'un nombre dans une liste (1 pour le plus grand).|le classement de {1} dans {2}
MOYENNE.RANG|nombre;plage;[ordre]|Le classement, avec un rang moyen pour les ex æquo.
GRANDE.VALEUR|plage;rang|Le deuxième, le troisième plus grand nombre…|le n° {2} des plus grands de {1}
PETITE.VALEUR|plage;rang|Le deuxième, le troisième plus petit nombre…|le n° {2} des plus petits de {1}
QUARTILE|plage;quart|Le quartile : 1, 2 (médiane) ou 3.
QUARTILE.INCLURE|plage;quart|Le quartile : 1, 2 (médiane) ou 3.
QUARTILE.EXCLURE|plage;quart|Le quartile, bornes exclues.
CENTILE|plage;part|La valeur sous laquelle se trouve une part des nombres (0,9 pour 90 %).
CENTILE.INCLURE|plage;part|La valeur sous laquelle se trouve une part des nombres (0,9 pour 90 %).
CENTILE.EXCLURE|plage;part|Le centile, bornes exclues.
ECARTYPE.PEARSON|nombre1;[nombre2];…|L'écart type d'une population entière.
ECARTYPE.STANDARD|nombre1;[nombre2];…|L'écart type estimé d'après un échantillon.
ECARTYPE|nombre1;[nombre2];…|L'écart type d'un échantillon (nom ancien).
ECARTYPEP|nombre1;[nombre2];…|L'écart type d'une population (nom ancien).
VAR.P.N|nombre1;[nombre2];…|La variance d'une population entière.
VAR.S|nombre1;[nombre2];…|La variance estimée d'après un échantillon.
VAR|nombre1;[nombre2];…|La variance d'un échantillon (nom ancien).
VAR.P|nombre1;[nombre2];…|La variance d'une population (nom ancien).
SOMME.CARRES.ECARTS|nombre1;[nombre2];…|La somme des carrés des écarts à la moyenne.
ECART.MOYEN|nombre1;[nombre2];…|L'écart moyen à la moyenne.
MODE|nombre1;[nombre2];…|Le nombre le plus fréquent (nom ancien).
MODE.SIMPLE|nombre1;[nombre2];…|Le nombre le plus fréquent.|le nombre le plus fréquent de {*}
MODE.MULTIPLE|nombre1;[nombre2];…|Tous les nombres les plus fréquents.
MOYENNE.GEOMETRIQUE|nombre1;[nombre2];…|La moyenne géométrique.
MOYENNE.HARMONIQUE|nombre1;[nombre2];…|La moyenne harmonique.
MOYENNE.REDUITE|plage;part|La moyenne sans les valeurs extrêmes.
COEFFICIENT.CORRELATION|plage1;plage2|À quel point deux séries évoluent ensemble (de -1 à 1).
PEARSON|plage1;plage2|Le coefficient de corrélation.
COEFFICIENT.DETERMINATION|plage y;plage x|Le carré de la corrélation.
PENTE|plage y;plage x|La pente de la droite de tendance.
ORDONNEE.ORIGINE|plage y;plage x|Le point de départ de la droite de tendance.
PREVISION|x;plage y;plage x|Prolonge une tendance (nom ancien).
PREVISION.LINEAIRE|x;plage y;plage x|Prolonge une tendance en ligne droite.|la valeur prévue pour {1}, d'après {2} et {3}
COVARIANCE|plage1;plage2|La covariance (nom ancien).
COVARIANCE.PEARSON|plage1;plage2|La covariance d'une population.
COVARIANCE.STANDARD|plage1;plage2|La covariance d'un échantillon.
LOI.NORMALE.N|x;moyenne;écart type;cumulé|La loi normale.
LOI.NORMALE|x;moyenne;écart type;cumulé|La loi normale (nom ancien).
LOI.NORMALE.INVERSE.N|probabilité;moyenne;écart type|L'inverse de la loi normale.
LOI.NORMALE.INVERSE|probabilité;moyenne;écart type|L'inverse de la loi normale (nom ancien).
LOI.NORMALE.STANDARD.N|z;cumulé|La loi normale centrée réduite.
LOI.NORMALE.STANDARD|z|La loi normale centrée réduite (nom ancien).
LOI.NORMALE.STANDARD.INVERSE.N|probabilité|L'inverse de la loi centrée réduite.
LOI.NORMALE.STANDARD.INVERSE|probabilité|L'inverse de la loi centrée réduite (nom ancien).
CENTREE.REDUITE|x;moyenne;écart type|Ramène une valeur à une échelle commune.
`],
  ["Vérifier une case", `
ESTVIDE|valeur|Vrai si la case est vide.|{1} est vide
ESTNUM|valeur|Vrai si c'est un nombre (ou une date).|{1} est un nombre
ESTTEXTE|valeur|Vrai si c'est un texte.|{1} est un texte
ESTNONTEXTE|valeur|Vrai si ce n'est pas un texte.
ESTLOGIQUE|valeur|Vrai si c'est VRAI ou FAUX.
ESTERREUR|valeur|Vrai si c'est une erreur.|{1} est une erreur
ESTERR|valeur|Vrai si c'est une erreur autre que #N/A.
ESTNA|valeur|Vrai si c'est #N/A (introuvable).|{1} est introuvable (#N/A)
ESTREF|valeur|Vrai si c'est une référence.
ESTFORMULE|case|Vrai si la case contient une formule.
ISOMITTED|paramètre|Vrai si un paramètre de LAMBDA manque.
NA||L'erreur #N/A, pour dire « non disponible ».
TYPE|valeur|Le genre de valeur, en numéro.
TYPE.ERREUR|erreur|Le genre d'erreur, en numéro.
`],
  ["Finances", `
VPM|taux;nombre de versements;montant;[valeur finale];[début]|Le versement régulier d'un emprunt.
VC|taux;nombre de versements;versement;[valeur actuelle];[début]|La valeur future d'un placement.
VA|taux;nombre de versements;versement;[valeur future];[début]|La valeur actuelle d'un placement.
NPM|taux;versement;valeur actuelle;[valeur finale];[début]|Le nombre de versements.
TAUX|nombre de versements;versement;valeur actuelle;[valeur finale];[début];[estimation]|Le taux d'un emprunt.
INTPER|taux;période;nombre de versements;montant;[valeur finale];[début]|La part d'intérêts d'un versement.
PRINCPER|taux;période;nombre de versements;montant;[valeur finale];[début]|La part de capital d'un versement.
AMORLIN|coût;valeur finale;durée|L'amortissement annuel, à parts égales.
VAN|taux;valeur1;[valeur2];…|La valeur actuelle nette.
TRI|valeurs;[estimation]|Le taux de rentabilité interne. Pour trier des lignes, voyez TRIER.
VAN.PAIEMENTS|taux;valeurs;dates|La valeur actuelle nette à des dates données.
TRI.PAIEMENTS|valeurs;dates;[estimation]|Le taux de rentabilité à des dates données.
`],
  ["Géométrie et matrices", `
DEGRES|angle|Des radians aux degrés.
RADIANS|angle|Des degrés aux radians.
SIN|angle|Le sinus.
COS|angle|Le cosinus.
TAN|angle|La tangente.
ASIN|nombre|L'arc sinus.
ACOS|nombre|L'arc cosinus.
ATAN|nombre|L'arc tangente.
ATAN2|x;y|L'angle vers un point.
SINH|nombre|Le sinus hyperbolique.
COSH|nombre|Le cosinus hyperbolique.
TANH|nombre|La tangente hyperbolique.
ASINH|nombre|L'inverse du sinus hyperbolique.
ACOSH|nombre|L'inverse du cosinus hyperbolique.
ATANH|nombre|L'inverse de la tangente hyperbolique.
COT|angle|La cotangente.
SEC|angle|La sécante.
CSC|angle|La cosécante.
RACINE.PI|nombre|La racine carrée de nombre × π.
PRODUITMAT|matrice1;matrice2|Le produit de deux matrices.
MATRICE.UNITAIRE|taille|La matrice unité.
DETERMAT|matrice|Le déterminant.
INVERSEMAT|matrice|La matrice inverse.
`],
];

export const CATALOGUE: FicheFonction[] = FAMILLES.flatMap(([famille, t]) =>
  t.trim().split("\n").map((ligne) => {
    const [nom, args, aide, dit] = ligne.split("|");
    const as = args ? args.split(";") : [];
    const repete = as.indexOf("…");
    const vrais = as.filter((a) => a !== "…");
    return {
      nom,
      famille,
      args: vrais.map((a, i) => ({ nom: a.replace(/^\[|\]$/g, ""), facultatif: a.startsWith("["), repete: repete >= 0 && i === vrais.length - 1 })),
      aide,
      dit,
    };
  }),
);
export const FAMILLES_FONCTIONS = FAMILLES.map(([f]) => f);
const PAR_NOM = new Map(CATALOGUE.map((f) => [f.nom, f]));
export const fiche = (nom: string) => PAR_NOM.get(nom.toUpperCase());

const nu = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
/** §CALCUL-CATALOGUE-CHERCHER — Les fonctions qui répondent à quelques mots : leur nom d'abord, puis leur explication. */
export function chercherFonctions(mots: string): FicheFonction[] {
  // « chercher » doit trouver « cherche » : on compare les débuts de mots, sans leurs terminaisons, ni petits mots.
  const q = nu(mots).split(/[\s,;'’]+/).filter((m) => m && !/^(le|la|les|un|une|des|de|du|d|l|a|au|en|et|ou|si l|dans|par|pour|sur|qui)$/.test(m)).map((m) => (m.length > 4 ? m.replace(/(er|ez|ent|es|ir|e|s|r)$/, "") : m));
  if (!q.length) return CATALOGUE;
  const note = (f: FicheFonction) => {
    const nom = nu(f.nom);
    const aide = nu(f.aide);
    let n = 0;
    for (const m of q) {
      const x = nom.startsWith(m) ? 4 : nom.includes(m) ? 3 : aide.includes(m) ? 1 : 0;
      if (!x) return 0;
      n += x;
    }
    return n + (f.famille === FAMILLES[0][0] ? 0.5 : 0);
  };
  return CATALOGUE.map((f) => ({ f, n: note(f) })).filter((x) => x.n).sort((a, b) => b.n - a.n).map((x) => x.f);
}
/** Les noms qui commencent par ces lettres (la liste qui s'ouvre en tapant). */
export function completer(debut: string): FicheFonction[] {
  const d = nu(debut);
  if (!d) return [];
  const un = CATALOGUE.filter((f) => nu(f.nom).startsWith(d));
  const deux = d.length > 1 ? CATALOGUE.filter((f) => !nu(f.nom).startsWith(d) && nu(f.nom).includes(d)) : [];
  // Les familles sont rangées de la plus courante à la plus rare.
  const rang = (f: FicheFonction) => FAMILLES_FONCTIONS.indexOf(f.famille);
  return [...un.sort((a, b) => Number(nu(b.nom) === d) - Number(nu(a.nom) === d) || rang(a) - rang(b)), ...deux].slice(0, 9);
}
