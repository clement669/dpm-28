/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §REGISTRE-PAGE — Le registre du courrier départ : la liste, le détail d'un courrier, les signataires.
 *
 * En haut, ce qui attend : les parapheurs au visa, au cabinet, revenus signés. Un clic sur l'une
 * de ces cases filtre la liste. Chaque ligne fait avancer son courrier d'un bouton ; le détail
 * s'ouvre dans un panneau, avec le circuit, le papillon à imprimer et la version signée.
 */
import { useMemo, useRef, useState } from "react";
import { BoutonAide } from "../components/Aide";
import { Fenetre } from "../components/Fenetre";
import { PanneauLateral } from "../components/PanneauLateral";
import { BadgeEtat, BoutonCopier, CircuitRegistre, FenetreEnregistrer, useActionsRegistre, useRegistre } from "../components/Registre";
import { useMagasin } from "../donnees/magasin";
import { transport } from "../donnees/transport";
import { estAdministrateur, nomAgent, trouverAgent } from "../lib/agents";
import { horodatage } from "../lib/dates";
import {
  ACTIONS,
  CLE_SIGNATAIRES,
  correspond,
  DESCRIPTIONS,
  ecrireSignataires,
  EntreeRegistre,
  EtatRegistre,
  etapeSuivante,
  Signataire,
} from "../lib/registre";
import { lienVers } from "../navigation";

type Filtre = "tous" | "visa" | "cabinet" | "signes" | "preparation";

const FILTRES: { id: Filtre; titre: string; etats: EtatRegistre[]; icone: string }[] = [
  { id: "preparation", titre: "En préparation", etats: ["En préparation"], icone: "fr-icon-edit-line" },
  { id: "visa", titre: "Au visa du chef", etats: ["Au visa"], icone: "fr-icon-ball-pen-line" },
  { id: "cabinet", titre: "Au cabinet", etats: ["Au cabinet"], icone: "fr-icon-government-line" },
  { id: "signes", titre: "Signés, à envoyer", etats: ["Signé"], icone: "fr-icon-send-plane-line" },
];

