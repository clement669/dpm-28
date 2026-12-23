/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §MAIL-COLONNE — Version 0.103.0 : les boîtes et leurs dossiers. Chaque boîte a sa couleur ; on y dépose des
 * messages pour les ranger. Repliée (volet « Contexte » ouvert sur un petit écran), la colonne ne garde que
 * les icônes.
 */
import { DragEvent, FormEvent, useRef, useState } from "react";
import { Fenetre } from "../../components/Fenetre";
import { Fantome } from "../../components/Matiere";
import { Compte, DossierMail, ICONES, NOMS_TEINTES, TEINTES, versNomImap } from "../../lib/mail";
import { normaliser } from "../../lib/annuaire";
import { glisser, ouvrirAttentes, ouvrirFiltre, Paquet, useGlisse } from "./gestes";
import { MenuMail } from "./MenuMail";
import { nouvelleRegle, teinter, useAttentes, useTeintes } from "./regles";
import { ecrire } from "./redactions";
import { chargerDossiers, cleLieu, creerDossier, deplacer, dire, EtatMail, lireErreur, ouvrirCompte, ouvrirDossier, phraseErreur, releverTout } from "./magasin";

const CLE_REPLIS = "dpm-mail-replis";
const lireReplis = (): Set<string> => {
  try {
    return new Set(JSON.parse(localStorage.getItem(CLE_REPLIS) ?? "[]") as string[]);
  } catch {
    return new Set();
  }
};

export function ColonneDossiers({ e, onCompte }: { e: EtatMail; onCompte: (c: Compte | null) => void }) {
  const [replis, setReplis] = useState(lireReplis);
  const attentes = useAttentes();
  const tard = attentes.filter((a) => a.echeance <= Date.now()).length;
  const [creation, setCreation] = useState<Compte | null>(null);
  const basculer = (id: string) => {
    const s = new Set(replis);
    if (!s.delete(id)) s.add(id);
    setReplis(s);
    try {
      localStorage.setItem(CLE_REPLIS, JSON.stringify([...s]));
    } catch {
      /* vaut pour cette fois */
    }
  };
  return (
    <nav className="mail-colonne" aria-label="Boîtes et dossiers">
      <button type="button" className="fr-btn fr-btn--sm fr-btn--icon-left fr-icon-pencil-line mail-colonne__ecrire" title="Nouveau message (n)" onClick={() => ecrire()}><span>Nouveau message</span></button>
      {attentes.length > 0 && (
        <button type="button" className="mail-dossier-ligne mail-colonne__attentes" title={`En attente de réponse (${attentes.length}${tard ? `, dont ${tard} en retard` : ""})`} onClick={() => ouvrirAttentes(true)}>
          <span className="fr-icon-time-line fr-icon--sm" aria-hidden="true" /><span className="mail-dossier-ligne__nom">Réponses attendues</span>
          <span className={`mail-compteur${tard ? " mail-compteur--tard" : ""}`}>{attentes.length}</span>
        </button>
      )}
      {(e.comptes ?? []).map((c) => {
        const ferme = replis.has(c.id);
        const x = e.connexions[c.id];
        const dossiers = e.dossiers[c.id];
        const reception = dossiers?.find((d) => d.role === "reception");
        const nonLus = reception ? (e.compteurs[cleLieu({ compte: c.id, dossier: reception.nom })]?.nonLus ?? 0) : 0;
        return (
          <section key={c.id} style={{ "--teinte": `var(--text-label-${c.couleur || "blue-ecume"})`, "--teinte-fond": `var(--background-contrast-${c.couleur || "blue-ecume"})` } as React.CSSProperties}>
            <button type="button" className="mail-compte" aria-expanded={!ferme} title={c.adresse || c.nom} onClick={() => { basculer(c.id); if (ferme && !dossiers) void ouvrirCompte(c.id); }}>
              <span className="mail-compte__pastille" aria-hidden="true">{(c.nom || "?")[0].toUpperCase()}</span>
              <span className="mail-compte__nom">{c.nom}</span>
              {ferme && nonLus > 0 && <span className="mail-compteur">{nonLus}</span>}
              <span className="mail-compte__fleche fr-icon-arrow-down-s-line fr-icon--sm" aria-hidden="true" />
            </button>
            {!ferme && (
              <>
                {x?.phase === "echec" && x.erreur && (
                  <div className="mail-compte__alerte" role="alert">
                    <p>{phraseErreur(x.erreur)}</p>
                    {x.erreur.code === "refus" || x.erreur.code === "secret" ? (
                      <button type="button" className="fr-btn fr-btn--sm" onClick={() => onCompte(c)}>Mot de passe</button>
                    ) : (
                      <button type="button" className="fr-btn fr-btn--sm fr-btn--secondary" onClick={() => void (dossiers ? releverTout(() => false, true) : chargerDossiers(c.id).then(() => ouvrirCompte(c.id))).catch(() => undefined)}>Réessayer</button>
                    )}
                    <details className="poste-verif__detail"><summary>Détail technique</summary><p>{x.erreur.message}</p></details>
                  </div>
                )}
                {!dossiers && x?.phase !== "echec" && <div className="mail-attente"><Fantome /><Fantome largeur="80%" /><Fantome largeur="90%" /></div>}
                <ul>
                  {dossiers?.map((d) => <LigneDossier key={d.nom} e={e} compte={c.id} d={d} />)}
                  {dossiers && (
                    <li>
                      <button type="button" className="mail-dossier-ligne mail-dossier-ligne--ajout" title="Nouveau dossier" onClick={() => setCreation(c)}>
                        <span className="fr-icon-add-line fr-icon--sm" aria-hidden="true" /><span className="mail-dossier-ligne__nom">Nouveau dossier</span>
                      </button>
                    </li>
                  )}
                </ul>
              </>
            )}
          </section>
        );
      })}
      <button type="button" className="mail-dossier-ligne mail-colonne__ajout" title="Ajouter une boîte" onClick={() => onCompte(null)}>
        <span className="fr-icon-mail-line fr-icon--sm" aria-hidden="true" /><span className="mail-dossier-ligne__nom">Ajouter une boîte</span>
      </button>
      {creation && <NouveauDossierMail compte={creation} dossiers={e.dossiers[creation.id] ?? []} onFermer={() => setCreation(null)} />}
    </nav>
  );
}

