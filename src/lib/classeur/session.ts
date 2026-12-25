/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §CLASSEUR-SESSION — Version 0.111.0 : tout ce qu'on peut faire devant un classeur ouvert, sans rien savoir de
 * l'écran : où l'on est, ce qui est choisi, ce qu'on tape, et chaque commande du ruban. La grille et le ruban
 * n'ont plus qu'à montrer cet état et à appeler ces commandes ; les tests, eux, s'en servent sans navigateur.
 */
import { Atelier, Vue } from "./atelier";
import { LARGEUR_DEFAUT, pixelsDim } from "./axes";
import { choixEn, formatDevine, refuser } from "./controler";
import { convertir, enCoche, Forme, formeEn, regleCocher } from "./cocher";
import { assorties, BLANC, contraste } from "./couleurs";
import { complet, estDate, montrer } from "./formats";
import { fixer, Guide, guider, ecrirePointee, relire } from "./guide";
import { depuisFrancais, erreurFr, versFrancais } from "./jetons";
import { Cellule, CritereFiltre, Dim, estErreur, etendue, Feuille, Graphique, MiseEnForme, nomLibre, Rabat, RegleMfc, Style, TableauNomme, Validation, VueFeuille } from "./modele";
import { Allure, allureDe, Bords, estColonnes, estLignes, Op } from "./operations";
import { aDesTitres, avecFusions, fusionEn, pleine, region, sansTotal, sauter, utile, valeurDe } from "./parcourir";
import { Colle, coller, Copie, copier, FaconColler } from "./pressePapiers";
import { adresse, Axe, cle, COLONNES_MAX, contient, dansPlage, decalerIndice, decalerPlage, ecrirePlage, lettres, LIGNES_MAX, Plage, seCroisent } from "./refs";
import { formule, place } from "./recaler";
import { remplir } from "./remplir";
import { lireSaisie } from "./saisie";
import { CleDeTri, filtrer, refusTri, trier, zoneEn, zonesFiltre } from "./trierFiltrer";
import { accorder, accroche, agrandir, ajouterLignes, basculerTotaux, choisirTotal, colonneAPropager, creerTableau, defaireTableau, deplacerColonne, plusLongueLigne, propager, proposerTableau, refusColonnes, refusTableau, renommerTableau, tableauDeColonnes, tableauEn } from "./objetTableau";
import { rabatEn, refusRabat } from "./rabats";
import { corps, enAdresses } from "./tableaux";
import type { Verifiee } from "./assistant";
import { proposerGraphique } from "./graphique";
import { appliquerVue, etatVue, memeVue, VIDE } from "./vues";
import { Comprise, comprendre, Lecture } from "./francais";
import { aCote, Nettoyage, Suspecte, Zone, zoneDe } from "./verifier";
import type { Fiche } from "../annuaire";
import { champEcole, comparer, completer, ecrireNeuves, insererEcoles, reconnaitre, Savoir, SourceEcoles } from "./ecoles";

export interface Case {
  l: number;
  c: number;
}
/** Une saisie en cours, dans la case ou dans la barre de formule. */
export interface EnSaisie {
  /** La feuille et la case où elle ira (on peut regarder une autre feuille pour y pointer une plage). */
  f: string;
  l: number;
  c: number;
  texte: string;
  curseur: number;
  dans: "case" | "barre";
  /** On vient de taper directement : les flèches valident. Après F2 ou un clic, elles déplacent le curseur. */
  tapee: boolean;
  /** Ce que contenait la case en y entrant : ressortir sans rien changer n'efface pas ce qu'un collègue y a mis depuis. */
  depart: string;
  /** La plage pointée à la souris ou aux flèches, encore remplaçable. */
  pointee?: { de: number; a: number; f: string; ancre: Case; tete: Case };
}
export interface Message {
  texte: string;
  genre: "erreur" | "info";
  n: number;
}
export type Sens = "bas" | "haut" | "droite" | "gauche" | null;
const plageDe = (a: Case, b: Case): Plage => ({ l1: Math.min(a.l, b.l), c1: Math.min(a.c, b.c), l2: Math.max(a.l, b.l), c2: Math.max(a.c, b.c) });
const borner = (x: number, max: number) => Math.min(Math.max(0, x), max);
const nombreDe = (n: number, un: string, plusieurs = `${un}s`) => `${n} ${n > 1 ? plusieurs : un}`;

/** Une formule en cours de frappe, en français, après le geste d'un collègue. Incomplète ou bizarre, elle reste telle quelle. */
function traduire(t: string, f: string, g: Op): string {
  const interne = depuisFrancais(t);
  if (versFrancais(interne).toUpperCase() !== t.toUpperCase()) return t;
  const neuf = formule(interne, f, g);
  return neuf === interne ? t : versFrancais(neuf);
}

/** Le contenu d'une case comme on le retaperait : la formule en français, une date en date, un nombre en entier. */
export function textePourSaisir(x: Cellule | undefined): string {
  if (!x) return "";
  if (x.f !== undefined) return versFrancais(x.f);
  const v = x.v;
  if (v === null || v === undefined) return "";
  if (typeof v === "boolean") return v ? "VRAI" : "FAUX";
  if (estErreur(v)) return erreurFr(v.e);
  if (typeof v === "number") {
    const fmt = x.s?.fmt;
    if (estDate(fmt) && v >= 0) {
      const jour = Number.isInteger(v);
      return montrer(v, v < 1 ? "hh:mm" : jour ? "dd/mm/yyyy" : "dd/mm/yyyy hh:mm").t;
    }
    return fmt?.includes("%") ? `${complet(Number((v * 100).toPrecision(15)))}%` : complet(v);
  }
  // Un texte qui ressemble à autre chose garde l'apostrophe qui le protège.
  const s = lireSaisie(v, x.s?.fmt);
  return typeof s.v !== "string" || v.startsWith("=") || v.startsWith("'") ? `'${v}` : v;
}

export class Session {
  version = 0;
  feuille: string;
  /** L'ancre est la case active ; la tête, l'autre coin. */
  ancre: Case = { l: 0, c: 0 };
  tete: Case = { l: 0, c: 0 };
  /** Pendant qu'on circule dans une sélection avec Entrée, elle reste telle quelle. */
  private garder: Plage | null = null;
  /** D'autres plages, choisies avec Ctrl. */
  autres: Plage[] = [];
  /** Lignes ou colonnes entières, choisies par leur en-tête. */
  entier: Axe | "tout" | null = null;
  saisie: EnSaisie | null = null;
  copie: Copie | null = null;
  message: Message | null = null;
  lectureSeule = false;
  /** Le pinceau : la prochaine plage choisie prendra l'allure copiée. */
  pinceau: Copie | null = null;
  /** La colonne où commence une suite de Tab : Entrée y revient. */
  private retour: number | null = null;
  private lieux = new Map<string, { ancre: Case; tete: Case }>();
  private abonnes = new Set<() => void>();
  private detacher: () => void;
  private guides: { cle: string; g: Guide } | null = null;
  /** Lignes et colonnes que des collègues viennent d'insérer ou de supprimer : la grille garde sa vue en place. */
  bouge: { n: number; gestes: Extract<Op, { o: "dec" }>[] } = { n: 0, gestes: [] };

  constructor(readonly a: Atelier) {
    this.feuille = (a.cl.feuilles.find((f) => !f.etat) ?? a.cl.feuilles[0]).id;
    this.detacher = a.abonner(() => this.suivre());
  }
  fermer(): void {
    this.detacher();
  }
  abonner = (fn: () => void): (() => void) => {
    this.abonnes.add(fn);
    return () => this.abonnes.delete(fn);
  };
  lireVersion = (): number => this.version;
  changer(): void {
    this.version++;
    this.abonnes.forEach((f) => f());
  }
  /** Le classeur a changé (ici ou chez un collègue) : la feuille regardée existe-t-elle encore ? */
  private suivre(): void {
    if (!this.a.feuille(this.feuille)) {
      if (this.saisie) this.saisie = null;
      this.feuille = (this.a.cl.feuilles.find((f) => !f.etat) ?? this.a.cl.feuilles[0]).id;
      this.ancre = this.tete = { l: 0, c: 0 };
      this.autres = [];
      this.entier = null;
    }
    if (this.saisie && !this.a.feuille(this.saisie.f)) this.saisie = null;
    this.changer();
  }
  /**
   * §CLASSEUR-SESSION-SUIVRE — Version 0.112.0 : un collègue a inséré, supprimé, trié ou déplacé des cases. Ma
   * sélection, ma copie et surtout ma saisie en cours restent sur les mêmes cases, où qu'elles soient allées.
   * `qui` : son nom, pour le dire si la ligne que je remplissais n'existe plus.
   */
  recevoir(gestes: Op[], qui: string): void {
    const decs = gestes.filter((g) => g.o === "dec");
    const suivre = (f: string, x: Case): Case =>
      decs.reduce((y, d) => {
        if (d.f !== f) return y;
        const i = decalerIndice(y[d.axe], d);
        return { ...y, [d.axe]: i < 0 ? Math.max(0, d.a) : Math.min(i, (d.axe === "l" ? LIGNES_MAX : COLONNES_MAX) - 1) };
      }, x);
    const plage = (f: string, p: Plage) => decs.reduce<Plage | null>((q, d) => (q && d.f === f ? decalerPlage(q, d) : q), p);
    if (decs.length) {
      this.ancre = suivre(this.feuille, this.ancre);
      this.tete = suivre(this.feuille, this.tete);
      this.autres = this.autres.flatMap((p) => plage(this.feuille, p) ?? []);
      if (this.garder) this.garder = plage(this.feuille, this.garder);
      this.lieux.forEach((x, f) => this.lieux.set(f, { ancre: suivre(f, x.ancre), tete: suivre(f, x.tete) }));
      if (this.copie) {
        const p = plage(this.copie.feuille, this.copie.plage);
        this.copie = p && { ...this.copie, plage: p };
      }
      const ici = decs.filter((d) => d.f === this.feuille);
      if (ici.length) this.bouge = { n: this.bouge.n + 1, gestes: ici };
    }
    const s = this.saisie;
    if (!s) return;
    let x: { f: string; l: number; c: number } | null = s;
    let { texte, curseur } = s;
    let pointee = s.pointee;
    for (const g of gestes) {
      if (!x) break;
      const p = place(x.f, x.l, x.c, g);
      if (texte.startsWith("=")) {
        const neuf = traduire(texte, x.f, g);
        if (neuf !== texte) {
          // Le curseur reste derrière les mêmes signes : on traduit aussi ce qui le précède.
          curseur = curseur >= texte.length ? neuf.length : Math.min(neuf.length, traduire(texte.slice(0, curseur), x.f, g).length);
          texte = neuf;
          pointee = undefined;
        }
      }
      x = p && { f: p.f, l: p.l, c: p.c };
    }
    if (!x || gestes.some((g) => g.o === "feuMoins" && g.f === s.f)) {
      this.saisie = null;
      if (s.texte !== s.depart) this.dire(`${qui} vient de supprimer la case que vous remplissiez. Vous y aviez écrit : ${s.texte}`);
      return;
    }
    if (x.f === s.f && x.l === s.l && x.c === s.c && texte === s.texte) return;
    if (this.feuille === s.f && (x.l !== s.l || x.c !== s.c) && !decs.length) this.ancre = this.tete = { l: x.l, c: x.c };
    this.saisie = { ...s, ...x, texte, curseur, pointee };
  }
  dire(texte: string, genre: Message["genre"] = "erreur"): void {
    this.message = texte ? { texte, genre, n: (this.message?.n ?? 0) + 1 } : null;
    this.changer();
  }

