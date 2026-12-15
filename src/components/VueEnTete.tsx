/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §ECRITS-ENTETE-VUE — Version 0.21.0 : l'en-tête d'un courrier, inséré d'un clic.
 *
 * Tout s'y remplit seul (§PAPIER-ENTETE) et tout reste modifiable, d'un clic sur la partie voulue :
 *  - la date : un petit calendrier (et la ville) ; à l'insertion, c'est la date du jour ;
 *  - le bloc « suivi par » : la liste des agents, à cocher (un ou plusieurs, dans l'ordre où on les
 *    coche) ; leurs noms, leur ligne directe et les adresses du bureau s'y reportent. Le texte peut
 *    aussi être retouché à la main ; « Revenir au texte automatique » efface la retouche ;
 *  - le nom du service, à droite du bloc-marque.
 *
 * Le bloc-marque et les données fixes viennent du papier à en-tête de la division, réglé par
 * l'administrateur (fenêtre « Papier à en-tête », ouverte d'ici).
 */
import { NodeViewProps, NodeViewWrapper } from "@tiptap/react";
import { useContext, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useMagasin } from "../donnees/magasin";
import { transport } from "../donnees/transport";
import { Agent, nomAgent, normaliserEmail } from "../lib/agents";
import { AttrsEnTete } from "../lib/editeurProcedure";
import { aujourdhuiIso, BureauPapier, CLE_PAPIER, ligneDate, lignesSuivi, ligneSuiviForte, lirePapier, PapierEnTete, LARGEUR_LOGO_CHARTE, largeurLogoUtile, lignesMention, proportionsMention } from "../lib/papierEnTete";
import { BUREAUX } from "../lib/referentiels";
import { preparerImage } from "../technique/images";
import { reglagesDe } from "../lib/editeurProcedure";
import { BulleFlottante, MiniCalendrier } from "./BulleFlottante";
import { Fenetre } from "./Fenetre";
import { useAdresseImage } from "./VueImage";
import { EditeurContexte } from "./EditeurCourrier";
import { fusionner } from "../lib/publipostage";

const sansAccents = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** Le bloc « suivi par » en lignes : retouché à la main, ou composé à partir des agents. */
export function lignesDuSuivi(a: AttrsEnTete, papier: PapierEnTete, agents: Agent[]): string[] {
  return a.suiviTexte !== null && a.suiviTexte !== undefined ? a.suiviTexte.split("\n") : lignesSuivi(papier, agents, a.suivis ?? []);
}

export function BlocMarque({ papier }: { papier: PapierEnTete }) {
  const mention = papier.mentionBloc.trim();
  // §PAPIER-MENTION-PROPORTIONS : tout est calculé d'après la largeur du logo. Le navigateur pose
  // la ligne de base de Marianne à 0,85 corps du haut d'une ligne de 1,2 corps (mesuré).
  const p = proportionsMention(papier.largeurBloc);
  // Le filet est un élément à part, pas une bordure : le navigateur arrondit l'épaisseur d'une
  // bordure au pixel près, ce qui le rendait trop fin.
  const filet: React.CSSProperties = { marginLeft: `${p.ecart}cm`, width: `${Math.max(p.filet, 0.02)}cm` };
  const style: React.CSSProperties = {
    paddingLeft: `${p.retrait}cm`,
    paddingTop: `${Math.max(0, p.premiereBase - 0.85 * p.corps)}cm`,
    fontSize: `${p.corps}cm`,
    lineHeight: p.interligne,
  };
  return (
    <span className="en-tete__marque">
      <ImageBlocMarque papier={papier} />
      {mention && <span className="en-tete__filet" style={filet} aria-hidden="true" />}
      {mention && <span className="en-tete__mention" style={style}>{lignesMention(mention).map((l, i) => <span key={i}>{l}<br /></span>)}</span>}
    </span>
  );
}

/**
 * §PAPIER-SERVICE-PROPORTIONS — Version 0.21.4 : avec une mention, le nom du service suit lui
 * aussi le logo (12 points pour un logo de 3,9 cm), le haut de ses capitales aligné sur celui de la
 * mention. Le navigateur pose la ligne de base de Marianne à (interligne − 1) / 2 + 0,75 corps.
 */
