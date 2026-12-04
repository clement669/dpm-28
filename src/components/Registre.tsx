/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §REGISTRE-GESTES — Ce que l'on fait du registre, où qu'on soit : enregistrer un courrier, faire
 * avancer son circuit, le joindre une fois signé. Partagé par la page du registre, les courriers
 * et la fiche d'un dossier.
 *
 * Avancer dans le circuit pose ou lève la situation « En attente de signature » du dossier
 * rattaché (§SITUATIONS) : le dossier dit de lui-même qu'il attend un parapheur, et ce
 * qu'il attend. Sans dossier, le chef de division reçoit une notification au moment du visa.
 */
import { FormEvent, useMemo, useState } from "react";
import { useMagasin } from "../donnees/magasin";
import { transport } from "../donnees/transport";
import { estChefDivision, nomAgent, trouverAgent } from "../lib/agents";
import {
  CLE_SIGNATAIRES,
  DESCRIPTIONS,
  EntreeRegistre,
  EtatRegistre,
  etapes,
  lireSignataires,
  Nature,
  NATURES,
  numeroter,
  passage,
  Signataire,
  SIGNATAIRE_REDACTEUR,
} from "../lib/registre";
import { horodatage } from "../lib/dates";
import { Fenetre } from "./Fenetre";

/** Les numéros du registre et les signataires, tenus à jour. */
export function useRegistre() {
  const m = useMagasin();
  const numeros = useMemo(() => numeroter(m.registre), [m.registre]);
  const signataires = useMemo(() => lireSignataires(m.configuration[CLE_SIGNATAIRES]), [m.configuration]);
  const numero = (e: Pick<EntreeRegistre, "id">) => numeros.get(e.id) ?? "numéro en cours";
  const signataire = (id: string): Signataire | undefined => (id === "redacteur" ? SIGNATAIRE_REDACTEUR : signataires.find((s) => s.id === id));
  return { numeros, numero, signataires, signataire };
}

export function useActionsRegistre() {
  const m = useMagasin();
  const { numero } = useRegistre();
  const moi = m.moiReel?.email ?? "";

  /** Pose une étape du circuit, et ce qui va avec dans le dossier. */
  const avancer = async (e: EntreeRegistre, etat: EtatRegistre) => {
    const quand = Date.now();
    const circuit = [...e.circuit, { etat, le: Math.floor(quand / 1000), par: moi }];
    await m.ecrireAvecSignal([["UpdateRecord", "Registre", e.id, { Etat: etat, Circuit: JSON.stringify(circuit) }]]);
    const n = numero(e);
    const ouvertes = m.situations.filter((s) => s.dossier === e.dossier && s.fin === null && s.type === "En attente de signature" && s.demande.includes(n));
    if (e.dossier && etat !== "Au visa") for (const s of ouvertes) await m.leverSituation(s, quand);
    const chef = m.agents.find((a) => a.actif && estChefDivision(a));
    if (etat === "Au visa") {
      if (e.dossier) await m.ajouterSituation({ dossier: e.dossier, tache: 0, type: "En attente de signature", aupresAgent: chef?.id ?? 0, aupresExterne: chef ? "" : "Chef de division", demande: `Visa du parapheur ${n} : ${e.objet}` }, quand);
      else if (chef) await m.notifier([{ destinataires: [chef.id], type: "demande", titre: "Un parapheur à viser", texte: `${n} : ${e.objet}`, dossier: 0, lien: `#/registre/${e.id}` }]);
    }
    if (etat === "Au cabinet" && e.dossier) {
      await m.ajouterSituation({ dossier: e.dossier, tache: 0, type: "En attente de signature", aupresAgent: 0, aupresExterne: "Cabinet", demande: `Signature du parapheur ${n} : ${e.objet}` }, quand);
    }
  };

  /** Joint le document signé (souvent un scan : il devient cherchable et léger, §NUMERISATION-PREPARER). */
  const joindre = async (e: EntreeRegistre, f: File, surAvance?: (message: string) => void) => {
    const { preparerFichier } = await import("../technique/numerisation");
    const p = await preparerFichier(f, surAvance);
    surAvance?.("Envoi du document…");
    const id = await transport.envoyerFichier(p.fichier);
    await m.ecrireAvecSignal([["UpdateRecord", "Registre", e.id, { Fichier: ["L", id] }]]);
    return p.traitement;
  };

  return { avancer, joindre };
}

