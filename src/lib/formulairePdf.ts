/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §FORMULAIRE-PDF — Version 0.96.0 : de quoi faire d'un PDF ordinaire un formulaire à remplir.
 * Ce module ne fait que des calculs (rien de pdf.js, rien de pdf-lib) : repérer les endroits à
 * remplir d'une page d'après ses mots et ses traits, donner à chaque champ un nom lisible et
 * unique, deviner son genre (texte, date, nombre, case à cocher…). L'écriture du PDF est dans
 * src/technique/formulairePdf.ts.
 *
 * Toutes les positions sont en fractions de la page telle qu'on la voit (0 à 1, depuis le coin
 * haut gauche), comme les zones de « Masquer des données ».
 */

export type TypeChamp = "texte" | "multiligne" | "date" | "nombre" | "case" | "liste";

export const TYPES_CHAMP: { id: TypeChamp; libelle: string; icone: string; aide: string }[] = [
  { id: "texte", libelle: "Texte", icone: "fr-icon-edit-line", aide: "Une ligne de texte libre." },
  { id: "multiligne", libelle: "Paragraphe", icone: "fr-icon-align-left", aide: "Plusieurs lignes : observations, motif…" },
  { id: "date", libelle: "Date", icone: "fr-icon-calendar-line", aide: "Une date, mise d'office au format jj/mm/aaaa." },
  { id: "nombre", libelle: "Nombre", icone: "fr-icon-calculator-line", aide: "Des chiffres seulement (effectif, montant, téléphone)." },
  { id: "case", libelle: "Case à cocher", icone: "fr-icon-checkbox-line", aide: "Oui ou non, d'un clic." },
  { id: "liste", libelle: "Liste de choix", icone: "fr-icon-list-unordered", aide: "Un choix parmi ceux que vous écrivez." },
];

export interface ChampFormulaire {
  id: string;
  /** La page, à partir de 1. */
  page: number;
  x: number;
  y: number;
  l: number;
  h: number;
  nom: string;
  type: TypeChamp;
  /** Les choix d'une liste, dans l'ordre. */
  options?: string[];
  /** Une case déjà imprimée sur la page (☐) : elle n'a pas besoin d'un cadre de plus. */
  imprime?: boolean;
}

/** Un mot de la page, en fractions de la page. */
export interface MotFormulaire {
  texte: string;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** Un trait horizontal repéré sur l'image de la page (ligne à remplir d'un scan), en fractions. */
export interface TraitFormulaire {
  x0: number;
  x1: number;
  y: number;
}

let compteur = 0;
/** Un identifiant propre à l'écran (le nom, lui, peut changer). */
export function idChamp(): string {
  compteur += 1;
  return `c${Date.now().toString(36)}${compteur}`;
}

/** Les lignes à remplir écrites en texte : « ______ », « ........ », « …… ». */
const BLANC = /_{3,}|\.{4,}|…{2,}|(?:\. ){4,}/g;
/** Les cases à cocher imprimées. */
const CASE = /^[☐□❑◻▢❒⬜]$/;

/**
 * Coupe un mot autour de ses lignes à remplir, en répartissant sa largeur au prorata des
 * caractères : « Nom :______ » donne « Nom : » et un blanc.
 */
export function couperMot(m: MotFormulaire): (MotFormulaire & { blanc: boolean })[] {
  const t = m.texte;
  const total = t.length || 1;
  const l = m.x1 - m.x0;
  const morceaux: (MotFormulaire & { blanc: boolean })[] = [];
  let pos = 0;
  const pousser = (debut: number, fin: number, blanc: boolean) => {
    const texte = t.slice(debut, fin);
    if (!texte.trim()) return;
    morceaux.push({ texte, x0: m.x0 + (debut / total) * l, x1: m.x0 + (fin / total) * l, y0: m.y0, y1: m.y1, blanc });
  };
  for (const r of t.matchAll(BLANC)) {
    pousser(pos, r.index!, false);
    pousser(r.index!, r.index! + r[0].length, true);
    pos = r.index! + r[0].length;
  }
  pousser(pos, t.length, false);
  return morceaux;
}

