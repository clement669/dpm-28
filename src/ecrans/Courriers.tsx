/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §COURRIERS-PAGE — Lot 16 : les courriers (publipostage), en trois étapes.
 *
 *   1. Destinataires : on choisit dans l'annuaire, avec des filtres (circonscription, secteur de
 *      collège, bassin, statut, nature) ; pour les établissements, on peut écrire plutôt au maire
 *      de chaque commune, avec la liste de ses établissements (§COURRIERS-PAR-COMMUNE).
 *   2. Courrier : rédigé dans l'éditeur (§COURRIERS-EDITEUR), sur une feuille qui ressemble à la
 *      lettre qui sortira, ou à partir d'un modèle Word maison (§COURRIERS-WORD).
 *   3. Aperçu et envoi : lettre par lettre, avec les alertes utiles ; puis un fichier Word unique
 *      (une lettre par destinataire), les courriels un par un, ou, pour qui préfère, le publipostage
 *      de Word à l'ancienne (document principal et base Excel, §COURRIERS-WORD-CLASSIQUE).
 *
 * Le travail en cours est gardé sur le poste à chaque frappe (principe 15 : rien ne se perd) ; les
 * modèles, eux, se rangent dans Grist pour toute l'équipe (table Courriers, §SCHEMA-COURRIERS).
 * Ce fichier est chargé à part, à la première visite de la page : l'éditeur pèse son poids, et il
 * n'y a aucune raison de le faire payer à qui ouvre l'outil pour poser un congé.
 */
import type { Editor } from "@tiptap/core";
import { useListesEtablissements } from "../hooks/useReperes";
import { gagnerXp } from "../technique/experience";
import { ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BoutonAide } from "../components/Aide";
import { Bloc, ContexteEditeur, ContexteFixe, CLE_EXPEDITEUR, CLE_LIEU, EditeurContexte, EditeurRiche, EXPEDITEUR_PAR_DEFAUT, FenetreEnTete, LIEU_PAR_DEFAUT, PaletteChamps, Ruban } from "../components/EditeurCourrier";
import { ModeleWordInteractif } from "../components/ModeleWordInteractif";
import { reconnaitre, remplacerDansTexte } from "../lib/reconnaissance";
import { EnvoiCourriels } from "../components/EnvoiCourriels";
import { BadgeEtat, FenetreEnregistrer, useRegistre } from "../components/Registre";
import { resumeDestinataires } from "../lib/registre";
import { resumeRemarques, useCorrecteur, useEtatCorrecteur } from "../components/Correcteur";
import { Mention, Remarque, verifierMentions } from "../lib/redaction";
import { Fenetre } from "../components/Fenetre";
import { useMagasin } from "../donnees/magasin";
import { ModeleCourrier } from "../donnees/modele";
import { transport } from "../donnees/transport";
import { estAdministrateur, nomAgent, trouverAgent } from "../lib/agents";
import { CATEGORIES, Categorie, Fiche, formuleAppel } from "../lib/annuaire";
import { horodatage } from "../lib/dates";
import {
  bilan, CHAMPS, champsInconnus, cleChamp, composerDestinataires, Correspondances, Destinataire, filtrer, Filtres, FILTRES_VIDES, fusionner, jetonsDe, lireTexteRiche, nomFichier, OptionsFusion,
  sansMiseEnForme, suggestion, tableBase, typographie, Zones,
} from "../lib/publipostage";
import { zonesDepuisAnnuaire, zonesSecteurs } from "../lib/secteurs";
import { apercuTexte, assembler, CourrierSimple, documentDeFusion, docxModele, ErreurWord, lireModele, modeleIntegre, ModeleWord, octetsModele } from "../lib/word";
import { BulleSuivi, EnTeteCourrier, FenetrePapierEnTete, lignesDuSuivi } from "../components/VueEnTete";
import { aujourdhuiIso, CLE_PAPIER, ligneDate, lirePapier, PapierEnTete } from "../lib/papierEnTete";
import { enTeteSeul, ImageWord } from "../lib/exportWord";
import { octetsImage } from "../technique/images";
import { lienVers } from "../navigation";
import { actualiserAnnuaire, useAnnuaireOfficiel } from "../technique/annuaire";
import { classeur, telecharger } from "../technique/xlsx";
import { useFichesAnnuaire } from "./Annuaire";

const TYPE_DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

// ---------------------------------------------------------------------------
// Le brouillon, gardé sur le poste

/** §COURRIERS-BROUILLON — Tout ce qu'on a choisi et écrit, gardé sur le poste à chaque changement. */
interface Brouillon {
  etape: 1 | 2 | 3;
  filtres: Filtres;
  choisis: string[];
  parCommune: boolean;
  source: "Texte" | "Word";
  /** Modèle de l'équipe d'où l'on est parti (0 : aucun). */
  modeleId: number;
  titre: string;
  objet: string;
  texte: string;
  signature: string;
  maireAuMasculin: boolean;
  correspondances: Correspondances;
  /** Courriels déjà ouverts (envoi un par un). */
  ouverts: string[];
  /** Version 0.20.0 : la ligne du registre du courrier départ (0 : pas encore enregistré). */
  registre: number;
  /** 0.48.0 : les agents qui suivent l'affaire (absent : soi-même), et le bloc retouché à la main. */
  suivis?: string[];
  suiviTexte?: string | null;
}

/** L'en-tête du papier de la division (§COURRIERS-ENTETE), prêt pour la feuille et pour Word. */
interface EnTeteFeuille {
  papier: PapierEnTete;
  suivi: string[];
  date: string;
  word: CourrierSimple["enTete"];
  onSuivi: (ancre: HTMLElement) => void;
  onPapier: () => void;
}

// Une ligne vide entre l'appel et la formule de politesse : c'est là qu'on écrit.
const TEXTE_DE_DEPART = "«Formule d'appel»,\n\nJe vous prie d'agréer, «Formule d'appel», l'expression de ma considération distinguée.";

const NEUF: Brouillon = {
  etape: 1,
  filtres: FILTRES_VIDES,
  choisis: [],
  parCommune: false,
  source: "Texte",
  modeleId: 0,
  titre: "",
  objet: "",
  texte: TEXTE_DE_DEPART,
  signature: "",
  maireAuMasculin: false,
  correspondances: {},
  ouverts: [],
  registre: 0,
};

function lireBrouillon(cle: string): Brouillon {
  try {
    const v = JSON.parse(localStorage.getItem(cle) ?? "null") as Partial<Brouillon> | null;
    if (v && typeof v === "object") return { ...NEUF, ...v, filtres: { ...FILTRES_VIDES, ...(v.filtres ?? {}) } };
  } catch {
    // Brouillon illisible ou stockage refusé : on repart de zéro, sans drame.
  }
  return NEUF;
}

function useBrouillon(cle: string): [Brouillon, (maj: Partial<Brouillon>) => void, number | null, () => void] {
  const [b, setB] = useState<Brouillon>(() => lireBrouillon(cle));
  const [garde, setGarde] = useState<number | null>(null);
  useEffect(() => {
    const t = window.setTimeout(() => {
      try {
        localStorage.setItem(cle, JSON.stringify(b));
        setGarde(Date.now());
      } catch {
        // Stockage plein ou refusé : le brouillon vit le temps de la page.
      }
    }, 400);
    return () => window.clearTimeout(t);
  }, [b, cle]);
  const maj = useCallback((m: Partial<Brouillon>) => setB((x) => ({ ...x, ...m })), []);
  const remettre = useCallback(() => setB({ ...NEUF }), []);
  return [b, maj, garde, remettre];
}

const heure = (ms: number) => {
  const d = new Date(ms);
  return `${d.getHours()} h ${String(d.getMinutes()).padStart(2, "0")}`;
};

// ---------------------------------------------------------------------------
// La page

