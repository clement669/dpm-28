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
import { Suspense, useEffect, useState } from "react";
import { familleDe, FAMILLES, FamilleId, outil as trouverOutil, outilsDisponibles, outilsPourFichiers } from "../lib/boiteOutils";
import { ECRANS } from "../outils";
import { PanneauLateral } from "./PanneauLateral";
import { useRoute } from "../navigation";
import { BoutonAide } from "./Aide";

const CLE_REPLIEE = "dpm.boite.repliee";

/** Ce que montre la boîte : la liste (éventuellement d'une famille ou pour des fichiers déposés), ou un outil. */
export interface VueBoite {
  famille?: FamilleId;
  outil?: string;
  fichiers: File[];
}

/** §BOITE-CONTENU — Le contenu de la boîte, dans le panneau comme sur la page. */
export function ContenuBoite({ vue, onVue }: { vue: VueBoite; onVue: (v: VueBoite) => void }) {
  const o = trouverOutil(vue.outil);
  if (o) {
    const Ecran = ECRANS[o.id];
    return (
      <div className="boite-outil">
        <button type="button" className="fr-link fr-icon-arrow-left-line fr-link--icon-left fr-mb-2w" onClick={() => onVue({ famille: o.famille, fichiers: [] })}>
          Outils {familleDe(o.famille).titre}
        </button>
        <h2 className="fr-h5 fr-mb-1v">
          <span className={`${o.icone} fr-mr-1w`} aria-hidden="true" />
          {o.titre}
        </h2>
        <p className="fr-text--sm texte-discret">{o.resume}</p>
        <Suspense fallback={<p className="fr-text--sm texte-discret" role="status">Ouverture de l'outil…</p>}>
          <Ecran key={o.id} fichiers={vue.fichiers} />
        </Suspense>
      </div>
    );
  }
  const proposes = vue.fichiers.length ? outilsPourFichiers(vue.fichiers) : [];
  const familles = vue.famille ? FAMILLES.filter((f) => f.id === vue.famille) : FAMILLES;
  return (
    <div className="boite-liste">
      {vue.fichiers.length > 0 && (
        <section className="fr-mb-4w">
          <h2 className="fr-h6">
            Que faire {vue.fichiers.length > 1 ? `de ces ${vue.fichiers.length} fichiers` : `de « ${vue.fichiers[0].name} »`} ?
          </h2>
          {proposes.length ? (
            <ul className="boite-cartes">
              {proposes.map((x) => (
                <li key={x.id}>
                  <CarteOutil id={x.id} onOuvrir={() => onVue({ outil: x.id, fichiers: vue.fichiers })} />
                </li>
              ))}
            </ul>
          ) : (
            <p className="fr-text--sm">Aucun outil ne prend ce genre de fichier pour l'instant : la boîte travaille sur des PDF et des images.</p>
          )}
        </section>
      )}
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

function CarteOutil({ id, onOuvrir }: { id: string; onOuvrir: () => void }) {
  const o = trouverOutil(id)!;
  return (
    <button type="button" className="boite-carte" onClick={onOuvrir}>
      <span className={`${o.icone} boite-carte__icone`} aria-hidden="true" />
      <span className="boite-carte__texte">
        <span className="boite-carte__titre">{o.titre}</span>
        <span className="boite-carte__resume">{o.resume}</span>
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
