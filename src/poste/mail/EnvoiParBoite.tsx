/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §MAIL-SERIE-ECRAN — Version 0.106.0 : « Envoyer les 12 messages », là où l'outil prépare des courriels
 * (publipostage de Rédiger, Courriers, relances d'une campagne). On choisit la boîte, on peut s'envoyer un
 * exemple, on confirme une fois. Sans boîte reliée, l'écran dit comment en relier une.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Fenetre } from "../../components/Fenetre";
import { dureeSerie, empreinte } from "../../lib/mailSerie";
import { nouvelIdentifiant, PieceSortante, texteVersHtml } from "../../lib/mailEcrire";
import { chargerDossiers, compteDe, dossierDuRole, lireErreur, useMail } from "./magasin";
import { composer, phraseEnvoi } from "./redactions";
import { dejaPartis, lancerSerie, useSeries } from "./serie";
import { mailEnvoyer } from "../pont";

export interface AEnvoyer {
  cle: string;
  nom: string;
  adresse: string;
  objet: string;
  /** Texte brut ; sa signature y est déjà. */
  texte: string;
  pieces?: () => Promise<PieceSortante[]>;
}

interface Props {
  titre: string;
  messages: AEnvoyer[];
  /** Ceux que l'écran compte déjà comme partis. */
  faits?: string[];
  /** Après chaque message parti, même si l'écran est fermé entre-temps. */
  onParti?: (cle: string) => Promise<void> | void;
  /** À la reprise de l'écran : partis d'ici, mais pas encore comptés. */
  onRetrouves?: (cles: string[]) => void;
  onLance?: () => void;
}

export function EnvoiParBoite({ titre, messages, faits = [], onParti, onRetrouves, onLance }: Props) {
  const e = useMail();
  const series = useSeries();
  const comptes = (e.comptes ?? []).filter((c) => c.envoi_hote && c.mot_de_passe);
  const [choix, setChoix] = useState("");
  const [confirmer, setConfirmer] = useState(false);
  const [refaire, setRefaire] = useState(false);
  const [essai, setEssai] = useState<{ etat: "envoi" | "parti" | "echec"; texte: string } | null>(null);
  const compte = comptes.find((c) => c.id === choix) ?? comptes[0];
  const l = useMemo(() => messages.map((m) => ({ ...m, empreinte: empreinte(m.adresse, m.objet, m.texte) })), [messages]);
  const partis = useMemo(() => dejaPartis(l), [l, series]); // eslint-disable-line react-hooks/exhaustive-deps
  const nouveaux = l.filter((m) => partis.has(m.cle) && !faits.includes(m.cle)).map((m) => m.cle);
  const retrouves = useRef(onRetrouves);
  retrouves.current = onRetrouves;
  useEffect(() => {
    if (nouveaux.length) retrouves.current?.(nouveaux);
  }, [nouveaux.join("|")]); // eslint-disable-line react-hooks/exhaustive-deps

  const enCours = series.find((s) => s.phase !== "fini" && s.messages.some((m) => l.some((x) => x.empreinte === m.empreinte)));
  const reste = refaire ? l : l.filter((m) => !partis.has(m.cle) && !faits.includes(m.cle));

  if (!comptes.length)
    return (
      <p className="serie-invite">
        <span className="fr-icon-mail-line" aria-hidden="true" />
        <span><a href="#/boite-mail">Reliez votre boîte mail</a> pour envoyer directement d'ici, un message à chacun.</span>
      </p>
    );

  const fabriquer = async (m: AEnvoyer, vers = m.adresse, nom = m.nom) => {
    const c = compteDe(compte!.id)!;
    const messageId = nouvelIdentifiant(c.adresse);
    return { messageId, octets: composer(c.id, { a: { nom, adresse: vers }, objet: m.objet, html: texteVersHtml(m.texte.replace(/\s+$/, "")), pieces: (await m.pieces?.()) ?? [], messageId }) };
  };
  const exemple = async () => {
    const m = reste[0] ?? l[0];
    setEssai({ etat: "envoi", texte: "Envoi de l'exemple…" });
    try {
      await chargerDossiers(compte!.id).catch(() => undefined);
      const { octets } = await fabriquer(m, compte!.adresse, compte!.nom);
      // Sans copie dans « Envoyés » : ce n'est qu'un exemple.
      await mailEnvoyer(compte!.id, [compte!.adresse], "", octets);
      setEssai({ etat: "parti", texte: `Le message destiné à « ${m.nom} » vous est envoyé, à ${compte!.adresse}. Relisez-le avant d'envoyer aux autres.` });
    } catch (x) {
      const r = lireErreur(x);
      setEssai({ etat: "echec", texte: r.code ? phraseEnvoi(r.code === "refus" ? { ...r, code: "serveur-envoi" } : r) : `L'exemple n'a pas pu être préparé : ${r.message}` });
    }
  };
  const lancer = () => {
    setConfirmer(false);
    setRefaire(false);
    lancerSerie(titre, compte!.id, reste.map((m) => ({ cle: m.cle, nom: m.nom, adresse: m.adresse, empreinte: m.empreinte, fabriquer: () => fabriquer(m) })), { parti: (cle) => onParti?.(cle) });
    onLance?.();
  };
  const n = reste.length;
  return (
    <div className="serie-envoi">
      {enCours ? (
        <p className="serie-invite" role="status"><span className="fr-icon-send-plane-line" aria-hidden="true" /><span><strong>{enCours.faits.length} sur {enCours.messages.length}</strong> partis. Vous pouvez continuer à travailler : le suivi reste en bas à gauche.</span></p>
      ) : n ? (
        <>
          {comptes.length > 1 && (
            <div className="fr-select-group fr-mb-2w">
              <label className="fr-label" htmlFor="serie-boite">Depuis la boîte</label>
              <select id="serie-boite" className="fr-select" value={compte!.id} onChange={(x) => { setChoix(x.target.value); setEssai(null); }}>
                {comptes.map((c) => <option key={c.id} value={c.id}>{c.nom} ({c.adresse})</option>)}
              </select>
            </div>
          )}
          <button type="button" className="fr-btn fr-btn--icon-left fr-icon-send-plane-line" onClick={() => setConfirmer(true)}>{n > 1 ? `Envoyer les ${n} messages` : `Envoyer à ${reste[0].nom}`}</button>
          <button type="button" className="fr-btn fr-btn--tertiary fr-btn--sm" disabled={essai?.etat === "envoi"} onClick={() => void exemple()}>M'envoyer un exemple</button>
          {essai && <p className={`fr-text--sm fr-mb-0${essai.etat === "echec" ? " fr-error-text" : ""}`} role="status">{essai.texte}</p>}
        </>
      ) : (
        <p className="serie-invite" role="status">
          <span className="fr-icon-checkbox-circle-line texte-succes" aria-hidden="true" />
          <span>{l.length > 1 ? `Les ${l.length} messages sont partis.` : "Le message est parti."} <button type="button" className="fr-link fr-text--sm" onClick={() => setRefaire(true)}>Envoyer à nouveau</button></span>
        </p>
      )}
      {/* Hors de la fenêtre qui m'accueille parfois : posée dedans, celle-ci se calerait sur elle. */}
      {confirmer && createPortal(
        <Fenetre titre={n > 1 ? `Envoyer ${n} messages ?` : "Envoyer ce message ?"} onFermer={() => setConfirmer(false)}>
          <p>{n > 1 ? "Chacun reçoit le sien et ne voit pas les autres" : `À ${reste[0].adresse}`}. {n > 1 ? "Ils partent" : "Il part"} de <strong>{compte!.adresse}</strong>{n > 1 ? `, l'un après l'autre : ${dureeSerie(n)}, logiciel ouvert.` : "."}</p>
          <ul className="serie-liste">
            {reste.map((m) => <li key={m.cle}><strong>{m.nom}</strong> <span>{m.adresse}</span></li>)}
          </ul>
          <div className="fenetre__actions">
            <button type="button" className="fr-btn fr-btn--secondary" onClick={() => setConfirmer(false)}>Annuler</button>
            <button type="button" className="fr-btn" onClick={lancer}>{n > 1 ? `Envoyer les ${n} messages` : "Envoyer"}</button>
          </div>
        </Fenetre>,
        document.body,
      )}
    </div>
  );
}