  // ————— Regarder
  get f(): Feuille {
    return this.a.feuille(this.feuille) ?? this.a.cl.feuilles[0];
  }
  /** La plage choisie, agrandie pour ne couper aucune fusion. */
  get plage(): Plage {
    if (this.garder) return this.garder;
    const p = plageDe(this.ancre, this.tete);
    if (this.entier === "tout") return { l1: 0, c1: 0, l2: LIGNES_MAX - 1, c2: COLONNES_MAX - 1 };
    if (this.entier === "l") return { ...p, c1: 0, c2: COLONNES_MAX - 1 };
    if (this.entier === "c") return { ...p, l1: 0, l2: LIGNES_MAX - 1 };
    return avecFusions(this.f, p);
  }
  get plages(): Plage[] {
    return [...this.autres, this.plage];
  }
  get active(): Cellule | undefined {
    return this.f.cel.get(cle(this.ancre.l, this.ancre.c));
  }
  get allureActive(): Style | undefined {
    return allureDe(this.f, this.ancre.l, this.ancre.c);
  }
  get vue(): Vue {
    return { f: this.feuille, l: this.ancre.l, c: this.ancre.c, l2: this.tete.l, c2: this.tete.c };
  }
  /** « B2:D9 », pour les phrases. */
  get ou(): string {
    return this.entier === "tout" ? "toute la feuille" : this.plages.map((p) => (estColonnes(p) ? `${lettres(p.c1)}:${lettres(p.c2)}` : estLignes(p) ? `${p.l1 + 1}:${p.l2 + 1}` : ecrirePlage(p))).join(" ; ");
  }
  /** Ce qu'on lit dans la barre de formule : la saisie en cours, sinon le contenu de la case. */
  get texteBarre(): string {
    if (this.saisie) return this.saisie.texte;
    const k = cle(this.ancre.l, this.ancre.c);
    const x = this.f.cel.get(k);
    const s = x?.f === undefined ? this.a.moteur.source(this.f, k) : undefined;
    return textePourSaisir(s !== undefined && s !== k ? this.f.cel.get(s) : x);
  }
  /** La case dont la formule remplit celle-ci, s'il y en a une autre. */
  get venueDe(): Case | null {
    const k = cle(this.ancre.l, this.ancre.c);
    const s = this.f.cel.get(k)?.f === undefined ? this.a.moteur.source(this.f, k) : undefined;
    return s === undefined || s === k ? null : { l: Math.floor(s / COLONNES_MAX), c: s % COLONNES_MAX };
  }
  get guide(): Guide | null {
    const s = this.saisie;
    const f = s && this.a.feuille(s.f);
    if (!s || !f || !s.texte.startsWith("=")) return null;
    const k = `${s.f}|${s.curseur}|${s.texte}`;
    if (this.guides?.cle !== k) this.guides = { cle: k, g: guider(s.texte, s.curseur, f, this.a.cl, s) };
    return this.guides.g;
  }
  get choix(): string[] | null {
    return choixEn(this.a.moteur, this.f, this.ancre.l, this.ancre.c);
  }

  // ————— Choisir
  choisir(x: Case, etendre = false, ajouter = false): void {
    this.graphiqueChoisi = null;
    const y = { l: borner(x.l, LIGNES_MAX - 1), c: borner(x.c, COLONNES_MAX - 1) };
    this.retour = null;
    if (ajouter && !etendre) this.autres = [...this.autres, this.plage];
    else if (!etendre) this.autres = [];
    this.garder = null;
    if (etendre) this.tete = y;
    else {
      const u = fusionEn(this.f, y.l, y.c);
      this.ancre = this.tete = u ? { l: u.l1, c: u.c1 } : y;
      this.entier = null;
    }
    if (this.message) this.message = null;
    this.montrerRabat(y.c);
    this.changer();
  }
  choisirPlage(p: Plage): void {
    this.graphiqueChoisi = null;
    if (p.c1 === p.c2) this.montrerRabat(p.c1);
    this.garder = null;
    this.autres = [];
    this.entier = p.l1 === 0 && p.c1 === 0 && p.l2 === LIGNES_MAX - 1 && p.c2 === COLONNES_MAX - 1 ? "tout" : estColonnes(p) ? "c" : estLignes(p) ? "l" : null;
    this.ancre = { l: p.l1, c: p.c1 };
    this.tete = { l: this.entier === "c" ? p.l1 : p.l2, c: this.entier === "l" ? p.c1 : p.c2 };
    this.changer();
  }
  choisirEntier(axe: Axe, i: number, etendre = false, ajouter = false): void {
    this.garder = null;
    if (etendre && this.entier === axe) this.tete = axe === "l" ? { l: i, c: 0 } : { l: 0, c: i };
    else {
      this.autres = ajouter ? [...this.autres, this.plage] : [];
      this.ancre = this.tete = axe === "l" ? { l: i, c: 0 } : { l: 0, c: i };
    }
    this.entier = axe;
    this.changer();
  }
  toutChoisir(): void {
    this.garder = null;
    const r = region(this.f, this.ancre.l, this.ancre.c);
    const p = this.plage;
    // Une première fois, le tableau autour ; une deuxième, la feuille entière.
    if (!this.entier && (r.l1 !== r.l2 || r.c1 !== r.c2) && ecrirePlage(r) !== ecrirePlage(p)) {
      this.autres = [];
      this.tete = { l: r.l2, c: r.c2 };
      this.ancre = { l: r.l1, c: r.c1 };
    } else {
      this.autres = [];
      this.entier = "tout";
    }
    this.changer();
  }
  /** Les flèches. `voisin` rend la prochaine ligne ou colonne visible. */
  deplacer(axe: Axe, sens: 1 | -1, voisin: (axe: Axe, i: number, sens: 1 | -1) => number, o: { etendre?: boolean; saut?: boolean; pas?: number } = {}): void {
    const f = this.f;
    const de = o.etendre ? this.tete : this.ancre;
    const u = o.etendre ? null : fusionEn(f, de.l, de.c);
    let i = axe === "l" ? de.l : de.c;
    if (u) i = axe === "l" ? (sens === 1 ? u.l2 : u.l1) : sens === 1 ? u.c2 : u.c1;
    if (o.saut) {
      i = sauter(f, axe === "l" ? i : de.l, axe === "l" ? de.c : i, axe, sens);
      if (voisin(axe, i + (sens === 1 ? -1 : 1), sens) !== i) i = voisin(axe, i, sens);
    } else for (let n = o.pas ?? 1; n > 0; n--) i = voisin(axe, i, sens);
    const y = axe === "l" ? { l: i, c: de.c } : { l: de.l, c: i };
    if (o.etendre) {
      if (this.entier && this.entier !== axe) this.entier = null;
      this.garder = null;
      this.tete = y;
      this.changer();
    } else this.choisir(y);
  }
  /** Entrée et Tab : à l'intérieur d'une sélection, on y circule ; sinon on avance. */
  avancer(sens: Exclude<Sens, null>, voisin: (axe: Axe, i: number, sens: 1 | -1) => number): void {
    if (sens === "droite" && this.ligneDePlus()) return;
    const p = this.plage;
    const u = fusionEn(this.f, this.ancre.l, this.ancre.c);
    const seule = u ? ecrirePlage(u) === ecrirePlage(p) : p.l1 === p.l2 && p.c1 === p.c2;
    const pas = sens === "bas" || sens === "droite" ? 1 : -1;
    if (!seule && !this.entier) {
      const vertical = sens === "bas" || sens === "haut";
      const h = p.l2 - p.l1 + 1;
      const w = p.c2 - p.c1 + 1;
      const l = this.ancre.l - p.l1;
      const c = this.ancre.c - p.c1;
      const n = ((vertical ? c * h + l : l * w + c) + pas + h * w) % (h * w);
      this.ancre = this.tete = vertical ? { l: p.l1 + (n % h), c: p.c1 + Math.floor(n / h) } : { l: p.l1 + Math.floor(n / w), c: p.c1 + (n % w) };
      this.garder = p;
      this.changer();
      return;
    }
    const depart = this.retour;
    if (sens === "droite" || sens === "gauche") {
      const d = depart ?? this.ancre.c;
      this.deplacer("c", pas, voisin);
      this.retour = d;
    } else {
      if (depart !== null && sens === "bas") this.ancre = this.tete = { l: this.ancre.l, c: depart };
      this.deplacer("l", pas, voisin);
    }
  }
  aller(f: string, x?: Case): void {
    this.graphiqueChoisi = null;
    this.garder = null;
    if (f !== this.feuille && this.a.feuille(f)) {
      this.lieux.set(this.feuille, { ancre: this.ancre, tete: this.tete });
      this.feuille = f;
      const d = this.lieux.get(f) ?? { ancre: { l: 0, c: 0 }, tete: { l: 0, c: 0 } };
      this.ancre = d.ancre;
      this.tete = d.tete;
      this.autres = [];
      this.entier = null;
      this.retour = null;
    }
    if (x) this.choisir(x);
    else this.changer();
  }

  // ————— Agir
  /** Un geste, avec les mots qui le diront dans l'historique et sur « Annuler ». */
  faire(gestes: Op[], quoi: string): void {
    if (this.lectureSeule || !gestes.length) return;
    this.message = null;
    this.a.faire(gestes, quoi, this.vue, accorder);
  }
  annuler(): void {
    this.revenir(this.a.annuler());
  }
  retablir(): void {
    this.revenir(this.a.retablir());
  }
  private revenir(v: Vue | undefined): void {
    if (!v || !this.a.feuille(v.f)) return;
    if (v.f !== this.feuille) this.aller(v.f);
    this.garder = null;
    this.autres = [];
    this.entier = null;
    this.ancre = { l: v.l, c: v.c };
    this.tete = { l: v.l2 ?? v.l, c: v.c2 ?? v.c };
    this.changer();
  }

