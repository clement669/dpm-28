/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §TECHNICIEN-CONSOLE — La console de l'administrateur (Ctrl + K) : toutes les commandes au clavier.
 *
 * §RECHERCHE-PARTOUT — Depuis 0.29.0 (lot 19), Ctrl + K (ou la loupe de la barre du haut) est pour
 * tout le monde : « Rechercher partout ». Pages, dossiers, tâches et jalons, écrits, établissements
 * et communes, collègues, conversations, listes, outils, articles d'aide : une seule recherche, sans
 * accents ni majuscules, au clavier. Chacun ne trouve que ce qu'il peut voir ailleurs dans l'outil.
 * Les commandes d'entretien restent réservées à l'administrateur, en fin de liste.
 *
 * Les commandes sensibles demandent une seconde validation et sont consignées au journal. Pour
 * ajouter une commande : une entrée dans la liste, avec son titre, son groupe, son icône, son action
 * (« lancer ») et, si elle est sensible, son texte de confirmation (« confirmer »).
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { useMagasin } from "../donnees/magasin";
import { mettreAJourContenus } from "../donnees/installation";
import { transport } from "../donnees/transport";
import { estAdministrateur, libelleRole, nomAgent } from "../lib/agents";
import { normaliser } from "../donnees/valeurs";
import { rechargerWidget } from "../lib/miseAJour";
import { useResultatsPartout } from "./RecherchePartout";

const EVENEMENT = "dpm:console";

/** Ouvre « Rechercher partout », éventuellement avec un début de texte (barre de l'en-tête du logiciel). */
export function ouvrirConsole(texte = "") {
  window.dispatchEvent(new CustomEvent(EVENEMENT, { detail: texte }));
}

interface Commande {
  id: string;
  titre: string;
  groupe: string;
  icone: string;
  /** 0.29.0 : une précision sous le titre (commune, dossier, rôle…). */
  detail?: string;
  /** Lot K : une suggestion, signalée d'une petite étincelle. */
  suggestion?: boolean;
  /** Texte de confirmation : la commande demande un second « Entrée ». */
  confirmer?: string;
  lancer: () => Promise<string | void> | string | void;
}

/**
 * Console de l'administrateur (Ctrl + K) : toutes les commandes au clavier, avec recherche.
 * Les commandes sensibles demandent une confirmation et sont tracées dans le journal.
 */