function LigneDossier({ e, compte, d }: { e: EtatMail; compte: string; d: DossierMail }) {
  const glisse = useGlisse();
  const ligne = useRef<HTMLLIElement>(null);
  const [survol, setSurvol] = useState(false);
  const cle = cleLieu({ compte, dossier: d.nom });
  const teinte = useTeintes()[cle];
  const ici = e.ici !== null && cleLieu(e.ici) === cle;
  const c = e.compteurs[cle];
  const n = d.role === "brouillons" ? (c?.total ?? 0) : d.role === "envoyes" || d.role === "corbeille" ? 0 : (c?.nonLus ?? 0);
  const accepte = Boolean(glisse && d.ouvrable && glisse.compte === compte && glisse.dossier !== d.nom);
  const recevoir = (ev: DragEvent, paquet: Paquet | null) => {
    ev.preventDefault();
    setSurvol(false);
    if (paquet) void deplacer(paquet, paquet.generation, paquet.uids, d);
    glisser(null);
  };
  return (
    <li ref={ligne} className="mail-rangee" onContextMenu={(ev) => { if (!d.ouvrable) return; ev.preventDefault(); ligne.current?.querySelector<HTMLElement>("[aria-haspopup]")?.click(); }}>
      <button
        type="button"
        className={`mail-dossier-ligne${n && d.role !== "brouillons" ? " mail-dossier-ligne--non-lus" : ""}${accepte ? " mail-dossier-ligne--accueil" : ""}${survol && accepte ? " mail-dossier-ligne--survol" : ""}`}
        style={{ "--niveau": d.niveau } as React.CSSProperties}
        aria-current={ici ? "page" : undefined}
        disabled={!d.ouvrable}
        title={`${d.titre}${n ? ` (${n})` : ""}`}
        onClick={() => ouvrirDossier({ compte, dossier: d.nom })}
        onDragOver={(ev) => { if (accepte) { ev.preventDefault(); ev.dataTransfer.dropEffect = "move"; setSurvol(true); } }}
        onDragLeave={() => setSurvol(false)}
        onDrop={(ev) => accepte && recevoir(ev, glisse)}
      >
        <IconeDossier d={d} teinte={teinte} />
        <span className="mail-dossier-ligne__nom">{d.titre}</span>
        {n > 0 && <span className="mail-compteur">{n > 999 ? "999+" : n}</span>}
      </button>
      {d.ouvrable && (
        <MenuMail
          libelle={`Options de « ${d.titre} »`} className="mail-rangee__menu fr-icon-more-line"
          entrees={["reception", "brouillons", "envoyes"].includes(d.role) ? [] : [{ libelle: "Y ranger automatiquement…", icone: "fr-icon-filter-line", aide: "Un filtre : par expéditeur, objet, balise…", faire: () => ouvrirFiltre(nouvelleRegle(compte, undefined, d.nom)) }]}
          pied={(fermer) => (
            <span className="mail-teintes" role="group" aria-label="Couleur du dossier">
              {["", ...TEINTES].map((t) => (
                <button key={t} type="button" role="menuitemradio" aria-checked={(teinte ?? "") === t} aria-label={NOMS_TEINTES[t]} title={NOMS_TEINTES[t]} style={t ? { color: `var(--text-label-${t})` } : undefined} onClick={() => { teinter({ compte, dossier: d.nom }, t); fermer(); }}>
                  <span className={`${t ? "fr-icon-folder-2-fill" : "fr-icon-folder-2-line"} fr-icon--sm`} aria-hidden="true" />
                </button>
              ))}
            </span>
          )}
        />
      )}
    </li>
  );
}