export function Registre({ id }: { id?: number }) {
  const m = useMagasin();
  const { numero, signataire } = useRegistre();
  const { avancer } = useActionsRegistre();
  const [filtre, setFiltre] = useState<Filtre>("tous");
  const [requete, setRequete] = useState("");
  const annees = useMemo(() => [...new Set([new Date().getFullYear(), ...m.registre.map((e) => e.annee)])].sort((a, b) => b - a), [m.registre]);
  const [annee, setAnnee] = useState(annees[0]);
  const [miens, setMiens] = useState(false);
  const [nouveau, setNouveau] = useState(false);
  const [ouvert, setOuvert] = useState<number | null>(id ?? null);
  const [signataires, setSignataires] = useState(false);
  const moi = m.moiReel?.email ?? "";

  const compter = (f: (typeof FILTRES)[number]) => m.registre.filter((e) => f.etats.includes(e.etat)).length;
  const liste = useMemo(() => {
    const f = FILTRES.find((x) => x.id === filtre);
    return m.registre
      .filter((e) => (f ? f.etats.includes(e.etat) : e.annee === annee))
      .filter((e) => !miens || e.redacteur.toLowerCase() === moi.toLowerCase())
      .filter((e) => correspond(e, numero(e), requete))
      .sort((a, b) => b.id - a.id);
  }, [m.registre, filtre, annee, miens, requete, moi, numero]);
  const detail = ouvert !== null ? m.registre.find((e) => e.id === ouvert) : undefined;
  const qui = (email: string) => nomAgent(trouverAgent(m.agents, email)) || email;

  return (
    <>
      <div className="titre-avec-actions">
        <h1 className="titre-page fr-mb-1w">Registre du courrier départ <BoutonAide cible="registre" /></h1>
        <button type="button" className="fr-btn fr-icon-add-line fr-btn--icon-left" onClick={() => setNouveau(true)}>Enregistrer un courrier</button>
      </div>
      <p className="texte-intro texte-discret">
        Un numéro par courrier, et son parcours jusqu'à l'envoi : visa du chef, signature au cabinet, retour signé. Les courriers préparés dans <a href="#/courriers">Courriers</a> s'y enregistrent d'un clic.
      </p>

      <div className="registre-attente" role="group" aria-label="Ce qui attend">
        {FILTRES.map((f) => {
          const n = compter(f);
          return (
            <button key={f.id} type="button" className={`registre-attente__case ${filtre === f.id ? "registre-attente__case--choisie" : ""}`} aria-pressed={filtre === f.id} onClick={() => setFiltre(filtre === f.id ? "tous" : f.id)}>
              <span className={`${f.icone} registre-attente__icone`} aria-hidden="true" />
              <span className="registre-attente__nombre">{n}</span>
              <span className="registre-attente__titre">{f.titre}</span>
            </button>
          );
        })}
      </div>

      <div className="registre-outils">
        <div className="fr-search-bar" role="search">
          <label className="fr-label" htmlFor="registre-recherche">Rechercher</label>
          <input id="registre-recherche" className="fr-input" type="search" placeholder="Numéro, objet, destinataire…" value={requete} onChange={(e) => setRequete(e.target.value)} />
        </div>
        {filtre === "tous" && (
          <div className="fr-select-group">
            <label className="fr-label fr-sr-only" htmlFor="registre-annee">Année</label>
            <select id="registre-annee" className="fr-select" value={annee} onChange={(e) => setAnnee(Number(e.target.value))}>
              {annees.map((a) => <option key={a} value={a}>{a}</option>)}
            </select>
          </div>
        )}
        <div className="fr-checkbox-group fr-checkbox-group--sm">
          <input type="checkbox" id="registre-miens" checked={miens} onChange={(e) => setMiens(e.target.checked)} />
          <label className="fr-label" htmlFor="registre-miens">Mes courriers</label>
        </div>
      </div>

      {liste.length === 0 ? (
        <div className="etat-vide etat-vide--grand">
          <span className="fr-icon-mail-line etat-vide__icone" aria-hidden="true" />
          <p>{requete || filtre !== "tous" || miens ? "Aucun courrier ne correspond." : "Aucun courrier enregistré cette année pour l'instant."}</p>
        </div>
      ) : (
        <div className="fr-table fr-table--no-caption registre-table">
          <div className="fr-table__wrapper">
            <div className="fr-table__container">
              <div className="fr-table__content">
                <table>
                  <caption>Courriers du registre</caption>
                  <thead>
                    <tr>
                      <th scope="col">Numéro</th>
                      <th scope="col">Objet</th>
                      <th scope="col">Destinataires</th>
                      <th scope="col">Signataire</th>
                      <th scope="col">État</th>
                      <th scope="col"><span className="fr-sr-only">Action</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    {liste.map((e) => {
                      const suivante = etapeSuivante(e);
                      const dossier = e.dossier ? m.dossiers.find((d) => d.id === e.dossier) : undefined;
                      return (
                        <tr key={e.id}>
                          <td>
                            <button type="button" className="registre-numero" onClick={() => setOuvert(e.id)} title="Ouvrir le détail">{numero(e)}</button>
                            <span className="registre-date">{horodatage(e.le)}</span>
                          </td>
                          <td>
                            <span className="registre-objet">{e.objet}</span>
                            <span className="registre-sous">{e.nature}{dossier && <> · <a href={lienVers({ page: "dossier", id: dossier.id })}>{dossier.titre}</a></>}</span>
                          </td>
                          <td className="registre-dest">{e.destinataires || <span className="texte-discret">—</span>}</td>
                          <td>{signataire(e.signataire)?.libelle ?? <span className="texte-discret">—</span>}</td>
                          <td><BadgeEtat etat={e.etat} /></td>
                          <td className="registre-action">
                            {suivante && (
                              <button type="button" className="fr-btn fr-btn--sm fr-btn--secondary" onClick={() => void avancer(e, suivante)} title={DESCRIPTIONS[suivante]}>
                                {ACTIONS[suivante]}
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      <p className="fr-mt-3w">
        <button type="button" className="fr-link fr-icon-ball-pen-line fr-link--icon-left" onClick={() => setSignataires(true)}>Les signataires et leurs blocs de signature</button>
      </p>

      {nouveau && (
        <FenetreEnregistrer
          onFermer={() => setNouveau(false)}
          onEnregistre={(nid) => {
            setNouveau(false);
            setOuvert(nid);
          }}
        />
      )}
      {detail && <DetailCourrier e={detail} qui={qui} onFermer={() => setOuvert(null)} />}
      {signataires && <FenetreSignataires onFermer={() => setSignataires(false)} />}
    </>
  );
}

function DetailCourrier({ e, qui, onFermer }: { e: EntreeRegistre; qui: (email: string) => string; onFermer: () => void }) {
  const m = useMagasin();
  const { numero, signataire } = useRegistre();
  const { avancer, joindre } = useActionsRegistre();
  const [annuler, setAnnuler] = useState(false);
  const [envoi, setEnvoi] = useState("");
  const fichier = useRef<HTMLInputElement>(null);
  const suivante = etapeSuivante(e);
  const dossier = e.dossier ? m.dossiers.find((d) => d.id === e.dossier) : undefined;
  const n = numero(e);
  return (
    <PanneauLateral titre={n} sousTitre={e.objet} onFermer={onFermer}>
      <p className="fr-mb-1w"><BadgeEtat etat={e.etat} /> <span className="fr-text--sm texte-discret">{DESCRIPTIONS[e.etat]}</span></p>
      <p className="fr-mb-2w"><BoutonCopier texte={n} libelle="Copier le numéro" /></p>
      {e.etat !== "Annulé" && <CircuitRegistre e={e} />}
      {suivante && (
        <p className="fr-mt-2w">
          <button type="button" className="fr-btn" onClick={() => void avancer(e, suivante)}>{ACTIONS[suivante]}</button>
        </p>
      )}
      <dl className="registre-fiche">
        <dt>Nature</dt>
        <dd>{e.nature}</dd>
        <dt>Destinataires</dt>
        <dd>{e.destinataires || "—"}{e.nbDestinataires > 1 ? ` (${e.nbDestinataires})` : ""}</dd>
        <dt>Signataire</dt>
        <dd>{signataire(e.signataire)?.libelle ?? "—"}</dd>
        <dt>Rédigé par</dt>
        <dd>{qui(e.redacteur)}, le {horodatage(e.le)}</dd>
        {dossier && (
          <>
            <dt>Dossier</dt>
            <dd><a href={lienVers({ page: "dossier", id: dossier.id })}>{dossier.titre}</a></dd>
          </>
        )}
        {e.note && (
          <>
            <dt>Note</dt>
            <dd>{e.note}</dd>
          </>
        )}
        <dt>Version signée</dt>
        <dd>
          {e.fichier ? (
            <button type="button" className="fr-link fr-icon-file-pdf-line fr-link--icon-left" onClick={() => void transport.lireFichier(e.fichier).then((b) => window.open(URL.createObjectURL(b), "_blank"))}>Ouvrir le document</button>
          ) : (
            <span className="texte-discret">Pas encore jointe</span>
          )}
        </dd>
      </dl>
      {e.circuit.length > 0 && (
        <details className="registre-historique">
          <summary className="fr-text--sm">Historique ({e.circuit.length})</summary>
          <ul>
            {e.circuit.map((p, i) => (
              <li key={i}><strong>{p.etat}</strong> — {horodatage(p.le)}{p.par ? `, ${qui(p.par)}` : ""}</li>
            ))}
          </ul>
        </details>
      )}
      <input
        ref={fichier}
        type="file"
        hidden
        accept="application/pdf,image/*,.docx"
        onChange={(x) => {
          const f = x.target.files?.[0];
          if (!f) return;
          setEnvoi("Préparation du document…");
          void joindre(e, f, setEnvoi).then((t) => setEnvoi(t ? `Document joint (${t.charAt(0).toLowerCase()}${t.slice(1)}).` : "Document joint.")).catch((err) => setEnvoi(`Le document n'a pas pu être joint : ${err instanceof Error ? err.message : String(err)}`));
        }}
      />
      <ul className="fr-btns-group fr-btns-group--sm fr-btns-group--icon-left fr-mt-2w">
        {e.nature !== "Courriel" && (
          <li><a className="fr-btn fr-btn--secondary fr-icon-printer-line" href={`#/registre/${e.id}/papillon`}>Imprimer le papillon du parapheur</a></li>
        )}
        <li><button type="button" className="fr-btn fr-btn--secondary fr-icon-attachment-line" onClick={() => fichier.current?.click()}>{e.fichier ? "Remplacer la version signée" : "Joindre la version signée"}</button></li>
        {e.etat !== "Annulé" && e.etat !== "Envoyé" && (
          <li><button type="button" className="fr-btn fr-btn--tertiary-no-outline fr-icon-close-circle-line" onClick={() => setAnnuler(true)}>Annuler ce courrier</button></li>
        )}
      </ul>
      {envoi && <p className="fr-text--sm" role="status">{envoi}</p>}
      {annuler && (
        <Fenetre titre={`Annuler le courrier ${n} ?`} onFermer={() => setAnnuler(false)}>
          <p>Le courrier reste au registre, marqué « Annulé » : son numéro ne sera jamais réattribué. Les situations d'attente du dossier sont levées.</p>
          <ul className="fr-btns-group fr-btns-group--inline fr-btns-group--right">
            <li><button type="button" className="fr-btn fr-btn--secondary" onClick={() => setAnnuler(false)}>Garder le courrier</button></li>
            <li><button type="button" className="fr-btn" onClick={() => void avancer(e, "Annulé").then(() => setAnnuler(false))}>Annuler le courrier</button></li>
          </ul>
        </Fenetre>
      )}
    </PanneauLateral>
  );
}

/** §REGISTRE-SIGNATAIRES-PAGE — La liste des signataires : lue par tous, modifiée par l'administrateur. */
function FenetreSignataires({ onFermer }: { onFermer: () => void }) {
  const m = useMagasin();
  const { signataires } = useRegistre();
  const admin = estAdministrateur(m.moiReel);
  const [liste, setListe] = useState<Signataire[]>(signataires.length ? signataires : admin ? [{ id: "s1", libelle: "", bloc: "" }] : []);
  const changer = (i: number, x: Partial<Signataire>) => setListe(liste.map((s, n) => (n === i ? { ...s, ...x } : s)));
  const enregistrer = () => {
    const propres = liste.filter((s) => s.libelle.trim()).map((s, i) => ({ ...s, id: s.id || `s${Date.now()}${i}` }));
    void m.configurer(CLE_SIGNATAIRES, ecrireSignataires(propres)).then(onFermer);
  };
  return (
    <Fenetre titre="Les signataires" onFermer={onFermer} large>
      <p className="fr-text--sm texte-discret">
        Ceux qui signent habituellement les courriers de la division. Leur bloc de signature s'insère d'un clic dans un courrier (bouton Signataire du ruban) et figure sur le papillon du parapheur.
        {admin ? " Ces noms ne vivent que dans votre document Grist." : " Seul l'administrateur de l'outil les modifie."}
      </p>
      {!admin ? (
        liste.length === 0 ? (
          <p>Aucun signataire n'est encore réglé.</p>
        ) : (
          <ul className="signataires">
            {liste.map((s) => (
              <li key={s.id}><strong>{s.libelle}</strong><pre className="signataires__bloc">{s.bloc}</pre></li>
            ))}
          </ul>
        )
      ) : (
        <>
          {liste.map((s, i) => (
            <fieldset key={i} className="fr-fieldset signataires__saisie">
              <legend className="fr-fieldset__legend fr-text--regular">Signataire {i + 1}</legend>
              <div className="fr-fieldset__element">
                <div className="fr-input-group">
                  <label className="fr-label" htmlFor={`sig-libelle-${i}`}>Libellé court <span className="fr-hint-text">Ce qu'on lit dans les listes : « L'IA-DASEN », « La secrétaire générale »</span></label>
                  <input id={`sig-libelle-${i}`} className="fr-input" value={s.libelle} onChange={(e) => changer(i, { libelle: e.target.value })} />
                </div>
              </div>
              <div className="fr-fieldset__element">
                <div className="fr-input-group">
                  <label className="fr-label" htmlFor={`sig-bloc-${i}`}>Bloc de signature <span className="fr-hint-text">Tel qu'il figure au bas du courrier, une ligne par ligne.</span></label>
                  <textarea id={`sig-bloc-${i}`} className="fr-input" rows={5} value={s.bloc} onChange={(e) => changer(i, { bloc: e.target.value })} />
                </div>
              </div>
              <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline fr-icon-delete-line fr-btn--icon-left" onClick={() => setListe(liste.filter((_, n) => n !== i))}>Retirer</button>
            </fieldset>
          ))}
          <button type="button" className="fr-btn fr-btn--sm fr-btn--secondary fr-icon-add-line fr-btn--icon-left" onClick={() => setListe([...liste, { id: "", libelle: "", bloc: "" }])}>Ajouter un signataire</button>
          <ul className="fr-btns-group fr-btns-group--inline fr-btns-group--right fr-mt-3w">
            <li><button type="button" className="fr-btn fr-btn--secondary" onClick={onFermer}>Annuler</button></li>
            <li><button type="button" className="fr-btn" onClick={enregistrer}>Enregistrer</button></li>
          </ul>
        </>
      )}
    </Fenetre>
  );
}

/**
 * §REGISTRE-PAPILLON — Le papillon du parapheur, à imprimer : ce que le chef vise avant le dépôt
 * au cabinet. Une page A5 (ou le haut d'une A4), lisible d'un coup d'œil.
 */
export function Papillon({ id }: { id: number }) {
  const m = useMagasin();
  const { numero, signataire } = useRegistre();
  const e = m.registre.find((x) => x.id === id);
  if (!e) return <p>Ce courrier n'existe pas (ou plus) dans le registre. <a href="#/registre">Revenir au registre</a></p>;
  const redacteur = trouverAgent(m.agents, e.redacteur);
  const dossier = e.dossier ? m.dossiers.find((d) => d.id === e.dossier) : undefined;
  return (
    <>
      <div className="impression__barre fr-mb-3w">
        <a className="fr-link fr-icon-arrow-left-line fr-link--icon-left" href={`#/registre/${e.id}`}>Revenir au registre</a>
        <button type="button" className="fr-btn fr-icon-printer-line fr-btn--icon-left" onClick={() => window.print()}>Imprimer</button>
      </div>
      <article className="papillon">
        <header className="papillon__tete">
          <p className="papillon__service">DSDEN d'Eure-et-Loir · Division de la prospective et des moyens</p>
          <p className="papillon__numero">{numero(e)}</p>
        </header>
        <h1 className="papillon__objet">{e.objet}</h1>
        <dl className="papillon__infos">
          <dt>Nature</dt>
          <dd>{e.nature}</dd>
          <dt>Destinataires</dt>
          <dd>{e.destinataires || "—"}{e.nbDestinataires > 1 ? ` (${e.nbDestinataires})` : ""}</dd>
          <dt>Rédacteur</dt>
          <dd>{nomAgent(redacteur) || e.redacteur}{redacteur?.poste ? ` · poste ${redacteur.poste}` : ""}</dd>
          <dt>Préparé le</dt>
          <dd>{horodatage(e.le)}</dd>
          {dossier && (
            <>
              <dt>Dossier</dt>
              <dd>{dossier.titre}</dd>
            </>
          )}
          <dt>Signataire</dt>
          <dd>{signataire(e.signataire)?.libelle ?? "—"}</dd>
          {e.note && (
            <>
              <dt>Note</dt>
              <dd>{e.note}</dd>
            </>
          )}
        </dl>
        <div className="papillon__cases">
          <div className="papillon__case">
            <p className="papillon__case-titre">Visa du chef de division</p>
            <p className="papillon__case-ligne">Date :</p>
          </div>
          <div className="papillon__case">
            <p className="papillon__case-titre">Observations</p>
          </div>
        </div>
      </article>
    </>
  );
}