export default function Courriers() {
  const m = useMagasin();
  const officiel = useAnnuaireOfficiel();
  const fiches = useFichesAnnuaire();
  const [b, maj, garde, remettre] = useBrouillon(`dpm.courriers.${m.moiReel?.email ?? "?"}`);
  const date = useMemo(() => new Date(), []);
  const { numeros, signataires } = useRegistre();
  const reference = b.registre ? (numeros.get(b.registre) ?? "") : "";
  const options: OptionsFusion = useMemo(() => ({ maireAuMasculin: b.maireAuMasculin, date, reference }), [b.maireAuMasculin, date, reference]);

  // Le modèle Word chargé (jamais gardé dans le brouillon : il peut peser lourd).
  const [word, setWord] = useState<{ nom: string; octets: Uint8Array; modele: ModeleWord; nouveau: boolean } | null>(null);
  const [erreurWord, setErreurWord] = useState("");
  const [chargementWord, setChargementWord] = useState(false);

  const modeleEquipe = m.courriers.find((x) => x.id === b.modeleId);

  // Le ruban et les panneaux restent collés sous la barre du haut : on mesure sa hauteur réelle.
  useEffect(() => {
    const barre = document.querySelector<HTMLElement>(".barre");
    if (!barre) return;
    const o = new ResizeObserver(() => document.documentElement.style.setProperty("--hauteur-barre", `${barre.offsetHeight}px`));
    o.observe(barre);
    return () => o.disconnect();
  }, []);

  // Un brouillon parti d'un modèle Word de l'équipe : on recharge le fichier à l'ouverture.
  useEffect(() => {
    if (b.source !== "Word" || word || !modeleEquipe?.fichier || chargementWord) return;
    void chargerWordEquipe(modeleEquipe);
  }, [b.source, modeleEquipe?.fichier]); // eslint-disable-line react-hooks/exhaustive-deps

  async function chargerWordEquipe(x: ModeleCourrier) {
    setChargementWord(true);
    setErreurWord("");
    try {
      const octets = new Uint8Array(await (await transport.lireFichier(x.fichier)).arrayBuffer());
      setWord({ nom: x.nomFichier || "modèle.docx", octets, modele: lireModele(octets), nouveau: false });
    } catch (e) {
      setErreurWord(e instanceof ErreurWord ? e.message : `Le modèle Word n'a pas pu être lu depuis le document Grist (${e instanceof Error ? e.message : String(e)}).`);
    } finally {
      setChargementWord(false);
    }
  }

  // Les destinataires.
  const zones: Zones = useMemo(() => {
    const annees = [...new Set(m.secteurs.map((s) => s.annee))].sort().reverse();
    return {
      secteurs: annees[0] ? zonesSecteurs(m.secteurs, annees[0], fiches.filter((f) => f.categorie === "college")) : new Map(),
      circonscriptions: zonesDepuisAnnuaire(fiches, "circonscription"),
      bassins: zonesDepuisAnnuaire(fiches, "bassin"),
    };
  }, [m.secteurs, fiches]);
  const choisies = useMemo(() => {
    const s = new Set(b.choisis);
    return fiches.filter((f) => s.has(f.cle));
  }, [fiches, b.choisis]);
  const { destinataires, sansMairie } = useMemo(() => composerDestinataires(choisies, fiches, b.parCommune), [choisies, fiches, b.parCommune]);
  const [indice, setIndice] = useState(0);
  // Les étiquettes montrent le nom du champ, ou sa valeur pour le destinataire en cours.
  const [valeursAffichees, setValeursAffichees] = useState(false);
  const courant = destinataires[Math.min(indice, destinataires.length - 1)] ?? null;

  // L'en-tête commun.
  const expediteur = m.configuration[CLE_EXPEDITEUR] ?? EXPEDITEUR_PAR_DEFAUT;
  const lieu = m.configuration[CLE_LIEU] ?? LIEU_PAR_DEFAUT;
  const [enTete, setEnTete] = useState(false);

  // 0.48.0 (§COURRIERS-ENTETE) : dès que le papier à en-tête de la division a son bloc-marque, les
  // courriers le prennent, comme les documents de « Rédiger » ; sinon, l'ancien en-tête en texte.
  const papier = useMemo(() => lirePapier(m.configuration[CLE_PAPIER]), [m.configuration]);
  const [imageBloc, setImageBloc] = useState<ImageWord | null>(null);
  const pieceBloc = papier.blocMarque?.piece ?? 0;
  useEffect(() => {
    if (!pieceBloc) return;
    let vivant = true;
    octetsImage(pieceBloc).then((x) => vivant && setImageBloc(x)).catch(() => undefined);
    return () => { vivant = false; };
  }, [pieceBloc]);
  const suivis = b.suivis ?? (m.moi ? [m.moi.email] : []);
  const attrsSuivi = { date: "", ville: "", suivis, suiviTexte: b.suiviTexte ?? null, service: null };
  const suivi = lignesDuSuivi(attrsSuivi, papier, m.agents);
  const [bulleSuivi, setBulleSuivi] = useState<HTMLElement | null>(null);
  const [fenetrePapier, setFenetrePapier] = useState(false);
  const cleSuivi = suivi.join("\n");
  const enTeteFeuille: EnTeteFeuille | null = useMemo(() => {
    if (!papier.blocMarque) return null;
    const word = enTeteSeul(
      { service: papier.service, suivi, date: `${papier.ville}, le «Date»`, blocMarque: { ...papier.blocMarque, largeur: papier.largeurBloc }, mention: papier.mentionBloc, adresse: ["«Adresse postale»"] },
      imageBloc,
      2,
    );
    return { papier, suivi, date: ligneDate(papier.ville, aujourdhuiIso(date)), word, onSuivi: setBulleSuivi, onPapier: () => setFenetrePapier(true) };
  }, [papier, cleSuivi, imageBloc, date]); // eslint-disable-line react-hooks/exhaustive-deps

  // Les textes en jeu, pour le bilan et les champs inconnus.
  const textes = b.source === "Word" ? (word ? [word.modele.jetons.join(" ")] : []) : [b.objet, b.texte, b.signature];
  const inconnus = champsInconnus(textes, b.correspondances);
  const leBilan = useMemo(() => bilan(textes, destinataires, options, b.correspondances), [textes.join("\u0000"), destinataires, options, b.correspondances]); // eslint-disable-line react-hooks/exhaustive-deps

  const contexte: ContexteEditeur = {
    correspondances: b.correspondances,
    valeurs: valeursAffichees,
    destinataire: courant,
    options,
    onCorrespondance: (nom, cible) => maj({ correspondances: { ...b.correspondances, [cleChamp(nom)]: cible ?? "" } }),
  };
  if (!fiches.length) return <AttenteAnnuaire enCours={officiel.enCours} />;

  const pret = destinataires.length > 0 && (b.source === "Texte" ? b.texte.trim().length > 0 : !!word);

  return (
    <EditeurContexte.Provider value={contexte}>
      <div className="entete-page entete-page--actions">
        <div>
          <h1 className="titre-page fr-mb-1w">Courriers <BoutonAide cible="courriers" /></h1>
          <p className="texte-intro texte-discret fr-mb-0">Un même courrier, personnalisé pour chaque école, établissement ou mairie : formules d'appel, adresses et accords se règlent tout seuls.</p>
        </div>
        <div className="entete-page__boutons">
          <EtatBrouillon garde={garde} />
          <button type="button" className="fr-btn fr-btn--tertiary fr-icon-file-add-line fr-btn--icon-left" onClick={() => { remettre(); setWord(null); setIndice(0); }}>
            Nouveau courrier
          </button>
        </div>
      </div>

      <Etapes etape={b.etape} onEtape={(e) => maj({ etape: e })} pret={{ 2: destinataires.length > 0, 3: pret }} />

      {b.etape === 1 && (
        <EtapeDestinataires
          fiches={fiches}
          zones={zones}
          b={b}
          maj={maj}
          nb={destinataires.length}
          sansMairie={sansMairie}
          options={options}
        />
      )}

      {b.etape === 2 && (
        <EtapeCourrier
          fiches={fiches}
          b={b}
          maj={maj}
          word={word}
          setWord={setWord}
          erreurWord={erreurWord}
          setErreurWord={setErreurWord}
          chargementWord={chargementWord}
          onChargerEquipe={chargerWordEquipe}
          expediteur={expediteur}
          lieu={lieu}
          date={date}
          destinataires={destinataires}
          indice={indice}
          setIndice={setIndice}
          inconnus={inconnus}
          onEnTete={() => (enTeteFeuille ? setFenetrePapier(true) : setEnTete(true))}
          enTete={enTeteFeuille}
          valeurs={valeursAffichees}
          setValeurs={setValeursAffichees}
        />
      )}

      {b.etape === 3 && (
        <EtapeEnvoi
          b={b}
          maj={maj}
          word={word}
          expediteur={expediteur}
          lieu={lieu}
          date={date}
          destinataires={destinataires}
          indice={indice}
          setIndice={setIndice}
          options={options}
          bilan={leBilan}
          inconnus={inconnus}
          enTete={enTeteFeuille}
        />
      )}

      <nav className="courriers-navigation" aria-label="Étapes">
        {b.etape > 1 ? (
          <button type="button" className="fr-btn fr-btn--secondary fr-icon-arrow-left-line fr-btn--icon-left" onClick={() => maj({ etape: (b.etape - 1) as 1 | 2 })}>
            {b.etape === 2 ? "Destinataires" : "Courrier"}
          </button>
        ) : <span />}
        {b.etape < 3 && (
          <button
            type="button"
            className="fr-btn fr-icon-arrow-right-line fr-btn--icon-right"
            disabled={b.etape === 1 ? !destinataires.length : !pret}
            onClick={() => maj({ etape: (b.etape + 1) as 2 | 3 })}
          >
            {b.etape === 1 ? `Écrire le courrier${destinataires.length ? ` (${destinataires.length} destinataire${destinataires.length > 1 ? "s" : ""})` : ""}` : "Aperçu et envoi"}
          </button>
        )}
      </nav>

      {bulleSuivi && (
        <BulleSuivi
          ancre={bulleSuivi}
          a={attrsSuivi}
          papier={papier}
          onFermer={() => setBulleSuivi(null)}
          onChanger={(x) => maj({ ...(x.suivis ? { suivis: x.suivis } : {}), ...("suiviTexte" in x ? { suiviTexte: x.suiviTexte ?? null } : {}) })}
          onReglages={() => { setBulleSuivi(null); setFenetrePapier(true); }}
        />
      )}
      {fenetrePapier && <FenetrePapierEnTete onFermer={() => setFenetrePapier(false)} />}
      {enTete && (
        <FenetreEnTete
          expediteur={expediteur}
          lieu={lieu}
          onFermer={() => setEnTete(false)}
          onEnregistrer={async (e, l) => {
            await m.configurer(CLE_EXPEDITEUR, e);
            await m.configurer(CLE_LIEU, l);
          }}
        />
      )}
    </EditeurContexte.Provider>
  );
}

// ---------------------------------------------------------------------------
// Petits morceaux communs

function EtatBrouillon({ garde }: { garde: number | null }) {
  if (!garde) return null;
  return (
    <p className="etat-brouillon fr-text--xs fr-mb-0" role="status" title="Le courrier en cours est gardé sur ce poste : vous le retrouverez en revenant, même après avoir fermé l'outil.">
      <span className="fr-icon-save-3-line fr-icon--sm" aria-hidden="true" /> Gardé sur ce poste à {heure(garde)}
    </p>
  );
}

function AttenteAnnuaire({ enCours }: { enCours: boolean }) {
  return (
    <>
      <h1 className="titre-page fr-mb-1w">Courriers <BoutonAide cible="courriers" /></h1>
      {enCours ? (
        <ul className="annuaire-liste annuaire-liste--attente" aria-busy="true" aria-label="Chargement de l'annuaire">
          {Array.from({ length: 5 }, (_, i) => <li key={i} className="ligne-annuaire ligne-annuaire--fantome" />)}
        </ul>
      ) : (
        <section className="bloc etat-vide-illustre">
          <span className="etat-vide-illustre__icone fr-icon-wifi-line" aria-hidden="true" />
          <p className="fr-mb-1w"><strong>L'annuaire n'a pas pu être chargé.</strong></p>
          <p className="texte-discret fr-mb-2w">Les courriers partent de l'annuaire : sans lui, pas de destinataires. Réessayez dans un instant.</p>
          <button type="button" className="fr-btn fr-btn--secondary" onClick={() => void actualiserAnnuaire(true)}>Réessayer</button>
        </section>
      )}
    </>
  );
}

const TITRES_ETAPES = { 1: "Destinataires", 2: "Courrier", 3: "Aperçu et envoi" } as const;

/** Les trois étapes : le repère du DSFR, et des onglets pour y revenir d'un clic. */
function Etapes({ etape, onEtape, pret }: { etape: 1 | 2 | 3; onEtape: (e: 1 | 2 | 3) => void; pret: Record<2 | 3, boolean> }) {
  return (
    <div className="courriers-etapes">
      <div className="fr-stepper fr-mb-0">
        <h2 className="fr-stepper__title">
          {TITRES_ETAPES[etape]}
          <span className="fr-stepper__state">Étape {etape} sur 3</span>
        </h2>
        <div className="fr-stepper__steps" data-fr-current-step={etape} data-fr-steps="3" />
      </div>
      <ol className="courriers-etapes__onglets">
        {([1, 2, 3] as const).map((e) => (
          <li key={e}>
            <button type="button" className={e === etape ? "est-actif" : ""} aria-current={e === etape ? "step" : undefined} disabled={e > 1 && !pret[e as 2 | 3] && e > etape} onClick={() => onEtape(e)}>
              <span className="courriers-etapes__numero" aria-hidden="true">{e}</span> {TITRES_ETAPES[e]}
            </button>
          </li>
        ))}
      </ol>
    </div>
  );
}