/** L'icône d'un dossier ; pleine et teintée quand l'agent lui a donné une couleur. */
export const IconeDossier = ({ d, teinte }: { d: DossierMail; teinte?: string }) => (
  <span className={`${teinte ? ICONES[d.role].replace("-line", "-fill") : ICONES[d.role]} fr-icon--sm`} style={teinte ? { color: `var(--text-label-${teinte})` } : undefined} aria-hidden="true" />
);

/** Les dossiers de l'agent vivent au même endroit que les autres : sous « INBOX. » sur certains serveurs. */
export function nomComplet(titre: string, dossiers: DossierMail[]): string {
  const prefixe = dossiers.some((d) => d.separateur && d.nom.toUpperCase().startsWith(`INBOX${d.separateur}`)) && !dossiers.some((d) => d.role !== "reception" && d.niveau === 0 && !d.nom.toUpperCase().startsWith("INBOX")) ? `INBOX${dossiers.find((d) => d.separateur)!.separateur}` : "";
  return prefixe + versNomImap(titre.trim());
}

function NouveauDossierMail({ compte, dossiers, onFermer }: { compte: Compte; dossiers: DossierMail[]; onFermer: () => void }) {
  const [nom, setNom] = useState("");
  const [occupe, setOccupe] = useState(false);
  const [erreur, setErreur] = useState("");
  const separateur = dossiers.find((d) => d.separateur)?.separateur ?? "/";
  const pris = dossiers.some((d) => normaliser(d.titre) === normaliser(nom) && d.niveau === 0);
  const probleme = nom.includes(separateur) ? `Le signe « ${separateur} » n'est pas permis dans un nom de dossier.` : nom.trim() && pris ? "Un dossier porte déjà ce nom." : "";
  const creer = async (ev: FormEvent) => {
    ev.preventDefault();
    if (!nom.trim() || probleme || occupe) return;
    setOccupe(true);
    try {
      await creerDossier(compte.id, nomComplet(nom, dossiers));
      dire(`Dossier « ${nom.trim()} » créé`);
      onFermer();
    } catch (x) {
      setErreur(phraseErreur(lireErreur(x)));
      setOccupe(false);
    }
  };
  return (
    <Fenetre titre="Nouveau dossier" onFermer={onFermer}>
      <form onSubmit={(ev) => void creer(ev)}>
        <div className={`fr-input-group${probleme || erreur ? " fr-input-group--error" : ""}`}>
          <label className="fr-label" htmlFor="mail-nouveau-dossier">Nom du dossier<span className="fr-hint-text">Dans la boîte « {compte.nom} ». Il apparaîtra aussi dans Thunderbird.</span></label>
          <input id="mail-nouveau-dossier" className="fr-input" autoFocus maxLength={80} value={nom} onChange={(ev) => setNom(ev.target.value)} />
          {(probleme || erreur) && <p className="fr-error-text">{probleme || erreur}</p>}
        </div>
        <ul className="fr-btns-group fr-btns-group--inline fr-btns-group--right">
          <li><button type="button" className="fr-btn fr-btn--secondary" onClick={onFermer}>Annuler</button></li>
          <li><button type="submit" className="fr-btn" disabled={!nom.trim() || Boolean(probleme) || occupe}>Créer</button></li>
        </ul>
      </form>
    </Fenetre>
  );
}
