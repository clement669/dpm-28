/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §CALCUL-MOTEUR — Version 0.111.0 : le moteur de calcul du tableur. Il sait quelle formule dépend de quelle
 * case, et ne recalcule que ce qu'un changement touche, dans le bon ordre.
 *
 * Pourquoi un moteur maison plutôt qu'HyperFormula (gardé pour contrôler les classeurs de « Rapprocher deux
 * tableaux ») : cinq mille RECHERCHEX sur cinq mille lignes lui demandaient plusieurs secondes à chaque saisie,
 * et il lui manque LET, LAMBDA, TRIERPAR, RANG et d'autres. Ici, une plage où l'on cherche est classée une fois
 * (§CALCUL-INDEX), et toutes les formules s'en servent.
 *
 * Comment ça marche. Chaque formule est un nœud. Quand une case change, on marque tout ce qui en dépend, de
 * proche en proche (`salir`), puis on calcule chaque nœud après ceux dont il a besoin (`calculerNoeud`, avec
 * une pile à nous : dix mille cases à la file ne font pas déborder celle du navigateur). Une formule qui remplit
 * plusieurs cases les pose dans `feuille.repandu` ; ce qui les lit est alors recalculé à son tour.
 */
import { Cellule, Classeur, estErreur, Feuille, Valeur } from "../classeur/modele";
import { cle, colonneDe, COLONNES_MAX, ligneDe, LIGNES_MAX, Plage } from "../classeur/refs";
import { nombreDe } from "../classeur/saisie";
import { viser } from "../classeur/tableaux";
import { Arbre, FormuleFausse, lireFormule } from "./ast";
import { demandeTableau, evaluer, nomDefini } from "./evaluer";
import { FONCTIONS } from "./registre";
import { BOUCLE, cleValeur, enMat, garde, Index, Lambda, Lecteur, Mat, NOM, OMIS, PROPAGATION, Ref, seule, V, VIDE } from "./valeurs";

interface PlageSuivie {
  f: Feuille;
  p: Plage;
  noeuds: Set<Noeud>;
  index: Index | null;
  /** Le dernier tour de calcul où toutes ses cases étaient à jour, et où elle a été marquée. */
  propre: number;
  sali: number;
}
interface Noeud {
  f: Feuille;
  k: number;
  arbre: Arbre | null;
  cases: { f: Feuille; k: number }[];
  plages: PlageSuivie[];
  volatile: boolean;
  /** Lit des cases qu'on ne connaît qu'en calculant (INDIRECT, DECALER). */
  dynamique: boolean;
  /** 0 à calculer, 1 en cours, 2 à jour. */
  etat: 0 | 1 | 2;
  /** Pour repérer les ronds (`calculerNoeud`) : ordre d'arrivée, plus ancien nœud en cours qu'il atteint, exploré ou non. */
  indice: number;
  bas: number;
  ferme: boolean;
  /** Cases remplies (ou voulues, si la place est prise). */
  h: number;
  w: number;
  bloque: boolean;
}
interface Suivi {
  noeuds: Map<number, Noeud>;
  /** Qui lit cette case, seule. */
  lecteurs: Map<number, Set<Noeud>>;
  /** Les plages lues, rangées par colonne ; les très larges à part. */
  parColonne: Map<number, Set<PlageSuivie>>;
  larges: Set<PlageSuivie>;
  /** Quelle formule a rempli cette case. */
  maitre: Map<number, Noeud>;
  /** La dernière ligne et la dernière colonne remplies ; null : à recompter. */
  bord: { l: number; c: number } | null;
}

/** Une valeur telle qu'une case la garde. */
const pourCase = (v: Valeur): Valeur => (v === null ? 0 : typeof v === "number" && !Number.isFinite(v) ? { e: "#NUM!" } : v);

export class Moteur implements Lecteur {
  private suivis = new Map<Feuille, Suivi>();
  private toutesPlages = new Map<string, PlageSuivie>();
  private volatils = new Set<Noeud>();
  private parNom = new Map<string, Feuille>();
  private tour = 0;
  private salis: Noeud[] = [];
  private enDynamique = 0;
  private compteur = 0;
  private bloques = new Set<Noeud>();
  maintenant = 0;
  /** Les formules que l'outil ne sait pas calculer : leur dernier résultat connu est gardé. */
  figees = new Set<string>();

  constructor(readonly cl: Classeur) {
    this.reconstruire(false);
  }

