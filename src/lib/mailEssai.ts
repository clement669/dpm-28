/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §MAIL-ESSAI — Version 0.102.0 : l'essai de connexion de la boîte mail (logiciel pour Windows).
 *
 * Le programme fait l'essai, en lecture seule (§POSTE-BOITE-MAIL), et rend des faits bruts. Ici, je les
 * traduis : une phrase par étape pour l'agent, les messages lisibles, et un rapport à copier qui ne contient
 * ni identifiant, ni adresse de courriel, ni objet. Logique pure, testée dans lot102.test.ts.
 */
import { lireCourriel, nomExpediteur } from "./courrielLu";
import type { Lecture } from "./poste";

export interface CompteMail {
  hote: string;
  port: number;
  identifiant: string;
  /** Le mot de passe est-il dans le coffre ? Il n'en revient jamais. */
  mot_de_passe: boolean;
  envoi_hote: string;
  envoi_port: number;
}

export interface TentativeMail {
  voie: "direct" | "proxy";
  par: string;
  echec: "" | "connexion" | "certificat";
  erreur: string;
  duree_ms: number;
}

export interface EssaiMail {
  tentatives: TentativeMail[];
  arret: "" | "reseau" | "accueil" | "identification" | "lecture";
  refuse: boolean;
  erreur: string;
  lecture: {
    capacites: string[];
    dossiers: { nom: string; separateur: string }[];
    total: number;
    messages: { uid: number; lu: boolean; entetes: string }[];
    quota: [number, number] | null;
    inchange: boolean;
  } | null;
  envoi: { tentatives: TentativeMail[]; repond: boolean; capacites: string[]; erreur: string } | null;
  duree_ms: number;
}

/** Le serveur entrant de l'académie, proposé d'office. */
export const SERVEUR_ENTRANT = "imaps.ac-orleans-tours.fr";

export interface EtapeMail {
  titre: string;
  lecture: Lecture;
}

const nombre = (n: number, mot: string) => `${n.toLocaleString("fr-FR")} ${mot}${n > 1 ? "s" : ""}`;
const chemin = (t: TentativeMail) => (t.voie === "direct" ? "en direct" : `par le proxy ${t.par}`);
const detailTentatives = (l: TentativeMail[]) =>
  l.map((t) => `${chemin(t)} : ${t.echec ? `échec (${t.echec}), ${t.erreur}` : "réussi"}, ${t.duree_ms} ms`).join("\n");

function etapeReseau(titre: string, tentatives: TentativeMail[]): EtapeMail {
  const bonne = tentatives.find((t) => !t.echec);
  const detail = detailTentatives(tentatives);
  if (bonne) return { titre, lecture: { niveau: "ok", texte: `Serveur atteint ${chemin(bonne)}.`, detail } };
  if (tentatives.some((t) => t.echec === "certificat"))
    return { titre, lecture: { niveau: "ko", texte: "Le serveur répond, mais la connexion chiffrée n'a pas pu s'établir (certificat ou antivirus). Votre mot de passe n'a pas été envoyé.", detail } };
  return { titre, lecture: { niveau: "ko", texte: "Le serveur ne répond pas : le réseau ou le proxy bloque ce passage, ou son nom est inexact. Votre mot de passe n'a pas été envoyé.", detail } };
}

/** §MAIL-ESSAI-ETAPES — Ce que l'agent lit, étape par étape ; celles que l'essai n'a pas atteintes n'y sont pas. */
export function etapesEssai(e: EssaiMail): EtapeMail[] {
  const r: EtapeMail[] = [etapeReseau("Réseau", e.tentatives)];
  if (e.arret === "accueil") r.push({ titre: "Accueil du serveur", lecture: { niveau: "ko", texte: "La connexion est ouverte, mais ce serveur ne parle pas comme un serveur de courriel IMAP.", detail: e.erreur } });
  if (e.arret === "identification")
    r.push({
      titre: "Identification",
      lecture: e.refuse
        ? { niveau: "ko", texte: "Le serveur refuse l'identifiant ou le mot de passe. Je n'ai essayé qu'une fois et j'ai effacé le mot de passe : retapez-le avant un nouvel essai.", detail: e.erreur }
        : { niveau: "ko", texte: "L'identification n'a pas abouti, sans que le serveur ait refusé le mot de passe. Attendez un peu avant de recommencer.", detail: e.erreur },
    });
  const l = e.lecture;
  if (l || e.arret === "lecture") r.push({ titre: "Identification", lecture: { niveau: "ok", texte: "Le serveur vous reconnaît." } });
  if (e.arret === "lecture") r.push({ titre: "Lecture", lecture: { niveau: "ko", texte: "Vous êtes reconnu, mais la lecture des messages n'a pas abouti.", detail: e.erreur } });
  if (l) {
    r.push({ titre: "Lecture", lecture: { niveau: "ok", texte: `${nombre(l.total, "message")} dans la boîte de réception, ${nombre(l.dossiers.length, "dossier")}.`, detail: `Ce que le serveur sait faire : ${l.capacites.join(", ")}` } });
    r.push({
      titre: "Rien n'a changé",
      lecture: l.inchange
        ? { niveau: "ok", texte: "Relus après l'essai, les messages sont dans le même état : les non lus le sont toujours." }
        : { niveau: "attention", texte: "L'état d'un message a changé pendant l'essai, sans doute depuis un autre appareil : l'essai, lui, ne peut rien modifier." },
    });
  }
  if (e.envoi) {
    const etape = etapeReseau("Serveur d'envoi", e.envoi.tentatives);
    if (e.envoi.repond) etape.lecture = { niveau: "ok", texte: `${etape.lecture.texte} Rien n'a été envoyé.`, detail: `${etape.lecture.detail}\n${e.envoi.capacites.join(", ")}` };
    else if (etape.lecture.niveau === "ok") etape.lecture = { niveau: "ko", texte: "La connexion s'ouvre, mais le serveur d'envoi ne répond pas comme attendu : vérifiez le port.", detail: `${etape.lecture.detail}\n${e.envoi.erreur}` };
    else etape.lecture.texte = etape.lecture.texte.replace(" Votre mot de passe n'a pas été envoyé.", "");
    r.push(etape);
  }
  return r;
}

