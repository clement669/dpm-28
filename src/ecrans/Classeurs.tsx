/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §CLASSEURS-PAGE — Version 0.111.0 : « Calculer », le tableur de l'équipe. La liste des classeurs (à côté de celle
 * des documents), un classeur neuf (vide, d'après un modèle, ou depuis un fichier Excel), et le classeur ouvert.
 */
import { CSSProperties, FormEvent, ReactNode, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { BoutonAide } from "../components/Aide";
import { Avatar } from "../components/Avatar";
import { ChampTexte } from "../components/ChampTexte";
import { Fenetre } from "../components/Fenetre";
import { OngletsEcrits } from "../components/OngletsEcrits";
import type { Curseur } from "../components/tableur/Grille";
import { Regard, VoletHistorique } from "../components/tableur/Historique";
import { Entree, MenuTableur } from "../components/tableur/Menu";
import { Tableur } from "../components/tableur/Tableur";
import { useMagasin } from "../donnees/magasin";
import { useClasseurOuvert } from "../hooks/useClasseurOuvert";
import { usePleinTableur } from "../hooks/usePleinTableur";
import { usePresenceClasseur, usePresencesClasseurs } from "../hooks/usePresenceClasseur";
import { VersDocument } from "../components/tableur/VersDocument";
import { nomAgent, trouverAgent } from "../lib/agents";
import type { EtatAtelier, Vue } from "../lib/classeur/atelier";
import { revenirA } from "../lib/classeur/historique";
import { classeurVide } from "../lib/classeur/modele";
import { adresse } from "../lib/classeur/refs";
import { Session } from "../lib/classeur/session";
import { FicheClasseur, PresenceClasseur, presentsSur } from "../lib/classeurs";
import { horodatage } from "../lib/dates";
import { couleurCurseur } from "../lib/procedures";
import { lienVers } from "../navigation";
import { classeursPrets, contenuActuel, creerClasseur } from "../technique/classeurs";
import { CASES_CONSEILLEES, ClasseurImporte, EXTENSIONS_CLASSEUR, exporterClasseur, importerClasseur, telechargerOrigine } from "../technique/echangesClasseur";

const nu = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const message = (e: unknown) => (e instanceof Error ? e.message : String(e));
const ouvrir = (id: number) => (window.location.hash = lienVers({ page: "classeurs", id }));

export function Classeurs({ id }: { id?: number }) {
  const m = useMagasin();
  if (!id) return <ListeClasseurs />;
  const c = m.classeurs.find((x) => x.id === id);
  if (c) return <PageClasseur key={id} c={c} />;
  return (
    <div className="etat-vide etat-vide--grand">
      <span className="fr-icon-table-line etat-vide__icone" aria-hidden="true" />
      <p>Ce classeur n'existe pas, ou plus.</p>
      <a className="fr-link fr-icon-arrow-left-line fr-link--icon-left" href={lienVers({ page: "classeurs" })}>Tous les classeurs</a>
    </div>
  );
}

/* ———————————————————————————————— §CLASSEURS-LISTE */

function ListeClasseurs() {
  const m = useMagasin();
  const [requete, setRequete] = useState("");
  const [modeles, setModeles] = useState(false);
  const [retires, setRetires] = useState(false);
  const [nouveau, setNouveau] = useState<{ modele?: number; fichier?: File } | null>(null);
  const [prets, setPrets] = useState<boolean | null>(null);
  const [survol, setSurvol] = useState(false);
  const lecture = Boolean(m.enTantQue) || Boolean(m.horsLigne);
  useEffect(() => void classeursPrets().then(setPrets, () => setPrets(true)), []);
  const presences = usePresencesClasseurs(prets === true);
  const maintenant = Math.floor(Date.now() / 1000);
  const qui = (email: string) => nomAgent(trouverAgent(m.agents, email)) || email;
  const existants = m.classeurs.filter((c) => !c.archivee);
  const nbModeles = existants.filter((c) => c.nature === "Modèle").length;
  const mots = nu(requete).split(/\s+/).filter(Boolean);
  const vus = m.classeurs
    .filter((c) => c.archivee === retires && (c.nature === "Modèle") === modeles && mots.every((x) => nu(`${c.titre} ${c.feuilles.join(" ")} ${c.origineNom}`).includes(x)))
    .sort((a, b) => b.modifieeLe - a.modifieeLe);

  return (
    <div className={`classeurs${survol ? " classeurs--survol" : ""}`}
      onDragOver={(e) => { if (!lecture && prets && [...e.dataTransfer.types].includes("Files")) { e.preventDefault(); setSurvol(true); } }}
      onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setSurvol(false); }}
      onDrop={(e) => { setSurvol(false); const f = e.dataTransfer.files[0]; if (f && !lecture && prets) { e.preventDefault(); setNouveau({ fichier: f }); } }}>
      <div className="titre-avec-actions">
        <h1 className="titre-page fr-mb-1w">Classeurs <BoutonAide cible="calculer" /></h1>
        <div className="titre-avec-actions__boutons">
          <button type="button" className="fr-btn fr-icon-add-line fr-btn--icon-left" onClick={() => setNouveau({})} disabled={lecture || !prets}>Nouveau classeur</button>
        </div>
      </div>
      <p className="texte-intro texte-discret">
        Un tableur dans l'outil, pour les tableaux de l'équipe. Les formules s'écrivent en français, comme dans Excel, et sont expliquées en une phrase. Chaque saisie s'enregistre toute seule ; un classeur Excel s'importe, se modifie ici et se retélécharge en Excel.
      </p>
      <OngletsEcrits ici="classeurs" />
      {prets === false && (
        <div className="fr-alert fr-alert--info fr-mb-3w">
          <p>Le document Grist n'a pas encore les tables des classeurs : un administrateur les crée d'un clic, avec « Mettre à jour le document » (Paramètres).</p>
        </div>
      )}
      <div className="procedures-outils">
        <div className="fr-search-bar procedures-outils__recherche" role="search">
          <label className="fr-label" htmlFor="classeurs-recherche">Rechercher un classeur</label>
          <input id="classeurs-recherche" className="fr-input" type="search" placeholder="Un mot du titre, d'une feuille : effectifs, rentrée…" value={requete} onChange={(e) => setRequete(e.target.value)} />
        </div>
        {(nbModeles > 0 || modeles) && (
          <div className="procedures-outils__filtres">
            <ul className="fr-tags-group" aria-label="Nature">
              <li><button type="button" className="fr-tag fr-tag--sm" aria-pressed={!modeles} onClick={() => setModeles(false)}>Classeurs</button></li>
              <li><button type="button" className="fr-tag fr-tag--sm" aria-pressed={modeles} onClick={() => setModeles(true)}>Modèles ({nbModeles})</button></li>
            </ul>
          </div>
        )}
      </div>
      {vus.length === 0 ? (
        <div className="etat-vide etat-vide--grand">
          <span className="fr-icon-table-line etat-vide__icone" aria-hidden="true" />
          {existants.length === 0 && !retires ? (
            <>
              <p>Aucun classeur pour l'instant. Commencez par une feuille vide, ou déposez ici un classeur Excel que l'équipe utilise souvent.</p>
              <button type="button" className="fr-btn fr-btn--secondary fr-icon-add-line fr-btn--icon-left" onClick={() => setNouveau({})} disabled={lecture || !prets}>Nouveau classeur</button>
            </>
          ) : <p>{retires ? "Aucun classeur retiré." : "Aucun classeur ne correspond."}</p>}
        </div>
      ) : (
        <ul className="procedures-liste">
          {vus.map((c) => {
            const ici = presentsSur(presences, c.id, "", maintenant);
            return (
            <li key={c.id} className="procedure-carte">
              <h2 className="procedure-carte__titre"><a href={lienVers({ page: "classeurs", id: c.id })}>{c.titre || "Sans titre"}</a></h2>
              <p className="procedure-carte__resume">{c.feuilles.slice(0, 4).join(" · ")}{c.feuilles.length > 4 ? ` et ${c.feuilles.length - 4} autres feuilles` : ""}</p>
              <div className="procedure-carte__pied">
                <span className="texte-discret fr-text--xs">Modifié {horodatage(c.modifieeLe || c.creeLe)}{c.modifieePar ? ` par ${qui(c.modifieePar)}` : ""}</span>
                {c.nature === "Modèle" && !lecture && !c.archivee && <button type="button" className="fr-btn fr-btn--sm fr-btn--secondary classeurs__utiliser" onClick={() => setNouveau({ modele: c.id })}>Utiliser</button>}
                {ici.length > 0 && (
                  <span className="procedure-carte__presents" title={`Sur ce classeur en ce moment : ${ici.map((x) => qui(x.email)).join(", ")}`}>
                    <span className="presents">{ici.slice(0, 3).map((x) => <Avatar key={x.id} nom={qui(x.email)} email={x.email} taille="sm" />)}</span>
                    <span className="fr-text--xs">en cours</span>
                  </span>
                )}
              </div>
            </li>
            );
          })}
        </ul>
      )}
      <p className="fr-mt-3w">
        <button type="button" className="fr-link fr-icon-archive-line fr-link--icon-left" onClick={() => setRetires(!retires)}>{retires ? "Revenir aux classeurs en usage" : "Voir les classeurs retirés"}</button>
      </p>
      {survol && <div className="classeurs__depot" aria-hidden="true"><span className="fr-icon-upload-line" /> Déposez le classeur Excel ou le fichier CSV</div>}
      {nouveau && <FenetreNouveauClasseur depart={nouveau} onFermer={() => setNouveau(null)} />}
    </div>
  );
}

