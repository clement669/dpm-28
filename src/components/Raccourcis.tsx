/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §PERSONNALISATION-RACCOURCIS — « Mes raccourcis » sur l'accueil, et l'étoile qui en ajoute un depuis une fiche.
 */
import { FormEvent, useState } from "react";
import { useMagasin } from "../donnees/magasin";
import { dossierClos, mesDossiers } from "../lib/dossiers";
import { adresseValide, deplacer, domaine, MAX_RACCOURCIS, Raccourci } from "../lib/personnalisation";
import { Fenetre } from "./Fenetre";

/** Pages de l'outil proposées comme raccourcis. */
const PAGES: Raccourci[] = [
  { titre: "Mes dossiers", adresse: "#/mes-dossiers" },
  { titre: "Bureau 1D", adresse: "#/bureaux/1D" },
  { titre: "Bureau 2D", adresse: "#/bureaux/2D" },
  { titre: "Calendrier de la division", adresse: "#/calendrier" },
  { titre: "Congés", adresse: "#/conges" },
  { titre: "Annuaire", adresse: "#/annuaire" },
  { titre: "Carte", adresse: "#/carte" },
  { titre: "Courriers", adresse: "#/courriers" },
  { titre: "État de la division", adresse: "#/division" },
  { titre: "Indicateurs", adresse: "#/indicateurs" },
  { titre: "Pilotage", adresse: "#/pilotage" },
  { titre: "Étiquettes", adresse: "#/etiquettes" },
  { titre: "Modèles de dossiers", adresse: "#/modeles" },
  { titre: "Équipe", adresse: "#/equipe" },
  { titre: "Organigramme", adresse: "#/organigramme" },
  { titre: "Aide", adresse: "#/aide" },
  { titre: "Mes réglages", adresse: "#/reglages" },
];

