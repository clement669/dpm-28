/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §FEUILLE-DE-ROUTE-PAGE — La feuille de route : une frise verticale, du premier lot à ce qui vient.
 *
 * 0.31.1 : la frise se lit du futur (en haut) au passé (en bas). Tout en haut, une pastille invite
 * à suggérer la suite ; puis l'avenir, lu dans la table FeuilleDeRoute : un trait en pointillés et
 * des tons gris, avec « Moi aussi » sur chaque étape. Le repère « Vous êtes ici », où la page
 * s'ouvre. En dessous le passé, lu dans le journal des versions, du plus récent au plus ancien : un
 * trait plein, aux couleurs de l'accent, et une pastille par chapitre (0.15.x, 0.16.x…) qui se
 * déplie sur ses versions.
 *
 * Ce qui a été publié depuis votre dernière visite porte la mention « Nouveau » ; la version vue
 * est retenue dans vos réglages (versionVue), et le pied de page signale les nouveautés.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import journal from "../../CHANGELOG.md?raw";
import { BoutonAide } from "../components/Aide";
import { MessageErreur } from "../components/Erreur";
import { FenetreEtape } from "../components/FenetreEtape";
import { Ligne } from "../components/Markdown";
import { ouvrirRetour } from "../components/Retour";
import { useMagasin } from "../donnees/magasin";
import { transport } from "../donnees/transport";
import { estAdministrateur, nomAgent, normaliserEmail, trouverAgent } from "../lib/agents";
import {
  Chapitre, chapitres, comparerVersions, Etape, ETAPES_INITIALES, estNouvelle, etapesAVenir, iconeEtape, lireJournal, pointsLisibles, versEtape,
} from "../lib/feuilleDeRoute";

interface Soutien {
  id: number;
  etape: number;
  auteur: string;
}

/** Les étapes et leurs soutiens, relus à chaque écriture (la table n'est pas gardée en mémoire). */
function useAvenir(version: number) {
  const m = useMagasin();
  const [etapes, setEtapes] = useState<Etape[] | null>(null);
  const [soutiens, setSoutiens] = useState<Soutien[]>([]);
  useEffect(() => {
    let actif = true;
    Promise.all([transport.lireTable("FeuilleDeRoute"), transport.lireTable("Soutiens")])
      .then(([e, s]) => {
        if (!actif) return;
        setEtapes(e.map((l) => versEtape(l as never)));
        setSoutiens(s.map((l) => ({ id: l.id, etape: Number(l.Etape) || 0, auteur: normaliserEmail(String(l.Auteur ?? "")) })));
      })
      .catch(() => actif && setEtapes([]));
    return () => {
      actif = false;
    };
  }, [version, m.derniereLecture]);
  return { etapes, soutiens };
}