/** §CLASSEURS-NOUVEAU — Une feuille vide, un modèle de l'équipe, ou un fichier. */
function FenetreNouveauClasseur({ depart, onFermer }: { depart: { modele?: number; fichier?: File }; onFermer: () => void }) {
  const m = useMagasin();
  const modeles = m.classeurs.filter((c) => c.nature === "Modèle" && !c.archivee).sort((a, b) => a.titre.localeCompare(b.titre, "fr"));
  const [choix, setChoix] = useState<string>(depart.fichier ? "fichier" : depart.modele ? String(depart.modele) : "vide");
  const [titre, setTitre] = useState(modeles.find((x) => x.id === depart.modele)?.titre ?? "");
  const [fichier, setFichier] = useState<File | null>(null);
  const [lu, setLu] = useState<ClasseurImporte | null>(null);
  const [lecture, setLecture] = useState(false);
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState("");
  const champ = useRef<HTMLInputElement>(null);

  const lire = async (f: File) => {
    setErreur("");
    setLu(null);
    setFichier(f);
    setChoix("fichier");
    setLecture(true);
    try {
      const x = await importerClasseur(f);
      setLu(x);
      setTitre((t) => t.trim() || x.titre);
    } catch (e) {
      setErreur(message(e));
    } finally {
      setLecture(false);
    }
  };
  useEffect(() => {
    if (depart.fichier) void lire(depart.fichier);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const creer = async (e: FormEvent) => {
    e.preventDefault();
    if (envoi || !titre.trim() || (choix === "fichier" && !lu)) return;
    setEnvoi(true);
    setErreur("");
    try {
      const modele = m.classeurs.find((x) => String(x.id) === choix);
      const base = { titre: titre.trim() };
      const n = modele ? { ...base, cl: await contenuActuel(modele), origineDe: modele } : choix === "fichier" ? { ...base, cl: lu!.cl, origine: fichier!, reserves: lu!.reserves } : { ...base, cl: classeurVide() };
      const id = await creerClasseur(n, m.session.email, m.ecrireAvecSignal);
      await m.recharger();
      onFermer();
      ouvrir(id);
    } catch (x) {
      setErreur(message(x));
      setEnvoi(false);
    }
  };
  const carte = (cle: string, t: string, texte: string, icone: string) => (
    <label key={cle} className={`modele-document${choix === cle ? " modele-document--choisi" : ""}`}>
      <input type="radio" name="nc-depart" className="fr-sr-only" checked={choix === cle} onChange={() => { setChoix(cle); if (cle === "fichier" && !fichier) champ.current?.click(); else if (cle !== "vide" && cle !== "fichier" && !titre.trim()) setTitre(t); }} />
      <span className="modele-document__titre"><span className={`${icone} fr-icon--xs`} aria-hidden="true" /> {t}</span>
      <span className="modele-document__texte">{texte}</span>
    </label>
  );
  return (
    <Fenetre titre="Nouveau classeur" onFermer={onFermer}>
      <form onSubmit={(e) => void creer(e)}>
        <div className="fr-input-group">
          <label className="fr-label" htmlFor="nc-titre">Titre<span className="fr-hint-text">Par exemple : « Suivi des effectifs, rentrée 2027 ».</span></label>
          <input id="nc-titre" className="fr-input" value={titre} onChange={(e) => setTitre(e.target.value)} required />
        </div>
        <fieldset className="fr-fieldset" aria-label="Pour commencer">
          <legend className="fr-fieldset__legend fr-text--regular">Pour commencer</legend>
          <div className="modeles-document">
            {carte("vide", "Une feuille vide", "Des lignes, des colonnes, et c'est tout.", "fr-icon-table-line")}
            {carte("fichier", "Un fichier Excel ou CSV", "Avec ses formules, ses couleurs et ses feuilles. Votre fichier n'est pas modifié.", "fr-icon-upload-line")}
            {modeles.map((x) => carte(String(x.id), x.titre, `Modèle de l'équipe · ${x.feuilles.length} feuille${x.feuilles.length > 1 ? "s" : ""}`, "fr-icon-file-add-line"))}
          </div>
        </fieldset>
        <input ref={champ} type="file" accept={EXTENSIONS_CLASSEUR} className="fr-sr-only" tabIndex={-1} aria-label="Fichier à importer" onChange={(e) => { const f = e.target.files?.[0]; if (f) void lire(f); e.target.value = ""; }} />
        {choix === "fichier" && (
          <div className="classeurs__import">
            <p className="fr-mb-1w">{lecture ? "Lecture du fichier…" : fichier ? <><strong>{fichier.name}</strong>{lu && ` : ${lu.cl.feuilles.length} feuille${lu.cl.feuilles.length > 1 ? "s" : ""}, ${lu.cases.toLocaleString("fr-FR")} cases remplies`}</> : "Aucun fichier choisi."}{" "}
              <button type="button" className="fr-link fr-text--sm" onClick={() => champ.current?.click()}>{fichier ? "En choisir un autre" : "Choisir un fichier"}</button></p>
            {lu && lu.cases > CASES_CONSEILLEES && <p className="fr-text--sm">Ce classeur est très grand : il s'ouvrira, mais sera plus lent que dans Excel.</p>}
            {lu && (lu.reserves.length > 0 || lu.remarques.length > 0) && <Reserves reserves={lu.reserves} remarques={lu.remarques} />}
          </div>
        )}
        {erreur && <div className="fr-alert fr-alert--error fr-alert--sm fr-mb-2w" role="alert"><p>{erreur}</p></div>}
        <button type="submit" className="fr-btn" disabled={envoi || lecture || !titre.trim() || (choix === "fichier" && !lu)}>{envoi ? "Création…" : choix === "fichier" ? "Importer" : "Créer le classeur"}</button>
      </form>
    </Fenetre>
  );
}
function Reserves({ reserves, remarques = [] }: { reserves: string[]; remarques?: string[] }) {
  return (
    <>
      {reserves.length > 0 && <><p className="fr-text--sm fr-mb-1v"><strong>Non repris ici</strong> (le fichier d'origine les garde) :</p><ul className="fr-text--sm">{reserves.map((x) => <li key={x}>{x}</li>)}</ul></>}
      {remarques.length > 0 && <><p className="fr-text--sm fr-mb-1v"><strong>À relire</strong> :</p><ul className="fr-text--sm">{remarques.map((x) => <li key={x}>{x}</li>)}</ul></>}
    </>
  );
}

/* ———————————————————————————————— §CLASSEURS-OUVERT */

function PageClasseur({ c }: { c: FicheClasseur }) {
  const { session, erreur } = useClasseurOuvert(c);
  if (erreur)
    return (
      <div className="etat-vide etat-vide--grand">
        <span className="fr-icon-error-warning-line etat-vide__icone" aria-hidden="true" />
        <p>Ce classeur ne s'ouvre pas. {erreur}</p>
        <a className="fr-link fr-icon-arrow-left-line fr-link--icon-left" href={lienVers({ page: "classeurs" })}>Tous les classeurs</a>
      </div>
    );
  return <div className="classeur-ouvert">{session ? <Ouvert c={c} s={session} /> : <><TeteClasseur c={c} /><div className="classeur-ouvert__attente" role="status"><span className="fr-icon-refresh-line" aria-hidden="true" /> Ouverture du classeur…</div></>}</div>;
}
/** §CLASSEURS-A-PLUSIEURS — Version 0.112.0 : les collègues présents, leurs cases, l'historique et le retour en arrière. */
function Ouvert({ c, s }: { c: FicheClasseur; s: Session }) {
  const m = useMagasin();
  useSyncExternalStore(s.abonner, s.lireVersion);
  const { presents, eclairs, conflit, oublierConflit } = usePresenceClasseur(c.id, s);
  const plein = usePleinTableur();
  const [histoire, setHistoire] = useState(false);
  const [regard, setRegard] = useState<{ r: Regard; s: Session } | null>(null);
  const [revenir, setRevenir] = useState(false);
  const [versDocument, setVersDocument] = useState(false);
  const agent = (email: string) => trouverAgent(m.agents, email);
  const qui = (email: string) => nomAgent(agent(email)) || email || "Un collègue";
  const prenom = (email: string) => agent(email)?.prenom || qui(email);
  const montree = regard?.s ?? s;

  const regarder = (r: Regard | null) => {
    if (!r) return setRegard(null);
    const lue = new Session(r.atelier);
    lue.lectureSeule = true;
    // On regarde la même feuille, sauf si rien n'y a changé : alors, celle du premier changement.
    const ou = r.touche.find((x) => x.f === montree.feuille) ?? r.touche[0];
    lue.aller(ou?.f ?? montree.feuille, ou && { l: ou.plage.l1, c: ou.plage.c1 });
    setRegard({ r, s: lue });
  };
  const fermer = () => {
    setHistoire(false);
    setRegard(null);
  };
  const reprendre = () => {
    if (!regard) return;
    s.faire(revenirA(s.a.cl, regard.r.cl), `Retour au classeur du ${regard.r.quand}`);
    setRevenir(false);
    fermer();
    s.dire("Le classeur est revenu à ce moment. « Annuler » rétablit ce qu'il y avait avant.", "info");
  };
  const curseurs: Curseur[] = regard
    ? regard.r.touche.filter((x) => x.f === regard.s.feuille).slice(0, 80).map((x, i) => ({ cle: `t${i}`, nom: "", couleur: "#b34000", plage: x.plage }))
    : presents.flatMap((p) => (p.vue && p.vue.f === s.feuille ? [{ cle: p.client, nom: prenom(p.email), couleur: couleurCurseur(p.email), plage: plageDeVue(p.vue) }] : []));
  const allerVoir = (p: PresenceClasseur) => p.vue && s.a.feuille(p.vue.f) && s.valider() && s.aller(p.vue.f, { l: p.vue.l, c: p.vue.c });
  const x = conflit?.[0];
  return (
    <>
      <TeteClasseur c={c} s={s} histoire={histoire} onDocument={regard || m.enTantQue || m.horsLigne ? undefined : () => setVersDocument(true)} onHistoire={() => (histoire ? fermer() : s.valider() && setHistoire(true))}>
        {presents.length > 0 && (
          <span className="classeur-tete__presents" aria-live="polite">
            <span className="presents">
              {presents.slice(0, 5).map((p) => (
                <button key={p.client} type="button" className="presents__qui" style={{ "--couleur": couleurCurseur(p.email) } as CSSProperties} title={`${qui(p.email)} est aussi sur ce classeur${p.vue ? `, en ${adresse(p.vue.l, p.vue.c)}${p.vue.f !== s.feuille ? ` de « ${s.a.feuille(p.vue.f)?.nom ?? "?"} »` : ""}. Cliquez pour y aller.` : "."}`} onClick={() => allerVoir(p)}>
                  <Avatar nom={qui(p.email)} email={p.email} taille="sm" />
                </button>
              ))}
            </span>
            <span className="fr-text--xs">{presents.length === 1 ? `${prenom(presents[0].email)} est là aussi` : `${presents.length} collègues`}</span>
          </span>
        )}
      </TeteClasseur>
      {regard && (
        <div className="classeur-regard" role="status">
          <span className="fr-icon-time-line fr-icon--sm" aria-hidden="true" />
          <p>Le classeur <strong>{regard.r.quand}</strong>. Lecture seule ; ce qui venait de changer est encadré.</p>
          {!s.lectureSeule && <button type="button" className="fr-btn fr-btn--sm" onClick={() => setRevenir(true)}>Revenir à cette version</button>}
          <button type="button" className="fr-btn fr-btn--sm fr-btn--secondary" onClick={() => setRegard(null)}>Retour au présent</button>
        </div>
      )}
      <Tableur s={montree} titre={c.titre} plein={{ ...plein, etat: s.a.etat === "à jour" ? null : <span className={`etat-edition ${ETATS[s.a.etat][1]}`} role="status"><span className={`${ETATS[s.a.etat][2]} fr-icon--sm`} aria-hidden="true" /> {ETATS[s.a.etat][0]}</span> }} moi={nomAgent(m.moi) || m.session.email} curseurs={curseurs} eclairs={regard ? undefined : eclairs.filter((e) => e.f === s.feuille)}
        volet={histoire ? <VoletHistorique c={c} marque={s.a.marque} qui={qui} regard={regard?.r ?? null} onRegard={regarder} onFermer={fermer} /> : undefined} onVoletFerme={fermer} onDocument={regard || m.enTantQue || m.horsLigne ? undefined : () => setVersDocument(true)} />
      {versDocument && <VersDocument s={s} c={c} onFermer={() => setVersDocument(false)} />}
      {x && !regard && (
        <div className="classeur-conflit" role="alert">
          <p>
            <strong>{prenom(x.auteur)} et vous avez écrit en même temps</strong> en {adresse(x.l, x.c)}{conflit!.length > 1 ? ` et dans ${conflit!.length - 1} autre${conflit!.length > 2 ? "s" : ""} case${conflit!.length > 2 ? "s" : ""}` : ""}.{" "}
            {x.mienne ? "Votre saisie est restée ; la sienne est dans l'historique." : "Sa saisie est restée ; la vôtre est dans l'historique."}
          </p>
          <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary" onClick={() => { if (s.valider() && s.a.feuille(x.f)) s.aller(x.f, { l: x.l, c: x.c }); oublierConflit(); }}>Voir la case</button>
          <button type="button" className="ruban__bouton fr-icon-close-line fr-icon--sm" title="Fermer" aria-label="Fermer" onClick={oublierConflit} />
        </div>
      )}
      {revenir && regard && (
        <Fenetre titre="Revenir à cette version ?" onFermer={() => setRevenir(false)}>
          <p>Le classeur redeviendra ce qu'il était {regard.r.quand}, <strong>pour tout le monde</strong>. Rien n'est perdu : ce qu'il contient maintenant reste dans l'historique, et « Annuler » (Ctrl Z) le rétablit.</p>
          <div className="fenetre__actions">
            <button type="button" className="fr-btn fr-btn--secondary" onClick={() => setRevenir(false)}>Annuler</button>
            <button type="button" className="fr-btn" onClick={reprendre}>Revenir à cette version</button>
          </div>
        </Fenetre>
      )}
    </>
  );
}
const plageDeVue = (v: Vue) => ({ l1: Math.min(v.l, v.l2 ?? v.l), c1: Math.min(v.c, v.c2 ?? v.c), l2: Math.max(v.l, v.l2 ?? v.l), c2: Math.max(v.c, v.c2 ?? v.c) });

const ETATS: Record<EtatAtelier, [string, string, string]> = {
  "à jour": ["Enregistré", "etat-edition--ok", "fr-icon-check-line"],
  envoi: ["Enregistrement…", "etat-edition--envoi", "fr-icon-refresh-line"],
  "hors ligne": ["Hors ligne : gardé ici, envoyé dès le retour du réseau", "etat-edition--alerte", "fr-icon-wifi-off-line"],
  erreur: ["Non enregistré", "etat-edition--alerte", "fr-icon-error-warning-line"],
};
const rien = () => () => undefined;
function TeteClasseur({ c, s, histoire, onHistoire, onDocument, children }: { c: FicheClasseur; s?: Session; histoire?: boolean; onHistoire?: () => void; onDocument?: () => void; children?: ReactNode }) {
  const m = useMagasin();
  useSyncExternalStore(s?.abonner ?? rien, s?.lireVersion ?? (() => 0));
  const [menu, setMenu] = useState<HTMLElement | null>(null);
  const [fenetre, setFenetre] = useState<"reserves" | "retirer" | "copie" | "modele" | null>(null);
  const [occupe, setOccupe] = useState("");
  const lecture = !s || s.lectureSeule;
  const etat = s && ETATS[s.a.etat];
  const modifier = (champ: string, avant: unknown, apres: unknown) => void m.ecrireAvecSignal([["UpdateRecord", "Classeurs", c.id, { [champ]: apres }]]).catch((e: unknown) => s?.dire(message(e))).then(() => void avant);
  const faire = (mot: string, fn: () => Promise<void>) => {
    if (!s || !s.valider()) return;
    setOccupe(mot);
    // Le temps que « Préparation… » s'affiche : écrire un gros classeur occupe la page une seconde.
    window.setTimeout(() => void fn().catch((e: unknown) => s.dire(`Le fichier n'a pas pu être fabriqué : ${message(e)}`)).then(() => setOccupe("")), 30);
  };
  const exporter = (f: "xlsx" | "ods" | "csv") => () => faire("Préparation du fichier…", () => exporterClasseur(c, s!.a.cl, f, s!.feuille));
  const entrees: Entree[] = useMemo(() => [
    { titre: "Télécharger" },
    { libelle: "Classeur Excel (.xlsx)", icone: "fr-icon-file-download-line", action: exporter("xlsx") },
    { libelle: "Classeur LibreOffice (.ods)", icone: "fr-icon-file-download-line", action: exporter("ods") },
    { libelle: "Cette feuille en texte (.csv)", icone: "fr-icon-file-download-line", action: exporter("csv") },
    ...(c.origine ? [{ libelle: "Le fichier d'origine, intact", icone: "fr-icon-attachment-line", action: () => faire("Téléchargement…", () => telechargerOrigine(c)) } as Entree] : []),
    ...(c.reserves.length ? [{ libelle: "Ce qui n'a pas été repris", icone: "fr-icon-information-line", action: () => setFenetre("reserves") } as Entree] : []),
    null,
    ...(onDocument ? [{ libelle: "Insérer dans un document…", icone: "fr-icon-file-add-line", action: () => s?.valider() && onDocument() } as Entree] : []),
    { libelle: "Dupliquer ce classeur…", icone: "fr-icon-article-line", inactive: Boolean(m.enTantQue || m.horsLigne), action: () => setFenetre("copie") },
    ...(c.nature === "Modèle" ? [] : [{ libelle: "En faire un modèle…", icone: "fr-icon-file-add-line", inactive: lecture, action: () => setFenetre("modele") } as Entree]),
    c.archivee ? { libelle: "Remettre en usage", icone: "fr-icon-arrow-go-back-line", inactive: lecture, action: () => modifier("Archivee", true, false) } : { libelle: "Retirer de la liste…", icone: "fr-icon-archive-line", inactive: lecture, action: () => setFenetre("retirer") },
  ], [c, s, lecture, Boolean(onDocument)]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <header className="classeur-tete">
      <a className="ruban__bouton fr-icon-arrow-left-line fr-icon--sm" href={lienVers({ page: "classeurs" })} title="Tous les classeurs" aria-label="Tous les classeurs" />
      <ChampTexte valeur={c.titre} libelle="Titre du classeur" className="classeur-tete__titre" obligatoire desactive={lecture} onEnregistrer={(t) => modifier("Titre", c.titre, t)} />
      {c.nature === "Modèle" && <span className="fr-badge fr-badge--sm fr-badge--info fr-badge--no-icon">Modèle</span>}
      {c.archivee && <span className="fr-badge fr-badge--sm fr-badge--no-icon">Retiré</span>}
      {etat && <span className={`etat-edition ${lecture ? "" : etat[1]}`} role="status" title={s.a.erreur || undefined}><span className={`${lecture ? "fr-icon-eye-line" : etat[2]} fr-icon--sm`} aria-hidden="true" /> {occupe || (lecture ? "Lecture seule" : etat[0])}</span>}
      <div className="classeur-tete__actions">
        {children}
        <BoutonAide cible="calculer" />
        <button type="button" className="ruban__bouton fr-icon-time-line fr-icon--sm" disabled={!s} aria-pressed={Boolean(histoire)} title="Historique : qui a changé quoi, et revenir en arrière" aria-label="Historique" onClick={onHistoire} />
        <button type="button" className="fr-btn fr-btn--sm fr-btn--secondary fr-icon-file-download-line fr-btn--icon-left" disabled={!s || Boolean(occupe)} aria-haspopup="menu" aria-expanded={Boolean(menu)} onClick={(e) => setMenu(menu ? null : e.currentTarget)}>Fichier</button>
      </div>
      {menu && s && <MenuTableur ancre={menu} titre="Fichier" entrees={entrees} largeur={19} onFermer={() => setMenu(null)} />}
      {fenetre === "reserves" && <Fenetre titre="Ce qui n'a pas été repris" onFermer={() => setFenetre(null)}><p>À l'import de « {c.origineNom} », ces éléments n'ont pas pu entrer dans le classeur. Le fichier d'origine est gardé tel quel : menu « Fichier ».</p><Reserves reserves={c.reserves} /></Fenetre>}
      {fenetre === "retirer" && (
        <Fenetre titre="Retirer le classeur ?" onFermer={() => setFenetre(null)}>
          <p>Il n'apparaîtra plus dans la liste, mais rien n'est effacé : on le retrouve parmi les classeurs retirés, et on peut le remettre en usage à tout moment.</p>
          <div className="fenetre__actions">
            <button type="button" className="fr-btn fr-btn--secondary" onClick={() => setFenetre(null)}>Annuler</button>
            <button type="button" className="fr-btn" onClick={() => { setFenetre(null); modifier("Archivee", false, true); window.location.hash = lienVers({ page: "classeurs" }); }}>Retirer</button>
          </div>
        </Fenetre>
      )}
      {(fenetre === "copie" || fenetre === "modele") && s && <FenetreCopie c={c} s={s} modele={fenetre === "modele"} onFermer={() => setFenetre(null)} />}
    </header>
  );
}
function FenetreCopie({ c, s, modele, onFermer }: { c: FicheClasseur; s: Session; modele: boolean; onFermer: () => void }) {
  const m = useMagasin();
  const [titre, setTitre] = useState(modele ? c.titre : `${c.titre} (copie)`);
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState("");
  const creer = async (e: FormEvent) => {
    e.preventDefault();
    if (envoi || !titre.trim()) return;
    setEnvoi(true);
    try {
      const id = await creerClasseur({ titre: titre.trim(), nature: modele ? "Modèle" : "Classeur", cl: s.a.cl, origineDe: c }, m.session.email, m.ecrireAvecSignal);
      await m.recharger();
      onFermer();
      if (modele) s.dire(`Modèle « ${titre.trim()} » enregistré : il est proposé dans « Nouveau classeur ».`, "info");
      else ouvrir(id);
    } catch (x) {
      setErreur(message(x));
      setEnvoi(false);
    }
  };
  return (
    <Fenetre titre={modele ? "En faire un modèle" : "Dupliquer le classeur"} onFermer={onFermer}>
      <form onSubmit={(e) => void creer(e)}>
        <p>{modele ? "Une copie de ce classeur est proposée à toute l'équipe comme point de départ. Le classeur, lui, ne change pas." : "La copie est indépendante : la modifier ne change rien à celui-ci."}</p>
        <div className="fr-input-group"><label className="fr-label" htmlFor="cc-titre">Titre</label><input id="cc-titre" className="fr-input" value={titre} onChange={(e) => setTitre(e.target.value)} required /></div>
        {erreur && <div className="fr-alert fr-alert--error fr-alert--sm fr-mb-2w" role="alert"><p>{erreur}</p></div>}
        <button type="submit" className="fr-btn" disabled={envoi || !titre.trim()}>{envoi ? "Création…" : modele ? "Enregistrer le modèle" : "Dupliquer"}</button>
      </form>
    </Fenetre>
  );
}
