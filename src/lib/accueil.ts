/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §ACCUEIL-MESSAGES — L'accueil personnalisé : message du jour, ligne sur le dossier en cours,
 * petites victoires, et résumé au retour d'une absence.
 *
 * C'est le cœur du lot 7, « l'humain d'abord ». Tout y obéit à la charte d'expérience : des mots
 * sincères, ancrés dans des faits, et jamais culpabilisants. Un retard s'y dit comme une
 * proposition, jamais comme un reproche ; une absence, comme un plaisir de retrouver la personne.
 *
 * La syntaxe des textes, à connaître avant d'en écrire de nouveaux :
 *   - [tu|vous] : tutoiement ou vouvoiement, selon le réglage de la personne ;
 *   - {masculin|féminin|neutre} : accord selon le genre du profil (neutre s'il n'est pas renseigné,
 *     et jamais de point médian : on reformule) ;
 *   - $nom : une valeur calculée ($n, $dossier, $tache, $quand, $vacances, $jours, $equipe, $pct…).
 * Le tutoiement est traité en premier : un accord peut donc contenir [tu|vous].
 *
 * Le tirage évite les répétitions (§ACCUEIL-TIRAGE) et favorise les messages qui collent au contexte
 * du jour : charge de la semaine, vacances qui approchent, rentrée, vendredi après-midi…
 */
import { Dossier, EntreeHistorique, Message, Situation, Tache } from "../donnees/modele";
import { Agent, estCheffeBureau, estChefDivision, normaliserEmail } from "./agents";
import { echeanceRelative, joursEntre } from "./dates";
import { dossierClos } from "./dossiers";
import { bureauxEncadres } from "./droits";
import { estClos } from "./referentiels";
import { defSituation } from "./situations";
import { Candidat } from "./tirage";
import type { Moment } from "./moments";

export type Genre = "m" | "f" | "n";

export function genreDe(a: Agent | undefined): Genre {
  if (a?.genre === "Masculin") return "m";
  if (a?.genre === "Féminin") return "f";
  return "n";
}

/**
 * §ACCUEIL-RENDRE — Applique la syntaxe des textes : tutoiement, accords, valeurs.
 *
 * Rend un texte : tutoiement, accords, valeurs.
 */
export function rendre(texte: string, genre: Genre, tutoiement: boolean, valeurs: Record<string, string | number> = {}): string {
  const i = { m: 0, f: 1, n: 2 }[genre];
  return texte
    .replace(/\[([^[\]]*)\]/g, (_t, c: string) => c.split("|")[tutoiement ? 0 : 1] ?? c)
    .replace(/\{([^{}]*)\}/g, (_t, c: string) => {
      const p = c.split("|");
      return p[i] ?? p[0];
    })
    .replace(/\$(\w+)/g, (t, k: string) => (k in valeurs ? String(valeurs[k]) : t));
}

const pluriel = (n: number, mot: string, motPluriel = `${mot}s`) => `${n} ${n > 1 ? motPluriel : mot}`;

/** Ce que l'outil sait de la journée de l'agent. */
export interface ContexteAccueil {
  role: "agent" | "cheffe" | "chef";
  moment: Moment;
  lundiMatin: boolean;
  rentree: boolean;
  echeancesAujourdhui: number;
  echeancesSemaine: number;
  retards: number;
  terminesSemaine: number;
  demandes: number;
  vacances: { nom: string; jours: number; enCours: boolean } | null;
  /** Encadrement : dossiers de son périmètre bouclés ces 7 jours, échéances tenues sur 30 jours. */
  equipe: { division: boolean; clos: number; tenues: number | null } | null;
}

export interface DefMessage {
  id: string;
  /** 1 sobre, 2 chaleureux, 3 pétillant. */
  ton: 1 | 2 | 3;
  texte: string;
  /** Moments où le message peut sortir (par défaut : la journée). */
  moments?: Moment[];
  /** Condition de contexte : le message est alors « contextuel » (favorisé au tirage). */
  si?: (c: ContexteAccueil) => boolean;
}

const encadrant = (c: ContexteAccueil) => c.role !== "agent";

