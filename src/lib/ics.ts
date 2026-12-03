/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §AGENDA-ICS — Les fichiers .ics de « Ajouter à mon agenda ».
 *
 * Outlook, l'Agenda de l'iPhone, Thunderbird… tous les ouvrent. Il n'y a pas de synchronisation :
 * un fichier est une photographie à un instant donné, et je l'assume, car une synchronisation
 * exigerait un serveur, et l'agenda personnel des gens doit rester le leur. Le format a ses
 * exigences (lignes repliées à 75 octets, caractères échappés) : elles sont respectées ici.
 */
import { Conge, Evenement } from "../donnees/modele";
import { cleConge, JOUR, MOMENTS } from "./conges";

export interface EvenementIcs {
  uid: string;
  titre: string;
  /** Jour Grist (minuit UTC). */
  jour: number;
  jourFin?: number | null;
  /** « 09:30 » : heure de Paris. Vide : journée entière. */
  heureDebut?: string;
  heureFin?: string;
  lieu?: string;
  description?: string;
  /** Lot 13 : lien de visioconférence (propriété URL, rappelé dans la description). */
  visio?: string;
}

const FUSEAU = [
  "BEGIN:VTIMEZONE",
  "TZID:Europe/Paris",
  "BEGIN:DAYLIGHT",
  "TZOFFSETFROM:+0100",
  "TZOFFSETTO:+0200",
  "TZNAME:CEST",
  "DTSTART:19700329T020000",
  "RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU",
  "END:DAYLIGHT",
  "BEGIN:STANDARD",
  "TZOFFSETFROM:+0200",
  "TZOFFSETTO:+0100",
  "TZNAME:CET",
  "DTSTART:19701025T030000",
  "RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU",
  "END:STANDARD",
  "END:VTIMEZONE",
];

/** Texte protégé selon la norme (barre oblique inverse, point-virgule, virgule, retours à la ligne). */
export function echapper(t: string): string {
  return t.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
}

/** Lignes de 75 octets au plus, suite précédée d'une espace (sans couper un caractère). */
export function plier(ligne: string): string {
  const octets = new TextEncoder();
  if (octets.encode(ligne).length <= 75) return ligne;
  const morceaux: string[] = [];
  let courant = "";
  for (const c of ligne) {
    const limite = morceaux.length ? 74 : 75;
    if (octets.encode(courant + c).length > limite) {
      morceaux.push(courant);
      courant = c;
    } else courant += c;
  }
  morceaux.push(courant);
  return morceaux.join("\r\n ");
}

const date = (j: number) => new Date(j * 1000).toISOString().slice(0, 10).replace(/-/g, "");
const heure = (h: string) => `${h.replace(":", "")}00`;
const valide = (h?: string) => Boolean(h && /^([01]\d|2[0-3]):[0-5]\d$/.test(h));

function horodatageUtc(ms: number): string {
  return new Date(ms).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

export function calendrierIcs(evenements: EvenementIcs[], nom: string, maintenantMs = Date.now()): string {
  const lignes = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//DSDEN 28//Pilotage DPM//FR", "CALSCALE:GREGORIAN", "METHOD:PUBLISH", `X-WR-CALNAME:${echapper(nom)}`, ...FUSEAU];
  for (const e of evenements) {
    lignes.push("BEGIN:VEVENT", `UID:${e.uid}`, `DTSTAMP:${horodatageUtc(maintenantMs)}`);
    const dernier = e.jourFin && e.jourFin > e.jour ? e.jourFin : e.jour;
    if (valide(e.heureDebut)) {
      const fin = valide(e.heureFin) && (dernier > e.jour || e.heureFin! > e.heureDebut!) ? e.heureFin! : `${String(Math.min(23, Number(e.heureDebut!.slice(0, 2)) + 1)).padStart(2, "0")}:${e.heureDebut!.slice(3)}`;
      lignes.push(`DTSTART;TZID=Europe/Paris:${date(e.jour)}T${heure(e.heureDebut!)}`, `DTEND;TZID=Europe/Paris:${date(dernier)}T${heure(fin)}`);
    } else {
      lignes.push(`DTSTART;VALUE=DATE:${date(e.jour)}`, `DTEND;VALUE=DATE:${date(dernier + JOUR)}`, "TRANSP:TRANSPARENT");
    }
    lignes.push(`SUMMARY:${echapper(e.titre)}`);
    const lieu = e.lieu || (e.visio ? "Visioconférence" : "");
    if (lieu) lignes.push(`LOCATION:${echapper(lieu)}`);
    const description = [e.visio ? `Rejoindre la visio : ${e.visio}` : "", e.description ?? ""].filter(Boolean).join("\n\n");
    if (description) lignes.push(`DESCRIPTION:${echapper(description)}`);
    if (e.visio) lignes.push(`URL:${e.visio}`);
    lignes.push("END:VEVENT");
  }
  lignes.push("END:VCALENDAR");
  return lignes.map(plier).join("\r\n") + "\r\n";
}

export function evenementVersIcs(e: Evenement): EvenementIcs {
  return { uid: `evenement-${e.id}@pilotage-dpm`, titre: e.titre, jour: e.jour, jourFin: e.jourFin, heureDebut: e.heureDebut, heureFin: e.heureFin, lieu: e.lieu, description: e.description, visio: e.lienVisio || undefined };
}

/**
 * Congés d'une personne regroupés en blocs de jours consécutifs (journées entières), les
 * demi-journées isolées à part (« Congé (matin) »). Les week-ends ne coupent pas un bloc.
 */
export function congesVersIcs(agent: number, conges: Conge[]): EvenementIcs[] {
  const poses = new Set(conges.filter((c) => c.agent === agent).map((c) => cleConge(c.agent, c.jour, c.moment)));
  const jours = [...new Set(conges.filter((c) => c.agent === agent).map((c) => c.jour))].sort((a, b) => a - b);
  const entier = (j: number) => MOMENTS.every((m) => poses.has(cleConge(agent, j, m)));
  const resultat: EvenementIcs[] = [];
  let bloc: number[] = [];
  const fermer = () => {
    if (bloc.length) resultat.push({ uid: `conge-${agent}-${date(bloc[0])}@pilotage-dpm`, titre: "Congé", jour: bloc[0], jourFin: bloc[bloc.length - 1] });
    bloc = [];
  };
  for (const j of jours) {
    if (!entier(j)) {
      fermer();
      const moment = poses.has(cleConge(agent, j, "Matin")) ? "matin" : "après-midi";
      resultat.push({ uid: `conge-${agent}-${date(j)}-${moment}@pilotage-dpm`, titre: `Congé (${moment})`, jour: j });
      continue;
    }
    const precedent = bloc[bloc.length - 1];
    // Un week-end entre deux journées de congé ne coupe pas le bloc.
    const ecart = precedent ? Math.round((j - precedent) / JOUR) : 0;
    const enchaine = precedent !== undefined && (ecart === 1 || (ecart === 3 && new Date(precedent * 1000).getUTCDay() === 5));
    if (!enchaine) fermer();
    bloc.push(j);
  }
  fermer();
  return resultat;
}

/** Nom de fichier sans caractères gênants. */
export function nomFichier(titre: string): string {
  return (
    titre
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^A-Za-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 60) || "agenda"
  );
}