/** Les mots rangés en lignes (de haut en bas), chaque ligne de gauche à droite. */
export function enLignes<T extends MotFormulaire>(mots: T[]): T[][] {
  const tries = [...mots].sort((a, b) => (a.y0 + a.y1) / 2 - (b.y0 + b.y1) / 2);
  const lignes: T[][] = [];
  for (const m of tries) {
    const c = (m.y0 + m.y1) / 2;
    const h = m.y1 - m.y0;
    const ligne = lignes.find((l) => {
      const r = l[0];
      return Math.abs((r.y0 + r.y1) / 2 - c) < Math.max(h, r.y1 - r.y0) * 0.5;
    });
    if (ligne) ligne.push(m);
    else lignes.push([m]);
  }
  for (const l of lignes) l.sort((a, b) => a.x0 - b.x0);
  return lignes.sort((a, b) => a[0].y0 - b[0].y0);
}

/** Un nom de champ lisible, tiré du libellé imprimé : « Nom de l'école : » donne « Nom de l'école ». */
export function nomDepuisLibelle(libelle: string): string {
  return libelle
    .replace(/[_…]+/g, " ")
    .replace(/\.{2,}/g, " ")
    .replace(/[☐□❑◻▢❒⬜*]/g, " ")
    .replace(/\s*[:：]\s*$/, "")
    .replace(/^[\s,;.\-–•·]+/, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 50)
    .trim();
}

/** Le genre le plus probable d'un champ, d'après son libellé. */
export function typeDepuisLibelle(libelle: string): TypeChamp {
  const t = libelle.toLowerCase();
  if (/\bdates?\b|\bn[ée]e?\s*(\(e\)\s*)?le\b|^le$|\bfait le\b/.test(t)) return "date";
  if (/\b(nombre|nb|effectifs?|montant|total|quantit[ée]|[âa]ge|t[ée]l[ée]phone|t[ée]l)\b/.test(t)) return "nombre";
  return "texte";
}

/**
 * Un nom unique : le PDF n'accepte qu'un champ par nom (deux champs du même nom se rempliraient
 * ensemble). « Nom », « Nom 2 », « Nom 3 »… ; un nom vide devient « Champ 1 », « Champ 2 »…
 * Le point est retiré : pdf-lib s'en sert pour les champs imbriqués.
 */
export function nomUnique(voulu: string, pris: Iterable<string>): string {
  const deja = new Set([...pris].map((n) => n.toLowerCase()));
  const base = voulu.replace(/\./g, " ").replace(/\s+/g, " ").trim();
  if (base && !deja.has(base.toLowerCase())) return base;
  const racine = base || "Champ";
  for (let i = 2; ; i++) {
    const n = base ? `${racine} ${i}` : `${racine} ${i - 1}`;
    if (!deja.has(n.toLowerCase())) return n;
  }
}

/** Remet des noms uniques à toute une liste, dans l'ordre (le premier garde le sien). */
export function nomsUniques(champs: ChampFormulaire[]): ChampFormulaire[] {
  const pris: string[] = [];
  return champs.map((c) => {
    const nom = nomUnique(c.nom, pris);
    pris.push(nom);
    return nom === c.nom ? c : { ...c, nom };
  });
}

/** Le texte d'une suite de mots, sans les blancs. */
function texteDe(mots: { texte: string; blanc?: boolean }[]): string {
  return mots
    .filter((m) => !m.blanc)
    .map((m) => m.texte)
    .join(" ");
}

/**
 * §FORMULAIRE-REPERER — Les champs d'une page, repérés d'après :
 * - les lignes à remplir écrites en texte (« Nom : ________ ») : un champ par ligne, nommé d'après
 *   ce qui la précède sur la ligne ; plusieurs lignes vides empilées font un paragraphe ;
 * - les cases imprimées (☐) : une case à cocher, nommée d'après ce qui la suit ;
 * - un libellé court terminé par « : » suivi d'un grand blanc (ou de rien jusqu'à la marge) ;
 * - les traits horizontaux de l'image (ligne à remplir d'un scan), nommés d'après le texte à
 *   leur gauche.
 * C'est une proposition : on retire d'un clic ce qui est de trop, on trace ce qui manque.
 */