export const MESSAGES: DefMessage[] = [
  // --- Génériques ---
  { id: "g1", ton: 2, texte: "Quel plaisir de [te|vous] voir !" },
  { id: "g2", ton: 1, texte: "[Ton|Votre] sérieux fait la différence, même quand ça ne se voit pas." },
  { id: "g3", ton: 2, texte: "[Tu es|Vous êtes] {le meilleur|la meilleure|une valeur sûre} pour démêler les dossiers compliqués." },
  { id: "g4", ton: 2, texte: "L'équipe a de la chance de [t'avoir|vous avoir]." },
  { id: "g5", ton: 2, texte: "Aujourd'hui encore, [tu vas|vous allez] faire avancer le service public. Rien que ça." },
  { id: "g6", ton: 1, texte: "Petit rappel : [ton|votre] travail compte, pour l'équipe comme pour les familles." },
  { id: "g7", ton: 3, texte: "Les dossiers n'ont qu'à bien se tenir : [tu es|vous êtes] là !" },
  { id: "g8", ton: 2, texte: "Une journée de plus à rendre l'administration un peu plus humaine. Merci !" },
  { id: "g9", ton: 3, texte: "[Ta|Votre] bonne humeur est contagieuse : l'équipe en redemande." },
  { id: "g10", ton: 1, texte: "On ne le dit pas assez : [tu fais|vous faites] du bon travail." },
  { id: "g11", ton: 3, texte: "Un café, un peu de concentration, et c'est parti : [tu as|vous avez] tout ce qu'il faut." },
  { id: "g12", ton: 1, texte: "Chaque dossier bouclé, c'est une rentrée mieux préparée pour des milliers d'élèves." },
  { id: "g13", ton: 2, texte: "[Tu as|Vous avez] le chic pour transformer les tableaux compliqués en décisions claires." },
  { id: "g14", ton: 2, texte: "[Tu es|Vous êtes] la preuve qu'on peut être efficace et à l'écoute." },
  { id: "g15", ton: 3, texte: "Ici, on ne compte pas les élèves sans [toi|vous]. Littéralement." },
  { id: "g16", ton: 1, texte: "La perfection n'est pas exigée, la bienveillance si. Y compris envers [toi-même|vous-même]." },
  { id: "g17", ton: 2, texte: "[Tu es|Vous êtes] {un collègue précieux|une collègue précieuse|une personne précieuse} pour l'équipe." },
  { id: "g18", ton: 3, texte: "Grand soleil sur [ta|votre] journée, quelle que soit la météo dehors (et dans les bureaux)." },
  { id: "g19", ton: 2, texte: "[Ton|Votre] expertise fait gagner un temps fou à toute la division." },
  { id: "g20", ton: 1, texte: "Merci d'être là. Vraiment." },
  { id: "g21", ton: 3, texte: "Les chiffres n'ont qu'à bien se tenir : [tu as|vous avez] l'œil." },
  { id: "g22", ton: 2, texte: "Le service public a de la chance : [tu es|vous êtes] de son côté." },
  // --- Selon la charge ---
  { id: "c1", ton: 1, si: (c) => c.echeancesSemaine === 0 && c.retards === 0, texte: "Aucune échéance cette semaine : le moment idéal pour avancer sur le fond, à [ton|votre] rythme." },
  { id: "c2", ton: 2, si: (c) => c.terminesSemaine >= 3, texte: "[Tu as|Vous avez] bouclé $termines ces 7 derniers jours. Belle cadence !" },
  { id: "c3", ton: 3, si: (c) => c.terminesSemaine >= 3, texte: "$termines bouclées en une semaine ? Quelle énergie ! 🔥" },
  { id: "c4", ton: 2, si: (c) => c.terminesSemaine >= 1 && c.echeancesSemaine <= 1 && c.retards === 0, texte: "[Tu as|Vous avez] bien avancé : la semaine devrait être calme." },
  { id: "c5", ton: 1, si: (c) => c.echeancesSemaine >= 4, texte: "Grosse semaine en vue : une chose après l'autre, [tu vas|vous allez] y arriver." },
  { id: "c6", ton: 2, si: (c) => c.echeancesSemaine >= 4, texte: "Semaine chargée ? Pas de panique : [tu en as|vous en avez] vu d'autres." },
  { id: "c7", ton: 2, si: (c) => c.echeancesAujourdhui >= 1, texte: "La journée s'annonce productive, et [tu as|vous avez] tout en main." },
  { id: "c8", ton: 1, si: (c) => c.retards > 0, texte: "Quelques dossiers ont pris du retard : rien d'insurmontable. Un pas après l'autre." },
  { id: "c9", ton: 2, si: (c) => c.demandes > 0, texte: "Des collègues comptent sur [toi|vous] : c'est qu'on [te|vous] fait confiance." },
  { id: "c10", ton: 2, si: (c) => !!c.vacances && !c.vacances.enCours && c.vacances.jours <= 7 && c.vacances.jours > 0, texte: "La journée s'annonce productive, mais c'est bientôt les vacances $vacances !" },
  { id: "c11", ton: 3, si: (c) => !!c.vacances && !c.vacances.enCours && c.vacances.jours <= 7 && c.vacances.jours > 1, texte: "Plus que $jours avant les vacances $vacances. On tient bon !" },
  { id: "c12", ton: 2, si: (c) => !!c.vacances?.enCours, texte: "Les élèves sont en vacances $vacances : le calme idéal pour avancer, ou pour en profiter aussi." },
  { id: "c13", ton: 2, si: (c) => c.lundiMatin, texte: "Nouvelle semaine, nouvelles réussites : [tu as|vous avez] la main !" },
  { id: "c14", ton: 1, si: (c) => c.rentree, texte: "C'est la rentrée, la période la plus intense de l'année. Toute l'équipe est dans le même bateau, et il flotte très bien." },
  // --- Encadrement ---
  { id: "e1", ton: 2, si: (c) => encadrant(c) && (c.equipe?.clos ?? 0) >= 1, texte: "$equipe a bouclé $clos cette semaine : bravo à toute l'équipe, et à [toi qui la guides|vous qui la guidez] !" },
  { id: "e2", ton: 2, si: (c) => encadrant(c) && (c.equipe?.tenues ?? 0) >= 80, texte: "$equipe a tenu $pct % de ses échéances ces 30 derniers jours. Belle maîtrise !" },
  { id: "e3", ton: 1, si: encadrant, texte: "Encadrer, c'est aussi protéger l'équipe. Merci de le faire si bien." },
  { id: "e4", ton: 2, si: encadrant, texte: "[Ton|Votre] équipe avance sereinement, et ce n'est pas un hasard." },
  { id: "e5", ton: 2, si: (c) => c.role === "chef", texte: "Une division qui avance, c'est d'abord un cap clair. Merci de le tenir." },
  // --- Moments ---
  { id: "v1", ton: 2, moments: ["vendredi"], texte: "Bientôt le week-end ! Encore un petit effort, la ligne d'arrivée est en vue." },
  { id: "v2", ton: 3, moments: ["vendredi"], texte: "Bientôt le week-end : le moment idéal pour fermer quelques onglets (au moins dans [ton|votre] navigateur)." },
  { id: "v3", ton: 1, moments: ["vendredi"], texte: "Bientôt le week-end. Belle semaine accomplie." },
  { id: "s1", ton: 2, moments: ["soir"], texte: "La journée est finie : les dossiers seront encore là demain, et [tu mérites ta|vous méritez votre] soirée." },
  { id: "s2", ton: 1, moments: ["soir"], texte: "La journée est terminée. Ce qui reste peut attendre demain." },
  { id: "s3", ton: 3, moments: ["soir"], texte: "[Va te reposer|Allez vous reposer] : c'est un ordre (bienveillant) de [ton|votre] outil de pilotage." },
  { id: "w1", ton: 1, moments: ["weekend"], texte: "C'est le week-end : rien ne presse ici. [Profites-en|Profitez-en] bien !" },
  { id: "w2", ton: 2, moments: ["weekend"], texte: "Juste un coup d'œil ? Promis, le reste attendra le prochain jour ouvré." },
];

