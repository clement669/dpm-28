/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §COLLABORATION — Le moteur de l'édition à plusieurs (règle commune : §PROCEDURES-JOURNAL).
 *
 * Il fait l'aller et le retour entre l'éditeur et le journal :
 *  - envoyer : les étapes que l'éditeur n'a pas encore fait confirmer partent en une ligne,
 *    avec la version sur laquelle elles ont été faites. Un seul envoi à la fois : ce qui se tape
 *    pendant l'envoi partira au suivant ;
 *  - recevoir : les lignes nouvelles du journal sont pliées (§PROCEDURES-PLIER), et les étapes
 *    retenues passent dans l'éditeur. Celles des autres s'insèrent dans mon texte ; les miennes,
 *    si elles ont été retenues, sont confirmées ; si elles ont été écartées, l'éditeur les recale
 *    sur le texte du moment, et elles repartent.
 *
 * Le moteur tient aussi le texte « qui fait foi » (sans mes frappes non confirmées) : c'est lui
 * que l'on photographie dans la ligne de la procédure, jamais un texte de passage.
 *
 * Il ne dépend ni de React ni de Grist : on lui donne de quoi lire et écrire le journal (le canal),
 * et de quoi lire et modifier l'état de l'éditeur. Les tests le font tourner à plusieurs postes
 * simulés, dans le désordre.
 */
import { collab, receiveTransaction, sendableSteps } from "prosemirror-collab";
import type { Node as NoeudPM, Schema } from "@tiptap/pm/model";
import type { EditorState, Plugin, Transaction } from "@tiptap/pm/state";
import { Mapping, Step } from "@tiptap/pm/transform";
import { LigneJournal, plierJournal, Pliage } from "./procedures";

export interface CanalCollaboratif {
  /** Les lignes du journal de la procédure au-delà d'un numéro, dans l'ordre. */
  lireJournal(apresId: number): Promise<LigneJournal[]>;
  /** Écrit une ligne du journal (et prévient les autres postes). */
  ecrireEtapes(base: number, etapes: unknown[], client: string): Promise<void>;
}

export interface Reception {
  ligne: LigneJournal;
  /** Rangs des blocs de premier niveau touchés, dans le texte après réception. */
  blocs: number[];
}

export type EtatCollaboration = "à jour" | "envoi" | "hors ligne" | "erreur";

export interface OptionsCollaboration {
  canal: CanalCollaboratif;
  schema: Schema;
  client: string;
  /** Le texte qui fait foi au départ (la photo), sa version, et la dernière ligne qu'elle contient. */
  doc: NoeudPM;
  version: number;
  marque: number;
  etat(): EditorState;
  appliquer(tr: Transaction): void;
  /**
   * Lignes des autres postes, retenues à l'instant, avec les paragraphes qu'elles touchent (rang
   * dans le texte) : pour signaler deux personnes qui écrivent au même endroit.
   */
  surReception?(recues: Reception[]): void;
  surEtat?(e: EtatCollaboration, detail?: string): void;
}

const horsLigne = () => typeof navigator !== "undefined" && navigator.onLine === false;

/** Délai avant un nouvel essai après un envoi manqué. */
const NOUVEL_ESSAI_MS = 3000;

/** Le greffon ProseMirror à mettre dans l'éditeur (la même version et le même client que le moteur). */
export function greffonCollaboration(version: number, client: string): Plugin {
  return collab({ version, clientID: client });
}

/** Lit les étapes d'une ligne et les applique à un texte ; null si l'une d'elles échoue. */
export function appliquerLigne(schema: Schema, doc: NoeudPM, ligne: LigneJournal): { doc: NoeudPM; etapes: Step[] } | null {
  const etapes: Step[] = [];
  let d = doc;
  try {
    for (const j of ligne.etapes) {
      const s = Step.fromJSON(schema, j as Parameters<typeof Step.fromJSON>[1]);
      const r = s.apply(d);
      if (r.failed || !r.doc) return null;
      d = r.doc;
      etapes.push(s);
    }
  } catch {
    return null;
  }
  return { doc: d, etapes };
}

/**
 * Le texte tel qu'il était à une version donnée, rejoué depuis le texte de départ (historique,
 * version validée). Une ligne peut être rejouée en partie si la version visée tombe en son milieu.
 */
export function rejouer(schema: Schema, initial: NoeudPM, lignes: LigneJournal[], jusqua = Infinity): { doc: NoeudPM; pliage: Pliage } {
  // Deux textes : celui qui fait foi (pour juger chaque ligne), et celui que l'on montre.
  let autorite = initial;
  let vue = initial;
  let fait = 0;
  const pliage = plierJournal(lignes, 0, 0, (l) => {
    const r = appliquerLigne(schema, autorite, l);
    if (!r) return false;
    autorite = r.doc;
    for (const s of r.etapes) {
      if (fait >= jusqua) break;
      vue = s.apply(vue).doc!;
      fait += 1;
    }
    return true;
  });
  return { doc: vue, pliage };
}