export function reperer(page: number, mots: MotFormulaire[], traits: TraitFormulaire[] = []): ChampFormulaire[] {
  const champs: ChampFormulaire[] = [];
  const morceaux = mots.flatMap(couperMot);
  const lignes = enLignes(morceaux);
  const hauteurs = morceaux.map((m) => m.y1 - m.y0).sort((a, b) => a - b);
  const hType = hauteurs[Math.floor(hauteurs.length / 2)] ?? 0.012;
  const marge = Math.min(0.94, Math.max(0.6, ...morceaux.map((m) => m.x1)));
  // Les champs posés à droite d'un « Libellé : », et ceux tirés d'une ligne de soulignés.
  const aDroite = new Set<ChampFormulaire>();
  const soulignes = new Set<ChampFormulaire>();
  const ajouter = (c: Omit<ChampFormulaire, "id" | "page">) => {
    // « …, le ____ » : le champ d'une date, nommé « Date ».
    const champ = { id: idChamp(), page, ...c, nom: /^le$/i.test(c.nom) ? "Date" : c.nom };
    champs.push(champ);
    return champ;
  };
  const libelleAvant = (ligne: typeof morceaux, i: number) => {
    // Ce qui précède le champ sur la ligne, depuis le champ précédent.
    let debut = i;
    while (debut > 0 && !ligne[debut - 1].blanc && !CASE.test(ligne[debut - 1].texte)) debut--;
    return nomDepuisLibelle(texteDe(ligne.slice(debut, i)));
  };

  for (let k = 0; k < lignes.length; k++) {
    const ligne = lignes[k];
    const h = Math.max(...ligne.map((m) => m.y1 - m.y0), hType);
    for (let i = 0; i < ligne.length; i++) {
      const m = ligne[i];
      if (m.blanc && m.x1 - m.x0 > 0.03) {
        const libelle = libelleAvant(ligne, i);
        const hauteur = Math.min(0.04, h * 1.5);
        // Une ligne vide, seule sur sa ligne, juste sous un champ de même étendue : il s'agrandit.
        const precedent = champs[champs.length - 1];
        const seule = ligne.every((x) => x === m || !x.texte.trim());
        if (seule && !libelle && precedent && precedent.type !== "case" && Math.abs(precedent.x + precedent.l - m.x1) < 0.05 && m.y1 - (precedent.y + precedent.h) < h * 3) {
          if (aDroite.has(precedent)) {
            // « Observations : » puis des lignes vides : le paragraphe prend les lignes, sous le libellé.
            aDroite.delete(precedent);
            precedent.x = m.x0;
            precedent.l = m.x1 - m.x0;
            precedent.y += precedent.h;
          }
          precedent.h = m.y1 + h * 0.2 - precedent.y;
          precedent.type = "multiligne";
          soulignes.add(precedent);
          continue;
        }
        soulignes.add(ajouter({ x: m.x0, y: m.y1 + h * 0.2 - hauteur, l: m.x1 - m.x0, h: hauteur, nom: libelle, type: typeDepuisLibelle(libelle) }));
        continue;
      }
      if (CASE.test(m.texte.trim())) {
        let fin = i + 1;
        while (fin < ligne.length && !ligne[fin].blanc && !CASE.test(ligne[fin].texte.trim()) && ligne[fin].x0 - ligne[fin - 1].x1 < 0.04) fin++;
        const cote = Math.max(m.x1 - m.x0, m.y1 - m.y0);
        const c = (m.y0 + m.y1) / 2;
        ajouter({ x: (m.x0 + m.x1) / 2 - cote / 2, y: c - cote / 2, l: cote, h: cote, nom: nomDepuisLibelle(texteDe(ligne.slice(i + 1, fin))), type: "case", imprime: true });
        continue;
      }
      // « Libellé : » suivi d'un grand blanc, ou de rien jusqu'à la marge.
      if (/[:：]$/.test(m.texte.trim()) && !m.blanc) {
        const suivant = ligne[i + 1];
        const finBlanc = suivant ? suivant.x0 - 0.01 : marge;
        if (suivant?.blanc) continue;
        let debut = i;
        // On remonte le libellé jusqu'au blanc ou au libellé précédent (« … sortie : Effectif : »).
        while (debut > 0 && !ligne[debut - 1].blanc && !/[:：]$/.test(ligne[debut - 1].texte.trim()) && m.x0 - ligne[debut - 1].x0 < 0.3) debut--;
        const libelle = nomDepuisLibelle(texteDe(ligne.slice(debut, i + 1)));
        const mots = libelle.split(" ").length;
        if (mots > 5 || finBlanc - m.x1 < 0.12) continue;
        // Une ligne suivante en retrait sous ce libellé est sa suite (une liste) : pas de champ.
        const dessous = lignes[k + 1];
        if (!suivant && dessous && dessous[0].y0 - m.y1 < h * 1.2 && dessous[0].x0 > ligne[debut].x0 + 0.02) continue;
        const hauteur = Math.min(0.04, h * 1.5);
        aDroite.add(ajouter({ x: m.x1 + 0.008, y: m.y1 + h * 0.2 - hauteur, l: finBlanc - m.x1 - 0.008, h: hauteur, nom: libelle, type: typeDepuisLibelle(libelle) }));
      }
    }
  }

  // Les traits de l'image. Un trait sous un champ repéré dans le texte le cale : la largeur d'un
  // souligné lu dans le texte n'est qu'approchée, un libellé suivi d'un blanc va jusqu'à la marge,
  // et la lecture d'un scan omet souvent les soulignés ; le dessin du trait, lui, est exact.
  const proche = Math.max(0.015, hType * 1.5);
  const restants: TraitFormulaire[] = [];
  const cales = new Set<ChampFormulaire>();
  for (const t of [...traits].sort((a, b) => a.y - b.y || a.x0 - b.x0)) {
    if (t.x1 - t.x0 < 0.05) continue;
    const dedans = champs.filter((c) => t.x0 < c.x + c.l && t.x1 > c.x && Math.abs(c.y + c.h - t.y) < proche);
    const calable = dedans.find(
      (c) => !cales.has(c) && (soulignes.has(c) || aDroite.has(c)) && c.type !== "multiligne" && Math.min(t.x1, c.x + c.l) - Math.max(t.x0, c.x) > 0.5 * Math.min(c.l, t.x1 - t.x0),
    );
    if (calable) {
      calable.x = t.x0;
      calable.l = t.x1 - t.x0;
      calable.y = t.y + 0.002 - calable.h;
      cales.add(calable);
      continue;
    }
    if (!dedans.length && !champs.some((c) => c.type === "multiligne" && t.x0 < c.x + c.l && t.x1 > c.x && t.y > c.y && t.y < c.y + c.h + 0.005)) restants.push(t);
  }
  // Ceux qu'aucun champ ne couvre (un scan, ou un trait dessiné) deviennent des champs, sauf un
  // trait qui a du texte juste au-dessus sur une bonne part de sa longueur : c'est le filet d'un
  // tableau ou un mot souligné, pas une ligne où écrire.
  const sousTexte = (t: TraitFormulaire) => {
    let couvert = 0;
    for (const m of morceaux) {
      if (m.blanc || m.y1 > t.y + hType * 0.3 || m.y1 < t.y - hType * 2) continue;
      couvert += Math.max(0, Math.min(m.x1, t.x1) - Math.max(m.x0, t.x0));
    }
    return couvert > 0.15 * (t.x1 - t.x0);
  };
  let dernier: ChampFormulaire | null = null;
  for (const t of restants) {
    if (sousTexte(t)) continue;
    // Le libellé : les mots de la ligne à gauche du trait, après le champ précédent de la ligne.
    const ligne = lignes.find((l) => Math.abs(l[l.length - 1].y1 - t.y) < hType * 1.2 && l.some((m) => m.x1 <= t.x0 + 0.01));
    const gauche = Math.max(0, ...champs.filter((c) => Math.abs(c.y + c.h - t.y) < proche && c.x + c.l <= t.x0 + 0.005).map((c) => c.x + c.l));
    const avant = ligne ? ligne.filter((m) => m.x0 >= gauche - 0.002 && m.x1 <= t.x0 + 0.01) : [];
    const libelle = nomDepuisLibelle(texteDe(avant));
    // Des lignes vides empilées, de même étendue : un paragraphe.
    const p: ChampFormulaire | null = dernier;
    if (!libelle && p && p.type !== "case" && Math.abs(p.x - t.x0) < 0.05 && Math.abs(p.x + p.l - t.x1) < 0.05 && t.y - (p.y + p.h) < hType * 3) {
      p.h = t.y + 0.002 - p.y;
      p.type = "multiligne";
      continue;
    }
    const hauteur = Math.min(0.03, hType * 1.6);
    dernier = ajouter({ x: t.x0, y: t.y + 0.002 - hauteur, l: t.x1 - t.x0, h: hauteur, nom: libelle, type: typeDepuisLibelle(libelle) });
  }
  // « Observations : » seul sur sa ligne, au-dessus d'un paragraphe sans nom : c'est le nom du
  // paragraphe, et la ligne du libellé n'est pas une place à remplir.
  for (const c of [...aDroite]) {
    if (cales.has(c)) continue;
    const dessous = champs.find((d) => d !== c && !d.nom && d.type === "multiligne" && d.y >= c.y + c.h - 0.005 && d.y - (c.y + c.h) < hType * 2.5 && d.x <= c.x);
    if (!dessous) continue;
    dessous.nom = c.nom;
    champs.splice(champs.indexOf(c), 1);
  }
  return champs;
}

