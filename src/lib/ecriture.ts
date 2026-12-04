/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §BOITE-ECRITURE — Version 0.22.1 : les petits outils de rédaction (nombres et dates en toutes
 * lettres, noms uniformisés, comptage).
 */

const UNITES = ["zéro", "un", "deux", "trois", "quatre", "cinq", "six", "sept", "huit", "neuf", "dix", "onze", "douze", "treize", "quatorze", "quinze", "seize"];
const DIZAINES = ["", "dix", "vingt", "trente", "quarante", "cinquante", "soixante"];

/** Les mots d'un nombre de 0 à 99, chacun à part (on les relie ensuite). */
function moinsDeCent(n: number): string[] {
  if (n <= 16) return [UNITES[n]];
  if (n < 20) return ["dix", UNITES[n - 10]];
  const d = Math.floor(n / 10);
  const u = n % 10;
  if (d === 7 || d === 9) {
    // 70 = soixante-dix, 71 = soixante et onze ; 90 = quatre-vingt-dix.
    const base = d === 7 ? ["soixante"] : ["quatre", "vingt"];
    const reste = moinsDeCent(10 + u);
    return d === 7 && u === 1 ? [...base, "et", ...reste] : [...base, ...reste];
  }
  if (d === 8) return u ? ["quatre", "vingt", ...moinsDeCent(u)] : ["quatre", "vingts"];
  if (u === 0) return [DIZAINES[d]];
  if (u === 1) return [DIZAINES[d], "et", "un"];
  return [DIZAINES[d], UNITES[u]];
}

/** 0 à 999, mots à part. « finale » : le nombre termine l'écriture (cents, quatre-vingts prennent le s). */
function moinsDeMille(n: number, finale: boolean): string[] {
  const c = Math.floor(n / 100);
  const r = n % 100;
  const mots: string[] = [];
  if (c) {
    if (c > 1) mots.push(UNITES[c]);
    mots.push(c > 1 && !r && finale ? "cents" : "cent");
  }
  if (r || !c) {
    const m = moinsDeCent(r);
    if (!finale && m[m.length - 1] === "vingts") m[m.length - 1] = "vingt";
    mots.push(...m);
  }
  return mots;
}

/**
 * §BOITE-LETTRES — Un nombre entier en toutes lettres, selon l'orthographe traditionnelle (traits
 * d'union entre dizaines et unités seulement : « deux cent vingt-deux ») ou rectifiée de 1990
 * (traits d'union partout entre numéraux : « deux-cent-vingt-deux »). Mille est invariable ;
 * million et milliard sont des noms (« deux millions ») ; cent et vingt prennent le s seulement
 * s'ils terminent le nombre ou précèdent million ou milliard.
 */
