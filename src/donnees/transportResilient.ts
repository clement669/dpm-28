/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §DONNEES-FILE-ATTENTE — Le transport résilient (lot 12) : la mécanique de la résilience hors ligne.
 *
 * Il enveloppe le transport du widget et absorbe les coupures de réseau. Le principe est exposé
 * dans resilience.ts (§DONNEES-HORS-LIGNE) ; ici se trouvent la file d'attente gardée sur le poste,
 * les envois dans l'ordre, et l'état affiché à la personne (« Hors ligne — 3 modifications en
 * attente », puis « Tout est enregistré »).
 *
 * Un mot de prudence à qui reprendra ce fichier : c'est le plus délicat de l'outil. Une erreur ici
 * ne se voit pas tout de suite ; elle se paie, un jour de coupure, par une saisie perdue ou en
 * double. Toute modification doit être accompagnée d'un test dans lot12.test.ts.
 */
import type { Ligne } from "../lib/colonnes";
import { TABLES } from "../grist/schema";
import {
  Action, actionMarqueur, appliquerSurTable, BASE_TEMPORAIRE, descriptionEnvoi, Envoi, erreurReseau, estTemporaire, idsTemporaires, nouvelleCle, remplacerIds,
  TABLES_ACCESSOIRES,
} from "./resilience";
import type { Transport } from "./transport";

const STOCKAGE = "dpm-envois-en-attente";
/** Sans réponse au-delà de ce délai et sans réseau : la modification est considérée comme en attente. */
const DELAI_LENT_MS = 4000;
const DELAI_LECTURE_MS = 8000;
const RELANCE_MS = 20000;
/** Les clés d'envoi de plus de 30 jours sont effacées (une fois par session). */
const DUREE_CLES_S = 30 * 86400;

export type Phase = "en ligne" | "hors ligne" | "envoi";

export interface EtatReseau {
  phase: Phase;
  /** Modifications gardées sur le poste, pas encore enregistrées dans Grist. */
  attente: number;
  /** Modifications refusées par Grist au moment de l'envoi (rare : élément supprimé entre-temps…). */
  rejets: string[];
  /** Horodatage (ms) du dernier envoi réussi de modifications gardées. */
  synchroniseLe: number | null;
}

const enLigne = () => typeof navigator === "undefined" || navigator.onLine !== false;
const attendre = (ms: number) => new Promise<"lent">((ok) => setTimeout(() => ok("lent"), ms));

interface Sauvegarde {
  file: Envoi[];
  correspondance: [number, number][];
  prochain: number;
}

/** §DONNEES-RESILIENT — La classe elle-même : même interface que le transport du widget, plus la file. */
export class TransportResilient implements Transport {
  private file: Envoi[] = [];
  private enVol = new Map<string, Envoi>();
  private cache = new Map<string, Ligne[]>();
  private correspondance = new Map<number, number>();
  private prochain = BASE_TEMPORAIRE;
  private envoiEnCours = false;
  private envoisDisponible = false;
  private identite = { email: "", nom: "" };
  private abonnes = new Set<(e: EtatReseau) => void>();
  private etat: EtatReseau = { phase: enLigne() ? "en ligne" : "hors ligne", attente: 0, rejets: [], synchroniseLe: null };
  private surSynchronisation = new Set<() => void>();

  constructor(private base: Transport) {}

  // ---------------------------------------------------------------- démarrage

  async connecter() {
    await this.base.connecter();
    this.restaurer();
    try {
      this.envoisDisponible = (await this.base.listerTables()).includes("Envois");
    } catch {
      this.envoisDisponible = false;
    }
    if (typeof window !== "undefined") {
      window.addEventListener("online", () => {
        this.publier();
        void this.vider();
      });
      window.addEventListener("offline", () => this.publier());
      window.setInterval(() => this.file.length && void this.vider(), RELANCE_MS);
    }
    void this.nettoyerCles();
    void this.vider();
  }

  /** Adresse et nom de la personne : remplissent les colonnes « auteur » des lignes en attente. */
  definirIdentite(email: string, nom: string) {
    this.identite = { email, nom };
  }

