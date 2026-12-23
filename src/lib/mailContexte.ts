/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §MAIL-CONTEXTE — Version 0.103.0 : ce que l'outil comprend d'un courriel. C'est la plus-value sur un logiciel
 * de messagerie ordinaire : l'école ou le collègue qui écrit, le dossier dont on parle, le rendez-vous proposé.
 *
 * Tout ce qui est trouvé est une proposition, avec sa raison (« [EILE] dans l'objet ») ; rien ne se range ni ne
 * s'inscrit sans un clic de l'agent. Logique pure, testée dans lot103.test.ts.
 */
import type { Dossier, Etiquette } from "../donnees/modele";
import type { Agent } from "./agents";
import { Fiche, normaliser } from "./annuaire";
import { echeancesDuTexte } from "./extraction";
import { cleConversation, objetNu, Personne } from "./mail";

/** Les liens appris de l'agent : une balise (« eile ») ou une conversation, vers un dossier. Gardés sur le poste. */
export interface LiensAppris {
  balises: Record<string, number>;
  conversations: Record<string, number>;
}
export const SANS_LIENS: LiensAppris = { balises: {}, conversations: {} };

export interface DossierReconnu {
  dossier: Dossier;
  raison: string;
  /** Sûr : dit par l'agent, ou une balise ; sinon, une simple ressemblance. */
  sur: boolean;
}

/** Des balises que les serveurs et les listes ajoutent, et qui ne parlent d'aucun dossier. */
const BALISES_NEUTRES = new Set(["externe", "external", "ext", "spam", "urgent", "important", "info", "rappel", "test", "liste", "interne"]);
/** Des sigles du service : présents partout, ils ne désignent pas un dossier. */
const SIGLES_NEUTRES = new Set(["DPM", "DSDEN", "DASEN", "IEN", "AESH", "RAS", "PDF", "TER", "EPLE", "URGENT", "INFO", "RAPPEL", "FYI"]);

/** Les balises de l'objet : « [EILE] Emploi du temps » → « EILE ». */
export const balisesDe = (objet: string): string[] =>
  [...new Set([...objet.matchAll(/\[([^[\]]{2,40})\]/g)].map((m) => m[1].trim()))].filter((b) => b && !BALISES_NEUTRES.has(normaliser(b)) && !/^\d+$/.test(b));

/** « OLP », « EILE », « CTSD28 » : les mots tout en capitales. */
const siglesDe = (s: string): Set<string> => new Set([...s.matchAll(/(?<![\p{L}\p{N}])\p{Lu}[\p{Lu}\d]{2,}(?![\p{L}\p{N}])/gu)].map((m) => m[0]).filter((x) => !SIGLES_NEUTRES.has(x)));

/**
 * §MAIL-CONTEXTE-DOSSIERS — De quel dossier parle ce courriel ? Du plus sûr au moins sûr :
 *   1. l'agent a déjà relié cette conversation, ou cette balise, à un dossier ;
 *   2. la balise de l'objet est un mot du titre du dossier, ou l'une de ses étiquettes ;
 *   3. le titre entier du dossier est dans l'objet ;
 *   4. un sigle du titre est dans l'objet, en capitales.
 * Trois au plus. Les dossiers clos ne sont proposés que si l'agent les a lui-même reliés.
 */
export function dossiersDuCourriel(objet: string, dossiers: Dossier[], etiquettes: Etiquette[], appris: LiensAppris, clos: (d: Dossier) => boolean): DossierReconnu[] {
  const trouves = new Map<number, DossierReconnu>();
  const ajouter = (dossier: Dossier | undefined, raison: string, sur: boolean) => {
    if (dossier && !trouves.has(dossier.id)) trouves.set(dossier.id, { dossier, raison, sur });
  };
  const parId = (id: number | undefined) => (id ? dossiers.find((d) => d.id === id) : undefined);
  const balises = balisesDe(objet);
  const cle = cleConversation(objet);
  if (cle) ajouter(parId(appris.conversations[cle]), "vous y avez relié cette conversation", true);
  for (const b of balises) ajouter(parId(appris.balises[normaliser(b)]), `[${b}], comme vous l'avez indiqué`, true);

  const ouverts = dossiers.filter((d) => !clos(d));
  const nus = ` ${normaliser(objetNu(objet))} `;
  const noms = new Map(etiquettes.map((e) => [e.id, normaliser(e.nom)]));
  for (const b of balises) {
    const n = normaliser(b);
    for (const d of ouverts) if (` ${normaliser(d.titre)} `.includes(` ${n} `) || d.etiquettes.some((e) => noms.get(e) === n)) ajouter(d, `[${b}] dans l'objet`, true);
  }
  for (const d of ouverts) {
    const t = normaliser(d.titre);
    if (t.length >= 6 && nus.includes(` ${t} `)) ajouter(d, "son titre est dans l'objet", true);
  }
  const sigles = siglesDe(objet);
  if (sigles.size) for (const d of ouverts) for (const s of siglesDe(d.titre)) if (sigles.has(s)) ajouter(d, `« ${s} » dans l'objet`, false);
  return [...trouves.values()].slice(0, 3);
}

export type Expediteur = { type: "agent"; agent: Agent } | { type: "fiche"; fiche: Fiche; raison: string } | { type: "inconnu"; exterieur: boolean };

/** Une administration (académie, ministère, préfecture…) ou une adresse extérieure ? */
export const adresseExterieure = (adresse: string) => !/@(?:[a-z0-9-]+\.)*(?:ac-[a-z-]+\.fr|gouv\.fr|education\.fr|eurelien\.fr)$/i.test(adresse.trim());

/** Les index de l'annuaire, calculés une fois : par adresse de courriel et par UAI. */
export interface IndexFiches {
  parCourriel: Map<string, Fiche>;
  parUai: Map<string, Fiche>;
}
export function indexerFiches(fiches: Fiche[]): IndexFiches {
  const i: IndexFiches = { parCourriel: new Map(), parUai: new Map() };
  for (const f of fiches) {
    if (f.uai) i.parUai.set(f.uai.toUpperCase(), f);
    const c = f.courriel.trim().toLowerCase();
    if (c && !i.parCourriel.has(c)) i.parCourriel.set(c, f);
  }
  return i;
}

/** §MAIL-CONTEXTE-QUI — Qui écrit : un collègue, une école (« ce.0280001a@ » porte son UAI), une mairie, ou un inconnu. */
export function expediteurDe(p: Personne | undefined, agents: Agent[], index: IndexFiches): Expediteur {
  const adresse = p?.adresse.trim().toLowerCase() ?? "";
  if (!adresse) return { type: "inconnu", exterieur: false };
  const agent = agents.find((a) => a.email.trim().toLowerCase() === adresse);
  if (agent) return { type: "agent", agent };
  const uai = /(?:^|[.\-_])(\d{7}[a-z])@/.exec(adresse)?.[1]?.toUpperCase();
  const parUai = uai ? index.parUai.get(uai) : undefined;
  if (parUai) return { type: "fiche", fiche: parUai, raison: `UAI ${uai}` };
  const fiche = index.parCourriel.get(adresse);
  if (fiche) return { type: "fiche", fiche, raison: "son adresse est dans l'annuaire" };
  return { type: "inconnu", exterieur: adresseExterieure(adresse) };
}

export interface RendezVous {
  /** « 2027-01-14 ». */
  jour: string;
  debut: string;
  fin: string;
  lieu: string;
  visio: string;
  titre: string;
  /** La phrase d'où il vient, pour vérifier d'un coup d'œil. */
  extrait: string;
}

const HEURE = /(?<![\d/.,-])([01]?\d|2[0-3])\s*(?:h|heures?|:)\s*([0-5]\d)?(?!\d|\s*(?:de |d')?(?:cours|enseignement|travail|semaine|par)\b)/giu;
const MOTS_RDV = /rendez[- ]vous|\brdv\b|réunion|reunion|visio|convocation|convoqu|invit|entretien|audience|comité|\bctsd\b|\bcden\b|\bcsa\b|atelier|formation|séance|rencontre/i;
const LIEN_VISIO = /https?:\/\/[^\s<>"')]*(?:visio|webinaire|teams\.microsoft|teams\.live|meet\.|zoom\.|webex|bbb|classe-virtuelle|renater)[^\s<>"')]*/i;
const heure = (h: string, m?: string) => `${h.padStart(2, "0")}:${m ?? "00"}`;

function lieuDe(texte: string): string {
  const net = (s: string) => s.replace(/\s+/g, " ").replace(/[\s.,;:]+$/, "").trim().slice(0, 80);
  const etiquete = /(?:^|\n)\s*(?:lieu|où|adresse)\s*:\s*([^\n]{3,100})/i.exec(texte);
  if (etiquete) return net(etiquete[1]);
  const salle = /(?<!\p{L})(salle(?:s)?(?: de réunion)? (?!des? )[^\n,.;()]{1,40}|salle des [^\n,.;()]{3,30}|amphithéâtre[^\n,.;()]{0,40})/iu.exec(texte);
  if (salle) return net(salle[1]).replace(/^./, (c) => c.toUpperCase());
  const lieu = /\b(?:dans les locaux de|au siège de|à la|à l'|à l’|au) ((?:mairie|DSDEN|école|collège|lycée|rectorat|préfecture|inspection)[^\n,.;()]{0,50})/i.exec(texte);
  return lieu ? net(lieu[1]).replace(/^./, (c) => c.toUpperCase()) : "";
}

/**
 * §MAIL-CONTEXTE-RDV — Les rendez-vous d'un courriel : une date et une heure proches l'une de l'autre, dans un
 * message qui parle de réunion, de visio ou d'un lieu. Une date sans heure reste une échéance (« avant le 15 »).
 * Les dates passées à la réception du courriel ne sont pas proposées.
 */
export function rendezVousDuCourriel(objet: string, texte: string, recu: Date): RendezVous[] {
  const visio = LIEN_VISIO.exec(texte)?.[0] ?? "";
  const lieu = lieuDe(texte);
  if (!MOTS_RDV.test(`${objet}\n${texte}`) && !visio && !lieu) return [];
  const lignes = [objetNu(objet), ...texte.split("\n")].map((l) => l.replace(/https?:\/\/\S+/g, " ").trim())
    // Ce qui est cité, et la ligne qui l'annonce (« Le mardi 5 à 10:00, Léa a écrit : »), n'est pas une proposition.
    .filter((l) => !/^>|\ba écrit\s*:$/.test(l));
  const veille = new Date(recu.getTime() - 86400000);
  const sortie: RendezVous[] = [];
  const vus = new Set<string>();
  // Un mot par phrase : « Réunion le 14 janvier à 9 h. Réponse avant le 10. » a deux dates, une seule heure.
  const phrases = lignes.flatMap((l) => l.split(/(?<=[.!?])\s+(?=\p{Lu})/u));
  phrases.forEach((phrase, i) => {
    const dates = echeancesDuTexte(phrase, recu);
    if (!dates.length) return;
    let ou = phrase;
    let heures = [...phrase.matchAll(HEURE)];
    // « Date : 14 janvier » puis « Heure : 9 h » : l'heure peut être à la ligne suivante.
    if (!heures.length) {
      const suite = phrases.slice(i + 1).find((x) => x.trim()) ?? "";
      if (/^(?:à|heure|horaire|de|\d)/i.test(suite) && !echeancesDuTexte(suite, recu).length) {
        ou = `${phrase} ${suite}`;
        heures = [...suite.matchAll(HEURE)];
      }
    }
    if (!heures.length) return;
    const jour = dates[0].date;
    if (new Date(`${jour}T23:59:59`) < veille || vus.has(jour)) return;
    vus.add(jour);
    const debut = heure(heures[0][1], heures[0][2]);
    const fin = heures[1] ? heure(heures[1][1], heures[1][2]) : "";
    sortie.push({ jour, debut, fin: fin > debut ? fin : "", lieu, visio, titre: objetNu(objet).replace(/^(\[[^\]]*\]\s*)+/, "") || "Rendez-vous", extrait: ou.replace(/\s+/g, " ").trim().slice(0, 180) });
  });
  return sortie.slice(0, 3);
}

/** Une heure plus tard, pour un rendez-vous dont la fin n'est pas dite. */
export const uneHeureApres = (h: string) => {
  const [a, b] = h.split(":").map(Number);
  return a >= 23 ? "23:59" : heure(String(a + 1), String(b).padStart(2, "0"));
};

/** L'« extrait » d'un rendez-vous lu dans une invitation : il n'y a pas de phrase à citer. */
export const INVITATION = "invitation jointe au courriel";

/**
 * §MAIL-CONTEXTE-ICS — Une invitation jointe (« invite.ics », envoyée par Outlook ou Thunderbird) : la source la
 * plus sûre d'un rendez-vous. Je ne lis que le premier événement ; les heures en temps universel sont remises à
 * l'heure du poste.
 */
export function lireInvitation(ics: string): RendezVous | null {
  const lignes = ics.replace(/\r?\n[ \t]/g, "").split(/\r?\n/);
  const debutVevent = lignes.findIndex((l) => /^BEGIN:VEVENT/i.test(l));
  if (debutVevent < 0) return null;
  const v = (nom: string) => {
    for (const l of lignes.slice(debutVevent)) {
      if (/^END:VEVENT/i.test(l)) break;
      const m = new RegExp(`^${nom}(?:;[^:]*)?:(.*)$`, "i").exec(l);
      if (m) return m[1].replace(/\\n/gi, "\n").replace(/\\([,;\\])/g, "$1").trim();
    }
    return "";
  };
  const date = (s: string) => {
    const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})\d{2}(Z)?)?/.exec(s);
    if (!m) return null;
    if (!m[4]) return { jour: `${m[1]}-${m[2]}-${m[3]}`, heure: "" };
    if (!m[6]) return { jour: `${m[1]}-${m[2]}-${m[3]}`, heure: `${m[4]}:${m[5]}` };
    const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]));
    const deux = (n: number) => String(n).padStart(2, "0");
    return { jour: `${d.getFullYear()}-${deux(d.getMonth() + 1)}-${deux(d.getDate())}`, heure: `${deux(d.getHours())}:${deux(d.getMinutes())}` };
  };
  const debut = date(v("DTSTART"));
  if (!debut) return null;
  const fin = date(v("DTEND"));
  const lieu = v("LOCATION");
  const visio = LIEN_VISIO.exec(`${lieu}\n${v("DESCRIPTION")}\n${v("URL")}`)?.[0] ?? "";
  return { jour: debut.jour, debut: debut.heure, fin: fin?.jour === debut.jour ? fin.heure : "", lieu: /^https?:/.test(lieu) ? "" : lieu, visio, titre: v("SUMMARY") || "Rendez-vous", extrait: INVITATION };
}