export function styleService(papier: PapierEnTete): React.CSSProperties | undefined {
  if (!papier.mentionBloc.trim()) return undefined;
  const p = proportionsMention(papier.largeurBloc);
  return {
    fontSize: `${p.corpsService}cm`,
    lineHeight: p.interligneService,
    paddingTop: `${Math.max(0, p.baseService - ((p.interligneService - 1) / 2 + 0.75) * p.corpsService)}cm`,
    alignSelf: "flex-start",
  };
}

function ImageBlocMarque({ papier }: { papier: PapierEnTete }) {
  const src = useAdresseImage(papier.blocMarque?.piece ?? 0);
  if (!papier.blocMarque) return <span className="en-tete__bloc-vide" style={{ width: `${papier.largeurBloc}cm` }}>Bloc-marque<br /><small>à déposer dans le papier à en-tête</small></span>;
  const h = papier.blocMarque.largeurPx ? (papier.largeurBloc * papier.blocMarque.hauteurPx) / papier.blocMarque.largeurPx : 3;
  return src ? <img className="en-tete__bloc" src={src} alt="Bloc-marque" style={{ width: `${papier.largeurBloc}cm`, height: `${h}cm` }} /> : <span className="en-tete__bloc-vide" style={{ width: `${papier.largeurBloc}cm`, height: `${h}cm` }} aria-busy="true" />;
}

/** §ENTETE-POLICE — 0.78.0 : les polices proposées pour l'en-tête (les mêmes que celles du document). */
const PILES: Record<string, string> = { Arial: "Arial, 'Liberation Sans', Helvetica, sans-serif", Marianne: "Marianne, Arial, sans-serif" };

/** Un réglage de l'en-tête : quelques choix en boutons, l'actif en évidence. */
function ReglageEnTete({ libelle, valeur, choix, onChoix }: { libelle: string; valeur: string; choix: [string, string][]; onChoix: (v: string) => void }) {
  return (
    <div className="en-tete-police__ligne" role="radiogroup" aria-label={libelle}>
      <span className="fr-label">{libelle}</span>
      <div className="signature-mentions__places">
        {choix.map(([v, l]) => (
          <button key={v || "defaut"} type="button" role="radio" aria-checked={valeur === v} className={`signature-mentions__place${valeur === v ? " est-actif" : ""}`} onMouseDown={(e) => e.preventDefault()} onClick={() => onChoix(v)}>
            {l}
          </button>
        ))}
      </div>
    </div>
  );
}

