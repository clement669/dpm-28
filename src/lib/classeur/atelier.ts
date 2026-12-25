/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §CLASSEUR-ATELIER — Version 0.111.0 : un classeur ouvert. L'écran lui demande des gestes ; il les applique tout
 * de suite, recalcule, garde de quoi annuler, les écrit dans le journal et y prend ceux des collègues.
 *
 * Trois couches, de la plus sûre à la plus fraîche : ce qui fait foi (le journal lu jusqu'à `marque`), ce qui est
 * parti sans être encore revenu (`enVol`), ce qui attend de partir (`attente`). Quand une ligne d'un collègue
 * arrive, on retire les deux dernières, on applique la sienne, on remet les nôtres recalées (§CLASSEUR-RECALER).
 * Une seule ligne part à la fois : la suivante dit ainsi exactement ce que son auteur avait sous les yeux.
 */
import { Moteur } from "../calcul/moteur";
import { Classeur, Feuille } from "./modele";
import { appliquer, Contenu, Effet, nommer, Op } from "./operations";
import { croiser } from "./recaler";
import { cle } from "./refs";

/** Une ligne du journal. */
export interface LigneClasseur {
  id: number;
  /** La dernière ligne que l'auteur avait lue. */
  base: number;
  gestes: Op[];
  client: string;
  /** Le rang de cet envoi chez son auteur : une ligne écrite deux fois (réponse perdue) ne compte qu'une. */
  envoi: number;
  auteur: string;
  moment: number;
  /** Le geste en mots (« Tri de A2:F40 »), pour l'historique. */
  quoi: string;
}
export interface CanalClasseur {
  lire(apres: number): Promise<LigneClasseur[]>;
  /** Écrit une ligne ; rend son numéro. */
  ecrire(base: number, gestes: Op[], quoi: string, envoi: number): Promise<number>;
}
/** Une ligne telle qu'elle a été appliquée, gardée le temps que des lignes en retard s'y recalent. */
export interface LigneFaite {
  id: number;
  /** « client:envoi ». */
  de: string;
  gestes: Op[];
}
export type EtatAtelier = "à jour" | "envoi" | "hors ligne" | "erreur";

/** Où l'on était (feuille, case) : pour y revenir quand on annule. */
export interface Vue {
  f: string;
  l: number;
  c: number;
  l2?: number;
  c2?: number;
}
interface Paquet {
  envoi?: number;
  gestes: Op[];
  inverse: Op[];
  quoi: string;
}
interface Annulable {
  gestes: Op[];
  quoi: string;
  vue?: Vue;
}
export interface Conflit {
  f: string;
  l: number;
  c: number;
  auteur: string;
  /** Vrai si c'est ma saisie qui est restée ; faux si c'est celle du collègue. */
  mienne: boolean;
}
const GARDEES = 300;
const ANNULATIONS = 200;

export class Atelier {
  readonly moteur: Moteur;
  /** Augmente à chaque changement : l'écran s'y abonne. */
  version = 0;
  etat: EtatAtelier = "à jour";
  erreur = "";
  /** La dernière ligne du journal comprise dans ce qui fait foi. */
  marque: number;
  private enVol: Paquet | null = null;
  private envois = 0;
  private attente: Paquet[] = [];
  private faites: LigneFaite[];
  private annuler_: Annulable[] = [];
  private retablir_: Annulable[] = [];
  private abonnes = new Set<() => void>();
  private lecture: Promise<void> | null = null;
  private suivante: Promise<void> | null = null;
  private arrete = false;
  private minuterie: ReturnType<typeof setTimeout> | undefined;
  /** Lignes reçues, avec leur auteur : l'écran signale les cases que les collègues viennent de changer. */
  surReception?: (l: LigneClasseur) => void;
  /** Un collègue et moi avons écrit au même moment, sans nous voir, dans les mêmes cases. */
  surConflit?: (c: Conflit[]) => void;
  /** Qui a écrit quelle ligne, pour le dire en cas de conflit. */
  private auteurs = new Map<number, string>();

  constructor(
    readonly cl: Classeur,
    readonly client: string,
    private canal: CanalClasseur | null,
    depart: { marque: number; faites?: LigneFaite[] } = { marque: 0 },
  ) {
    this.moteur = new Moteur(cl);
    this.marque = depart.marque;
    this.faites = depart.faites ?? [];
  }

  abonner(fn: () => void): () => void {
    this.abonnes.add(fn);
    return () => this.abonnes.delete(fn);
  }
  prevenir(): void {
    this.version++;
    this.abonnes.forEach((f) => f());
  }
  /** Rien en route ni en attente : ce que l'on voit est ce qui fait foi. */
  get calme(): boolean {
    return !this.enVol && !this.attente.length;
  }
  /** De quoi recaler les lignes en retard, à joindre à la photo du classeur. */
  get pourPhoto(): { marque: number; faites: LigneFaite[] } {
    return { marque: this.marque, faites: this.faites.slice(-60) };
  }

  // ————— Agir
  /** `suites` : ce que ces gestes entraînent, une fois faits (un titre retapé renomme sa colonne) ; le tout s'annule ensemble. */
  faire(gestes: Op[], quoi: string, vue?: Vue, suites?: (cl: Classeur) => Op[]): void {
    const p = this.poser(gestes);
    if (!p.gestes.length) return;
    for (let i = 0; suites && i < 20; i++) {
      const g = suites(this.cl);
      if (!g.length) break;
      const q = this.poser(g);
      if (!q.gestes.length) break;
      p.gestes.push(...q.gestes);
      p.inverse.unshift(...q.inverse);
    }
    this.annuler_.push({ gestes: p.inverse, quoi, vue });
    if (this.annuler_.length > ANNULATIONS) this.annuler_.shift();
    this.retablir_ = [];
    this.partir({ ...p, quoi });
  }
  get annulable(): string | null {
    return this.annuler_[this.annuler_.length - 1]?.quoi ?? null;
  }
  get retablissable(): string | null {
    return this.retablir_[this.retablir_.length - 1]?.quoi ?? null;
  }
  annuler(): Vue | undefined {
    return this.revenir(this.annuler_, this.retablir_, "Annulé : ");
  }
  retablir(): Vue | undefined {
    return this.revenir(this.retablir_, this.annuler_, "Rétabli : ");
  }
  private revenir(de: Annulable[], vers: Annulable[], mot: string): Vue | undefined {
    const a = de.pop();
    if (!a) return undefined;
    const p = this.poser(a.gestes);
    vers.push({ gestes: p.inverse, quoi: a.quoi, vue: a.vue });
    this.partir({ ...p, quoi: mot + a.quoi });
    return a.vue;
  }
  private partir(p: Paquet): void {
    if (this.canal) this.attente.push(p);
    this.prevenir();
    void this.envoyer();
  }
  private poser(gestes: Op[]): Paquet {
    const faits: Op[] = [];
    const inverse: Op[] = [];
    const effets: Effet[] = [];
    for (const g of gestes) {
      const op = nommer(this.cl, g);
      const e = appliquer(this.cl, op);
      if (!e.inverse.length) continue;
      faits.push(op);
      inverse.unshift(...e.inverse);
      effets.push(e);
    }
    this.recalculer(effets);
    return { gestes: faits, inverse, quoi: "" };
  }
  private recalculer(effets: Effet[]): void {
    if (effets.some((e) => e.structure)) this.moteur.reconstruire(true);
    else {
      const cases = effets.flatMap((e) => e.cases);
      if (cases.length > 20000) this.moteur.reconstruire(true);
      else if (cases.length) this.moteur.changer(cases);
      if (effets.some((e) => e.lignes)) this.moteur.lignesCachees();
    }
  }

  // ————— Envoyer et recevoir
  private statut(e: EtatAtelier, erreur = ""): void {
    if (this.etat === e && this.erreur === erreur) return;
    this.etat = e;
    this.erreur = erreur;
    this.prevenir();
  }
  async envoyer(): Promise<void> {
    if (!this.canal || this.arrete || this.enVol || !this.attente.length) return;
    // Ce qui attend part en une ligne : les gestes rapprochés n'encombrent pas le journal.
    const p: Paquet = { gestes: this.attente.flatMap((x) => x.gestes), inverse: this.attente.reduceRight<Op[]>((r, x) => [...r, ...x.inverse], []), quoi: [...new Set(this.attente.map((x) => x.quoi))].slice(-3).join(" · "), envoi: ++this.envois };
    const envoi = this.envois;
    this.attente = [];
    this.enVol = p;
    this.statut("envoi");
    let id: number;
    try {
      id = await this.canal.ecrire(this.marque, p.gestes, p.quoi, envoi);
    } catch (e) {
      // La ligne est peut-être partie quand même (réponse perdue) : la relecture le dira avant de la renvoyer.
      await this.recevoir();
      // Arrivée quand même : la suite est déjà en route.
      if (this.enVol?.envoi !== envoi) return;
      this.attente.unshift(this.enVol);
      this.enVol = null;
      const hors = typeof navigator !== "undefined" && navigator.onLine === false;
      this.statut(hors ? "hors ligne" : "erreur", e instanceof Error ? e.message : String(e));
      this.reessayer();
      return;
    }
    while (this.enVol?.envoi === envoi && this.marque < id && !this.arrete) {
      const avant = this.marque;
      await this.recevoir();
      if (this.marque === avant) {
        this.reessayer();
        return;
      }
    }
    if (this.attente.length) void this.envoyer();
    else this.statut("à jour");
  }
  private reessayer(): void {
    clearTimeout(this.minuterie);
    this.minuterie = setTimeout(() => void this.recevoir().then(() => this.envoyer()), 3000);
  }
  /** Lit le journal. Une lecture déjà en route a pu commencer trop tôt : on en attend alors une autre, derrière elle. */
  recevoir(): Promise<void> {
    if (!this.canal || this.arrete) return Promise.resolve();
    if (this.lecture) {
      this.suivante ??= this.lecture.then(() => {
        this.suivante = null;
        return this.recevoir();
      });
      return this.suivante;
    }
    this.lecture = this.canal
      .lire(this.marque)
      .then(
        (lignes) => {
          if (!this.arrete) this.integrer(lignes);
        },
        () => undefined,
      )
      .catch((e: unknown) => this.statut("erreur", e instanceof Error ? e.message : String(e)))
      .then(() => {
        this.lecture = null;
        if (this.enVol === null && this.attente.length && this.etat !== "erreur") void this.envoyer();
      });
    return this.lecture;
  }

  /** Applique des lignes du journal, dans l'ordre. */
  integrer(lignes: LigneClasseur[]): void {
    const neuves = lignes.filter((l) => l.id > this.marque).sort((a, b) => a.id - b.id);
    if (!neuves.length) return;
    const effets: Effet[] = [];
    let recule = false;
    const reculer = () => {
      if (recule) return;
      recule = true;
      for (const p of [...this.attente].reverse()) this.jouer(p.inverse, effets);
      if (this.enVol) this.jouer(this.enVol.inverse, effets);
    };
    for (const l of neuves) {
      const entre = this.faites.filter((x) => x.id > l.base);
      const de = `${l.client}:${l.envoi}`;
      if (this.faites.some((x) => x.de === de)) {
        this.marque = l.id;
        continue;
      }
      if (l.client === this.client && this.enVol?.envoi === l.envoi) {
        // Ma ligne revient : elle fait foi, telle que je l'ai recalée au fil des arrivées.
        this.signaler(this.enVol.gestes, entre.filter((x) => !x.de.startsWith(`${this.client}:`)), true);
        if (recule) this.jouer(this.enVol.gestes, effets);
        this.faites.push({ id: l.id, de, gestes: this.enVol.gestes });
        this.enVol = null;
      } else {
        let gestes = l.gestes;
        for (const x of entre) gestes = croiser(gestes, x.gestes).os;
        if (!this.calme) reculer();
        if (l.client !== this.client) this.signaler(gestes, entre.filter((x) => x.de.startsWith(`${this.client}:`)), false, l.auteur);
        this.jouer(gestes, effets);
        this.faites.push({ id: l.id, de, gestes });
        let xs = gestes;
        if (this.enVol) {
          const r = croiser(this.enVol.gestes, xs);
          this.enVol = { ...this.enVol, gestes: r.os };
          xs = r.xs;
        }
        this.attente = this.attente.map((p) => {
          const r = croiser(p.gestes, xs);
          xs = r.xs;
          return { ...p, gestes: r.os };
        });
        this.annuler_ = this.recalerPile(this.annuler_, xs);
        this.retablir_ = this.recalerPile(this.retablir_, xs);
        this.surReception?.({ ...l, gestes: xs });
      }
      this.auteurs.set(l.id, l.auteur);
      this.marque = l.id;
    }
    if (this.faites.length > GARDEES) this.faites = this.faites.slice(-GARDEES);
    if (recule) {
      if (this.enVol) this.enVol = { ...this.enVol, inverse: this.jouer(this.enVol.gestes, effets) };
      this.attente = this.attente.map((p) => ({ ...p, inverse: this.jouer(p.gestes, effets) }));
    }
    this.recalculer(effets);
    this.prevenir();
  }
  private jouer(gestes: Op[], effets: Effet[]): Op[] {
    const inverse: Op[] = [];
    for (const g of gestes) {
      const e = appliquer(this.cl, g);
      effets.push(e);
      inverse.unshift(...e.inverse);
    }
    return inverse;
  }
  /** Les annulations se recalent aussi : « Annuler » défait mon geste là où il se trouve maintenant. */
  private recalerPile(pile: Annulable[], xs: Op[]): Annulable[] {
    let suite = xs;
    const r: Annulable[] = [];
    for (let i = pile.length - 1; i >= 0; i--) {
      const c = croiser(pile[i].gestes, suite);
      suite = c.xs;
      r.unshift({ ...pile[i], gestes: c.os });
    }
    return r;
  }
  /** §CLASSEUR-ATELIER-CONFLIT — Les cases que `gestes`, venus après, ont écrites par-dessus `entre` sans les avoir vues. */
  private signaler(gestes: Op[], entre: LigneFaite[], mienne: boolean, auteur = ""): void {
    if (!this.surConflit || !entre.length) return;
    const avant = new Map<string, { t: string; auteur: string }>();
    const texte = (x: Contenu | null) => JSON.stringify([x?.f ?? x?.v ?? null]);
    for (const x of entre) for (const g of x.gestes) if (g.o === "cel") for (const [l, c, v] of g.d) avant.set(`${g.f}:${cle(l, c)}`, { t: texte(v), auteur: auteur || (this.auteurs.get(x.id) ?? "") });
    const r: Conflit[] = [];
    for (const g of gestes)
      if (g.o === "cel")
        for (const [l, c, v] of g.d) {
          const x = avant.get(`${g.f}:${cle(l, c)}`);
          // Deux fois la même chose : personne n'a rien perdu.
          if (x && x.t !== texte(v)) r.push({ f: g.f, l, c, auteur: x.auteur, mienne });
        }
    if (r.length) this.surConflit(r);
  }
  arreter(): void {
    this.arrete = true;
    clearTimeout(this.minuterie);
  }
  /** Attend que tout soit parti (fermeture), au plus `ms`. */
  async vider(ms = 4000): Promise<boolean> {
    const fin = Date.now() + ms;
    while (!this.calme && Date.now() < fin && this.canal) {
      void this.envoyer();
      await new Promise((r) => setTimeout(r, 60));
    }
    return this.calme;
  }
  feuille(id: string): Feuille | undefined {
    return this.cl.feuilles.find((f) => f.id === id);
  }
}