export function nombreEnLettres(n: number, rectifiee = false): string {
  if (!Number.isInteger(n) || n < 0 || n >= 1e12) throw new Error("Un nombre entier, entre 0 et 999 milliards.");
  if (n === 0) return "zéro";
  const groupes: { mots: string[]; nom?: string }[] = [];
  const milliards = Math.floor(n / 1e9);
  const millions = Math.floor((n % 1e9) / 1e6);
  const milliers = Math.floor((n % 1e6) / 1000);
  const reste = n % 1000;
  // Devant million ou milliard (des noms), cent et vingt gardent leur s.
  if (milliards) groupes.push({ mots: moinsDeMille(milliards, true), nom: milliards > 1 ? "milliards" : "milliard" });
  if (millions) groupes.push({ mots: moinsDeMille(millions, true), nom: millions > 1 ? "millions" : "million" });
  if (milliers) groupes.push({ mots: milliers === 1 ? [] : moinsDeMille(milliers, false), nom: "mille" });
  if (reste) groupes.push({ mots: moinsDeMille(reste, true) });
  const lier = (mots: string[]) => {
    if (rectifiee) return mots.join("-");
    // Traditionnel : trait d'union entre dizaine et unité (sauf autour de « et »), espace ailleurs.
    let t = "";
    mots.forEach((m, i) => {
      if (i === 0) t = m;
      else {
        const prec = mots[i - 1];
        const dansCent = !["cent", "cents"].includes(prec) && !["cent", "cents"].includes(m) && prec !== "et" && m !== "et" && !UNITES.slice(2, 10).includes(prec);
        const quatreVingt = prec === "quatre" && (m === "vingt" || m === "vingts");
        t += dansCent || quatreVingt ? `-${m}` : ` ${m}`;
      }
    });
    return t;
  };
  const morceaux: string[] = [];
  for (const g of groupes) {
    if (g.nom === "mille") {
      // « mille » est un numéral : relié au reste en orthographe rectifiée.
      const avant = g.mots.length ? lier(g.mots) : "";
      morceaux.push(rectifiee ? [avant, "mille"].filter(Boolean).join("-") : [avant, "mille"].filter(Boolean).join(" "));
    } else if (g.nom) morceaux.push(`${lier(g.mots)} ${g.nom}`);
    else morceaux.push(lier(g.mots));
  }
  if (!rectifiee) return morceaux.join(" ");
  // Rectifiée : les numéraux se suivent avec des traits d'union, mais pas autour des noms.
  let t = "";
  morceaux.forEach((m, i) => {
    const prec = morceaux[i - 1];
    t += i === 0 ? m : /(millions?|milliards?)$/.test(prec) ? ` ${m}` : `-${m}`;
  });
  return t;
}

/** « 1 234,50 » → « mille deux cent trente-quatre euros et cinquante centimes ». */
export function montantEnLettres(montant: number, rectifiee = false): string {
  if (!Number.isFinite(montant) || montant < 0) throw new Error("Un montant positif.");
  const centimes = Math.round(montant * 100);
  const euros = Math.floor(centimes / 100);
  const c = centimes % 100;
  const enLettres = nombreEnLettres(euros, rectifiee);
  // « un million d'euros », « deux milliards d'euros » : de devant un nom.
  const unite = euros <= 1 ? "euro" : /(millions?|milliards?)$/.test(enLettres) ? "d'euros" : "euros";
  const partieEuros = `${enLettres} ${unite}`;
  if (!c) return partieEuros;
  return `${partieEuros} et ${nombreEnLettres(c, rectifiee)} centime${c > 1 ? "s" : ""}`;
}

const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];

/** « 2026-12-01 » → « premier décembre deux mille vingt-six ». */
export function dateEnLettres(iso: string, rectifiee = false): string {
  const [a, m, j] = iso.split("-").map(Number);
  return `${j === 1 ? "premier" : nombreEnLettres(j, rectifiee)} ${MOIS[m - 1]} ${nombreEnLettres(a, rectifiee)}`;
}

// ————————————————————————————————————————————————————————————— Noms

export type FormatNom = "NOM Prénom" | "Prénom NOM" | "Nom Prénom" | "Prénom Nom";

