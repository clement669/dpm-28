# La matière de Pilotage DPM — guide pour la suite

Version 0.82.0. Styles : `src/styles/matiere.css` (§MATIERE), gestes : `src/lib/matiere.ts` (§MATIERE-GESTES),
composants : `src/components/Matiere.tsx` (§MATIERE-COMPOSANTS). La charte graphique complète (intentions,
couleurs, typographie, mouvement, ton) est dans le projet : « Charte graphique - DSFR augmente ».

## La règle

On ne réinvente pas une ombre, un flou ou un dégradé dans un écran. On choisit un **matériau** :

| Matériau | Classe | Composant | Pour |
| --- | --- | --- | --- |
| Surface posée | `.m-surface` | `<Surface>` | un bloc, une carte d'information |
| Surface vivante | `.m-surface-vivante` | `<Surface vivante as="button">` | une carte cliquable : reflet qui suit la souris, soulèvement, appui |
| Verre dense | `.m-verre` | `<Verre>` | une modale, un panneau latéral, une palette |
| Verre léger | `.m-verre-leger` | `<Verre leger>` | un menu, une bulle, un toast (réfractant dans le logiciel) |
| Relief | `.m-relief` | — | une touche qui n'est pas un `fr-btn` (poignée, pastille cliquable) |
| Creux | `.m-creux` | — | une zone de saisie qui n'est pas un `fr-input` |
| Galet | `.m-galet` | `<Galet teinte icone>` | la pastille d'icône des tuiles |
| Aimant | `.m-aimantable` | — | un bouton d'icône qui se penche vers la souris |
| Voile | `.m-voile` | — | le fond flouté derrière une modale |
| Arrivées | `.m-pose`, `.m-deplie` | — | une plaque qui se pose ; un menu qui se déplie |
| Piste | `.m-piste` | `<Piste>` | un groupe de choix (un seul actif) : rainure creusée, perle en relief qui glisse jusqu'au choix (`aria-pressed`, `aria-selected` ou `aria-checked` sur l'enfant actif) |
| Fantôme | `.m-fantome` | `<Fantome hauteur largeur>` | un emplacement qui attend ses données, traversé d'une lueur lente |

Les boutons DSFR (`fr-btn`, `fr-btn--secondary`), les champs (`fr-input`, `fr-select`), les étiquettes
(`fr-tag`), les interrupteurs (`fr-toggle` : bille qui roule et s'écrase à l'appui), les cases et boutons
radio (la coche se pose), la jauge `.progression`, les groupes historiques `.filtres`, `.bascule`,
`.cs-barre__periode` et `.segments` (perle qui glisse), et la fenêtre commune (`<Fenetre>`) reçoivent la
matière d'office : rien à faire.

Une classe historique (`.bloc`, `.tuile`, `.panneau`…) se rattache à un matériau en l'ajoutant à la liste
de sélecteurs du bon bloc de `matiere.css`, jamais en copiant ses ombres.

## Les jetons

Tout passe par des variables, réglées une fois pour le clair et une fois pour le sombre :
`--m-grain`, `--m-rebord`, `--m-filet`, `--m-ombre-repos` / `-survol` / `-flottant`, `--m-bombe`,
`--m-verre-fond` / `-dense`, `--m-verre-reflet`, `--m-verre-bord`, `--m-verre-flou`, `--m-voile`,
`--m-creux`, `--m-reflet`, `--m-doux` (courbe sans rebond), `--m-ressort` (courbe avec un léger dépassement).

## Le clavier et les sorties (0.86.0)

Tout ce qui s'ouvre au-dessus de la page se branche sur quatre crochets communs (`src/hooks`), jamais sur un
écouteur maison :

| Crochet | Repère | Pour |
| --- | --- | --- |
| `usePiegeFocus(ref, { initial, onEchap, nonModal })` | §PIEGE-FOCUS | Tab tourne dedans, focus rendu à la fermeture, Échap seulement pour l'élément du dessus ; `nonModal` : F6 entre et sort |
| `useSortie(onFermer)` → `[sortie, partir]` | §SORTIE-ANIMEE | poser la classe `--sortie` le temps de l'animation, puis fermer |
| `useGlisserPourFermer(ref, partir)` | §GLISSER-FERMER | ranger un panneau de droite en le poussant (deux doigts, doigt) ; `data-sans-glisse` sur une zone qui garde ses gestes |
| `usePastilleGlissante(ref, selecteur)` | §PASTILLE-GLISSANTE | une pastille douce qui glisse sous l'entrée survolée ou choisie au clavier (styles §MATIERE-PASTILLE) |

`<Fenetre>` et `<PanneauLateral>` les utilisent d'office ; les sorties sont dans `matiere.css` (§MATIERE-SORTIES).

## Les pièges connus

- **Verre dans du verre** : un élément à `backdrop-filter` enferme ses descendants (ils ne voient plus la
  page à travers eux). D'où l'en-tête dont le verre est porté par `::before`. Faire de même pour tout
  conteneur qui abrite un menu.
- **Réfraction** : seulement là où Chromium l'applique (logiciel, Edge, Chrome), signalé par
  `html.m-refraction`. Ailleurs, le dépoli simple suffit ; ne jamais en dépendre pour la lisibilité.
- **Lisibilité d'abord** : un verre qui porte du texte dense reste au moins à 0,9 d'opacité (`-dense`).
- **Sobriété** : tout mouvement s'arrête sous `prefers-reduced-motion`, tout verre devient opaque sous
  `prefers-reduced-transparency`, rien n'est imprimé (`@media print`).
- **Curseur** : on ne remplace pas le curseur de Windows (il porte les réglages d'accessibilité : taille,
  couleur) ; on soigne ce qu'il touche (aimant, reflet, appui, curseur de texte bleu France).

## La largeur des pages

Deux largeurs de contenu seulement, en jetons (`src/styles/app.css`, §STYLE-LARGEUR-PAGE) :
`--largeur-lecture` (78 rem, toutes les pages) et `--largeur-large` (106 rem, à partir de 1600 px, pour
les pages de listes, de tableaux et de tableaux de bord). Une page nouvelle garde la largeur de lecture ;
pour l'élargir, on l'ajoute à `PAGES_LARGES` dans `src/lib/largeurPage.ts` (§LARGEUR-PAGE), jamais par
un `max-width` posé à la main. Dans une page large, un texte d'introduction garde `.texte-intro` (48 rem).