/** ◀ 3 / 42 ▶, avec la liste déroulante des destinataires. */
function NavigationDestinataires({ destinataires, indice, setIndice }: { destinataires: Destinataire[]; indice: number; setIndice: (i: number) => void }) {
  if (!destinataires.length) return <span className="fr-text--sm texte-discret">Aucun destinataire choisi</span>;
  const i = Math.min(indice, destinataires.length - 1);
  return (
    <div className="navigation-destinataires">
      <button type="button" className="ruban__bouton" aria-label="Destinataire précédent" title="Destinataire précédent" disabled={i === 0} onClick={() => setIndice(i - 1)}>
        <span className="fr-icon-arrow-left-s-line fr-icon--sm" aria-hidden="true" />
      </button>
      <select className="navigation-destinataires__liste" aria-label="Voir le courrier de" value={i} onChange={(e) => setIndice(Number(e.target.value))}>
        {destinataires.map((d, k) => <option key={d.cle} value={k}>{k + 1}. {d.fiche.nom}</option>)}
      </select>
      <span className="navigation-destinataires__compte fr-text--xs" aria-hidden="true">{i + 1} / {destinataires.length}</span>
      <button type="button" className="ruban__bouton" aria-label="Destinataire suivant" title="Destinataire suivant" disabled={i >= destinataires.length - 1} onClick={() => setIndice(i + 1)}>
        <span className="fr-icon-arrow-right-s-line fr-icon--sm" aria-hidden="true" />
      </button>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Étape 1 : les destinataires

const LIBELLES: Record<Categorie, [string, string]> = {
  ecole: ["école", "écoles"],
  college: ["collège", "collèges"],
  lycee: ["lycée", "lycées"],
  autre: ["service", "services"],
  mairie: ["mairie", "mairies"],
};
const pluriel = (n: number, c: Categorie) => `${n} ${LIBELLES[c][n > 1 ? 1 : 0]}`;

/** §COURRIERS-ETAPE-DESTINATAIRES */
function EtapeDestinataires({ fiches, zones, b, maj, nb, sansMairie, options }: { fiches: Fiche[]; zones: Zones; b: Brouillon; maj: (x: Partial<Brouillon>) => void; nb: number; sansMairie: Fiche[]; options: OptionsFusion }) {
  const f = b.filtres;
  const setF = (x: Partial<Filtres>) => maj({ filtres: { ...f, ...x } });
  // 0.26.2 : une de mes listes comme filtre (§REPERES).
  const listes = useListesEtablissements(fiches);
  const dansListe = listes.find((l) => String(l.id) === f.liste)?.cles;
  const visibles = useMemo(() => filtrer(fiches, f, zones, dansListe).sort((a, c) => a.commune.localeCompare(c.commune, "fr") || a.nom.localeCompare(c.nom, "fr")), [fiches, f, zones, dansListe]);
  const choisis = useMemo(() => new Set(b.choisis), [b.choisis]);
  const cochesVisibles = visibles.filter((x) => choisis.has(x.cle)).length;
  const [nombre, setNombre] = useState(150);
  useEffect(() => setNombre(150), [f]);

  const options_ = useMemo(() => {
    const unique = (l: string[]) => [...new Set(l.filter(Boolean))].sort((a, c) => a.localeCompare(c, "fr", { numeric: true }));
    const secteurs = new Map<string, string>();
    for (const l of zones.secteurs.values()) for (const z of l) secteurs.set(z.cle, z.libelle);
    return {
      circonscriptions: unique(fiches.filter((x) => x.categorie === "ecole").map((x) => x.circonscription)),
      bassins: unique(fiches.map((x) => x.bassin)),
      secteurs: [...secteurs].sort((a, c) => a[1].localeCompare(c[1], "fr")),
      natures: unique(fiches.filter((x) => x.categorie === f.categorie).map((x) => x.nature)),
    };
  }, [fiches, zones, f.categorie]);

  const filtresActifs = !!(f.circonscription || f.bassin || f.secteur || f.statut || f.nature || f.recherche || f.liste);
  const basculer = (cle: string) => maj({ choisis: choisis.has(cle) ? b.choisis.filter((x) => x !== cle) : [...b.choisis, cle] });
  const toutCocher = () => maj({ choisis: [...new Set([...b.choisis, ...visibles.map((x) => x.cle)])] });
  const toutDecocher = () => {
    const v = new Set(visibles.map((x) => x.cle));
    maj({ choisis: b.choisis.filter((x) => !v.has(x)) });
  };
  const parCategorie = CATEGORIES.map((c) => ({ c, n: fiches.filter((x) => x.categorie === c.id && choisis.has(x.cle)).length })).filter((x) => x.n);
  const sansCivilite = fiches.filter((x) => choisis.has(x.cle) && !x.responsable?.civilite).length;

  return (
    <div className="courriers-destinataires">
      <div className="courriers-destinataires__principal">
        <ul className="fr-tags-group filtres-annuaire" aria-label="À qui écrivez-vous ?">
          {CATEGORIES.map((c) => {
            const n = fiches.filter((x) => x.categorie === c.id && choisis.has(x.cle)).length;
            return (
              <li key={c.id}>
                <button type="button" className={`fr-tag ${c.icone} fr-tag--icon-left`} aria-pressed={f.categorie === c.id} onClick={() => setF({ categorie: c.id, nature: "", statut: c.id === "mairie" ? "" : f.statut })}>
                  {c.libelle}{n ? <span className="pastille-compte" aria-label={`${n} cochés`}>{n}</span> : null}
                </button>
              </li>
            );
          })}
        </ul>

        <div className="courriers-filtres">
          <div className="fr-search-bar courriers-filtres__recherche" role="search">
            <label className="fr-label" htmlFor="courriers-recherche">Chercher</label>
            <input className="fr-input" id="courriers-recherche" type="search" placeholder="Nom, commune, UAI, nom d'une personne…" value={f.recherche} onChange={(e) => setF({ recherche: e.target.value })} />
          </div>
          <Choix id="f-circ" libelle="Circonscription" valeur={f.circonscription} options={options_.circonscriptions.map((x) => [x, x])} onChange={(v) => setF({ circonscription: v })} />
          {options_.secteurs.length > 0 && <Choix id="f-secteur" libelle="Secteur de collège" valeur={f.secteur} options={options_.secteurs} onChange={(v) => setF({ secteur: v })} />}
          <Choix id="f-bassin" libelle="Bassin" valeur={f.bassin} options={options_.bassins.map((x) => [x, x])} onChange={(v) => setF({ bassin: v })} />
          {f.categorie !== "mairie" && <Choix id="f-statut" libelle="Statut" valeur={f.statut} options={[["Public", "Public"], ["Privé", "Privé sous contrat"]]} onChange={(v) => setF({ statut: v as Filtres["statut"] })} />}
          {options_.natures.length > 1 && <Choix id="f-nature" libelle="Nature" valeur={f.nature} options={options_.natures.map((x) => [x, x])} onChange={(v) => setF({ nature: v })} />}
          {listes.length > 0 && <Choix id="f-liste" libelle="Une de mes listes" valeur={f.liste ?? ""} options={listes.map((l) => [String(l.id), `${l.nom} (${l.cles.size})`])} onChange={(v) => setF({ liste: v })} />}
          {filtresActifs && (
            <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline fr-icon-close-circle-line fr-btn--icon-left courriers-filtres__effacer" onClick={() => setF({ circonscription: "", bassin: "", secteur: "", statut: "", nature: "", recherche: "", liste: "" })}>
              Effacer les filtres
            </button>
          )}
        </div>

        <div className="courriers-liste__barre">
          <p className="fr-text--sm fr-mb-0" role="status">
            <strong>{pluriel(visibles.length, f.categorie)}</strong>{filtresActifs ? " pour ces filtres" : ""}{cochesVisibles ? ` · ${cochesVisibles} dans votre sélection` : ""}
          </p>
          <div className="courriers-liste__boutons">
            <button type="button" className="fr-btn fr-btn--sm fr-btn--secondary fr-icon-checkbox-circle-line fr-btn--icon-left" disabled={!visibles.length || cochesVisibles === visibles.length} onClick={toutCocher}>
              Tout cocher
            </button>
            <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary" disabled={!cochesVisibles} onClick={toutDecocher}>Tout décocher</button>
          </div>
        </div>

        {visibles.length === 0 ? (
          <p className="etat-vide">Personne ne correspond à ces filtres. Essayez d'en retirer un.</p>
        ) : (
          <ul className="courriers-liste">
            {visibles.slice(0, nombre).map((x) => {
              const civ = x.responsable?.civilite ?? "";
              return (
                <li key={x.cle} className={choisis.has(x.cle) ? "est-coche" : ""}>
                  <div className="fr-checkbox-group fr-checkbox-group--sm">
                    <input type="checkbox" id={`d-${x.cle}`} checked={choisis.has(x.cle)} onChange={() => basculer(x.cle)} />
                    <label className="fr-label" htmlFor={`d-${x.cle}`}>
                      <span className="courriers-liste__nom">{x.nom}</span>
                      <span className="fr-hint-text">
                        {x.commune}
                        {" · "}
                        {civ ? formuleAppel(x, civ, { maireAuMasculin: options.maireAuMasculin }) : <span className="badge-doux">civilité inconnue</span>}
                        {x.responsable?.nom ? ` (${x.responsable.nom})` : ""}
                      </span>
                    </label>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        {visibles.length > nombre && (
          <button type="button" className="fr-btn fr-btn--tertiary fr-mt-2w" onClick={() => setNombre(nombre + 150)}>Afficher les suivants ({visibles.length - nombre} restants)</button>
        )}
      </div>

      <aside className="courriers-destinataires__resume bloc" aria-label="Votre sélection">
        <h3 className="fr-h6 fr-mb-1w">Votre sélection</h3>
        {!b.choisis.length ? (
          <p className="fr-text--sm texte-discret">Cochez des écoles, des établissements ou des mairies : ils s'ajoutent ici, même si vous changez de filtre ou de catégorie.</p>
        ) : (
          <>
            <ul className="courriers-resume__liste">
              {parCategorie.map(({ c, n }) => (
                <li key={c.id}><span className={`${c.icone} fr-icon--sm`} aria-hidden="true" /> {pluriel(n, c.id)}</li>
              ))}
            </ul>
            {f.categorie !== "mairie" || b.parCommune ? (
              <div className="fr-toggle fr-toggle--label-left courriers-resume__commune">
                <input type="checkbox" className="fr-toggle__input" id="par-commune" checked={b.parCommune} onChange={(e) => maj({ parCommune: e.target.checked })} />
                <label className="fr-toggle__label" htmlFor="par-commune">Écrire au maire de chaque commune</label>
                <p className="fr-hint-text fr-mt-1v">Un courrier par commune, adressé au maire, avec la liste des établissements cochés (champ «Établissements»).</p>
              </div>
            ) : null}
            <p className="courriers-resume__total">
              <span className="courriers-resume__nombre">{nb}</span> courrier{nb > 1 ? "s" : ""}
            </p>
            {sansCivilite > 0 && (
              <p className="fr-text--xs courriers-resume__note">
                <span className="fr-icon-info-line fr-icon--sm" aria-hidden="true" /> {sansCivilite} sans civilité connue : « Madame, Monsieur », et les accords sous leurs deux formes. On peut les compléter dans l'annuaire.
              </p>
            )}
            {sansMairie.length > 0 && (
              <p className="fr-text--xs courriers-resume__note courriers-resume__note--alerte">
                <span className="fr-icon-warning-line fr-icon--sm" aria-hidden="true" /> Mairie introuvable pour {sansMairie.map((x) => x.commune).filter((v, i, t) => t.indexOf(v) === i).join(", ")} : {sansMairie.length > 1 ? "ces établissements sont laissés" : "cet établissement est laissé"} de côté.
              </p>
            )}
            <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline fr-icon-delete-line fr-btn--icon-left fr-mt-1w" onClick={() => maj({ choisis: [] })}>Vider la sélection</button>
          </>
        )}
      </aside>
    </div>
  );
}

/** Un filtre en liste déroulante ; « Toutes » ne filtre pas. */
function Choix({ id, libelle, valeur, options, onChange }: { id: string; libelle: string; valeur: string; options: [string, string][]; onChange: (v: string) => void }) {
  return (
    <div className="fr-select-group courriers-filtres__choix">
      <label className="fr-label" htmlFor={id}>{libelle}</label>
      <select className={`fr-select${valeur ? " est-filtre" : ""}`} id={id} value={valeur} onChange={(e) => onChange(e.target.value)}>
        <option value="">Tous</option>
        {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Étape 2 : le courrier

interface PropsCourrier {
  fiches: Fiche[];
  b: Brouillon;
  maj: (x: Partial<Brouillon>) => void;
  word: { nom: string; octets: Uint8Array; modele: ModeleWord; nouveau: boolean } | null;
  setWord: (w: { nom: string; octets: Uint8Array; modele: ModeleWord; nouveau: boolean } | null) => void;
  erreurWord: string;
  setErreurWord: (e: string) => void;
  chargementWord: boolean;
  onChargerEquipe: (x: ModeleCourrier) => Promise<void>;
  expediteur: string;
  lieu: string;
  date: Date;
  destinataires: Destinataire[];
  indice: number;
  setIndice: (i: number) => void;
  inconnus: string[];
  onEnTete: () => void;
  enTete: EnTeteFeuille | null;
  valeurs: boolean;
  setValeurs: (v: boolean) => void;
}

/** §COURRIERS-ETAPE-COURRIER */
function EtapeCourrier(p: PropsCourrier) {
  const { b, maj } = p;
  const m = useMagasin();
  const { signataires } = useRegistre();
  const [actif, setActif] = useState<Editor | null>(null);
  const [zone, setZone] = useState<"objet" | "corps" | "signature">("corps");
  const corps = useRef<Editor | null>(null);
  const [remarques, setRemarques] = useState<Record<string, Remarque[]>>({});
  const surRemarques = useCallback((z: string, r: Remarque[]) => setRemarques((x) => ({ ...x, [z]: r })), []);

  // §COURRIERS-CONTEXTE — Ce que les suggestions savent du courrier : ses destinataires, son texte, et
  // les autres modèles de l'équipe (celui qu'on modifie ne se compare pas à lui-même).
  const contexte = (): ContexteFixe => ({
    categories: [...new Set(p.destinataires.flatMap((d) => [d.fiche.categorie, ...d.etablissements.map((e) => e.categorie)]))],
    parCommune: b.parCommune,
    courant: b.source === "Word" && p.word ? apercuTexte(p.word.modele, (j) => j).join("\n") : `${b.objet}\n${b.texte}`,
    modeles: m.courriers.filter((x) => x.id !== b.modeleId && x.source === "Texte").map((x) => ({ titre: x.titre, texte: `${x.objet}\n${x.texte}` })),
  });
  const moi = m.moiReel;
  const blocs: Bloc[] = [
    { titre: "Formule d'appel", description: "Le début de la lettre", texte: "«Formule d'appel»," },
    { titre: "Formule de politesse", description: "Accordée à chaque destinataire", texte: "«Formule de politesse»" },
    { titre: "Établissements concernés", description: "Pour un courrier par commune", texte: "Sont concernés : «Liste des établissements»." },
    ...(moi ? [{ titre: "Pour tout renseignement", description: "Vos coordonnées", texte: `Pour tout renseignement, vous pouvez joindre ${nomAgent(moi)} (${moi.email}).` }] : []),
    { titre: "Pièces jointes", description: "La mention en fin de lettre", texte: "**P. J. :** " },
  ];
  return (
    <div className="courriers-redaction">
      <BibliothequeModeles {...p} />

      <fieldset className="fr-segmented fr-segmented--sm courriers-source">
        <legend className="fr-segmented__legend fr-sr-only">Le courrier part</legend>
        <div className="fr-segmented__elements">
          <div className="fr-segmented__element">
            <input type="radio" id="source-texte" name="source" checked={b.source === "Texte"} onChange={() => maj({ source: "Texte" })} />
            <label className="fr-label fr-icon-edit-line" htmlFor="source-texte">Rédiger ici</label>
          </div>
          <div className="fr-segmented__element">
            <input type="radio" id="source-word" name="source" checked={b.source === "Word"} onChange={() => maj({ source: "Word" })} />
            <label className="fr-label fr-icon-file-text-line" htmlFor="source-word">Mon modèle Word</label>
          </div>
        </div>
      </fieldset>

      <div className="courriers-ruban">
        <Ruban
          editeur={b.source === "Texte" ? actif : null}
          word={b.source === "Word"}
          maireAuMasculin={b.maireAuMasculin}
          onMaireAuMasculin={(v) => maj({ maireAuMasculin: v })}
          valeurs={p.valeurs}
          onValeurs={p.setValeurs}
          navigation={<NavigationDestinataires destinataires={p.destinataires} indice={p.indice} setIndice={p.setIndice} />}
          onEnTete={b.source === "Texte" ? p.onEnTete : undefined}
          signataires={signataires}
          onSignataire={b.source === "Texte" ? (bloc) => maj({ signature: bloc.split("\n").map((l) => l.replace(/\s+$/, "")).join("\n") }) : undefined}
        />
      </div>

      {b.source === "Texte" ? (
        <div className="courriers-plan">
          <div>
            <Feuille {...p} onActif={(e, z) => { setActif(e); setZone(z); }} corps={corps} contexte={contexte} onRemarques={surRemarques} />
            <ValeursEnDur {...p} />
            <BarreEtat texte={[b.objet, b.texte, b.signature].join("\n")} inconnus={p.inconnus} />
            <PanneauRelecture b={b} maj={maj} expediteur={p.enTete ? p.enTete.suivi.join("\n") : p.expediteur} remarques={[...(remarques.objet ?? []), ...(remarques.corps ?? []), ...(remarques.signature ?? [])]} />
          </div>
          <PaletteChamps editeur={actif} contexte={contexte} zone={zone} blocs={blocs} />
        </div>
      ) : (
        <ZoneWord {...p} contexte={contexte} />
      )}
    </div>
  );
}

/** La feuille A4 : ce qui sortira, tel qu'on l'écrit. */
function Feuille({ b, maj, expediteur, lieu, date, destinataires, indice, valeurs, onEnTete, enTete, onActif, corps, contexte, onRemarques }: PropsCourrier & { onActif: (e: Editor, zone: "objet" | "corps" | "signature") => void; corps: React.MutableRefObject<Editor | null>; contexte: () => ContexteFixe; onRemarques: (zone: string, r: Remarque[]) => void }) {
  const feuille = useRef<HTMLDivElement>(null);
  const [repere, setRepere] = useState<number | null>(null);
  const d = destinataires[Math.min(indice, destinataires.length - 1)];
  const ctx = { maireAuMasculin: b.maireAuMasculin, date };
  // Lot 18 : le correcteur relit les trois zones avec le profil « courrier » (§REDACTION).
  const correction = useMemo(() => ({ profil: "courrier" as const, maireAuMasculin: b.maireAuMasculin }), [b.maireAuMasculin]);
  const correctionSignature = useMemo(() => ({ ...correction, zone: "signature" as const }), [correction]);

  // Où tombe la fin de la première page ? Une estimation (la police de Word n'est pas tout à fait
  // celle de l'écran), mais qui suffit à voir venir une lettre trop longue.
  useEffect(() => {
    const f = feuille.current;
    if (!f) return;
    const o = new ResizeObserver(() => {
      const hauteurPage = (f.clientWidth * 297) / 210;
      setRepere(f.scrollHeight > hauteurPage + 4 ? hauteurPage : null);
    });
    o.observe(f);
    return () => o.disconnect();
  }, []);

  const adresse = valeurs && d ? fusionner("«Adresse postale»", d, ctx, b.correspondances).split("\n") : null;
  const adresseFeuille = adresse ? adresse.map((l, i) => <span key={i}>{l}</span>) : <span className="etiquette-champ etiquette-champ--champ etiquette-champ--fixe"><span className="etiquette-champ__corps">Adresse postale</span></span>;
  return (
    <div className="feuille-cadre">
      <div className="feuille" ref={feuille} lang="fr">
        {enTete ? (
          <EnTeteCourrier papier={enTete.papier} suivi={enTete.suivi} date={enTete.date} adresse={adresseFeuille} onSuivi={enTete.onSuivi} onPapier={enTete.onPapier} />
        ) : (
          <>
            <button type="button" className="feuille__expediteur" onClick={onEnTete} title="Modifier l'en-tête (commun à toute l'équipe)">
              {expediteur.split("\n").filter((l) => l.trim()).map((l, i) => <span key={i}>{l}</span>)}
              <span className="feuille__modifier fr-icon-edit-line fr-icon--sm" aria-hidden="true" />
            </button>
            <p className="feuille__droite feuille__date">{lieu ? `${lieu}, le ` : "Le "}{datePourFeuille(date)}</p>
            <div className="feuille__droite feuille__adresse" title="L'adresse du destinataire, placée pour une enveloppe à fenêtre">{adresseFeuille}</div>
          </>
        )}
        <div className="feuille__objet">
          <strong>Objet :</strong>
          <EditeurRiche
            uneLigne
            etiquette="Objet du courrier"
            placeholder="l'objet du courrier"
            valeur={b.objet}
            onChange={(v) => maj({ objet: v })}
            onActif={(e) => onActif(e, "objet")}
            zone="objet"
            contexte={contexte}
            correction={correction}
            onRemarques={(r) => onRemarques("objet", r)}
            onEntree={() => corps.current?.commands.focus("start")}
          />
        </div>
        <div className="feuille__corps">
          <EditeurRiche
            etiquette="Corps du courrier"
            placeholder="Écrivez ici. Tapez { pour insérer un champ : formule d'appel, établissement, commune…"
            valeur={b.texte}
            onChange={(v) => maj({ texte: v })}
            onActif={(e) => onActif(e, "corps")}
            zone="corps"
            contexte={contexte}
            correction={correction}
            onRemarques={(r) => onRemarques("corps", r)}
            onPret={(e) => {
              corps.current = e;
              onActif(e, "corps");
            }}
          />
        </div>
        <div className="feuille__droite feuille__signature">
          <EditeurRiche etiquette="Signature" placeholder="Signature (par exemple : Pour le directeur académique, …)" valeur={b.signature} onChange={(v) => maj({ signature: v })} onActif={(e) => onActif(e, "signature")} zone="signature" contexte={contexte} correction={correctionSignature} onRemarques={(r) => onRemarques("signature", r)} />
        </div>
        {repere !== null && (
          <div className="feuille__repere" style={{ top: repere }} aria-hidden="true">
            <span>fin de la page 1, environ</span>
          </div>
        )}
      </div>
    </div>
  );
}

const datePourFeuille = (d: Date) => {
  const j = d.getDate();
  return `${j === 1 ? "1er" : j} ${["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"][d.getMonth()]} ${d.getFullYear()}`;
};

/** Sous la feuille : la légende des étiquettes, les champs inconnus, la longueur. */
/**
 * §COURRIERS-RELECTURE — Lot 18 : le bilan du correcteur et les mentions que le droit impose.
 *
 * Les soulignements restent dans la feuille ; ce panneau en fait le compte, et vérifie ce qui ne
 * se voit pas au fil des mots : un refus sans voies de recours, une décision sans le nom de son
 * signataire, un accusé de réception incomplet (§REDACTION-MENTIONS). Une mention qui ne
 * s'applique pas se déclare « sans objet » d'un clic.
 */
function PanneauRelecture({ b, maj, expediteur, remarques }: { b: Brouillon; maj: (m: Partial<Brouillon>) => void; expediteur: string; remarques: Remarque[] }) {
  const c = useCorrecteur();
  const etat = useEtatCorrecteur();
  const [sansObjet, setSansObjet] = useState<Set<string>>(new Set());
  const mentions = useMemo(() => verifierMentions({ objet: b.objet, texte: b.texte, signature: b.signature, entete: expediteur }), [b.objet, b.texte, b.signature, expediteur]);
  if (!c.reglages.actif) {
    return (
      <section className="relecture" aria-label="Relecture">
        <p className="relecture__titre"><span className="fr-icon-quill-pen-line fr-icon--sm" aria-hidden="true" /> Relecture</p>
        <p className="fr-text--xs texte-discret fr-mb-0">Le correcteur est désactivé. <a href="#/reglages">Le réactiver dans Mes réglages</a></p>
      </section>
    );
  }
  const n = resumeRemarques(remarques);
  const visibles = mentions.filter((x) => !sansObjet.has(x.id));
  const inserer = (bloc: string) => {
    const lignes = b.texte.split("\n");
    const i = lignes.findIndex((l) => /agréer|salutations|considération|«\s*Formule de politesse\s*»/iu.test(l));
    if (i < 0) lignes.push(bloc);
    else lignes.splice(i, 0, bloc);
    maj({ texte: lignes.join("\n") });
  };
  const pluriel = (x: number, un: string, plusieurs: string) => `${x} ${x > 1 ? plusieurs : un}`;
  return (
    <section className="relecture" aria-label="Relecture">
      <p className="relecture__titre">
        <span className="fr-icon-quill-pen-line fr-icon--sm" aria-hidden="true" /> Relecture
        <BoutonAide cible="correcteur" />
      </p>
      {etat === "chargement" ? (
        <p className="fr-text--xs texte-discret fr-mb-0">Le correcteur se prépare : quelques secondes, la première fois seulement.</p>
      ) : etat === "indisponible" ? (
        <p className="fr-text--xs texte-discret fr-mb-0">Le correcteur de la langue n'a pas pu démarrer sur ce poste ; les règles de rédaction restent actives.</p>
      ) : remarques.length === 0 ? (
        <p className="fr-text--xs texte-discret fr-mb-0">Aucune remarque sur le texte.</p>
      ) : (
        <>
          <ul className="relecture__compteurs">
            {n.faute > 0 && <li><span className="bulle-cor__pastille bulle-cor__pastille--faute" aria-hidden="true" />{pluriel(n.faute, "faute", "fautes")}</li>}
            {n.typo > 0 && <li><span className="bulle-cor__pastille bulle-cor__pastille--typo" aria-hidden="true" />{pluriel(n.typo, "détail de typographie", "détails de typographie")}</li>}
            {n.style > 0 && <li><span className="bulle-cor__pastille bulle-cor__pastille--style" aria-hidden="true" />{pluriel(n.style, "remarque de style", "remarques de style")}</li>}
          </ul>
          <p className="fr-text--xs texte-discret fr-mb-0">Cliquez sur un mot souligné : la correction, et pourquoi.</p>
        </>
      )}
      {visibles.length > 0 && (
        <ul className="relecture__mentions">
          {visibles.map((x) => <LigneMention key={x.id} m={x} onInserer={inserer} onSansObjet={() => setSansObjet(new Set([...sansObjet, x.id]))} />)}
        </ul>
      )}
    </section>
  );
}

function LigneMention({ m, onInserer, onSansObjet }: { m: Mention; onInserer: (bloc: string) => void; onSansObjet: () => void }) {
  const [ouverte, setOuverte] = useState(false);
  const classe = m.present ? "mention--ok" : m.obligatoire ? "mention--manque" : "mention--conseil";
  const icone = m.present ? "fr-icon-checkbox-circle-line" : m.obligatoire ? "fr-icon-warning-line" : "fr-icon-info-line";
  return (
    <li className={`mention ${classe}`}>
      <p className="mention__tete">
        <span className={`${icone} fr-icon--sm`} aria-hidden="true" />
        <span>
          {m.titre}
          <span className="fr-sr-only">{m.present ? " : présent" : m.obligatoire ? " : manquant" : " : conseillé"}</span>
        </span>
      </p>
      {!m.present && (
        <div className="mention__corps">
          <p>{m.pourquoi} {m.obligatoire ? "Il manque" : "Il serait bon d'ajouter"} {m.manque.join(", ")}.</p>
          {ouverte && (
            <>
              <p>{m.explication}</p>
              <p className="mention__sources">
                {m.sources.map((s) => <a key={s.url} className="fr-link fr-link--sm fr-mr-2w" href={s.url} target="_blank" rel="noopener noreferrer" title={`${s.libelle} — nouvelle fenêtre`}>{s.libelle}</a>)}
              </p>
            </>
          )}
          <div className="mention__actions">
            {m.bloc && <button type="button" className="fr-btn fr-btn--sm fr-btn--secondary" onClick={() => onInserer(m.bloc!)} title={m.bloc}>Ajouter le paragraphe</button>}
            <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline" aria-expanded={ouverte} onClick={() => setOuverte(!ouverte)}>Pourquoi ?</button>
            <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline" onClick={onSansObjet}>Sans objet</button>
          </div>
        </div>
      )}
    </li>
  );
}

function BarreEtat({ texte, inconnus }: { texte: string; inconnus: string[] }) {
  const jetons = jetonsDe(texte);
  const nbChamps = jetons.filter((j) => j.sorte === "champ" || j.sorte === "vide").length;
  const nbAccords = jetons.filter((j) => j.sorte === "accord").length;
  const mots = sansMiseEnForme(texte).replace(/«[^»]*»/g, "x").split(/\s+/).filter(Boolean).length;
  return (
    <div className="barre-etat-courrier">
      <p className="fr-text--xs fr-mb-0">
        <span className="legende-champ legende-champ--champ">{nbChamps} champ{nbChamps > 1 ? "s" : ""}</span>
        <span className="legende-champ legende-champ--accord">{nbAccords} accord{nbAccords > 1 ? "s" : ""}</span>
        {inconnus.length > 0 && <span className="legende-champ legende-champ--inconnu">{inconnus.length} inconnu{inconnus.length > 1 ? "s" : ""}</span>}
        <span className="texte-discret">{mots} mot{mots > 1 ? "s" : ""}</span>
      </p>
      <p className="fr-text--xs fr-mb-0 texte-discret">
        <kbd>{"{"}</kbd> insère un champ · <kbd>Ctrl B</kbd> gras · <kbd>Ctrl I</kbd> italique · cliquez une étiquette pour la modifier
      </p>
    </div>
  );
}

/** Le modèle Word maison : le déposer, voir ses champs, corriger les inconnus. */
function ZoneWord({ b, maj, word, setWord, erreurWord, setErreurWord, chargementWord, inconnus, expediteur, lieu, enTete, fiches, contexte }: PropsCourrier & { contexte: () => ContexteFixe }) {
  const [survol, setSurvol] = useState(false);
  const lire = async (fichier: File | undefined) => {
    if (!fichier) return;
    setErreurWord("");
    try {
      const octets = new Uint8Array(await fichier.arrayBuffer());
      setWord({ nom: fichier.name, octets, modele: lireModele(octets), nouveau: true });
    } catch (e) {
      setErreurWord(e instanceof ErreurWord ? e.message : `Ce fichier n'a pas pu être lu (${e instanceof Error ? e.message : String(e)}).`);
    }
  };
  const exemple = () => {
    const m = modeleIntegre({ expediteur, lieu, objet: b.objet || "Objet du courrier", texte: b.texte, signature: b.signature, enTete: enTete?.word });
    telecharger(docxModele(m), "Modèle de courrier (exemple).docx", TYPE_DOCX);
  };
  const jetons = word ? jetonsDe(word.modele.jetons.join(" "), b.correspondances).filter((j) => j.sorte !== "texte") : [];
  // Un même champ écrit deux fois (apostrophe droite ou courbe, casse…) ne compte qu'une fois.
  const connus = [...new Map(jetons.filter((j) => j.sorte === "champ" || j.sorte === "vide" || j.sorte === "accord").map((j) => [j.sorte === "champ" ? j.champ.nom : j.sorte === "accord" ? `${j.feminin}|${j.masculin}` : cleChamp(j.brut), j])).values()];

  return (
    <section className="zone-word">
      {chargementWord ? (
        <p className="fr-text--sm" role="status"><span className="fr-icon-refresh-line fr-icon--sm" aria-hidden="true" /> Chargement du modèle Word de l'équipe…</p>
      ) : !word ? (
        <label
          className={`zone-word__depot${survol ? " est-survolee" : ""}`}
          onDragOver={(e) => {
            e.preventDefault();
            setSurvol(true);
          }}
          onDragLeave={() => setSurvol(false)}
          onDrop={(e) => {
            e.preventDefault();
            setSurvol(false);
            void lire(e.dataTransfer.files[0]);
          }}
        >
          <span className="zone-word__icone fr-icon-file-text-line" aria-hidden="true" />
          <span className="zone-word__titre">Déposez votre modèle Word ici</span>
          <span className="fr-text--sm texte-discret">ou cliquez pour le choisir (.docx)</span>
          <input type="file" className="fr-sr-only" accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document" onChange={(e) => { void lire(e.target.files?.[0]); e.target.value = ""; }} />
        </label>
      ) : (
        <div className="zone-word__fichier bloc">
          <span className="zone-word__icone zone-word__icone--petite fr-icon-file-text-line" aria-hidden="true" />
          <div className="zone-word__infos">
            <p className="fr-mb-0"><strong>{word.nom}</strong></p>
            <p className="fr-text--xs texte-discret fr-mb-0">{Math.max(1, Math.round(word.octets.length / 1024))} Ko · {connus.length} champ{connus.length > 1 ? "s" : ""} reconnu{connus.length > 1 ? "s" : ""}{inconnus.length ? `, ${inconnus.length} à préciser` : ""}</p>
          </div>
          <label className="fr-btn fr-btn--sm fr-btn--secondary fr-icon-refresh-line fr-btn--icon-left">
            Remplacer
            <input type="file" className="fr-sr-only" accept=".docx" onChange={(e) => { void lire(e.target.files?.[0]); e.target.value = ""; }} />
          </label>
          <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline fr-icon-close-line fr-btn--icon-only" title="Retirer ce modèle" aria-label="Retirer ce modèle" onClick={() => setWord(null)} />
        </div>
      )}
      {erreurWord && <p className="fr-error-text" role="alert">{erreurWord}</p>}

      {word && (
        <>
          {word.modele.publipostageWord && (
            <p className="fr-text--sm encadre-doux">
              <span className="fr-icon-information-line fr-icon--sm" aria-hidden="true" /> Ce modèle vient d'un publipostage Word : ses champs de fusion ont été repris, et le lien vers son ancienne source de données sera retiré des courriers produits.
            </p>
          )}
          {connus.length > 0 && (
            <div className="zone-word__champs">
              <p className="fr-text--sm fr-mb-1v">Champs reconnus</p>
              <p className="fr-mb-0">
                {connus.map((j) => (
                  <span key={j.brut} className={`etiquette-champ etiquette-champ--fixe etiquette-champ--${j.sorte === "vide" ? "champ" : j.sorte}`}>
                    <span className="etiquette-champ__corps">{j.sorte === "accord" ? `${j.feminin} / ${j.masculin}` : j.sorte === "champ" ? j.champ.nom : `${j.brut} (vide)`}</span>
                  </span>
                ))}
              </p>
            </div>
          )}
          {inconnus.length > 0 && (
            <div className="zone-word__inconnus bloc">
              <p className="fr-mb-1w"><strong>{inconnus.length} champ{inconnus.length > 1 ? "s" : ""} à préciser</strong> <span className="texte-discret fr-text--sm">— dites à quoi {inconnus.length > 1 ? "ils correspondent" : "il correspond"} ; ce sera retenu avec le modèle.</span></p>
              <ul className="zone-word__liste">
                {inconnus.map((nom) => {
                  const proche = suggestion(nom);
                  return (
                    <li key={nom}>
                      <span className="etiquette-champ etiquette-champ--inconnu etiquette-champ--fixe"><span className="etiquette-champ__corps">{nom}</span></span>
                      <span className="fr-icon-arrow-right-line fr-icon--sm texte-discret" aria-hidden="true" />
                      <select className="fr-select" aria-label={`Correspondance de ${nom}`} defaultValue={proche?.nom ?? ""} onChange={(e) => maj({ correspondances: { ...b.correspondances, [cleChamp(nom)]: e.target.value === "-" ? "" : e.target.value } })}>
                        <option value="" disabled>Choisir…</option>
                        <option value="-">Rien : le laisser vide</option>
                        {CHAMPS.map((c) => <option key={c.nom} value={c.nom}>{c.nom}</option>)}
                      </select>
                      {proche && (
                        <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary" onClick={() => maj({ correspondances: { ...b.correspondances, [cleChamp(nom)]: proche.nom } })}>
                          Oui, «{proche.nom}»
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
          <ModeleWordInteractif
            modele={word.modele}
            nom={word.nom}
            fiches={fiches}
            contexte={contexte}
            onModifier={(modele) => setWord({ ...word, modele, octets: octetsModele(modele), nouveau: true })}
          />
          {word.modele.jetonsEnTete.length > 0 && (
            <p className="fr-text--sm encadre-doux encadre-doux--alerte">
              <span className="fr-icon-warning-line fr-icon--sm" aria-hidden="true" /> {new Set(word.modele.jetonsEnTete).size > 1 ? "Des champs sont placés" : "Un champ est placé"} dans l'en-tête ou le pied de page ({[...new Set(word.modele.jetonsEnTete)].join(", ")}) : {new Set(word.modele.jetonsEnTete).size > 1 ? "ils resteront tels quels" : "il restera tel quel"} dans les courriers produits ici. Placez-les dans le corps de la lettre, ou passez par le publipostage Word classique, qui sait les remplir.
            </p>
          )}
        </>
      )}

      <details className="zone-word__aide fr-mt-2w">
        <summary>Comment préparer mon modèle Word ?</summary>
        <ol className="fr-text--sm">
          <li>Ouvrez votre courrier habituel dans Word, avec son papier à en-tête.</li>
          <li>À chaque endroit qui change d'un destinataire à l'autre, tapez le champ entre chevrons : <code>«Formule d'appel»</code>, <code>«Adresse postale»</code>, <code>«Établissement»</code>… Le bouton « Copier un champ » du ruban le copie pour vous : il n'y a plus qu'à le coller.</li>
          <li>Pour un mot qui s'accorde, tapez ses deux formes : <code>«chère|cher»</code>.</li>
          <li>Enregistrez au format .docx, et déposez le fichier ici. Un ancien modèle de publipostage Word convient aussi : ses champs sont repris.</li>
        </ol>
        <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary fr-icon-download-line fr-btn--icon-left" onClick={exemple}>Télécharger un modèle d'exemple</button>
      </details>
    </section>
  );
}

/** Les modèles de l'équipe : en ouvrir un, enregistrer, supprimer. */
function BibliothequeModeles({ b, maj, word, setWord, onChargerEquipe }: PropsCourrier) {
  const m = useMagasin();
  const modele = m.courriers.find((x) => x.id === b.modeleId);
  const [fenetre, setFenetre] = useState<"" | "enregistrer" | "supprimer" | "remplacer">("");
  const [aOuvrir, setAOuvrir] = useState<ModeleCourrier | null>(null);
  const [titre, setTitre] = useState("");
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState("");
  const [fait, setFait] = useState("");
  const moi = m.moiReel?.email ?? "";
  const peutSupprimer = !!modele && (modele.creePar === moi || estAdministrateur(m.moiReel));

  const modifie = modele
    ? modele.source !== b.source ||
      (b.source === "Texte" ? modele.objet !== b.objet || modele.texte !== b.texte || modele.signature !== b.signature : !!word?.nouveau) ||
      JSON.stringify(modele.correspondances) !== JSON.stringify(b.correspondances)
    : false;
  const brouillonEntame = b.source === "Texte" ? b.texte !== TEXTE_DE_DEPART || !!b.objet || !!b.signature : !!word;

  useEffect(() => {
    if (!fait) return;
    const t = window.setTimeout(() => setFait(""), 4000);
    return () => window.clearTimeout(t);
  }, [fait]);

  const ouvrir = (x: ModeleCourrier) => {
    maj({
      modeleId: x.id,
      titre: x.titre,
      source: x.source,
      objet: x.objet,
      texte: x.texte || (x.source === "Texte" ? TEXTE_DE_DEPART : ""),
      signature: x.signature,
      correspondances: x.correspondances,
      ...(b.choisis.length ? {} : { filtres: { ...b.filtres, categorie: (CATEGORIES.some((c) => c.id === x.destinataires) ? x.destinataires : b.filtres.categorie) as Categorie }, parCommune: x.parCommune }),
    });
    setWord(null);
    if (x.source === "Word" && x.fichier) void onChargerEquipe(x);
  };

  const enregistrer = async (nouveau: boolean, t: string) => {
    setEnCours(true);
    setErreur("");
    try {
      let fichier = !nouveau && modele ? modele.fichier : 0;
      let nomF = !nouveau && modele ? modele.nomFichier : "";
      if (b.source === "Word") {
        if (!word) throw new Error("Déposez d'abord le modèle Word.");
        if (word.nouveau || nouveau || !fichier) {
          fichier = await transport.envoyerFichier(new File([word.octets as BlobPart], word.nom, { type: TYPE_DOCX }));
          nomF = word.nom;
        }
      }
      const valeurs = {
        Titre: t,
        Source: b.source,
        Destinataires: b.filtres.categorie,
        ParCommune: b.parCommune,
        Objet: b.source === "Texte" ? b.objet : "",
        Texte: b.source === "Texte" ? b.texte : "",
        Signature: b.source === "Texte" ? b.signature : "",
        Fichier: b.source === "Word" && fichier ? ["L", fichier] : null,
        NomFichier: b.source === "Word" ? nomF : "",
        Correspondances: JSON.stringify(b.correspondances),
        MajLe: Math.floor(Date.now() / 1000),
        MajPar: moi,
      };
      if (nouveau || !modele) {
        const r = await m.ecrireAvecSignal([["AddRecord", "Courriers", null, valeurs]]);
        maj({ modeleId: Number(r[0]) || 0, titre: t });
      } else {
        await m.ecrireAvecSignal([["UpdateRecord", "Courriers", modele.id, valeurs]]);
        maj({ titre: t });
      }
      if (word) setWord({ ...word, nouveau: false });
      setFait(nouveau || !modele ? `Modèle « ${t} » enregistré pour l'équipe.` : "Modifications enregistrées.");
      setFenetre("");
    } catch (e) {
      setErreur(`L'enregistrement n'a pas abouti : ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setEnCours(false);
    }
  };

  const parSource = (s: "Texte" | "Word") => m.courriers.filter((x) => x.source === s).sort((a, c) => a.titre.localeCompare(c.titre, "fr"));
  const auteur = (x: ModeleCourrier) => nomAgent(trouverAgent(m.agents, x.majPar || x.creePar)) || "";

  return (
    <div className="bibliotheque-modeles">
      <div className="fr-select-group fr-mb-0 bibliotheque-modeles__choix">
        <label className="fr-label" htmlFor="modele-equipe">Modèles de l'équipe</label>
        <select
          id="modele-equipe"
          className="fr-select"
          value={b.modeleId || ""}
          onChange={(e) => {
            const x = m.courriers.find((y) => y.id === Number(e.target.value));
            if (!x) return;
            if (brouillonEntame && (!modele || modifie)) {
              setAOuvrir(x);
              setFenetre("remplacer");
            } else ouvrir(x);
          }}
        >
          <option value="" disabled>{m.courriers.length ? "Partir d'un modèle…" : "Aucun modèle pour l'instant"}</option>
          {(["Texte", "Word"] as const).map((s) =>
            parSource(s).length ? (
              <optgroup key={s} label={s === "Texte" ? "Rédigés dans l'outil" : "Modèles Word"}>
                {parSource(s).map((x) => <option key={x.id} value={x.id}>{x.titre}</option>)}
              </optgroup>
            ) : null,
          )}
        </select>
      </div>
      <div className="bibliotheque-modeles__etat">
        {modele ? (
          <p className="fr-text--xs fr-mb-0">
            {modifie ? <span className="badge-doux badge-doux--alerte">modifié</span> : <span className="badge-doux badge-doux--ok">à jour</span>}{" "}
            <span className="texte-discret">{auteur(modele) || modele.majLe ? "dernier enregistrement" : ""}{auteur(modele) ? ` : ${auteur(modele)}` : ""}{modele.majLe ? `, ${horodatage(modele.majLe)}` : ""}</span>
          </p>
        ) : null}
        {fait && <p className="fr-text--xs texte-succes fr-mb-0" role="status"><span className="fr-icon-check-line fr-icon--sm" aria-hidden="true" /> {fait}</p>}
      </div>
      <div className="bibliotheque-modeles__boutons">
        {modele && modifie && (
          <button type="button" className="fr-btn fr-btn--sm fr-icon-save-line fr-btn--icon-left" disabled={enCours} onClick={() => void enregistrer(false, modele.titre)}>Enregistrer</button>
        )}
        <button type="button" className="fr-btn fr-btn--sm fr-btn--secondary fr-icon-add-line fr-btn--icon-left" onClick={() => { setTitre(modele ? `${modele.titre} (copie)` : b.titre || b.objet.replace(/«[^»]*»/g, "").trim()); setFenetre("enregistrer"); }}>
          {modele ? "Enregistrer sous…" : "Enregistrer comme modèle"}
        </button>
        {peutSupprimer && (
          <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline fr-icon-delete-line fr-btn--icon-only" title="Supprimer ce modèle" aria-label="Supprimer ce modèle" onClick={() => setFenetre("supprimer")} />
        )}
      </div>
      {erreur && !fenetre && <p className="fr-error-text" role="alert">{erreur}</p>}

      {fenetre === "enregistrer" && (
        <Fenetre titre="Enregistrer comme modèle de l'équipe" onFermer={() => setFenetre("")}>
          <p className="fr-text--sm texte-discret">Toute l'équipe pourra partir de ce modèle. {b.source === "Word" ? "Le fichier Word sera rangé dans le document Grist." : ""}</p>
          <div className="fr-input-group">
            <label className="fr-label" htmlFor="modele-titre">Nom du modèle</label>
            <input id="modele-titre" className="fr-input" value={titre} onChange={(e) => setTitre(e.target.value)} onKeyDown={(e) => e.key === "Enter" && titre.trim() && void enregistrer(true, titre.trim())} />
          </div>
          {erreur && <p className="fr-error-text" role="alert">{erreur}</p>}
          <ul className="fr-btns-group fr-btns-group--inline-md fr-btns-group--right">
            <li><button type="button" className="fr-btn fr-btn--secondary" onClick={() => setFenetre("")}>Annuler</button></li>
            <li><button type="button" className="fr-btn" disabled={!titre.trim() || enCours} onClick={() => void enregistrer(true, titre.trim())}>Enregistrer</button></li>
          </ul>
        </Fenetre>
      )}
      {fenetre === "supprimer" && modele && (
        <Fenetre titre="Supprimer ce modèle ?" onFermer={() => setFenetre("")}>
          <p>Le modèle « {modele.titre} » disparaîtra pour toute l'équipe. Le courrier en cours, lui, reste à l'écran.</p>
          <ul className="fr-btns-group fr-btns-group--inline-md fr-btns-group--right">
            <li><button type="button" className="fr-btn fr-btn--secondary" onClick={() => setFenetre("")}>Garder</button></li>
            <li>
              <button
                type="button"
                className="fr-btn fr-btn--icon-left fr-icon-delete-line bouton-danger"
                onClick={async () => {
                  await m.ecrireAvecSignal([["RemoveRecord", "Courriers", modele.id]]);
                  maj({ modeleId: 0 });
                  setFenetre("");
                }}
              >
                Supprimer
              </button>
            </li>
          </ul>
        </Fenetre>
      )}
      {fenetre === "remplacer" && aOuvrir && (
        <Fenetre titre="Remplacer le courrier en cours ?" onFermer={() => setFenetre("")}>
          <p>Le courrier à l'écran sera remplacé par le modèle « {aOuvrir.titre} ». {modele ? "Les modifications non enregistrées seront perdues." : "Il n'a pas été enregistré comme modèle."}</p>
          <ul className="fr-btns-group fr-btns-group--inline-md fr-btns-group--right">
            <li><button type="button" className="fr-btn fr-btn--secondary" onClick={() => setFenetre("")}>Annuler</button></li>
            <li><button type="button" className="fr-btn" onClick={() => { ouvrir(aOuvrir); setFenetre(""); }}>Ouvrir le modèle</button></li>
          </ul>
        </Fenetre>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Étape 3 : l'aperçu et l'envoi

interface PropsEnvoi {
  b: Brouillon;
  maj: (x: Partial<Brouillon>) => void;
  word: { nom: string; octets: Uint8Array; modele: ModeleWord } | null;
  expediteur: string;
  lieu: string;
  date: Date;
  destinataires: Destinataire[];
  indice: number;
  setIndice: (i: number) => void;
  options: OptionsFusion;
  bilan: ReturnType<typeof bilan>;
  inconnus: string[];
  enTete: EnTeteFeuille | null;
}

/**
 * §COURRIERS-REGISTRE — Version 0.20.0 : enregistrer le courrier au registre du courrier départ.
 * Un numéro pour tout le publipostage ; le champ «Référence» le reprend dans chaque lettre.
 */
function BlocRegistre({ b, maj, destinataires }: { b: Brouillon; maj: (x: Partial<Brouillon>) => void; destinataires: Destinataire[] }) {
  const m = useMagasin();
  const { numeros, signataires } = useRegistre();
  const [ouvrir, setOuvrir] = useState(false);
  const entree = b.registre ? m.registre.find((e) => e.id === b.registre) : undefined;
  const utiliseReference = /«\s*Référence\s*»/u.test(`${b.objet}\n${b.texte}\n${b.signature}`);
  if (entree) {
    return (
      <div className="courriers-registre">
        <p className="fr-text--sm fr-mb-1v">
          <span className="fr-icon-draft-line fr-icon--sm" aria-hidden="true" /> Registre : <a href={`#/registre/${entree.id}`}><strong>{numeros.get(entree.id) ?? "numéro en cours"}</strong></a> <BadgeEtat etat={entree.etat} />
        </p>
        {!utiliseReference && <p className="fr-text--xs texte-discret fr-mb-0">Pour faire figurer ce numéro dans les lettres, ajoutez le champ «Référence» (par exemple « Réf. : «Référence» » sous l'objet).</p>}
      </div>
    );
  }
  const objet = sansMiseEnForme(b.objet).replace(/«[^»]*»/g, "").replace(/\s+/g, " ").trim();
  return (
    <div className="courriers-registre">
      <button type="button" className="fr-btn fr-btn--sm fr-btn--secondary fr-icon-draft-line fr-btn--icon-left" onClick={() => setOuvrir(true)}>Enregistrer au registre</button>
      {utiliseReference && <p className="fr-text--xs texte-discret fr-mt-1v fr-mb-0">Le champ «Référence» restera vide tant que le courrier n'est pas enregistré.</p>}
      {ouvrir && (
        <FenetreEnregistrer
          initial={{
            objet,
            destinataires: resumeDestinataires(destinataires.map((d) => d.fiche.nom)),
            nbDestinataires: destinataires.length,
            signataire: signataires.find((s) => b.signature.trim() && s.bloc.trim() === b.signature.trim())?.id,
            courrier: b.modeleId || undefined,
          }}
          onFermer={() => setOuvrir(false)}
          onEnregistre={(id) => {
            maj({ registre: id });
            setOuvrir(false);
          }}
        />
      )}
    </div>
  );
}

/** §COURRIERS-ETAPE-ENVOI */
function EtapeEnvoi(p: PropsEnvoi) {
  const { b, maj, destinataires, options, date } = p;
  const m = useMagasin();
  const [courriels, setCourriels] = useState(false);
  const [message, setMessage] = useState("");
  const [enCours, setEnCours] = useState(false);
  const d = destinataires[Math.min(p.indice, destinataires.length - 1)];
  const titre = b.titre || m.courriers.find((x) => x.id === b.modeleId)?.titre || b.objet.replace(/«[^»]*»/g, "").trim() || (b.source === "Word" ? p.word?.nom.replace(/\.docx$/i, "") ?? "" : "");

  const modele = (): ModeleWord => (b.source === "Word" ? p.word!.modele : modeleIntegre({ expediteur: p.expediteur, lieu: p.lieu, objet: b.objet, texte: b.texte, signature: b.signature, enTete: p.enTete?.word }));

  const produire = (quoi: "lettres" | "fusion" | "base") => {
    setEnCours(true);
    setMessage("");
    // Laisse le navigateur afficher « en cours » avant le calcul (quelques centaines de lettres).
    window.setTimeout(() => {
      try {
        if (quoi === "lettres") {
          telecharger(assembler(modele(), destinataires.map((x) => (j: string) => fusionner(j, x, options, b.correspondances))), nomFichier(titre, date), TYPE_DOCX);
          gagnerXp("publipostage");
          setMessage(`Le fichier Word est prêt : ${destinataires.length} courrier${destinataires.length > 1 ? "s" : ""}, un par page. Relisez-le dans Word avant d'imprimer.`);
        } else if (quoi === "fusion") {
          const r = documentDeFusion(modele(), b.correspondances);
          telecharger(r.octets, nomFichier(titre, date, "Publipostage"), TYPE_DOCX);
          gagnerXp("publipostage");
          setMessage(r.inconnus.length ? `Document principal prêt. Restés en texte, faute de correspondance : ${r.inconnus.join(", ")}.` : "Document principal prêt : il ne reste qu'à le relier à la base Excel dans Word.");
        } else {
          const t = tableBase(destinataires, options);
          telecharger(classeur([{ nom: "Destinataires", colonnes: t.colonnes, lignes: t.lignes }]), nomFichier(titre, date, "Publipostage (base)", "xlsx"));
          setMessage(`Base Excel prête : ${destinataires.length} ligne${destinataires.length > 1 ? "s" : ""}, une colonne par champ.`);
        }
      } catch (e) {
        setMessage(`Le fichier n'a pas pu être produit : ${e instanceof Error ? e.message : String(e)}`);
      } finally {
        setEnCours(false);
      }
    }, 30);
  };

  const preparer = (x: Destinataire) => ({
    objet: fusionner(sansMiseEnForme(b.objet), x, options, b.correspondances),
    corps: fusionner(sansMiseEnForme(b.texte), x, options, b.correspondances) + (b.signature.trim() ? `\n\n${fusionner(sansMiseEnForme(b.signature), x, options, b.correspondances)}` : ""),
  });

  const { sansCivilite, vides } = p.bilan;
  const alertes = sansCivilite.length + vides.length + p.inconnus.length;
  const mentionsManquantes = b.source === "Texte" ? verifierMentions({ objet: b.objet, texte: b.texte, signature: b.signature, entete: p.enTete ? p.enTete.suivi.join("\n") : p.expediteur }).filter((x) => x.obligatoire && !x.present) : [];

  return (
    <div className="courriers-envoi">
      <div className="courriers-envoi__apercu">
        <div className="courriers-envoi__navigation">
          <NavigationDestinataires destinataires={destinataires} indice={p.indice} setIndice={p.setIndice} />
          {d && !d.fiche.responsable?.civilite && <span className="badge-doux">civilité inconnue</span>}
        </div>
        {d && (b.source === "Texte" ? <FeuilleApercu {...p} d={d} /> : <ApercuWord modele={p.word!.modele} d={d} options={options} correspondances={b.correspondances} />)}
      </div>

      <aside className="courriers-envoi__actions">
        <section className="bloc">
          <p className="courriers-resume__total fr-mb-1w">
            <span className="courriers-resume__nombre">{destinataires.length}</span> courrier{destinataires.length > 1 ? "s" : ""}
          </p>
          {b.maireAuMasculin && <p className="fr-text--xs texte-discret">« Madame le Maire » partout.</p>}
          <BlocRegistre b={b} maj={maj} destinataires={destinataires} />
          {mentionsManquantes.length > 0 && (
            <div className="fr-alert fr-alert--warning fr-alert--sm fr-mb-2w">
              <p>
                Mention{mentionsManquantes.length > 1 ? "s" : ""} à vérifier : {mentionsManquantes.map((x) => x.titre.toLowerCase()).join(", ")}. Voyez la relecture, à l'étape « Le courrier ».
              </p>
            </div>
          )}

          {alertes > 0 ? (
            <div className="courriers-alertes">
              {p.inconnus.length > 0 && (
                <p className="courriers-alertes__ligne courriers-alertes__ligne--erreur fr-text--sm">
                  <span className="fr-icon-error-warning-line fr-icon--sm" aria-hidden="true" /> {p.inconnus.length > 1 ? "Des champs inconnus resteront" : "Un champ inconnu restera"} tel{p.inconnus.length > 1 ? "s" : ""} quel{p.inconnus.length > 1 ? "s" : ""} : {p.inconnus.map((x) => `«${x}»`).join(", ")}.{" "}
                  <button type="button" className="fr-link fr-text--sm" onClick={() => maj({ etape: 2 })}>Les préciser</button>
                </p>
              )}
              {sansCivilite.length > 0 && (
                <ListeAlerte titre={`${sansCivilite.length} sans civilité connue`} detail="Formule « Madame, Monsieur » et accords sous leurs deux formes. Complétez la fiche dans l'annuaire : la correction servira à toute l'équipe." destinataires={sansCivilite} />
              )}
              {vides.map((v) => (
                <ListeAlerte key={v.champ} titre={`«${v.champ}» vide pour ${v.destinataires.length}`} detail="Le champ sera laissé en blanc dans ces courriers." destinataires={v.destinataires} />
              ))}
            </div>
          ) : (
            <p className="fr-text--sm texte-succes"><span className="fr-icon-check-line fr-icon--sm" aria-hidden="true" /> Rien à signaler : tous les champs sont remplis pour tous les destinataires.</p>
          )}

          <button type="button" className="fr-btn fr-btn--lg fr-icon-download-line fr-btn--icon-left courriers-envoi__principal" disabled={enCours || !destinataires.length} onClick={() => produire("lettres")}>
            {enCours ? "Préparation…" : "Télécharger le fichier Word"}
          </button>
          <p className="fr-hint-text fr-mt-1v">Un seul fichier, une lettre par page{b.source === "Word" ? ", sur votre papier à en-tête" : ""}, prêt à relire et imprimer.</p>

          {b.source === "Texte" && (
            <button type="button" className="fr-btn fr-btn--secondary fr-icon-mail-line fr-btn--icon-left fr-mt-2w" aria-expanded={courriels} onClick={() => setCourriels(!courriels)}>
              Envoyer par courriel
            </button>
          )}
          {message && <p className="fr-text--sm fr-mt-2w" role="status">{message}</p>}
        </section>

        {courriels && b.source === "Texte" && (
          <EnvoiCourriels destinataires={destinataires} preparer={preparer} ouverts={b.ouverts} onOuvert={(cle) => maj({ ouverts: [...new Set([...b.ouverts, cle])] })} />
        )}

        <details className="bloc courriers-classique">
          <summary><span className="fr-icon-settings-5-line fr-icon--sm" aria-hidden="true" /> Publipostage Word classique</summary>
          <p className="fr-text--sm fr-mt-1w">
            Pour qui préfère faire la fusion dans Word, ou ajuster une lettre avant la fusion : un document principal à vrais champs de fusion, et la base Excel qui lui correspond, colonne pour colonne. Les accords y deviennent des champs conditionnels sur la civilité.
          </p>
          <div className="fr-btns-group fr-btns-group--sm fr-btns-group--icon-left">
            <button type="button" className="fr-btn fr-btn--secondary fr-icon-file-text-line" disabled={enCours} onClick={() => produire("fusion")}>Document principal (.docx)</button>
            <button type="button" className="fr-btn fr-btn--secondary fr-icon-table-line" disabled={enCours || !destinataires.length} onClick={() => produire("base")}>Base des destinataires (.xlsx)</button>
          </div>
          <ol className="fr-text--sm">
            <li>Enregistrez les deux fichiers dans le même dossier.</li>
            <li>Ouvrez le document principal dans Word : onglet <strong>Publipostage</strong> › <strong>Sélection des destinataires</strong> › <strong>Utiliser une liste existante</strong>, puis choisissez la base Excel (feuille « Destinataires »).</li>
            <li><strong>Aperçu des résultats</strong> pour vérifier, puis <strong>Terminer et fusionner</strong>.</li>
          </ol>
        </details>
      </aside>
    </div>
  );
}

/** Une alerte repliable, avec un lien vers la fiche de chaque destinataire concerné. */
function ListeAlerte({ titre, detail, destinataires }: { titre: string; detail: string; destinataires: Destinataire[] }) {
  return (
    <details className="courriers-alertes__ligne fr-text--sm">
      <summary><span className="fr-icon-warning-line fr-icon--sm" aria-hidden="true" /> {titre}</summary>
      <p className="fr-text--xs texte-discret fr-mb-1v">{detail}</p>
      <ul className="courriers-alertes__liste">
        {destinataires.slice(0, 30).map((x) => (
          <li key={x.cle}><a className="fr-link fr-text--xs" href={lienVers({ page: "annuaire", cle: x.fiche.cle })} target="_self">{x.fiche.nom}</a></li>
        ))}
        {destinataires.length > 30 && <li className="fr-text--xs texte-discret">et {destinataires.length - 30} autres</li>}
      </ul>
    </details>
  );
}

/** L'aperçu d'une lettre rédigée dans l'outil, remplie pour un destinataire. */
function FeuilleApercu({ b, d, options, expediteur, lieu, date, enTete }: PropsEnvoi & { d: Destinataire }) {
  const remplir = (t: string) => fusionner(t, d, options, b.correspondances);
  return (
    <div className="feuille-cadre">
      <article className="feuille feuille--apercu" lang="fr" aria-label={`Courrier pour ${d.fiche.nom}`}>
        {enTete ? (
          <EnTeteCourrier papier={enTete.papier} suivi={enTete.suivi} date={enTete.date} adresse={remplir("«Adresse postale»").split("\n").map((l, i) => <span key={i}>{l}</span>)} />
        ) : (
          <>
            <div className="feuille__expediteur feuille__expediteur--fixe">{expediteur.split("\n").filter((l) => l.trim()).map((l, i) => <span key={i}>{l}</span>)}</div>
            <p className="feuille__droite feuille__date">{lieu ? `${lieu}, le ` : "Le "}{datePourFeuille(date)}</p>
            <div className="feuille__droite feuille__adresse">{remplir("«Adresse postale»").split("\n").map((l, i) => <span key={i}>{l}</span>)}</div>
          </>
        )}
        {b.objet.trim() && (
          <p className="feuille__objet"><strong>Objet :</strong> <TexteRiche texte={b.objet} remplir={remplir} enLigne /></p>
        )}
        <div className="feuille__corps feuille__corps--apercu"><TexteRiche texte={b.texte} remplir={remplir} /></div>
        {b.signature.trim() && <div className="feuille__droite feuille__signature"><TexteRiche texte={b.signature} remplir={remplir} /></div>}
      </article>
    </div>
  );
}

/** Un texte au format rangé, mis en forme ; les valeurs remplies ne sont jamais lues comme des marques. */
function TexteRiche({ texte, remplir, enLigne = false }: { texte: string; remplir: (t: string) => string; enLigne?: boolean }) {
  const lignes = lireTexteRiche(texte);
  const segmentsDe = (l: (typeof lignes)[number]) =>
    l.segments.map((s, i) => {
      let n: ReactNode = remplir(typographie(s.texte)).split("\n").flatMap((x, k) => (k ? [<br key={k} />, x] : [x]));
      if (s.souligne) n = <u>{n}</u>;
      if (s.italique) n = <em>{n}</em>;
      if (s.gras) n = <strong>{n}</strong>;
      return <span key={i}>{n}</span>;
    });
  if (enLigne) return <>{lignes.flatMap((l) => segmentsDe(l))}</>;
  const blocs: ReactNode[] = [];
  let puces: ReactNode[] = [];
  const fermer = () => {
    if (puces.length) blocs.push(<ul key={`u${blocs.length}`}>{puces}</ul>);
    puces = [];
  };
  lignes.forEach((l, i) => {
    if (l.puce) puces.push(<li key={i}>{segmentsDe(l)}</li>);
    else {
      fermer();
      blocs.push(<p key={i}>{l.segments.some((s) => s.texte) ? segmentsDe(l) : " "}</p>);
    }
  });
  fermer();
  return <>{blocs}</>;
}

/** L'aperçu d'une lettre tirée d'un modèle Word : son texte, sans sa mise en page (qui est celle de Word). */
function ApercuWord({ modele, d, options, correspondances }: { modele: ModeleWord; d: Destinataire; options: OptionsFusion; correspondances: Correspondances }) {
  const paragraphes = apercuTexte(modele, (j) => fusionner(j, d, options, correspondances));
  return (
    <div className="feuille-cadre">
      <article className="feuille feuille--apercu feuille--word" lang="fr" aria-label={`Courrier pour ${d.fiche.nom}`}>
        <p className="feuille__note fr-text--xs"><span className="fr-icon-information-line fr-icon--sm" aria-hidden="true" /> Le texte de la lettre ; la mise en page et le papier à en-tête seront ceux de votre modèle Word.</p>
        {paragraphes.map((x, i) => <p key={i}>{x ? x.split("\n").flatMap((l, k) => (k ? [<br key={k} />, l] : [l])) : " "}</p>)}
      </article>
    </div>
  );
}

/**
 * §COURRIERS-EN-DUR — Les valeurs écrites en toutes lettres alors qu'elles changent d'un destinataire
 * à l'autre (« Madame la Directrice » dans un courrier à douze personnes) : l'outil les repère et
 * propose le champ. On accepte d'un clic, ou l'on écarte la proposition.
 */
function ValeursEnDur({ b, maj, destinataires }: PropsCourrier) {
  const [ecartees, setEcartees] = useState<Set<string>>(new Set());
  const fiches = useMemo(() => [...new Map(destinataires.flatMap((d) => [d.fiche, ...d.etablissements]).map((f) => [f.cle, f])).values()], [destinataires]);
  const trouvailles = useMemo(() => {
    if (destinataires.length < 2) return [];
    return reconnaitre(b.texte.split("\n"), fiches).filter((r) => !r.bloc && r.champ !== "Date" && !ecartees.has(r.cle));
  }, [b.texte, fiches, destinataires.length, ecartees]);
  if (!trouvailles.length) return null;
  return (
    <section className="valeurs-en-dur" aria-label="Valeurs à remplacer par des champs">
      <p className="valeurs-en-dur__titre"><span aria-hidden="true">✦</span> Ce courrier part à {destinataires.length} destinataires : {trouvailles.length > 1 ? "ces valeurs sont écrites" : "cette valeur est écrite"} en toutes lettres.</p>
      <ul>
        {trouvailles.slice(0, 5).map((r) => (
          <li key={r.cle}>
            <span>« {r.valeur} »</span>
            <span className="fr-icon-arrow-right-line fr-icon--sm texte-discret" aria-hidden="true" />
            <span className="etiquette-champ etiquette-champ--champ etiquette-champ--fixe"><span className="etiquette-champ__corps">{r.champ}</span></span>
            <span className="fr-hint-text">{r.raison}</span>
            <span className="valeurs-en-dur__boutons">
              <button type="button" className="fr-btn fr-btn--sm" onClick={() => maj({ texte: remplacerDansTexte(b.texte, [r]) })}>Remplacer</button>
              <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline" onClick={() => setEcartees(new Set([...ecartees, r.cle]))}>Laisser</button>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
