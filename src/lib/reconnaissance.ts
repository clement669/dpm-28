/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §COURRIERS-RECONNAISSANCE — Transformer une vraie lettre en modèle.
 *
 * On part d'un courrier déjà écrit pour un destinataire (« Madame la Directrice, l'école Jean
 * Moulin de Lucé… ») et l'on y cherche ce qui vient de l'annuaire, ou de l'usage : le bloc
 * d'adresse, les formules d'appel et de politesse, les noms d'établissements, de communes, de
 * personnes, les UAI, une date en toutes lettres. Chaque trouvaille dit pourquoi elle est proposée ;
 * l'agent coche, décoche, et transforme le tout en champs d'un seul geste.
 *
 * Les recherches respectent la casse et les limites de mots : « Anet » n'est pas reconnu dans
 * « planète ». Quand deux trouvailles se chevauchent, la plus longue l'emporte (« Mairie de
 * Chartres » plutôt que « Chartres »). La date n'est pas cochée d'office : une lettre peut citer une
 * échéance qui n'a rien à voir avec la date du jour.
 */
import { deDevant, Fiche } from "./annuaire";
import { MOTIF_JETON } from "./publipostage";

export interface Occurrence {
  paragraphe: number;
  debut: number;
  fin: number;
}

export interface Reconnaissance {
  cle: string;
  champ: string;
  valeur: string;
  raison: string;
  /** Cochée d'office ? */
  parDefaut: boolean;
  occurrences: Occurrence[];
  /** Un bloc de plusieurs paragraphes (l'adresse), remplacé en entier. */
  bloc?: { debut: number; fin: number };
}

const LETTRE = /[\p{L}\p{N}]/u;
/** Toutes les positions d'une valeur dans un texte, aux limites de mots. */
function positions(texte: string, valeur: string): number[] {
  const r: number[] = [];
  if (!valeur) return r;
  for (let i = texte.indexOf(valeur); i >= 0; i = texte.indexOf(valeur, i + 1)) {
    const avant = i > 0 ? texte[i - 1] : "";
    const apres = texte[i + valeur.length] ?? "";
    if (!LETTRE.test(avant) && !LETTRE.test(apres)) r.push(i);
  }
  return r;
}

