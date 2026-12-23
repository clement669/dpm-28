/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §MAIL-ECRIRE-ONGLET — Version 0.104.0 : un message en cours d'écriture, dans un onglet de la boîte mail. À
 * gauche, le message ; à droite, le volet « Avant l'envoi » : ce que je relis pour l'agent (pièce annoncée et
 * absente, jour qui ne tombe pas à cette date, adresses extérieures visibles de tous), le dossier dont on parle
 * et ses documents, le rendez-vous à inscrire. « Envoyer » laisse dix secondes pour se raviser (§MAIL-ENVOYER).
 */
import type { Editor } from "@tiptap/react";
import { DragEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ouvrirBoite } from "../../components/BoiteAOutils";
import { Fenetre } from "../../components/Fenetre";
import { FenetreEvenement } from "../../components/FenetreEvenement";
import { useMagasin } from "../../donnees/magasin";
import type { Dossier } from "../../donnees/modele";
import { transport } from "../../donnees/transport";
import { genreFichier, iconeFichier, tailleLisible } from "../../lib/documents";
import { nomDe, Personne } from "../../lib/mail";
import { adresseExterieure, RendezVous, rendezVousDuCourriel, uneHeureApres } from "../../lib/mailContexte";
import { Controle, controles, PieceSortante, sansCitations, sansDoublons, texteDe } from "../../lib/mailEcrire";
import { echeanceDans } from "../../lib/mailRegles";
import { joindreFichier } from "../../technique/joindre";
import { Piste } from "../../components/Matiere";
import { ChampDestinataires, useContacts } from "./ChampDestinataires";
import { CorpsMessage } from "./CorpsMessage";
import { EditeurMail, OutilsTexte } from "./EditeurMail";
import { relierConversation, useDossiersReconnus } from "./liens";
import { compteDe, Corps, dire, useMail } from "./magasin";
import { MenuMail } from "./MenuMail";
import { envoyer, envoyerSepares, fermerRedaction, identiteDe, illisibles, jeter, modifier, phraseEnvoi, Redaction, reglerIdentite, remplacerTexte, useIdentites, useRedaction } from "./redactions";
import { Carte, ChoixDossier, quandRdv } from "./VoletContexte";
import { lancerSerie } from "./serie";
import { useAuteurDocument } from "../../components/AuteurDocument";
import { useFichesAnnuaire } from "../../ecrans/Annuaire";
import { champsVides, destinataireDe, dureeSerie, fichesParAdresse, fusionnerHtml } from "../../lib/mailSerie";
import { CHAMPS, fusionner, jetonsDe, OptionsFusion } from "../../lib/publipostage";

const versPiece = async (f: File): Promise<PieceSortante> => ({ nom: f.name || "piece-jointe", type: f.type || "application/octet-stream", octets: new Uint8Array(await f.arrayBuffer()) });
const heure = (t: number) => new Date(t).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });

export function EcrireMail({ id }: { id: string }) {
  const r = useRedaction(id);
  return r ? <Ecran key={id} r={r} /> : <div className="mail-vide" role="status"><p>Ce message est fermé.</p></div>;
}