export function VueEnTete({ node, updateAttributes, deleteNode, selected, editor }: NodeViewProps) {
  const m = useMagasin();
  const a = node.attrs as AttrsEnTete;
  // §PAPIER-LARGEUR-UTILE : le logo est réduit si l'en-tête ne tient pas dans la largeur du texte.
  const reglagesDoc = reglagesDe(editor.state.doc.attrs);
  const largeurTexte = 21 - reglagesDoc.marges.gauche - reglagesDoc.marges.droite;
  const papier = useMemo(() => {
    const p = lirePapier(m.configuration[CLE_PAPIER]);
    return { ...p, largeurBloc: largeurLogoUtile(p, largeurTexte) };
  }, [m.configuration, largeurTexte]);
  const [bulle, setBulle] = useState<{ quoi: "date" | "suivi" | "service" | "police"; ancre: HTMLElement } | null>(null);
  const [reglages, setReglages] = useState(false);
  const modifiable = editor.isEditable;
  const date = a.date || aujourdhuiIso();
  const suivi = lignesDuSuivi(a, papier, m.agents);
  const service = a.service ?? papier.service;
  const ouvrir = (quoi: "date" | "suivi" | "service") => (e: React.MouseEvent<HTMLElement>) => {
    if (!modifiable) return;
    e.preventDefault();
    setBulle({ quoi, ancre: e.currentTarget });
  };
  const cliquable = (quoi: "date" | "suivi" | "service", libelle: string) =>
    modifiable
      ? { role: "button", tabIndex: 0, "aria-label": libelle, title: libelle, onClick: ouvrir(quoi), onKeyDown: (e: React.KeyboardEvent<HTMLElement>) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), setBulle({ quoi, ancre: e.currentTarget })) }
      : {};

  return (
    <NodeViewWrapper
      as="div"
      className={`en-tete${selected ? " est-choisi" : ""}`}
      contentEditable={false}
      style={{
        ...(a.police ? { ["--police-en-tete" as string]: PILES[a.police] ?? a.police } : {}),
        ...(a.tailleSuivi ? { ["--taille-suivi" as string]: `${a.tailleSuivi}pt` } : {}),
        ...(a.tailleDate ? { ["--taille-date" as string]: `${a.tailleDate}pt` } : {}),
      }}
    >
      <div className="en-tete__haut">
        <BlocMarque papier={papier} />
        <p className="en-tete__service en-tete__modifiable" style={styleService(papier)} {...cliquable("service", "Modifier le nom du service")}>
          {service.split("\n").map((l, i) => <span key={i}>{l}<br /></span>)}
        </p>
      </div>
      <div className="en-tete__bas">
        <p className="en-tete__suivi en-tete__modifiable" {...cliquable("suivi", "Choisir les agents qui suivent l'affaire")}>
          {suivi.some((l) => l.trim()) ? (
            suivi.map((l, i) => (ligneSuiviForte(l, i) ? <strong key={i}>{l}<br /></strong> : <span key={i}>{l || " "}<br /></span>))
          ) : (
            <span className="en-tete__a-remplir">Affaire suivie par : cliquez pour choisir</span>
          )}
        </p>
        {a.adresse ? (
          // 0.52.0 (§ENTETE-ADRESSE) : la date, puis l'adresse du destinataire, dans la colonne de droite du Word.
          <div className="en-tete__droite" style={{ width: `${largeurTexte - (papier.mentionBloc.trim() ? Math.min(papier.largeurBloc * 2.35, largeurTexte - 4.5) : largeurTexte * 0.58)}cm` }}>
            <p className="en-tete__date en-tete__modifiable" {...cliquable("date", "Changer la date ou la ville")}>{ligneDate(a.ville || papier.ville, date)}</p>
            <AdresseDestinataire />
          </div>
        ) : (
          <p className="en-tete__date en-tete__modifiable" {...cliquable("date", "Changer la date ou la ville")}>{ligneDate(a.ville || papier.ville, date)}</p>
        )}
      </div>
      {selected && modifiable && (
        <span className="en-tete__outils" role="toolbar" aria-label="Réglages de l'en-tête" onMouseDown={(e) => e.preventDefault()}>
          <button type="button" className="ruban__bouton ruban__bouton--texte" onClick={() => setReglages(true)}>Papier à en-tête…</button>
          <button type="button" className={`ruban__bouton ruban__bouton--texte${a.police || a.tailleSuivi || a.tailleDate ? " est-actif" : ""}`} title="Police et tailles du texte de l'en-tête" onClick={(e) => setBulle({ quoi: "police", ancre: e.currentTarget })}>
            <span className="fr-icon-font-size fr-icon--sm" aria-hidden="true" /> Police
          </button>
          <button type="button" className={`ruban__bouton ruban__bouton--texte${a.adresse ? " est-actif" : ""}`} aria-pressed={Boolean(a.adresse)} title="L'adresse du destinataire sous la date, remplie pour chaque destinataire" onClick={() => updateAttributes({ adresse: !a.adresse })}>Adresse du destinataire</button>
          <button type="button" className="ruban__bouton" title="Retirer l'en-tête" aria-label="Retirer l'en-tête" onClick={() => deleteNode()}>
            <span className="fr-icon-delete-line fr-icon--sm" aria-hidden="true" />
          </button>
        </span>
      )}

      {bulle?.quoi === "police" && (
        <BulleFlottante ancre={bulle.ancre} titre="Police de l'en-tête" onFermer={() => setBulle(null)} largeur={19}>
          <p className="bulle-flottante__titre">Texte de l'en-tête</p>
          <p className="fr-text--xs texte-discret fr-mb-1w">Le nom du service, à côté du bloc-marque, reste en Marianne grasse, comme le veut la charte de l'État.</p>
          <ReglageEnTete libelle="Police" valeur={a.police ?? ""} choix={[["", "Comme le document"], ["Marianne", "Marianne"], ["Arial", "Arial"]]} onChoix={(v) => updateAttributes({ police: v || null })} />
          <ReglageEnTete libelle="« Affaire suivie par »" valeur={String(a.tailleSuivi ?? "")} choix={[["7", "7 pt"], ["", "8 pt"], ["9", "9 pt"], ["10", "10 pt"]]} onChoix={(v) => updateAttributes({ tailleSuivi: v ? Number(v) : null })} />
          <ReglageEnTete libelle="Date et adresse" valeur={String(a.tailleDate ?? "")} choix={[["", "Comme le texte"], ["10", "10 pt"], ["11", "11 pt"], ["12", "12 pt"]]} onChoix={(v) => updateAttributes({ tailleDate: v ? Number(v) : null })} />
        </BulleFlottante>
      )}
      {bulle?.quoi === "date" && (
        <BulleFlottante ancre={bulle.ancre} titre="Date de la lettre" onFermer={() => setBulle(null)} largeur={18} alignement="droite">
          <MiniCalendrier valeur={date} onChoisir={(d) => { updateAttributes({ date: d }); setBulle(null); }} />
          <div className="bulle-flottante__ligne">
            <label className="fr-label fr-text--sm" htmlFor="en-tete-ville">Ville</label>
            <input id="en-tete-ville" className="fr-input fr-input--sm" defaultValue={a.ville || papier.ville} onBlur={(e) => updateAttributes({ ville: e.target.value.trim() === papier.ville ? "" : e.target.value.trim() })} />
            <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary" onClick={() => { updateAttributes({ date: aujourdhuiIso() }); setBulle(null); }}>Aujourd'hui</button>
          </div>
        </BulleFlottante>
      )}
      {bulle?.quoi === "suivi" && (
        <BulleSuivi
          ancre={bulle.ancre}
          a={a}
          papier={papier}
          onFermer={() => setBulle(null)}
          onChanger={(x) => updateAttributes(x)}
          onReglages={() => { setBulle(null); setReglages(true); }}
        />
      )}
      {bulle?.quoi === "service" && (
        <BulleFlottante ancre={bulle.ancre} titre="Nom du service" onFermer={() => setBulle(null)} largeur={20} alignement="droite">
          <form onSubmit={(e) => { e.preventDefault(); const v = String(new FormData(e.currentTarget).get("service") ?? ""); updateAttributes({ service: v === papier.service ? null : v }); setBulle(null); }}>
            <label className="fr-label fr-text--sm" htmlFor="en-tete-service">Nom du service<span className="fr-hint-text">Un retour à la ligne est gardé.</span></label>
            <textarea id="en-tete-service" name="service" className="fr-input fr-input--sm" rows={2} defaultValue={service} />
            <div className="bulle-flottante__actions">
              {a.service !== null && <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary" onClick={() => { updateAttributes({ service: null }); setBulle(null); }}>Celui du papier à en-tête</button>}
              <button type="submit" className="fr-btn fr-btn--sm">Enregistrer</button>
            </div>
          </form>
        </BulleFlottante>
      )}
      {reglages && createPortal(<FenetrePapierEnTete onFermer={() => setReglages(false)} />, document.body)}
    </NodeViewWrapper>
  );
}