  listerTables = () => this.base.listerTables();
  surChangement = (rappel: () => void) => this.base.surChangement(rappel);
  tableRattachee = () => this.base.tableRattachee();

  envoyerFichier(fichier: File) {
    if (!enLigne()) return Promise.reject(new Error("Hors ligne : les fichiers s'envoient quand le réseau est revenu."));
    return this.base.envoyerFichier(fichier);
  }

  testerFichiers() {
    return this.base.testerFichiers();
  }

  adresseDocument() {
    return this.base.adresseDocument();
  }

  lireFichier(id: number) {
    if (!enLigne()) return Promise.reject(new Error("Hors ligne : la pièce jointe s'ouvrira quand le réseau sera revenu."));
    return this.base.lireFichier(id);
  }

  // ---------------------------------------------------------------- état

  ecouter(rappel: (e: EtatReseau) => void): () => void {
    this.abonnes.add(rappel);
    rappel(this.etat);
    return () => this.abonnes.delete(rappel);
  }

  /** Appelé quand des modifications gardées viennent d'être enregistrées (relecture conseillée). */
  surSynchronise(rappel: () => void): () => void {
    this.surSynchronisation.add(rappel);
    return () => this.surSynchronisation.delete(rappel);
  }

  etatActuel(): EtatReseau {
    return this.etat;
  }

  oublierRejets() {
    this.etat = { ...this.etat, rejets: [] };
    this.publier();
  }

  /** Numéro définitif d'une ligne créée hors ligne (ou le numéro donné s'il n'est pas provisoire). */
  numeroDefinitif(n: number): number {
    return this.correspondance.get(n) ?? n;
  }

  private publier() {
    const phase: Phase = this.envoiEnCours ? "envoi" : enLigne() ? "en ligne" : "hors ligne";
    this.etat = { ...this.etat, phase, attente: this.file.length + this.enVol.size };
    for (const a of this.abonnes) a(this.etat);
  }

  // ---------------------------------------------------------------- lecture

  async lireTable(table: string): Promise<Ligne[]> {
    let lignes: Ligne[];
    if (!enLigne() && this.cache.has(table)) {
      lignes = this.cache.get(table)!;
    } else {
      try {
        const r = await Promise.race([this.base.lireTable(table), attendre(enLigne() ? 60000 : DELAI_LECTURE_MS)]);
        if (r === "lent") throw new Error("Hors ligne : lecture impossible.");
        lignes = r;
        this.cache.set(table, lignes);
      } catch (e) {
        if (!this.cache.has(table) || !erreurReseau(e)) throw e;
        lignes = this.cache.get(table)!;
      }
    }
    const envois = [...this.enVol.values(), ...this.file].map((e) => ({ ...e, actions: remplacerIds(e.actions, this.correspondance) }));
    return appliquerSurTable(table, lignes, envois, this.remplissage(table));
  }

  /** Valeurs que Grist remplirait lui-même (formules de déclenchement user.Email / user.Name). */
  private remplissage(table: string): Record<string, unknown> {
    const r: Record<string, unknown> = {};
    for (const t of TABLES.filter((x) => x.id === table)) {
      for (const c of t.colonnes) {
        if (c.formuleCreation === "user.Email") r[c.id] = this.identite.email;
        if (c.formuleCreation === "user.Name") r[c.id] = this.identite.nom;
      }
    }
    return r;
  }

  /** 0.20.2 : lecture ciblée (journal d'une procédure), sans cache : elle n'a de sens qu'en ligne. */
  lireDepuis(table: string, colonne: string, valeur: number, apresId: number): Promise<Ligne[]> {
    if (!enLigne()) return Promise.reject(new Error("Hors ligne."));
    return this.base.lireDepuis(table, colonne, valeur, apresId);
  }

  /**
   * 0.20.2 : écriture immédiate, sans file d'attente. L'édition à plusieurs ne peut pas différer
   * ses envois : une étape mise en file serait calée sur un texte périmé. Hors ligne, l'envoi
   * échoue, et l'éditeur garde les étapes jusqu'au retour du réseau.
   */
  appliquerDirect(actions: Action[]): Promise<{ retValues: unknown[] }> {
    if (!enLigne()) return Promise.reject(new Error("Hors ligne."));
    return this.base.appliquer(actions);
  }

