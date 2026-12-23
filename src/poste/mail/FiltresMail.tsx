/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §MAIL-FILTRES-ECRAN — Version 0.105.0 : régler un filtre de la boîte mail, et les voir tous. Le filtre se lit
 * comme une phrase (« Si l'expéditeur contient…, ranger dans… ») et montre aussitôt les messages déjà reçus qui
 * lui conviennent : on sait ce qu'il fera avant de l'enregistrer.
 */
import { FormEvent, useEffect, useMemo, useState } from "react";
import { Fenetre } from "../../components/Fenetre";
import { Galet } from "../../components/Matiere";
import { DossierMail, nomDe } from "../../lib/mail";
import { ChampRegle, CHAMPS, complete, correspond, phraseRegle, Regle } from "../../lib/mailRegles";
import { ouvrirFiltre } from "./gestes";
import { chargerDossiers, chargerListe, cleLieu, compteDe, dire, dossierDuRole, EtatMail, phraseErreur, lireErreur } from "./magasin";
import { appliquer, garderRegle, nouvelleRegle, oublierRegle, useRegles } from "./regles";

const titreDossier = (e: EtatMail, r: Regle) => e.dossiers[r.compte]?.find((d) => d.nom === r.vers)?.titre;
/** Ce que fait le filtre : « ranger dans « EILE », marquer comme lu ». */
const phraseSuite = (e: EtatMail, r: Regle) => {
  const l = [r.vers && `ranger dans « ${titreDossier(e, r) ?? "un dossier introuvable"} »`, r.lu && "marquer comme lu", r.suivi && "suivre"].filter(Boolean) as string[];
  return l.length > 1 ? `${l.slice(0, -1).join(", ")} et ${l[l.length - 1]}` : (l[0] ?? "");
};

export function FenetreFiltres({ e, ouvert, compte }: { e: EtatMail; ouvert: Regle | "tous"; compte: string }) {
  return ouvert === "tous" ? <Liste e={e} compte={compte} /> : <Reglage key={ouvert.id} e={e} depart={ouvert} />;
}

function Liste({ e, compte }: { e: EtatMail; compte: string }) {
  const regles = useRegles();
  const plusieurs = (e.comptes?.length ?? 0) > 1;
  return (
    <Fenetre titre="Filtres" onFermer={() => ouvrirFiltre(null)}>
      {regles.length ? (
        <>
          <p className="texte-discret">Ils trient les messages qui arrivent, tant que ce logiciel est ouvert ; les autres le sont à son prochain lancement. Le premier qui convient l'emporte.</p>
          <ul className="mail-regles">
            {regles.map((r) => {
              const perdu = Boolean(r.vers && e.dossiers[r.compte] && !titreDossier(e, r));
              return (
                <li key={r.id} className={r.active ? "" : "mail-regle--coupee"}>
                  <input type="checkbox" checked={r.active} aria-label={`${phraseRegle(r)} : actif`} title={r.active ? "Mettre en pause" : "Reprendre"} onChange={() => garderRegle({ ...r, active: !r.active })} />
                  <button type="button" onClick={() => ouvrirFiltre(r)} title="Modifier ce filtre">
                    <strong>{phraseRegle(r)}</strong>
                    <span className={perdu ? "fr-error-text" : ""}>{phraseSuite(e, r)}{plusieurs && ` · ${compteDe(r.compte)?.nom ?? "boîte retirée"}`}</span>
                  </button>
                  <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline fr-icon-delete-line" title="Supprimer ce filtre" onClick={() => oublierRegle(r.id)}>Supprimer ce filtre</button>
                </li>
              );
            })}
          </ul>
        </>
      ) : (
        <div className="mail-vide">
          <Galet icone="fr-icon-filter-line" teinte="blue-ecume" taille={4} />
          <p><strong>Vos messages se rangent seuls</strong></p>
          <p className="texte-discret">Une balise, un expéditeur, un mot de l'objet : le message va dans son dossier dès qu'il arrive.</p>
        </div>
      )}
      <div className="fenetre__actions">
        <button type="button" className="fr-btn fr-btn--icon-left fr-icon-add-line" onClick={() => ouvrirFiltre(nouvelleRegle(compte))}>Nouveau filtre</button>
      </div>
    </Fenetre>
  );
}

function Reglage({ e, depart }: { e: EtatMail; depart: Regle }) {
  const regles = useRegles();
  const connue = regles.some((r) => r.id === depart.id);
  const [r, setR] = useState(depart);
  const [aussi, setAussi] = useState(true);
  const [occupe, setOccupe] = useState(false);
  const maj = (p: Partial<Regle>) => setR({ ...r, ...p });
  const condition = (i: number, p: Partial<Regle["si"][number]>) => maj({ si: r.si.map((c, j) => (j === i ? { ...c, ...p } : c)) });
  const reception = dossierDuRole(r.compte, "reception");
  const lieu = reception && { compte: r.compte, dossier: reception.nom };
  const liste = lieu && e.listes[cleLieu(lieu)];
  // Les messages de la réception, pour montrer ce que le filtre aurait trié.
  useEffect(() => {
    void chargerDossiers(r.compte).then(() => {
      const d = dossierDuRole(r.compte, "reception");
      if (d) return chargerListe({ compte: r.compte, dossier: d.nom }).then(() => undefined);
    }).catch(() => undefined);
  }, [r.compte]);
  const trouves = useMemo(() => (r.si.some((c) => c.texte.trim().length > 1) ? (liste?.messages ?? []).filter((m) => correspond({ si: r.si.filter((c) => c.texte.trim()) }, m)) : []), [liste?.messages, r.si]);
  const dossiers = (e.dossiers[r.compte] ?? []).filter((d) => d.ouvrable && !["reception", "brouillons", "envoyes"].includes(d.role));
  const propre: Regle = { ...r, si: r.si.filter((c) => c.texte.trim()).map((c) => ({ ...c, texte: c.texte.trim() })) };
  const pret = complete(propre);
  const valider = async (ev: FormEvent) => {
    ev.preventDefault();
    if (!pret || occupe) return;
    setOccupe(true);
    garderRegle({ ...propre, active: true });
    try {
      const n = aussi && trouves.length && lieu && liste ? await appliquer(lieu, liste.generation, trouves, [{ ...propre, active: true }]) : 0;
      if (!n) dire(connue ? "Filtre modifié" : "Filtre créé : il s'appliquera aux prochains messages");
    } catch (x) {
      dire(`Le filtre est enregistré, mais les messages déjà reçus n'ont pas pu être triés. ${phraseErreur(lireErreur(x))}`, { erreur: true });
    }
    ouvrirFiltre(null);
  };
  return (
    <Fenetre titre={connue ? "Modifier le filtre" : "Nouveau filtre"} onFermer={() => ouvrirFiltre(null)}>
      <form className="mail-filtre" onSubmit={(ev) => void valider(ev)}>
        {(e.comptes?.length ?? 0) > 1 && (
          <div className="mail-filtre__ligne">
            <label htmlFor="filtre-boite">Dans la boîte</label>
            <select id="filtre-boite" className="fr-select" value={r.compte} onChange={(x) => maj({ compte: x.target.value, vers: "" })}>
              {e.comptes!.map((c) => <option key={c.id} value={c.id}>{c.nom}</option>)}
            </select>
          </div>
        )}
        <fieldset>
          <legend>Si</legend>
          {r.si.map((c, i) => (
            <div key={i} className="mail-filtre__si">
              <select className="fr-select" aria-label="Où chercher" value={c.champ} onChange={(x) => condition(i, { champ: x.target.value as ChampRegle })}>
                {(Object.keys(CHAMPS) as ChampRegle[]).map((k) => <option key={k} value={k}>{CHAMPS[k]}</option>)}
              </select>
              <span>contient</span>
              <input className="fr-input" aria-label="Texte cherché" autoFocus={i === r.si.length - 1 && !c.texte} spellCheck={false} placeholder={c.champ === "objet" ? "[EILE]" : "nom ou adresse"} value={c.texte} onChange={(x) => condition(i, { texte: x.target.value })} />
              {r.si.length > 1 && <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline fr-icon-close-line" title="Retirer cette condition" onClick={() => maj({ si: r.si.filter((_, j) => j !== i) })}>Retirer cette condition</button>}
            </div>
          ))}
          <button type="button" className="fr-link fr-text--sm" onClick={() => maj({ si: [...r.si, { champ: r.si.some((c) => c.champ === "objet") ? "de" : "objet", texte: "" }] })}>Et aussi…</button>
        </fieldset>
        <fieldset>
          <legend>Alors</legend>
          <div className="mail-filtre__ligne">
            <label htmlFor="filtre-vers">Ranger dans</label>
            <select id="filtre-vers" className="fr-select" value={dossiers.some((d) => d.nom === r.vers) ? r.vers : ""} onChange={(x) => maj({ vers: x.target.value })}>
              <option value="">la réception (ne pas déplacer)</option>
              {dossiers.map((d: DossierMail) => <option key={d.nom} value={d.nom}>{"\u2003".repeat(d.niveau)}{d.titre}</option>)}
            </select>
          </div>
          <label className="mail-filtre__case"><input type="checkbox" checked={r.lu} onChange={(x) => maj({ lu: x.target.checked })} /> Marquer comme lu</label>
          <label className="mail-filtre__case"><input type="checkbox" checked={r.suivi} onChange={(x) => maj({ suivi: x.target.checked })} /> Suivre, avec l'étoile</label>
        </fieldset>
        <section className="mail-filtre__apercu" aria-live="polite">
          {trouves.length ? (
            <>
              <label className="mail-filtre__case"><input type="checkbox" checked={aussi} onChange={(x) => setAussi(x.target.checked)} /> <strong>{trouves.length > 1 ? `Trier aussi les ${trouves.length} messages déjà reçus` : "Trier aussi le message déjà reçu"}</strong></label>
              <ul>{trouves.slice(0, 3).map((m) => <li key={m.uid}><span>{nomDe(m.de)}</span> {m.objet || "(sans objet)"}</li>)}</ul>
              {(trouves.length > 3 || (liste && !liste.fin)) && <p className="texte-discret">{[trouves.length > 3 && `et ${trouves.length - 3} autre${trouves.length > 4 ? "s" : ""}`, liste && !liste.fin && `j'ai regardé les ${liste.messages.length} derniers messages de la réception`].filter(Boolean).join(" ; ").replace(/^./, (x) => x.toUpperCase())}</p>}
            </>
          ) : (
            <p className="texte-discret">{r.si.some((c) => c.texte.trim().length > 1) ? (liste?.charge && !liste.messages.length ? "Lecture de la réception…" : "Aucun message de la réception ne convient pour l'instant.") : "Les messages déjà reçus qui conviennent s'afficheront ici."}</p>
          )}
        </section>
        <div className="fenetre__actions">
          <button type="button" className="fr-btn fr-btn--secondary" onClick={() => ouvrirFiltre(regles.length ? "tous" : null)}>{regles.length ? "Tous les filtres" : "Annuler"}</button>
          <button type="submit" className="fr-btn" disabled={!pret || occupe}>{occupe ? "Tri en cours…" : "Enregistrer"}</button>
        </div>
      </form>
    </Fenetre>
  );
}