/**
 * §COURRIERS-ENTETE — Version 0.48.0 : le même en-tête sur la feuille d'un courrier en nombre.
 *
 * Mêmes éléments qu'un document de « Rédiger » (bloc-marque, mention, service, bloc « suivi par »,
 * date), dessinés en centimètres sur une largeur de texte de 17 cm (marges de 2 cm), puis réduits
 * pour tenir dans la feuille, qui suit la largeur de l'écran. L'adresse du destinataire se place
 * sous la date : elle tombe dans la fenêtre de l'enveloppe, comme dans le Word produit.
 */
export const LARGEUR_TEXTE_COURRIER = 17;

export function EnTeteCourrier({ papier, suivi, date, adresse, onSuivi, onPapier }: {
  papier: PapierEnTete;
  suivi: string[];
  date: string;
  adresse: React.ReactNode;
  onSuivi?: (ancre: HTMLElement) => void;
  onPapier?: () => void;
}) {
  const cadre = useRef<HTMLDivElement>(null);
  const [echelle, setEchelle] = useState(1);
  useEffect(() => {
    const c = cadre.current;
    if (!c) return;
    // 17 cm à 96 points par pouce : 642,5 pixels.
    const o = new ResizeObserver(() => setEchelle(Math.min(1, c.clientWidth / ((LARGEUR_TEXTE_COURRIER / 2.54) * 96))));
    o.observe(c);
    return () => o.disconnect();
  }, []);
  const utile = useMemo(() => ({ ...papier, largeurBloc: largeurLogoUtile(papier, LARGEUR_TEXTE_COURRIER) }), [papier]);
  // La colonne de droite a la largeur de celle du tableau Word (§COURRIERS-ENTETE-WORD).
  const droite = LARGEUR_TEXTE_COURRIER - (papier.mentionBloc.trim() ? Math.min(utile.largeurBloc * 2.35, LARGEUR_TEXTE_COURRIER - 4.5) : LARGEUR_TEXTE_COURRIER * 0.58);
  const cliquable = (rappel: ((e: HTMLElement) => void) | undefined, libelle: string) =>
    rappel
      ? { role: "button", tabIndex: 0, "aria-label": libelle, title: libelle, onClick: (e: React.MouseEvent<HTMLElement>) => rappel(e.currentTarget), onKeyDown: (e: React.KeyboardEvent<HTMLElement>) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), rappel(e.currentTarget)) }
      : {};
  return (
    <div className="en-tete-courrier" ref={cadre}>
      <div className="en-tete en-tete--courrier" style={{ width: `${LARGEUR_TEXTE_COURRIER}cm`, zoom: echelle }}>
        <div className={`en-tete__haut${onPapier ? " en-tete__modifiable" : ""}`} {...cliquable(onPapier && (() => onPapier()), "Papier à en-tête de la division (bloc-marque, service, bureaux)")}>
          <BlocMarque papier={utile} />
          <p className="en-tete__service" style={styleService(utile)}>
            {papier.service.split("\n").map((l, i) => <span key={i}>{l}<br /></span>)}
          </p>
        </div>
        <div className="en-tete__bas">
          <p className={`en-tete__suivi${onSuivi ? " en-tete__modifiable" : ""}`} {...cliquable(onSuivi, "Choisir les agents qui suivent l'affaire")}>
            {suivi.some((l) => l.trim()) ? (
              suivi.map((l, i) => (ligneSuiviForte(l, i) ? <strong key={i}>{l}<br /></strong> : <span key={i}>{l || " "}<br /></span>))
            ) : (
              <span className="en-tete__a-remplir">Affaire suivie par : cliquez pour choisir</span>
            )}
          </p>
          <div className="en-tete__droite" style={{ width: `${droite}cm` }}>
            <p className="en-tete__date">{date}</p>
            <div className="en-tete__adresse">{adresse}</div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------------------------------------
 * Le choix des agents qui suivent l'affaire.
 * --------------------------------------------------------------------------------------------- */

export function BulleSuivi({ ancre, a, papier, onFermer, onChanger, onReglages }: {
  ancre: HTMLElement;
  a: AttrsEnTete;
  papier: PapierEnTete;
  onFermer: () => void;
  onChanger: (x: Partial<AttrsEnTete>) => void;
  onReglages: () => void;
}) {
  const m = useMagasin();
  const [cherche, setCherche] = useState("");
  const [texte, setTexte] = useState<string | null>(a.suiviTexte ?? null);
  const suivis = a.suivis ?? [];
  const actifs = m.agents.filter((x) => x.actif);
  const trouves = actifs
    .filter((x) => !cherche || sansAccents(`${x.prenom} ${x.nom}`).includes(sansAccents(cherche)))
    .sort((x, y) => (x.bureaux[0] ?? "").localeCompare(y.bureaux[0] ?? "") || x.nom.localeCompare(y.nom, "fr"));
  const basculer = (x: Agent) => {
    const e = normaliserEmail(x.email);
    const n = suivis.some((s) => normaliserEmail(s) === e) ? suivis.filter((s) => normaliserEmail(s) !== e) : [...suivis, x.email];
    onChanger({ suivis: n });
  };
  const auto = lignesSuivi(papier, m.agents, suivis).join("\n");
  return (
    <BulleFlottante ancre={ancre} titre="Affaire suivie par" onFermer={onFermer} largeur={24}>
      <p className="bulle-flottante__titre">Affaire suivie par</p>
      <input className="fr-input fr-input--sm" type="search" placeholder="Chercher un agent…" aria-label="Chercher un agent" value={cherche} onChange={(e) => setCherche(e.target.value)} data-focus-initial="" />
      <ul className="choix-agents" aria-label="Agents">
        {trouves.map((x) => {
          const rang = suivis.findIndex((s) => normaliserEmail(s) === normaliserEmail(x.email));
          return (
            <li key={x.id}>
              <label className={`choix-agents__agent${rang >= 0 ? " est-choisi" : ""}`}>
                <input type="checkbox" checked={rang >= 0} onChange={() => basculer(x)} />
                <span className="choix-agents__nom">{nomAgent(x)}</span>
                <span className="fr-text--xs texte-discret">{x.bureaux.join(", ")}</span>
                {rang >= 0 && suivis.length > 1 && <span className="choix-agents__rang" aria-label={`${rang + 1}e`}>{rang + 1}</span>}
              </label>
            </li>
          );
        })}
      </ul>
      <details className="bulle-flottante__details" open={texte !== null}>
        <summary className="fr-text--sm">Retoucher le texte du bloc</summary>
        <textarea
          className="fr-input fr-input--sm"
          rows={7}
          value={texte ?? auto}
          aria-label="Texte du bloc « suivi par »"
          onChange={(e) => setTexte(e.target.value)}
          onBlur={() => texte !== null && onChanger({ suiviTexte: texte === auto ? null : texte })}
        />
        <p className="fr-hint-text">La première ligne s'affiche en gras. Une retouche ne suit plus les agents cochés.</p>
        {a.suiviTexte !== null && a.suiviTexte !== undefined && (
          <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary" onClick={() => { setTexte(null); onChanger({ suiviTexte: null }); }}>Revenir au texte automatique</button>
        )}
      </details>
      <p className="fr-text--xs texte-discret fr-mt-1w fr-mb-0">
        Bureau, téléphone et adresses : <button type="button" className="fr-link fr-text--xs" onClick={onReglages}>papier à en-tête de la division</button>.
      </p>
    </BulleFlottante>
  );
}

/* ------------------------------------------------------------------------------------------------
 * §PAPIER-ENTETE-REGLAGES — Le papier à en-tête de la division (l'administrateur le règle).
 * --------------------------------------------------------------------------------------------- */

export function FenetrePapierEnTete({ onFermer }: { onFermer: () => void }) {
  const m = useMagasin();
  const admin = Boolean(m.moi?.administrateur) && !m.enTantQue;
  const [p, setP] = useState<PapierEnTete>(() => lirePapier(m.configuration[CLE_PAPIER]));
  const [envoi, setEnvoi] = useState("");
  const [erreur, setErreur] = useState("");
  const bureau = (b: string): BureauPapier => p.bureaux[b] ?? { libelle: "", telephone: "", mels: "" };
  const changerBureau = (b: string, x: Partial<BureauPapier>) => setP({ ...p, bureaux: { ...p.bureaux, [b]: { ...bureau(b), ...x } } });

  const deposer = async (f: File | undefined) => {
    if (!f) return;
    setErreur("");
    setEnvoi("Préparation de l'image…");
    try {
      // Les marges blanches du fichier sont rognées : le logo s'aligne sur la marge de la page.
      const img = await preparerImage(f, { rogner: true });
      setEnvoi("Envoi…");
      const piece = await transport.envoyerFichier(img.fichier);
      const r = await transport.appliquerDirect([["AddRecord", "ImagesEcrits", null, { Procedure: 0, Fichier: ["L", piece], Nom: "Bloc-marque", LargeurPx: img.largeurPx, HauteurPx: img.hauteurPx, AjouteLe: Math.floor(Date.now() / 1000) }]]);
      setP({ ...p, blocMarque: { image: Number(r.retValues[0]) || 0, piece, largeurPx: img.largeurPx, hauteurPx: img.hauteurPx } });
    } catch (x) {
      setErreur(x instanceof Error ? x.message : String(x));
    } finally {
      setEnvoi("");
    }
  };

  const enregistrer = async () => {
    await m.configurer(CLE_PAPIER, JSON.stringify(p));
    onFermer();
  };

  return (
    <Fenetre titre="Papier à en-tête de la division" onFermer={onFermer} large>
      <p className="fr-text--sm texte-discret">
        Ce qui ne change jamais d'un courrier à l'autre. Les en-têtes des documents s'en servent aussitôt ; ce qu'un agent y a retouché à la main est gardé.
        {!admin && " Seul l'administrateur de l'outil peut le modifier."}
      </p>
      <fieldset className="papier" disabled={!admin}>
        <div className="papier__apercu">
          <BlocMarque papier={{ ...p, largeurBloc: largeurLogoUtile(p, 17) }} />
          <div>
            <label className="fr-label" htmlFor="papier-bloc">Bloc-marque<span className="fr-hint-text">Le fichier d'origine (SVG) ou l'image de l'en-tête de vos courriers (PNG, JPEG). Ses marges blanches sont rognées.</span></label>
            <input id="papier-bloc" type="file" accept="image/svg+xml,.svg,image/png,image/jpeg" className="fr-upload" onChange={(e) => void deposer(e.target.files?.[0])} />
            {envoi && <p className="fr-text--sm" aria-live="polite">{envoi}</p>}
            {erreur && <p className="fr-error-text">{erreur}</p>}
            <div className="fr-input-group fr-mt-1w">
              <label className="fr-label" htmlFor="papier-largeur">Largeur sur la page (cm)<span className="fr-hint-text">{p.mentionBloc.trim() ? `Celle du logo : ${String(LARGEUR_LOGO_CHARTE).replace(".", ",")} cm dans la charte graphique. La mention et le nom du service suivent.` : "Celle de toute l'image."}</span></label>
              <input id="papier-largeur" className="fr-input fr-input--sm papier__nombre" type="number" min={2} max={17} step={0.1} value={p.largeurBloc} onChange={(e) => setP({ ...p, largeurBloc: Number(e.target.value) || p.largeurBloc })} />
              {p.mentionBloc.trim() && p.largeurBloc !== LARGEUR_LOGO_CHARTE && <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline fr-ml-1w" onClick={() => setP({ ...p, largeurBloc: LARGEUR_LOGO_CHARTE })}>Taille de la charte</button>}
            </div>
          </div>
        </div>
        <div className="fr-input-group">
          <label className="fr-label" htmlFor="papier-mention">
            Mention à droite du bloc-marque
            <span className="fr-hint-text">Si l'image ne la contient pas déjà (c'est le cas du bloc-marque d'origine de l'académie) : elle s'affiche derrière un filet vertical, une ligne par ligne. Laissez vide sinon.</span>
          </label>
          <textarea id="papier-mention" className="fr-input" rows={3} placeholder={"Direction des services départementaux\nde l'Éducation nationale\nd'Eure-et-Loir"} value={p.mentionBloc} onChange={(e) => setP({ ...p, mentionBloc: e.target.value })} />
        </div>
        <div className="papier__grille">
          <div className="fr-input-group">
            <label className="fr-label" htmlFor="papier-service">Nom du service, à droite du bloc-marque</label>
            <textarea id="papier-service" className="fr-input" rows={2} value={p.service} onChange={(e) => setP({ ...p, service: e.target.value })} />
          </div>
          <div className="fr-input-group">
            <label className="fr-label" htmlFor="papier-adresse">Adresse postale<span className="fr-hint-text">Au bas du bloc « suivi par ».</span></label>
            <textarea id="papier-adresse" className="fr-input" rows={3} value={p.adresse} onChange={(e) => setP({ ...p, adresse: e.target.value })} />
          </div>
          <div className="fr-input-group">
            <label className="fr-label" htmlFor="papier-ville">Ville de la date</label>
            <input id="papier-ville" className="fr-input" value={p.ville} onChange={(e) => setP({ ...p, ville: e.target.value })} />
          </div>
          <div className="fr-input-group">
            <label className="fr-label" htmlFor="papier-indicatif">Début des lignes directes<span className="fr-hint-text">Suivi du poste d'un agent (fiche agent), il donne sa ligne directe : « 02 36 15 » + « 1191 ». Sans poste renseigné : le standard, « 11 00 ». Laissé vide : « 02 36 15 ».</span></label>
            <input id="papier-indicatif" className="fr-input" placeholder="02 36 15" value={p.indicatif} onChange={(e) => setP({ ...p, indicatif: e.target.value })} />
          </div>
        </div>
        <h3 className="fr-h6 fr-mt-2w fr-mb-1w">Les bureaux</h3>
        <p className="fr-text--sm texte-discret">L'intitulé s'affiche en gras en tête du bloc « suivi par ». Le téléphone sert quand les postes des agents ne sont pas connus ; les adresses fonctionnelles remplacent celles des agents.</p>
        <div className="papier__bureaux">
          {BUREAUX.map((b) => (
            <div key={b} className="papier__bureau">
              <p className="fr-text--bold fr-mb-1w">{b === "Division" ? "Division (sans bureau)" : `Bureau ${b}`}</p>
              <label className="fr-label fr-text--sm" htmlFor={`pb-${b}-l`}>Intitulé</label>
              <input id={`pb-${b}-l`} className="fr-input fr-input--sm" value={bureau(b).libelle} onChange={(e) => changerBureau(b, { libelle: e.target.value })} />
              <label className="fr-label fr-text--sm fr-mt-1w" htmlFor={`pb-${b}-t`}>Téléphone</label>
              <input id={`pb-${b}-t`} className="fr-input fr-input--sm" value={bureau(b).telephone} onChange={(e) => changerBureau(b, { telephone: e.target.value })} />
              <label className="fr-label fr-text--sm fr-mt-1w" htmlFor={`pb-${b}-m`}>Adresses fonctionnelles (une par ligne)</label>
              <textarea id={`pb-${b}-m`} className="fr-input fr-input--sm" rows={2} value={bureau(b).mels} onChange={(e) => changerBureau(b, { mels: e.target.value })} />
            </div>
          ))}
        </div>
      </fieldset>
      <div className="fenetre__actions">
        <button type="button" className="fr-btn fr-btn--secondary" onClick={onFermer}>{admin ? "Annuler" : "Fermer"}</button>
        {admin && <button type="button" className="fr-btn" disabled={Boolean(envoi)} onClick={() => void enregistrer()}>Enregistrer</button>}
      </div>
    </Fenetre>
  );
}

/** L'adresse du destinataire : ses lignes quand le document est rempli pour lui, sinon le nom du champ. */
function AdresseDestinataire() {
  const ctx = useContext(EditeurContexte);
  const lignes = ctx.destinataire ? fusionner("«Adresse postale»", ctx.destinataire, ctx.options, ctx.correspondances).split("\n") : null;
  return (
    <div className="en-tete__adresse">
      {lignes ? lignes.map((l, i) => <span key={i}>{l}</span>) : <span className="etiquette-champ etiquette-champ--champ etiquette-champ--fixe"><span className="etiquette-champ__corps">Adresse postale</span></span>}
    </div>
  );
}
