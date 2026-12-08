/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §FEUILLE-DE-ROUTE-FENETRE — Ajouter ou modifier une étape à venir (administrateur).
 *
 * Elle s'ouvre depuis la feuille de route, ou depuis une idée de l'espace technicien (« Ajouter à la
 * feuille de route ») : l'étape garde alors le lien vers l'idée, son auteur est crédité et prévenu,
 * et le retour passe « En cours ». Une étape préparée à l'avance se colle d'un coup
 * (§FEUILLE-DE-ROUTE-BLOC) : les champs se remplissent, il ne reste qu'à vérifier.
 */
import { FormEvent, useState } from "react";
import { useMagasin } from "../donnees/magasin";
import { transport } from "../donnees/transport";
import { trouverAgent } from "../lib/agents";
import { Etape, iconeEtape, lireBlocEtape, StatutEtape, STATUTS_ETAPE, THEMES_FONCTION } from "../lib/feuilleDeRoute";
import { MessageErreur } from "./Erreur";
import { Fenetre } from "./Fenetre";

/** Des périodes toutes prêtes, proposées à la saisie (on peut en écrire une autre). */
const PERIODES = ["Début 2027", "Printemps 2027", "Été 2027", "Rentrée 2027", "Fin 2027", "Courant 2027", "Selon les moyens"];

/** Quelques icônes du DSFR pour une étape (sinon, celle de son thème). */
const ICONES: [string, string][] = [
  ["", "Celle du thème"],
  ["fr-icon-lightbulb-line", "Ampoule"],
  ["fr-icon-folder-2-line", "Dossier"],
  ["fr-icon-team-line", "Équipe"],
  ["fr-icon-calendar-2-line", "Calendrier"],
  ["fr-icon-article-line", "Écrit"],
  ["fr-icon-mail-line", "Courrier"],
  ["fr-icon-road-map-line", "Carte"],
  ["fr-icon-map-pin-2-line", "Repère"],
  ["fr-icon-tools-line", "Outils"],
  ["fr-icon-line-chart-line", "Graphique"],
  ["fr-icon-global-line", "Langues"],
  ["fr-icon-server-line", "Serveur"],
  ["fr-icon-palette-line", "Apparence"],
];

const AUTRE = "Autre";

export interface DepuisIdee {
  retour: number;
  auteur: string;
  texte: string;
  theme: string;
}

interface Props {
  /** L'étape à modifier ; absente pour une nouvelle étape. */
  etape?: Etape;
  /** Une nouvelle étape tirée d'une idée de l'équipe. */
  idee?: DepuisIdee;
  /** Rang donné à une nouvelle étape ; à défaut, à la suite des autres. */
  ordre?: number;
  onFermer: () => void;
  onEnregistree: () => void;
}