export interface MessageMail {
  uid: number;
  lu: boolean;
  de: string;
  objet: string;
  date: Date | null;
}

/** Les messages, en-têtes décodés (§COURRIEL-LU) : un caractère reçu vaut un octet. */
export function messagesEssai(e: EssaiMail): MessageMail[] {
  return (e.lecture?.messages ?? []).map((m) => {
    const c = lireCourriel(Uint8Array.from(m.entetes, (x) => x.charCodeAt(0) & 0xff));
    return { uid: m.uid, lu: m.lu, de: nomExpediteur(c.de) || "(expéditeur inconnu)", objet: c.objet || "(sans objet)", date: c.date };
  });
}

/** Un nom de dossier IMAP (« Envoy&AOk-s ») en clair (« Envoyés ») : c'est l'UTF-7 modifié (RFC 3501, 5.1.3). */
export function nomDossierImap(nom: string): string {
  return nom.replace(/&([^-]*)-/g, (tout, code: string) => {
    if (!code) return "&";
    try {
      const o = atob(code.replace(/,/g, "/"));
      let s = "";
      for (let i = 0; i + 1 < o.length; i += 2) s += String.fromCharCode((o.charCodeAt(i) << 8) | o.charCodeAt(i + 1));
      return s;
    } catch {
      return tout;
    }
  });
}

/** Le chemin lisible d'un dossier : « Archives › 2026 ». */
export function cheminDossier(d: { nom: string; separateur: string }): string {
  const parties = d.separateur ? d.nom.split(d.separateur) : [d.nom];
  return parties.map((p) => (p.toUpperCase() === "INBOX" ? "Boîte de réception" : nomDossierImap(p))).join(" › ");
}

/**
 * §MAIL-ESSAI-RAPPORT — Le texte à copier pour rendre compte de l'essai. Ni messages, ni noms de dossiers ;
 * et si une erreur du serveur cite l'identifiant ou une adresse de courriel, je les masque.
 */
export function rapportEssai(e: EssaiMail, compte: CompteMail, version: string): string {
  const l = e.lecture;
  const lignes = [
    `Essai de la boîte mail, logiciel ${version}, ${(e.duree_ms / 1000).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} s`,
    `Serveur entrant : ${compte.hote}:${compte.port}`,
    ...(compte.envoi_hote ? [`Serveur d'envoi : ${compte.envoi_hote}:${compte.envoi_port}`] : []),
    ...etapesEssai(e).flatMap((x) => [`[${x.lecture.niveau}] ${x.titre} : ${x.lecture.texte}`, ...(x.lecture.detail ? [x.lecture.detail.replace(/^/gm, "    ")] : [])]),
    ...(l?.quota ? [`Quota : ${Math.round(l.quota[0] / 1024)} Mo sur ${Math.round(l.quota[1] / 1024)} Mo`] : []),
  ];
  let texte = lignes.join("\n").replace(/[^\s<>"'()]+@[^\s<>"'()]+/g, "(adresse masquée)");
  // Un identifiant très court masquerait des morceaux de mots : je ne le cherche alors qu'entier.
  const id = compte.identifiant.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  if (id) texte = texte.replace(new RegExp(`(?<![\\p{L}\\p{N}])${id}(?![\\p{L}\\p{N}])`, "giu"), "(identifiant masqué)");
  return texte;
}