const idDossier = (adresse: string) => Number(/^#\/dossiers\/(\d+)$/.exec(adresse)?.[1] ?? 0);

/** « Mes raccourcis » de l'accueil : liens vers des pages, des dossiers ou des sites utiles. */
export function MesRaccourcis({ edition }: { edition: boolean }) {
  const m = useMagasin();
  const p = m.parametres;
  const liste = p.raccourcis;
  const [ajout, setAjout] = useState(false);
  const enregistrer = (r: Raccourci[]) => void m.enregistrerParametres({ ...p, raccourcis: r });

  if (!liste.length && !edition) return null;
  /** Titre affiché : celui du dossier aujourd'hui (il a pu être renommé). */
  const titre = (r: Raccourci) => m.dossiers.find((d) => d.id === idDossier(r.adresse))?.titre ?? r.titre;

  return (
    <section className="bloc raccourcis" data-visite="raccourcis">
      <h2 className="bloc__titre">
        <span className="fr-icon-star-line" aria-hidden="true" /> Mes raccourcis
      </h2>
      {!liste.length && <p className="etat-vide fr-mb-2w">Gardez ici sous la main un dossier, une page de l'outil ou un site que vous ouvrez souvent.</p>}
      <ul className="raccourcis__liste">
        {liste.map((r, i) => {
          const externe = !r.adresse.startsWith("#/");
          const icone = externe ? "fr-icon-global-line" : idDossier(r.adresse) ? "fr-icon-folder-2-line" : "fr-icon-arrow-right-line";
          return (
            <li key={`${r.adresse}${i}`} className={`raccourci ${edition ? "raccourci--edition" : ""}`}>
              <a className="raccourci__lien" href={r.adresse} {...(externe ? { target: "_blank", rel: "noopener noreferrer", title: `${titre(r)} (nouvelle fenêtre) — ${domaine(r.adresse)}` } : {})}>
                <span className={`${icone} fr-icon--sm raccourci__icone`} aria-hidden="true" />
                <span className="raccourci__titre">{titre(r)}</span>
                {externe && <span className="raccourci__domaine">{domaine(r.adresse)}</span>}
              </a>
              {edition && (
                <span className="raccourci__actions">
                  <button type="button" className="bouton-icone fr-icon-arrow-left-s-line" aria-label={`Avancer « ${titre(r)} »`} title="Avancer" disabled={i === 0} onClick={() => enregistrer(deplacerRaccourci(liste, i, -1))} />
                  <button type="button" className="bouton-icone fr-icon-arrow-right-s-line" aria-label={`Reculer « ${titre(r)} »`} title="Reculer" disabled={i === liste.length - 1} onClick={() => enregistrer(deplacerRaccourci(liste, i, 1))} />
                  <button type="button" className="bouton-icone fr-icon-close-line" aria-label={`Retirer « ${titre(r)} »`} title="Retirer" onClick={() => enregistrer(liste.filter((_, j) => j !== i))} />
                </span>
              )}
            </li>
          );
        })}
        {liste.length < MAX_RACCOURCIS && (
          <li>
            <button type="button" className="raccourci__ajouter" onClick={() => setAjout(true)}>
              <span className="fr-icon-add-line fr-icon--sm" aria-hidden="true" /> Ajouter un raccourci
            </button>
          </li>
        )}
      </ul>
      {ajout && <AjoutRaccourci onFermer={() => setAjout(false)} onAjouter={(r) => enregistrer([...liste, r])} />}
    </section>
  );
}

function deplacerRaccourci(liste: Raccourci[], i: number, sens: -1 | 1): Raccourci[] {
  const ordre = deplacer(liste.map((_, k) => String(k)), String(i), sens);
  return ordre.map((k) => liste[Number(k)]);
}

/** Fenêtre d'ajout : une page de l'outil, un de mes dossiers, ou un site web. */
function AjoutRaccourci({ onFermer, onAjouter }: { onFermer: () => void; onAjouter: (r: Raccourci) => void }) {
  const m = useMagasin();
  const [choix, setChoix] = useState("");
  const [titre, setTitre] = useState("");
  const [adresse, setAdresse] = useState("");
  const [erreur, setErreur] = useState("");
  const dejaLa = new Set(m.parametres.raccourcis.map((r) => r.adresse));
  const dossiers = mesDossiers(m.dossiers, m.taches, m.moi!.id).filter((x) => !dossierClos(x.dossier)).map((x) => x.dossier);
  const site = choix === "site";

  const valider = (e: FormEvent) => {
    e.preventDefault();
    if (site) {
      const a = adresseValide(adresse);
      if (!a) return setErreur("Cette adresse ne ressemble pas à celle d'un site web (par exemple : docs.numerique.gouv.fr).");
      onAjouter({ titre: titre.trim() || domaine(a), adresse: a });
    } else {
      const page = PAGES.find((x) => x.adresse === choix);
      const d = dossiers.find((x) => `#/dossiers/${x.id}` === choix);
      if (!page && !d) return setErreur("Choisissez une page, un dossier ou « Un site web ».");
      onAjouter(page ?? { titre: d!.titre, adresse: choix });
    }
    onFermer();
  };

  return (
    <Fenetre titre="Ajouter un raccourci" onFermer={onFermer}>
      <form onSubmit={valider} noValidate>
        <div className="fr-select-group">
          <label className="fr-label" htmlFor="raccourci-choix">Vers quoi ?</label>
          <select id="raccourci-choix" className="fr-select" value={choix} onChange={(e) => { setChoix(e.target.value); setErreur(""); }}>
            <option value="" disabled>Choisir…</option>
            <optgroup label="Une page de l'outil">
              {PAGES.filter((x) => !dejaLa.has(x.adresse)).map((x) => <option key={x.adresse} value={x.adresse}>{x.titre}</option>)}
            </optgroup>
            {dossiers.length > 0 && (
              <optgroup label="Un de mes dossiers">
                {dossiers.filter((d) => !dejaLa.has(`#/dossiers/${d.id}`)).map((d) => <option key={d.id} value={`#/dossiers/${d.id}`}>{d.titre}</option>)}
              </optgroup>
            )}
            <optgroup label="Ailleurs">
              <option value="site">Un site web…</option>
            </optgroup>
          </select>
        </div>
        {site && (
          <>
            <div className={`fr-input-group ${erreur ? "fr-input-group--error" : ""}`}>
              <label className="fr-label" htmlFor="raccourci-adresse">Adresse du site
                <span className="fr-hint-text">Copiez-la depuis la barre d'adresse du navigateur.</span>
              </label>
              <input id="raccourci-adresse" className="fr-input" type="url" inputMode="url" autoComplete="off" value={adresse} onChange={(e) => { setAdresse(e.target.value); setErreur(""); }} />
            </div>
            <div className="fr-input-group">
              <label className="fr-label" htmlFor="raccourci-titre">Nom du raccourci
                <span className="fr-hint-text">Facultatif. Par exemple : « Tableau des effectifs ».</span>
              </label>
              <input id="raccourci-titre" className="fr-input" maxLength={60} value={titre} onChange={(e) => setTitre(e.target.value)} />
            </div>
          </>
        )}
        {erreur && <p className="fr-error-text fr-mt-0 fr-mb-2w" role="alert">{erreur}</p>}
        <ul className="fr-btns-group fr-btns-group--inline-md fr-btns-group--right fr-mt-2w">
          <li><button type="button" className="fr-btn fr-btn--secondary" onClick={onFermer}>Annuler</button></li>
          <li><button type="submit" className="fr-btn">Ajouter</button></li>
        </ul>
      </form>
    </Fenetre>
  );
}

/** Bouton « étoile » d'une fiche dossier : ajoute ou retire le dossier de mes raccourcis. */
export function EtoileRaccourci({ dossier, titre }: { dossier: number; titre: string }) {
  const m = useMagasin();
  const p = m.parametres;
  const adresse = `#/dossiers/${dossier}`;
  const actif = p.raccourcis.some((r) => r.adresse === adresse);
  const plein = !actif && p.raccourcis.length >= MAX_RACCOURCIS;
  if (m.enTantQue) return null;
  const basculer = () =>
    void m.enregistrerParametres({ ...p, raccourcis: actif ? p.raccourcis.filter((r) => r.adresse !== adresse) : [...p.raccourcis, { titre, adresse }] });
  const libelle = actif ? "Retirer de mes raccourcis" : plein ? `Vous avez déjà ${MAX_RACCOURCIS} raccourcis` : "Ajouter à mes raccourcis (accueil)";
  return (
    <button
      type="button"
      className={`etoile ${actif ? "etoile--active" : ""} ${actif ? "fr-icon-star-fill" : "fr-icon-star-line"}`}
      aria-pressed={actif}
      aria-label={libelle}
      title={libelle}
      disabled={plein}
      onClick={basculer}
    />
  );
}