export function Console() {
  const m = useMagasin();
  const [ouverte, setOuverte] = useState(false);
  const [requete, setRequete] = useState("");
  const [choix, setChoix] = useState(0);
  const [aConfirmer, setAConfirmer] = useState<Commande | null>(null);
  const [resultat, setResultat] = useState("");
  const champ = useRef<HTMLInputElement>(null);
  const admin = estAdministrateur(m.moiReel);

  useEffect(() => {
    const ouvrir = (e?: Event) => {
      setOuverte(true);
      setRequete(e instanceof CustomEvent && typeof e.detail === "string" ? e.detail : "");
      setChoix(0);
      setAConfirmer(null);
      setResultat("");
    };
    const touche = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        ouvrir();
      }
    };
    window.addEventListener(EVENEMENT, ouvrir);
    document.addEventListener("keydown", touche);
    return () => {
      window.removeEventListener(EVENEMENT, ouvrir);
      document.removeEventListener("keydown", touche);
    };
  }, []);

  useEffect(() => {
    if (ouverte) window.setTimeout(() => champ.current?.focus(), 30);
  }, [ouverte]);

  const trace = (commande: string, detail: string) =>
    m.ecrire([["AddRecord", "Historique", null, { TableCible: "Technicien", Ligne: 0, Champ: commande, Avant: "", Apres: detail, Quand: Math.floor(Date.now() / 1000) }]]);

  const commandes = useMemo<Commande[]>(() => {
    if (!admin) return [];
    const aller = (hash: string) => () => {
      window.location.hash = hash;
      setOuverte(false);
    };
    const liste: Commande[] = [
      { id: "accueil", groupe: "Aller à", titre: "Accueil", icone: "fr-icon-home-4-line", lancer: aller("#/") },
      { id: "dossiers", groupe: "Aller à", titre: "Mes dossiers", icone: "fr-icon-folder-2-line", lancer: aller("#/mes-dossiers") },
      { id: "indicateurs", groupe: "Aller à", titre: "Indicateurs", icone: "fr-icon-line-chart-line", lancer: aller("#/indicateurs") },
      { id: "equipe", groupe: "Aller à", titre: "Gérer l'équipe", icone: "fr-icon-team-line", lancer: aller("#/equipe") },
      { id: "annuaire", groupe: "Aller à", titre: "Annuaire", icone: "fr-icon-booklet-line", lancer: aller("#/annuaire") },
      { id: "carte", groupe: "Aller à", titre: "Carte", icone: "fr-icon-road-map-line", lancer: aller("#/carte") },
      { id: "organigramme", groupe: "Aller à", titre: "Organigramme", icone: "fr-icon-community-line", lancer: aller("#/organigramme") },
      { id: "courriers", groupe: "Aller à", titre: "Courriers (publipostage)", icone: "fr-icon-mail-line", lancer: aller("#/courriers") },
      { id: "registre", groupe: "Aller à", titre: "Registre du courrier départ", icone: "fr-icon-draft-line", lancer: aller("#/registre") },
      { id: "documents", groupe: "Aller à", titre: "Documents (rédaction à plusieurs)", icone: "fr-icon-article-line", lancer: aller("#/documents") },
      { id: "classeurs", groupe: "Aller à", titre: "Classeurs (Calculer, le tableur)", icone: "fr-icon-table-line", lancer: aller("#/classeurs") },
      { id: "procedures", groupe: "Aller à", titre: "Procédures", icone: "fr-icon-survey-line", lancer: aller("#/procedures") },
      { id: "correcteur", groupe: "Aller à", titre: "Le correcteur (règles, dictionnaire, contestations)", icone: "fr-icon-quill-pen-line", lancer: aller("#/correcteur") },
      { id: "aide", groupe: "Aller à", titre: "Aide et documentation", icone: "fr-icon-book-2-line", lancer: aller("#/aide") },
      ...[
        ["retours", "Retours de l'équipe", "fr-icon-feedback-line"],
        ["erreurs", "Journal des erreurs", "fr-icon-bug-line"],
        ["usage", "Statistiques d'usage", "fr-icon-fire-line"],
        ["archives", "Archiver une année scolaire", "fr-icon-archive-line"],
        ["export", "Exporter les données (Excel, PDF)", "fr-icon-file-download-line"],
      ].map(([id, titre, icone]) => ({ id: `t-${id}`, groupe: "Espace technicien", titre, icone, lancer: aller(`#/technicien/${id}`) })),
      ...(m.enTantQue
        ? [{ id: "moi", groupe: "En tant que", titre: "Revenir à mon compte", icone: "fr-icon-arrow-go-back-line", lancer: () => { m.voirEnTantQue(null); setOuverte(false); } }]
        : m.agents
            .filter((a) => a.actif && a.id !== m.moiReel?.id)
            .map((a) => ({ id: `etq-${a.id}`, groupe: "En tant que", titre: `Voir l'outil en tant que ${nomAgent(a)} (${libelleRole(a)})`, icone: "fr-icon-eye-line", lancer: () => { m.voirEnTantQue(a.id); setOuverte(false); } }))),
      {
        id: "purge-notifs",
        groupe: "Entretien",
        titre: "Effacer les notifications lues de plus de 30 jours (toute l'équipe)",
        icone: "fr-icon-delete-bin-line",
        confirmer: "Les notifications lues depuis plus de 30 jours seront effacées pour tout le monde.",
        lancer: async () => {
          const limite = Date.now() / 1000 - 30 * 86400;
          const ids = m.notifications.filter((n) => n.lue && n.creeLe < limite).map((n) => n.id);
          if (ids.length) await m.ecrire([["BulkRemoveRecord", "Notifications", ids]]);
          await trace("purge notifications", `${ids.length} effacées`);
          return `${ids.length} notification${ids.length > 1 ? "s effacées" : " effacée"}.`;
        },
      },
      {
        id: "contenus",
        groupe: "Entretien",
        titre: "Ajouter les contenus livrés avec la version (blagues…)",
        icone: "fr-icon-refresh-line",
        lancer: async () => ((await mettreAJourContenus(m.configuration)) ? (await m.recharger(), "Contenus ajoutés.") : "Tout est déjà à jour."),
      },
      {
        id: "verifier",
        groupe: "Entretien",
        titre: "Vérifier les références orphelines (tâches, jalons, situations sans dossier)",
        icone: "fr-icon-search-line",
        lancer: () => {
          const ids = new Set(m.dossiers.map((d) => d.id));
          const t = m.taches.filter((x) => !ids.has(x.dossier)).length;
          const j = m.jalons.filter((x) => !ids.has(x.dossier)).length;
          const s = m.situations.filter((x) => !ids.has(x.dossier)).length;
          return t + j + s ? `Orphelins : ${t} tâche(s), ${j} jalon(s), ${s} situation(s). À examiner dans Grist.` : "Aucune référence orpheline. 👌";
        },
      },
      {
        id: "tables",
        groupe: "Entretien",
        titre: "Compter les lignes de chaque table",
        icone: "fr-icon-archive-line",
        lancer: async () => {
          const tables = await transport.listerTables();
          const n = await Promise.all(tables.filter((t) => !t.startsWith("_")).map(async (t) => `${t} : ${(await transport.lireTable(t)).length}`));
          return n.join(" · ");
        },
      },
      // La visite guidée et « Un avis, un souci ? » sont dans Rechercher partout, pour tout le monde (0.29.6).
      { id: "recharger", groupe: "Outil", titre: "Recharger l'outil (dernière version)", icone: "fr-icon-refresh-line", lancer: () => void rechargerWidget() },
    ];
    return liste;
  }, [admin, m]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!ouverte) return null;
  return <Palette commandes={commandes} admin={admin} requete={requete} setRequete={setRequete} choix={choix} setChoix={setChoix} aConfirmer={aConfirmer} setAConfirmer={setAConfirmer} resultat={resultat} setResultat={setResultat} champ={champ} fermer={() => setOuverte(false)} />;
}