/** Valeurs calculées pour les textes. */
export function valeursMessage(c: ContexteAccueil, tutoiement: boolean): Record<string, string | number> {
  const e = c.equipe;
  return {
    termines: pluriel(c.terminesSemaine, "tâche"),
    vacances: c.vacances?.nom ?? "",
    jours: c.vacances ? pluriel(c.vacances.jours, "jour") : "",
    equipe: e ? (e.division ? (tutoiement ? "Ta division" : "Votre division") : tutoiement ? "Ton bureau" : "Votre bureau") : "",
    clos: e ? pluriel(e.clos, "dossier") : "",
    pct: e?.tenues ?? "",
  };
}

/**
 * §ACCUEIL-CANDIDATS — Les messages du jour possibles, avec leur poids selon le contexte et le ton choisi.
 *
 * Candidats au tirage selon le moment, le ton choisi (1 à 3) et le contexte. Les messages
 * contextuels sont fortement favorisés (environ deux sur trois).
 */
export function candidats(c: ContexteAccueil, ton: number): Candidat[] {
  const duMoment = MESSAGES.filter((m) => (m.moments ?? ["journee"]).includes(c.moment));
  const pool = (duMoment.length ? duMoment : MESSAGES.filter((m) => !m.moments)).filter((m) => m.ton <= Math.max(1, ton) && (!m.si || m.si(c)));
  return pool.map((m) => ({ id: m.id, bonus: (m.si ? 4 : 1) * (m.ton === ton ? 1.5 : 1) }));
}