// ————————————————————————————————————————————————————————————— Affichage

export function BadgeEtat({ etat }: { etat: EtatRegistre }) {
  const classe =
    etat === "Envoyé" ? "fr-badge--success" : etat === "Annulé" ? "" : etat === "Signé" ? "fr-badge--info" : etat === "En préparation" ? "fr-badge--new" : "fr-badge--warning";
  return <span className={`fr-badge fr-badge--sm fr-badge--no-icon ${classe}`} title={DESCRIPTIONS[etat]}>{etat}</span>;
}

/** Le circuit, en étapes (DSFR « indicateur d'étapes », lu de gauche à droite). */
export function CircuitRegistre({ e }: { e: EntreeRegistre }) {
  const m = useMagasin();
  const liste = etapes(e.nature);
  const i = e.etat === "Annulé" ? -1 : liste.indexOf(e.etat);
  const qui = (email: string) => nomAgent(trouverAgent(m.agents, email)) || email;
  return (
    <ol className="circuit" aria-label="Circuit du courrier">
      {liste.map((x, n) => {
        const p = passage(e, x);
        const etat = n < i ? "fait" : n === i ? "courant" : "avenir";
        return (
          <li key={x} className={`circuit__etape circuit__etape--${etat}`} aria-current={etat === "courant" ? "step" : undefined}>
            <span className="circuit__puce" aria-hidden="true">{n < i ? <span className="fr-icon-check-line fr-icon--xs" /> : n + 1}</span>
            <span className="circuit__nom">{x}</span>
            {p && n <= i && (
              <span className="circuit__quand" title={`${horodatage(p.le)}${p.par ? `, par ${qui(p.par)}` : ""}`}>
                {new Date(p.le * 1000).toLocaleDateString("fr-FR", { day: "numeric", month: "short" })}
              </span>
            )}
          </li>
        );
      })}
    </ol>
  );
}

// ————————————————————————————————————————————————————————————— Enregistrer

export interface PreRemplissage {
  objet?: string;
  destinataires?: string;
  nbDestinataires?: number;
  dossier?: number;
  nature?: Nature;
  signataire?: string;
  courrier?: number;
}

/**
 * §REGISTRE-ENREGISTRER — La fenêtre qui enregistre un courrier au registre et donne son numéro.
 * onEnregistre reçoit l'identifiant de la ligne : le numéro se lit ensuite dans useRegistre.
 */