/**
 * La palette elle-même, montée seulement quand elle est ouverte : les sources (l'annuaire, par
 * exemple) ne se chargent qu'à ce moment-là.
 */
function Palette({
  commandes, admin, requete, setRequete, choix, setChoix, aConfirmer, setAConfirmer, resultat, setResultat, champ, fermer,
}: {
  commandes: Commande[];
  admin: boolean;
  requete: string;
  setRequete: (s: string) => void;
  choix: number;
  setChoix: (f: number | ((c: number) => number)) => void;
  aConfirmer: Commande | null;
  setAConfirmer: (c: Commande | null) => void;
  resultat: string;
  setResultat: (s: string) => void;
  champ: React.RefObject<HTMLInputElement | null>;
  fermer: () => void;
}) {
  const setOuverte = (o: boolean) => !o && fermer();
  const partout = useResultatsPartout(requete, fermer, (texte) => {
    setRequete(texte);
    setChoix(0);
    champ.current?.focus();
  });
  const filtrees = useMemo(() => {
    const mots = normaliser(requete).split(" ").filter(Boolean);
    const adm = admin && mots.length ? commandes.filter((c) => mots.every((x) => normaliser(`${c.groupe} ${c.titre}`).includes(x))).map((c) => ({ ...c, groupe: `Administration · ${c.groupe}` })) : [];
    return [...partout, ...adm].slice(0, 60);
  }, [commandes, requete, partout, admin]);
  // L'élément choisi au clavier reste visible.
  useEffect(() => {
    if (filtrees[choix]) document.getElementById(`console-${filtrees[choix].id}`)?.scrollIntoView({ block: "nearest" });
  }, [choix, filtrees]);

  const executer = async (c: Commande) => {
    if (c.confirmer && aConfirmer?.id !== c.id) {
      setAConfirmer(c);
      return;
    }
    setAConfirmer(null);
    try {
      const r = await c.lancer();
      if (typeof r === "string") setResultat(r);
    } catch (e) {
      setResultat(`Échec : ${e instanceof Error ? e.message : String(e)}`);
    }
  };

  return (
    <div className="console-fond" onMouseDown={(e) => e.target === e.currentTarget && setOuverte(false)}>
      <div className="console" role="dialog" aria-modal="true" aria-label="Rechercher partout">
        <div className="console__saisie">
          <span className="fr-icon-search-line" aria-hidden="true" />
          <input
            ref={champ}
            value={requete}
            placeholder={admin ? "Un dossier, une école, un collègue, une page… ou une commande" : "Un dossier, une école, un collègue, une page…"}
            aria-label="Rechercher partout"
            role="combobox"
            aria-expanded="true"
            aria-controls="console-liste"
            aria-activedescendant={filtrees[choix] ? `console-${filtrees[choix].id}` : undefined}
            onChange={(e) => {
              setRequete(e.target.value);
              setChoix(0);
              setAConfirmer(null);
            }}
            onKeyDown={(e) => {
              if (e.key === "Escape") setOuverte(false);
              if (e.key === "ArrowDown") { e.preventDefault(); setChoix((c) => Math.min(filtrees.length - 1, c + 1)); }
              if (e.key === "ArrowUp") { e.preventDefault(); setChoix((c) => Math.max(0, c - 1)); }
              if (e.key === "Enter" && filtrees[choix]) void executer(filtrees[choix]);
            }}
          />
          <kbd className="touche">Échap</kbd>
        </div>
        {aConfirmer && (
          <p className="console__confirmation" role="alert">
            <span className="fr-icon-alert-line fr-icon--sm" aria-hidden="true" /> {aConfirmer.confirmer} Appuyez de nouveau sur <kbd className="touche">Entrée</kbd> pour confirmer.
          </p>
        )}
        {resultat && <p className="console__resultat" role="status">{resultat}</p>}
        <ul className="console__liste" id="console-liste" role="listbox" aria-label="Résultats">
          {filtrees.map((c, i) => (
            // 0.29.4 : l'option elle-même reçoit le clic (pas de bouton dans une option, RGAA 7.1).
            <li key={c.id} id={`console-${c.id}`} role="option" aria-selected={i === choix} className={i === 0 || filtrees[i - 1].groupe !== c.groupe ? "console__debut-groupe" : undefined} data-groupe={i === 0 || filtrees[i - 1].groupe !== c.groupe ? c.groupe : undefined}>
              <div className={`console__commande${c.suggestion ? " console__commande--suggestion" : ""}`} onMouseEnter={() => setChoix(i)} onClick={() => void executer(c)}>
                <span className={`${c.icone} fr-icon--sm console__icone`} aria-hidden="true" />
                <span className="console__textes">
                  <span className="console__titre">{c.titre}</span>
                  {c.detail && (
                    <span className="console__detail">
                      {c.suggestion && <span className="fr-icon-sparkling-2-line fr-icon--xs console__etincelle" aria-hidden="true" />}
                      {c.detail}
                    </span>
                  )}
                </span>
                {i === choix && <kbd className="touche console__entree" aria-hidden="true">Entrée</kbd>}
              </div>
            </li>
          ))}
          {filtrees.length === 0 && <li className="console__vide">{requete.trim() ? "Rien trouvé. Essayez un autre mot, ou une partie du nom." : "Tapez quelques lettres."}</li>}
        </ul>
        <p className="console__pied">
          <kbd className="touche">↑</kbd> <kbd className="touche">↓</kbd> pour choisir · <kbd className="touche">Entrée</kbd> pour ouvrir · <kbd className="touche">Ctrl K</kbd> de partout
        </p>
      </div>
    </div>
  );
}
