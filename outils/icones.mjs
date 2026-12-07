/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §OUTILS-ICONES — Version 0.29.8 : fabrique le catalogue des icônes insérables dans les écrits
 * (public/icones/catalogue.json), à relancer seulement si l'on change de version du DSFR ou de Remix
 * Icon : `node outils/icones.mjs`.
 *
 *  - d'abord les icônes du DSFR (node_modules/@gouvfr/dsfr/dist/icons), celles de l'interface ;
 *  - puis celles de Remix Icon 4.5.0 (node_modules/remixicon/icons) qui n'y sont pas. Version
 *    tenue à la 4.5.0, la dernière sous licence Apache 2.0 : les suivantes ont une licence propre.
 *
 * Chaque icône garde son nom d'origine (anglais) et reçoit des mots-clés français, tirés d'un petit
 * lexique, pour qu'on la trouve en tapant « calendrier » aussi bien que « calendar ». Seul le dessin
 * est gardé (le contenu de la balise svg, sur une grille de 24 × 24).
 */
import { readdirSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";

const DSFR = "node_modules/@gouvfr/dsfr/dist/icons";
const REMIX = "node_modules/remixicon/icons";

/** Les familles, dans l'ordre d'affichage, avec les dossiers des deux jeux qui y entrent. */
const FAMILLES = [
  ["system", "Système", ["system", "System"]],
  ["document", "Documents", ["document", "Document"]],
  ["business", "Bureau", ["business", "Business"]],
  ["communication", "Communication", ["communication", "Communication"]],
  ["user", "Personnes", ["user", "User & Faces"]],
  ["buildings", "Bâtiments", ["buildings", "Buildings"]],
  ["map", "Lieux et transports", ["map", "Map"]],
  ["editor", "Édition", ["editor", "Editor"]],
  ["arrows", "Flèches", ["arrows", "Arrows"]],
  ["media", "Médias", ["media", "Media"]],
  ["device", "Appareils", ["device", "Device"]],
  ["finance", "Finances", ["finance", "Finance"]],
  ["health", "Santé", ["health", "Health & Medical"]],
  ["weather", "Météo", ["weather", "Weather"]],
  ["food", "Alimentation", ["Food"]],
  ["design", "Dessin", ["design", "Design"]],
  ["development", "Informatique", ["development", "Development"]],
  ["logo", "Logos", ["logo", "Logos"]],
  ["others", "Divers", ["others", "Others"]],
];

/** Petit lexique anglais → français pour les mots-clés (les mots du nom des icônes). */
const LEXIQUE = {
  add: "ajouter plus", alarm: "alarme réveil", alert: "alerte", align: "aligner", archive: "archive", arrow: "flèche", article: "article", attachment: "pièce jointe trombone",
  award: "récompense prix", bank: "banque", bar: "barre", battery: "batterie", bell: "cloche", bike: "vélo", bill: "facture", book: "livre", bookmark: "marque-page signet",
  box: "boîte", briefcase: "mallette serviette", brush: "pinceau", bug: "bogue", building: "bâtiment immeuble", bus: "bus car", cake: "gâteau anniversaire", calculator: "calculatrice",
  calendar: "calendrier agenda date", camera: "appareil photo", car: "voiture", card: "carte", chart: "graphique diagramme", chat: "discussion conversation message", check: "coche valider",
  checkbox: "case à cocher", circle: "cercle rond", clipboard: "presse-papiers", clock: "horloge heure", close: "fermer croix", cloud: "nuage", code: "code", coin: "pièce monnaie",
  community: "communauté", compass: "boussole", contacts: "contacts annuaire", copy: "copier", cup: "tasse café", cursor: "curseur", customer: "client", dashboard: "tableau de bord",
  database: "base de données", delete: "supprimer", device: "appareil", direction: "direction", door: "porte", download: "télécharger", draft: "brouillon", drop: "goutte",
  edit: "modifier crayon", education: "éducation", emotion: "émotion visage", error: "erreur", euro: "euro", eye: "œil voir", file: "fichier", film: "film", filter: "filtre",
  fingerprint: "empreinte", fire: "feu flamme", flag: "drapeau", flashlight: "lampe", folder: "dossier", font: "police", footprint: "pas", forbid: "interdit", gift: "cadeau",
  global: "monde", government: "gouvernement État", graduation: "diplôme", group: "groupe", hand: "main", heart: "cœur", home: "maison accueil", hospital: "hôpital",
  hotel: "hôtel", image: "image", inbox: "boîte de réception", information: "information", info: "information", key: "clé", keyboard: "clavier", leaf: "feuille", lightbulb: "ampoule idée",
  line: "ligne", link: "lien", list: "liste", lock: "cadenas verrou", mail: "courriel lettre", map: "carte plan", medal: "médaille", megaphone: "mégaphone annonce", menu: "menu",
  message: "message", mic: "micro", money: "argent", moon: "lune nuit", music: "musique", newspaper: "journal", notification: "notification", open: "ouvrir", page: "page",
  parking: "parking", pen: "stylo", pencil: "crayon", phone: "téléphone", picture: "image", pie: "camembert", pin: "épingle", plane: "avion", play: "lecture", printer: "imprimante",
  question: "question", quill: "plume", road: "route", robot: "robot", rocket: "fusée", ruler: "règle", save: "enregistrer", scales: "balance justice", school: "école", search: "rechercher loupe",
  send: "envoyer", settings: "réglages paramètres", share: "partager", shield: "bouclier sécurité", shopping: "achats", star: "étoile favori", store: "magasin", sun: "soleil",
  survey: "questionnaire enquête", table: "tableau", tag: "étiquette", team: "équipe", time: "temps heure", timer: "minuteur chronomètre", todo: "à faire", tools: "outils",
  train: "train", translate: "traduire", trophy: "trophée", truck: "camion", umbrella: "parapluie", upload: "envoyer téléverser", user: "personne utilisateur", video: "vidéo",
  wallet: "portefeuille", warning: "avertissement attention", water: "eau", wheelchair: "fauteuil roulant handicap", wifi: "wifi", zoom: "zoom", run: "courir", walk: "marcher",
  team2: "équipe", contract: "contrat", award2: "prix", calendar2: "calendrier", history: "historique", sticky: "pense-bête", note: "note", stack: "pile", earth: "terre monde",
  ancient: "ancien", gate: "portail", community2: "communauté", hammer: "marteau", scissors: "ciseaux", paint: "peinture", palette: "palette couleurs", eraser: "gomme",
  sparkling: "étincelles", thumb: "pouce", parent: "parent famille", women: "femme", men: "homme", user3: "personne", account: "compte", login: "connexion", logout: "déconnexion",
  hourglass: "sablier", flashlight2: "lampe", restaurant: "restaurant", knife: "couteau", goblet: "verre", bowl: "bol", cake2: "gâteau", apple: "pomme", baby: "bébé", bear: "ours",
  rainbow: "arc-en-ciel", snowy: "neige", rainy: "pluie", windy: "vent", thunderstorms: "orage", temp: "température", thermometer: "thermomètre", stethoscope: "stéthoscope",
  capsule: "gélule", syringe: "seringue", virus: "virus", lungs: "poumons", mental: "santé mentale", psychotherapy: "psychologie", first: "premier", aid: "secours",
  bus2: "bus", taxi: "taxi", subway: "métro", ship: "bateau", charging: "recharge", gas: "carburant", route: "itinéraire", signpost: "panneau", compass2: "boussole",
  landscape: "paysage", community3: "communauté", window: "fenêtre", layout: "mise en page", grid: "grille", slideshow: "présentation diaporama", presentation: "présentation",
  pdf: "pdf", word: "word", excel: "excel", ppt: "powerpoint", zip: "archive zip", markdown: "markdown", text: "texte", quote: "citation", bold: "gras", italic: "italique",
  underline: "souligné", strikethrough: "barré", heading: "titre", paragraph: "paragraphe", indent: "retrait", sort: "trier", attachment2: "pièce jointe", scan: "numériser scanner",
  qr: "qr code", barcode: "code-barres", money2: "argent", refund: "remboursement", exchange: "échange change", percent: "pourcentage", price: "prix", coupon: "bon réduction",
  hand2: "main", heart2: "cœur", smile: "sourire", emotion2: "émotion", dislike: "je n'aime pas", like: "j'aime", feedback: "avis retour", question2: "question", lightbulb2: "idée",
  government2: "État", bank2: "banque", police: "police", hospital2: "hôpital", school2: "école", home2: "maison", building2: "bâtiment", community4: "communauté", mosque: "mosquée",
  church: "église", hotel2: "hôtel", tent: "tente", store2: "magasin", door2: "porte", key2: "clé", sofa: "canapé", lamp: "lampe", plant: "plante", seedling: "pousse",
  tree: "arbre", recycle: "recyclage", plug: "prise", battery2: "batterie", computer: "ordinateur", macbook: "ordinateur portable", smartphone: "téléphone portable", tablet: "tablette",
  tv: "télévision", headphone: "casque", speaker: "haut-parleur", volume: "volume son", notification2: "notification", eye2: "œil", lock2: "cadenas", shield2: "sécurité",
  spy: "espion", alarm2: "alarme", award3: "récompense", vip: "vip", crown: "couronne", medal2: "médaille", trophy2: "trophée", gamepad: "manette jeu", puzzle: "puzzle",
  dice: "dé", sword: "épée", basketball: "basket", football: "football", ping: "ping-pong", riding: "équitation", swimming: "natation",
};

const PLUS_VOISINS = { "add-circle": "ajouter", "close-circle": "fermer", "checkbox-circle": "valider réussi" };

function motsCles(nom) {
  const base = nom.replace(/-(line|fill)$/, "").replace(/^fr--/, "");
  const mots = new Set();
  for (const p of base.split("-")) {
    const fr = LEXIQUE[p];
    if (fr) for (const m of fr.split(" ")) mots.add(m);
  }
  for (const [k, v] of Object.entries(PLUS_VOISINS)) if (base.startsWith(k)) for (const m of v.split(" ")) mots.add(m);
  return [...mots].join(" ");
}

/** Le dessin seul : le contenu de la balise svg, sans attributs superflus ni espaces. */
function dessin(svg) {
  const m = svg.match(/<svg[^>]*>([\s\S]*)<\/svg>/);
  if (!m) return "";
  return m[1].replace(/\s+/g, " ").replace(/> </g, "><").trim();
}

const icones = [];
const vus = new Set();
FAMILLES.forEach(([, , dossiers], f) => {
  const dsfr = dossiers.find((d) => d === d.toLowerCase());
  if (dsfr) {
    let fichiers = [];
    try { fichiers = readdirSync(join(DSFR, dsfr)); } catch { /* famille absente du DSFR */ }
    for (const fichier of fichiers.filter((x) => x.endsWith(".svg")).sort()) {
      const nom = fichier.slice(0, -4);
      if (vus.has(nom)) continue;
      vus.add(nom);
      icones.push([nom, 0, f, motsCles(nom), dessin(readFileSync(join(DSFR, dsfr, fichier), "utf8"))]);
    }
  }
});
FAMILLES.forEach(([, , dossiers], f) => {
  for (const d of dossiers) {
    let fichiers = [];
    try { fichiers = readdirSync(join(REMIX, d)); } catch { continue; }
    for (const fichier of fichiers.filter((x) => x.endsWith(".svg")).sort()) {
      const nom = fichier.slice(0, -4);
      if (vus.has(nom)) continue;
      vus.add(nom);
      icones.push([nom, 1, f, motsCles(nom), dessin(readFileSync(join(REMIX, d, fichier), "utf8"))]);
    }
  }
});

const catalogue = {
  version: 1,
  familles: FAMILLES.map(([id, libelle]) => [id, libelle]),
  jeux: ["DSFR", "Remix Icon 4.5.0 (Apache 2.0)"],
  // [nom, jeu (0 : DSFR, 1 : Remix), famille, mots-clés français, dessin]
  icones,
};
mkdirSync("public/icones", { recursive: true });
writeFileSync("public/icones/catalogue.json", JSON.stringify(catalogue));
console.log(`${icones.length} icônes (${icones.filter((i) => i[1] === 0).length} du DSFR, ${icones.filter((i) => i[1] === 1).length} de Remix Icon).`);