export function FeuilleDeRoute() {
  const m = useMagasin();
  const admin = estAdministrateur(m.moiReel) && !m.enTantQue;
  const [version, setVersion] = useState(0);
  const { etapes, soutiens } = useAvenir(version);
  const [edition, setEdition] = useState<{ etape?: Etape } | null>(null);
  const [erreur, setErreur] = useState<unknown>(null);
  // La version vue AVANT cette visite : c'est elle qui dit ce qui est nouveau.
  const [vue] = useState(() => m.parametres.versionVue);
  const ici = useRef<HTMLLIElement>(null);

  const passe = useMemo(() => chapitres(lireJournal(journal)), []);
  const avenir = useMemo(() => etapesAVenir(etapes ?? []), [etapes]);
  const moi = normaliserEmail(m.session.email);

  // On s'ouvre sur « Vous êtes ici », et l'on retient la version vue.
  // 0.31.1 : une fois les étapes à venir chargées (elles sont au-dessus et poussent le repère vers le bas).
  const charge = etapes !== null;
  useEffect(() => {
    if (charge) ici.current?.scrollIntoView({ block: "center" });
  }, [charge]);
  // 0.31.2 : la version n'est tenue pour vue (et la mention « nouveau » du pied de page retirée)
  // qu'après trois secondes sur la page : un passage éclair ne compte pas.
  const aVoir = !m.enTantQue && !m.provisoire && comparerVersions(m.parametres.versionVue, __VERSION__) < 0;
  const reglages = useRef(m);
  reglages.current = m;
  useEffect(() => {
    if (!aVoir) return;
    const minuterie = window.setTimeout(() => {
      const mm = reglages.current;
      void mm.enregistrerParametres({ ...mm.parametres, versionVue: __VERSION__ }).catch(() => undefined);
    }, 3000);
    return () => window.clearTimeout(minuterie);
  }, [aVoir]);

  const ecrire = async (f: () => Promise<unknown>) => {
    try {
      await f();
      setVersion((v) => v + 1);
    } catch (e) {
      setErreur(e);
    }
  };

  const basculerSoutien = (e: Etape) => {
    const mien = soutiens.find((s) => s.etape === e.id && s.auteur === moi);
    void ecrire(() => m.ecrire([mien ? ["RemoveRecord", "Soutiens", mien.id] : ["AddRecord", "Soutiens", null, { Etape: e.id, CreeLe: Math.floor(Date.now() / 1000) }]]));
  };

  /** Échange la place de deux étapes voisines du même statut, puis renumérote ce statut. */
  const deplacer = (e: Etape, sens: -1 | 1) => {
    const groupe = avenir.filter((x) => x.statut === e.statut);
    const i = groupe.indexOf(e);
    if (!groupe[i + sens]) return;
    [groupe[i], groupe[i + sens]] = [groupe[i + sens], groupe[i]];
    const base = Math.min(...groupe.map((x) => x.ordre));
    const actions = groupe.flatMap((x, k) => (x.ordre === base + k ? [] : [["UpdateRecord", "FeuilleDeRoute", x.id, { Ordre: base + k }] as const]));
    void ecrire(() => m.ecrire(actions as never));
  };

  const reprendre = () =>
    void ecrire(() => m.ecrire(ETAPES_INITIALES.map((e) => ["AddRecord", "FeuilleDeRoute", null, { Titre: e.titre, Resume: e.resume, Periode: e.periode, Statut: e.statut, Theme: e.theme, Icone: e.icone, Ordre: e.ordre, CreeLe: Math.floor(Date.now() / 1000) }])));

  const ordreSuivant = Math.max(0, ...(etapes ?? []).map((e) => e.ordre)) + 1;
  const suggerer = () => ouvrirRetour({ type: "Idée", suggestion: true });
  const nbNouvelles = passe.reduce((n, c) => n + c.versions.filter((v) => estNouvelle(v.numero, vue)).length, 0);

  return (
    <>
      <div className="entete-page entete-page--actions">
        <div>
          <h1 className="titre-page fr-mb-1w">Feuille de route <BoutonAide cible="feuille-de-route" /></h1>
          <p className="texte-intro texte-discret fr-mb-0">
            Ce que l'outil a appris, version après version, et ce qui se prépare.{" "}
            {nbNouvelles > 0 && <strong>{nbNouvelles} nouveauté{nbNouvelles > 1 ? "s" : ""} depuis votre dernière visite.</strong>}
          </p>
        </div>
        <div className="entete-page__boutons">
          {admin && <button type="button" className="fr-btn fr-btn--secondary fr-btn--icon-left fr-icon-add-line" onClick={() => setEdition({})}>Ajouter une étape</button>}
          <button type="button" className="fr-btn fr-btn--icon-left fr-icon-lightbulb-line" onClick={suggerer}>Suggérer une fonctionnalité</button>
        </div>
      </div>
      {erreur !== null && <MessageErreur erreur={erreur} onFermer={() => setErreur(null)} />}

      {/* 0.31.1 : le plus lointain en haut, le plus ancien en bas ; « Vous êtes ici » entre les deux. */}
      <ol className="route" aria-label="Feuille de route, des étapes à venir à la première version">
        <li className="route__etape route__etape--suite">
          <span className="route__noeud" aria-hidden="true"><span className="fr-icon-question-line" /></span>
          <div className="route__carte route__carte--suite">
            <h2 className="route__titre">Et ensuite ?</h2>
            <p className="fr-mb-1w">La suite se construit avec vous : une idée, une page qui manque, un geste à simplifier.</p>
            <button type="button" className="fr-btn fr-btn--sm fr-btn--secondary fr-btn--icon-left fr-icon-lightbulb-line" onClick={suggerer}>Suggérer une fonctionnalité</button>
          </div>
        </li>

        {[...avenir].reverse().map((e) => {
          const i = avenir.indexOf(e);
          const leurs = soutiens.filter((s) => s.etape === e.id);
          return (
            <EtapeAVenir
              key={e.id}
              etape={e}
              soutiens={leurs.map((s) => s.auteur)}
              mien={leurs.some((s) => s.auteur === moi)}
              admin={admin}
              lectureSeule={!!m.enTantQue}
              peutMonter={avenir[i - 1]?.statut === e.statut}
              peutDescendre={avenir[i + 1]?.statut === e.statut}
              onSoutenir={() => basculerSoutien(e)}
              onModifier={() => setEdition({ etape: e })}
              onDeplacer={(sens) => deplacer(e, sens)}
            />
          );
        })}

        {etapes === null && <li className="route__etape route__etape--avenir"><span className="route__noeud" aria-hidden="true" /><p className="texte-discret">Chargement des étapes à venir…</p></li>}
        {etapes !== null && avenir.length === 0 && (
          <li className="route__etape route__etape--avenir">
            <span className="route__noeud" aria-hidden="true"><span className="fr-icon-time-line" /></span>
            <div className="route__carte">
              <p className="fr-mb-1w">{admin ? "Aucune étape à venir n'est encore annoncée." : "Les prochaines étapes seront annoncées ici."}</p>
              {admin && (
                <button type="button" className="fr-btn fr-btn--sm fr-btn--secondary fr-btn--icon-left fr-icon-download-line" onClick={reprendre}>
                  Reprendre les étapes prévues par la charte
                </button>
              )}
            </div>
          </li>
        )}

        <li className="route__ici" ref={ici}>
          <span className="route__noeud route__noeud--ici" aria-hidden="true"><span className="fr-icon-map-pin-user-line" /></span>
          <p className="route__ici-texte">
            <strong>Vous êtes ici</strong>
            {"\u00a0· version "}
            {__VERSION__}
          </p>
        </li>

        {[...passe].reverse().map((c, i) => <ChapitrePublie key={c.cle} chapitre={c} vue={vue} admin={estAdministrateur(m.moi)} dernier={i === 0} />)}
      </ol>

      {edition && (
        <FenetreEtape
          etape={edition.etape}
          ordre={ordreSuivant}
          onFermer={() => setEdition(null)}
          onEnregistree={() => {
            setEdition(null);
            setVersion((v) => v + 1);
          }}
        />
      )}
    </>
  );
}

