/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §TECHNICIEN-CONSOLE — La console de l'administrateur (Ctrl + K) : toutes les commandes au clavier.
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
import { ouvrirRetour } from "./Retour";
import { lancerVisite } from "./Visite";

const EVENEMENT = "dpm:console";

export function ouvrirConsole() {
  window.dispatchEvent(new Event(EVENEMENT));
}

interface Commande {
  id: string;
  titre: string;
  groupe: string;
  icone: string;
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
    const ouvrir = () => {
      setOuverte(true);
      setRequete("");
      setChoix(0);
      setAConfirmer(null);
      setResultat("");
    };
    const touche = (e: KeyboardEvent) => {
      if (admin && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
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
  }, [admin]);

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
      { id: "visite", groupe: "Outil", titre: "Rejouer la visite guidée", icone: "fr-icon-compass-3-line", lancer: () => { setOuverte(false); lancerVisite(); } },
      { id: "retour", groupe: "Outil", titre: "Un avis, un souci ?", icone: "fr-icon-feedback-line", lancer: () => { setOuverte(false); ouvrirRetour(); } },
      { id: "recharger", groupe: "Outil", titre: "Recharger l'outil (dernière version)", icone: "fr-icon-refresh-line", lancer: () => void rechargerWidget() },
    ];
    return liste;
  }, [admin, m]); // eslint-disable-line react-hooks/exhaustive-deps

  const filtrees = useMemo(() => {
    const mots = normaliser(requete).split(" ").filter(Boolean);
    return commandes.filter((c) => mots.every((x) => normaliser(`${c.groupe} ${c.titre}`).includes(x))).slice(0, 40);
  }, [commandes, requete]);

  if (!ouverte || !admin) return null;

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
      <div className="console" role="dialog" aria-modal="true" aria-label="Console de l'administrateur">
        <div className="console__saisie">
          <span className="fr-icon-terminal-box-line" aria-hidden="true" />
          <input
            ref={champ}
            value={requete}
            placeholder="Tapez une commande (ex. : archiver, en tant que, erreurs…)"
            aria-label="Commande"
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
        <ul className="console__liste" role="listbox" aria-label="Commandes">
          {filtrees.map((c, i) => (
            <li key={c.id} role="option" aria-selected={i === choix}>
              <button type="button" className="console__commande" onMouseEnter={() => setChoix(i)} onClick={() => void executer(c)}>
                <span className={`${c.icone} fr-icon--sm`} aria-hidden="true" />
                <span className="console__titre">{c.titre}</span>
                <span className="console__groupe">{c.groupe}</span>
              </button>
            </li>
          ))}
          {filtrees.length === 0 && <li className="console__vide">Aucune commande ne correspond.</li>}
        </ul>
        <p className="console__pied">
          <kbd className="touche">↑</kbd> <kbd className="touche">↓</kbd> pour choisir · <kbd className="touche">Entrée</kbd> pour lancer · <kbd className="touche">Ctrl K</kbd> pour rouvrir
        </p>
      </div>
    </div>
  );
}
