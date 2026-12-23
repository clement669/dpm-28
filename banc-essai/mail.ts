/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §BANC-MAIL — Un serveur de courriel simulé, pour la boîte mail du logiciel (§MAIL-PAGE) : deux boîtes, leurs
 * dossiers, et des messages choisis pour leurs cas (balise, école de l'annuaire, réponse attendue, rendez-vous,
 * invitation, lettre d'information, images distantes, hameçonnage, historique cité, pièces de toutes sortes).
 * Personnes, écoles et textes sont inventés.
 *
 * Adresse du banc : « ?mail=vide » (aucune boîte), « ?mail=refus », « ?mail=reseau » (les échecs), « ?mail=lent ».
 */
type Compte = { id: string; nom: string; adresse: string; couleur: string; hote: string; port: number; identifiant: string; envoi_hote: string; envoi_port: number; mot_de_passe: boolean };
interface Piece {
  nom: string;
  type: string;
  octets: Uint8Array;
  cid?: string;
}
interface Message {
  uid: number;
  lu: boolean;
  suivi: boolean;
  repondu: boolean;
  transfere: boolean;
  entetes: string;
  corps: string;
  id: string;
  recherche: string;
  recu: number;
}
interface Dossier {
  nom: string;
  role: string;
  messages: Message[];
}

const params = new URLSearchParams(location.search);
const cas = params.get("mail");
const pause = (ms: number) => new Promise((r) => setTimeout(r, cas === "lent" ? ms * 12 : ms));
const utf8 = (s: string) => String.fromCharCode(...new TextEncoder().encode(s));
const b64 = (s: string) => btoa(s).replace(/(.{76})/g, "$1\r\n");
const mot = (s: string) => (/^[\x20-\x7e]*$/.test(s) ? s : `=?UTF-8?B?${btoa(utf8(s))}?=`);
const binaire = (o: Uint8Array) => {
  let s = "";
  for (let i = 0; i < o.length; i += 4096) s += String.fromCharCode(...o.subarray(i, i + 4096));
  return s;
};
const octetsDe = (s: string) => Uint8Array.from(s, (c) => c.charCodeAt(0));
const personne = (nom: string, adresse: string) => (nom ? `${mot(nom)} <${adresse}>` : adresse);

/** Un PDF d'une page ou plus, écrit à la main. */
function pdf(...pages: string[][]): Uint8Array {
  const objets = ["<< /Type /Catalog /Pages 2 0 R >>", `<< /Type /Pages /Kids [${pages.map((_, i) => `${4 + i * 2} 0 R`).join(" ")}] /Count ${pages.length} >>`, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>"];
  pages.forEach((lignes, i) => {
    const flux = `BT /F1 20 Tf 60 770 Td (${lignes[0]}) Tj /F1 12 Tf 0 -36 Td ${lignes.slice(1).map((l) => `(${l}) Tj 0 -20 Td`).join(" ")} ET`;
    objets.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents ${5 + i * 2} 0 R >>`, `<< /Length ${flux.length} >>\nstream\n${flux}\nendstream`);
  });
  let s = "%PDF-1.4\n";
  const places = objets.map((o, i) => {
    const p = s.length;
    s += `${i + 1} 0 obj\n${o}\nendobj\n`;
    return p;
  });
  const table = s.length;
  s += `xref\n0 ${objets.length + 1}\n0000000000 65535 f \n${places.map((p) => `${String(p).padStart(10, "0")} 00000 n \n`).join("")}trailer << /Size ${objets.length + 1} /Root 1 0 R >>\nstartxref\n${table}\n%%EOF`;
  return octetsDe(s);
}
function image(l: number, h: number, texte: string, fond: string): Uint8Array {
  const t = document.createElement("canvas");
  [t.width, t.height] = [l, h];
  const c = t.getContext("2d")!;
  c.fillStyle = fond;
  c.fillRect(0, 0, l, h);
  c.fillStyle = "#1b1b35";
  c.font = `${Math.round(h / 8)}px sans-serif`;
  c.fillText(texte, l * 0.08, h * 0.55);
  return octetsDe(atob(t.toDataURL("image/png").split(",")[1]));
}

let numero = 1000;
interface Ecrit {
  enReponseA?: string;
  de: [string, string];
  a?: [string, string][];
  cc?: [string, string][];
  objet: string;
  /** Il y a tant de minutes. */
  il: number;
  texte?: string;
  html?: string;
  pieces?: Piece[];
  lu?: boolean;
  suivi?: boolean;
  repondu?: boolean;
  important?: boolean;
}
function ecrire(m: Ecrit): Message {
  const uid = ++numero;
  const date = new Date(Date.now() - m.il * 60000);
  const id = `<m${uid}@exemple.fr>`;
  const F = `=_banc_${uid}`;
  const partie = (entetes: string, corps: string) => `${entetes}\r\n\r\n${corps}\r\n`;
  const textes: string[] = [];
  if (m.texte !== undefined) textes.push(partie("Content-Type: text/plain; charset=utf-8\r\nContent-Transfer-Encoding: base64", b64(utf8(m.texte))));
  if (m.html !== undefined) textes.push(partie("Content-Type: text/html; charset=utf-8\r\nContent-Transfer-Encoding: base64", b64(utf8(m.html))));
  const enLigne = (m.pieces ?? []).filter((p) => p.cid);
  const jointes = (m.pieces ?? []).filter((p) => !p.cid);
  const joindre = (p: Piece) =>
    partie(`Content-Type: ${p.type}; name="${mot(p.nom)}"\r\nContent-Transfer-Encoding: base64\r\nContent-Disposition: ${p.cid ? "inline" : "attachment"}; filename="${mot(p.nom)}"${p.cid ? `\r\nContent-ID: <${p.cid}>` : ""}`, b64(binaire(p.octets)));
  const multi = (genre: string, f: string, l: string[]) => [`Content-Type: multipart/${genre}; boundary="${f}"`, `${l.map((x) => `--${f}\r\n${x}`).join("")}--${f}--\r\n`];
  let [type, corps] = multi("alternative", `${F}a`, textes);
  if (enLigne.length) [type, corps] = multi("related", `${F}r`, [partie(type, corps), ...enLigne.map(joindre)]);
  if (jointes.length) [type, corps] = multi("mixed", `${F}m`, [partie(type, corps), ...jointes.map(joindre)]);
  const l = (x?: [string, string][]) => (x ?? []).map(([n, a]) => personne(n, a)).join(", ");
  const entetes = [
    `From: ${personne(...m.de)}`,
    `To: ${l(m.a ?? [["Clément Gagnot", "clement.gagnot@ac-orleans-tours.fr"]])}`,
    ...(m.cc ? [`Cc: ${l(m.cc)}`] : []),
    `Subject: ${mot(m.objet)}`,
    `Date: ${date.toUTCString().replace("GMT", "+0000")}`,
    `Message-ID: ${id}`,
    ...(m.enReponseA ? [`In-Reply-To: ${m.enReponseA}`] : []),
    ...(m.important ? ["Importance: high"] : []),
    "MIME-Version: 1.0",
    type,
  ].join("\r\n");
  return { uid, lu: m.lu ?? false, suivi: m.suivi ?? false, repondu: m.repondu ?? false, transfere: false, entetes: `${entetes}\r\n\r\n`, corps, id, recherche: `${m.de.join(" ")} ${m.objet} ${m.texte ?? ""} ${m.html ?? ""}`.toLowerCase(), recu: Math.floor(date.getTime() / 1000) };
}

const dans = (jours: number) => new Date(Date.now() + jours * 86400000).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
const ics = (jours: number) => {
  const j = new Date(Date.now() + jours * 86400000).toISOString().slice(0, 10).replace(/-/g, "");
  return octetsDe(utf8(`BEGIN:VCALENDAR\r\nVERSION:2.0\r\nBEGIN:VEVENT\r\nDTSTART:${j}T140000\r\nDTEND:${j}T153000\r\nSUMMARY:Comité de suivi des effectifs\r\nLOCATION:Salle Beauce\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n`));
};
const JOUR = 1440;

function reception(): Message[] {
  const signature = image(160, 60, "Logo fictif", "#dfe6ff");
  return [
    ecrire({
      de: ["Direction Jean de La Fontaine", "ce.0289906f@ac-orleans-tours.fr"], objet: "RE: Prévisions d'effectifs 2027", il: 12, repondu: false,
      html: `<div style="font-family:Calibri;color:#000000">Bonjour,<br><br>Vous trouverez ci-joint le tableau des effectifs prévus par niveau pour la rentrée prochaine. Nous attendons <b>104 élèves</b>, soit trois de plus que cette année ; la hausse porte sur le CP.<br><br>Je reste à votre disposition pour en parler.<br><br>Bien cordialement,<br>La directrice<br><img src="cid:logo1" width="120"></div><div id="divRplyFwdMsg"><b>De :</b> Clément Gagnot<br><b>Objet :</b> Prévisions d'effectifs 2027<br><br>Bonjour, pourriez-vous me transmettre vos prévisions par niveau ?</div>`,
      texte: "Bonjour,\n\nVous trouverez ci-joint le tableau des effectifs prévus par niveau.",
      pieces: [
        { nom: "logo.png", type: "image/png", octets: signature, cid: "logo1" },
        { nom: "Prévisions Jean de La Fontaine 2027.pdf", type: "application/pdf", octets: pdf(["Previsions d'effectifs 2027", "CP : 24", "CE1 : 18", "CE2 : 21", "CM1 : 19", "CM2 : 22", "Total : 104"], ["Commentaire", "La hausse porte sur le CP."]) },
        { nom: "Tableau signé.png", type: "image/png", octets: image(900, 620, "Tableau scanné (fictif)", "#f2efe4") },
      ],
    }),
    ecrire({
      de: ["Hélène Morin", "helene.morin@ac-orleans-tours.fr"], cc: [["Julie Bernard", "julie.bernard@ac-orleans-tours.fr"]], objet: "[EILE] Emploi du temps des intervenants", il: 55, suivi: true,
      texte: `Bonjour,\n\nLes emplois du temps des intervenants d'arabe et de portugais sont presque prêts. Peux-tu relire la liste des écoles avant l'envoi ?\n\nJe te propose une réunion ${dans(2)} de 9 h 30 à 10 h 30, salle Beauce, pour caler les derniers créneaux.\n\nMerci,\nHélène\n\nLe lun. 21 déc. 2026 à 09:12, Clément Gagnot a écrit :\n> Bonjour Hélène,\n> Où en est-on des emplois du temps ?`,
    }),
    ecrire({
      de: ["Julie Bernard", "julie.bernard@ac-orleans-tours.fr"], objet: "Comité de suivi des effectifs", il: 130, important: true,
      html: "<p>Bonjour à tous,</p><p>Vous êtes conviés au comité de suivi des effectifs. L'ordre du jour est dans l'invitation.</p><ul><li>Carte scolaire 2027 : premières tendances</li><li>Remontées des écoles</li></ul><p>Bonne journée,<br>Julie</p>",
      pieces: [{ nom: "invite.ics", type: "text/calendar", octets: ics(5) }],
    }),
    ecrire({
      de: ["Service de messagerie", "securite@verification-compte.example"], objet: "Votre boîte sera suspendue sous 24 heures", il: 200, important: true,
      html: `<div style="background:#ffffff"><h2 style="color:#c00">Action requise</h2><p>Votre boîte dépasse son quota. Confirmez votre identité sur <a href="https://compte.verif-poste.example/login?u=1">https://portail.ac-orleans-tours.fr</a> pour éviter la suspension.</p><img src="https://verif-poste.example/pixel.gif" width="1" height="1"></div>`,
      pieces: [{ nom: "Formulaire.exe", type: "application/octet-stream", octets: new Uint8Array(24000) }],
    }),
    ecrire({
      de: ["Lettre des collectivités", "lettre@collectivites.example"], objet: "La lettre de décembre : écoles rurales, bâti, transports", il: 1500, lu: true,
      html: `<body style="background:#eef1f7"><table width="640" align="center" bgcolor="#ffffff" cellpadding="24"><tr><td style="background:#22335f;color:#ffffff"><h1>La lettre de décembre</h1></td></tr><tr><td><img src="https://collectivites.example/une.jpg" width="590" height="180" alt="Une école rurale"><h2>Écoles rurales</h2><p>Trois départements expérimentent un nouveau mode de regroupement. <a href="https://collectivites.example/article">Lire la suite</a></p></td></tr><tr><td><img src="https://collectivites.example/bati.jpg" width="590" height="120" alt="Bâti scolaire"><h2>Bâti scolaire</h2><p>Le point sur les dotations.</p></td></tr></table></body>`,
    }),
    ecrire({
      de: ["Mairie de Lucé", "contact@luce.example"], objet: "Carte scolaire 2027 : demande de rendez-vous", il: 1620, lu: true, repondu: true,
      texte: "Madame, Monsieur,\n\nLe maire souhaite vous rencontrer au sujet de l'école Jean de La Fontaine. Seriez-vous disponible le 14 janvier à 10 h, à la mairie de Lucé ?\n\nPlus de détails : https://www.luce.example/ecoles\n\nCordialement,\nLe secrétariat",
    }),
    ecrire({
      de: ["Direction des Tilleuls", "ce.0289901a@ac-orleans-tours.fr"], objet: "Absence d'une collègue et répartition des classes", il: 2 * JOUR, lu: true,
      texte: "Bonjour,\n\nNous réorganisons les classes jusqu'aux vacances. Je vous adresse la nouvelle répartition dès qu'elle est arrêtée.\n\nBien à vous",
    }),
    ...Array.from({ length: 170 }, (_, i) =>
      ecrire({
        de: ([["Paul Petit", "paul.petit@ac-orleans-tours.fr"], ["Sophie Martin", "sophie.martin@ac-orleans-tours.fr"], ["École du Bourg", "ce.0289907g@ac-orleans-tours.fr"], ["Inspection de Chartres 1", "ien.chartres1@ac-orleans-tours.fr"], ["", "ne-pas-repondre@formation.example"]] as [string, string][])[i % 5],
        objet: ["Dotations horaires : tableau de répartition", "Compte rendu de la réunion de bureau", "Enquête de rentrée, quelques questions", "Remplacements de la semaine", "Votre inscription est confirmée"][i % 5] + (i > 4 ? ` (${Math.floor(i / 5) + 1})` : ""),
        il: 3 * JOUR + i * 700, lu: i % 9 !== 0, suivi: i % 23 === 0, texte: `Bonjour,\n\nCeci est le message fictif numéro ${i + 1}.\n\nBonne journée`,
        ...(i % 6 === 0 ? { pieces: [{ nom: "Note.pdf", type: "application/pdf", octets: pdf(["Note fictive", `Numero ${i + 1}`]) }] } : {}),
      }),
    ),
  ];
}
const vide = (nom: string, role = ""): Dossier => ({ nom, role, messages: [] });
const boites = new Map<string, Dossier[]>();
function garnir(id: string, premiere: boolean) {
  boites.set(id, [
    { nom: "INBOX", role: "", messages: premiere ? reception() : [
      ecrire({ de: ["École du Bourg", "ce.0289907g@ac-orleans-tours.fr"], a: [["Carte scolaire", "carte.scolaire@exemple.fr"]], objet: "Question sur l'ouverture conditionnelle", il: 300, texte: "Bonjour,\n\nÀ partir de quel effectif l'ouverture serait-elle confirmée ?\n\nMerci" }),
      ecrire({ de: ["Mairie de Courville", "mairie@courville.example"], a: [["Carte scolaire", "carte.scolaire@exemple.fr"]], objet: "Délibération du conseil municipal", il: 2 * JOUR, lu: true, texte: "Veuillez trouver ci-joint la délibération.", pieces: [{ nom: "Délibération.pdf", type: "application/pdf", octets: pdf(["Deliberation (fictive)", "Article 1"]) }] }),
    ] },
    { nom: "Sent", role: "envoyes", messages: [ecrire({ de: ["Clément Gagnot", "clement.gagnot@ac-orleans-tours.fr"], a: [["Mairie de Lucé", "contact@luce.example"], ["Hélène Morin", "helene.morin@ac-orleans-tours.fr"]], objet: "RE: Carte scolaire 2027 : demande de rendez-vous", il: 1500, lu: true, texte: "Bonjour,\n\nJe vous confirme le rendez-vous.\n\nCordialement" })] },
    vide("Drafts", "brouillons"), vide("Archives", "archives"), vide("Junk", "indesirables"), vide("Trash", "corbeille"),
    vide("Carte scolaire"), vide("Carte scolaire/Mairies"), vide("EILE"), vide("Enqu&AOo-tes"),
  ]);
}
const serveurs = { hote: "imaps.ac-orleans-tours.fr", port: 993, envoi_hote: "smtps.ac-orleans-tours.fr", envoi_port: 465 };
let comptes: Compte[] =
  cas === "vide" ? [] : [
    { id: "c1", nom: "Ma boîte", adresse: "clement.gagnot@ac-orleans-tours.fr", couleur: "blue-ecume", identifiant: "clement.gagnot", mot_de_passe: true, ...serveurs },
    { id: "c2", nom: "Carte scolaire", adresse: "carte.scolaire@exemple.fr", couleur: "green-emeraude", identifiant: "cartescolaire", mot_de_passe: true, ...serveurs },
  ];
comptes.forEach((c, i) => garnir(c.id, i === 0));
const GENERATION = 7;

function essai(c: Compte) {
  const direct = { voie: "direct", par: "", echec: "connexion", erreur: "pas de réponse en 8 secondes", duree_ms: 8003 };
  const proxy = { voie: "proxy", par: "10.0.0.1:8080", echec: "", erreur: "", duree_ms: 210 };
  const rien = { arret: "", refuse: false, erreur: "", lecture: null, envoi: null, duree_ms: 9120 };
  if (cas === "reseau") return { ...rien, arret: "reseau", tentatives: [direct, { ...proxy, echec: "connexion", erreur: "le proxy refuse ce passage (HTTP/1.1 403 Forbidden)" }] };
  if (cas === "refus") {
    c.mot_de_passe = false;
    return { ...rien, tentatives: [direct, proxy], arret: "identification", refuse: true, erreur: "no response: [AUTHENTICATIONFAILED] Authentication failed." };
  }
  const l = boites.get(c.id)!;
  return {
    ...rien,
    tentatives: [direct, proxy],
    lecture: { capacites: ["IDLE", "IMAP4rev1", "MOVE", "QUOTA"], dossiers: l.map((d) => ({ nom: d.nom, separateur: "/" })), total: l[0].messages.length, messages: l[0].messages.slice(0, 20).map((m) => ({ uid: m.uid, lu: m.lu, entetes: m.entetes })), quota: [512000, 2048000], inchange: true },
    envoi: c.envoi_hote ? { tentatives: [direct, proxy], repond: true, capacites: ["SIZE 20971520", "AUTH PLAIN LOGIN"], erreur: "" } : null,
  };
}

/** 0.104.0 : les envois simulés, gardés pour le banc ; « ?envoi=reseau|refus|destinataire|incertain » les fait échouer, et une adresse qui commence par « absent » est toujours refusée. */
export const envois: { vers: string[]; brut: string }[] = [];
function ranger(compte: string, dossier: string, octets: Uint8Array, lu: boolean) {
  let brut = "";
  for (let i = 0; i < octets.length; i += 0x8000) brut += String.fromCharCode(...octets.subarray(i, i + 0x8000));
  const i = brut.indexOf("\r\n\r\n") + 4;
  const entetes = brut.slice(0, i);
  boites.get(compte)?.find((d) => d.nom === dossier)?.messages.push({ uid: ++numero, lu, suivi: false, repondu: false, transfere: false, entetes, corps: brut.slice(i), id: /^message-id:\s*(<[^>]+>)/im.exec(entetes)?.[1] ?? "", recherche: entetes.toLowerCase(), recu: Math.floor(Date.now() / 1000) });
}

/** Répond aux commandes « mail_… » du programme ; « emettre » annonce les changements, comme lui. */
export async function commandeMail(commande: string, args: Record<string, unknown>, emettre: (nom: string, payload: unknown) => void, envoi?: { octets: Uint8Array; entetes: Record<string, string> }): Promise<unknown> {
  await pause(80);
  switch (commande) {
    case "mail_comptes":
      return comptes.map((c) => ({ ...c }));
    case "mail_enregistrer": {
      const c = { ...(args.c as Compte) };
      const ancien = comptes.find((x) => x.id === c.id);
      c.id ||= `c${comptes.length + 1}`;
      c.mot_de_passe = Boolean(args.motDePasse) || Boolean(ancien?.mot_de_passe);
      comptes = ancien ? comptes.map((x) => (x.id === c.id ? c : x)) : [...comptes, c];
      if (!boites.has(c.id)) garnir(c.id, comptes.length === 1);
      return { ...c };
    }
    case "mail_oublier":
      comptes = comptes.filter((c) => c.id !== args.id);
      return comptes;
    case "mail_essayer":
      await pause(500);
      return essai(comptes.find((c) => c.id === args.id)!);
  }
  const compte = envoi?.entetes["x-compte"] ?? String(args.compte);
  if (cas === "reseau") throw "[reseau] en direct : pas de réponse en 8 secondes ; par le proxy 10.0.0.1:8080 : passage refusé";
  if (cas === "refus" || !comptes.find((c) => c.id === compte)?.mot_de_passe) throw "[refus] no response: [AUTHENTICATIONFAILED] Authentication failed.";
  const l = boites.get(compte)!;
  const dossier = (nom: unknown) => {
    const d = l.find((x) => x.nom === nom);
    if (!d) throw "[serveur] Mailbox doesn't exist";
    return d;
  };
  const brut = (m: Message, connus: number[] = []) => ({ uid: m.uid, lu: m.lu, suivi: m.suivi, repondu: m.repondu, transfere: m.transfere, taille: m.corps.length, recu: m.recu, entetes: connus.includes(m.uid) ? null : m.entetes });
  if (commande === "mail_message") {
    const m = dossier(args.dossier).messages.find((x) => x.uid === args.uid);
    if (!m) throw "[absent] message introuvable";
    return octetsDe(m.entetes + m.corps).buffer;
  }
  if (envoi && (commande === "mail_envoyer" || commande === "mail_deposer")) {
    const c = envoi.entetes["x-compte"];
    const nom = decodeURIComponent(envoi.entetes["x-dossier"]);
    if (commande === "mail_envoyer") {
      await pause(600);
      const echec = params.get("envoi") ?? (decodeURIComponent(envoi.entetes["x-vers"]).startsWith("absent") ? "destinataire" : null);
      if (echec) throw { reseau: "[reseau] en direct : pas de réponse en 8 secondes", refus: "[refus] 535 5.7.8 Authentication failed", destinataire: "[destinataire] contact@luce.example : 550 5.1.1 User unknown", incertain: "[incertain] connexion fermée" }[echec] ?? "[serveur] 451 erreur passagère";
      envois.push({ vers: decodeURIComponent(envoi.entetes["x-vers"]).split(","), brut: new TextDecoder("latin1").decode(envoi.octets) });
    }
    ranger(c, nom, envoi.octets, true);
    emettre("mail-change", { de: "main", compte: c, dossier: "", uids: [], vers: nom });
    return commande === "mail_envoyer" ? true : null;
  }
  const op = args.op as { quoi: string; dossier: string; uids: number[]; [x: string]: unknown };
  switch (op.quoi) {
    case "dossiers":
      return l.map((d) => ({ nom: d.nom, separateur: "/", role: d.role, ouvrable: true }));
    case "compteurs":
      return (op.dossiers as string[]).map((nom) => {
        const d = dossier(nom);
        return { nom, total: d.messages.length, nonLus: d.messages.filter((m) => !m.lu).length, suivant: numero + 1 };
      });
    case "liste": {
      const tous = [...dossier(op.dossier).messages].sort((a, b) => b.recu - a.recu);
      const [de, n] = [Number(op.decalage), Number(op.nombre)];
      return { generation: GENERATION, total: tous.length, messages: tous.slice(de, de + n).map((m) => brut(m, op.connus as number[])), fin: de + n >= tous.length };
    }
    case "chercher": {
      const mots = String(op.texte).toLowerCase().split(/\s+/).filter(Boolean);
      const r = dossier(op.dossier).messages.filter((m) => mots.every((x) => m.recherche.includes(x)) && (op.filtre === "non-lus" ? !m.lu : op.filtre === "suivis" ? m.suivi : true));
      return { generation: GENERATION, total: dossier(op.dossier).messages.length, trouves: r.length, messages: r.slice(0, 200).map((m) => brut(m)) };
    }
    case "marquer":
      for (const m of dossier(op.dossier).messages) if (op.uids.includes(m.uid)) (m as unknown as Record<string, boolean>)[String(op.drapeau)] = Boolean(op.oui);
      emettre("mail-change", { de: "main", compte, dossier: op.dossier, uids: op.uids, drapeau: op.drapeau, oui: op.oui });
      return null;
    case "deplacer": {
      const [d, v] = [dossier(op.dossier), dossier(op.vers)];
      for (const m of d.messages.filter((x) => op.uids.includes(x.uid))) v.messages.push({ ...m, uid: ++numero });
      d.messages = d.messages.filter((x) => !op.uids.includes(x.uid));
      emettre("mail-change", { de: "main", compte, dossier: op.dossier, uids: op.uids, vers: op.vers });
      return null;
    }
    case "ramener": {
      const [d, v] = [dossier(op.dossier), dossier(op.vers)];
      const pris = d.messages.filter((m) => (op.identifiants as string[]).includes(m.id));
      d.messages = d.messages.filter((m) => !pris.includes(m));
      v.messages.push(...pris.map((m) => ({ ...m, uid: ++numero })));
      return pris.length;
    }
    case "effacer-brouillon": {
      const d = dossier(op.dossier);
      const avant = d.messages.length;
      d.messages = d.messages.filter((m) => m.id !== op.identifiant);
      emettre("mail-change", { de: "main", compte, dossier: "", uids: [], vers: op.dossier });
      return avant - d.messages.length;
    }
    case "creer-dossier":
      l.push(vide(String(op.nom)));
      return null;
  }
  throw `[serveur] opération inconnue au banc : ${op.quoi}`;
}

/** Au banc : banc.nouveauCourriel() fait arriver un message ; avec un identifiant, il y répond. */
export function nouveauCourriel(enReponseA?: string) {
  boites.get("c1")?.[0].messages.push(ecrire({ de: ["Hélène Morin", "helene.morin@ac-orleans-tours.fr"], objet: "Une dernière chose", il: 0, enReponseA, texte: "J'oubliais : la salle Beauce est libre jeudi." }));
}
