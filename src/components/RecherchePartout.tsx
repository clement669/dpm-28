/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §RECHERCHE-SOURCES — Version 0.29.0 (lot 19) : ce que « Rechercher partout » sait trouver.
 *
 * Chaque source rend des résultats { titre, précision, groupe, action } ; tous passent par le même
 * classement (§RECHERCHE-CLASSEMENT) : un mot qui commence le titre compte plus qu'un mot trouvé au
 * milieu de la précision. Cinq résultats au plus par groupe (dix pour le groupe le mieux placé),
 * pour que la liste reste lisible. Sans rien tapé : les pages de l'outil et quelques actions.
 *
 * Ce qu'on trouve suit les droits habituels : un dossier se trouve par son titre (visible de tous,
 * comme dans « État de la division »), mais ses tâches et jalons seulement si l'on voit son détail ;
 * les conversations de la messagerie seulement les siennes, et par leur titre (rien n'est cherché
 * dans les messages ici : la loupe de la conversation s'en charge, sur le poste).
 */
import { useStatuts } from "../hooks/useStatut";
import { useMemo } from "react";
import { rechercher as chercherAide } from "../aide";
import { useMagasin } from "../donnees/magasin";
import { normaliser } from "../donnees/valeurs";
import { useFichesAnnuaire } from "../ecrans/Annuaire";
import { useMessagerie } from "../hooks/useMessagerie";
import { estAdministrateur, libelleRole, nomAgent } from "../lib/agents";
import { communesDe } from "../lib/annuaireOutils";
import { useCommunes } from "../technique/geo";
import { outilsDisponibles, FAMILLES } from "../lib/boiteOutils";
import { peutVoirDetail } from "../lib/droits";
import { estClos } from "../lib/referentiels";
import { lienRepere, listesVisibles, repereCommune, repereFiche } from "../lib/reperes";
import { titreConversation } from "../lib/tchat";
import { numeroter } from "../lib/registre";
import { statutLisible } from "../lib/statut";
import { bonusContexte, construireContexte, lireRecherches } from "../lib/contexteRecherche";
import { aujourdhui, echeanceRelative, joursEntre } from "../lib/dates";
import { lireJournal } from "../lib/reprendre";
import { ouvrirMessagerie } from "./messagerie/Messagerie";
import { ouvrirRetour } from "./Retour";
import { lancerVisite } from "./Visite";

export interface ResultatPartout {
  id: string;
  titre: string;
  detail?: string;
  groupe: string;
  icone: string;
  lancer: () => void;
  /** Lot K : une suggestion (la liste la signale d'une petite étincelle). */
  suggestion?: boolean;
  /** Lot K : le dossier auquel le résultat appartient (pour le contexte, §RECHERCHE-CONTEXTE). */
  dossier?: number;
}

/** Les pages de l'outil, avec des mots qui y mènent aussi. */
export const PAGES: [string, string, string, string][] = [
  ["#/", "Accueil", "fr-icon-home-4-line", "tableau de bord début"],
  ["#/mes-dossiers", "Mes dossiers", "fr-icon-folder-2-line", "tâches échéances"],
  ["#/division", "État de la division", "fr-icon-building-line", "tous les dossiers bureaux"],
  ["#/calendrier", "Calendrier", "fr-icon-calendar-2-line", "événements réunions agenda"],
  ["#/conges", "Congés", "fr-icon-sun-line", "vacances poser absences"],
  ["#/annuaire", "Annuaire", "fr-icon-booklet-line", "écoles collèges mairies maires directeurs"],
  ["#/carte", "Carte", "fr-icon-road-map-line", "secteurs circonscriptions communes adresse"],
  ["#/courriers", "Courriers (publipostage)", "fr-icon-mail-line", "lettre envoi maires"],
  ["#/registre", "Registre du courrier départ", "fr-icon-draft-line", "chrono parapheur signature"],
  ["#/documents", "Documents", "fr-icon-article-line", "compte rendu note rédiger"],
  ["#/classeurs", "Classeurs (Calculer)", "fr-icon-table-line", "tableur excel tableau formules calculer"],
  ["#/procedures", "Procédures", "fr-icon-survey-line", "bibliothèque mode opératoire"],
  ["#/outils", "Boîte à outils", "fr-icon-tools-line", "pdf images tableaux"],
  ["#/listes", "Mes listes", "fr-icon-star-line", "favoris repères"],
  ["#/organigramme", "Organigramme", "fr-icon-community-line", "équipe collègues postes téléphone"],
  ["#/indicateurs", "Indicateurs", "fr-icon-line-chart-line", "statistiques"],
  ["#/reglages", "Mes réglages", "fr-icon-equalizer-line", "thème sombre notifications son préférences"],
  ["#/profil", "Mon profil", "fr-icon-account-circle-line", "avatar photo niveau"],
  ["#/aide", "Aide", "fr-icon-book-2-line", "documentation mode d'emploi"],
  // 0.29.6 : les pages qui manquaient (le menu des paramètres et la recherche donnent les mêmes).
  ["#/installer", "Installer comme application", "fr-icon-download-line", "installer application raccourci bureau téléphone mobile iphone android écran d'accueil qr code lien"],
  ["#/correcteur", "Le correcteur", "fr-icon-quill-pen-line", "règles dictionnaire contestations orthographe grammaire"],
  ["#/modeles", "Modèles de dossiers", "fr-icon-stack-line", "modèle annuel édition suivante"],
  ["#/etiquettes", "Étiquettes", "fr-icon-flag-line", "étiquette renommer fusionner couleur"],
  ["#/diagnostic", "Diagnostic technique", "fr-icon-pulse-line", "problème panne recharger version mise à jour"],
  // 0.31.0
  ["#/carte-scolaire", "Carte scolaire", "fr-icon-line-chart-line", "effectifs écoles élèves classes évolution hausse baisse rpi constat ed moyenne statistiques rentrée"],
  ["#/feuille-de-route", "Feuille de route", "fr-icon-calendar-event-line", "nouveautés versions historique à venir prochainement suggérer idée fonctionnalité demande"],
];

/** Pages réservées à l'administrateur de l'outil. */
const PAGES_ADMINISTRATEUR: [string, string, string, string][] = [
  ["#/equipe", "Gérer l'équipe", "fr-icon-team-line", "agents rôles bureaux horaires"],
  ["#/technicien", "Espace technicien", "fr-icon-terminal-box-line", "retours erreurs statistiques archivage export"],
];

/** §RECHERCHE-CLASSEMENT — Un score : 0 si un mot manque, plus haut si le titre commence par un mot. */
export function score(mots: string[], titre: string, autres = ""): number {
  if (!mots.length) return 0;
  const t = normaliser(titre);
  const a = normaliser(autres);
  let total = 0;
  for (const m of mots) {
    if (t.startsWith(m)) total += 6;
    else if (new RegExp(`(^|[\\s'’(-])${m.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`).test(t)) total += 4;
    else if (t.includes(m)) total += 2;
    else if (a.includes(m)) total += 1;
    else return 0;
  }
  return total;
}

/**
 * `remplir` (lot K) : remet un texte dans le champ, pour relancer une recherche récente.
 */
export function useResultatsPartout(requete: string, fermer: () => void, remplir?: (texte: string) => void): ResultatPartout[] {
  const m = useMagasin();
  const statutDe = useStatuts();
  const t = useMessagerie();
  const fiches = useFichesAnnuaire();
  const communes = useMemo(() => communesDe(fiches), [fiches]);
  // 0.45.0 : l'intercommunalité de chaque commune (geo.api.gouv.fr), cherchée et montrée avec elle.
  const contoursCommunes = useCommunes().communes;
  const epcis = useMemo(() => new Map(contoursCommunes.map((c) => [c.code, c.epci?.nom ?? ""])), [contoursCommunes]);

  return useMemo(() => {
    const moi = m.moi;
    if (!moi) return [];
    const aller = (lien: string) => () => {
      fermer();
      window.location.hash = lien.replace(/^#/, "");
    };
    const mots = normaliser(requete).split(/\s+/).filter(Boolean);
    // Lot K (§RECHERCHE-CONTEXTE) : mes dossiers en cours, mes recherches de l'heure, le dernier dossier ouvert.
    const email = m.session.email;
    const maintenant = Date.now();
    const jourJ = aujourdhui();
    const journal = lireJournal(email);
    const recentes = lireRecherches(email, maintenant);
    // Lot L : les suggestions coupées dans Mes réglages, seul le titre exact garde son avantage.
    const avecSuggestions = m.parametres.suggestions;
    const contexte = avecSuggestions
      ? construireContexte({ dossiers: m.dossiers, moi: moi.id, jour: jourJ, recherches: recentes, communes, dernierDossier: journal.dossier?.id, maintenant })
      : { recherches: [], dossiers: new Map<number, number>(), titres: [], lieux: [] };
    const groupes: { nom: string; items: (ResultatPartout & { s: number })[] }[] = [];
    const ajouter = (nom: string, items: (ResultatPartout & { s: number })[]) => {
      const garde = items
        .map((x) => (mots.length && x.s > 0 ? { ...x, s: x.s + bonusContexte(contexte, x, requete) } : x))
        .filter((x) => !mots.length || x.s > 0)
        .sort((a, b) => b.s - a.s);
      if (garde.length) groupes.push({ nom, items: garde });
    };

    const pages = estAdministrateur(m.moiReel) ? [...PAGES, ...PAGES_ADMINISTRATEUR] : PAGES;
    // 0.29.6 : les gestes du menu des paramètres, pour tout le monde.
    const actions = [
      { id: "a-visite", groupe: "Actions", titre: "Visite guidée", icone: "fr-icon-compass-3-line", lancer: () => { fermer(); lancerVisite(); }, mots: "rejouer découvrir tutoriel" },
      { id: "a-retour", groupe: "Actions", titre: "Un avis, un souci ?", icone: "fr-icon-feedback-line", lancer: () => { fermer(); ouvrirRetour(); }, mots: "signaler problème bug idée suggestion question écrire administrateur" },
    ];
    // Sans rien tapé : les pages et quelques actions, pour se repérer.
    if (!mots.length) {
      // §RECHERCHE-OUVERTURE — Lot K : avant de taper, ce que j'ai fait récemment, puis ce qui presse.
      const ici = window.location.hash || "#/";
      const recents: ResultatPartout[] = [
        ...recentes.slice(0, 3).map((r, i) => ({ id: `rr-${i}`, groupe: "Récents", titre: r.texte, detail: "Recherche récente", icone: "fr-icon-search-line", lancer: () => (remplir ? remplir(r.texte) : undefined) })),
        ...(journal.recents ?? [])
          .filter((r) => r.lien !== ici)
          .slice(0, 5)
          .map((r, i) => ({ id: `rl-${i}`, groupe: "Récents", titre: r.titre, detail: "Visité récemment", icone: r.icone, lancer: aller(r.lien) })),
      ];
      const suggeres: ResultatPartout[] = m.dossiers
        .filter((d) => avecSuggestions && !d.archive && !estClos(d.avancement) && d.echeance !== null && (d.responsable === moi.id || d.contributeurs.includes(moi.id)) && joursEntre(jourJ, d.echeance) <= 7)
        .sort((a, b) => (a.echeance ?? 0) - (b.echeance ?? 0))
        .slice(0, 3)
        .map((d) => ({
          id: `sg-${d.id}`,
          groupe: "Suggérés",
          titre: d.titre,
          detail: joursEntre(jourJ, d.echeance!) < 0 ? `En retard : échéance ${echeanceRelative(d.echeance!, jourJ)}` : `Échéance ${echeanceRelative(d.echeance!, jourJ)}`,
          icone: "fr-icon-timer-line",
          lancer: aller(`#/dossiers/${d.id}`),
          suggestion: true,
        }));
      return [
        ...recents,
        ...suggeres,
        { id: "a-conversation", groupe: "Actions", titre: "Écrire à un collègue", icone: "fr-icon-question-answer-line", lancer: () => { fermer(); ouvrirMessagerie(); } },
        ...pages.map(([lien, titre, icone]) => ({ id: `p-${lien}`, groupe: "Pages", titre, icone, lancer: aller(lien) })),
      ];
    }

    // §RECHERCHE-COLLER — Lot L : une UAI ou un numéro du registre collé tel quel mène droit à sa fiche,
    // en tête de liste (Entrée l'ouvre aussitôt).
    const brut = normaliser(requete).replace(/\s+/g, "");
    const trouves: (ResultatPartout & { s: number })[] = [];
    if (/^\d{7}[a-z]$/.test(brut)) {
      const f = fiches.find((x) => normaliser(x.uai) === brut);
      if (f) trouves.push({ id: `x-${f.cle}`, groupe: "Trouvé", titre: f.nom, detail: `UAI ${f.uai} · ${f.commune}`, icone: "fr-icon-building-line", lancer: aller(lienRepere(repereFiche(f))), s: 100 });
    }
    const numero = /^(?:[a-z]+-)?(\d{4})-0*(\d{1,5})$/.exec(brut);
    if (numero) {
      const cible = `${numero[1]}-${numero[2].padStart(4, "0")}`;
      const numeros = numeroter(m.registre);
      const e = m.registre.find((x) => (numeros.get(x.id) ?? "").toLowerCase().endsWith(cible));
      if (e) trouves.push({ id: `x-r${e.id}`, groupe: "Trouvé", titre: e.objet || "Courrier sans objet", detail: `Registre ${numeros.get(e.id)} · ${e.etat}`, icone: "fr-icon-draft-line", lancer: aller(`#/registre/${e.id}`), s: 100 });
    }
    if (trouves.length) groupes.push({ nom: "Trouvé", items: trouves });

    ajouter("Actions", actions.map(({ mots: m2, ...a }) => ({ ...a, s: score(mots, a.titre, m2) })));
    ajouter("Pages", pages.map(([lien, titre, icone, mots2]) => ({ id: `p-${lien}`, groupe: "Pages", titre, icone, lancer: aller(lien), s: score(mots, titre, mots2) })));

    const dossiers = m.dossiers.filter((d) => !d.archive);
    ajouter(
      "Dossiers",
      dossiers.map((d) => ({
        id: `d-${d.id}`,
        groupe: "Dossiers",
        titre: d.titre,
        detail: [estClos(d.avancement) ? "Clos" : d.avancement, d.bureauPilote, nomAgent(m.agents.find((a) => a.id === d.responsable))].filter(Boolean).join(" · "),
        icone: "fr-icon-folder-2-line",
        lancer: aller(`#/dossiers/${d.id}`),
        dossier: d.id,
        // Les dossiers en cours passent devant les dossiers clos.
        // 0.44.2 : la description aussi, pour qui voit le détail du dossier.
        s: score(mots, d.titre, `${d.bureauPilote} ${peutVoirDetail(moi, d, m.taches) ? d.description : ""}`) * (estClos(d.avancement) ? 0.8 : 1),
      })),
    );

    const visibles = new Map(dossiers.filter((d) => peutVoirDetail(moi, d, m.taches)).map((d) => [d.id, d]));
    ajouter("Tâches et jalons", [
      ...m.taches
        .filter((x) => visibles.has(x.dossier))
        .map((x) => ({ id: `t-${x.id}`, groupe: "Tâches et jalons", titre: x.titre, detail: `Tâche · ${visibles.get(x.dossier)!.titre}`, icone: "fr-icon-checkbox-circle-line", lancer: aller(`#/dossiers/${x.dossier}`), dossier: x.dossier, s: score(mots, x.titre) })),
      ...m.jalons
        .filter((x) => visibles.has(x.dossier))
        .map((x) => ({ id: `j-${x.id}`, groupe: "Tâches et jalons", titre: x.titre, detail: `Jalon · ${visibles.get(x.dossier)!.titre}`, icone: "fr-icon-flag-line", lancer: aller(`#/dossiers/${x.dossier}`), dossier: x.dossier, s: score(mots, x.titre) })),
    ]);

    // §RECHERCHE-PIECES — 0.44.2 : les pièces jointes des dossiers visibles, par leur nom et le début de leur
    // texte (lu à l'ajout, §NUMERISATION-PREPARER) ; les liens, par leur titre et leur adresse.
    ajouter("Pièces jointes et liens", [
      ...m.piecesJointes
        .filter((x) => visibles.has(x.dossier))
        .map((x) => ({ id: `pj-${x.id}`, groupe: "Pièces jointes et liens", titre: x.nom, detail: `Pièce jointe · ${visibles.get(x.dossier)!.titre}`, icone: "fr-icon-attachment-line", lancer: aller(`#/dossiers/${x.dossier}`), dossier: x.dossier, s: score(mots, x.nom, x.texte.slice(0, 4000)) * 0.9 })),
      ...m.liens
        .filter((x) => visibles.has(x.dossier))
        .map((x) => ({ id: `li-${x.id}`, groupe: "Pièces jointes et liens", titre: x.titre || x.adresse, detail: `Lien · ${visibles.get(x.dossier)!.titre}`, icone: "fr-icon-link", lancer: aller(`#/dossiers/${x.dossier}`), dossier: x.dossier, s: score(mots, x.titre, x.adresse) * 0.9 })),
    ]);

    // §RECHERCHE-COURRIERS — 0.44.2 : le registre du courrier départ (objet, destinataires) et les modèles de courrier.
    ajouter("Courriers", [
      ...m.registre.map((x) => ({ id: `r-${x.id}`, groupe: "Courriers", titre: x.objet || "Courrier sans objet", detail: `Registre · ${x.destinataires}`.slice(0, 120), icone: "fr-icon-draft-line", lancer: aller(`#/registre/${x.id}`), s: score(mots, x.objet, x.destinataires) })),
      ...m.courriers.map((x) => ({ id: `mc-${x.id}`, groupe: "Courriers", titre: x.titre, detail: x.source === "Document" ? "Modèle de document" : "Modèle de courrier", icone: x.source === "Document" ? "fr-icon-file-text-line" : "fr-icon-mail-line", lancer: aller(x.source === "Document" ? "#/procedures" : "#/courriers"), s: score(mots, x.titre, x.objet) * 0.9 })),
    ]);

    ajouter("Écrits", [
      ...m.procedures
        .filter((p) => !p.archivee)
        .map((p) => ({ id: `e-${p.id}`, groupe: "Écrits", titre: p.titre || "Sans titre", detail: p.nature, icone: p.nature === "Procédure" ? "fr-icon-survey-line" : "fr-icon-article-line", lancer: aller(`#/${p.nature === "Procédure" ? "procedures" : "documents"}/${p.id}`), s: score(mots, p.titre) })),
      ...m.classeurs.filter((c) => !c.archivee).map((c) => ({ id: `k-${c.id}`, groupe: "Écrits", titre: c.titre || "Sans titre", detail: c.nature === "Modèle" ? "Modèle de classeur" : "Classeur", icone: "fr-icon-table-line", lancer: aller(`#/classeurs/${c.id}`), s: score(mots, c.titre, c.feuilles.join(" ")) })),
    ]);

    const jour = (n: number) => new Date(n * 1000).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
    ajouter("Calendrier et congés", [
      ...m.evenements.map((e) => ({ id: `v-${e.id}`, groupe: "Calendrier et congés", titre: e.titre, detail: `Événement · ${jour(e.jour)}`, icone: "fr-icon-calendar-event-line", lancer: aller(`#/calendrier/evenement/${e.id}`), s: score(mots, e.titre, `${e.lieu} ${e.description}`) })),
      ...m.periodes.map((x) => ({ id: `g-${x.id}`, groupe: "Calendrier et congés", titre: x.titre, detail: `Tableau de congés · ${x.statut}`, icone: "fr-icon-sun-line", lancer: aller(`#/conges/${x.id}`), s: score(mots, x.titre, "congés conges") })),
    ]);

    ajouter(
      "Établissements",
      fiches.map((f) => {
        const r = repereFiche(f);
        // 0.44.2 : le nom du directeur, de la directrice, du maire… (§RECHERCHE-PERSONNES) ; montré quand c'est lui qu'on cherche.
        const personne = f.responsable?.nom ?? "";
        const parLaPersonne = personne !== "" && mots.some((x) => normaliser(personne).includes(x));
        return {
          id: `f-${f.cle}`,
          groupe: "Établissements",
          titre: f.nom,
          detail: parLaPersonne ? `${r.detail} · ${f.responsable!.fonction} : ${personne}` : r.detail,
          icone: "fr-icon-building-line",
          lancer: aller(lienRepere(r)),
          s: score(mots, f.nom, `${f.commune} ${f.uai} ${personne} ${f.responsable?.fonction ?? ""} ${f.note}`),
        };
      }),
    );

    ajouter(
      "Communes",
      communes.map((c) => ({ id: `c-${c.code}`, groupe: "Communes", titre: c.nom, detail: `Commune · ${c.code}${epcis.get(c.code) ? ` · ${epcis.get(c.code)}` : ""}`, icone: "fr-icon-map-pin-2-line", lancer: aller(lienRepere(repereCommune(c.code, c.nom))), s: score(mots, c.nom, `${c.code} ${epcis.get(c.code) ?? ""}`) })),
    );

    ajouter(
      "Collègues",
      m.agents
        .filter((a) => a.actif)
        .map((a) => ({
          id: `a-${a.id}`,
          groupe: "Collègues",
          titre: nomAgent(a),
          detail: [statutDe(a) ? statutLisible(statutDe(a)!) : libelleRole(a), a.bureaux.join(", "), a.id !== moi.id && t?.statut === "pret" ? "Entrée : écrire un message" : ""].filter(Boolean).join(" · "),
          icone: "fr-icon-user-line",
          lancer:
            a.id !== moi.id && t?.statut === "pret"
              ? () => {
                  fermer();
                  ouvrirMessagerie({ agent: a.id });
                }
              : aller("#/organigramme"),
          s: score(mots, `${a.prenom} ${a.nom}`, `${a.nom} ${a.email} ${a.bureaux.join(" ")}`),
        })),
    );

    if (t)
      ajouter(
        "Conversations",
        t.mesConversations.map((c) => {
          const titre = titreConversation(c, m.agents, moi.id, t.noms.get(c.id));
          return { id: `m-${c.id}`, groupe: "Conversations", titre, detail: c.nature === "groupe" ? "Groupe · messagerie" : "Messagerie", icone: "fr-icon-question-answer-line", lancer: () => { fermer(); ouvrirMessagerie({ conversation: c.id }); }, s: score(mots, titre) };
        }),
      );

    const { miennes, equipe, favoris } = listesVisibles(m.listes, moi.email);
    ajouter(
      "Listes",
      [...(favoris ? [favoris] : []), ...miennes, ...equipe].map((l) => ({ id: `l-${l.id}`, groupe: "Listes", titre: l.favoris ? "Mes favoris" : l.nom, detail: l.partagee ? "Liste de l'équipe" : "Liste", icone: l.favoris ? "fr-icon-star-line" : "fr-icon-list-unordered", lancer: aller(`#/listes/${l.id}`), s: score(mots, l.favoris ? "Mes favoris" : l.nom, l.description) })),
    );

    ajouter(
      "Outils",
      outilsDisponibles().map((o) => ({ id: `o-${o.id}`, groupe: "Outils", titre: o.titre, detail: FAMILLES.find((f) => f.id === o.famille)?.titre, icone: o.icone, lancer: aller(`#/outils/${o.id}`), s: score(mots, o.titre, o.resume) })),
    );

    const aide = chercherAide(requete).slice(0, 5);
    if (aide.length)
      groupes.push({
        nom: "Aide",
        items: aide.map((r, i) => ({ id: `h-${r.article.id}-${r.ancre}`, groupe: "Aide", titre: r.titre, detail: "Article d'aide", icone: r.article.icone || "fr-icon-book-2-line", lancer: aller(`#/aide/${r.article.id}${r.ancre ? `/${r.ancre}` : ""}`), s: 1 - i / 10 })),
      });

    // Le groupe dont le meilleur résultat est le meilleur passe en tête, avec dix lignes ; les autres, cinq.
    groupes.sort((a, b) => b.items[0].s - a.items[0].s);
    return groupes.flatMap((g, i) => g.items.slice(0, i === 0 ? 10 : 5).map(({ s: _s, ...x }) => x));
  }, [requete, m.dossiers, m.taches, m.jalons, m.procedures, m.piecesJointes, m.liens, m.registre, m.courriers, m.agents, m.listes, m.evenements, m.periodes, m.moi, fiches, communes, epcis, t?.mesConversations, t?.noms, t?.statut, remplir, m.parametres.suggestions]); // eslint-disable-line react-hooks/exhaustive-deps
}

/** La loupe de la barre du haut, pour qui préfère la souris (ou n'a pas de clavier). */
export function BoutonRecherche({ onOuvrir }: { onOuvrir: (texte?: string) => void }) {
  const rond = <button type="button" className="rond fr-icon-search-line recherche-rond" title="Rechercher partout (Ctrl K)" aria-label="Rechercher partout (Ctrl K)" aria-keyshortcuts="Control+K" onClick={() => onOuvrir()} />;
  if (!__POSTE__) return rond;
  // §RECHERCHE-ENTETE-POSTE — Lot B du logiciel pour Windows : quand l'en-tête a la place (§STYLE-POSTE-RECHERCHE),
  // une vraie barre de recherche remplace la loupe. Un clic ouvre « Rechercher partout » ; une lettre tapée
  // alors qu'elle a le focus (Tab) l'ouvre avec cette lettre.
  return (
    <>
      <button
        type="button"
        className="recherche-entete"
        aria-keyshortcuts="Control+K"
        onClick={() => onOuvrir()}
        onKeyDown={(e) => {
          if (e.key.length === 1 && e.key !== " " && !e.ctrlKey && !e.metaKey && !e.altKey) {
            e.preventDefault();
            onOuvrir(e.key);
          }
        }}
      >
        <span className="fr-icon-search-line fr-icon--sm" aria-hidden="true" />
        <span className="recherche-entete__texte">Rechercher partout…</span>
        <kbd className="recherche-entete__touche" aria-hidden="true">Ctrl K</kbd>
      </button>
      {rond}
    </>
  );
}