  // ---------------------------------------------------------------- écriture

  /** §DONNEES-APPLIQUER — Une écriture : envoyée tout de suite si possible, sinon mise en file sur le poste. */
  async appliquer(actions: Action[]): Promise<{ retValues: unknown[] }> {
    // Statistiques, journal d'erreurs, connexions : perdus sans dommage hors ligne.
    if (actions.length && actions.every((a) => TABLES_ACCESSOIRES.has(String(a[1])))) {
      if (!enLigne()) return { retValues: [] };
      try {
        return await this.base.appliquer(actions);
      } catch (e) {
        if (erreurReseau(e)) return { retValues: [] };
        throw e;
      }
    }
    // Structure du document (installation) : jamais mise en attente.
    if (actions.some((a) => ["AddTable", "AddColumn", "ModifyColumn", "SetDisplayFormula", "RemoveColumn"].includes(String(a[0])))) {
      const r = await this.base.appliquer(actions);
      if (actions.some((a) => a[0] === "AddTable" && a[1] === "Envois")) this.envoisDisponible = true;
      return r;
    }
    const envoi: Envoi = {
      cle: nouvelleCle(),
      actions: remplacerIds(actions, this.correspondance),
      temporaires: idsTemporaires(actions, () => this.prochain--),
      creeLe: Date.now(),
    };
    // Des modifications attendent déjà, ou pas de réseau : on garde celle-ci derrière elles.
    if (this.file.length || this.enVol.size || !enLigne()) {
      this.mettreEnAttente(envoi);
      return { retValues: envoi.temporaires };
    }
    return this.envoyerDirectement(envoi);
  }

  private marque(envoi: Envoi): Action[] {
    return this.envoisDisponible ? [...envoi.actions, actionMarqueur(envoi.cle, Math.floor(Date.now() / 1000))] : envoi.actions;
  }

  private async envoyerDirectement(envoi: Envoi): Promise<{ retValues: unknown[] }> {
    const promesse = this.base.appliquer(this.marque(envoi)).then(
      (r) => ({ ok: r }),
      (e: unknown) => ({ erreur: e }),
    );
    const premier = await Promise.race([promesse, attendre(DELAI_LENT_MS)]);
    const conclure = (r: { ok: { retValues: unknown[] } } | { erreur: unknown }): { retValues: unknown[] } => {
      if ("ok" in r) return { retValues: r.ok.retValues.slice(0, envoi.actions.length) };
      throw r.erreur;
    };
    if (premier !== "lent") {
      if ("erreur" in premier && erreurReseau(premier.erreur)) {
        this.mettreEnAttente(envoi);
        return { retValues: envoi.temporaires };
      }
      return conclure(premier);
    }
    // Réponse lente. Avec du réseau, on patiente simplement.
    if (enLigne()) return conclure(await promesse);
    // Sans réseau : l'envoi reste « en vol » ; l'affichage n'attend pas.
    this.enVol.set(envoi.cle, envoi);
    this.publier();
    void promesse.then((r) => {
      this.enVol.delete(envoi.cle);
      if ("ok" in r) {
        this.noterCorrespondances(envoi, r.ok.retValues);
      } else if (erreurReseau(r.erreur)) {
        // Jamais parti (ou réponse perdue : la clé le dira) : en tête de file, il précède les suivants.
        this.file.unshift(envoi);
      } else {
        this.rejeter(envoi, r.erreur);
      }
      this.sauvegarder();
      this.publier();
      void this.vider();
    });
    return { retValues: envoi.temporaires };
  }

  private mettreEnAttente(envoi: Envoi) {
    this.file.push(envoi);
    this.sauvegarder();
    this.publier();
  }

  private noterCorrespondances(envoi: Envoi, retValues: unknown[]) {
    envoi.temporaires.forEach((t, i) => {
      if (t !== null && Number(retValues[i]) > 0) this.correspondance.set(t, Number(retValues[i]));
    });
    // Une page ouverte sur un élément créé hors ligne suit son vrai numéro.
    if (typeof location !== "undefined" && /-1\d{9}/.test(location.hash)) {
      const h = remplacerIds(location.hash, this.correspondance);
      // replace() : pas de nouvelle entrée d'historique, et la page suit (événement hashchange).
      if (h !== location.hash) location.replace(h);
    }
  }

