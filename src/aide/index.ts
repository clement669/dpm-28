/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §AIDE-SOMMAIRE — Le sommaire de la documentation intégrée : un article Markdown par fonction,
 * livré avec chaque version, si bien que l'aide ne peut jamais décrire autre chose que l'outil qu'on a
 * sous les yeux.
 *
 * Pour ajouter un article : le fichier .md dans ce dossier, son import, et une ligne dans la liste
 * (identifiant, icône, rubrique, contenu). L'identifiant devient l'adresse (#/aide/identifiant) et la
 * cible des « ? » ; ne le changez plus ensuite. Les tests du lot 8 (§TESTS-LOT8) vérifient le reste.
 */
import { analyser, Bloc, texteBrut } from "../lib/markdown";
import { normaliser } from "../donnees/valeurs";
import premiersPas from "./premiers-pas.md?raw";
import accueil from "./accueil.md?raw";
import dossiers from "./dossiers.md?raw";
import fiche from "./fiche.md?raw";
import avancement from "./avancement.md?raw";
import situations from "./situations.md?raw";
import discussions from "./discussions.md?raw";
import messagerie from "./messagerie.md?raw";
import boiteMail from "./boite-mail.md?raw";
import etiquettes from "./etiquettes.md?raw";
import notifications from "./notifications.md?raw";
import pilotage from "./pilotage.md?raw";
import indicateurs from "./indicateurs.md?raw";
import reglages from "./reglages.md?raw";
import pause from "./pause.md?raw";
import installer from "./installer.md?raw";
import equipe from "./equipe.md?raw";
import confidentialite from "./confidentialite.md?raw";
import problemes from "./problemes.md?raw";
import technicien from "./technicien.md?raw";
import conges from "./conges.md?raw";
import calendrier from "./calendrier.md?raw";
import modeles from "./modeles.md?raw";
import annuaire from "./annuaire.md?raw";
import carte from "./carte.md?raw";
import courriers from "./courriers.md?raw";
import organigramme from "./organigramme.md?raw";
import correcteur from "./correcteur.md?raw";
import registre from "./registre.md?raw";
import campagnes from "./campagnes.md?raw";
import numerisation from "./numerisation.md?raw";
import boiteAOutils from "./boite-a-outils.md?raw";
import recherche from "./recherche.md?raw";
import listes from "./listes.md?raw";
import procedures from "./procedures.md?raw";
import documents from "./documents.md?raw";
import calculer from "./calculer.md?raw";
import aPropos from "./a-propos.md?raw";
import carteScolaire from "./carte-scolaire.md?raw";
import feuilleDeRoute from "./feuille-de-route.md?raw";

export interface Article {
  id: string;
  titre: string;
  icone: string;
  rubrique: string;
  blocs: Bloc[];
}

const SOURCES: [string, string, string, string][] = [
  ["premiers-pas", "fr-icon-compass-3-line", "Bien démarrer", premiersPas],
  ["accueil", "fr-icon-home-4-line", "Bien démarrer", accueil],
  ["dossiers", "fr-icon-folder-2-line", "Les dossiers", dossiers],
  ["fiche", "fr-icon-file-text-line", "Les dossiers", fiche],
  ["avancement", "fr-icon-checkbox-circle-line", "Les dossiers", avancement],
  ["situations", "fr-icon-time-line", "Les dossiers", situations],
  ["modeles", "fr-icon-stack-line", "Les dossiers", modeles],
  ["discussions", "fr-icon-chat-3-line", "Travailler ensemble", discussions],
  ["messagerie", "fr-icon-question-answer-line", "Travailler ensemble", messagerie],
  ["boite-mail", "fr-icon-inbox-line", "Travailler ensemble", boiteMail],
  ["etiquettes", "fr-icon-flag-line", "Travailler ensemble", etiquettes],
  ["notifications", "fr-icon-notification-3-line", "Travailler ensemble", notifications],
  ["calendrier", "fr-icon-calendar-2-line", "Travailler ensemble", calendrier],
  ["conges", "fr-icon-sun-line", "Travailler ensemble", conges],
  ["annuaire", "fr-icon-booklet-line", "Travailler ensemble", annuaire],
  ["carte", "fr-icon-road-map-line", "Travailler ensemble", carte],
  ["courriers", "fr-icon-mail-line", "Travailler ensemble", courriers],
  ["organigramme", "fr-icon-community-line", "Travailler ensemble", organigramme],
  ["registre", "fr-icon-draft-line", "Travailler ensemble", registre],
  ["campagnes", "fr-icon-send-plane-line", "Travailler ensemble", campagnes],
  ["documents", "fr-icon-article-line", "Travailler ensemble", documents],
  ["calculer", "fr-icon-table-line", "Travailler ensemble", calculer],
  ["procedures", "fr-icon-survey-line", "Travailler ensemble", procedures],
  ["numerisation", "fr-icon-scan-line", "Les dossiers", numerisation],
  ["recherche", "fr-icon-search-line", "Mon outil", recherche],
  ["boite-a-outils", "fr-icon-tools-line", "Mon outil", boiteAOutils],
  ["listes", "fr-icon-star-line", "Mon outil", listes],
  ["correcteur", "fr-icon-quill-pen-line", "Travailler ensemble", correcteur],
  ["pilotage", "fr-icon-team-line", "Piloter", pilotage],
  ["indicateurs", "fr-icon-line-chart-line", "Piloter", indicateurs],
  ["carte-scolaire", "fr-icon-line-chart-line", "Piloter", carteScolaire],
  ["reglages", "fr-icon-equalizer-line", "Mon outil", reglages],
  ["pause", "fr-icon-cup-line", "Mon outil", pause],
  ["installer", "fr-icon-download-line", "Mon outil", installer],
  ["confidentialite", "fr-icon-lock-line", "Repères", confidentialite],
  ["problemes", "fr-icon-alert-line", "Repères", problemes],
  ["a-propos", "fr-icon-information-line", "Repères", aPropos],
  ["feuille-de-route", "fr-icon-calendar-event-line", "Repères", feuilleDeRoute],
  ["equipe", "fr-icon-user-setting-line", "Administration", equipe],
  ["technicien", "fr-icon-terminal-box-line", "Administration", technicien],
];

export const ARTICLES: Article[] = SOURCES.map(([id, icone, rubrique, source]) => {
  const blocs = analyser(source);
  const titre = blocs.find((b): b is Extract<Bloc, { type: "titre" }> => b.type === "titre")?.texte ?? id;
  return { id, titre, icone, rubrique, blocs: blocs.filter((b) => !(b.type === "titre" && b.niveau === 1)) };
});

export function article(id: string): Article | undefined {
  return ARTICLES.find((a) => a.id === id);
}

/** Lien « article#ancre » → article et ancre. */
export function lireCible(cible: string): { article?: Article; ancre: string } {
  const [id, ancre = ""] = cible.split("#");
  return { article: article(id), ancre };
}

/** Premier paragraphe de l'article, ou de la section désignée par l'ancre (pour l'infobulle). */
export function extrait(cible: string): string {
  const { article: a, ancre } = lireCible(cible);
  if (!a) return "";
  let i = 0;
  if (ancre) {
    const t = a.blocs.findIndex((b) => b.type === "titre" && b.ancre === ancre);
    if (t >= 0) i = t + 1;
  }
  for (const b of a.blocs.slice(i)) {
    if (b.type === "paragraphe" || b.type === "encadre") return texteBrut(b.texte);
    if (b.type === "liste") return b.elements.map(texteBrut).join(" · ");
  }
  return "";
}

/** Titre de la section (ou de l'article). */
export function titreCible(cible: string): string {
  const { article: a, ancre } = lireCible(cible);
  if (!a) return "";
  const t = ancre ? a.blocs.find((b) => b.type === "titre" && b.ancre === ancre) : undefined;
  return t && t.type === "titre" ? t.texte : a.titre;
}

export interface Resultat {
  article: Article;
  ancre: string;
  titre: string;
  extrait: string;
}

/** Recherche plein texte (sans majuscules ni accents), par section. */
export function rechercher(requete: string): Resultat[] {
  const mots = normaliser(requete).split(/\s+/).filter((m) => m.length > 1);
  if (!mots.length) return [];
  const resultats: (Resultat & { score: number })[] = [];
  for (const a of ARTICLES) {
    let section = { ancre: "", titre: a.titre, textes: [] as string[] };
    const sections = [section];
    for (const b of a.blocs) {
      if (b.type === "titre") sections.push((section = { ancre: b.ancre, titre: b.texte, textes: [] }));
      else if (b.type === "liste") section.textes.push(...b.elements.map(texteBrut));
      else if (b.type !== "image") section.textes.push(texteBrut(b.texte));
    }
    for (const s of sections) {
      const corps = normaliser(s.textes.join(" "));
      const titre = normaliser(`${a.titre} ${s.titre}`);
      if (!mots.every((m) => corps.includes(m) || titre.includes(m))) continue;
      const score = mots.reduce((t, m) => t + (titre.includes(m) ? 3 : 0) + (corps.split(m).length - 1), 0);
      const premier = s.textes.find((t) => mots.some((m) => normaliser(t).includes(m))) ?? s.textes[0] ?? "";
      resultats.push({ article: a, ancre: s.ancre, titre: s.ancre ? `${a.titre} · ${s.titre}` : a.titre, extrait: premier, score });
    }
  }
  return resultats.sort((x, y) => y.score - x.score).slice(0, 12);
}