/**
 * §FORMULAIRE-TRAITS — Les traits horizontaux d'une image en niveaux de gris (une valeur de 0 à
 * 255 par point) : un trait fin (au plus `epaisseurMax` points d'épaisseur moyenne), d'au moins 5 %
 * de la largeur, avec du blanc juste au-dessus et juste au-dessous (une ligne de texte, elle, a des
 * jambages tout autour). Un scan penche un peu : les morceaux d'un trait d'une rangée à la suivante
 * sont recollés. Les filets d'un tableau ne sont pas des lignes à remplir : un trait qui touche un
 * trait vertical à l'un de ses bouts est écarté, comme un trait qui barre presque toute la page.
 */
export function traitsHorizontaux(gris: Uint8Array | Uint8ClampedArray, largeur: number, hauteur: number, epaisseurMax = 4): TraitFormulaire[] {
  // Un filet scanné est souvent gris clair : le seuil est plus haut que pour du texte.
  const sombre = (x: number, y: number) => gris[y * largeur + x] < 170;
  const min = Math.max(20, Math.round(largeur * 0.05));
  const colle = Math.max(3, Math.round(largeur * 0.004));
  // 1. Les suites de points sombres de chaque rangée (de petits trous sont enjambés).
  const bruts: { x0: number; x1: number; y: number }[] = [];
  for (let y = 0; y < hauteur; y++) {
    let debut = -1;
    let trous = 0;
    for (let x = 0; x <= largeur; x++) {
      const s = x < largeur && sombre(x, y);
      if (s) {
        if (debut < 0) debut = x;
        trous = 0;
      } else if (debut >= 0) {
        if (x < largeur && trous < colle) {
          trous++;
          continue;
        }
        const fin = x - trous - 1;
        if (fin - debut + 1 >= Math.min(min, 12)) bruts.push({ x0: debut, x1: fin, y });
        debut = -1;
        trous = 0;
      }
    }
  }
  // 2. Les morceaux d'un même trait (rangées voisines, bout à bout ou superposés) n'en font qu'un.
  const traits: { x0: number; x1: number; y0: number; y1: number; encre: number }[] = [];
  for (const b of bruts) {
    const t = traits.find((t) => b.y - t.y1 <= 1 && b.y >= t.y0 && b.x0 <= t.x1 + colle && b.x1 >= t.x0 - colle);
    if (t) {
      t.y1 = b.y;
      t.x0 = Math.min(t.x0, b.x0);
      t.x1 = Math.max(t.x1, b.x1);
      t.encre += b.x1 - b.x0 + 1;
    } else traits.push({ x0: b.x0, x1: b.x1, y0: b.y, y1: b.y, encre: b.x1 - b.x0 + 1 });
  }
  const vertical = (x: number, y0: number, y1: number) => {
    // Un trait vertical qui dépasse nettement au-dessus ou au-dessous du trait.
    const portee = Math.max(6, (y1 - y0 + 1) * 3);
    for (let dx = -2; dx <= 2; dx++) {
      const xx = Math.min(largeur - 1, Math.max(0, x + dx));
      let haut = 0;
      for (let y = y0 - 1; y >= Math.max(0, y0 - portee) && sombre(xx, y); y--) haut++;
      let bas = 0;
      for (let y = y1 + 1; y <= Math.min(hauteur - 1, y1 + portee) && sombre(xx, y); y++) bas++;
      if (haut >= portee || bas >= portee) return true;
    }
    return false;
  };
  // 3. Du blanc de part et d'autre : la part de points sombres d'une bande, au-dessus et au-dessous.
  const isole = (t: { x0: number; x1: number; y0: number; y1: number }) => {
    const bande = (ya: number, yb: number) => {
      let n = 0;
      let noirs = 0;
      for (let y = Math.max(0, ya); y <= Math.min(hauteur - 1, yb); y++) {
        for (let x = t.x0; x <= t.x1; x += 2) {
          n++;
          if (sombre(x, y)) noirs++;
        }
      }
      return n ? noirs / n : 0;
    };
    return bande(t.y0 - 4, t.y0 - 2) < 0.12 && bande(t.y1 + 2, t.y1 + 4) < 0.12;
  };
  const candidats = traits
    .filter((t) => t.x1 - t.x0 + 1 >= min && t.x1 - t.x0 < largeur * 0.85)
    .filter((t) => t.encre / (t.x1 - t.x0 + 1) <= epaisseurMax)
    .filter(isole)
    .filter((t) => !vertical(t.x0, t.y0, t.y1) && !vertical(t.x1, t.y0, t.y1));
  // 4. Deux traits de même étendue, l'un sous l'autre, avec de l'encre entre eux : les lignes d'un
  // tableau sans filets verticaux. Des lignes vides empilées (« Observations ») n'en ont pas.
  const tableau = new Set<(typeof candidats)[number]>();
  const pareil = Math.round(largeur * 0.02);
  for (const t of candidats) {
    const dessus = candidats
      .filter((u) => u !== t && u.y1 < t.y0 && t.y0 - u.y1 < Math.max(hauteur * 0.06, largeur * 0.08) && Math.abs(u.x0 - t.x0) <= pareil && Math.abs(u.x1 - t.x1) <= pareil)
      .sort((a, b) => b.y1 - a.y1)[0];
    if (!dessus) continue;
    let n = 0;
    let noirs = 0;
    for (let y = dessus.y1 + 3; y <= t.y0 - 3; y++) {
      for (let x = t.x0; x <= t.x1; x += 2) {
        n++;
        if (sombre(x, y)) noirs++;
      }
    }
    if (n && noirs / n > 0.015) {
      tableau.add(t);
      tableau.add(dessus);
    }
  }
  return candidats.filter((t) => !tableau.has(t)).map((t) => ({ x0: t.x0 / largeur, x1: (t.x1 + 1) / largeur, y: (t.y1 + 1) / hauteur }));
}

