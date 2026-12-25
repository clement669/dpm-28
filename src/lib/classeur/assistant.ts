/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §CLASSEUR-ASSISTANT — Version 0.118.0 : demander une formule à Albert. Logique pure, sans réseau.
 *
 * Trois règles :
 *   - Albert reçoit la forme du classeur (feuilles, titres, sortes de colonnes) et nos fonctions, jamais le
 *     contenu des cases (`decrire` écrit tout ce qui part, et l'écran sait le montrer) ;
 *   - ce qu'il propose est relu par notre moteur (`verifier`) : une fonction, un tableau ou une colonne qui
 *     n'existe pas ici fait refuser la formule, avec la raison, et Albert a droit à un second essai ;
 *   - rien ne s'écrit sans un clic.
 * Les tests sont dans src/lib/lot118.test.ts.
 */
import type { Message } from "../albert";
import { CATALOGUE, chercherFonctions, fiche, FicheFonction, FAMILLES_FONCTIONS } from "../calcul/catalogue";
import type { Moteur } from "../calcul/moteur";
import { Mat } from "../calcul/valeurs";
import { estDate, montrer } from "./formats";
import { Colonne, colonnesDe } from "./francais";
import { relire } from "./guide";
import { depuisFrancais, erreurFr, jetons, versFrancais } from "./jetons";
import { Classeur, estErreur, Feuille } from "./modele";
import { allureDe } from "./operations";
import { region, valeurDe } from "./parcourir";
import { adresse, cle, COLONNES_MAX, dansPlage, ecrirePlage, lettres, Plage } from "./refs";
import type { Case } from "./session";
import { viser } from "./tableaux";

/** Où une formule peut aller : une case seule, ou une colonne calculée ligne par ligne. */
export interface Places {
  une: Case;
  /** Les lignes à remplir, dans une colonne libre au bord des données. */
  ligne: { c: number; l1: number; l2: number; tableau?: string } | null;
}

const libre = (f: Feuille, l: number, c: number) => f.cel.get(cle(l, c))?.v === undefined && f.cel.get(cle(l, c))?.f === undefined && !f.repandu.has(cle(l, c));

/** §CLASSEUR-ASSISTANT-PLACES — La case choisie si elle est vide ; sinon, juste à côté des données. */
export function places(cl: Classeur, f: Feuille, ici: Case): Places {
  const cols = colonnesDe(cl, f, ici.l, ici.c).filter((x) => x.f === f);
  const vide = libre(f, ici.l, ici.c);
  // Les données où l'on est, ou celles que touche la case, ou les seules de la feuille.
  const pres = (x: Colonne) => ici.l >= x.donnees.l1 - 1 && ici.l <= x.donnees.l2 + 1 && ici.c >= x.donnees.c1 - 1 && ici.c <= x.donnees.c1 + 1;
  const x = cols.find((y) => pres(y)) ?? cols[0];
  const voisines = x ? cols.filter((y) => y.groupe === x.groupe) : [];
  const bord = Math.max(-1, ...voisines.map((y) => y.donnees.c1)) + 1;
  let ligne: Places["ligne"] = null;
  if (x) {
    const dessus = vide && ici.l >= x.donnees.l1 && ici.l <= x.donnees.l2 && (ici.c === bord || voisines.some((y) => y.donnees.c1 === ici.c));
    const c = dessus ? ici.c : bord;
    const t = f.tableaux.find((y) => dansPlage(y.plage, x.donnees.l1, x.donnees.c1));
    let ok = c < COLONNES_MAX;
    for (let l = x.donnees.l1; ok && l <= x.donnees.l2; l++) ok = libre(f, l, c);
    if (ok) ligne = { c, l1: x.donnees.l1, l2: x.donnees.l2, ...(t ? { tableau: t.nom } : {}) };
  }
  if (vide) return { une: ici, ligne };
  const p = x && voisines.some((y) => pres(y)) ? { ...x.donnees, c2: bord - 1 } : region(f, ici.l, ici.c);
  let c = Math.min(p.c2 + 2, COLONNES_MAX - 1);
  while (c < COLONNES_MAX - 1 && !libre(f, p.l1, c)) c++;
  return { une: { l: p.l1, c }, ligne };
}

const SORTES = { nombre: "nombres", date: "dates", texte: "textes", logique: "vrai ou faux", vide: "vide" } as const;
function sorte(x: Colonne): string {
  const n: Record<keyof typeof SORTES, number> = { nombre: 0, date: 0, texte: 0, logique: 0, vide: 0 };
  let vus = 0;
  for (let l = x.donnees.l1; l <= x.donnees.l2 && vus < 60; l++) {
    const v = valeurDe(x.f, l, x.donnees.c1);
    if (v === null || estErreur(v) || v === "") continue;
    vus++;
    n[typeof v === "number" ? (estDate(allureDe(x.f, l, x.donnees.c1)?.fmt) ? "date" : "nombre") : typeof v === "boolean" ? "logique" : "texte"]++;
  }
  if (!vus) return SORTES.vide;
  return SORTES[(Object.keys(n) as (keyof typeof SORTES)[]).sort((a, b) => n[b] - n[a])[0]];
}

/** §CLASSEUR-ASSISTANT-DECRIRE — Tout ce qu'Albert saura du classeur : sa forme, sans aucune valeur. */
export function decrire(cl: Classeur, f: Feuille, ici: Case, ou: Places): string {
  const cols = colonnesDe(cl, f, ici.l, ici.c);
  const r: string[] = [];
  const propre = (t: string) => t.replace(/\s+/g, " ").trim().slice(0, 60);
  for (const g of [...new Set(cols.map((x) => x.groupe))].slice(0, 12)) {
    const xs = cols.filter((x) => x.groupe === g);
    const { f: h, donnees } = xs[0];
    const t = h.tableaux.find((y) => dansPlage(y.plage, donnees.l1, donnees.c1));
    const la = h === f ? "sur la feuille ouverte" : `sur la feuille « ${h.nom} »`;
    r.push(t ? `Tableau ${t.nom}, ${la}, lignes ${donnees.l1 + 1} à ${donnees.l2 + 1} :` : `Données sans nom de tableau, ${la}, lignes ${donnees.l1 + 1} à ${donnees.l2 + 1} :`);
    for (const x of xs.slice(0, 60)) {
      const c = lettres(x.donnees.c1);
      const plage = `${h === f ? "" : `'${h.nom.replace(/'/g, "''")}'!`}${c}${x.donnees.l1 + 1}:${c}${x.donnees.l2 + 1}`;
      r.push(`- « ${propre(x.nom)} » : ${sorte(x)}, ${t ? `${t.nom}[${x.nom.replace(/[[\]#']/g, "'$&")}] ou ` : ""}${plage}`);
    }
  }
  if (!r.length) r.push("La feuille ouverte n'a pas encore de colonnes avec des titres.");
  r.push(`La formule d'une case seule ira en ${adresse(ou.une.l, ou.une.c)}.`);
  if (ou.ligne) r.push(`Un calcul ligne par ligne ira dans la colonne ${lettres(ou.ligne.c)} : écrivez la formule de la ligne ${ou.ligne.l1 + 1}, l'outil la recopie jusqu'en bas.`);
  const x = f.cel.get(cle(ici.l, ici.c));
  if (x?.f !== undefined) r.push(`La case choisie, ${adresse(ici.l, ici.c)}, contient la formule ${versFrancais(x.f)}${x.v && estErreur(x.v) ? `, qui donne l'erreur ${erreurFr(x.v.e)}` : ""}`);
  return r.join("\n");
}

const signature = (x: FicheFonction) => `${x.nom}(${x.args.map((a) => (a.facultatif ? `[${a.nom}]` : a.nom) + (a.repete ? ";…" : "")).join(";")})`;
/** Nos fonctions : toutes par leur forme, et l'explication de celles qui touchent à la question. */
function fonctions(question: string): string {
  const utiles = new Set([...CATALOGUE.filter((x) => FAMILLES_FONCTIONS.indexOf(x.famille) < 3), ...question.split(/\s+/).filter((m) => m.length > 3).flatMap((m) => chercherFonctions(m).slice(0, 4))]);
  return [...[...utiles].map((x) => `${signature(x)} : ${x.aide}`), `Les autres : ${CATALOGUE.filter((x) => !utiles.has(x)).map(signature).join(" ")}`].join("\n");
}

export interface Echange {
  question: string;
  reponse: string;
}
/** §CLASSEUR-ASSISTANT-DEMANDE — Les messages envoyés à Albert. */
export function messagesTableur(question: string, description: string, avant: Echange[] = [], refus = ""): Message[] {
  const consigne = [
    "Vous êtes l'assistant du tableur « Calculer », utilisé par des agents d'une direction des services départementaux de l'Éducation nationale. Vous répondez en français simple, au vouvoiement, en deux phrases au plus.",
    "Ce tableur n'est pas Excel. N'utilisez que les fonctions listées ci-dessous et les colonnes décrites. Si la demande est impossible avec elles, dites-le et ne proposez aucune formule.",
    "Écriture des formules : noms de fonctions en français, arguments séparés par « ; », virgule pour les décimales, textes entre guillemets droits. Une colonne entière s'écrit Tableau[Colonne], ou sa plage s'il n'y a pas de tableau. Pour la valeur d'une ligne dans un calcul ligne par ligne, utilisez l'adresse de la case (B2).",
    "Vous ne voyez pas le contenu des cases. N'inventez aucune valeur : dans un critère, reprenez les mots de la demande. Les majuscules et les accents manquants se signalent, ils ne se devinent pas.",
    "Répondez uniquement par un objet JSON, sans autre texte, de cette forme :",
    '{"reponse": "votre réponse en une ou deux phrases", "propositions": [{"formule": "=…", "ligne_par_ligne": false, "titre": "titre court de la colonne ou du résultat", "explication": "ce que la formule calcule, en une phrase"}]}',
    "Trois propositions au plus, la meilleure d'abord. « ligne_par_ligne » vaut true quand la formule doit être recopiée sur chaque ligne. Sans formule utile, « propositions » reste vide.",
    "",
    "Fonctions du tableur (entre crochets, les arguments facultatifs ; « … », répétables) :",
    fonctions(question),
  ].join("\n");
  const suite = avant.slice(-2).map((x) => `Demande précédente : ${x.question}\nVotre réponse : ${x.reponse}`).join("\n\n");
  return [
    { role: "system", content: consigne },
    { role: "user", content: [`Le classeur :\n${description}`, suite, `Demande : ${question.trim().slice(0, 1500)}`, refus && `Votre premier essai a été refusé par le tableur :\n${refus}\nCorrigez-le, ou dites que ce n'est pas possible.`].filter(Boolean).join("\n\n") },
  ];
}

export interface Proposee {
  formule: string;
  parLigne: boolean;
  titre: string;
  explication: string;
}
/** §CLASSEUR-ASSISTANT-LECTURE — La réponse d'Albert, même entourée de texte ou mal formée. */
export function lireReponse(contenu: string): { texte: string; propositions: Proposee[] } {
  const net = contenu.replace(/<think>[\s\S]*?<\/think>/gi, "").trim();
  const formule = (t: unknown) => {
    const x = String(t ?? "").trim().replace(/^`+|`+$/g, "").trim();
    return x && !x.startsWith("=") ? `=${x}` : x;
  };
  const a = net.indexOf("{");
  const b = net.lastIndexOf("}");
  if (a >= 0 && b > a) {
    try {
      const o = JSON.parse(net.slice(a, b + 1)) as Record<string, unknown>;
      const ps = Array.isArray(o.propositions) ? (o.propositions as Record<string, unknown>[]) : [];
      if (typeof o.reponse === "string" || ps.length) {
        return {
          texte: String(o.reponse ?? "").trim(),
          propositions: ps.filter((x) => x && typeof x === "object").map((x) => ({ formule: formule(x.formule), parLigne: x.ligne_par_ligne === true, titre: String(x.titre ?? "").trim().slice(0, 60), explication: String(x.explication ?? "").trim() })).filter((x) => x.formule.length > 1).slice(0, 3),
        };
      }
    } catch {
      /* pas le JSON demandé : on lit le texte */
    }
  }
  // Une formule seule sur sa ligne reste une proposition ; le reste est la réponse.
  const lignes = net.replace(/```\w*/g, "").split("\n").map((l) => l.trim());
  const est = (l: string) => /^`?=\s*[\p{L}(\d]/u.test(l);
  return {
    texte: lignes.filter((l) => l && !est(l)).join("\n"),
    propositions: lignes.filter(est).slice(0, 3).map((l) => ({ formule: formule(l), parLigne: false, titre: "", explication: "" })),
  };
}

export interface Verifiee extends Proposee {
  /** Vide si la formule est acceptée ; sinon, pourquoi elle est refusée. */
  refus: string;
  /** Le résultat, tel qu'il se lira dans la case. */
  resultat: string;
  /** Acceptée, mais à regarder de près. */
  prudence: string;
  ou: Plage;
}

const enFrancais = (t: string) => versFrancais(t).replace(/^=/, "");
/** Ce que la formule cite et qui n'existe pas ici (une fonction, un nom, un tableau, une colonne). */
function inconnus(cl: Classeur, f: Feuille, l: number, c: number, formule: string): string {
  const js = jetons(formule);
  // Les noms posés par LET ou LAMBDA sont à elle.
  const siens = js.some((j) => j.g === "fonction" && /^(LET|LAMBDA)$/i.test(j.t.replace(/\($/, "")));
  for (const j of js) {
    if (j.g === "inconnu") return `« ${j.t} » ne se lit pas`;
    if (j.g === "fonction") {
      const nom = enFrancais(`${j.t.replace(/\($/, "")}(`).replace(/\($/, "");
      if (!fiche(nom)) return `la fonction ${nom} n'existe pas dans ce tableur`;
    }
    if (j.g === "ref" && j.feuille && !cl.feuilles.some((x) => x.nom.toLowerCase() === j.feuille!.toLowerCase())) return `la feuille « ${j.feuille} » n'existe pas`;
    if (j.g === "nom" && !siens && !cl.noms.some((n) => n.nom.toLowerCase() === j.t.toLowerCase()) && !cl.feuilles.some((x) => x.tableaux.some((t) => t.nom.toLowerCase() === j.t.toLowerCase()))) return `« ${j.t} » n'est ni une colonne ni un nom de ce classeur`;
    if (j.g === "tableau") {
      const v = viser(cl, j.t, f, l, c);
      if (typeof v === "string") return `« ${enFrancais(j.t)} » ne correspond à aucune colonne d'un tableau`;
    }
  }
  return "";
}

/** §CLASSEUR-ASSISTANT-VERIFIER — Une formule d'Albert, relue et calculée par notre moteur, sans rien écrire. */
export function verifier(moteur: Moteur, cl: Classeur, f: Feuille, x: Proposee, ou: Places): Verifiee {
  const parLigne = x.parLigne && ou.ligne !== null;
  const la: Plage = parLigne ? { l1: ou.ligne!.l1, l2: ou.ligne!.l2, c1: ou.ligne!.c, c2: ou.ligne!.c } : { l1: ou.une.l, l2: ou.une.l, c1: ou.une.c, c2: ou.une.c };
  const r: Verifiee = { ...x, parLigne, refus: "", resultat: "", prudence: "", ou: la };
  const non = (refus: string) => ({ ...r, refus });
  let lu = relire(x.formule);
  // L'écriture anglaise (AVERAGE, virgules) échappe parfois à la consigne : on la traduit.
  if ("faute" in lu || inconnus(cl, f, la.l1, la.c1, depuisFrancais(lu.texte.slice(1)))) {
    const fr = `=${enFrancais(x.formule.slice(1))}`;
    const essai = fr !== x.formule ? relire(fr) : null;
    if (essai && !("faute" in essai) && !inconnus(cl, f, la.l1, la.c1, depuisFrancais(essai.texte.slice(1)))) lu = essai;
  }
  if ("faute" in lu) return non(`elle est mal écrite : ${lu.faute.replace(/^./, (y) => y.toLowerCase())}`);
  const formule = depuisFrancais(lu.texte.slice(1));
  r.formule = versFrancais(formule);
  const manque = inconnus(cl, f, la.l1, la.c1, formule);
  if (manque) return non(manque);
  // Elle se lirait elle-même.
  for (const j of jetons(formule)) {
    if (j.g !== "ref" || !j.b1 || (j.feuille && j.feuille.toLowerCase() !== f.nom.toLowerCase())) continue;
    const b = j.b2 ?? j.b1;
    const p = { l1: j.b1.l ?? 0, l2: b.l ?? Infinity, c1: j.b1.c ?? 0, c2: b.c ?? Infinity };
    if (la.l1 >= p.l1 && la.l1 <= p.l2 && la.c1 >= p.c1 && la.c1 <= p.c2) return non(`elle se lirait elle-même, en ${ecrirePlage({ ...la, l2: la.l1 })}`);
  }
  let v = moteur.essayer(f, cle(la.l1, la.c1), formule);
  if (v instanceof Mat) v = v.d[0] ?? null;
  if (v !== null && estErreur(v)) {
    if (v.e === "#NAME?" || v.e === "#REF!" || v.e === "#BOUCLE!") return non(`le calcul donne ${erreurFr(v.e)}`);
    r.prudence = `Le calcul donne ${erreurFr(v.e)}${/^#(DIV\/0!|N\/A)$/.test(v.e) ? " : peut-être qu'aucune ligne ne correspond" : ""}. Vérifiez avant de l'écrire.`;
  } else if ((v === 0 || v === "") && /"/.test(formule)) r.prudence = "Aucune ligne ne semble correspondre : vérifiez l'orthographe du texte entre guillemets.";
  r.resultat = v !== null && estErreur(v) ? erreurFr(v.e) : montrer(typeof v === "number" ? Math.round(v * 1e6) / 1e6 : v).t;
  return r;
}
