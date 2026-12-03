/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §COURRIERS-SUGGESTIONS — Quels champs proposer d'abord, et pourquoi.
 *
 * Ce n'est pas une saisie prédictive à l'aveugle : chaque proposition s'appuie sur une raison qu'on
 * peut lire, et que l'écran affiche (« en tête de lettre », « dans la formule de politesse »,
 * « suit souvent « de la commune » dans les modèles de l'équipe »…). Les indices, du plus fort au
 * plus faible :
 *   1. les mots qui précèdent le curseur, lus par des règles de rédaction (« agréer, » appelle la
 *      formule d'appel ; « établissements suivants : » appelle leur liste) ;
 *   2. la place dans le courrier (tout début de lettre, objet, signature) ;
 *   3. les modèles de l'équipe : quels champs y suivent quels mots, et ceux d'un modèle qui
 *      ressemble au courrier en cours (même objet, même vocabulaire) ;
 *   4. les destinataires choisis (des mairies, un courrier par commune…) ;
 *   5. les habitudes de la personne qui écrit.
 * Tout se calcule sur le poste, sans rien envoyer : c'est prévisible et explicable, ce que je
 * préfère, pour des courriers administratifs, à une boîte noire qui devinerait.
 */
import { Categorie, normaliser } from "./annuaire";
import { Champ, CHAMPS, jetonsDe, MOTIF_JETON } from "./publipostage";

export interface ContexteSuggestion {
  /** Le texte qui précède le curseur (paragraphe en cours, et un peu avant). */
  avant: string;
  zone: "objet" | "corps" | "signature" | "word";
  /** Rien d'écrit avant le curseur dans le corps de la lettre. */
  debutDeLettre: boolean;
  categories: Categorie[];
  parCommune: boolean;
  /** Le courrier en cours (objet et texte), pour trouver les modèles qui lui ressemblent. */
  courant: string;
  modeles: { titre: string; texte: string }[];
  /** Combien de fois la personne a inséré chaque champ. */
  usage: Record<string, number>;
}

export interface Suggestion {
  champ: Champ;
  score: number;
  /** La raison principale, en quelques mots, ou "" si rien ne le désigne particulièrement. */
  raison: string;
}

const champ = (nom: string) => CHAMPS.find((c) => c.nom === nom)!;

/** Les derniers mots avant le curseur, sans accents ni ponctuation (les champs déjà posés comptent pour un mot). */
export function derniersMots(avant: string, n: number): string {
  const t = avant.replace(MOTIF_JETON, " champ ");
  return normaliser(t).split(" ").filter(Boolean).slice(-n).join(" ");
}

type Regle = { motif: RegExp; champ: string; poids: number; raison: string };

/** Les règles de rédaction : un motif sur la fin du texte qui précède, le champ qu'il appelle. */
const REGLES: Regle[] = [
  { motif: /(agreer|croire|prie)\s*,?\s*$/, champ: "Formule d'appel", poids: 8, raison: "dans la formule de politesse" },
  { motif: /vous prie d agreer\s*$/, champ: "Formule d'appel", poids: 8, raison: "dans la formule de politesse" },
  { motif: /(etablissements|ecoles) (suivants|suivantes|concernes|concernees)\s*$/, champ: "Liste des établissements", poids: 8, raison: "après « établissements suivants »" },
  { motif: /(etablissements|ecoles) (suivants|suivantes|concernes|concernees)\s*$/, champ: "Établissements", poids: 6, raison: "après « établissements suivants »" },
  { motif: /(la commune|votre commune|commune de|commune d|ville de|ville d)\s*$/, champ: "Commune", poids: 7, raison: "après « commune »" },
  { motif: /(mairie|maire|habitants|conseil municipal)\s*$/, champ: "de + commune", poids: 6, raison: "« la mairie de … »" },
  { motif: /(l ecole|votre ecole|l etablissement|votre etablissement|le college|votre college|le lycee|votre lycee)\s*$/, champ: "Établissement", poids: 7, raison: "après « l'école », « l'établissement »…" },
  { motif: /(madame|monsieur)\s*$/, champ: "Nom", poids: 4, raison: "après « Madame » ou « Monsieur »" },
  { motif: /(telephone|tel|joindre au)\s*$/, champ: "Téléphone", poids: 6, raison: "après « téléphone »" },
  { motif: /(courriel|mel|adresse electronique|mail)\s*$/, champ: "Courriel", poids: 6, raison: "après « courriel »" },
  { motif: /(uai|rne|immatriculation)\s*$/, champ: "UAI", poids: 7, raison: "après « UAI »" },
  { motif: /circonscription( de| d)?\s*$/, champ: "Circonscription", poids: 7, raison: "après « circonscription »" },
  { motif: /(fait le|en date du|a compter du|date du)\s*$/, champ: "Date", poids: 6, raison: "après « fait le », « en date du »" },
  { motif: /\ble\s*$/, champ: "Date", poids: 1, raison: "« le … » : une date ?" },
  { motif: /(en qualite de|votre qualite de|vous etes)\s*$/, champ: "Fonction", poids: 5, raison: "après « en qualité de »" },
];

/** Les mots pleins d'un texte (champs compris), pour comparer deux courriers. */
const VIDES = new Set("a au aux avec ce ces dans de des du en et je la le les leur mes mon ne nous par pas pour que qui sa se ses son sur un une vos votre vous d l s n y c qu est sont ou il elle ils on".split(" "));
const motsPleins = (t: string) => new Set(normaliser(t.replace(MOTIF_JETON, (m) => ` ${m.replace(/\W+/g, "_")} `)).split(" ").filter((m) => m.length > 2 && !VIDES.has(m)));

/** Jaccard : ce que deux courriers ont en commun, sur ce qu'ils ont ensemble. */
export function ressemblance(a: string, b: string): number {
  const x = motsPleins(a);
  const y = motsPleins(b);
  if (!x.size || !y.size) return 0;
  let commun = 0;
  for (const m of x) if (y.has(m)) commun++;
  return commun / (x.size + y.size - commun);
}

/** Dans les modèles : quel champ suit quels deux mots, et combien de fois. */
function apprendre(modeles: { texte: string }[]): Map<string, Map<string, number>> {
  const r = new Map<string, Map<string, number>>();
  for (const m of modeles) {
    for (const x of m.texte.matchAll(MOTIF_JETON)) {
      const j = jetonsDe(x[0])[0];
      if (j?.sorte !== "champ") continue;
      const cle = derniersMots(m.texte.slice(0, x.index), 2);
      if (!cle) continue;
      const c = r.get(cle) ?? new Map<string, number>();
      c.set(j.champ.nom, (c.get(j.champ.nom) ?? 0) + 1);
      r.set(cle, c);
    }
  }
  return r;
}

export function suggerer(ctx: ContexteSuggestion): Suggestion[] {
  const notes = new Map<string, { score: number; raison: string; poidsRaison: number }>(CHAMPS.map((c) => [c.nom, { score: 0, raison: "", poidsRaison: 0 }]));
  const ajouter = (nom: string, poids: number, raison: string) => {
    const n = notes.get(nom);
    if (!n) return;
    n.score += poids;
    if (raison && poids > n.poidsRaison) {
      n.raison = raison;
      n.poidsRaison = poids;
    }
  };
  const fin = derniersMots(ctx.avant, 6);

  // 1. Les règles de rédaction.
  for (const r of REGLES) if (r.motif.test(fin)) ajouter(r.champ, r.poids, r.raison);

  // 2. La place dans le courrier.
  if (ctx.zone === "corps" && ctx.debutDeLettre) ajouter("Formule d'appel", 9, "en tête de lettre");
  if (ctx.zone === "objet") {
    ajouter("Commune", 1.5, "souvent dans un objet");
    ajouter("Établissement", 1.5, "souvent dans un objet");
  }
  if (ctx.zone === "signature") ajouter("Date", 0.5, "");
  if (ctx.zone === "corps" && !ctx.debutDeLettre && /^\s*$/.test(ctx.avant.split("\n").pop() ?? "") && /(meilleur accueil|disposition|remercie|attention)/.test(normaliser(ctx.avant.slice(-200)))) {
    ajouter("Formule de politesse", 6, "en fin de lettre");
  }

  // 3. Les modèles de l'équipe : ce qui suit les mêmes mots, et ce qu'emploient les modèles semblables.
  const appris = apprendre(ctx.modeles);
  const suite = appris.get(derniersMots(ctx.avant, 2));
  if (suite) {
    const total = [...suite.values()].reduce((a, b) => a + b, 0);
    for (const [nom, n] of suite) ajouter(nom, 5 * (n / total), `suit souvent « ${derniersMots(ctx.avant, 2)} » dans les modèles de l'équipe`);
  }
  const proches = ctx.modeles
    .map((m) => ({ m, r: ressemblance(ctx.courant, `${m.titre} ${m.texte}`) }))
    .filter((x) => x.r >= 0.2)
    .sort((a, b) => b.r - a.r)
    .slice(0, 2);
  for (const { m, r } of proches) {
    for (const j of jetonsDe(m.texte)) if (j.sorte === "champ") ajouter(j.champ.nom, 2 * r, `employé dans « ${m.titre} », qui ressemble à ce courrier`);
  }

  // 4. Les destinataires choisis.
  if (ctx.parCommune) {
    ajouter("Liste des établissements", 1.5, "courrier par commune");
    ajouter("Établissements", 1.2, "courrier par commune");
  } else {
    ajouter("Établissements", -2, "");
    ajouter("Liste des établissements", -2, "");
    ajouter("Nombre d'établissements", -2, "");
  }
  const seulementMairies = ctx.categories.length > 0 && ctx.categories.every((c) => c === "mairie");
  if (seulementMairies) {
    ajouter("UAI", -1.5, "");
    ajouter("Circonscription", -1.5, "");
  }
  if (ctx.categories.includes("ecole")) ajouter("Circonscription", 0.3, "");

  // 5. Les habitudes.
  for (const [nom, n] of Object.entries(ctx.usage)) ajouter(nom, Math.min(1.5, Math.log1p(n) * 0.5), n >= 3 ? "souvent employé par vous" : "");

  return CHAMPS.map((c) => ({ champ: c, score: notes.get(c.nom)!.score, raison: notes.get(c.nom)!.raison })).sort((a, b) => b.score - a.score || CHAMPS.indexOf(a.champ) - CHAMPS.indexOf(b.champ));
}

// ---------------------------------------------------------------------------
// Les habitudes, gardées sur le poste

const CLE_USAGE = "dpm.courriers.usage";

export function lireUsage(): Record<string, number> {
  try {
    const v = JSON.parse(localStorage.getItem(CLE_USAGE) ?? "{}") as unknown;
    return v && typeof v === "object" ? (v as Record<string, number>) : {};
  } catch {
    return {};
  }
}

export function noterUsage(nom: string) {
  try {
    const u = lireUsage();
    u[nom] = (u[nom] ?? 0) + 1;
    localStorage.setItem(CLE_USAGE, JSON.stringify(u));
  } catch {
    // Stockage refusé : les habitudes ne seront simplement pas retenues.
  }
}