const FORMULE = /\b(Madame|Monsieur),? (la |le |l')(Directrice|Directeur|Principale adjointe|Principal adjoint|Principale|Principal|Proviseure|Proviseur|Maire déléguée|Maire délégué|Maire|Inspectrice|Inspecteur)\b|\bMadame, Monsieur\b/g;
const POLITESSE = /Je vous prie (d'|d’)agréer, [^,.]{3,60}, (l'|l’)(expression|assurance) de [^.]{5,80}\./g;
const DATE = /\b(1er|[12]?\d|3[01]) (janvier|février|mars|avril|mai|juin|juillet|août|septembre|octobre|novembre|décembre) (19|20)\d\d\b/g;
const CP_COMMUNE = /^\s*\d{5}\s+\S.{1,60}$/;
/** « Chartres, le 3 décembre 2026 » : le lieu d'où l'on écrit (le nôtre), et la date de la lettre. */
const LIEU_DATE = /^\s*[^,:\d]{2,30},\s*le\s+(1er|\d{1,2})\s+\p{L}+\s+\d{4}\s*\.?\s*$/iu;

interface Candidat {
  champ: string;
  valeur: string;
  raison: string;
  parDefaut: boolean;
  paragraphe: number;
  debut: number;
  fin: number;
  /** Plus c'est haut, plus on y tient en cas de chevauchement à longueur égale. */
  priorite: number;
}

export function reconnaitre(paragraphes: string[], fiches: Fiche[]): Reconnaissance[] {
  const r: Reconnaissance[] = [];
  const pris = new Set<number>(); // paragraphes entièrement pris par un bloc

  // 1. Le bloc d'adresse : une ligne « code postal COMMUNE », et les quelques lignes courtes au-dessus.
  for (let i = 0; i < paragraphes.length; i++) {
    if (!CP_COMMUNE.test(paragraphes[i]) || pris.has(i)) continue;
    let debut = i;
    // On remonte tant que les lignes ressemblent à une adresse : courtes, non vides, et ni une date
    // (« Chartres, le 3 décembre 2026 », qui précède souvent le bloc), ni un intitulé (« Objet : »).
    const adresse = (l: string) => !!l.trim() && l.trim().length < 70 && !new RegExp(DATE.source).test(l) && !/,\s*le\s/i.test(l) && !/:\s*$|^\s*objet\b/i.test(l);
    while (debut > 0 && i - debut < 5 && adresse(paragraphes[debut - 1]) && !pris.has(debut - 1)) debut--;
    if (debut === i) continue;
    for (let k = debut; k <= i; k++) pris.add(k);
    const valeur = paragraphes.slice(debut, i + 1).map((x) => x.trim()).join(" / ");
    r.push({ cle: `bloc:${debut}`, champ: "Adresse postale", valeur, raison: "un bloc d'adresse : chaque lettre recevra l'adresse de son destinataire", parDefaut: true, occurrences: [{ paragraphe: debut, debut: 0, fin: paragraphes[debut].length }], bloc: { debut, fin: i } });
  }

  // 2. Les candidats dans le reste du texte.
  const candidats: Candidat[] = [];
  const valeursFiches: [string, string, string][] = [];
  for (const f of fiches) {
    valeursFiches.push([f.nom, "Établissement", "le nom d'un établissement de l'annuaire"]);
    if (f.responsable?.nom) valeursFiches.push([f.responsable.nom, "Nom", "le nom d'une personne de l'annuaire"]);
    if (f.uai) valeursFiches.push([f.uai, "UAI", "un numéro UAI"]);
    if (f.adresse[0] && f.adresse[0].length > 6) valeursFiches.push([f.adresse[0], "Adresse", "une adresse de l'annuaire"]);
    if (f.commune.length >= 3) {
      valeursFiches.push([deDevant(f.commune), "de + commune", "« de » et le nom d'une commune"]);
      valeursFiches.push([f.commune, "Commune", "le nom d'une commune"]);
    }
  }
  const vus = new Set<string>();
  paragraphes.forEach((p, i) => {
    if (pris.has(i) || !p.trim()) return;
    for (const m of p.matchAll(POLITESSE)) candidats.push({ champ: "Formule de politesse", valeur: m[0], raison: "la formule de politesse : elle s'accordera à chaque destinataire", parDefaut: true, paragraphe: i, debut: m.index!, fin: m.index! + m[0].length, priorite: 3 });
    for (const m of p.matchAll(FORMULE)) candidats.push({ champ: "Formule d'appel", valeur: m[0], raison: "une formule d'appel : elle change avec la fonction et la civilité", parDefaut: true, paragraphe: i, debut: m.index!, fin: m.index! + m[0].length, priorite: 2 });
    const ligneDeDate = LIEU_DATE.test(p);
    for (const m of p.matchAll(DATE)) {
      candidats.push(
        ligneDeDate
          ? { champ: "Date", valeur: m[0], raison: "la date de la lettre : ce sera le jour où vous produirez les courriers", parDefaut: true, paragraphe: i, debut: m.index!, fin: m.index! + m[0].length, priorite: 1 }
          : { champ: "Date", valeur: m[0], raison: "une date en toutes lettres : la date du jour où vous produirez les lettres ?", parDefaut: false, paragraphe: i, debut: m.index!, fin: m.index! + m[0].length, priorite: 1 },
      );
    }
    for (const [valeur, champ, raison] of valeursFiches) {
      // Sur la ligne « Chartres, le … », la commune est celle de l'expéditeur : on n'y touche pas.
      if (ligneDeDate && (champ === "Commune" || champ === "de + commune")) continue;
      const cle = `${champ}\u0000${valeur}`;
      if (!p.includes(valeur)) continue;
      for (const x of positions(p, valeur)) {
        if (vus.has(`${cle}\u0000${i}\u0000${x}`)) continue;
        vus.add(`${cle}\u0000${i}\u0000${x}`);
        candidats.push({ champ, valeur, raison, parDefaut: true, paragraphe: i, debut: x, fin: x + valeur.length, priorite: champ === "Commune" ? 0 : 1 });
      }
    }
  });

  // 3. Rien à l'intérieur d'un champ déjà posé ; puis, entre trouvailles, la plus longue l'emporte.
  const champs = paragraphes.map((p) => [...p.matchAll(MOTIF_JETON)].map((m) => [m.index!, m.index! + m[0].length]));
  for (let k = candidats.length - 1; k >= 0; k--) {
    const c = candidats[k];
    if (champs[c.paragraphe].some(([a, b]) => a < c.fin && c.debut < b)) candidats.splice(k, 1);
  }
  candidats.sort((a, b) => b.fin - b.debut - (a.fin - a.debut) || b.priorite - a.priorite);
  const retenus: Candidat[] = [];
  for (const c of candidats) {
    if (retenus.some((x) => x.paragraphe === c.paragraphe && x.debut < c.fin && c.debut < x.fin)) continue;
    retenus.push(c);
  }

  // 4. Regroupées par valeur, dans l'ordre du texte.
  const groupes = new Map<string, Reconnaissance>();
  for (const c of retenus.sort((a, b) => a.paragraphe - b.paragraphe || a.debut - b.debut)) {
    const cle = `${c.champ}\u0000${c.valeur}`;
    const g = groupes.get(cle) ?? { cle, champ: c.champ, valeur: c.valeur, raison: c.raison, parDefaut: c.parDefaut, occurrences: [] };
    g.occurrences.push({ paragraphe: c.paragraphe, debut: c.debut, fin: c.fin });
    groupes.set(cle, g);
  }
  return [...r, ...groupes.values()].sort((a, b) => a.occurrences[0].paragraphe - b.occurrences[0].paragraphe || a.occurrences[0].debut - b.occurrences[0].debut);
}

/**
 * Applique des trouvailles à un texte rangé (§COURRIERS-FORMAT), ligne par ligne, de la fin vers le
 * début : c'est ce que fait l'éditeur quand on accepte de remplacer une valeur écrite en toutes
 * lettres par son champ.
 */
export function remplacerDansTexte(texte: string, trouvailles: Pick<Reconnaissance, "champ" | "occurrences">[]): string {
  const lignes = texte.split("\n");
  const ops = trouvailles.flatMap((t) => t.occurrences.map((o) => ({ ...o, champ: t.champ }))).sort((a, b) => b.paragraphe - a.paragraphe || b.debut - a.debut);
  for (const o of ops) {
    const l = lignes[o.paragraphe];
    if (l === undefined) continue;
    lignes[o.paragraphe] = `${l.slice(0, o.debut)}«${o.champ}»${l.slice(o.fin)}`;
  }
  return lignes.join("\n");
}