const majuscule = (s: string) => s.toLocaleUpperCase("fr-FR");
/** « jean-pierre » → « Jean-Pierre » ; « d'ARTAGNAN » → « d'Artagnan ». */
const capitale = (s: string) =>
  s
    .toLocaleLowerCase("fr-FR")
    .replace(/(^|[\s'’-])(\p{L})/gu, (_, sep: string, l: string) => sep + majuscule(l))
    .replace(/\b(De|Du|Des|La|Le|D)(?=[\s'’])/g, (x) => (x === "D" ? "d" : x.toLocaleLowerCase("fr-FR")));

/**
 * §BOITE-NOMS — Une liste de noms mise au même format. Le nom de famille est reconnu à ses
 * capitales (« DUPONT Marie », « Marie DUPONT ») ; si rien n'est en capitales, on suit l'ordre
 * annoncé de la liste. Une ligne avec une civilité la garde devant (« Mme Marie DUPONT »).
 */
export function uniformiserNom(ligne: string, format: FormatNom, ordre: "nom-prenom" | "prenom-nom"): string {
  const propre = ligne.trim().replace(/\s+/g, " ");
  if (!propre) return "";
  const civ = /^(M\.|Mme|Mlle|Monsieur|Madame)\s+/i.exec(propre);
  const corps = civ ? propre.slice(civ[0].length) : propre;
  const mots = corps.split(" ");
  const enCapitales = (m: string) => /\p{L}{2}/u.test(m) && m === majuscule(m);
  let nom: string[];
  let prenom: string[];
  const idx = mots.map((m, i) => (enCapitales(m) ? i : -1)).filter((i) => i >= 0);
  if (idx.length && idx.length < mots.length && idx.every((i, k) => k === 0 || i === idx[k - 1] + 1)) {
    nom = idx.map((i) => mots[i]);
    prenom = mots.filter((_, i) => !idx.includes(i));
  } else if (mots.length === 1) {
    nom = mots;
    prenom = [];
  } else if (ordre === "nom-prenom") {
    nom = mots.slice(0, -1);
    prenom = mots.slice(-1);
  } else {
    prenom = mots.slice(0, 1);
    nom = mots.slice(1);
  }
  const N = format.startsWith("NOM") || format.endsWith("NOM") ? majuscule(nom.join(" ")) : capitale(nom.join(" "));
  const P = capitale(prenom.join(" "));
  const t = format.startsWith("Prénom") ? [P, N] : [N, P];
  return `${civ ? `${civ[1]} ` : ""}${t.filter(Boolean).join(" ")}`;
}

/**
 * §BOITE-LISTE — Version 0.22.2 : une liste quelconque (communes, écoles, adresses) mise au même
 * format. « Initiale à chaque mot » suit l'usage des noms de lieux : les petits mots restent en
 * minuscules à l'intérieur (« Saint-Georges-sur-Eure », « Saint-Jean-de-la-Ruelle »).
 */
export type Casse = "majuscules" | "minuscules" | "mots" | "phrase" | "telle";
const PETITS_MOTS = new Set(["de", "du", "des", "la", "le", "les", "l", "d", "sur", "sous", "lès", "les", "en", "et", "aux", "au", "à"]);

export function mettreEnForme(ligne: string, casse: Casse): string {
  const t = ligne.trim().replace(/\s+/g, " ");
  switch (casse) {
    case "majuscules":
      return majuscule(t);
    case "minuscules":
      return t.toLocaleLowerCase("fr-FR");
    case "phrase": {
      const m = t.toLocaleLowerCase("fr-FR");
      return m.replace(/^\p{L}/u, (l) => majuscule(l));
    }
    case "mots": {
      // Mots et séparateurs (espace, trait d'union, apostrophe) alternent.
      const morceaux = t.toLocaleLowerCase("fr-FR").split(/([\s'’-]+)/);
      let premier = true;
      return morceaux
        .map((m) => {
          if (!/\p{L}/u.test(m)) return m;
          const garder = !premier && PETITS_MOTS.has(m);
          premier = false;
          return garder ? m : m.replace(/^\p{L}/u, (l) => majuscule(l));
        })
        .join("");
    }
    default:
      return t;
  }
}

// ————————————————————————————————————————————————————————————— Comptage

export interface Comptage {
  mots: number;
  caracteres: number;
  sansEspaces: number;
  phrases: number;
  paragraphes: number;
  /** Minutes de lecture, à 230 mots par minute. */
  lecture: number;
}

export function compter(texte: string): Comptage {
  const t = texte.trim();
  const mots = t ? t.split(/[\s  ]+/).filter((m) => /[\p{L}\p{N}]/u.test(m)).length : 0;
  return {
    mots,
    caracteres: [...texte].length,
    sansEspaces: [...texte.replace(/\s/g, "")].length,
    phrases: t ? (t.match(/[^.!?…]+[.!?…]+|[^.!?…]+$/g) ?? []).filter((p) => /[\p{L}\p{N}]/u.test(p)).length : 0,
    paragraphes: t ? t.split(/\n\s*\n/).filter((p) => p.trim()).length : 0,
    lecture: Math.max(mots ? 1 : 0, Math.round(mots / 230)),
  };
}