function Ecran({ r }: { r: Redaction }) {
  const m = useMagasin();
  const e = useMail();
  useIdentites();
  const contacts = useContacts();
  const reconnaitre = useDossiersReconnus();
  const [editor, setEditor] = useState<Editor | null>(null);
  const [copies, setCopies] = useState({ cc: r.cc.length > 0, cci: r.cci.length > 0 });
  const [citation, setCitation] = useState(false);
  const [signer, setSigner] = useState(false);
  const [confirmer, setConfirmer] = useState<Controle[] | null>(null);
  const [choix, setChoix] = useState<"" | "joindre" | "garder">("");
  const [documents, setDocuments] = useState<Dossier | null>(null);
  const [rdv, setRdv] = useState<RendezVous | null>(null);
  const [survol, setSurvol] = useState(false);
  const fichiers = useRef<HTMLInputElement>(null);
  const objet = useRef<HTMLInputElement>(null);
  const lecture = Boolean(m.enTantQue);
  const maj = (p: Partial<Redaction>) => modifier(r.id, p);

  const compte = compteDe(r.compte);
  const identite = identiteDe(compte);
  const comptes = (e.comptes ?? []).filter((c) => c.envoi_hote || c.id === r.compte);
  const tous = [...r.a, ...r.cc, ...r.cci];
  // §MAIL-SEPARER-ECRAN — Un message à chacun : possible tant que personne n'est en copie.
  const fiches = useFichesAnnuaire();
  const parAdresse = useMemo(() => fichesParAdresse(fiches), [fiches]);
  const auteur = useAuteurDocument(null);
  const fusion: OptionsFusion = useMemo(() => ({ maireAuMasculin: false, date: new Date(), auteur }), [auteur]);
  const destinataire = (p: Personne) => destinataireDe(p, parAdresse);
  const remplir = (p: Personne, t: string, html: boolean) => (html ? fusionnerHtml(t, destinataire(p), fusion) : fusionner(t, destinataire(p), fusion));
  const seuls = sansDoublons(r.a);
  const separe = r.separer && seuls.length > 0 && !r.cc.length && !r.cci.length;
  const [apercu, setApercu] = useState(false);
  // Les contrôles relisent un texte au repos : ils ne clignotent pas pendant la frappe.
  const [pose, setPose] = useState(r);
  useEffect(() => {
    const t = window.setTimeout(() => setPose(r), 700);
    return () => window.clearTimeout(t);
  }, [r]);
  const remarques = useMemo(() => controles(pose).filter((c) => c.type !== "vide" && c.type !== "objet" && !(c.type === "visibles" && pose.separer)), [pose]);
  const champs = useMemo(() => jetonsDe(`${pose.objet}\n${texteDe(sansCitations(pose.html))}`).some((j) => j.sorte === "champ"), [pose.objet, pose.html]);
  const vides = separe && champs ? champsVides(pose.objet, pose.html, seuls.map(destinataire), fusion) : [];
  const dossiers = useMemo(() => reconnaitre(pose.objet), [reconnaitre, pose.objet]);
  const rendezVous = useMemo(() => (lecture ? [] : rendezVousDuCourriel(pose.objet, texteDe(sansCitations(pose.html)), new Date()).slice(0, 1)), [pose.objet, pose.html, lecture]);
  const pret = tous.length > 0 && !illisibles(r).length && Boolean(r.objet.trim() && texteDe(pose.html));
  const garde = m.dossiers.find((d) => d.id === r.garder);

  const joindre = async (l: File[]) => {
    if (!l.length) return;
    try {
      const pieces = await Promise.all(l.map(versPiece));
      modifier(r.id, { pieces: [...dernier.current.pieces, ...pieces] });
    } catch {
      dire("Ce fichier n'a pas pu être lu. Un dossier ne se joint pas tel quel : compressez-le d'abord.", { erreur: true });
    }
  };
  // Une pièce lue lentement s'ajoute à l'état du moment, pas à celui d'avant.
  const dernier = useRef(r);
  dernier.current = r;

  const viser = (sel: string) => document.querySelector<HTMLElement>(`.ecrire ${sel}`)?.focus();
  const partir = () => {
    setConfirmer(null);
    if (separe) return envoyerSepares(r.id, remplir, lancerSerie);
    const d = garde;
    envoyer(r.id, d ? async (f) => {
      await joindreFichier(m, d, f);
      relierConversation(r.objet, d.id);
    } : undefined);
  };
  const demander = () => {
    // Une adresse encore en cours de frappe se valide d'abord.
    (document.activeElement as HTMLElement | null)?.blur();
    window.setTimeout(() => {
      const x = dernier.current;
      if (!sansDoublons([...x.a, ...x.cc, ...x.cci]).length) {
        dire("À qui ? Indiquez au moins un destinataire.", { erreur: true });
        return viser(".ecrire-personnes input");
      }
      const faux = illisibles(x);
      if (faux.length) return dire(`« ${faux[0].adresse} » n'est pas une adresse complète. Cliquez dessus pour la corriger.`, { erreur: true });
      const l = controles(x).filter((c) => c.type !== "lourd" && !(c.type === "visibles" && separe));
      if (l.length) setConfirmer(l);
      else partir();
    }, 0);
  };

  const cacher = () => {
    const x = dernier.current;
    const dehors = (p: Personne) => adresseExterieure(p.adresse);
    maj({ a: x.a.filter((p) => !dehors(p)), cc: x.cc.filter((p) => !dehors(p)), cci: sansDoublons([...x.cci, ...x.a.filter(dehors), ...x.cc.filter(dehors)]) });
    setCopies((c) => ({ ...c, cci: true }));
  };
  /** Remplace un passage du texte, sans toucher à sa mise en forme. */
  const corriger = (ecrit: string, juste: string) => {
    if (!editor) return;
    let ou: { de: number; a: number } | null = null;
    editor.state.doc.descendants((n, pos) => {
      if (ou || !n.isTextblock) return !ou;
      const i = n.textBetween(0, n.content.size, undefined, "\ufffc").indexOf(ecrit);
      if (i >= 0) ou = { de: pos + 1 + i, a: pos + 1 + i + ecrit.length };
      return false;
    });
    if (ou) editor.view.dispatch(editor.state.tr.insertText(ecrit[0] === ecrit[0].toUpperCase() ? juste[0].toUpperCase() + juste.slice(1) : juste, (ou as { de: number }).de, (ou as { a: number }).a));
  };
  const dansLeTexte = () => {
    const c = r.citation;
    if (!c) return;
    const images = Object.fromEntries(c.images.map((x) => [x.cid ?? "", `data:${x.type};base64,${btoa(Array.from(x.octets, (o) => String.fromCharCode(o)).join(""))}`]));
    const html = c.html.replace(/cid:([^"']+)/g, (t, cid: string) => images[cid] ?? t);
    const ligne = document.createElement("p");
    ligne.textContent = c.entete.split("\n")[0];
    remplacerTexte(r.id, `${r.html || "<p></p>"}<p></p>${ligne.outerHTML}<blockquote>${html}</blockquote>`, { citation: null });
  };
  const deposer = (ev: DragEvent) => {
    if (![...ev.dataTransfer.types].includes("Files")) return;
    ev.preventDefault();
    ev.stopPropagation();
    setSurvol(false);
    void joindre([...ev.dataTransfer.files]);
  };
  const corpsCite = useMemo((): Corps | null => r.citation && ({ lu: { objet: "", html: r.citation.html, texte: r.citation.texte, pieces: r.citation.images.map((x) => ({ ...x, cid: x.cid ?? "", enLigne: true })) }, octets: new Uint8Array() } as unknown as Corps), [r.citation]);
  const onEditeur = useCallback((x: Editor | null) => setEditor(x), []);
  const geste = (c: Controle) => {
    if (c.type === "piece") fichiers.current?.click();
    else if (c.type === "objet") objet.current?.focus();
    else if (c.type === "jour") corriger(c.ecrit, `${c.juste}${/\d{4}$/.exec(c.ecrit) ? ` ${c.ecrit.slice(-4)}` : ""}`);
    else if (c.type === "visibles") cacher();
    else if (c.type === "lourd") ouvrirBoite({ fichiers: r.pieces.filter((p) => p.octets.length > 1048576).map((p) => new File([new Uint8Array(p.octets)], p.nom, { type: p.type })) });
  };

  return (
    <div
      className={`ecrire${survol ? " ecrire--depot" : ""}`}
      onDragOver={(x) => { if ([...x.dataTransfer.types].includes("Files")) { x.preventDefault(); setSurvol(true); } }}
      onDragLeave={(x) => !x.currentTarget.contains(x.relatedTarget as Node) && setSurvol(false)}
      onDropCapture={deposer}
      onKeyDown={(x) => {
        if (!x.ctrlKey || x.altKey) return;
        if (x.key === "Enter") { x.preventDefault(); demander(); }
        else if (x.key.toLowerCase() === "w") { x.preventDefault(); void fermerRedaction(r.id); }
      }}
    >
      <section className="ecrire-message" aria-label={r.objet || "Nouveau message"}>
        <div className="mail-message__barre">
          <button type="button" className="fr-btn fr-btn--sm fr-btn--icon-left fr-icon-send-plane-line" title="Envoyer (Ctrl Entrée)" onClick={demander}>Envoyer</button>
          <span className="ecrire-etat" role="status">
            {r.erreur ? "" : r.modifie ? (r.enregistre ? `Brouillon enregistré à ${heure(r.enregistre)}, modifié depuis` : "") : r.enregistre ? `Brouillon enregistré à ${heure(r.enregistre)}` : ""}
          </span>
          <span className="mail-message__gestes">
            <MenuMail
              libelle="Joindre" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline fr-btn--icon-left fr-icon-attachment-line"
              entrees={[
                { libelle: "Depuis cet ordinateur", icone: "fr-icon-computer-line", faire: () => fichiers.current?.click() },
                { libelle: "Un document d'un dossier", icone: "fr-icon-folder-2-line", aide: dossiers[0]?.dossier.titre, faire: () => (dossiers[0] ? setDocuments(dossiers[0].dossier) : setChoix("joindre")) },
              ]}
            >Joindre</MenuMail>
            <button type="button" className={`fr-btn fr-btn--sm fr-btn--tertiary-no-outline fr-icon-flag-${r.important ? "fill" : "line"}`} aria-pressed={r.important} title={r.important ? "Ne plus marquer comme important" : "Marquer comme important"} onClick={() => maj({ important: !r.important })}>Important</button>
            <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline fr-icon-delete-line" title="Supprimer ce message" onClick={() => jeter(r.id)}>Supprimer ce message</button>
          </span>
        </div>
        <div className="mail-message__defile">
          {r.erreur && (
            <div className="ecrire-erreur" role="alert">
              <span className="fr-icon-error-warning-line" aria-hidden="true" />
              <div>
                <p>{phraseEnvoi(r.erreur)}</p>
                <details className="poste-verif__detail"><summary>Détail technique</summary><p>{r.erreur.message}</p></details>
              </div>
            </div>
          )}
          <div className="ecrire-tete">
            {comptes.length > 1 && (
              <div className="ecrire-ligne">
                <label htmlFor="ecrire-de">De</label>
                <span className="ecrire-de">
                  <span className="mail-onglet__point" aria-hidden="true" style={{ background: `var(--text-label-${compte?.couleur ?? "blue-ecume"})` }} />
                  <select id="ecrire-de" value={r.compte} onChange={(x) => maj({ compte: x.target.value })}>
                    {comptes.map((c) => <option key={c.id} value={c.id}>{c.nom} ({c.adresse})</option>)}
                  </select>
                  <span className="fr-icon-arrow-down-s-line fr-icon--sm" aria-hidden="true" />
                </span>
              </div>
            )}
            <ChampDestinataires libelle="À" valeur={r.a} onChange={(a) => maj({ a })} contacts={contacts} ailleurs={[...r.cc, ...r.cci]} autoFocus={!r.a.length}>
              {(!copies.cc || !copies.cci) && (
                <span className="ecrire-copies">
                  {!copies.cc && <button type="button" onClick={() => setCopies({ ...copies, cc: true })}>Copie</button>}
                  {!copies.cci && <button type="button" onClick={() => setCopies({ ...copies, cci: true })}>Copie cachée</button>}
                </span>
              )}
            </ChampDestinataires>
            {copies.cc && <ChampDestinataires libelle="Copie" valeur={r.cc} onChange={(cc) => maj({ cc })} contacts={contacts} ailleurs={[...r.a, ...r.cci]} autoFocus={!r.cc.length} />}
            {copies.cci && <ChampDestinataires libelle="Copie cachée" valeur={r.cci} onChange={(cci) => maj({ cci })} contacts={contacts} ailleurs={[...r.a, ...r.cc]} autoFocus={!r.cci.length} />}
            <div className="ecrire-ligne">
              <label htmlFor="ecrire-objet">Objet</label>
              <input ref={objet} id="ecrire-objet" className="ecrire-objet" value={r.objet} autoComplete="off" onChange={(x) => maj({ objet: x.target.value })} onKeyDown={(x) => { if (x.key === "Enter" && !x.ctrlKey) { x.preventDefault(); editor?.commands.focus("start"); } }} />
            </div>
          </div>
          {r.pieces.length > 0 && (
            <section className="mail-pieces" aria-label="Pièces jointes">
              <ul>
                {r.pieces.map((p, i) => (
                  <li key={i} className="mail-piece">
                    <span className="mail-piece__voir">
                      <span className={`mail-piece__icone ${iconeFichier(p.nom, p.type)}`} aria-hidden="true" />
                      <span className="mail-piece__nom" title={p.nom}>{p.nom}</span>
                      <span className="mail-piece__taille">{genreFichier(p.nom)} · {tailleLisible(p.octets.length)}</span>
                    </span>
                    <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline fr-icon-close-line" title="Retirer" aria-label={`Retirer ${p.nom}`} onClick={() => maj({ pieces: r.pieces.filter((_, j) => j !== i) })} />
                  </li>
                ))}
              </ul>
            </section>
          )}
          {editor && <OutilsTexte editor={editor} />}
          <EditeurMail html={r.html} tirage={r.tirage} onChange={(html) => maj({ html })} onFichiers={(l) => void joindre(l)} onEditeur={onEditeur} autoFocus={r.a.length > 0} />
          {r.signature && identite.signature.trim() ? (
            <div className="ecrire-signature">
              <p>{identite.signature.trim().split("\n").map((l, i) => <span key={i}>{i ? l : <strong>{l}</strong>}</span>)}</p>
              <span><button type="button" className="fr-link fr-text--xs" onClick={() => setSigner(true)}>Modifier la signature</button><button type="button" className="fr-link fr-text--xs" onClick={() => maj({ signature: false })}>Retirer</button></span>
            </div>
          ) : (
            <button type="button" className="fr-link fr-text--xs ecrire-signer" onClick={() => (identite.signature.trim() ? maj({ signature: true }) : setSigner(true))}>Ajouter ma signature</button>
          )}
          {r.citation && corpsCite && (
            <section className="ecrire-citation" aria-label="Message d'origine">
              <div>
                <button type="button" className="ecrire-citation__voir" aria-expanded={citation} onClick={() => setCitation(!citation)}>{citation ? "Replier" : "Voir"} le message d'origine</button>
                <button type="button" className="fr-link fr-text--xs" title="Pour répondre point par point, ou raccourcir" onClick={dansLeTexte}>Le modifier</button>
                <button type="button" className="fr-link fr-text--xs" onClick={() => maj({ citation: null })}>Ne pas le joindre</button>
              </div>
              {citation && <><p className="ecrire-citation__tete">{r.citation.entete}</p><CorpsMessage corps={corpsCite} /></>}
            </section>
          )}
        </div>
        {survol && <div className="ecrire-depot" aria-hidden="true"><span className="fr-icon-attachment-line" /> Déposez pour joindre</div>}
      </section>

      <aside className="mail-volet" aria-label="Avant l'envoi">
        <header className="mail-volet__tete"><h2>Avant l'envoi</h2></header>
        {remarques.map((c, i) => (
          <Carte key={i} titre={TITRES[c.type]} icone="fr-icon-error-warning-line" vive>
            <p>{phraseControle(c)}</p>
            <button type="button" className="fr-btn fr-btn--sm fr-btn--secondary" onClick={() => geste(c)}>{GESTES[c.type]}</button>
          </Carte>
        ))}
        {!remarques.length && <p className={`ecrire-ras${pret ? " ecrire-ras--pret" : ""}`}><span className={`${pret ? "fr-icon-checkbox-circle-line" : "fr-icon-eye-line"} fr-icon--sm`} aria-hidden="true" /> {pret ? "Rien à signaler." : "Je relis au fil de votre saisie : pièce oubliée, date fausse, adresses visibles."}</p>}
        {rendezVous.map((x) => (
          <Carte key={x.jour + x.debut} titre="Un rendez-vous ?" icone="fr-icon-calendar-2-line" vive>
            <p><strong>{quandRdv(x)}</strong>{x.lieu && <><br />{x.lieu}</>}</p>
            <button type="button" className="fr-btn fr-btn--sm fr-btn--secondary" onClick={() => setRdv(x)}>Inscrire au calendrier</button>
          </Carte>
        ))}
        {(seuls.length > 1 || champs || r.separer) && (
          <Carte titre="Un message à chacun" icone="fr-icon-team-line" vive={champs && !r.separer}>
            {!r.separer ? (
              <>
                <p>{champs ? "Votre texte contient des champs à remplir, comme «Formule d'appel»." : `Envoyer ${seuls.length} messages séparés, au nom de chacun, au lieu d'un seul à tous ?`}</p>
                <button type="button" className={`fr-btn fr-btn--sm ${champs ? "fr-btn--secondary" : "fr-btn--tertiary"}`} onClick={() => maj({ separer: true, garder: 0 })}>{champs ? "Les remplir pour chacun" : "Séparer les messages"}</button>
              </>
            ) : r.cc.length + r.cci.length ? (
              <p>Impossible avec des personnes en copie : retirez-les, ou passez-les dans « À ».</p>
            ) : (
              <>
                <p>{seuls.length > 1 ? `${seuls.length} messages, ${dureeSerie(seuls.length)}. Personne ne voit les autres.` : "Les champs se remplissent pour ce destinataire."}</p>
                <div className="ecrire-champs" role="group" aria-label="Insérer un champ">
                  {["Formule d'appel", "Établissement", "Commune", "Nom"].map((n) => <button key={n} type="button" title={CHAMPS.find((c) => c.nom === n)?.aide} onMouseDown={(x) => x.preventDefault()} onClick={() => editor?.chain().focus().insertContent(`«${n}»`).run()}>«{n}»</button>)}
                </div>
                {vides.map((v) => <p key={v} className="ecrire-vide"><span className="fr-icon-error-warning-line fr-icon--sm" aria-hidden="true" /> {v}</p>)}
              </>
            )}
            {r.separer && (
              <div className="mail-carte__gestes">
                {separe && <button type="button" className="fr-btn fr-btn--sm fr-btn--secondary" onClick={() => setApercu(true)}>Aperçu</button>}
                <button type="button" className="fr-link fr-text--xs" onClick={() => maj({ separer: false })}>Un seul message à tous</button>
              </div>
            )}
          </Carte>
        )}
        <Carte titre="Réponse attendue" icone="fr-icon-time-line">
          <Piste className="ecrire-attendre" role="group" aria-label="Me prévenir sans réponse d'ici">
            {([[0, "Non"], [3, "3 jours"], [7, "1 semaine"], [14, "2 sem."]] as const).map(([j, t]) => <button key={j} type="button" aria-pressed={r.attendre === j} onClick={() => maj({ attendre: j })}>{t}</button>)}
          </Piste>
          {r.attendre > 0 && <p className="mail-carte__raison">Sans réponse le {new Date(echeanceDans(r.attendre, Date.now())).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" })}, je vous préviens et prépare la relance.</p>}
        </Carte>
        {!lecture && !separe && (
          <Carte titre="Dossier" icone="fr-icon-folder-2-line">
            {garde ? (
              <>
                <p>Une copie du message ira dans <a href={`#/dossiers/${garde.id}`}>{garde.titre}</a> après l'envoi.</p>
                <div className="mail-carte__gestes">
                  <button type="button" className="fr-link fr-text--xs" onClick={() => setDocuments(garde)}>Joindre un de ses documents</button>
                  <button type="button" className="fr-link fr-text--xs" onClick={() => maj({ garder: 0 })}>Ne pas garder de copie</button>
                </div>
              </>
            ) : dossiers[0] ? (
              <>
                <a className="mail-dossier__titre" href={`#/dossiers/${dossiers[0].dossier.id}`}>{dossiers[0].dossier.titre}</a>
                <p className="mail-carte__raison">{dossiers[0].raison}</p>
                <div className="mail-carte__gestes">
                  <button type="button" className="fr-btn fr-btn--sm fr-btn--secondary" onClick={() => maj({ garder: dossiers[0].dossier.id })}>Y garder une copie</button>
                  <button type="button" className="fr-link fr-text--xs" onClick={() => setDocuments(dossiers[0].dossier)}>Joindre un de ses documents</button>
                  <button type="button" className="fr-link fr-text--xs" onClick={() => setChoix("garder")}>Un autre dossier</button>
                </div>
              </>
            ) : (
              <>
                <p className="texte-discret">Garder une copie du message dans un dossier de l'outil ?</p>
                <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary" onClick={() => setChoix("garder")}>Choisir le dossier</button>
              </>
            )}
          </Carte>
        )}
      </aside>

      <input ref={fichiers} type="file" multiple hidden onChange={(x) => { void joindre([...(x.target.files ?? [])]); x.target.value = ""; }} />
      {apercu && <Apercu personnes={seuls} objet={r.objet} html={r.html} remplir={remplir} onFermer={() => setApercu(false)} />}
      {confirmer && <Confirmer l={confirmer} onFermer={() => setConfirmer(null)} onEnvoyer={partir} onGeste={(c) => { setConfirmer(null); window.setTimeout(() => geste(c), 250); }} />}
      {signer && compte && <FenetreSignature nom={compte.nom} adresse={compte.adresse} valeur={identite} onFermer={() => setSigner(false)} onValider={(i) => { reglerIdentite(compte.id, i); maj({ signature: Boolean(i.signature.trim()) }); setSigner(false); }} />}
      {choix && (
        <ChoixDossier titre={choix === "garder" ? "Garder une copie dans quel dossier ?" : "Un document de quel dossier ?"} proposes={dossiers.map((d) => d.dossier.id)} onFermer={() => setChoix("")} onChoisir={(d) => { setChoix(""); if (choix === "garder") maj({ garder: d.id }); else setDocuments(d); }} />
      )}
      {documents && <DocumentsDossier dossier={documents} onFermer={() => setDocuments(null)} onAutre={() => { setDocuments(null); setChoix("joindre"); }} onChoisir={(l) => { setDocuments(null); void joindre(l); }} />}
      {rdv && (
        <FenetreEvenement
          dossierPropose={dossiers[0]?.sur ? dossiers[0].dossier.id : undefined}
          propose={{ titre: rdv.titre, jour: rdv.jour, ...(rdv.debut ? { debut: rdv.debut, fin: rdv.fin || uneHeureApres(rdv.debut) } : {}), lieu: rdv.lieu, visio: rdv.visio, participants: m.agents.filter((a) => a.id === m.moi?.id || tous.some((p) => p.adresse.toLowerCase() === a.email.toLowerCase())).map((a) => a.id), description: `D'après mon courriel : « ${r.objet} »` }}
          onEnregistre={() => dire("Rendez-vous inscrit au calendrier")}
          onFermer={() => setRdv(null)}
        />
      )}
    </div>
  );
}

const TITRES: Record<Controle["type"], string> = { piece: "Une pièce oubliée ?", objet: "Pas d'objet", jour: "Le jour et la date ne vont pas ensemble", visibles: "Adresses visibles de tous", lourd: "Message lourd", vide: "Message vide" };
const GESTES: Record<Controle["type"], string> = { piece: "Joindre un fichier", objet: "Écrire l'objet", jour: "Corriger", visibles: "Passer en copie cachée", lourd: "Alléger dans la boîte à outils", vide: "Revenir au message" };
function phraseControle(c: Controle): string {
  switch (c.type) {
    case "piece": return `Vous écrivez « ${c.mots} », mais rien n'est joint.`;
    case "objet": return "Le message n'a pas d'objet : il se perdra dans la boîte du destinataire.";
    case "jour": return `Vous écrivez « ${c.ecrit} », mais ce sera un ${c.juste.split(" ")[0]}.`;
    case "visibles": return `${c.nombre} destinataires extérieurs verront les adresses des autres.`;
    case "lourd": return `${tailleLisible(c.taille)} de pièces : certains serveurs refuseront le message.`;
    case "vide": return "Le message ne contient aucun texte.";
  }
}

/** §MAIL-OUBLI — « Avez-vous oublié la pièce jointe ? » : le geste qui répare d'abord, l'envoi quand même ensuite. */
function Confirmer({ l, onGeste, onEnvoyer, onFermer }: { l: Controle[]; onGeste: (c: Controle) => void; onEnvoyer: () => void; onFermer: () => void }) {
  const premier = l[0];
  const titre = l.length > 1 ? "Un instant, avant d'envoyer" : { ...TITRES, piece: "Avez-vous oublié la pièce jointe ?", objet: "Envoyer sans objet ?", vide: "Envoyer un message vide ?" }[premier.type];
  return (
    <Fenetre titre={titre} onFermer={onFermer}>
      {l.length > 1 ? <ul className="ecrire-oublis">{l.map((c, i) => <li key={i}>{phraseControle(c)}</li>)}</ul> : <p className="fr-mb-0">{phraseControle(premier)}</p>}
      <div className="fenetre__actions">
        <button type="button" className="fr-btn fr-btn--secondary" onClick={onEnvoyer}>Envoyer quand même</button>
        <button type="button" className="fr-btn" autoFocus onClick={() => onGeste(premier)}>{GESTES[premier.type]}</button>
      </div>
    </Fenetre>
  );
}

/** Le message tel que chacun le recevra. */
function Apercu({ personnes, objet, html, remplir, onFermer }: { personnes: Personne[]; objet: string; html: string; remplir: (p: Personne, t: string, html: boolean) => string; onFermer: () => void }) {
  const [i, setI] = useState(0);
  const p = personnes[Math.min(i, personnes.length - 1)];
  const texte = remplir(p, html, true);
  const corps = useMemo((): Corps => ({ lu: { objet: "", html: texte, texte: "", pieces: [] }, octets: new Uint8Array() }) as unknown as Corps, [texte]);
  return (
    <Fenetre titre="Aperçu" onFermer={onFermer}>
      <div className="ecrire-apercu__qui">
        <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline fr-icon-arrow-left-s-line" title="Précédent" disabled={!i} onClick={() => setI(i - 1)}>Précédent</button>
        <select className="fr-select" aria-label="Le message de" value={i} onChange={(x) => setI(Number(x.target.value))}>{personnes.map((x, j) => <option key={x.adresse} value={j}>{nomDe(x)}</option>)}</select>
        <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline fr-icon-arrow-right-s-line" title="Suivant" disabled={i >= personnes.length - 1} onClick={() => setI(i + 1)}>Suivant</button>
      </div>
      <p className="ecrire-apercu__objet"><strong>{remplir(p, objet, false) || "(sans objet)"}</strong></p>
      <CorpsMessage key={p.adresse} corps={corps} />
    </Fenetre>
  );
}

function FenetreSignature({ nom, adresse, valeur, onValider, onFermer }: { nom: string; adresse: string; valeur: { nom: string; signature: string }; onValider: (i: { nom: string; signature: string }) => void; onFermer: () => void }) {
  const [n, setN] = useState(valeur.nom);
  const [s, setS] = useState(valeur.signature);
  return (
    <Fenetre titre={`Signature de « ${nom} »`} onFermer={onFermer}>
      <form onSubmit={(e) => { e.preventDefault(); onValider({ nom: n.trim(), signature: s }); }}>
        <div className="fr-input-group">
          <label className="fr-label" htmlFor="signature-nom">Nom affiché chez vos destinataires<span className="fr-hint-text">Suivi de {adresse}</span></label>
          <input id="signature-nom" className="fr-input" value={n} onChange={(e) => setN(e.target.value)} />
        </div>
        <div className="fr-input-group">
          <label className="fr-label" htmlFor="signature-texte">Signature<span className="fr-hint-text">La première ligne s'affiche en gras. Elle vaut pour tous les messages de cette boîte, sur ce poste.</span></label>
          <textarea id="signature-texte" className="fr-input" rows={6} value={s} onChange={(e) => setS(e.target.value)} />
        </div>
        <div className="fenetre__actions">
          <button type="button" className="fr-btn fr-btn--secondary" onClick={onFermer}>Annuler</button>
          <button type="submit" className="fr-btn">Enregistrer</button>
        </div>
      </form>
    </Fenetre>
  );
}

/** §MAIL-JOINDRE-DOSSIER — Les documents d'un dossier de l'outil, à joindre sans les télécharger d'abord. */
function DocumentsDossier({ dossier, onChoisir, onAutre, onFermer }: { dossier: Dossier; onChoisir: (l: File[]) => void; onAutre: () => void; onFermer: () => void }) {
  const m = useMagasin();
  const [coches, setCoches] = useState<number[]>([]);
  const [occupe, setOccupe] = useState(false);
  const [erreur, setErreur] = useState("");
  const l = m.piecesJointes.filter((p) => p.dossier === dossier.id && p.fichier > 0).sort((a, b) => (b.ajouteLe ?? 0) - (a.ajouteLe ?? 0));
  const joindre = async () => {
    setOccupe(true);
    setErreur("");
    try {
      onChoisir(await Promise.all(l.filter((p) => coches.includes(p.id)).map(async (p) => new File([await transport.lireFichier(p.fichier)], p.nom, { type: p.typeMime }))));
    } catch (e) {
      setErreur(`Le document n'a pas pu être lu : ${e instanceof Error ? e.message : String(e)}`);
      setOccupe(false);
    }
  };
  return (
    <Fenetre titre={`Documents de « ${dossier.titre} »`} onFermer={onFermer}>
      {l.length ? (
        <ul className="mail-choix ecrire-documents">
          {l.map((p) => (
            <li key={p.id}>
              <label>
                <input type="checkbox" checked={coches.includes(p.id)} onChange={(e) => setCoches(e.target.checked ? [...coches, p.id] : coches.filter((x) => x !== p.id))} />
                <span className={`${iconeFichier(p.nom, p.typeMime)} fr-icon--sm`} aria-hidden="true" />
                <span>{p.nom}</span>
                <small>{tailleLisible(p.taille)}</small>
              </label>
            </li>
          ))}
        </ul>
      ) : (
        <p>Ce dossier n'a pas encore de document.</p>
      )}
      {erreur && <p className="fr-error-text" role="alert">{erreur}</p>}
      <div className="fenetre__actions">
        <button type="button" className="fr-btn fr-btn--secondary" onClick={onAutre}>Un autre dossier</button>
        {l.length > 0 && <button type="button" className="fr-btn" disabled={!coches.length || occupe} onClick={() => void joindre()}>{occupe ? "Lecture…" : coches.length > 1 ? `Joindre ${coches.length} documents` : "Joindre"}</button>}
      </div>
    </Fenetre>
  );
}
