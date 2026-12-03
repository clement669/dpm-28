/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §PAUSE-BLAGUES — Le bouton « Une pause ? » : les blagues de la table Blagues, tirées sans répétition.
 *
 * Les blagues de départ ont été choisies avec l'équipe (charte d'expérience, 2 décembre 2026) ; les
 * « remplaçantes » sont livrées masquées, à activer dans Grist en décochant « Masquee ». Règle
 * intangible : l'humour s'exerce sur le système (budget, locaux, jargon, circulaires), jamais sur
 * les personnes. Et l'usage de ce bouton n'est tracé nulle part.
 */
import { Blague } from "../donnees/modele";
import { Agent } from "./agents";
import { Candidat } from "./tirage";

export interface BlagueInitiale {
  debut: string;
  milieu?: string;
  chute: string;
  theme: string;
  masquee?: boolean;
  plusSouventPour?: string[];
  /** Lot de contenus qui l'a apportée (1 par défaut). */
  lot?: number;
}

/** Dernier lot de blagues livré. Les documents plus anciens reçoivent les lots manquants. */
export const LOT_BLAGUES = 2;
export const CLE_LOT_BLAGUES = "LotBlagues";

export const BLAGUES_INITIALES: BlagueInitiale[] = [
  { theme: "Budget", debut: "Combien faut-il d'agents de la DSDEN pour changer une ampoule ?", milieu: "Un pour rédiger la demande, un pour la viser, un pour la signer…", chute: "… et un pour constater que la ligne budgétaire « ampoules » a disparu en 2019." },
  { theme: "Administration", debut: "Quelle est la différence entre un boomerang et une circulaire ?", milieu: "Le boomerang revient une fois.", chute: "La circulaire revient chaque année, avec une annexe en plus." },
  { theme: "Jargon", debut: "Comment reconnaît-on un agent de la DSDEN en vacances ?", chute: "Il demande le numéro UAI de la plage." },
  { theme: "Démographie", debut: "Comment appelle-t-on une classe de 2 élèves dans une école rurale ?", chute: "Une classe à option… fermeture." },
  { theme: "Budget", debut: "Ma plante de bureau est morte.", milieu: "J'ai demandé son remplacement.", chute: "On m'a répondu qu'une demande de vacation serait déposée pour son poste, dès que le budget le permettrait." },
  { theme: "Locaux", debut: "Il y a une fuite au plafond du bureau depuis 2019.", milieu: "On a fini par mettre un seau.", chute: "Le seau a maintenant son propre matricule d'agent." },
  { theme: "Locaux", debut: "Le radiateur du bureau a deux réglages.", milieu: "« Éteint »…", chute: "… et « éteint, mais bruyant »." },
  { theme: "Informatique", debut: "Pourquoi Excel a-t-il peur de la DSDEN ?", milieu: "Parce qu'on lui fait faire des RECHERCHEV dans des fichiers de 14 onglets…", chute: "… dont trois masqués et un qui s'appelle « NE PAS TOUCHER ».", plusSouventPour: ["Chef de division"] },
  { theme: "Informatique", debut: "Le fichier s'appelait « version définitive ».", milieu: "Puis « version définitive 2 ».", chute: "On en est à « version définitive VRAIMENT finale (bis) - copie »." },
  { theme: "Administration", debut: "Comment savoir si une réunion aurait pu être un simple mail ?", chute: "Elle a commencé par « je serai bref »." },
  { theme: "Carte scolaire", debut: "La carte scolaire, c'est comme Tetris.", milieu: "Quand une ligne est complète, elle disparaît.", chute: "Sauf qu'en ce moment, aucune ligne n'est complète… et ça disparaît quand même." },
  { theme: "Carte scolaire", debut: "Pourquoi nos prévisions d'effectifs sont-elles toujours justes ?", milieu: "Parce qu'on est très forts.", chute: "*(Et aussi parce qu'on les corrige en septembre.)*" },
  { theme: "Jargon", debut: "Un agent a essayé de passer une journée sans un seul acronyme.", milieu: "Il a tenu jusqu'à 9 h 07…", chute: "… le temps de croiser la SG en allant au CDEN, avec l'IA-DASEN, rencontrer les RS sans les IEN." },
  { theme: "Administration", debut: "Combien faut-il de signatures pour obtenir un stylo ?", milieu: "Trois.", chute: "Le problème, c'est qu'il faut un stylo pour la troisième." },
  { theme: "Informatique", debut: "Le nouvel ordinateur commandé en 2023 est enfin arrivé !", milieu: "Il démarre en 40 secondes.", chute: "Il ne lui reste plus que 1 247 mises à jour à installer." },
  { theme: "Démographie", debut: "Qu'est-ce qui va plus vite que la lumière ?", chute: "La rumeur d'une fermeture de classe dans une commune rurale." },
  { theme: "Budget", debut: "Bonne nouvelle : le budget de la division a doublé !", milieu: "Deux fois zéro, ça fait toujours zéro…", chute: "… mais dans le communiqué, c'est une hausse de 100 %." },
  { theme: "Administration", debut: "Pourquoi les dossiers urgents arrivent-ils toujours le vendredi à 16 h 45 ?", milieu: "Parce que jeudi, ils n'étaient pas urgents…", chute: "… juste oubliés." },
  { theme: "Jargon", debut: "Pourquoi l'Éducation nationale aime-t-elle autant les sigles ?", milieu: "Parce que ça économise l'encre.", chute: "C'est la seule économie qu'on n'a pas eu besoin de nous demander." },
  { theme: "Carte scolaire", debut: "En septembre, un élève de 6e manque à l'appel.", milieu: "Toute la DSDEN est mobilisée.", chute: "On l'a retrouvé : il était dans le tableau du collège voisin, une ligne plus bas." },
  { theme: "Locaux", debut: "Le télétravail, c'est formidable.", milieu: "On a le même ordinateur lent…", chute: "… mais au moins, il n'y a pas de fuite au plafond." },
  { theme: "Budget", debut: "La machine à café est le seul équipement du service à n'avoir jamais subi de restriction budgétaire.", milieu: "Normal…", chute: "… c'est nous qui la payons." },
  { theme: "Carte scolaire", debut: "Que dit un collège qui ferme à un collège qui ouvre à Châteaudun ?", milieu: "« Tu as mon nom, mon adresse et mes élèves ! »", chute: "« Normal : je suis toi, en plus grand… et avec un chauffage qui marche. »" },
  { theme: "Administration", debut: "Comment appelle-t-on un agent qui a terminé tous ses dossiers ?", chute: "Un agent qui n'a pas encore ouvert sa messagerie." },
  { theme: "Administration", debut: "J'ai proposé une idée géniale en réunion.", milieu: "Tout le monde a adoré.", chute: "On a créé un groupe de travail chargé de décider s'il fallait créer un groupe de travail." },
  { theme: "Budget", debut: "« Merci de me retourner ce tableau pour hier. »", milieu: "Pas de souci : à l'Éducation nationale, on maîtrise le voyage dans le temps.", chute: "On applique déjà la réforme de l'an prochain avec le budget de l'an dernier." },
  { theme: "Démographie", debut: "Les maternités ferment, les écoles ferment, les classes ferment.", milieu: "Une seule chose reste ouverte en permanence :", chute: "le ticket d'intervention pour la fuite du plafond." },
  { theme: "Démographie", debut: "Le DASEN veut un état des lieux pour demain 9 h.", milieu: "Pas de panique, on a l'habitude.", chute: "On reprend celui de l'an dernier, on change la date… et on applique −20 % à tous les chiffres." },
  { theme: "Locaux", debut: "Le bâtiment a enfin la climatisation !", milieu: "Elle s'appelle « ouvrir la fenêtre ».", chute: "Et en hiver, elle marche encore mieux." },
  { theme: "Budget", debut: "À la DPM, qu'est-ce qu'un « moyen supplémentaire » ?", chute: "Un moyen qu'on a retiré à quelqu'un d'autre." },
  { theme: "Budget", debut: "Pourquoi dit-on « Prospective et Moyens » ?", chute: "Parce que « Prospective sans moyens », ça faisait trop honnête." },
  { theme: "Carte scolaire", debut: "Pourquoi l'outil de sectorisation compte-t-il 4 300 lignes de code ?", chute: "Parce que « rue du Maréchal Leclerc » s'écrit de 4 299 façons différentes." },
  { theme: "Carte scolaire", debut: "Un parent appelle : « Mon fils ira dans quel collège ? »", milieu: "« Ça dépend : côté pair ou côté impair ? »", chute: "« Au 13 bis. » Trois réunions plus tard, on n'a toujours pas tranché." },
  { theme: "Locaux", debut: "Le chauffage du bâtiment connaît parfaitement le calendrier scolaire.", milieu: "Il prend ses vacances en même temps que les élèves…", chute: "… y compris en février." },
  { theme: "Administration", debut: "Pourquoi le CDEN dure-t-il si longtemps ?", milieu: "Parce que chacun a une déclaration préalable…", chute: "… y compris pour dire qu'il n'en a pas." },
  { theme: "Carte scolaire", debut: "Combien de chiffres après la virgule dans un effectif prévisionnel ?", milieu: "Aucun : un élève ne se coupe pas en deux.", chute: "Sauf en garde alternée, où il compte dans deux secteurs." },
  { theme: "Locaux", debut: "Le bureau compte un nouveau collègue depuis cet automne.", milieu: "Discret, toujours présent, jamais malade…", chute: "… c'est le champignon au-dessus de l'armoire." },
  { theme: "Budget", debut: "« On a des moyens pour la rentrée ? »", milieu: "« Oui : les mêmes que l'an dernier… »", chute: "« … moins ceux qu'on n'avait pas. »" },
  // Lot 8 (validées le 2 décembre 2026) : ajoutées aux documents existants par le lot de contenus n° 2.
  { lot: 2, theme: "Informatique", debut: "À quoi reconnaît-on un fichier Excel partagé de la division ?", milieu: "La première cellule dit « NE RIEN MODIFIER ».", chute: "Elle a déjà été modifiée par trois personnes, dont celle qui l'a écrite." },
  { lot: 2, theme: "Carte scolaire", debut: "L'imprimante du service n'imprime qu'en noir et blanc.", milieu: "Le chef voulait la carte scolaire avec les fermetures en rouge.", chute: "On lui a répondu qu'en gris, ça faisait moins peur aux maires." },
  // Remplaçantes : livrées masquées.
  { masquee: true, theme: "Jargon", debut: "À la DSDEN, on ne dit pas « je suis débordé ».", chute: "On dit « je suis en flux tendu sur un périmètre élargi »." },
  { masquee: true, theme: "Administration", debut: "La note au DASEN devait tenir sur une page.", milieu: "Elle a été retravaillée.", chute: "Elle tient désormais sur une page… plus cinq annexes." },
  { masquee: true, theme: "Démographie", debut: "Un maire appelle la DSDEN : « Pourquoi fermez-vous une classe chez moi ? »", milieu: "« Parce qu'il manque des élèves, monsieur le maire. »", chute: "« Ah. Et si je vous envoie le conseil municipal, ça compte ? »" },
  { masquee: true, theme: "Carte scolaire", debut: "Une voyante a postulé à la DPM.", milieu: "Elle prédisait les effectifs de rentrée à l'élève près.", chute: "Candidature refusée : elle ne voulait pas remplir le tableau Excel." },
  { masquee: true, theme: "Administration", debut: "Le photocopieur affichait « bourrage papier ».", milieu: "On a ouvert les trois trappes.", chute: "On y a trouvé une circulaire de 2011 qui n'avait jamais été appliquée." },
  { masquee: true, theme: "Administration", debut: "Quelle est la différence entre un projet et un dossier annuel ?", milieu: "Le projet a une date de fin.", chute: "Le dossier annuel aussi : l'année prochaine." },
  { masquee: true, theme: "Administration", debut: "En réunion, le chef demande : « Des questions ? »", milieu: "Silence total.", chute: "Puis, dans le couloir : quatorze questions." },
  { masquee: true, theme: "Carte scolaire", debut: "Pourquoi chaque tableau d'effectifs a-t-il une colonne « Observations » ?", chute: "Pour pouvoir y écrire « voir avec la mairie »." },
];

