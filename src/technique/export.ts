/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §EXPORT-EXCEL — L'export Excel des données de la division (lot 9).
 *
 * Un onglet par sujet, en clair : les personnes par leur nom, les dates au format français. Les
 * étiquettes personnelles et les réglages ne sont jamais exportés : ce qui est personnel le reste,
 * même dans un fichier. Le classeur est fabriqué dans le navigateur (§EXPORT-XLSX).
 */
import { Lien, PieceJointe } from "../donnees/modele";
import { Conge, Dossier, EntreeHistorique, Etiquette, Evenement, Jalon, Message, Situation, Tache } from "../donnees/modele";
import { Agent, nomAgent, trouverAgent } from "../lib/agents";
import { debutAnneeScolaire, libelleAnneeScolaire } from "../lib/indicateurs";
import { jourIso } from "../lib/moments";
import { Cellule, Feuille } from "./xlsx";
import { nomOutil } from "../lib/marque";

export interface DonneesExport {
  agents: Agent[];
  dossiers: Dossier[];
  taches: Tache[];
  jalons: Jalon[];
  situations: Situation[];
  messages: Message[];
  etiquettes: Etiquette[];
  historique: EntreeHistorique[];
  /** Lot 11 (facultatifs pour les appels plus anciens). */
  conges?: Conge[];
  evenements?: Evenement[];
  /** Lot 12. */
  liens?: Lien[];
  piecesJointes?: PieceJointe[];
}

const d = (s: number | null): Cellule => (s === null ? "" : { date: s });
const dh = (s: number | null): Cellule => (s ? { dateHeure: s } : "");

/**
 * Dossiers concernés par une année scolaire : créés pendant l'année, ou encore ouverts à son
 * début, ou dont l'échéance tombe dans l'année. Sans année : tous.
 */
export function dossiersDeLAnnee(dossiers: Dossier[], annee?: string): Dossier[] {
  if (!annee) return dossiers;
  const debut = Date.UTC(Number(annee.slice(0, 4)), 8, 1) / 1000;
  const fin = Date.UTC(Number(annee.slice(0, 4)) + 1, 8, 1) / 1000;
  return dossiers.filter((x) => {
    const cree = x.creeLe ?? 0;
    const dansAnnee = (t: number | null) => t !== null && t >= debut && t < fin;
    return dansAnnee(x.creeLe) || dansAnnee(x.echeance) || (cree < fin && (x.echeance === null || x.echeance >= debut) && x.avancement !== "Terminé");
  });
}

function dansLAnnee(jour: number, annee: string): boolean {
  const debut = Date.UTC(Number(annee.slice(0, 4)), 8, 1) / 1000;
  return jour >= debut && jour < Date.UTC(Number(annee.slice(0, 4)) + 1, 8, 1) / 1000;
}

/** Années scolaires présentes dans les données, la plus récente d'abord. */
export function anneesConnues(dossiers: Dossier[], jour: number): string[] {
  const a = new Set<string>([libelleAnneeScolaire(jour)]);
  for (const x of dossiers) for (const t of [x.creeLe, x.echeance]) if (t) a.add(libelleAnneeScolaire(t));
  return [...a].sort().reverse();
}