// ---------------------------------------------------------------------------
// Ligne sur le dossier en cours

export type Bilan = "avance" | "juste" | "attente" | "gros" | "retard" | "simple";

const FELICITATIONS: Record<Bilan, string[]> = {
  avance: [
    "Félicitations pour « $dossier », bouclé avec $ecart d'avance. Du grand art !",
    "« $dossier » est bouclé avec $ecart d'avance : [tu as|vous avez] géré ce dossier à merveille !",
  ],
  juste: ["« $dossier » est bouclé : c'était moins une, mais on y est arrivés !", "« $dossier » bouclé pile dans les temps. Quel sens du timing !"],
  attente: [
    "« $dossier » est bouclé malgré $attente d'attente ($qui) : chapeau !",
    "Il a fallu de la patience pour « $dossier » ($attente d'attente), mais c'est fait. Bravo !",
  ],
  gros: ["Gros dossier, mais {[te|vous] voilà débarrassé|[te|vous] voilà débarrassée|c'est derrière [toi|vous]} : « $dossier » est bouclé !"],
  retard: ["« $dossier » est bouclé : c'est fait, et c'est ce qui compte.", "« $dossier » est derrière [toi|vous]. Une bonne chose de faite !"],
  simple: ["Félicitations pour « $dossier » : [tu as|vous avez] géré ce dossier à merveille !", "« $dossier » est bouclé. Bien joué !"],
};

export interface LigneDossier {
  texte: string;
  dossier: number;
  /** Félicitations (clôture récente) ou rappel de la suite. */
  genre: "bravo" | "suite";
}

interface DonneesLigne {
  moi: Agent;
  dossiers: Dossier[];
  taches: Tache[];
  situations: Situation[];
  historique: EntreeHistorique[];
  jour: number;
  maintenant: number;
}

const J = 86400;

/** Bilan d'un dossier terminé, pour nuancer les félicitations. */
export function bilanCloture(d: Dossier, closLe: number, taches: Tache[], situations: Situation[]): { bilan: Bilan; ecart: number; attente: number; qui: string } {
  const jourClos = Math.floor(closLe / J) * J;
  const ecart = d.echeance === null ? 0 : joursEntre(jourClos, d.echeance);
  const externes = situations.filter((s) => s.dossier === d.id && defSituation(s.type).famille === "externe");
  const attente = Math.round(externes.reduce((t, s) => t + ((s.fin ?? closLe) - s.debut) / J, 0));
  const qui = externes.sort((a, b) => (b.fin ?? closLe) - b.debut - ((a.fin ?? closLe) - a.debut))[0]?.aupresExterne ?? "";
  const nbTaches = taches.filter((t) => t.dossier === d.id).length;
  const duree = d.creeLe ? (closLe - d.creeLe) / J : 0;
  let bilan: Bilan = "simple";
  if (d.echeance !== null && ecart < 0) bilan = "retard";
  else if (attente >= 7) bilan = "attente";
  else if (d.echeance !== null && ecart <= 1) bilan = "juste";
  else if (d.echeance !== null && ecart >= 3) bilan = "avance";
  else if (nbTaches >= 8 || duree >= 60) bilan = "gros";
  return { bilan, ecart, attente, qui };
}

/**
 * §ACCUEIL-DOSSIER-EN-COURS — La ligne sur le dossier en cours : félicitations nuancées après une clôture, sinon ce qui vient.
 *
 * Félicitations si un de mes dossiers a été terminé ces 3 derniers jours ; sinon, ce qui est
 * prévu aujourd'hui ou au plus court terme.
 */