/**
 * §PAUSE-BLAGUES-INITIALES — Les blagues livrées avec l'outil, ajoutées une seule fois à un document.
 *
 * Blagues à ajouter : toutes à la création de la table, sinon celles des lots plus récents.
 */
export function actionsBlaguesInitiales(depuisLot = 0): unknown[][] {
  return BLAGUES_INITIALES.filter((b) => (b.lot ?? 1) > depuisLot).map((b) => [
    "AddRecord",
    "Blagues",
    null,
    { Debut: b.debut, Milieu: b.milieu ?? "", Chute: b.chute, Theme: b.theme, Masquee: Boolean(b.masquee), PlusSouventPour: b.plusSouventPour ? ["L", ...b.plusSouventPour] : null },
  ]);
}

export const idBlague = (b: Blague) => `b${b.id}`;

/** Blagues proposées à une personne : actives, pas rejetées par elle ; ×2 pour son rôle. */
export function candidatsBlagues(blagues: Blague[], moi: Agent | undefined, bof: string[]): Candidat[] {
  return blagues
    .filter((b) => b.active && (b.debut.trim() || b.chute.trim()) && !bof.includes(idBlague(b)))
    .map((b) => ({ id: idBlague(b), bonus: moi && b.plusSouventPour.includes(moi.role) ? 2 : 1 }));
}

/** *Italique* dans le texte d'une blague → morceaux à afficher. */
export function morceaux(texte: string): { texte: string; italique: boolean }[] {
  return texte.split(/(\*[^*]+\*)/).filter(Boolean).map((t) => (t.startsWith("*") && t.endsWith("*") ? { texte: t.slice(1, -1), italique: true } : { texte: t, italique: false }));
}