  // ————— Saisir
  commencer(texte: string | null, dans: EnSaisie["dans"] = "case", curseur?: number): void {
    if (this.lectureSeule) return;
    const { l, c } = this.venueDe ?? this.ancre;
    if (this.venueDe) this.choisir({ l, c });
    const t = texte ?? this.texteBarre;
    this.saisie = { f: this.feuille, l, c, texte: t, curseur: curseur ?? t.length, dans, tapee: texte !== null, depart: this.texteBarre };
    this.message = null;
    this.changer();
  }
  taper(texte: string, curseur: number): void {
    if (!this.saisie || (texte === this.saisie.texte && curseur === this.saisie.curseur)) return;
    // Une fois autre chose tapé, la plage pointée est fixée.
    this.saisie = { ...this.saisie, texte, curseur, pointee: undefined };
    if (this.message) this.message = null;
    this.changer();
  }
  abandonner(): void {
    const s = this.saisie;
    this.saisie = null;
    this.message = null;
    if (s && s.f !== this.feuille) this.aller(s.f, { l: s.l, c: s.c });
    else this.changer();
  }
  /** Un clic (ou une flèche) écrit-il une adresse, là où en est la saisie ? */
  get pointable(): boolean {
    return Boolean(this.saisie?.texte.startsWith("=") && (this.saisie.pointee || this.guide?.pointer));
  }
  pointer(ancre: Case, tete: Case, entier: Axe | null = null): void {
    const s = this.saisie;
    const ici = s && this.a.feuille(s.f);
    const ou = s?.pointee ?? this.guide?.pointer;
    if (!s || !ici || !ou) return;
    let p = plageDe(ancre, tete);
    if (entier === "c") p = { ...p, l1: 0, l2: LIGNES_MAX - 1 };
    else if (entier === "l") p = { ...p, c1: 0, c2: COLONNES_MAX - 1 };
    else p = avecFusions(this.f, p);
    const u = fusionEn(this.f, ancre.l, ancre.c);
    if (u && ecrirePlage(u) === ecrirePlage(p)) p = { l1: u.l1, c1: u.c1, l2: u.l1, c2: u.c1 };
    const t = ecrirePointee(p, this.f, ici, s);
    this.saisie = { ...s, texte: s.texte.slice(0, ou.de) + t + s.texte.slice(ou.a), curseur: ou.de + t.length, pointee: { de: ou.de, a: ou.de + t.length, f: this.feuille, ancre, tete } };
    this.changer();
  }
  /** F4 : fige la référence au curseur. */
  figerReference(): void {
    const s = this.saisie;
    const r = s && fixer(s.texte, s.curseur);
    if (s && r) {
      this.saisie = { ...s, ...r, pointee: undefined };
      this.changer();
    }
  }
  private lectures: { cle: string; x: Lecture | null } | null = null;
  /** §CLASSEUR-SESSION-FRANCAIS — La saisie en cours, lue comme du français courant (« = moyenne CM2 »). */
  get lecture(): Lecture | null {
    const s = this.saisie;
    const f = s && this.a.feuille(s.f);
    if (!s || !f || !s.texte.startsWith("=") || s.pointee) return null;
    const k = `${s.f}|${s.l}|${s.c}|${s.curseur}|${this.a.version}|${s.texte}`;
    if (this.lectures?.cle !== k) this.lectures = { cle: k, x: comprendre(s.texte, s.curseur, this.a.cl, f, s.l, s.c) };
    return this.lectures.x;
  }
  /** Remplace ce qui est tapé par la formule comprise. */
  prendre(x: Comprise): void {
    const s = this.saisie;
    if (!s) return;
    this.saisie = { ...s, texte: x.formule, curseur: x.curseur ?? x.formule.length, pointee: undefined };
    this.changer();
  }
  /** Prend une proposition de la liste des fonctions. */
  proposer(nom: string): void {
    const s = this.saisie;
    const p = this.guide?.propositions;
    if (!s || !p) return;
    const suite = s.texte[p.a] === "(" ? "" : "(";
    this.saisie = { ...s, texte: s.texte.slice(0, p.de) + nom + suite + s.texte.slice(p.a), curseur: p.de + nom.length + 1, pointee: undefined };
    this.changer();
  }
  /** §CLASSEUR-SESSION-VALIDER — Accepte la saisie. Faux si elle est refusée : on reste dedans, et l'on dit pourquoi. */
  valider(partout = false): boolean {
    const s = this.saisie;
    if (!s) return true;
    const f = this.a.feuille(s.f);
    if (!f) {
      this.saisie = null;
      return true;
    }
    const avant = textePourSaisir(f.cel.get(cle(s.l, s.c)));
    if ((s.texte === avant || s.texte === s.depart) && !partout) {
      this.abandonner();
      return true;
    }
    const r = this.contenu(f, s.l, s.c, s.texte);
    if ("faute" in r) {
      this.saisie = { ...s, curseur: r.ou ?? s.curseur, pointee: undefined };
      this.dire(r.faute);
      return false;
    }
    this.saisie = null;
    if (s.f !== this.feuille) this.aller(s.f, { l: s.l, c: s.c });
    if (partout) {
      // Ctrl + Entrée : toute la sélection reçoit la saisie, les formules suivant leur case.
      const d: [number, number, Cellule | null][] = [];
      const base: Op[] = [{ o: "cel", f: f.id, d: [[s.l, s.c, r.x]] }];
      for (const p of this.plages.map((q) => bornee(f, q))) for (let l = p.l1; l <= p.l2; l++) for (let c = p.c1; c <= p.c2; c++) if (l !== s.l || c !== s.c) d.push([l, c, null]);
      const src: Cellule = { ...r.x, s: undefined } as Cellule;
      const copie: Copie = { marque: "", feuille: f.id, plage: { l1: s.l, c1: s.c, l2: s.l, c2: s.c }, coupe: false, cases: [[src]], valeurs: [[src]], fusions: [], texte: "", html: "" };
      const suite = d.flatMap(([l, c]) => coller(f, { l1: l, c1: c, l2: l, c2: c }, copie, "formules", true).gestes);
      this.faire([...base, ...suite], `Saisie dans ${this.ou}`);
    } else {
      const la: Plage = { l1: s.l, c1: s.c, l2: s.l, c2: s.c };
      // Un « Total » tapé sous le tableau n'est pas une ligne de plus.
      const pris = s.texte !== "" && !/^(sous-|grand )?(total|totaux|somme|moyenne)\b/i.test(s.texte) && !(r.x?.f !== undefined && /^(SUM|SUBTOTAL|AVERAGE|COUNTA?|MAX|MIN|MEDIAN)(IFS?)?\(/.test(r.x.f)) ? accroche(f, la) : null;
      const colonne = r.x?.f !== undefined && !r.x.mat ? colonneAPropager(f, s.l, s.c) : null;
      this.faire([{ o: "cel", f: f.id, d: [[s.l, s.c, r.x]] }, ...this.elargir(f, s.l, s.c, r.x)], s.texte === "" ? `${adresse(s.l, s.c)} vidée` : `Saisie en ${adresse(s.l, s.c)}`);
      // Deux gestes : « Annuler » défait d'abord ce que l'outil a fait de lui-même, puis la saisie.
      if (pris) this.faire(agrandir(f, pris, la), `Tableau « ${pris.nom} » agrandi`);
      const suite = colonne ?? (pris?.sens === "droite" && r.x?.f !== undefined && !r.x.mat ? pris.nom : null);
      if (suite) this.faire(propager(f, suite, s.l, s.c), "Formule recopiée dans toute la colonne");
    }
    this.changer();
    return true;
  }
  /** Lit un texte tapé pour cette case. */
  contenu(f: Feuille, l: number, c: number, texte: string): { x: { v?: Cellule["v"]; f?: string; mat?: [number, number]; lien?: string; s?: Partial<Style> } | null } | { faute: string; ou?: number } {
    // Sous un tableau, une ligne de plus se lit déjà avec les formats de celle du dessus.
    const pris = accroche(f, { l1: l, c1: c, l2: l, c2: c });
    const s = allureDe(f, l, c) ?? (pris?.sens === "bas" ? allureDe(f, l - 1, c) : undefined);
    // Dans une case à cocher, « oui », « x » ou « 1 » suffisent.
    const coche = texte !== "" && formeEn(f, l, c) ? enCoche(texte) : undefined;
    if (coche !== undefined) return { x: { v: coche } };
    if (texte.startsWith("=") && texte.length > 1 && s?.fmt !== "@") {
      const r = relire(texte);
      if ("faute" in r) return r;
      const formule = depuisFrancais(r.texte.slice(1));
      const mat = this.a.moteur.demandeTableau(f, cle(l, c), formule);
      const fmt = s?.fmt ? undefined : formatDevine(this.a.cl, f, formule);
      return { x: { f: formule, v: null, ...(mat ? { mat: [1, 1] as [number, number] } : {}), ...(fmt ? { s: { fmt } } : {}) } };
    }
    if (texte === "") return { x: null };
    const r = lireSaisie(texte, s?.fmt);
    const faute = refuser(this.a.moteur, f, l, c, r.v);
    if (faute) return { faute };
    const lien = typeof r.v === "string" && /^https?:\/\/\S+$/i.test(r.v) ? r.v : undefined;
    const allure: Partial<Style> = { ...(r.fmt && !s?.fmt ? { fmt: r.fmt } : {}), ...(typeof r.v === "string" && r.v.includes("\n") ? { renvoi: true } : {}), ...(lien ? { coul: "0063CB", soul: "single" as const } : {}) };
    return { x: { v: r.v, ...(lien ? { lien } : {}), ...(Object.keys(allure).length ? { s: allure } : {}) } };
  }
  /** Mesure un texte à l'écran (la grille la fournit) : un nombre trop large pour une colonne jamais réglée l'élargit. */
  mesurer: ((texte: string, s: Style | undefined) => number) | null = null;
  largeur: ((c: number) => number) | null = null;
  private elargir(f: Feuille, l: number, c: number, x: { v?: Cellule["v"]; s?: Partial<Style> } | null): Op[] {
    if (!this.mesurer || !this.largeur || typeof x?.v !== "number" || f.cols.get(c)?.t !== undefined || fusionEn(f, l, c)) return [];
    const s = { ...allureDe(f, l, c), ...x.s };
    const w = Math.ceil(this.mesurer(montrer(x.v, s.fmt).t, s)) + 10;
    return w > this.largeur(c) ? [{ o: "dims", f: f.id, axe: "c", d: [[c, { ...f.cols.get(c), t: Math.round((w / 7) * 100) / 100 }]] }] : [];
  }
  /** Écrit directement une valeur (choix dans une liste déroulante, assistant). */
  ecrire(texte: string): boolean {
    this.commencer(texte);
    return this.valider();
  }

  /** §CLASSEUR-SESSION-PROPOSEE — Écrit une formule d'Albert, vérifiée (§CLASSEUR-ASSISTANT) : une case, ou toute sa colonne. */
  ecrireProposee(x: Verifiee): boolean {
    if (x.refus || this.lectureSeule || !this.valider()) return false;
    const { l1, l2, c1 } = x.ou;
    this.choisir({ l: l1, c: c1 });
    if (!this.ecrire(x.formule)) return false;
    if (x.parLigne) {
      // Dans un tableau, la colonne s'est déjà remplie d'elle-même.
      if (l2 > l1 && this.f.cel.get(cle(l2, c1))?.f === undefined) {
        this.choisirPlage({ l1, c1, l2, c2: c1 });
        this.commencer(x.formule);
        if (!this.valider(true)) return false;
      }
      const tete = l1 > 0 ? this.f.cel.get(cle(l1 - 1, c1)) : undefined;
      if (x.titre && l1 > 0 && (tete?.v === undefined || tete.v === null || /^Colonne ?\d+$/.test(String(tete.v)))) {
        this.choisir({ l: l1 - 1, c: c1 });
        this.ecrire(x.titre.replace(/^=+/, ""));
        // Le titre prend l'allure de son voisin.
        const voisin = c1 > 0 ? allureDe(this.f, l1 - 1, c1 - 1) : undefined;
        if (voisin && !allureDe(this.f, l1 - 1, c1)) this.allure({ ...voisin }, "Allure du titre");
      }
      this.choisir({ l: l1, c: c1 });
    }
    return true;
  }

  // ————— Contenu et allure
  effacer(quoi: "contenu" | "allure" | "tout" = "contenu"): void {
    const f = this.f;
    const gestes: Op[] = [];
    if (quoi !== "allure") {
      const d: [number, number, null][] = [];
      for (const [k, x] of f.cel) {
        const l = Math.floor(k / COLONNES_MAX);
        const c = k % COLONNES_MAX;
        if ((x.v !== undefined || x.f !== undefined || x.lien) && !f.ligs.get(l)?.cache && this.plages.some((p) => dansPlage(p, l, c))) d.push([l, c, null]);
      }
      if (d.length) gestes.push({ o: "cel", f: f.id, d });
    }
    if (quoi !== "contenu") gestes.push({ o: "sty", f: f.id, p: this.plages, s: true });
    this.faire(gestes, quoi === "allure" ? `Mise en forme effacée (${this.ou})` : `Effacement de ${this.ou}`);
  }
  allure(s: Allure, quoi: string): void {
    this.faire([{ o: "sty", f: this.feuille, p: this.plages, s }], `${quoi} (${this.ou})`);
  }
  /** Un réglage qui s'allume et s'éteint, d'après la case active. */
  basculer(k: "gras" | "ital" | "barre" | "renvoi", quoi: string): void {
    this.allure({ [k]: this.allureActive?.[k] ? null : true }, quoi);
  }
  bordures(b: Bords, quoi: string): void {
    // Un trait appartient aux deux cases qu'il sépare : on retire d'abord celui de la voisine, qui cacherait le nouveau.
    const voisines = this.plages.flatMap((p): Op[] => {
      const r: Op[] = [];
      const oter = (q: Plage, bords: Bords) => r.push({ o: "sty", f: this.feuille, p: [q], bords });
      if (b.h !== undefined && p.l1 > 0) oter({ ...p, l1: p.l1 - 1, l2: p.l1 - 1 }, { b: null });
      if (b.b !== undefined && p.l2 < LIGNES_MAX - 1) oter({ ...p, l1: p.l2 + 1, l2: p.l2 + 1 }, { h: null });
      if (b.g !== undefined && p.c1 > 0) oter({ ...p, c1: p.c1 - 1, c2: p.c1 - 1 }, { d: null });
      if (b.d !== undefined && p.c2 < COLONNES_MAX - 1) oter({ ...p, c1: p.c2 + 1, c2: p.c2 + 1 }, { g: null });
      return r;
    });
    this.faire([...voisines, { o: "sty", f: this.feuille, p: this.plages, bords: b }], `${quoi} (${this.ou})`);
  }
  /** Donne une autre couleur aux traits déjà posés dans la sélection, sans en ajouter. */
  recolorerBordures(c: string): void {
    const f = this.f;
    const cles = ["bh", "bb", "bg", "bd", "dm", "dd"] as const;
    const d: [number, number, Style | null][] = [];
    for (const [k, x] of f.cel) {
      const [l, co] = [Math.floor(k / COLONNES_MAX), k % COLONNES_MAX];
      if (!x.s || !cles.some((t) => x.s![t]) || !this.plages.some((p) => dansPlage(p, l, co))) continue;
      d.push([l, co, { ...x.s, ...Object.fromEntries(cles.filter((t) => x.s![t]).map((t) => [t, { ...x.s![t]!, c }])) }]);
    }
    if (d.length) this.faire([{ o: "stys", f: f.id, d }], `Couleur des bordures (${this.ou})`);
    else this.dire("Aucune bordure à recolorer ici : choisissez d'abord lesquelles tracer.", "info");
  }
  /** §CLASSEUR-SESSION-FOND — Pose un fond ; un texte qui y deviendrait illisible change de couleur dans le même geste. */
  colorier(fond: string | null): void {
    const a = this.allureActive;
    // Une couleur choisie par l'agent n'est changée que si elle ne se lit vraiment plus.
    const lisible = (t: string) => contraste(t, fond ?? BLANC) >= (a?.coul === t ? 3 : 4.5);
    const coul = a?.coul ?? "161616";
    const neuve = lisible(coul) ? undefined : lisible("161616") ? null : assorties(fond!)[0];
    this.allure({ fond, ...(neuve === undefined ? {} : { coul: neuve }) }, fond ? "Couleur de fond" : "Fond retiré");
    if (neuve) this.dire("Le texte est passé en clair, pour rester lisible sur ce fond. Vous pouvez choisir une autre couleur avec le « A ».", "info");
  }

  // ————— Cases à cocher
  /** §CLASSEUR-SESSION-COCHER — Transforme la sélection en cases à cocher ou en bascules (null : les retire, les VRAI et FAUX restent). */
  poserCases(forme: Forme | null): void {
    if (this.entier) return this.dire("Choisissez les cases à transformer, plutôt que des lignes ou des colonnes entières.", "info");
    const f = this.f;
    const ps = this.plages;
    const reste = this.f.valid.map((x) => ({ ...x, plages: x.plages.flatMap((p) => sauf(p, forme || x.forme ? ps : [])) })).filter((x) => x.plages.length);
    const d = forme ? ps.flatMap((p) => convertir(f, p)) : [];
    this.faire([...(d.length ? [{ o: "cel", f: f.id, d } as Op] : []), { o: "prop", f: f.id, v: { valid: forme ? [...reste, { ...regleCocher(forme), plages: ps }] : reste } }], forme ? `${forme === "case" ? "Cases à cocher" : "Boutons à bascule"} (${this.ou})` : `Cases à cocher retirées (${this.ou})`);
  }
  /** Coche ou décoche la case active, et avec elle toutes celles de la sélection. Faux si ce n'en est pas une. */
  cocher(): boolean {
    const f = this.f;
    const { l, c } = this.ancre;
    if (this.lectureSeule || !formeEn(f, l, c)) return false;
    if (f.cel.get(cle(l, c))?.f !== undefined || f.repandu.has(cle(l, c))) {
      this.dire("Cette case est cochée par une formule : c'est elle qu'il faut changer.", "info");
      return true;
    }
    const v = valeurDe(f, l, c) !== true;
    const d: [number, number, { v: boolean }][] = [];
    for (const p of this.plages.map((q) => bornee(f, q)))
      for (let i = p.l1; i <= p.l2; i++) for (let j = p.c1; j <= p.c2; j++) if (!f.ligs.get(i)?.cache && formeEn(f, i, j) && f.cel.get(cle(i, j))?.f === undefined && fusionEnTete(f, i, j)) d.push([i, j, { v }]);
    this.faire([{ o: "cel", f: f.id, d }], d.length > 1 ? `${d.length} cases ${v ? "cochées" : "décochées"}` : `${adresse(l, c)} ${v ? "cochée" : "décochée"}`);
    return true;
  }
  /** Un chiffre après la virgule de plus, ou de moins. */
  decimales(pas: 1 | -1): void {
    const fmt = this.allureActive?.fmt;
    const v = valeurDe(this.f, this.ancre.l, this.ancre.c);
    let base = fmt;
    if (!base || base === "@" || estDate(base)) {
      const lu = typeof v === "number" ? (complet(Number(v.toPrecision(10))).split(",")[1] ?? "").length : 0;
      base = lu ? `0.${"0".repeat(Math.min(lu, 9))}` : "0";
    }
    // Chaque partie du format (positif, négatif, zéro) gagne ou perd son chiffre ; les textes entre guillemets restent.
    const neuf = base
      .split(/("[^"]*"|\\.|\[[^\]]*\]|_.)/)
      .map((t, i) => (i % 2 ? t : t.replace(/([0#?])(\.[0#?]+)?(?=[^0#?.,]*(;|$))/g, (_, e: string, d: string | undefined) => {
        const n = Math.max(0, (d ? d.length - 1 : 0) + pas);
        return e + (n ? `.${"0".repeat(n)}` : "");
      })))
      .join("");
    this.allure({ fmt: neuf }, pas === 1 ? "Un chiffre de plus après la virgule" : "Un chiffre de moins après la virgule");
  }
  fusionner(): void {
    const f = this.f;
    const p = this.plage;
    if (this.entier) return this.dire("Choisissez des cases, pas des lignes ou des colonnes entières.", "info");
    if (f.fusions.some((x) => seCroisent(x, p))) return this.faire([{ o: "fus", f: f.id, p, oui: false }], `Fusion annulée (${this.ou})`);
    if (p.l1 === p.l2 && p.c1 === p.c2) return this.dire("Choisissez d'abord plusieurs cases à fusionner.", "info");
    let remplies = 0;
    for (let l = p.l1; l <= p.l2; l++) for (let c = p.c1; c <= p.c2; c++) if (pleine(f, l, c)) remplies++;
    this.faire([{ o: "fus", f: f.id, p, oui: true }, { o: "sty", f: f.id, p: [p], s: { h: "center" }, bords: { ih: null, iv: null } }], `Fusion de ${this.ou}`);
    if (remplies > 1) this.dire("Seul le contenu de la première case a été gardé. « Annuler » remet les autres.", "info");
  }

  // ————— Lignes et colonnes
  private bande(axe: Axe): { a: number; n: number } {
    const p = this.plage;
    return axe === "l" ? { a: p.l1, n: p.l2 - p.l1 + 1 } : { a: p.c1, n: p.c2 - p.c1 + 1 };
  }
  inserer(axe: Axe, apres = false): void {
    const { a, n } = this.bande(axe);
    if (n > 10000) return;
    const x = etendue(this.f);
    if ((axe === "l" ? x.l : x.c) + n >= (axe === "l" ? LIGNES_MAX : COLONNES_MAX)) return this.dire("La feuille est pleine jusqu'à sa dernière ligne : rien n'a été inséré.");
    this.faire([{ o: "dec", f: this.feuille, axe, a: apres ? a + n : a, n }], axe === "l" ? `Insertion de ${nombreDe(n, "ligne")}` : `Insertion de ${nombreDe(n, "colonne")}`);
  }
  supprimer(axe: Axe): void {
    const { a, n } = this.bande(axe);
    const max = axe === "l" ? LIGNES_MAX : COLONNES_MAX;
    if (n >= max) return this.effacer("tout");
    const nom = axe === "l" ? (n > 1 ? `des lignes ${a + 1} à ${a + n}` : `de la ligne ${a + 1}`) : n > 1 ? `des colonnes ${lettres(a)} à ${lettres(a + n - 1)}` : `de la colonne ${lettres(a)}`;
    this.faire([{ o: "dec", f: this.feuille, axe, a, n: -n }], `Suppression ${nom}`);
    const { l, c } = this.ancre;
    this.choisir(axe === "l" ? { l: a, c } : { l, c: a });
  }
  taille(axe: Axe, rangs: number[], t: number | null): void {
    const m = axe === "l" ? this.f.ligs : this.f.cols;
    const d = rangs.map((i): [number, Dim | null] => {
      const { t: _t, auto: _a, ...reste } = m.get(i) ?? {};
      const n: Dim = t === null ? reste : { ...reste, t };
      return [i, Object.keys(n).length ? n : null];
    });
    this.faire([{ o: "dims", f: this.feuille, axe, d }], axe === "l" ? "Hauteur de ligne" : "Largeur de colonne");
  }
  masquer(axe: Axe, oui: boolean): void {
    const { a, n } = this.bande(axe);
    const m = axe === "l" ? this.f.ligs : this.f.cols;
    const d: [number, Dim | null][] = [];
    const pour = (i: number) => {
      const { cache: _c, ...reste } = m.get(i) ?? {};
      if (Boolean(_c) === oui) return;
      const x: Dim = oui ? { ...reste, cache: true } : reste;
      d.push([i, Object.keys(x).length ? x : null]);
    };
    if (oui) for (let i = a; i < a + Math.min(n, 20000); i++) pour(i);
    // Réafficher prend aussi les lignes cachées juste à côté de la sélection.
    else for (const i of [...m.keys()]) if (i >= a - 1 && i <= a + n) pour(i);
    this.faire(d.length ? [{ o: "dims", f: this.feuille, axe, d }] : [], `${axe === "l" ? "Lignes" : "Colonnes"} ${oui ? "masquées" : "réaffichées"}`);
  }
  /** Fige ce qui est au-dessus et à gauche de la case active ; `l` et `c` imposent un nombre de lignes et de colonnes. */
  figer(v: { l: number; c: number } | null): void {
    this.faire([{ o: "prop", f: this.feuille, v: { figer: v && (v.l || v.c) ? v : null } }], v ? "Volets figés" : "Volets libérés");
  }

  // ————— Trier, filtrer
  /** Le tableau concerné par un tri ou un filtre : la sélection si elle en est une, sinon celui autour de la case. */
  tableau(): Plage {
    const p = utile(this.f, this.plage);
    const t = tableauEn(this.f, this.ancre.l, this.ancre.c);
    if (t && contient(t.plage, p)) return { ...t.plage, l2: corps(t).l2 };
    return p.l2 > p.l1 ? p : sansTotal(this.f, region(this.f, this.ancre.l, this.ancre.c));
  }
  trier(sens: 1 | -1): void {
    const f = this.f;
    const x = zoneEn(f, this.ancre.l, this.ancre.c);
    const p = x ? x.plage : this.tableau();
    this.trierPlage(p, Boolean(x) || Boolean(tableauEn(f, p.l1, p.c1)?.titres) || aDesTitres(f, p), [{ c: this.ancre.c, sens }]);
  }
  trierPlage(p: Plage, titres: boolean, cles: CleDeTri[]): void {
    const f = this.f;
    const q = titres ? { ...p, l1: p.l1 + 1 } : p;
    if (q.l2 < q.l1 || !pleine(f, this.ancre.l, this.ancre.c) && q.l1 === q.l2) return this.dire("Placez-vous dans le tableau à trier.", "info");
    const refus = refusTri(f, q);
    if (refus) return this.dire(refus);
    const g = trier(f, q, cles);
    if (!g.length) return this.dire("C'est déjà dans cet ordre.", "info");
    this.faire(g, `Tri de ${ecrirePlage(q)} par ${cles.map((k) => `${lettres(k.c)} ${k.sens === 1 ? "croissant" : "décroissant"}`).join(", puis ")}`);
  }
  basculerFiltre(): void {
    const f = this.f;
    const t = this.objet;
    if (t?.titres) return this.faire(filtrer(f, t.filtre ? null : { plage: { ...t.plage, l2: corps(t).l2 }, criteres: [] }, t.nom), t.filtre ? "Filtre retiré" : `Filtre sur « ${t.nom} »`);
    if (f.filtre) return this.faire(filtrer(f, null), "Filtre retiré");
    const p = this.tableau();
    if (p.l1 === p.l2) return this.dire("Placez-vous dans un tableau (une ligne de titres et ses données) pour le filtrer.", "info");
    this.faire(filtrer(f, { plage: p, criteres: [] }), `Filtre sur ${ecrirePlage(p)}`);
  }
  /** Le filtre que « Réappliquer » concerne : celui du tableau où l'on est, sinon celui de la feuille. */
  get filtreIci() {
    return zoneEn(this.f, this.ancre.l, this.ancre.c) ?? zonesFiltre(this.f).find((z) => z.tableau === undefined);
  }
  /** Change le critère d'une colonne d'un filtre (null : tout montrer). `c` se compte depuis le début du filtre. */
  filtrerColonne(c: number, x: Omit<CritereFiltre, "c"> | null, tableau?: string): void {
    const f = this.f;
    const z = zonesFiltre(f).find((y) => y.tableau === tableau);
    if (!z) return;
    const criteres = [...z.criteres.filter((y) => y.c !== c), ...(x ? [{ c, ...x }] : [])].sort((a, b) => a.c - b.c);
    const nom = tableau === undefined ? lettres(z.plage.c1 + c) : `« ${f.tableaux.find((t) => t.nom === tableau)!.colonnes[c].nom} »`;
    this.faire(filtrer(f, { plage: z.plage, criteres }, tableau), x ? `Filtre sur la colonne ${nom}` : `Filtre levé sur la colonne ${nom}`);
  }
  /** Des données ont changé depuis : on refiltre avec les mêmes critères. */
  reappliquer(): void {
    const z = this.filtreIci;
    if (z) this.faire(filtrer(this.f, { plage: z.plage, criteres: z.criteres }, z.tableau).slice(1), "Filtre réappliqué");
  }

  // ————— Tableaux
  /** §CLASSEUR-SESSION-TABLEAU — Le tableau de la case active. */
  get objet(): TableauNomme | undefined {
    return tableauEn(this.f, this.ancre.l, this.ancre.c);
  }
  /** Les propositions écartées d'une croix, le temps de la séance. */
  private ecartees = new Set<string>();
  /** La plage qu'on propose de transformer, si la case active est dans des données avec leurs titres. */
  get proposition(): Plage | null {
    if (this.lectureSeule || this.saisie || this.entier || this.autres.length) return null;
    const p = proposerTableau(this.f, this.ancre.l, this.ancre.c);
    return p && !this.ecartees.has(`${this.feuille}:${p.l1}:${p.c1}`) ? p : null;
  }
  ecarterProposition(p: Plage): void {
    this.ecartees.add(`${this.feuille}:${p.l1}:${p.c1}`);
    this.changer();
  }
  /** Crée un tableau : sur la plage dite, sinon la sélection, sinon les données autour de la case. */
  creerTableau(plage?: Plage): void {
    const f = this.f;
    if (this.objet) return this.dire("Ces cases sont déjà dans un tableau.", "info");
    const p = plage ?? this.tableau();
    if (p.l1 === p.l2 && !pleine(f, p.l1, p.c1)) return this.dire("Choisissez d'abord les cases à mettre en tableau, ou placez-vous dans des données.", "info");
    const refus = refusTableau(f, p);
    if (refus) return this.dire(refus);
    const titres = p.l2 > p.l1 && aDesTitres(f, p);
    // La ligne « Total » juste en dessous fait partie du tableau.
    const r = region(f, p.l1, p.c1);
    const total = titres && r.l2 === p.l2 + 1 && r.c1 === p.c1 && r.c2 === p.c2 && sansTotal(f, r).l2 === p.l2 && !refusTableau(f, r);
    const base = this.a.cl.feuilles.some((x) => x.tableaux.length) || /^feuil/i.test(f.nom) ? "Tableau" : f.nom;
    const { l, c } = this.ancre;
    this.faire([...creerTableau(this.a.cl, f, total ? { ...p, l2: p.l2 + 1 } : p, titres, base, total), ...this.elargirTitres(f, p, titres)], `Création d'un tableau en ${ecrirePlage(p)}`);
    this.choisir(plage || dansPlage(p, l, c) ? { l, c } : { l: p.l1, c: p.c1 });
    if (!titres) this.dire("Une ligne de titres a été ajoutée : tapez dessus le nom de vos colonnes.", "info");
  }
  /** Les boutons de filtre prennent de la place : un titre qui n'en laisse pas élargit sa colonne. */
  private elargirTitres(f: Feuille, p: Plage, titres: boolean): Op[] {
    const d: [number, Dim][] = [];
    for (let c = p.c1; titres && this.mesurer && this.largeur && c <= p.c2; c++) {
      const s = allureDe(f, p.l1, c);
      const t = montrer(valeurDe(f, p.l1, c), s?.fmt).t;
      const w = Math.min(300, Math.ceil(plusLongueLigne(t, !!s?.renvoi, this.largeur(c) - 6, (x) => this.mesurer!(x, { ...s, gras: true }))) + 28);
      if (w > this.largeur(c)) d.push([c, { ...f.cols.get(c), t: Math.round((w / 7) * 100) / 100 }]);
    }
    return d.length ? [{ o: "dims", f: f.id, axe: "c", d }] : [];
  }
  /** Change les couleurs du tableau ; un fond posé à la main sur ses titres laisse la place aux siennes. */
  styliser(style: string | undefined, bandes: boolean): void {
    const t = this.objet;
    if (!t) return;
    const f = this.f;
    const titres: Op[] = t.titres && style ? [{ o: "sty", f: f.id, p: [{ ...t.plage, l2: t.plage.l1 }], s: { fond: null, coul: null } }] : [];
    this.faire([...titres, { o: "prop", f: f.id, v: { tableaux: f.tableaux.map((x) => (x === t ? { ...x, style, lignesAlternees: bandes } : x)) } }], `Couleurs du tableau (« ${t.nom} »)`);
  }
  renommerTableau(nom: string): void {
    const t = this.objet;
    if (t && nom.trim()) this.faire(renommerTableau(this.a.cl, this.f, t, nom), `Tableau « ${t.nom} » renommé`);
  }
  reglerTableau(v: Partial<TableauNomme>, quoi: string): void {
    const t = this.objet;
    if (t) this.faire([{ o: "prop", f: this.feuille, v: { tableaux: this.f.tableaux.map((x) => (x === t ? { ...x, ...v } : x)) } }], `${quoi} (« ${t.nom} »)`);
  }
  totaliser(): void {
    const t = this.objet;
    if (!t) return;
    const l = this.ancre.l === t.plage.l2 && t.totaux ? this.ancre.l - 1 : this.ancre.l;
    this.faire(basculerTotaux(this.f, t), `Ligne de total ${t.totaux ? "retirée" : "ajoutée"} (« ${t.nom} »)`);
    this.choisir({ l, c: this.ancre.c });
  }
  /** Le calcul sous une colonne ; la ligne de total s'ajoute si elle n'y est pas encore. */
  totalColonne(nom: string, i: number, g: string | null): void {
    const la = () => this.f.tableaux.find((x) => x.nom === nom)!;
    if (!la().totaux) this.faire(basculerTotaux(this.f, la()), `Ligne de total ajoutée (« ${nom} »)`);
    const t = la();
    this.faire(choisirTotal(this.f, t, i, g), `Total de la colonne « ${t.colonnes[i].nom} »`);
  }
  defaireTableau(): void {
    const t = this.objet;
    const f = this.f;
    if (!t) return;
    const montrees = t.filtre?.length ? filtrer(f, null, t.nom).slice(1) : [];
    this.faire([...montrees, ...defaireTableau(this.a.cl, f, t, (r, ici, l, c) => enAdresses(this.a.cl, r, ici, l, c))], `Tableau « ${t.nom} » redevenu une plage ordinaire`);
  }
  /** Tab dans la dernière case d'un tableau : une ligne de plus, comme dans Excel. */
  private ligneDePlus(): boolean {
    const f = this.f;
    const t = this.objet;
    if (!t || this.lectureSeule || this.entier || this.ancre.l !== corps(t).l2 || this.ancre.c !== t.plage.c2 || this.tete.l !== this.ancre.l || this.tete.c !== this.ancre.c) return false;
    this.choisir({ l: this.allonger(t, 1), c: t.plage.c1 });
    return true;
  }
  /** Ajoute des lignes vides au bas d'un tableau, en poussant ce qui gêne ; rend la première. */
  private allonger(t: TableauNomme, n: number): number {
    const f = this.f;
    const l = corps(t).l2 + 1;
    const quoi = n > 1 ? `${n} lignes ajoutées au tableau « ${t.nom} »` : `Ligne ajoutée au tableau « ${t.nom} »`;
    let occupee = t.totaux;
    for (let i = l; !occupee && i < l + n; i++) for (let c = t.plage.c1; c <= t.plage.c2; c++) if (pleine(f, i, c)) occupee = true;
    this.faire(occupee ? [{ o: "dec", f: f.id, axe: "l", a: l, n }] : ajouterLignes(f, t, n), quoi);
    if (occupee) {
      // L'insertion a déplacé le tableau : on repart de ce qu'il est devenu.
      const u = tableauEn(f, l - 1, t.plage.c1)!;
      if (!t.totaux) this.faire(ajouterLignes(f, u, n), quoi);
      else this.faire(ajouterLignes(f, { ...u, plage: { ...u.plage, l2: u.plage.l2 - n } }, n).filter((g) => g.o !== "prop" || !g.v.tableaux), `Formules de la nouvelle ligne`);
    }
    return l;
  }

  // ————— Vérifier
  get zone(): Zone {
    return zoneDe(this.f, this.plage, this.ancre.l, this.ancre.c);
  }
  nettoyer(xs: Nettoyage[], quoi: string): void {
    // Un nombre entouré d'espaces relève de deux corrections : la dernière donne la bonne valeur.
    const d = new Map(xs.flatMap((x) => x.d.map((y) => [`${y[0]}:${y[1]}`, y] as const)));
    this.faire([{ o: "cel", f: this.feuille, d: [...d.values()] }], quoi);
  }
  /** Retire les lignes en double, ou les surligne. */
  dedoublonner(lignes: number[], retirer: boolean): void {
    const f = this.f;
    const p = this.zone.donnees;
    if (!retirer) return this.faire(lignes.map((l) => ({ o: "sty", f: f.id, p: [{ ...p, l1: l, l2: l }], s: { fond: "FEEBD0" } })), "Doublons surlignés");
    const gene = aCote(f, lignes, p);
    if (gene) return this.dire(`Supprimer ces lignes emporterait aussi ce qui est à côté (${gene}). Surlignez-les plutôt, puis triez.`);
    this.faire([...lignes].sort((a, b) => b - a).map((l) => ({ o: "dec", f: f.id, axe: "l", a: l, n: -1 })), `${nombreDe(lignes.length, "doublon supprimé", "doublons supprimés")}`);
  }
  corriger(x: Suspecte): void {
    if (x.correction !== undefined) this.faire([{ o: "cel", f: this.feuille, d: [[x.l, x.c, { f: x.correction, v: null }]] }], `Formule corrigée en ${adresse(x.l, x.c)}`);
  }

  // ————— Écoles
  /** Le premier obstacle à une écriture dans ces cases, ou "". */
  occupe(p: Plage): string {
    const f = this.f;
    for (let l = p.l1; l <= p.l2; l++) for (let c = p.c1; c <= p.c2; c++) if (pleine(f, l, c)) return `${adresse(l, c)} n'est pas vide`;
    if (f.tableaux.some((t) => seCroisent(t.plage, p))) return "un tableau s'y trouve déjà";
    if (f.fusions.some((x) => seCroisent(x, p))) return "des cases y sont fusionnées";
    return p.l2 >= LIGNES_MAX || p.c2 >= COLONNES_MAX ? "la feuille s'arrête avant" : "";
  }
  /** Des colonnes assez larges pour ce qu'on vient d'y écrire ; celles qui le sont déjà ne bougent pas. */
  private ajusterColonnes(p: Plage): void {
    const f = this.f;
    const d: [number, Dim][] = [];
    for (let c = p.c1; this.mesurer && c <= p.c2; c++) {
      // La feuille vient peut-être d'être créée : l'écran ne connaît pas encore ses largeurs.
      const avant = pixelsDim("c", f.cols.get(c), LARGEUR_DEFAUT);
      let w = 0;
      for (let l = p.l1; l <= Math.min(p.l2, p.l1 + 400); l++) w = Math.max(w, this.mesurer(montrer(valeurDe(f, l, c)).t, l === p.l1 ? { gras: true } : undefined) + (l === p.l1 ? 28 : 10));
      w = Math.min(300, Math.ceil(w));
      if (avant && w > avant) d.push([c, { ...f.cols.get(c), t: Math.round((w / 7) * 100) / 100 }]);
    }
    if (d.length) this.faire([{ o: "dims", f: f.id, axe: "c", d }], "Largeur des colonnes");
  }
  /** §CLASSEUR-SESSION-ECOLES — Une liste d'établissements, ici ou sur une nouvelle feuille. */
  insererEcoles(ecoles: Fiche[], champs: string[], src: SourceEcoles, savoir: Savoir, ailleurs: boolean): void {
    const quoi = `${nombreDe(ecoles.length, "établissement")} de l'annuaire`;
    let ou = this.f as Pick<Feuille, "id" | "tableaux">;
    const { l, c } = ailleurs ? { l: 0, c: 0 } : this.ancre;
    const avant: Op[] = [];
    if (ailleurs) {
      const cl = this.a.cl;
      ou = { id: `f${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`, tableaux: [] };
      avant.push({ o: "feuPlus", id: ou.id, nom: nomLibre({ ecole: "Écoles", college: "Collèges", lycee: "Lycées", autre: "Services", mairie: "Mairies" }[src.categorie], cl.feuilles.map((x) => x.nom)), rang: cl.feuilles.indexOf(this.f) + 1 });
    }
    const { gestes, plage } = insererEcoles(this.a.cl, ou, l, c, ecoles, champs, src, savoir);
    if (!ailleurs && this.occupe(plage)) return this.dire(`Impossible d'écrire ici : ${this.occupe(plage)}.`);
    this.faire([...avant, ...gestes], quoi);
    if (ailleurs) this.aller(ou.id);
    this.ajusterColonnes(plage);
    this.choisir({ l, c });
  }
  /** Ajoute des colonnes à droite d'un tableau (ou de simples données) dont les établissements sont reconnus. */
  completerEcoles(champs: string[], savoir: Savoir): void {
    let f = this.f;
    let a = reconnaitre(f, this.ancre.l, this.ancre.c, savoir);
    if (!a || !champs.length) return;
    const t = f.tableaux.find((x) => x.nom === a!.tableau);
    const zone: Plage = { l1: t ? t.plage.l1 : a.plage.l1 - (a.titres ? 1 : 0), l2: t ? t.plage.l2 : a.plage.l2, c1: a.plage.c2 + 1, c2: a.plage.c2 + champs.length };
    if (this.occupe(zone)) {
      this.faire([{ o: "dec", f: f.id, axe: "c", a: zone.c1, n: champs.length }], `${nombreDe(champs.length, "colonne insérée", "colonnes insérées")}`);
      f = this.f;
      a = reconnaitre(f, this.ancre.l, this.ancre.c, savoir);
      if (!a) return;
    }
    this.faire(completer(f, a, champs, savoir), `Colonnes complétées depuis l'annuaire : ${champs.map((x) => champEcole(x)!.libelle).join(", ")}`);
    this.ajusterColonnes(zone);
    this.changer();
  }
  /** Remet le tableau d'accord avec l'annuaire ; `ajouter` : les établissements nouveaux aussi. */
  actualiserEcoles(savoir: Savoir, ajouter: boolean): void {
    const t = this.objet;
    const r = t && comparer(this.f, t, savoir);
    if (!t || !r) return;
    if (r.d.length) this.faire([{ o: "cel", f: this.feuille, d: r.d }], `Tableau « ${t.nom} » actualisé`);
    const n = ajouter ? r.neuves : [];
    if (n.length) {
      const l = this.allonger(this.f.tableaux.find((x) => x.nom === t.nom)!, n.length);
      const u = this.f.tableaux.find((x) => x.nom === t.nom)!;
      this.faire(ecrireNeuves(this.f, u, l, n, savoir), `${nombreDe(n.length, "établissement ajouté", "établissements ajoutés")} à « ${t.nom} »`);
    }
    this.dire(`Tableau à jour : ${nombreDe(r.d.length, "case changée", "cases changées")}${n.length ? `, ${nombreDe(n.length, "ligne ajoutée", "lignes ajoutées")}` : ""}.`, "info");
  }
  /** §CLASSEUR-SESSION-COLONNE — Une colonne prend la place d'une autre. Dans un tableau, elle ne bouge que là. */
  deplacerColonne(de: number, vers: number, l = this.ancre.l): void {
    if (this.lectureSeule || de === vers || vers < 0 || vers >= COLONNES_MAX) return;
    const f = this.f;
    const t = tableauDeColonnes(f, de, vers, l);
    const z: Plage = { l1: t ? t.plage.l1 : 0, l2: t ? t.plage.l2 : LIGNES_MAX - 1, c1: Math.min(de, vers), c2: Math.max(de, vers) };
    const refus = refusColonnes(f, z);
    if (refus) return this.dire(refus);
    const nom = t ? `« ${t.colonnes[de - t.plage.c1].nom} »` : lettres(de);
    const entier = this.entier;
    this.faire(deplacerColonne(this.a.cl, f, de, vers, t), `Colonne ${nom} déplacée`);
    if (entier === "c") this.choisirEntier("c", vers);
    else this.choisir({ l: this.ancre.l, c: vers });
  }

  // ————— Rabats
  /** Ce que j'ai plié ou déplié moi-même, par rabat ; l'écran le garde d'une fois sur l'autre. */
  plies = new Map<string, boolean>();
  surPlis: (() => void) | null = null;
  estPlie = (r: Rabat): boolean => this.plies.get(r.id) ?? Boolean(r.plie);
  get replies(): Rabat[] {
    return this.f.rabats?.filter(this.estPlie) ?? [];
  }
  plier(rs: Rabat[], oui: boolean): void {
    rs.forEach((r) => this.plies.set(r.id, oui));
    const r = oui && rs.find((x) => this.ancre.c >= x.c1 && this.ancre.c <= x.c2);
    this.surPlis?.();
    // La case active ne reste pas cachée : elle passe juste après.
    if (r && !this.saisie) {
      let c = r.c2 + 1;
      for (let x = rabatEn(this.f, c); x && this.estPlie(x); x = rabatEn(this.f, c)) c = x.c2 + 1;
      this.choisir({ l: this.ancre.l, c: Math.min(c, COLONNES_MAX - 1) });
    } else this.changer();
  }
  /** Aller dans une colonne pliée (recherche, adresse tapée) la déplie. */
  private montrerRabat(c: number): void {
    const r = this.f.rabats && rabatEn(this.f, c);
    if (!r || !this.estPlie(r)) return;
    this.plies.set(r.id, false);
    this.surPlis?.();
  }
  // ————— Graphiques
  /** Le graphique choisi sur la feuille, à l'écran. */
  graphiqueChoisi: string | null = null;
  get graphique(): Graphique | undefined {
    return this.graphiqueChoisi ? this.f.graphiques?.find((x) => x.id === this.graphiqueChoisi) : undefined;
  }
  choisirGraphique(id: string | null): void {
    if (this.graphiqueChoisi === id) return;
    this.graphiqueChoisi = id;
    this.changer();
  }
  /** §CLASSEUR-SESSION-GRAPHIQUE — Un graphique de la sélection ; vrai s'il est posé. */
  creerGraphique(): boolean {
    if (this.lectureSeule || !this.valider()) return false;
    const g = proposerGraphique(this.f, this.plage, this.ancre.l, this.ancre.c, `g${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`);
    if (typeof g === "string") return this.dire(g, "info"), false;
    this.graphiqueChoisi = g.id;
    this.faire([{ o: "prop", f: this.feuille, v: { graphiques: [...(this.f.graphiques ?? []), g] } }], "Graphique ajouté");
    return true;
  }
  reglerGraphique(id: string, v: Partial<Graphique>, quoi = "Graphique modifié"): void {
    const gs = this.f.graphiques;
    if (!gs?.some((x) => x.id === id)) return;
    // Un réglage remis à « rien » s'en va : le classeur ne garde que ce qui compte.
    const net = (x: Graphique) => Object.fromEntries(Object.entries({ ...x, ...v }).filter(([, y]) => y !== undefined)) as unknown as Graphique;
    this.faire([{ o: "prop", f: this.feuille, v: { graphiques: gs.map((x) => (x.id === id ? net(x) : x)) } }], quoi);
  }
  retirerGraphique(id: string): void {
    const reste = this.f.graphiques?.filter((x) => x.id !== id) ?? [];
    this.graphiqueChoisi = null;
    this.faire([{ o: "prop", f: this.feuille, v: { graphiques: reste.length ? reste : null } }], "Graphique retiré");
  }

  // ————— Vues
  /** La vue qu'on a sous les yeux : une vue enregistrée, « tout » si rien n'est caché, sinon null. */
  get vueActive(): VueFeuille | "tout" | null {
    const e = etatVue(this.f, this.replies.map((r) => r.id));
    return this.f.vues?.find((v) => memeVue(this.f, v, e)) ?? (memeVue(this.f, VIDE, e) ? "tout" : null);
  }
  /** §CLASSEUR-SESSION-VUES — Montre une vue, ou toute la feuille (null). */
  montrerVue(v: VueFeuille | null): void {
    const ops = appliquerVue(this.f, v ?? VIDE);
    for (const r of this.f.rabats ?? []) this.plies.set(r.id, v?.plies.includes(r.id) ?? false);
    this.surPlis?.();
    this.faire(ops, v ? `Vue « ${v.nom} »` : "Toute la feuille montrée");
    this.changer();
  }
  /** Garde ce qu'on voit sous un nom ; un nom déjà pris remplace la vue. */
  enregistrerVue(nom: string): void {
    const n = nom.replace(/\s+/g, " ").trim().slice(0, 60);
    if (!n) return;
    const vs = this.f.vues ?? [];
    const x = vs.find((v) => v.nom.toLocaleLowerCase("fr") === n.toLocaleLowerCase("fr"));
    const v: VueFeuille = { id: x?.id ?? `v${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`, nom: x?.nom ?? n, ...etatVue(this.f, this.replies.map((r) => r.id)) };
    this.faire([{ o: "prop", f: this.feuille, v: { vues: x ? vs.map((y) => (y === x ? v : y)) : [...vs, v] } }], `Vue « ${v.nom} » ${x ? "mise à jour" : "enregistrée"}`);
  }
  renommerVue(id: string, nom: string): void {
    const n = nom.replace(/\s+/g, " ").trim().slice(0, 60);
    const vs = this.f.vues ?? [];
    if (!n || vs.find((v) => v.id === id)?.nom === n) return;
    if (vs.some((v) => v.id !== id && v.nom.toLocaleLowerCase("fr") === n.toLocaleLowerCase("fr"))) return this.dire(`Une vue s'appelle déjà « ${n} ».`, "info");
    this.faire([{ o: "prop", f: this.feuille, v: { vues: vs.map((v) => (v.id === id ? { ...v, nom: n } : v)) } }], `Vue « ${n} » renommée`);
  }
  retirerVue(id: string): void {
    const reste = this.f.vues?.filter((v) => v.id !== id) ?? [];
    this.faire([{ o: "prop", f: this.feuille, v: { vues: reste.length ? reste : null } }], "Vue retirée : la feuille ne change pas");
  }

  /** Le rabat qu'on est en train de nommer, à l'écran. */
  aNommer: string | null = null;
  /** Range les colonnes choisies sous un rabat, qu'on nomme aussitôt. */
  creerRabat(): void {
    const { c1, c2 } = this.plage;
    if (this.entier === "l" || this.entier === "tout") return this.dire("Choisissez les colonnes à ranger, par leur lettre.", "info");
    const refus = refusRabat(this.f, c1, c2);
    if (refus) return this.dire(refus, "info");
    const id = `r${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
    this.faire([{ o: "prop", f: this.feuille, v: { rabats: [...(this.f.rabats ?? []), { id, nom: "", c1, c2 }].sort((a, b) => a.c1 - b.c1) } }], `Rabat sur les colonnes ${lettres(c1)} à ${lettres(c2)}`);
    this.aNommer = id;
    this.changer();
  }
  nommerRabat(id: string, nom: string): void {
    const r = this.f.rabats?.find((x) => x.id === id);
    const n = nom.replace(/\s+/g, " ").trim().slice(0, 60);
    if (r && r.nom !== n) this.faire([{ o: "prop", f: this.feuille, v: { rabats: this.f.rabats!.map((x) => (x === r ? { ...x, nom: n } : x)) } }], n ? `Rabat « ${n} »` : "Nom du rabat retiré");
  }
  retirerRabat(id: string): void {
    const reste = this.f.rabats?.filter((x) => x.id !== id) ?? [];
    this.faire([{ o: "prop", f: this.feuille, v: { rabats: reste.length ? reste : null } }], "Rabat retiré : les colonnes restent");
  }

  // ————— Copier, coller, recopier
  copier(coupe = false): Copie | null {
    if (this.autres.length) {
      this.dire("Copier demande une seule plage à la fois.", "info");
      return null;
    }
    this.copie = copier(this.a.cl, this.f, this.plage, coupe && !this.lectureSeule);
    this.changer();
    return this.copie;
  }
  coller(x: Copie | Colle, facon: FaconColler = "tout"): void {
    const f = this.f;
    const copie = "marque" in x ? x : null;
    if (copie?.coupe) {
      const p = copie.plage;
      const h = p.l2 - p.l1;
      const w = p.c2 - p.c1;
      const { l, c } = { l: this.plage.l1, c: this.plage.c1 };
      this.copie = null;
      if (!this.a.feuille(copie.feuille) || (copie.feuille === f.id && l === p.l1 && c === p.c1)) return this.changer();
      this.faire([{ o: "dep", f: copie.feuille, p, f2: f.id, l, c }], `Déplacement de ${ecrirePlage(p)} vers ${adresse(l, c)}`);
      this.choisirPlage({ l1: l, c1: c, l2: l + h, c2: c + w });
      return;
    }
    const cible = this.entier ? { ...this.plage, l2: this.plage.l1, c2: this.plage.c1 } : this.plage;
    if (cible.l1 + x.cases.length > LIGNES_MAX) return this.dire("Cela ne tient pas dans la feuille.");
    const { gestes, plage } = coller(f, cible, x, facon, Boolean(copie));
    const pris = facon === "allure" ? null : accroche(f, plage);
    if ((plage.l2 - plage.l1 + 1) * (plage.c2 - plage.c1 + 1) > 500000) return this.dire("C'est trop de cases à la fois : collez en plusieurs morceaux.");
    this.faire(gestes, `Collage en ${ecrirePlage(plage)}`);
    if (pris) this.faire(agrandir(f, pris, plage), `Tableau « ${pris.nom} » agrandi`);
    this.choisirPlage(plage);
  }
  /** Le pinceau prend l'allure de la sélection ; à la fin de la prochaine sélection, il la pose. */
  prendrePinceau(): void {
    this.pinceau = this.pinceau || this.autres.length ? null : copier(this.a.cl, this.f, this.plage, false);
    this.changer();
  }
  poserPinceau(): void {
    const x = this.pinceau;
    this.pinceau = null;
    if (x) this.faire(coller(this.f, this.plage, x, "allure", true).gestes, `Mise en forme reproduite (${this.ou})`);
    this.changer();
  }
  remplirJusqua(vers: Plage, copierSeulement = false): void {
    const de = utile(this.f, this.plage);
    this.faire(remplir(this.f, de, vers, copierSeulement), `Recopie vers ${ecrirePlage(vers)}`);
    this.choisirPlage(vers);
  }
  /** Double-clic sur la poignée : jusqu'en bas du tableau voisin. */
  remplirVersLeBas(): void {
    const p = utile(this.f, this.plage);
    let bas = -1;
    for (const c of [p.c1 - 1, p.c2 + 1]) {
      if (c < 0 || c >= COLONNES_MAX || !pleine(this.f, p.l2, c) || !pleine(this.f, p.l2 + 1, c)) continue;
      bas = Math.max(bas, sauter(this.f, p.l2, c, "l", 1));
    }
    if (bas > p.l2) this.remplirJusqua({ ...p, l2: bas });
  }
  /** Ctrl + B et Ctrl + D d'Excel : recopier la première ligne (ou colonne) de la sélection dans le reste. */
  recopier(axe: Axe): void {
    const p = bornee(this.f, this.plage);
    const seule = axe === "l" ? p.l1 === p.l2 : p.c1 === p.c2;
    if (seule && (axe === "l" ? p.l1 : p.c1) === 0) return;
    const de = axe === "l" ? { ...p, l1: seule ? p.l1 - 1 : p.l1, l2: seule ? p.l1 - 1 : p.l1 } : { ...p, c1: seule ? p.c1 - 1 : p.c1, c2: seule ? p.c1 - 1 : p.c1 };
    const vers = { l1: Math.min(de.l1, p.l1), c1: Math.min(de.c1, p.c1), l2: p.l2, c2: p.c2 };
    this.faire(remplir(this.f, de, vers, true), `Recopie dans ${this.ou}`);
  }
  /** Σ : la somme des nombres au-dessus (ou à gauche) ; ou, sous une sélection de nombres, leur total. */
  somme(fonction = "SOMME"): void {
    const f = this.f;
    const p = utile(f, this.plage);
    const nombre = (l: number, c: number) => l >= 0 && c >= 0 && typeof valeurDe(f, l, c) === "number";
    if (p.l1 !== p.l2 && nombre(p.l1, p.c1)) {
      const l = p.l2 + 1;
      const d: [number, number, { f: string; v: null; s?: Partial<Style> }][] = [];
      for (let c = p.c1; c <= p.c2; c++) {
        const fmt = allureDe(f, p.l2, c)?.fmt;
        if (nombre(p.l1, c) || nombre(p.l2, c)) d.push([l, c, { f: depuisFrancais(`${fonction}(${ecrirePlage({ ...p, c1: c, c2: c })})`), v: null, ...(fmt ? { s: { fmt } } : {}) }]);
      }
      if (d.every(([, c]) => !pleine(f, l, c))) {
        this.faire([{ o: "cel", f: f.id, d }], `${fonction} sous ${this.ou}`);
        this.choisirPlage({ l1: l, c1: p.c1, l2: l, c2: p.c2 });
        return;
      }
    }
    const { l, c } = this.ancre;
    let q: Plage | null = null;
    let i = l - 1;
    while (nombre(i, c)) i--;
    if (i < l - 1) q = { l1: i + 1, c1: c, l2: l - 1, c2: c };
    else {
      i = c - 1;
      while (nombre(l, i)) i--;
      if (i < c - 1) q = { l1: l, c1: i + 1, l2: l, c2: c - 1 };
    }
    const t = `=${fonction}(${q ? ecrirePlage(q) : ""})`;
    this.commencer(t, "case", t.length - 1);
  }

  // ————— Feuilles
  ajouterFeuille(de?: string): void {
    const cl = this.a.cl;
    const modele = de ? this.a.feuille(de) : undefined;
    const rang = cl.feuilles.findIndex((f) => f.id === (de ?? this.feuille)) + 1;
    const id = `f${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
    let n = cl.feuilles.length + 1;
    const noms = cl.feuilles.map((f) => f.nom);
    while (!modele && noms.includes(`Feuille ${n}`)) n++;
    const nom = nomLibre(modele ? `${modele.nom.slice(0, 22)} (copie)` : `Feuille ${n}`, noms);
    this.faire([{ o: "feuPlus", id, nom, rang, ...(de ? { de } : {}) }], modele ? `Copie de la feuille « ${modele.nom} »` : `Nouvelle feuille « ${nom} »`);
    this.aller(id);
  }
  supprimerFeuille(id: string): void {
    const f = this.a.feuille(id);
    if (!f || this.a.cl.feuilles.filter((x) => !x.etat).length < 2) return this.dire("Un classeur garde au moins une feuille visible.", "info");
    const visibles = this.a.cl.feuilles.filter((x) => !x.etat);
    const i = visibles.indexOf(f);
    if (id === this.feuille) this.aller((visibles[i + 1] ?? visibles[i - 1]).id);
    this.faire([{ o: "feuMoins", f: id }], `Suppression de la feuille « ${f.nom} »`);
  }
  renommerFeuille(id: string, nom: string): void {
    const f = this.a.feuille(id);
    if (f && nom.trim() && nom.trim() !== f.nom) this.faire([{ o: "feuNom", f: id, nom: nom.trim() }], `Feuille « ${f.nom} » renommée « ${nom.trim()} »`);
  }
  deplacerFeuille(id: string, rang: number): void {
    this.faire([{ o: "feuRang", f: id, rang }], "Ordre des feuilles");
  }
  montrerFeuille(id: string, oui: boolean): void {
    if (!oui && this.a.cl.feuilles.filter((x) => !x.etat).length < 2) return this.dire("Un classeur garde au moins une feuille visible.", "info");
    if (!oui && id === this.feuille) this.aller(this.a.cl.feuilles.find((x) => !x.etat && x.id !== id)!.id);
    this.faire([{ o: "prop", f: id, v: { etat: oui ? null : "hidden" } }], `Feuille « ${this.a.feuille(id)?.nom} » ${oui ? "réaffichée" : "masquée"}`);
    if (oui) this.aller(id);
  }

  // ————— Règles
  noter(t: string, par: string): void {
    const { l, c } = this.ancre;
    this.faire([{ o: "note", f: this.feuille, l, c, n: t.trim() ? { t: t.trim(), ...(par ? { par } : {}) } : null }], t.trim() ? `Note en ${adresse(l, c)}` : `Note retirée en ${adresse(l, c)}`);
  }
  /** Remplace la règle de saisie de la sélection (null : aucune). */
  regleSaisie(v: Omit<Validation, "plages"> | null): void {
    const ps = this.plages;
    const reste = this.f.valid.map((x) => ({ ...x, plages: x.plages.flatMap((p) => sauf(p, ps)) })).filter((x) => x.plages.length);
    this.faire([{ o: "prop", f: this.feuille, v: { valid: v ? [...reste, { ...v, plages: ps }] : reste } }], v ? `Liste ou règle de saisie (${this.ou})` : `Règle de saisie retirée (${this.ou})`);
  }
  regleAllure(r: Omit<RegleMfc, "priorite">): void {
    // La plus récente passe devant, comme dans Excel.
    const reste: MiseEnForme[] = this.f.mfc.map((m) => ({ ...m, regles: m.regles.map((x) => ({ ...x, priorite: x.priorite + 1 })) }));
    this.faire([{ o: "prop", f: this.feuille, v: { mfc: [...reste, { plages: this.plages, regles: [{ ...r, priorite: 1 }] }] } }], `Mise en forme conditionnelle (${this.ou})`);
  }
  retirerRegle(i: number, j: number): void {
    const mfc = this.f.mfc.map((m, a) => (a === i ? { ...m, regles: m.regles.filter((_, b) => b !== j) } : m)).filter((m) => m.regles.length);
    this.faire([{ o: "prop", f: this.feuille, v: { mfc } }], "Mise en forme conditionnelle retirée");
  }
}

/** 0.113.0 : une plage choisie case à case se remplit en entier ; seules les lignes et colonnes entières s'arrêtent au contenu. */
const bornee = (f: Feuille, p: Plage): Plage => (estColonnes(p) || estLignes(p) ? utile(f, p) : p);
/** Dans une fusion, seule la première case compte. */
const fusionEnTete = (f: Feuille, l: number, c: number) => {
  const u = fusionEn(f, l, c);
  return !u || (u.l1 === l && u.c1 === c);
};
/** Une plage, moins d'autres : jusqu'à quatre morceaux pour chacune. */
export function sauf(p: Plage, retirees: Plage[]): Plage[] {
  let r = [p];
  for (const q of retirees)
    r = r.flatMap((x) => {
      if (!seCroisent(x, q)) return [x];
      const m: Plage[] = [];
      if (q.l1 > x.l1) m.push({ ...x, l2: q.l1 - 1 });
      if (q.l2 < x.l2) m.push({ ...x, l1: q.l2 + 1 });
      const l1 = Math.max(x.l1, q.l1);
      const l2 = Math.min(x.l2, q.l2);
      if (q.c1 > x.c1) m.push({ l1, l2, c1: x.c1, c2: q.c1 - 1 });
      if (q.c2 < x.c2) m.push({ l1, l2, c1: q.c2 + 1, c2: x.c2 });
      return m;
    });
  return r;
}