/** Les choix d'une liste, tapés un par ligne : sans vide ni doublon. */
export function lireOptions(texte: string): string[] {
  const vus = new Set<string>();
  return texte
    .split(/\r?\n/)
    .map((o) => o.trim())
    .filter((o) => o && !vus.has(o.toLowerCase()) && vus.add(o.toLowerCase()));
}

/** Le genre d'un rectangle tracé à la main : carré et petit, une case ; haut, un paragraphe. */
export function typeDeTrace(l: number, h: number, ratio: number): TypeChamp {
  // ratio : largeur sur hauteur de la page, pour comparer des fractions des deux axes.
  const lPage = l * ratio;
  if (h < 0.035 && Math.abs(lPage - h) < 0.4 * Math.max(lPage, h)) return "case";
  if (h > 0.045) return "multiligne";
  return "texte";
}

/** Ce qui manque pour écrire le formulaire, en clair (vide : tout va bien). */
export function problemes(champs: ChampFormulaire[]): string[] {
  const p: string[] = [];
  const noms = new Map<string, number>();
  for (const c of champs) noms.set(c.nom.trim().toLowerCase(), (noms.get(c.nom.trim().toLowerCase()) ?? 0) + 1);
  if (champs.some((c) => !c.nom.trim())) p.push("Un champ n'a pas de nom.");
  const doubles = [...noms.entries()].filter(([n, k]) => n && k > 1).map(([n]) => champs.find((c) => c.nom.trim().toLowerCase() === n)!.nom.trim());
  if (doubles.length) p.push(`Deux champs portent le même nom (${doubles.join(", ")}) : ils se rempliraient ensemble.`);
  const listes = champs.filter((c) => c.type === "liste" && (c.options?.length ?? 0) < 2);
  if (listes.length) p.push(`Une liste de choix a besoin d'au moins deux choix (${listes.map((c) => c.nom || "sans nom").join(", ")}).`);
  return p;
}