export class Collaboration {
  version: number;
  dernierId: number;
  /** Le texte qui fait foi, à la version `version`. */
  docAutorite: NoeudPM;
  private enVol = false;
  private lecture: Promise<void> | null = null;
  private encore = false;
  private essai: ReturnType<typeof setTimeout> | undefined;
  private fini = false;

  constructor(private o: OptionsCollaboration) {
    this.version = o.version;
    this.dernierId = o.marque;
    this.docAutorite = o.doc;
  }

  /** Relit le journal (à l'ouverture, et chaque fois qu'un autre poste a écrit). */
  recevoir(): Promise<void> {
    if (this.fini) return Promise.resolve();
    if (this.lecture) {
      this.encore = true;
      return this.lecture;
    }
    let echec = false;
    this.lecture = (async () => {
      do {
        this.encore = false;
        const lignes = await this.o.canal.lireJournal(this.dernierId);
        if (this.fini) return;
        this.integrer(lignes);
      } while (this.encore && !this.fini);
    })()
      .catch((e) => {
        echec = true;
        this.o.surEtat?.(horsLigne() ? "hors ligne" : "erreur", e instanceof Error ? e.message : String(e));
        clearTimeout(this.essai);
        this.essai = setTimeout(() => void this.recevoir(), NOUVEL_ESSAI_MS);
      })
      .finally(() => {
        this.lecture = null;
        if (!this.fini && !echec) void this.envoyer();
      });
    return this.lecture;
  }

  /** Plie des lignes nouvelles et les fait passer dans l'éditeur. */
  integrer(lignes: LigneJournal[]): void {
    let doc = this.docAutorite;
    const etapes: Step[] = [];
    const clients: string[] = [];
    const etapesParLigne = new Map<number, Step[]>();
    const p = plierJournal(lignes, this.version, this.dernierId, (l) => {
      const r = appliquerLigne(this.o.schema, doc, l);
      if (!r) return false;
      doc = r.doc;
      etapesParLigne.set(l.id, r.etapes);
      for (const s of r.etapes) {
        etapes.push(s);
        clients.push(l.client);
      }
      return true;
    });
    this.dernierId = p.dernierId;
    if (!p.retenues.length) return;
    this.docAutorite = doc;
    this.version = p.version;
    this.o.appliquer(receiveTransaction(this.o.etat(), etapes, clients, { mapSelectionBackward: true }));
    const autres = p.retenues.filter((r) => r.ligne.client !== this.o.client);
    if (autres.length && this.o.surReception) {
      // Les paragraphes touchés, dans le texte qui fait foi après réception : chaque étape est
      // suivie à travers les étapes reçues après elle.
      const rangs = (ligne: LigneJournal) => {
        const blocs = new Set<number>();
        const miennes = etapesParLigne.get(ligne.id) ?? [];
        const premiere = etapes.indexOf(miennes[0]);
        miennes.forEach((e, k) => {
          const suite = new Mapping(etapes.slice(premiere + k + 1).map((x) => x.getMap()));
          e.getMap().forEach((_a, _b, debut, fin) => {
            for (const pos of [debut, fin]) {
              const ici = Math.max(0, Math.min(suite.map(pos), doc.content.size));
              blocs.add(doc.resolve(ici).index(0));
            }
          });
        });
        return [...blocs];
      };
      this.o.surReception(autres.map((r) => ({ ligne: r.ligne, blocs: rangs(r.ligne) })));
    }
  }

  /** Envoie ce qui attend d'être confirmé (à appeler après chaque modification du texte). */
  async envoyer(): Promise<void> {
    if (this.fini || this.enVol || this.lecture) return;
    const s = sendableSteps(this.o.etat());
    if (!s) {
      this.o.surEtat?.("à jour");
      return;
    }
    this.enVol = true;
    this.o.surEtat?.("envoi");
    try {
      await this.o.canal.ecrireEtapes(s.version, s.steps.map((x) => x.toJSON()), this.o.client);
    } catch (e) {
      this.enVol = false;
      this.o.surEtat?.(horsLigne() ? "hors ligne" : "erreur", e instanceof Error ? e.message : String(e));
      clearTimeout(this.essai);
      this.essai = setTimeout(() => void this.recevoir(), NOUVEL_ESSAI_MS);
      return;
    }
    this.enVol = false;
    await this.recevoir();
  }

  /** Vrai si des frappes attendent encore d'être confirmées. */
  enAttente(): boolean {
    return this.enVol || sendableSteps(this.o.etat()) !== null;
  }

  /** La photo à garder dans la ligne de la procédure. */
  photo(): { doc: NoeudPM; version: number; marque: number } {
    return { doc: this.docAutorite, version: this.version, marque: this.dernierId };
  }

  arreter(): void {
    this.fini = true;
    clearTimeout(this.essai);
  }
}