/** §EXPORT-FEUILLES — Les onglets du classeur, un par sujet. Pour exporter une nouvelle table, c'est ici. */
export function feuillesExport(x: DonneesExport, annee?: string): Feuille[] {
  const nom = (id: number) => nomAgent(x.agents.find((a) => a.id === id));
  const noms = (ids: number[]) => ids.map(nom).filter(Boolean).join(", ");
  const dossiers = dossiersDeLAnnee(x.dossiers, annee);
  const ids = new Set(dossiers.map((y) => y.id));
  const titre = (id: number) => x.dossiers.find((y) => y.id === id)?.titre ?? "";
  const publiques = new Map(x.etiquettes.filter((e) => e.type !== "Personnelle").map((e) => [e.id, e]));
  const taches = x.taches.filter((t) => ids.has(t.dossier));
  const idsTaches = new Set(taches.map((t) => t.id));
  const parEmail = (e: string) => nomAgent(trouverAgent(x.agents, e)) || e;
  const historique = x.historique.filter((h) => ids.has(h.dossier) || (h.table === "Dossiers" && ids.has(h.ligne)) || (h.table === "Taches" && idsTaches.has(h.ligne)));
  return [
    {
      nom: "Dossiers",
      colonnes: ["N°", "Titre", "Type", "Bureau pilote", "Responsable", "En appui", "Échéance", "Avancement", "Météo", "Étiquettes", "Créé le", "Créé par", "Description", "Archivé"],
      lignes: dossiers.map((y) => [
        y.id, y.titre, y.type, y.bureauPilote, nom(y.responsable), noms(y.contributeurs), d(y.echeance), y.avancement, y.meteo,
        y.etiquettes.map((e) => publiques.get(e)?.nom).filter(Boolean).join(", "), dh(y.creeLe), parEmail(y.creePar), y.description, y.archive,
      ]),
    },
    {
      nom: "Tâches",
      colonnes: ["N°", "Dossier", "Titre", "Responsable", "En appui", "Échéance", "Avancement", "Créée le"],
      lignes: taches.map((t) => [t.id, titre(t.dossier), t.titre, nom(t.responsable), noms(t.contributeurs), d(t.echeance), t.avancement, dh(t.creeLe)]),
    },
    {
      nom: "Jalons",
      colonnes: ["N°", "Dossier", "Titre", "Date", "Note"],
      lignes: x.jalons.filter((j) => ids.has(j.dossier)).map((j) => [j.id, titre(j.dossier), j.titre, d(j.date), j.note]),
    },
    {
      nom: "Situations",
      colonnes: ["N°", "Dossier", "Tâche", "Situation", "Auprès de", "Demande", "Début", "Fin", "Durée (jours)", "Ajoutée par", "Terminée par"],
      lignes: x.situations.filter((s) => ids.has(s.dossier)).map((s) => [
        s.id, titre(s.dossier), x.taches.find((t) => t.id === s.tache)?.titre ?? "", s.type, s.aupresAgent ? nom(s.aupresAgent) : s.aupresExterne, s.demande,
        dh(s.debut), dh(s.fin), s.fin ? Math.round(((s.fin - s.debut) / 86400) * 10) / 10 : "", parEmail(s.creePar), s.cloturePar ? parEmail(s.cloturePar) : "",
      ]),
    },
    {
      nom: "Discussions",
      colonnes: ["Dossier", "Fil", "Auteur", "Quand", "Message"],
      lignes: x.messages.filter((m) => ids.has(m.dossier)).sort((a, b) => a.quand - b.quand).map((m) => [titre(m.dossier), m.fil, parEmail(m.auteur), dh(m.quand), m.texte]),
    },
    {
      nom: "Journal",
      colonnes: ["Quand", "Par", "Dossier", "Élément", "Champ", "Avant", "Après"],
      lignes: historique.sort((a, b) => (a.quand ?? 0) - (b.quand ?? 0)).map((h) => [dh(h.quand), parEmail(h.par), titre(h.dossier || (h.table === "Dossiers" ? h.ligne : 0)), `${h.table} ${h.ligne}`, h.champ, h.avant, h.apres]),
    },
    {
      nom: "Étiquettes",
      colonnes: ["Nom", "Type", "Portée", "Couleur"],
      lignes: [...publiques.values()].map((e) => [e.nom, e.type, e.portee, e.couleur]),
    },
    {
      nom: "Documents",
      colonnes: ["Dossier", "Type", "Titre ou nom", "Adresse", "Taille (octets)", "Ajouté par", "Ajouté le"],
      lignes: [
        ...(x.liens ?? []).filter((l) => ids.has(l.dossier)).map((l) => [titre(l.dossier), "Lien", l.titre, l.adresse, "", parEmail(l.creePar), dh(l.creeLe)]),
        ...(x.piecesJointes ?? []).filter((p) => ids.has(p.dossier)).map((p) => [titre(p.dossier), "Pièce jointe", p.nom, "", p.taille, parEmail(p.ajoutePar), dh(p.ajouteLe)]),
      ],
    },
    {
      // Les congés : une ligne par demi-journée (sans les indisponibilités, qui restent privées).
      nom: "Congés",
      colonnes: ["Agent", "Jour", "Moment"],
      lignes: (x.conges ?? []).filter((c) => !annee || dansLAnnee(c.jour, annee)).sort((a, b) => a.jour - b.jour || a.agent - b.agent).map((c) => [nom(c.agent), d(c.jour), c.moment]),
    },
    {
      nom: "Événements",
      colonnes: ["Titre", "Jour", "Dernier jour", "Début", "Fin", "Lieu", "Visio", "Pour", "Dossier", "Précisions"],
      lignes: (x.evenements ?? [])
        .filter((e) => !annee || dansLAnnee(e.jour, annee))
        .sort((a, b) => a.jour - b.jour)
        .map((e) => [e.titre, d(e.jour), d(e.jourFin), e.heureDebut, e.heureFin, e.lieu, e.lienVisio ?? "", e.participants.length ? noms(e.participants) : e.bureau || "Division", titre(e.dossier), e.description]),
    },
    {
      nom: "Équipe",
      colonnes: ["Prénom", "Nom", "Rôle", "Bureaux", "Active"],
      lignes: x.agents.map((a) => [a.prenom, a.nom, a.role, a.bureaux.join(", "), a.actif]),
    },
  ];
}

export function nomFichierExport(annee?: string): string {
  const jour = jourIso(new Date());
  return `${nomOutil()} - ${annee ? `année ${annee}` : "toutes les données"} - ${jour}.xlsx`;
}

export { debutAnneeScolaire };