export function FenetreEnregistrer({ initial = {}, onFermer, onEnregistre }: { initial?: PreRemplissage; onFermer: () => void; onEnregistre?: (id: number) => void }) {
  const m = useMagasin();
  const { signataires } = useRegistre();
  const [objet, setObjet] = useState(initial.objet ?? "");
  const [nature, setNature] = useState<Nature>(initial.nature ?? "Courrier");
  const [destinataires, setDestinataires] = useState(initial.destinataires ?? "");
  const [dossier, setDossier] = useState(initial.dossier ?? 0);
  const [signataire, setSignataire] = useState(initial.signataire ?? signataires[0]?.id ?? "redacteur");
  const [note, setNote] = useState("");
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState("");
  const dossiers = useMemo(() => m.dossiers.filter((d) => d.avancement !== "Terminé" && d.avancement !== "Abandonné").sort((a, b) => a.titre.localeCompare(b.titre, "fr")), [m.dossiers]);
  const sig = nature === "Courriel" ? "redacteur" : signataire;

  const enregistrer = async (e: FormEvent) => {
    e.preventDefault();
    if (!objet.trim()) return setErreur("Indiquez l'objet du courrier.");
    setEnCours(true);
    try {
      const quand = Math.floor(Date.now() / 1000);
      const r = await m.ecrireAvecSignal([
        [
          "AddRecord",
          "Registre",
          null,
          {
            Annee: new Date().getFullYear(),
            Objet: objet.trim(),
            Nature: nature,
            Destinataires: destinataires.trim(),
            NbDestinataires: initial.nbDestinataires ?? (destinataires.trim() ? 1 : 0),
            Dossier: dossier || null,
            Le: quand,
            Signataire: sig,
            Etat: "En préparation",
            Circuit: JSON.stringify([{ etat: "En préparation", le: quand, par: m.moiReel?.email ?? "" }]),
            Courrier: initial.courrier || null,
            Note: note.trim(),
          },
        ],
      ]);
      onEnregistre?.(Number(r[0]));
    } catch (x) {
      setErreur(`L'enregistrement n'a pas abouti : ${x instanceof Error ? x.message : String(x)}`);
      setEnCours(false);
    }
  };

  return (
    <Fenetre titre="Enregistrer au registre du courrier départ" onFermer={onFermer}>
      <form onSubmit={(e) => void enregistrer(e)}>
        <p className="fr-text--sm texte-discret">Le courrier reçoit son numéro dès l'enregistrement. Ce numéro ne sera jamais réattribué, même si le courrier est abandonné.</p>
        <div className="fr-input-group">
          <label className="fr-label" htmlFor="reg-objet">Objet</label>
          <input id="reg-objet" className="fr-input" value={objet} onChange={(e) => setObjet(e.target.value)} required />
        </div>
        <fieldset className="fr-fieldset">
          <legend className="fr-fieldset__legend fr-text--regular">Nature</legend>
          {NATURES.map((n) => (
            <div className="fr-fieldset__element fr-fieldset__element--inline" key={n}>
              <div className="fr-radio-group fr-radio-group--sm">
                <input type="radio" id={`reg-nature-${n}`} name="reg-nature" checked={nature === n} onChange={() => setNature(n)} />
                <label className="fr-label" htmlFor={`reg-nature-${n}`}>{n}</label>
              </div>
            </div>
          ))}
        </fieldset>
        <div className="fr-input-group">
          <label className="fr-label" htmlFor="reg-dest">Destinataires</label>
          <input id="reg-dest" className="fr-input" value={destinataires} onChange={(e) => setDestinataires(e.target.value)} />
        </div>
        <div className="grille-2">
          <div className="fr-select-group">
            <label className="fr-label" htmlFor="reg-sig">Signataire</label>
            <select id="reg-sig" className="fr-select" value={sig} disabled={nature === "Courriel"} onChange={(e) => setSignataire(e.target.value)}>
              {signataires.map((s) => <option key={s.id} value={s.id}>{s.libelle}</option>)}
              <option value="redacteur">{SIGNATAIRE_REDACTEUR.libelle}</option>
            </select>
            {nature === "Courriel" && <p className="fr-hint-text">Un courriel se signe soi-même.</p>}
          </div>
          <div className="fr-select-group">
            <label className="fr-label" htmlFor="reg-dossier">Dossier <span className="fr-hint-text">Facultatif</span></label>
            <select id="reg-dossier" className="fr-select" value={dossier} onChange={(e) => setDossier(Number(e.target.value))}>
              <option value={0}>Aucun</option>
              {dossiers.map((d) => <option key={d.id} value={d.id}>{d.titre}</option>)}
            </select>
          </div>
        </div>
        <div className="fr-input-group">
          <label className="fr-label" htmlFor="reg-note">Note <span className="fr-hint-text">Facultative : pièces jointes, précisions pour le cabinet…</span></label>
          <input id="reg-note" className="fr-input" value={note} onChange={(e) => setNote(e.target.value)} />
        </div>
        {erreur && <p className="fr-error-text" role="alert">{erreur}</p>}
        <ul className="fr-btns-group fr-btns-group--inline fr-btns-group--right">
          <li><button type="button" className="fr-btn fr-btn--secondary" onClick={onFermer}>Annuler</button></li>
          <li><button type="submit" className="fr-btn" disabled={enCours}>{enCours ? "Enregistrement…" : "Enregistrer et obtenir le numéro"}</button></li>
        </ul>
      </form>
    </Fenetre>
  );
}

/** Copie un texte, et le dit. */
export function BoutonCopier({ texte, libelle = "Copier" }: { texte: string; libelle?: string }) {
  const [fait, setFait] = useState(false);
  return (
    <button
      type="button"
      className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline fr-icon-clipboard-line fr-btn--icon-left"
      onClick={() => {
        void navigator.clipboard?.writeText(texte).then(() => {
          setFait(true);
          window.setTimeout(() => setFait(false), 1800);
        });
      }}
    >
      {fait ? "Copié" : libelle}
    </button>
  );
}