function ChapitrePublie({ chapitre: c, vue, admin, dernier }: { chapitre: Chapitre; vue: string; admin: boolean; dernier: boolean }) {
  const nouvelles = c.versions.filter((v) => estNouvelle(v.numero, vue));
  const premiere = c.versions[0].numero;
  const derniere = c.versions[c.versions.length - 1].numero;
  return (
    <li className={`route__etape route__etape--publiee${nouvelles.length ? " route__etape--nouvelle" : ""}${dernier ? " route__etape--recente" : ""}`}>
      <span className="route__noeud" aria-hidden="true"><span className={c.icone} /></span>
      <div className="route__carte">
        <p className="route__meta">
          <span>{c.date}</span>
          {c.lot && <span className="fr-badge fr-badge--sm fr-badge--no-icon route__lot">Lot {c.lot}</span>}
          <span className="route__numeros">{premiere === derniere ? premiere : `${premiere} → ${derniere}`}</span>
          {nouvelles.length > 0 && <span className="fr-badge fr-badge--sm fr-badge--new">Nouveau</span>}
        </p>
        <h2 className="route__titre">{c.titre}</h2>
        <p className="route__resume">{c.resume}</p>
        <details className="route__versions">
          <summary>{c.versions.length > 1 ? `Les ${c.versions.length} versions` : "Le détail"}</summary>
          <ol className="route__liste-versions">
            {[...c.versions].reverse().map((v) => {
              const points = pointsLisibles(v, admin);
              return (
                <li key={v.numero} className={estNouvelle(v.numero, vue) ? "route__version route__version--nouvelle" : "route__version"}>
                  <p className="route__version-titre">
                    <strong>{v.numero}</strong> · {v.titre}
                    {v.date && <span className="texte-discret"> · {v.date}</span>}
                    {estNouvelle(v.numero, vue) && <span className="fr-badge fr-badge--sm fr-badge--new">Nouveau</span>}
                  </p>
                  {points.length > 0 && (
                    <ul className="route__points">
                      {points.map((p, i) => {
                        const [tete, ...sous] = p.split("\n- ");
                        return (
                          <li key={i}>
                            <Ligne texte={tete} />
                            {sous.length > 0 && <ul>{sous.map((x, j) => <li key={j}><Ligne texte={x} /></li>)}</ul>}
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </li>
              );
            })}
          </ol>
        </details>
      </div>
    </li>
  );
}

interface PropsEtape {
  etape: Etape;
  soutiens: string[];
  mien: boolean;
  admin: boolean;
  lectureSeule: boolean;
  peutMonter: boolean;
  peutDescendre: boolean;
  onSoutenir: () => void;
  onModifier: () => void;
  onDeplacer: (sens: -1 | 1) => void;
}

function EtapeAVenir({ etape: e, soutiens, mien, admin, lectureSeule, peutMonter, peutDescendre, onSoutenir, onModifier, onDeplacer }: PropsEtape) {
  const m = useMagasin();
  const auteur = e.suggereePar ? trouverAgent(m.agents, e.suggereePar) : undefined;
  const n = soutiens.length;
  const noms = soutiens.filter((a) => a !== normaliserEmail(m.session.email)).map((a) => nomAgent(trouverAgent(m.agents, a)) || a).join(", ");
  const enCours = e.statut === "En cours";
  return (
    <li className={`route__etape route__etape--avenir${enCours ? " route__etape--en-cours" : ""}`}>
      <span className="route__noeud" aria-hidden="true"><span className={iconeEtape(e)} /></span>
      <div className="route__carte">
        <p className="route__meta">
          {e.periode && <span>{e.periode}</span>}
          <span className={`fr-badge fr-badge--sm fr-badge--no-icon ${enCours ? "fr-badge--info" : ""}`}>{e.statut}</span>
          {e.theme && <span className="route__theme"><span className="fr-icon-bookmark-line fr-icon--xs" aria-hidden="true" /> {e.theme}</span>}
        </p>
        <h2 className="route__titre">{e.titre}</h2>
        {e.resume && <p className="route__resume">{e.resume}</p>}
        {e.suggereePar && (
          <p className="route__credit">
            <span className="fr-icon-lightbulb-line fr-icon--sm" aria-hidden="true" /> Une idée de {auteur ? nomAgent(auteur) : "l'équipe"}
          </p>
        )}
        <div className="route__actions">
          <button
            type="button"
            className={`fr-btn fr-btn--sm fr-btn--icon-left fr-icon-thumb-up-line route__soutien${mien ? " route__soutien--mien" : " fr-btn--tertiary"}`}
            aria-pressed={mien}
            disabled={lectureSeule}
            onClick={onSoutenir}
          >
            Moi aussi
          </button>
          <span className="route__compte" aria-live="polite">
            {n === 0 ? "Soyez la première personne à l'attendre" : mien ? (n === 1 ? "Vous l'attendez" : `Vous et ${n - 1} autre${n > 2 ? "s" : ""} l'attendez`) : `${n} personne${n > 1 ? "s" : ""} l'attend${n > 1 ? "ent" : ""}`}
            {/* L'administrateur voit qui l'attend ; les autres, le nombre seulement. */}
            {admin && noms && <span className="route__noms"> : {noms}</span>}
          </span>
          {admin && (
            <span className="route__admin">
              {/* La frise monte vers l'avenir : reculer une étape la fait monter, l'avancer la fait descendre. */}
              <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline fr-icon-arrow-up-line" title="Reculer" aria-label={`Reculer « ${e.titre} »`} disabled={!peutDescendre} onClick={() => onDeplacer(1)} />
              <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline fr-icon-arrow-down-line" title="Avancer" aria-label={`Avancer « ${e.titre} »`} disabled={!peutMonter} onClick={() => onDeplacer(-1)} />
              <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary fr-btn--icon-left fr-icon-edit-line" onClick={onModifier}>Modifier</button>
            </span>
          )}
        </div>
      </div>
    </li>
  );
}