export function ligneDossier(x: DonneesLigne, genre: Genre, tutoiement: boolean, hasard = Math.random): LigneDossier | null {
  const moi = normaliserEmail(x.moi.email);
  const clotures = x.historique
    .filter((e) => e.table === "Dossiers" && e.champ === "Avancement" && e.apres === "Terminé" && e.quand && x.maintenant - e.quand <= 3 * J)
    .sort((a, b) => (b.quand ?? 0) - (a.quand ?? 0));
  for (const e of clotures) {
    const d = x.dossiers.find((y) => y.id === e.ligne);
    if (!d || d.avancement !== "Terminé" || (d.responsable !== x.moi.id && normaliserEmail(e.par) !== moi)) continue;
    const b = bilanCloture(d, e.quand!, x.taches, x.situations);
    const modeles = FELICITATIONS[b.bilan];
    const texte = rendre(modeles[Math.floor(hasard() * modeles.length)], genre, tutoiement, {
      dossier: d.titre,
      ecart: pluriel(b.ecart, "jour"),
      attente: pluriel(b.attente, "jour"),
      qui: b.qui || "un interlocuteur extérieur",
    });
    return { texte, dossier: d.id, genre: "bravo" };
  }

  const ouverts = new Map(x.dossiers.filter((d) => !d.archive && !dossierClos(d)).map((d) => [d.id, d]));
  const elements = [
    ...x.taches.filter((t) => t.responsable === x.moi.id && !estClos(t.avancement) && t.echeance !== null && ouverts.has(t.dossier)).map((t) => ({ titre: t.titre, echeance: t.echeance!, dossier: ouverts.get(t.dossier)! })),
    ...[...ouverts.values()].filter((d) => d.responsable === x.moi.id && d.echeance !== null).map((d) => ({ titre: "", echeance: d.echeance!, dossier: d })),
  ].sort((a, b) => a.echeance - b.echeance);
  if (!elements.length) {
    const sansDate = [...ouverts.values()].some((d) => d.responsable === x.moi.id || d.contributeurs.includes(x.moi.id));
    return sansDate ? { texte: "Aucune échéance en vue : un bon moment pour avancer sur le fond.", dossier: 0, genre: "suite" } : null;
  }
  const aujourdhui = elements.filter((e) => e.echeance === x.jour);
  const nom = (e: (typeof elements)[number]) => (e.titre ? `« ${e.titre} » (${e.dossier.titre})` : `le dossier « ${e.dossier.titre} »`);
  const echeanceDossier = (d: Dossier) => (d.echeance !== null && d.echeance !== x.jour ? ` Échéance du dossier : ${echeanceRelative(d.echeance, x.jour)}.` : "");
  if (aujourdhui.length) {
    const e = aujourdhui[0];
    const autres = aujourdhui.length - 1;
    return {
      texte: `Aujourd'hui : ${nom(e)}${autres ? `, et ${pluriel(autres, "autre élément")}` : ""}.${e.titre ? echeanceDossier(e.dossier) : ""}`,
      dossier: e.dossier.id,
      genre: "suite",
    };
  }
  const passes = elements.filter((e) => e.echeance < x.jour);
  const e = passes[0] ?? elements[0];
  if (e.echeance < x.jour) {
    return { texte: `À reprendre en priorité : ${nom(e)}, prévu ${echeanceRelative(e.echeance, x.jour)}.`, dossier: e.dossier.id, genre: "suite" };
  }
  return { texte: `Prochaine étape : ${nom(e)}, ${echeanceRelative(e.echeance, x.jour)}.${e.titre ? echeanceDossier(e.dossier) : ""}`, dossier: e.dossier.id, genre: "suite" };
}

// ---------------------------------------------------------------------------
// Petites victoires du jour

export interface Victoires {
  taches: number;
  dossiers: number;
  demandes: number;
  messages: number;
}