  /** Tout relire (feuilles, lignes ou colonnes ont bougé) ; `tout` : recalculer aussi chaque formule. */
  reconstruire(tout: boolean): void {
    this.suivis = new Map();
    this.toutesPlages = new Map();
    this.volatils = new Set();
    this.bloques = new Set();
    this.figees = new Set();
    this.salis = [];
    this.parNom = new Map(this.cl.feuilles.map((f) => [f.nom.toLocaleLowerCase("fr"), f]));
    for (const f of this.cl.feuilles) this.suivis.set(f, { noeuds: new Map(), lecteurs: new Map(), parColonne: new Map(), larges: new Set(), maitre: new Map(), bord: null });
    for (const f of this.cl.feuilles) {
      const s = this.suivis.get(f)!;
      const maitres = new Set<number>();
      for (const [k, c] of f.cel) {
        if (c.f === undefined) continue;
        const n = this.inscrire(f, k, c);
        if (c.mat && (c.mat[0] > 1 || c.mat[1] > 1) && !estErreur(c.v)) {
          [n.h, n.w] = c.mat;
          for (let i = 1; i < n.h * n.w; i++) {
            const kk = k + Math.floor(i / n.w) * COLONNES_MAX + (i % n.w);
            s.maitre.set(kk, n);
            maitres.add(kk);
          }
        }
        if (tout || c.v === undefined) this.salir(n);
      }
      for (const k of f.repandu.keys()) if (!maitres.has(k)) f.repandu.delete(k);
    }
    this.finir(this.volatils);
  }
  /** Ces cases ont changé (saisie, collage, annulation) : le reste suit. */
  changer(cases: { f: Feuille; k: number }[]): void {
    this.tour++;
    const vus: { f: Feuille; k: number }[] = [];
    for (const { f, k } of cases) {
      const s = this.suivis.get(f);
      if (!s) continue;
      s.bord = null;
      const vieux = s.noeuds.get(k);
      if (vieux) this.oublier(vieux);
      const m = s.maitre.get(k);
      if (m) this.salir(m);
      const c = f.cel.get(k);
      if (c?.f !== undefined) this.salir(this.inscrire(f, k, c));
      vus.push({ f, k });
    }
    this.propager(vus);
    this.finir(this.volatils);
  }
  /** Des lignes ont été filtrées ou cachées : les SOUS.TOTAL se refont. */
  lignesCachees(): void {
    this.tour++;
    const t: Noeud[] = [];
    for (const s of this.suivis.values()) for (const n of s.noeuds.values()) if (/\b(SUBTOTAL|AGGREGATE)\(/.test(n.f.cel.get(n.k)?.f ?? "")) t.push(n);
    this.finir(t);
  }

  // ————— Inscrire et oublier une formule
  private inscrire(f: Feuille, k: number, c: Cellule): Noeud {
    const n: Noeud = { f, k, arbre: null, cases: [], plages: [], volatile: false, dynamique: false, etat: 2, indice: 0, bas: 0, ferme: false, h: 1, w: 1, bloque: false };
    const s = this.suivis.get(f)!;
    s.noeuds.set(k, n);
    try {
      n.arbre = lireFormule(c.f!);
    } catch (e) {
      if (!(e instanceof FormuleFausse)) throw e;
    }
    const connue = n.arbre !== null && this.dependances(n, n.arbre, new Set(), 0);
    if (!connue && c.v !== undefined && !(estErreur(c.v) && c.v.e === "#NAME?")) {
      this.figees.add(`${f.id}:${k}`);
      n.arbre = null;
    }
    if (n.volatile) this.volatils.add(n);
    return n;
  }
  /** Relève ce que lit une formule ; faux si elle emploie une fonction inconnue ou un autre fichier. */
  private dependances(n: Noeud, a: Arbre, vars: Set<string>, prof: number): boolean {
    const voir = (y: Arbre) => this.dependances(n, y, vars, prof);
    switch (a.t) {
      case "ref": {
        if (a.feuille?.includes("[")) return false;
        const f = a.feuille === undefined ? n.f : this.feuille(a.feuille);
        if (f) this.lireDe(n, f, a.p);
        return true;
      }
      case "tab": {
        const v = viser(this.cl, a.s, n.f, ligneDe(n.k), colonneDe(n.k));
        if (typeof v !== "string") this.lireDe(n, v.feuille, v.plage);
        return true;
      }
      case "nom": {
        if (vars.has(a.n.toUpperCase())) return true;
        const d = nomDefini({ m: this, f: n.f }, a.n, a.feuille);
        if (d === undefined) {
          const v = viser(this.cl, a.n, n.f, ligneDe(n.k), colonneDe(n.k));
          if (typeof v !== "string") this.lireDe(n, v.feuille, v.plage);
          return true;
        }
        if (prof > 40) return true;
        try {
          return this.dependances(n, lireFormule(d), new Set(), prof + 1);
        } catch {
          return true;
        }
      }
      case "op":
        return [voir(a.a), voir(a.b)].every(Boolean);
      case "moins":
      case "pour":
      case "dieze":
      case "arobase":
        return voir(a.a);
      case "appel":
        return [voir(a.f), ...a.a.map(voir)].every(Boolean);
      case "f": {
        if (a.n === "LET" || a.n === "LAMBDA") {
          const v2 = new Set(vars);
          for (const y of a.a) if (y.t === "nom") v2.add(y.n.toUpperCase());
          return a.a.map((y) => this.dependances(n, y, v2, prof)).every(Boolean);
        }
        const d = FONCTIONS.get(a.n);
        if (d?.volatile) n.volatile = true;
        if (a.n === "INDIRECT" || a.n === "OFFSET") n.dynamique = true;
        const connue = d !== undefined || vars.has(a.n) || (nomDefini({ m: this, f: n.f }, a.n) !== undefined && voir({ t: "nom", n: a.n }));
        // ROW(A1), LIGNES(A:A) ne lisent pas le contenu ; les suivre quand même est sans danger.
        return [connue, ...a.a.map(voir)].every(Boolean);
      }
    }
    return true;
  }
  private lireDe(n: Noeud, f: Feuille, p: Plage): void {
    const s = this.suivis.get(f);
    if (!s) return;
    if (p.l1 === p.l2 && p.c1 === p.c2) {
      const k = cle(p.l1, p.c1);
      let q = s.lecteurs.get(k);
      if (!q) s.lecteurs.set(k, (q = new Set()));
      if (!q.has(n)) {
        q.add(n);
        n.cases.push({ f, k });
      }
      return;
    }
    const c = `${f.id}!${p.l1},${p.c1},${p.l2},${p.c2}`;
    let q = this.toutesPlages.get(c);
    if (!q) {
      this.toutesPlages.set(c, (q = { f, p, noeuds: new Set(), index: null, propre: 0, sali: 0 }));
      if (p.c2 - p.c1 > 40) s.larges.add(q);
      else
        for (let i = p.c1; i <= p.c2; i++) {
          let e = s.parColonne.get(i);
          if (!e) s.parColonne.set(i, (e = new Set()));
          e.add(q);
        }
    }
    if (!q.noeuds.has(n)) {
      q.noeuds.add(n);
      n.plages.push(q);
    }
  }
  private oublier(n: Noeud): void {
    const s = this.suivis.get(n.f)!;
    s.noeuds.delete(n.k);
    this.volatils.delete(n);
    this.bloques.delete(n);
    this.figees.delete(`${n.f.id}:${n.k}`);
    n.etat = 2;
    for (const c of n.cases) {
      const q = this.suivis.get(c.f)!.lecteurs.get(c.k);
      q?.delete(n);
      if (q?.size === 0) this.suivis.get(c.f)!.lecteurs.delete(c.k);
    }
    for (const q of n.plages) {
      q.noeuds.delete(n);
      if (q.noeuds.size) continue;
      const t = this.suivis.get(q.f)!;
      this.toutesPlages.delete(`${q.f.id}!${q.p.l1},${q.p.c1},${q.p.l2},${q.p.c2}`);
      t.larges.delete(q);
      if (q.p.c2 - q.p.c1 <= 40) for (let i = q.p.c1; i <= q.p.c2; i++) t.parColonne.get(i)?.delete(q);
    }
    this.propager(this.reprendre(n));
  }
  /** Retire les cases que ce nœud avait remplies ; rend celles qui ont changé. */
  private reprendre(n: Noeud): { f: Feuille; k: number }[] {
    const r: { f: Feuille; k: number }[] = [];
    if (n.h * n.w > 1 && !n.bloque) {
      const s = this.suivis.get(n.f)!;
      for (let i = 1; i < n.h * n.w; i++) {
        const k = n.k + Math.floor(i / n.w) * COLONNES_MAX + (i % n.w);
        if (s.maitre.get(k) !== n) continue;
        s.maitre.delete(k);
        n.f.repandu.delete(k);
        r.push({ f: n.f, k });
      }
      s.bord = null;
    }
    n.h = n.w = 1;
    n.bloque = false;
    return r;
  }

  // ————— Marquer ce qui est à refaire
  private salir(n: Noeud): boolean {
    if (n.etat === 0) return false;
    n.etat = 0;
    this.salis.push(n);
    return true;
  }
  private propager(depart: { f: Feuille; k: number }[]): void {
    const file = depart;
    for (const n of this.bloques) if (depart.some((d) => d.f === n.f && this.convoite(n, d.k)) && this.salir(n)) file.push(n);
    for (let i = 0; i < file.length; i++) {
      const { f, k } = file[i];
      const s = this.suivis.get(f);
      if (!s) continue;
      const suivre = (n: Noeud) => {
        if (!this.salir(n)) return;
        file.push(n);
      };
      s.lecteurs.get(k)?.forEach(suivre);
      const l = ligneDe(k);
      const c = colonneDe(k);
      const voir = (q: PlageSuivie) => {
        if (l < q.p.l1 || l > q.p.l2 || c < q.p.c1 || c > q.p.c2) return;
        q.index = null;
        if (q.sali === this.tour) return;
        q.sali = this.tour;
        q.noeuds.forEach(suivre);
      };
      s.parColonne.get(c)?.forEach(voir);
      s.larges.forEach(voir);
    }
  }
  private convoite(n: Noeud, k: number): boolean {
    const dl = ligneDe(k) - ligneDe(n.k);
    const dc = colonneDe(k) - colonneDe(n.k);
    return dl >= 0 && dc >= 0 && dl < n.h && dc < n.w;
  }

  // ————— Calculer
  private finir(plus: Iterable<Noeud>): void {
    this.maintenant = maintenant();
    const v = [...plus].filter((n) => this.salir(n));
    if (v.length) this.propager(v);
    for (let passe = 0; this.salis.length && passe < 60; passe++) {
      this.tour++;
      const lot = this.salis;
      this.salis = [];
      this.remues = [];
      this.ranger(lot);
      for (const n of lot) if (n.etat === 0) this.calculerNoeud(n);
      if (this.remues.length) {
        this.tour++;
        this.propager(this.remues);
      }
    }
    this.salis.forEach((n) => (n.etat = 2));
    this.salis = [];
  }
  private remues: { f: Feuille; k: number }[] = [];

  /**
   * Calcule un nœud après ceux qu'il lit. Des formules qui se lisent en rond (repérées à la manière de Tarjan : un
   * groupe dont chacun mène à tous les autres) donnent toutes #BOUCLE!, dans quelque ordre qu'on les prenne.
   */
  private calculerNoeud(depart: Noeud): void {
    const pile = [depart];
    const groupe: Noeud[] = [];
    const clore = (n: Noeud, v: V) => {
      n.etat = 2;
      this.poser(n, v);
    };
    while (pile.length) {
      const n = pile[pile.length - 1];
      if (n.etat === 2 || (n.etat === 1 && n.ferme)) {
        pile.pop();
        continue;
      }
      const premier = n.etat === 0;
      let soi = false;
      if (premier) {
        n.etat = 1;
        n.ferme = false;
        n.indice = n.bas = ++this.compteur;
        groupe.push(n);
      }
      const avant = pile.length;
      const voir = (d: Noeud | undefined) => {
        if (!d || d.etat === 2) return;
        if (d === n) soi = true;
        else if (d.etat === 1) n.bas = Math.min(n.bas, d.ferme ? d.bas : d.indice);
        else pile.push(d);
      };
      for (const { f, k } of n.cases) {
        const s = this.suivis.get(f)!;
        voir(s.noeuds.get(k) ?? s.maitre.get(k));
      }
      for (const q of n.plages) if (q.propre !== this.tour) this.dansPlage(q, voir);
      if (pile.length > avant) continue;
      pile.pop();
      n.ferme = true;
      if (n.bas < n.indice) continue; // fait partie d'un rond dont la tête est plus haut
      if (groupe[groupe.length - 1] === n && !soi) {
        groupe.pop();
        for (const q of n.plages) q.propre = this.tour;
        // Pendant le calcul, « en cours » : une formule qui se lit elle-même par INDIRECT est reconnue.
        this.poser(n, this.resultat(n));
        n.etat = 2;
      } else for (let d = groupe.pop(); d; d = d === n ? undefined : groupe.pop()) clore(d, BOUCLE);
    }
    for (const n of groupe) clore(n, BOUCLE);
  }
  /**
   * §CALCUL-ATTENTE — Les formules encore à calculer dans une plage. Rangées par colonne puis par ligne au début du
   * tour ; `suivant` saute celles déjà faites (cinq mille « SOMME(B$1:B9) » ne relisent pas cinq mille fois la colonne).
   */
  private attente = new Map<Feuille, Map<number, { l: number[]; n: Noeud[]; suivant: Int32Array }>>();
  private ranger(lot: Noeud[]): void {
    const t = new Map<Feuille, Map<number, Noeud[]>>();
    for (const n of lot) {
      let f = t.get(n.f);
      if (!f) t.set(n.f, (f = new Map()));
      const c = colonneDe(n.k);
      const q = f.get(c);
      if (q) q.push(n);
      else f.set(c, [n]);
    }
    this.attente = new Map([...t].map(([f, cs]) => [f, new Map([...cs].map(([c, n]) => {
      n.sort((a, b) => a.k - b.k);
      return [c, { l: n.map((x) => ligneDe(x.k)), n, suivant: Int32Array.from({ length: n.length + 1 }, (_, i) => i) }];
    }))]));
  }
  private dansPlage(q: PlageSuivie, fn: (n: Noeud) => void): void {
    const cs = this.attente.get(q.f);
    if (!cs) return;
    const { l1, l2, c1, c2 } = q.p;
    const colonne = (c: number) => {
      const a = cs.get(c);
      if (!a) return;
      let g = 0;
      let d = a.l.length;
      while (g < d) {
        const m = (g + d) >> 1;
        if (a.l[m] < l1) g = m + 1;
        else d = m;
      }
      const libre = (i: number) => {
        let j = i;
        while (j < a.n.length && (a.suivant[j] !== j || a.n[j].etat === 2)) {
          if (a.suivant[j] === j) a.suivant[j] = j + 1;
          j = a.suivant[j];
        }
        while (i !== j) {
          const apres = a.suivant[i];
          a.suivant[i] = j;
          i = apres;
        }
        return j;
      };
      for (let i = libre(g); i < a.n.length && a.l[i] <= l2; i = libre(i + 1)) fn(a.n[i]);
    };
    if (cs.size < c2 - c1) for (const c of cs.keys()) c >= c1 && c <= c2 && colonne(c);
    else for (let c = c1; c <= c2; c++) colonne(c);
    // Une plage peut aussi contenir ce qu'une autre formule remplit : la repasse suivante s'en charge (`remues`).
  }
  private resultat(n: Noeud): V {
    if (!n.arbre) return n.f.cel.get(n.k)?.v ?? NOM;
    if (this.figees.has(`${n.f.id}:${n.k}`)) return n.f.cel.get(n.k)?.v ?? NOM;
    const mat = n.f.cel.get(n.k)?.mat !== undefined;
    const x = { m: this, f: n.f, l: ligneDe(n.k), c: colonneDe(n.k) };
    if (n.dynamique) this.enDynamique++;
    try {
      return garde(() => {
        const v = evaluer(n.arbre!, x, mat);
        if (v instanceof Lambda) return VIDE;
        if (v === OMIS) return 0;
        if (!mat || (v instanceof Ref && v.un)) return seule(v, x);
        if (v instanceof Ref && v.h * v.w > 1000000) return enMat(this.borner(v), this);
        return v instanceof Ref || v instanceof Mat ? enMat(v, this) : v;
      });
    } finally {
      if (n.dynamique) this.enDynamique--;
    }
  }
  private poser(n: Noeud, v: V): void {
    const c = n.f.cel.get(n.k);
    if (!c) return;
    let m = v instanceof Mat && v.d.length > 1 ? v : null;
    const avant = new Map<number, Valeur>();
    if (n.h * n.w > 1 && !n.bloque) for (let i = 1; i < n.h * n.w; i++) {
      const k = n.k + Math.floor(i / n.w) * COLONNES_MAX + (i % n.w);
      avant.set(k, n.f.repandu.get(k) ?? null);
    }
    if (n.h * n.w > 1 || n.bloque) this.reprendre(n);
    this.bloques.delete(n);
    let un: Valeur = m ? m.d[0] : v instanceof Mat ? v.d[0] : (v as Valeur);
    if (m && !this.placeLibre(n, m)) {
      [n.h, n.w, n.bloque] = [m.h, m.w, true];
      this.bloques.add(n);
      m = null;
      un = PROPAGATION;
    }
    if (m) {
      const s = this.suivis.get(n.f)!;
      [n.h, n.w] = [m.h, m.w];
      for (let i = 1; i < m.d.length; i++) {
        const k = n.k + Math.floor(i / m.w) * COLONNES_MAX + (i % m.w);
        s.maitre.set(k, n);
        const y = pourCase(m.d[i]);
        n.f.repandu.set(k, y);
        if (avant.has(k) && cleValeur(avant.get(k)!) === cleValeur(y)) avant.delete(k);
        else this.remues.push({ f: n.f, k });
      }
      if (s.bord) s.bord = { l: Math.max(s.bord.l, ligneDe(n.k) + m.h - 1), c: Math.max(s.bord.c, colonneDe(n.k) + m.w - 1) };
    }
    for (const k of avant.keys()) if (!m || !this.convoite(n, k)) this.remues.push({ f: n.f, k });
    // Qui lit « B2# » lit toute la zone : elle a changé, on repasse par sa première case.
    if (this.remues.length && c.mat) this.remues.push({ f: n.f, k: n.k });
    const plus: Partial<Cellule> = c.mat ? { mat: m ? [m.h, m.w] : [1, 1] } : {};
    n.f.cel.set(n.k, { ...c, v: pourCase(un), ...plus });
  }
  private placeLibre(n: Noeud, m: Mat): boolean {
    const [l, c] = [ligneDe(n.k), colonneDe(n.k)];
    if (l + m.h > LIGNES_MAX || c + m.w > COLONNES_MAX) return false;
    const s = this.suivis.get(n.f)!;
    for (const p of n.f.fusions) if (p.l1 < l + m.h && p.l2 >= l && p.c1 < c + m.w && p.c2 >= c) return false;
    for (let i = 1; i < m.d.length; i++) {
      const k = n.k + Math.floor(i / m.w) * COLONNES_MAX + (i % m.w);
      const x = n.f.cel.get(k);
      if (x && (x.f !== undefined || (x.v !== undefined && x.v !== null))) return false;
      const y = s.maitre.get(k);
      if (y && y !== n) return false;
    }
    return true;
  }

  // ————— Ce que les fonctions demandent
  feuille(nom: string): Feuille | undefined {
    return this.parNom.get(nom.toLocaleLowerCase("fr"));
  }
  lire(f: Feuille, l: number, c: number): Valeur {
    const k = l * COLONNES_MAX + c;
    if (this.enDynamique) {
      const s = this.suivis.get(f)!;
      const n = s.noeuds.get(k) ?? s.maitre.get(k);
      if (n?.etat === 0) this.calculerNoeud(n);
      else if (n?.etat === 1) throw BOUCLE;
    }
    const x = f.cel.get(k);
    if (x?.v !== undefined) return x.v;
    return f.repandu.get(k) ?? null;
  }
  borner(r: Ref): Ref {
    const { l1, c1, l2, c2 } = r.p;
    if ((l2 - l1) * (c2 - c1 + 1) < 64 && c2 - c1 < 64) return r;
    const s = this.suivis.get(r.f)!;
    if (!s.bord) {
      let l = 0;
      let c = 0;
      for (const [k, x] of r.f.cel) {
        if (x.v === undefined && x.f === undefined) continue;
        l = Math.max(l, Math.floor(k / COLONNES_MAX));
        c = Math.max(c, k % COLONNES_MAX);
      }
      for (const k of r.f.repandu.keys()) {
        l = Math.max(l, Math.floor(k / COLONNES_MAX));
        c = Math.max(c, k % COLONNES_MAX);
      }
      s.bord = { l, c };
    }
    if (l2 <= s.bord.l && c2 <= s.bord.c) return r;
    return new Ref(r.f, { l1, c1, l2: Math.max(l1, Math.min(l2, s.bord.l)), c2: Math.max(c1, Math.min(c2, s.bord.c)) });
  }
  /** §CALCUL-INDEX — Une colonne classée par valeur, gardée tant que rien n'y change. */
  index(r: Ref): Index {
    const { l1, c1, l2, c2 } = r.p;
    const suivie = this.toutesPlages.get(`${r.f.id}!${l1},${c1},${l2},${c2}`) ?? this.passagere(r);
    if (suivie.index) return suivie.index;
    const rangs = new Map<string, number[]>();
    const b = this.borner(r).p;
    for (let l = b.l1; l <= b.l2; l++) {
      const v = this.lire(r.f, l, c1);
      if (v === null) continue;
      const ajouter = (k: string) => {
        const t = rangs.get(k);
        if (t) t.push(l - l1);
        else rangs.set(k, [l - l1]);
      };
      ajouter(cleValeur(v));
      if (typeof v === "string") {
        const n = nombreDe(v);
        if (n !== null) ajouter(`x${n}`);
      }
    }
    return (suivie.index = { rangs });
  }
  /** La première colonne d'un tableau de RECHERCHEV n'est suivie qu'avec lui : on s'appuie sur le tour de calcul. */
  private passageres = new Map<string, PlageSuivie>();
  private passagere(r: Ref): PlageSuivie {
    const c = `${r.f.id}!${r.p.l1},${r.p.c1},${r.p.l2}`;
    let q = this.passageres.get(c);
    if (!q || q.sali !== this.tour) this.passageres.set(c, (q = { f: r.f, p: r.p, noeuds: new Set(), index: null, propre: 0, sali: this.tour }));
    return q;
  }
  ligneCachee(f: Feuille, l: number, filtre: boolean): boolean {
    if (!f.ligs.get(l)?.cache) return false;
    if (!filtre) return true;
    const p = [f.filtre?.criteres.length ? f.filtre.plage : null, ...f.tableaux.map((t) => (t.filtre?.length ? t.plage : null))];
    return p.some((q) => q !== null && l > q.l1 && l <= q.l2);
  }
  estTotal(f: Feuille, l: number, c: number): boolean {
    const x = f.cel.get(cle(l, c))?.f;
    return x !== undefined && /\b(SUBTOTAL|AGGREGATE)\(/.test(x);
  }
  repandu(f: Feuille, l: number, c: number): Ref | null {
    const n = this.suivis.get(f)?.noeuds.get(cle(l, c));
    if (!n || !f.cel.get(n.k)?.mat || n.bloque) return null;
    return new Ref(f, { l1: l, c1: c, l2: l + n.h - 1, c2: c + n.w - 1 });
  }
  /** La formule qui a rempli cette case, s'il y en a une. */
  source(f: Feuille, k: number): number | undefined {
    return this.suivis.get(f)?.maitre.get(k)?.k;
  }

  /** Cette formule, écrite ici, peut-elle remplir plusieurs cases ? */
  demandeTableau(f: Feuille, k: number, formule: string): boolean {
    let a: Arbre;
    try {
      a = lireFormule(formule);
    } catch {
      return false;
    }
    const plusieurs = (y: Arbre): boolean => {
      const v = y.t === "tab" || (y.t === "nom" && nomDefini({ m: this, f }, y.n, y.feuille) === undefined) ? viser(this.cl, y.t === "tab" ? y.s : (y as { n: string }).n, f, ligneDe(k), colonneDe(k)) : null;
      if (v) return typeof v !== "string" && (v.plage.l1 !== v.plage.l2 || v.plage.c1 !== v.plage.c2);
      if (y.t !== "nom") return false;
      const d = nomDefini({ m: this, f }, y.n, y.feuille)!;
      try {
        return demandeTableau(lireFormule(d), () => false);
      } catch {
        return false;
      }
    };
    return demandeTableau(a, plusieurs);
  }
  /** Le résultat d'une formule essayée ici, sans rien poser (aperçu pendant la saisie, mises en forme conditionnelles). */
  essayer(f: Feuille, k: number, formule: string, mat = false): Valeur | Mat {
    let a: Arbre;
    try {
      a = lireFormule(formule);
    } catch {
      return NOM;
    }
    const x = { m: this, f, l: ligneDe(k), c: colonneDe(k) };
    return garde(() => {
      const v = evaluer(a, x, mat);
      if (v instanceof Lambda || v === OMIS) return VIDE;
      if (mat && (v instanceof Mat || (v instanceof Ref && !v.un))) return enMat(v, this);
      return seule(v, x);
    }) as Valeur | Mat;
  }
}

/** L'instant présent à l'heure du poste, en numéro de jour. */
export function maintenant(): number {
  const d = new Date();
  return (d.getTime() - d.getTimezoneOffset() * 60000) / 86400000 + 25569;
}