  private rejeter(envoi: Envoi, erreur: unknown) {
    const motif = erreur instanceof Error ? erreur.message : String(erreur);
    console.warn("Modification refusée par Grist au moment de l'envoi :", motif, envoi.actions);
    this.etat = { ...this.etat, rejets: [...this.etat.rejets, descriptionEnvoi(envoi)] };
  }

  /** §DONNEES-VIDER — Envoie les modifications gardées, dans l'ordre, sans jamais en doubler une. */
  async vider(): Promise<void> {
    if (this.envoiEnCours || this.enVol.size || !this.file.length || !enLigne()) return;
    this.envoiEnCours = true;
    this.publier();
    let envoyees = 0;
    try {
      const deja = this.envoisDisponible ? new Set((await this.base.lireTable("Envois")).map((l) => String(l.Cle))) : new Set<string>();
      while (this.file.length) {
        const envoi = this.file[0];
        if (deja.has(envoi.cle)) {
          // Déjà enregistrée (la réponse s'était perdue) : on ne la renvoie pas.
          this.file.shift();
          this.sauvegarder();
          continue;
        }
        const actuel: Envoi = { ...envoi, actions: remplacerIds(envoi.actions, this.correspondance) };
        try {
          const r = await this.base.appliquer(this.marque(actuel));
          this.noterCorrespondances(envoi, r.retValues);
          envoyees++;
        } catch (e) {
          if (erreurReseau(e)) break;
          this.rejeter(envoi, e);
        }
        this.file.shift();
        this.sauvegarder();
        this.publier();
      }
    } catch (e) {
      if (!erreurReseau(e)) console.warn("Envoi des modifications en attente interrompu :", e);
    } finally {
      this.envoiEnCours = false;
      if (envoyees) this.etat = { ...this.etat, synchroniseLe: Date.now() };
      this.publier();
      if (envoyees || !this.file.length) for (const r of this.surSynchronisation) r();
    }
  }

  private async nettoyerCles() {
    if (!this.envoisDisponible || !enLigne()) return;
    try {
      const limite = Date.now() / 1000 - DUREE_CLES_S;
      const vieilles = (await this.base.lireTable("Envois")).filter((l) => Number(l.Quand) < limite).map((l) => l.id);
      if (vieilles.length) await this.base.appliquer([["BulkRemoveRecord", "Envois", vieilles.slice(0, 2000)]]);
    } catch {
      // Sans importance : on réessaiera à la prochaine ouverture.
    }
  }

  // ---------------------------------------------------------------- conservation sur le poste

  private sauvegarder() {
    try {
      const s: Sauvegarde = {
        file: this.file,
        // On ne garde que les correspondances encore utiles aux envois en attente.
        correspondance: [...this.correspondance].filter(([t]) => JSON.stringify(this.file).includes(String(t))),
        prochain: this.prochain,
      };
      if (this.file.length) localStorage.setItem(STOCKAGE, JSON.stringify(s));
      else localStorage.removeItem(STOCKAGE);
    } catch {
      // Stockage indisponible : les modifications restent en mémoire tant que la page est ouverte.
    }
  }

  private restaurer() {
    try {
      const brut = localStorage.getItem(STOCKAGE);
      if (!brut) return;
      const s = JSON.parse(brut) as Sauvegarde;
      if (!Array.isArray(s.file)) return;
      this.file = s.file.filter((e) => e && typeof e.cle === "string" && Array.isArray(e.actions));
      this.correspondance = new Map(s.correspondance ?? []);
      this.prochain = Math.min(BASE_TEMPORAIRE, Number(s.prochain) || BASE_TEMPORAIRE, ...this.file.flatMap((e) => e.temporaires.filter(estTemporaire)).map((t) => t - 1));
      this.publier();
    } catch {
      // Sauvegarde illisible : on l'ignore.
    }
  }
}
