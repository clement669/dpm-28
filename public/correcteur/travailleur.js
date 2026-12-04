/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §CORRECTEUR-TRAVAILLEUR — Le correcteur Grammalecte, à l'œuvre dans un travailleur.
 *
 * Grammalecte (Olivier R., licence GPL v3, https://grammalecte.net) est le correcteur libre
 * de la langue française. Sa version 2.1.2, déjà construite pour le navigateur, est rangée telle
 * quelle dans vendor/ ; une seule ligne y a été corrigée (voir LISEZMOI.md). Il travaille ici, dans
 * un fil à part : la page ne se fige jamais, même pendant le premier chargement de ses données
 * (environ 9 Mo, gardés ensuite par le navigateur). Rien ne sort du poste : aucun texte n'est
 * envoyé où que ce soit.
 *
 * Le travailleur reçoit { id, texte } (et, à part, la liste des mots connus) et répond { id, remarques } ; chaque remarque porte
 * ses positions dans le texte, sa famille, son message, ses suggestions et le nom de la règle.
 * La page applique ensuite les réglages de chacun et les règles écartées par la division.
 */
"use strict";

// Grammalecte a été écrit pour une page : on lui donne ce qu'il cherche (window, document,
// browser.runtime) en pointant vers le dossier où il est rangé.
var DOSSIER = self.location.href.replace(/[^/]*$/, "");
self.window = self;
self.document = {
  location: {
    protocol: self.location.protocol,
    host: self.location.host,
    pathname: new URL("index.html", DOSSIER).pathname,
  },
};
self.browser = {
  runtime: {
    getURL: function (chemin) {
      return DOSSIER + (chemin.indexOf("vendor/") === 0 ? chemin : "vendor/grammalecte-sdk/" + chemin);
    },
  },
};

// Grammalecte annonce chaque fichier qu'il lit : on le fait taire, ses erreurs restent visibles.
console.log = function () {};

var FICHIERS = [
  "graphspell/helpers.js",
  "graphspell/lexgraph_fr.js",
  "graphspell/char_player.js",
  "fr/conj.js",
  "fr/mfsp.js",
  "fr/phonet.js",
  "fr/gc_options.js",
  "fr/gc_engine.js",
  "fr/gc_functions.js",
  "fr/gc_rules.js",
  "fr/gc_rules_graph.js",
  "fr/cregex.js",
  "text.js",
  "graphspell/spellchecker.js",
  "graphspell/tokenizer.js",
  "graphspell/str_transform.js",
  "graphspell/ibdawg.js",
];

// Les options de Grammalecte. Les apostrophes droites et les espaces ordinaires sont laissées
// tranquilles : l'outil les remplace lui-même à l'export (§COURRIERS-TYPOGRAPHIE). L'écriture
// épicène est laissée à la règle maison, qui suit la circulaire du 5 mai 2021 (§REDACTION).
var OPTIONS = [
  ["apos", false],
  ["eepi", false],
  ["esp", false],
  ["nbsp", false],
  ["unit", false],
  ["poncfin", false],
];

// Les familles : la page les souligne de trois façons (faute, typographie, style).
var FAMILLES = {
  typo: "typographie", apos: "typographie", esp: "typographie", tab: "typographie",
  nbsp: "typographie", unit: "typographie", tu: "typographie", maj: "typographie",
  minis: "typographie", num: "typographie", virg: "typographie", poncfin: "typographie",
  nf: "typographie", liga: "typographie", mapos: "typographie", chim: "typographie",
  ocr: "orthographe", mc: "orthographe",
  conf: "grammaire", loc: "grammaire", gn: "grammaire", infi: "grammaire", conj: "grammaire",
  ppas: "grammaire", imp: "grammaire", inte: "grammaire", vmode: "grammaire", date: "grammaire",
  bs: "style", pleo: "style", eleu: "style", neg: "style", redon1: "style", redon2: "style",
};

var moteur = null;
var orthographe = null;
var libelles = {};
// Les mots connus de l'outil (noms des fiches, communes, dictionnaire de la division et de chacun),
// envoyés une fois puis à chaque changement : la vérification d'un texte n'a pas à les répéter.
var connusGeneraux = new Set();

function charger() {
  var debut = Date.now();
  self.importScripts.apply(self, FICHIERS.map(function (f) {
    return DOSSIER + "vendor/grammalecte-sdk/grammalecte/" + f;
  }));
  moteur = self.grammalecte.gc_engine;
  moteur.load("JavaScript", "aRGB");
  moteur.setOptions(new Map(OPTIONS));
  orthographe = moteur.getSpellChecker();
  if (!orthographe) throw new Error("Le dictionnaire de Grammalecte n'a pas pu être lu.");
  orthographe.activateStorage();
  var etiquettes = self.grammalecte.gc_options.oOptLabel.fr;
  Object.keys(etiquettes).forEach(function (cle) {
    if (Array.isArray(etiquettes[cle])) libelles[cle] = etiquettes[cle][0];
  });
  return Date.now() - debut;
}

// Un mot que l'outil connaît déjà (dictionnaire de la division, noms des fiches, communes) ou
// qui n'est manifestement pas un mot de la langue : sigle, code, nombre, adresse électronique.
function motAccepte(mot, connus) {
  if (connus.has(mot) || connus.has(mot.toLowerCase())) return true;
  if (/\d/.test(mot)) return true;
  if (mot.length >= 2 && mot === mot.toUpperCase() && mot.length <= 8) return true;
  return false;
}

function suggestionsPour(mot) {
  var vues = [];
  try {
    var iter = orthographe.suggest(mot, 6);
    for (var liste of iter) {
      for (var s of liste) if (vues.indexOf(s) < 0) vues.push(s);
    }
  } catch (e) {
    console.error(e);
  }
  return vues.slice(0, 5);
}

function verifier(texte, mots) {
  var connus = connusGeneraux;
  if (mots && mots.length) {
    connus = new Set(connusGeneraux);
    mots.forEach(function (m) { connus.add(m); });
  }
  var remarques = [];
  var decalage = 0;
  texte.split("\n").forEach(function (paragraphe) {
    if (paragraphe.trim()) {
      var occupes = [];
      var erreurs = moteur.parse(paragraphe, "FR", false, null, false, false) || [];
      erreurs.forEach(function (e) {
        occupes.push([e.nStart, e.nEnd]);
        remarques.push({
          debut: decalage + e.nStart,
          fin: decalage + e.nEnd,
          origine: "grammalecte",
          regle: e.sRuleId,
          option: e.sType,
          categorie: libelles[e.sType] || "",
          famille: FAMILLES[e.sType] || "grammaire",
          message: e.sMessage,
          suggestions: (e.aSuggestions || []).slice(0, 5),
          url: e.URL || "",
        });
      });
      orthographe.parseParagraph(paragraphe).forEach(function (j) {
        if (motAccepte(j.sValue, connus)) return;
        if (occupes.some(function (o) { return j.nStart < o[1] && j.nEnd > o[0]; })) return;
        remarques.push({
          debut: decalage + j.nStart,
          fin: decalage + j.nEnd,
          origine: "grammalecte",
          regle: "orthographe",
          option: "orthographe",
          categorie: "Orthographe",
          famille: "orthographe",
          message: "Mot inconnu du dictionnaire.",
          suggestions: suggestionsPour(j.sValue),
          url: "",
        });
      });
    }
    decalage += paragraphe.length + 1;
  });
  remarques.sort(function (a, b) { return a.debut - b.debut; });
  return remarques;
}

var pret = null;

self.onmessage = function (e) {
  var d = e.data || {};
  try {
    if (!pret) pret = { duree: charger() };
    if (d.type === "charger") {
      self.postMessage({ type: "pret", duree: pret.duree });
      return;
    }
    if (d.type === "mots") {
      connusGeneraux = new Set(d.mots || []);
      return;
    }
    self.postMessage({ type: "resultat", id: d.id, remarques: verifier(String(d.texte || ""), d.mots) });
  } catch (err) {
    self.postMessage({ type: "erreur", id: d.id, message: String((err && err.message) || err) });
  }
};