/** §ACCUEIL-VICTOIRES — Les petites victoires du jour, lues dans le journal. */
export function victoiresDuJour(moi: Agent, historique: EntreeHistorique[], situations: Situation[], messages: Message[], debutJournee: number): Victoires {
  const e = normaliserEmail(moi.email);
  const miennes = historique.filter((h) => h.quand && h.quand >= debutJournee && normaliserEmail(h.par) === e && h.champ === "Avancement" && h.apres === "Terminé");
  return {
    taches: new Set(miennes.filter((h) => h.table === "Taches").map((h) => h.ligne)).size,
    dossiers: new Set(miennes.filter((h) => h.table === "Dossiers").map((h) => h.ligne)).size,
    demandes: situations.filter((s) => s.fin !== null && s.fin >= debutJournee && s.aupresAgent === moi.id && normaliserEmail(s.cloturePar) === e).length,
    messages: messages.filter((m) => m.quand >= debutJournee && normaliserEmail(m.auteur) === e).length,
  };
}

export function texteVictoires(v: Victoires): string[] {
  return [
    v.dossiers ? `${pluriel(v.dossiers, "dossier bouclé", "dossiers bouclés")}` : "",
    v.taches ? `${pluriel(v.taches, "tâche terminée", "tâches terminées")}` : "",
    v.demandes ? `${pluriel(v.demandes, "demande traitée", "demandes traitées")} pour l'équipe` : "",
    v.messages ? `${pluriel(v.messages, "message envoyé", "messages envoyés")}` : "",
  ].filter(Boolean);
}

// ---------------------------------------------------------------------------
// Contexte

export function contexteAccueil(
  moi: Agent,
  x: { dossiers: Dossier[]; taches: Tache[]; situations: Situation[]; historique: EntreeHistorique[] },
  maintenant: Date,
  jour: number,
  momentActuel: Moment,
  vacances: ContexteAccueil["vacances"],
): ContexteAccueil {
  const ouverts = x.dossiers.filter((d) => !d.archive && !dossierClos(d));
  const ids = new Set(ouverts.map((d) => d.id));
  const echeances = [
    ...ouverts.filter((d) => d.responsable === moi.id && d.echeance !== null).map((d) => d.echeance!),
    ...x.taches.filter((t) => t.responsable === moi.id && ids.has(t.dossier) && !estClos(t.avancement) && t.echeance !== null).map((t) => t.echeance!),
  ];
  const s = maintenant.getTime() / 1000;
  const e = normaliserEmail(moi.email);
  const terminesSemaine = new Set(
    x.historique.filter((h) => h.table === "Taches" && h.champ === "Avancement" && h.apres === "Terminé" && h.quand && s - h.quand <= 7 * J && normaliserEmail(h.par) === e).map((h) => h.ligne),
  ).size;
  const role = estChefDivision(moi) ? "chef" : estCheffeBureau(moi) ? "cheffe" : "agent";
  let equipe: ContexteAccueil["equipe"] = null;
  if (role !== "agent") {
    const bureaux = bureauxEncadres(moi);
    const perimetre = x.dossiers.filter((d) => bureaux.includes(d.bureauPilote));
    const idsP = new Set(perimetre.map((d) => d.id));
    const clotures = x.historique.filter((h) => h.table === "Dossiers" && h.champ === "Avancement" && h.apres === "Terminé" && h.quand && idsP.has(h.ligne));
    const clos = new Set(clotures.filter((h) => s - h.quand! <= 7 * J && perimetre.find((d) => d.id === h.ligne)?.avancement === "Terminé").map((h) => h.ligne)).size;
    const recents = perimetre.filter((d) => d.avancement === "Terminé" && d.echeance !== null).map((d) => ({ d, quand: Math.max(0, ...clotures.filter((h) => h.ligne === d.id).map((h) => h.quand!)) })).filter((x) => x.quand && s - x.quand <= 30 * J);
    const tenues = recents.length >= 3 ? Math.round((100 * recents.filter((x) => x.quand < x.d.echeance! + J).length) / recents.length) : null;
    equipe = { division: role === "chef", clos, tenues };
  }
  return {
    role,
    moment: momentActuel,
    lundiMatin: maintenant.getDay() === 1 && maintenant.getHours() < 12,
    rentree: maintenant.getMonth() === 8 && maintenant.getDate() <= 10,
    echeancesAujourdhui: echeances.filter((d) => d === jour).length,
    echeancesSemaine: echeances.filter((d) => d >= jour && d - jour < 7 * J).length,
    retards: echeances.filter((d) => d < jour).length,
    terminesSemaine,
    demandes: x.situations.filter((y) => y.fin === null && y.aupresAgent === moi.id && defSituation(y.type).cible === "agent").length,
    vacances,
    equipe,
  };
}