export function FenetreEtape({ etape, idee, ordre, onFermer, onEnregistree }: Props) {
  const m = useMagasin();
  const themeDepart = etape?.theme ?? idee?.theme.replace(/^Autre : /, "") ?? "";
  const [titre, setTitre] = useState(etape?.titre ?? (idee ? idee.texte.split(/[.!?\n]/)[0].slice(0, 80) : ""));
  const [resume, setResume] = useState(etape?.resume ?? idee?.texte ?? "");
  const [periode, setPeriode] = useState(etape?.periode ?? "");
  const [statut, setStatut] = useState<StatutEtape>(etape?.statut ?? "À venir");
  const [theme, setTheme] = useState(THEMES_FONCTION.includes(themeDepart as never) || !themeDepart ? themeDepart : AUTRE);
  const [themeLibre, setThemeLibre] = useState(THEMES_FONCTION.includes(themeDepart as never) ? "" : themeDepart);
  const [icone, setIcone] = useState(etape?.icone ?? "");
  const [colle, setColle] = useState("");
  const [remplis, setRemplis] = useState(0);
  const [supprimer, setSupprimer] = useState(false);
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState<unknown>(null);

  /** Une étape préparée, collée d'un coup : les champs trouvés remplacent ceux du formulaire. */
  const coller = (texte: string) => {
    setColle(texte);
    const lu = lireBlocEtape(texte);
    if (lu.titre !== undefined) setTitre(lu.titre);
    if (lu.resume !== undefined) setResume(lu.resume);
    if (lu.periode !== undefined) setPeriode(lu.periode);
    if (lu.statut !== undefined) setStatut(lu.statut);
    if (lu.theme !== undefined) {
      const connu = THEMES_FONCTION.includes(lu.theme as never);
      setTheme(connu ? lu.theme : AUTRE);
      setThemeLibre(connu ? "" : lu.theme);
    }
    if (lu.icone !== undefined) setIcone(lu.icone);
    setRemplis(Object.keys(lu).length);
  };

  const themeEcrit = theme === AUTRE ? themeLibre.trim() : theme;

  async function enregistrer(e: FormEvent) {
    e.preventDefault();
    if (!titre.trim()) return;
    setEnvoi(true);
    try {
      const valeurs = { Titre: titre.trim(), Resume: resume.trim(), Periode: periode.trim(), Statut: statut, Theme: themeEcrit, Icone: icone };
      if (etape) {
        await m.ecrire([["UpdateRecord", "FeuilleDeRoute", etape.id, valeurs]]);
        // Une étape qui vient d'être publiée : celles et ceux qui l'attendaient sont prévenus.
        if (statut === "Publiée" && etape.statut !== "Publiée") {
          const soutiens = (await transport.lireTable("Soutiens")).filter((l) => Number(l.Etape) === etape.id).map((l) => String(l.Auteur ?? ""));
          const dest = soutiens.map((a) => trouverAgent(m.agents, a)?.id).filter((x): x is number => !!x);
          const auteur = trouverAgent(m.agents, etape.suggereePar)?.id;
          const tous = [...new Set([...dest, ...(auteur ? [auteur] : [])])];
          if (tous.length) await m.notifier([{ destinataires: tous, type: "retour", titre: "C'est publié !", texte: `« ${titre.trim()} », que vous attendiez, est arrivé dans l'outil.`, dossier: 0, lien: "#/feuille-de-route" }]);
        }
      } else {
        const rang = ordre ?? Math.max(0, ...(await transport.lireTable("FeuilleDeRoute")).map((l) => Number(l.Ordre) || 0)) + 1;
        const r = await m.ecrire([["AddRecord", "FeuilleDeRoute", null, { ...valeurs, Ordre: rang, CreeLe: Math.floor(Date.now() / 1000), Retour: idee?.retour ?? 0, SuggereePar: idee?.auteur ?? "" }]]);
        const id = Number(r[0]) || 0;
        if (idee) {
          await m.ecrire([["UpdateRecord", "Retours", idee.retour, { Statut: "En cours", Etape: id }]]);
          const dest = trouverAgent(m.agents, idee.auteur);
          if (dest) await m.notifier([{ destinataires: [dest.id], type: "retour", titre: "Votre idée entre dans la feuille de route", texte: `« ${titre.trim()} » : merci pour la suggestion !`, dossier: 0, lien: "#/feuille-de-route" }]);
        }
      }
      onEnregistree();
    } catch (x) {
      setErreur(x);
      setEnvoi(false);
    }
  }

  async function effacer() {
    if (!etape) return;
    setEnvoi(true);
    try {
      await m.ecrire([["RemoveRecord", "FeuilleDeRoute", etape.id]]);
      onEnregistree();
    } catch (x) {
      setErreur(x);
      setEnvoi(false);
    }
  }

  return (
    <Fenetre titre={etape ? "Modifier l'étape" : idee ? "Ajouter l'idée à la feuille de route" : "Ajouter une étape"} onFermer={onFermer}>
      {erreur !== null && <MessageErreur erreur={erreur} onFermer={() => setErreur(null)} />}
      <form onSubmit={(e) => void enregistrer(e)} className="fenetre-etape">
        <details className="fenetre-etape__coller" open={!etape && !idee}>
          <summary>Coller une étape préparée</summary>
          <p className="fr-text--sm texte-discret fr-mb-1w">Collez ici un bloc « Étape : …, Période : …, Résumé : … » : les champs se remplissent d'eux-mêmes.</p>
          <textarea className="fr-input" rows={4} aria-label="Étape préparée" value={colle} onChange={(e) => coller(e.target.value)} placeholder={"Étape : …\nPériode : …\nStatut : À venir\nThème : …\nRésumé : …"} />
          {colle.trim() !== "" && (
            <p className={`fr-text--sm fr-mt-1w fr-mb-0 ${remplis ? "fenetre-etape__lu" : "fr-error-text"}`} role="status">
              {remplis ? `${remplis} champ${remplis > 1 ? "s" : ""} rempli${remplis > 1 ? "s" : ""} : vérifiez-les ci-dessous.` : "Je ne reconnais aucun champ dans ce texte."}
            </p>
          )}
        </details>
        <div className="fr-input-group">
          <label className="fr-label" htmlFor="etape-titre">Titre</label>
          <input className="fr-input" id="etape-titre" value={titre} onChange={(e) => setTitre(e.target.value)} required maxLength={120} />
        </div>
        <div className="fenetre-etape__ligne">
          <div className="fr-input-group">
            <label className="fr-label" htmlFor="etape-periode">Période <span className="fr-hint-text">Une saison plutôt qu'un jour</span></label>
            <input className="fr-input" id="etape-periode" list="etape-periodes" value={periode} onChange={(e) => setPeriode(e.target.value)} placeholder="Début 2027" />
            <datalist id="etape-periodes">{PERIODES.map((p) => <option key={p} value={p} />)}</datalist>
          </div>
          <div className="fr-select-group">
            <label className="fr-label" htmlFor="etape-statut">Statut</label>
            <select className="fr-select" id="etape-statut" value={statut} onChange={(e) => setStatut(e.target.value as StatutEtape)}>
              {STATUTS_ETAPE.map((s) => <option key={s} value={s}>{s === "Publiée" ? "Publiée (sort de la feuille de route)" : s}</option>)}
            </select>
          </div>
        </div>
        <div className="fenetre-etape__ligne">
          <div className="fr-select-group">
            <label className="fr-label" htmlFor="etape-theme">Thème</label>
            <select className="fr-select" id="etape-theme" value={theme} onChange={(e) => setTheme(e.target.value)}>
              <option value="">Aucun</option>
              {THEMES_FONCTION.map((t) => <option key={t} value={t}>{t}</option>)}
              <option value={AUTRE}>Autre…</option>
            </select>
          </div>
          <div className="fr-select-group">
            <label className="fr-label" htmlFor="etape-icone">
              Icône <span className={`fenetre-etape__apercu ${iconeEtape({ icone, theme: themeEcrit })}`} aria-hidden="true" />
            </label>
            <select className="fr-select" id="etape-icone" value={icone} onChange={(e) => setIcone(e.target.value)}>
              {ICONES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              {icone && !ICONES.some(([v]) => v === icone) && <option value={icone}>{icone}</option>}
            </select>
          </div>
        </div>
        {theme === AUTRE && (
          <div className="fr-input-group">
            <label className="fr-label" htmlFor="etape-theme-libre">Autre thème</label>
            <input className="fr-input" id="etape-theme-libre" value={themeLibre} onChange={(e) => setThemeLibre(e.target.value)} />
          </div>
        )}
        <div className="fr-input-group">
          <label className="fr-label" htmlFor="etape-resume">Résumé <span className="fr-hint-text">Une ou deux phrases, pour toute l'équipe</span></label>
          <textarea className="fr-input" id="etape-resume" rows={3} value={resume} onChange={(e) => setResume(e.target.value)} />
        </div>
        {idee && <p className="fr-text--sm texte-discret"><span className="fr-icon-lightbulb-line fr-icon--sm" aria-hidden="true" /> L'idée sera créditée à son auteur, qui en sera prévenu ; le retour passera « En cours ».</p>}
        <div className="fenetre__actions">
          {etape && (supprimer ? (
            <button type="button" className="fr-btn fr-btn--tertiary fr-btn--icon-left fr-icon-delete-line fenetre-etape__supprimer" disabled={envoi} onClick={() => void effacer()}>Confirmer la suppression</button>
          ) : (
            <button type="button" className="fr-btn fr-btn--tertiary-no-outline fr-btn--icon-left fr-icon-delete-line fenetre-etape__supprimer" onClick={() => setSupprimer(true)}>Supprimer</button>
          ))}
          <button type="button" className="fr-btn fr-btn--secondary" onClick={onFermer}>Annuler</button>
          <button type="submit" className="fr-btn" disabled={!titre.trim() || envoi}>Enregistrer</button>
        </div>
      </form>
    </Fenetre>
  );
}
