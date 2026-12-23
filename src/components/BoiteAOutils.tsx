/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §BOITE-BARRE — Version 0.22.0 : la boîte à outils, toujours à portée de main.
 *
 * Sur grand écran, une barre fine le long du bord droit : une icône par famille d'outils, le nom au
 * survol ou au clavier. La page est décalée d'autant (la barre ne recouvre rien), et la barre se
 * replie en un onglet discret. Un clic ouvre un panneau par-dessus la page en cours : on s'y sert
 * d'un outil sans perdre ce qu'on faisait. Un fichier glissé sur la barre ouvre le panneau sur les
 * outils qui lui conviennent (§BOITE-PROPOSER).
 *
 * Sur un écran étroit, la barre disparaît : la boîte à outils est une page (#/outils), ouverte
 * depuis le menu ou la tuile de l'accueil. Le contenu est le même (ContenuBoite).
 */
import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import { familleDe, FAMILLES, FamilleId, MAX_RECETTES, outil as trouverOutil, outilsDisponibles, outilsEnSerie, outilsPourFichiers, Recette, recetteEnSerie, recettesPourFichiers } from "../lib/boiteOutils";
import { ECRANS } from "../outils";
import { ContexteEnchainement, Enchainement } from "../outils/commun";
import { useMagasinFacultatif } from "../donnees/magasin";
import { PanneauLateral } from "./PanneauLateral";
import { useRoute } from "../navigation";
import { BoutonAide } from "./Aide";

const CLE_REPLIEE = "dpm.boite.repliee";

/** Ce que montre la boîte : la liste (éventuellement d'une famille ou pour des fichiers déposés), ou un outil. */
export interface VueBoite {
  famille?: FamilleId;
  outil?: string;
  fichiers: File[];
  /** 0.95.0 (§BOITE-ENSUITE) : les étapes déjà faites, chacune avec les fichiers qu'elle a reçus. */
  chaine?: { outil: string; fichiers: File[] }[];
  /** 0.95.0 (§BOITE-RECETTES) : la recette en cours, et le rang de l'outil ouvert (0 : le premier). */
  recette?: Recette;
  rang?: number;
  /** 0.96.0 (§BOITE-EN-SERIE) : une recette (ou un outil sans écran) appliquée à tous ces fichiers. */
  lot?: Recette;
}

const EVENEMENT_BOITE = "dpm:boite";
/** §BOITE-OUVRIR — 0.103.0 : ouvrir la boîte à outils d'ailleurs, un fichier en main (une pièce jointe d'un courriel). */
export const ouvrirBoite = (vue: VueBoite) => window.dispatchEvent(new CustomEvent(EVENEMENT_BOITE, { detail: vue }));

const EnSerie = lazy(() => import("../outils/EnSerie"));

/** Mes recettes, lues et enregistrées dans mes réglages (rien hors de la boîte, rien sans magasin). */
function useRecettes(): { recettes: Recette[]; enregistrer: (r: Recette[]) => void } | null {
  const m = useMagasinFacultatif();
  if (!m) return null;
  return { recettes: m.parametres.recettes, enregistrer: (recettes) => void m.enregistrerParametres({ ...m.parametres, recettes }) };
}

/**
 * §BOITE-FIL — Le fil des étapes d'un enchaînement : chaque étape faite se rouvre d'un clic, avec le fichier
 * qu'elle avait reçu (ce qui annule les suivantes). Deux étapes et plus s'enregistrent en recette.
 */
function FilEtapes({ vue, onVue }: { vue: VueBoite; onVue: (v: VueBoite) => void }) {
  const r = useRecettes();
  const [nom, setNom] = useState<string | null>(null);
  const chaine = vue.chaine ?? [];
  if (!chaine.length && !vue.recette) return null;
  const etapes = [...chaine.map((c) => c.outil), vue.outil!];
  const enregistrer = () => {
    if (!r || !nom?.trim()) return;
    r.enregistrer([...r.recettes, { id: `r${Date.now().toString(36)}`, nom: nom.trim().slice(0, 60), outils: etapes }].slice(-MAX_RECETTES));
    setNom(null);
  };
  return (
    <nav className="fil-etapes" aria-label="Les étapes de l'enchaînement">
      {vue.recette && <p className="fil-etapes__recette"><span className="fr-icon-play-circle-line fr-icon--xs" aria-hidden="true" /> Recette « {vue.recette.nom} »</p>}
      <ol className="fil-etapes__liste">
        {chaine.map((c, i) => (
          <li key={i}>
            <button type="button" className="fil-etapes__etape" title={`Revenir à cette étape, avec « ${c.fichiers[0]?.name ?? ""} » (les étapes suivantes sont abandonnées)`} onClick={() => onVue({ outil: c.outil, fichiers: c.fichiers, chaine: chaine.slice(0, i), recette: vue.recette, rang: vue.recette ? i : undefined })}>
              {trouverOutil(c.outil)?.titre ?? c.outil}
            </button>
          </li>
        ))}
        <li aria-current="step" className="fil-etapes__ici">{trouverOutil(vue.outil)?.titre}</li>
        {vue.recette?.outils.slice((vue.rang ?? 0) + 1).map((o, i) => (
          <li key={`a${i}`} className="fil-etapes__a-venir">{trouverOutil(o)?.titre ?? o}</li>
        ))}
      </ol>
      {r && !vue.recette && chaine.length > 0 && (nom === null ? (
        <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline fr-icon-save-line fr-btn--icon-left" title="Rejouer ces étapes d'un geste, sur un autre fichier" onClick={() => setNom("")}>
          Enregistrer ces étapes comme recette
        </button>
      ) : (
        <form className="fil-etapes__nommer" onSubmit={(e) => { e.preventDefault(); enregistrer(); }}>
          <input className="fr-input fr-input--sm" autoFocus aria-label="Nom de la recette" placeholder="Scan pour envoi…" maxLength={60} value={nom} onChange={(e) => setNom(e.target.value)} onKeyDown={(e) => e.key === "Escape" && setNom(null)} />
          <button type="submit" className="fr-btn fr-btn--sm" disabled={!nom.trim()}>Enregistrer</button>
          <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline" onClick={() => setNom(null)}>Annuler</button>
        </form>
      ))}
    </nav>
  );
}

/** §BOITE-RECETTES (liste) — Mes recettes : lancer, retirer. */
function MesRecettes({ recettes, fichiers, onLancer }: { recettes: Recette[]; fichiers: File[]; onLancer: (r: Recette) => void }) {
  const r = useRecettes();
  if (!recettes.length) return null;
  return (
    <section className="fr-mb-3w">
      <h2 className="fr-h6 fr-mb-1v boite-famille">
        <span className="fr-icon-play-circle-line fr-mr-1w" aria-hidden="true" />
        {fichiers.length ? "Ou une de mes recettes" : "Mes recettes"}
      </h2>
      <ul className="boite-recettes">
        {recettes.map((x) => (
          <li key={x.id} className="boite-recette">
            <button
              type="button"
              className="boite-recette__lancer"
              onClick={() => onLancer(x)}
              title={fichiers.length > 1 ? `Lancer cette recette sur les ${fichiers.length} fichiers, l'un après l'autre` : fichiers.length ? "Lancer cette recette sur ce fichier" : "Lancer cette recette : déposez ensuite le fichier"}
            >
              <span className="boite-recette__nom">{x.nom}</span>
              <span className="boite-recette__etapes">{x.outils.map((o) => trouverOutil(o)?.titre ?? o).join(" › ")}</span>
              {/* §BOITE-EN-SERIE : faite d'outils sans réglage, elle s'applique à un lot de fichiers. */}
              {recetteEnSerie(x) && <span className="boite-recette__serie">{fichiers.length > 1 ? `Sur les ${fichiers.length} fichiers d'un coup` : "Peut traiter plusieurs fichiers d'un coup"}</span>}
            </button>
            {r && (
              <button type="button" className="bouton-icone fr-icon-delete-line" aria-label={`Retirer la recette « ${x.nom} »`} title="Retirer cette recette" onClick={() => r.enregistrer(r.recettes.filter((y) => y.id !== x.id))} />
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** §BOITE-CONTENU — Le contenu de la boîte, dans le panneau comme sur la page. */
export function ContenuBoite({ vue, onVue }: { vue: VueBoite; onVue: (v: VueBoite) => void }) {
  const o = trouverOutil(vue.outil);
  const mes = useRecettes();
  // §BOITE-ENSUITE : le résultat passe à l'outil suivant, l'étape faite rejoint le fil.
  const enchainement = useMemo<Enchainement | null>(() => {
    if (!o) return null;
    const rang = vue.rang ?? 0;
    const suivant = vue.recette?.outils[rang + 1];
    return {
      outil: o.id,
      ouvrir: (outil, fichier) => {
        const dansRecette = Boolean(vue.recette) && outil === suivant;
        onVue({ outil, fichiers: [fichier], chaine: [...(vue.chaine ?? []), { outil: o.id, fichiers: vue.fichiers }], recette: dansRecette ? vue.recette : undefined, rang: dansRecette ? rang + 1 : undefined });
      },
      prochaine: suivant ? { outil: suivant, rang: rang + 2, total: vue.recette!.outils.length } : undefined,
    };
  }, [o, vue, onVue]);
  if (vue.lot) {
    return (
      <div className="boite-outil">
        <button type="button" className="fr-link fr-icon-arrow-left-line fr-link--icon-left fr-mb-2w" onClick={() => onVue({ fichiers: vue.fichiers })}>
          Retour aux outils
        </button>
        <h2 className="fr-h5 fr-mb-1v">
          <span className="fr-icon-play-circle-line fr-mr-1w" aria-hidden="true" />
          {vue.lot.id ? `Recette « ${vue.lot.nom} »` : vue.lot.nom} sur {vue.fichiers.length} fichiers
        </h2>
        <Suspense fallback={<p className="fr-text--sm texte-discret" role="status">Préparation…</p>}>
          <EnSerie key={vue.fichiers.map((f) => f.name).join("|")} recette={vue.lot} fichiers={vue.fichiers} />
        </Suspense>
      </div>
    );
  }
  if (o) {
    const Ecran = ECRANS[o.id];
    const etape = (vue.chaine ?? []).length;
    return (
      <div className="boite-outil">
        <button type="button" className="fr-link fr-icon-arrow-left-line fr-link--icon-left fr-mb-2w" onClick={() => onVue({ famille: o.famille, fichiers: [] })}>
          Outils {familleDe(o.famille).titre}
        </button>
        <FilEtapes vue={vue} onVue={onVue} />
        <h2 className="fr-h5 fr-mb-1v">
          <span className={`${o.icone} fr-mr-1w`} aria-hidden="true" />
          {o.titre}
        </h2>
        <p className="fr-text--sm texte-discret">{o.resume}</p>
        <ContexteEnchainement.Provider value={enchainement}>
          <Suspense fallback={<p className="fr-text--sm texte-discret" role="status">Ouverture de l'outil…</p>}>
            <Ecran key={`${o.id}-${etape}`} fichiers={vue.fichiers} automatique={Boolean(vue.recette) && vue.fichiers.length > 0} />
          </Suspense>
        </ContexteEnchainement.Provider>
      </div>
    );
  }
  const proposes = vue.fichiers.length ? outilsPourFichiers(vue.fichiers) : [];
  // 0.96.0 (§BOITE-EN-SERIE) : plusieurs fichiers, les outils sans réglage les traitent un par un.
  const enSerie = outilsEnSerie(vue.fichiers);
  const recettes = mes ? (vue.fichiers.length ? recettesPourFichiers(mes.recettes, vue.fichiers) : mes.recettes) : [];
  const lancer = (r: Recette) => (vue.fichiers.length > 1 && recetteEnSerie(r) ? onVue({ fichiers: vue.fichiers, lot: r }) : onVue({ outil: r.outils[0], fichiers: vue.fichiers, recette: r, rang: 0 }));
  const familles = vue.famille ? FAMILLES.filter((f) => f.id === vue.famille) : FAMILLES;
  return (
    <div className="boite-liste">
      {vue.fichiers.length > 0 && (
        <section className="fr-mb-4w">
          <h2 className="fr-h6">
            Que faire {vue.fichiers.length > 1 ? `de ces ${vue.fichiers.length} fichiers` : `de « ${vue.fichiers[0].name} »`} ?
          </h2>
          {proposes.length + enSerie.length ? (
            <ul className="boite-cartes">
              {proposes.map((x) => (
                <li key={x.id}>
                  <CarteOutil id={x.id} onOuvrir={() => onVue({ outil: x.id, fichiers: vue.fichiers })} />
                </li>
              ))}
              {enSerie.map((x) => (
                <li key={x.id}>
                  <CarteOutil id={x.id} serie={vue.fichiers.length} onOuvrir={() => onVue({ fichiers: vue.fichiers, lot: { id: "", nom: x.titre, outils: [x.id] } })} />
                </li>
              ))}
            </ul>
          ) : (
            <p className="fr-text--sm">Aucun outil ne prend ce genre de fichier pour l'instant : la boîte travaille sur des PDF et des images.</p>
          )}
        </section>
      )}
      {(vue.fichiers.length > 0 || !vue.famille) && <MesRecettes recettes={recettes} fichiers={vue.fichiers} onLancer={lancer} />}
      {vue.famille && (
        <button type="button" className="fr-link fr-icon-arrow-left-line fr-link--icon-left fr-mb-2w" onClick={() => onVue({ fichiers: [] })}>
          Toutes les familles
        </button>
      )}
      {vue.fichiers.length > 0 && !vue.famille ? (
        <button type="button" className="fr-link fr-icon-arrow-right-line fr-link--icon-right" onClick={() => onVue({ fichiers: [] })}>
          Voir tous les outils
        </button>
      ) : familles.map((f) => {
        const outils = outilsDisponibles().filter((x) => x.famille === f.id);
        if (!outils.length) return null;
        return (
          <section key={f.id} className="fr-mb-3w">
            <h2 className="fr-h6 fr-mb-1v boite-famille">
              <span className={`${f.icone} fr-mr-1w`} aria-hidden="true" />
              {f.titre}
            </h2>
            <p className="fr-text--sm texte-discret fr-mb-2w">{f.resume}</p>
            <ul className="boite-cartes">
              {outils.map((x) => (
                <li key={x.id}>
                  <CarteOutil id={x.id} onOuvrir={() => onVue({ outil: x.id, fichiers: [] })} />
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

function CarteOutil({ id, onOuvrir, serie }: { id: string; onOuvrir: () => void; serie?: number }) {
  const o = trouverOutil(id)!;
  return (
    <button type="button" className="boite-carte" onClick={onOuvrir}>
      <span className={`${o.icone} boite-carte__icone`} aria-hidden="true" />
      <span className="boite-carte__texte">
        <span className="boite-carte__titre">{o.titre}</span>
        <span className="boite-carte__resume">{o.resume}</span>
        {/* 0.96.0 (§BOITE-EN-SERIE) : l'outil passe sur chaque fichier, sans rien demander. */}
        {serie ? <span className="boite-recette__serie">Sur les {serie} fichiers, un par un</span> : null}
      </span>
    </button>
  );
}

/** La barre du bord droit, et son panneau. Absente sur la page de la boîte et sur écran étroit. */
export function BoiteAOutils() {
  const route = useRoute();
  const [vue, setVue] = useState<VueBoite | null>(null);
  const [repliee, setRepliee] = useState(() => {
    try {
      return localStorage.getItem(CLE_REPLIEE) === "1";
    } catch {
      return false;
    }
  });
  const [survol, setSurvol] = useState(false);
  const visible = route.page !== "outils";
  useEffect(() => {
    const ouvrir = (e: Event) => setVue((e as CustomEvent<VueBoite>).detail);
    window.addEventListener(EVENEMENT_BOITE, ouvrir);
    return () => window.removeEventListener(EVENEMENT_BOITE, ouvrir);
  }, []);

  // La page laisse la place de la barre (classe posée sur <html>, lue par la feuille de style).
  useEffect(() => {
    const c = document.documentElement.classList;
    c.toggle("avec-boite", visible && !repliee);
    c.toggle("avec-boite-repliee", visible && repliee);
    return () => {
      c.remove("avec-boite", "avec-boite-repliee");
    };
  }, [visible, repliee]);

  const replier = (r: boolean) => {
    setRepliee(r);
    try {
      localStorage.setItem(CLE_REPLIEE, r ? "1" : "0");
    } catch {
      /* stockage du poste indisponible : le réglage vaut pour cette visite */
    }
  };

  if (!visible) return null;
  const titreVue = vue?.outil ? "Boîte à outils" : vue?.famille ? `Outils ${familleDe(vue.famille).titre}` : "Boîte à outils";
  return (
    <>
      <nav
        className={`boite-barre${repliee ? " boite-barre--repliee" : ""}${survol ? " boite-barre--survol" : ""}`}
        aria-label="Boîte à outils"
        onDragOver={(e) => {
          if (![...e.dataTransfer.types].includes("Files")) return;
          e.preventDefault();
          setSurvol(true);
        }}
        onDragLeave={() => setSurvol(false)}
        onDrop={(e) => {
          e.preventDefault();
          setSurvol(false);
          const fichiers = [...e.dataTransfer.files];
          if (fichiers.length) setVue({ fichiers });
        }}
      >
        {repliee ? (
          <button type="button" className="boite-barre__bouton" data-bulle="Afficher la boîte à outils" aria-label="Afficher la boîte à outils" onClick={() => replier(false)}>
            <span className="fr-icon-tools-line" aria-hidden="true" />
          </button>
        ) : (
          <>
            <button type="button" className="boite-barre__bouton boite-barre__bouton--tete" data-bulle="Boîte à outils" aria-label="Boîte à outils : tous les outils" onClick={() => setVue({ fichiers: [] })}>
              <span className="fr-icon-tools-line" aria-hidden="true" />
            </button>
            <span className="boite-barre__filet" aria-hidden="true" />
            {FAMILLES.filter((f) => outilsDisponibles().some((o) => o.famille === f.id)).map((f) => (
              <button key={f.id} type="button" className="boite-barre__bouton" data-bulle={`Outils ${f.titre}`} aria-label={`Outils ${f.titre}`} onClick={() => setVue({ famille: f.id, fichiers: [] })}>
                <span className={f.icone} aria-hidden="true" />
              </button>
            ))}
            <span className="boite-barre__depot" aria-hidden="true">
              <span className="fr-icon-upload-2-line" />
            </span>
            <button type="button" className="boite-barre__bouton boite-barre__bouton--pied" data-bulle="Replier la barre" aria-label="Replier la boîte à outils" onClick={() => replier(true)}>
              <span className="fr-icon-arrow-right-s-line" aria-hidden="true" />
            </button>
          </>
        )}
      </nav>
      {vue && (
        <PanneauLateral titre={titreVue} sousTitre="Tout se fait sur votre poste : rien n'est envoyé." onFermer={() => setVue(null)} large>
          <div className="lateral__defilement">
            <ContenuBoite vue={vue} onVue={setVue} />
            <p className="fr-text--xs texte-discret fr-mt-2w">
              Aide : <BoutonAide cible="boite-a-outils" /> · Les outils existent aussi en page : <a href="#/outils" onClick={() => setVue(null)}>ouvrir la boîte à outils</a>.
            </p>
          </div>
        </PanneauLateral>
      )}
    </>
  );
}
