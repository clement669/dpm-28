/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §ARRETE-FENETRE — Version 0.92.0 : la fenêtre « Arrêté et courriers aux maires ».
 *
 * On choisit la rentrée et la phase ; l'outil montre l'arrêté tel qu'il sortira (les sept parties,
 * triées), dit ce qui manque (mesures pas encore votées, décharges de direction que les ouvertures
 * et les fermetures appellent, et qu'il ajoute en un geste), puis :
 *  - « Télécharger l'arrêté » donne le classeur Excel à la mise en page de la division (§ARRETE-XLSX) ;
 *  - « Préparer les courriers dans Rédiger » ouvre un document tout prêt, un courrier par commune
 *    (§COURRIERS-MAIRES).
 * Les textes de l'arrêté (les « Vu », la date, le signataire) se règlent une fois dans l'onglet
 * « Textes » et se gardent d'une année sur l'autre (Configuration, clé « Arrete »).
 */
import { useEffect, useMemo, useState } from "react";
import { useMagasin } from "../donnees/magasin";
import { useFichesAnnuaire } from "../ecrans/Annuaire";
import type { Fiche } from "../lib/annuaire";
import { bilanArrete, CLE_ARRETE, dateLongue, LigneArrete, libelleArrete, lireTextes, nomFichierArrete, partiesArrete, sens, TextesArrete, avecAnnee, faitA } from "../lib/arrete";
import { dechargesAAjouter, lignesDeLArrete, versLignesArrete } from "../lib/arreteMesures";
import { classeurArrete, ImageArrete } from "../lib/arreteXlsx";
import { courriersMaires, documentCourriersMaires } from "../lib/courriersMaires";
import { champsMesure, PHASES, PhaseMesure } from "../lib/mesuresDecidees";
import { CLE_PAPIER, lirePapier } from "../lib/papierEnTete";
import { texteDuDocument } from "../lib/procedures";
import { lienVers } from "../navigation";
import { octetsImage } from "../technique/images";
import { telecharger } from "../technique/xlsx";
import { Fenetre } from "./Fenetre";
import { SaisieDate } from "./SaisieDate";
import { useMesuresDecidees } from "./MesuresDecideesCS";

/** Le bloc-marque du papier à en-tête, en PNG ou JPEG (un SVG est dessiné en PNG). */
async function blocMarque(piece: number, largeurPx: number, hauteurPx: number): Promise<ImageArrete | null> {
  const { octets, type } = await octetsImage(piece);
  if (type === "image/png" || type === "image/jpeg") return { octets, type: type === "image/png" ? "png" : "jpeg", largeurPx, hauteurPx };
  const url = URL.createObjectURL(new Blob([octets as BlobPart], { type: type || "image/svg+xml" }));
  try {
    const img = new Image();
    await new Promise<void>((ok, ko) => {
      img.onload = () => ok();
      img.onerror = () => ko(new Error("image illisible"));
      img.src = url;
    });
    const l = 1600;
    const h = Math.round((l * (hauteurPx || img.naturalHeight || 1)) / (largeurPx || img.naturalWidth || 1));
    const c = document.createElement("canvas");
    c.width = l;
    c.height = h;
    c.getContext("2d")!.drawImage(img, 0, 0, l, h);
    const b = await new Promise<Blob | null>((ok) => c.toBlob(ok, "image/png"));
    if (!b) return null;
    return { octets: new Uint8Array(await b.arrayBuffer()), type: "png", largeurPx: l, hauteurPx: h };
  } finally {
    URL.revokeObjectURL(url);
  }
}

type Onglet = "apercu" | "textes" | "courriers";

export function FenetreArrete({ rentree: rentreeDepart, phase: phaseDepart = "ph1", onModifie, onFermer }: {
  rentree?: number;
  phase?: PhaseMesure;
  /** Après l'ajout des décharges : la page qui a ouvert la fenêtre relit ses mesures. */
  onModifie?: () => void;
  onFermer: () => void;
}) {
  const m = useMagasin();
  const { mesures, manquante, charge, recharger } = useMesuresDecidees();
  const toutes = useFichesAnnuaire();
  const fiches = useMemo(() => new Map<string, Fiche>(toutes.filter((f) => f.uai).map((f) => [f.uai.toUpperCase(), f])), [toutes]);
  const rentrees = useMemo(() => [...new Set(mesures.map((x) => x.rentree).filter(Boolean))].sort((a, b) => b - a), [mesures]);
  const [rentreeChoisie, setRentree] = useState<number | null>(rentreeDepart ?? null);
  const rentree = rentreeChoisie ?? rentrees[0] ?? new Date().getFullYear() + 1;
  const [phase, setPhase] = useState<PhaseMesure>(phaseDepart);
  const [onglet, setOnglet] = useState<Onglet>("apercu");
  const [etat, setEtat] = useState("");
  const [occupe, setOccupe] = useState(false);
  const brut = m.configuration[CLE_ARRETE];
  const [textes, setTextes] = useState<TextesArrete>(() => lireTextes(brut, rentree));
  useEffect(() => setTextes((t) => ({ ...t, rentree })), [rentree]);

  const lignes = useMemo(() => lignesDeLArrete(mesures, rentree, phase), [mesures, rentree, phase]);
  const lignesArrete = useMemo(() => versLignesArrete(lignes, fiches), [lignes, fiches]);
  const parties = useMemo(() => partiesArrete(lignesArrete), [lignesArrete]);
  const bilan = bilanArrete(lignesArrete);
  const nonVotees = lignes.filter((l) => l.mesure.statut === "proposee").length;
  const decharges = useMemo(() => dechargesAAjouter(lignes, mesures, phase), [lignes, mesures, phase]);
  const courriers = useMemo(() => courriersMaires(lignes, fiches, rentree), [lignes, fiches, rentree]);
  const enAttente = useMemo(() => mesures.filter((x) => x.rentree === rentree && x.phase === phase && x.conditionnelle && !x.dejaArretee && (x.statut === "proposee" || x.statut === "votee") && phase !== "rentree").length, [mesures, rentree, phase]);

  const dire = (t: string) => {
    setEtat(t);
    window.setTimeout(() => setEtat(""), 6000);
  };

  const telechargerArrete = async () => {
    setOccupe(true);
    try {
      const papier = lirePapier(m.configuration[CLE_PAPIER]);
      let image: ImageArrete | null = null;
      if (papier.blocMarque) image = await blocMarque(papier.blocMarque.piece, papier.blocMarque.largeurPx, papier.blocMarque.hauteurPx).catch(() => null);
      telecharger(classeurArrete(textes, lignesArrete, image), nomFichierArrete(rentree, PHASES.find((p) => p.id === phase)!.court));
      dire(image || !papier.blocMarque ? "Arrêté enregistré." : "Arrêté enregistré, sans le bloc-marque (image illisible).");
    } catch (x) {
      dire(`L'arrêté n'a pas pu être fait : ${x instanceof Error ? x.message : String(x)}.`);
    } finally {
      setOccupe(false);
    }
  };

  const ajouterDecharges = async () => {
    setOccupe(true);
    try {
      await m.ecrireAvecSignal(decharges.map((d) => ["AddRecord", "MesuresCarteScolaire", null, champsMesure(d, m.session.email, true)]) as never);
      recharger();
      onModifie?.();
      dire(`${decharges.length} décharge${decharges.length > 1 ? "s" : ""} de direction ajoutée${decharges.length > 1 ? "s" : ""}.`);
    } catch (x) {
      dire(`Les décharges n'ont pas pu être ajoutées : ${x instanceof Error ? x.message : String(x)}.`);
    } finally {
      setOccupe(false);
    }
  };

  const ouvrirCourriers = async () => {
    setOccupe(true);
    try {
      const doc = JSON.stringify(documentCourriersMaires(courriers, rentree, nonVotees === 0, m.moiReel ? [m.moiReel.email] : []));
      const quand = Math.floor(Date.now() / 1000);
      const titre = `Courriers aux maires - carte scolaire rentrée ${rentree}`;
      const id = await m.creer(
        "Procedures",
        { Nature: "Document", Titre: titre, Resume: "", Bureau: "Division", Contenu: doc, Initial: doc, Texte: texteDuDocument(doc), Version: 0, Marque: 0, Validations: "[]", CreeLe: quand, ModifieeLe: quand, ModifieePar: m.session.email },
        titre,
      );
      onFermer();
      window.location.hash = lienVers({ page: "documents", id });
    } catch (x) {
      dire(`Le document n'a pas pu être créé : ${x instanceof Error ? x.message : String(x)}.`);
      setOccupe(false);
    }
  };

  const enregistrerTextes = async () => {
    setOccupe(true);
    try {
      const { rentree: _r, ...gardes } = textes;
      await m.configurer(CLE_ARRETE, JSON.stringify(gardes));
      dire("Textes enregistrés pour toute l'équipe.");
    } catch (x) {
      dire(`Les textes n'ont pas pu être enregistrés : ${x instanceof Error ? x.message : String(x)}.`);
    } finally {
      setOccupe(false);
    }
  };
  const textesModifies = JSON.stringify(lireTextes(brut, rentree)) !== JSON.stringify(textes);

  const onglets: [Onglet, string, string][] = [
    ["apercu", "Arrêté", "fr-icon-file-text-line"],
    ["textes", "Textes de l'arrêté", "fr-icon-edit-line"],
    ["courriers", "Courriers aux maires", "fr-icon-mail-line"],
  ];

  return (
    <Fenetre titre="Arrêté et courriers aux maires" onFermer={onFermer} large>
      <div className="arrete__barre">
        <div className="fr-select-group arrete__rentree">
          <label className="fr-label" htmlFor="arrete-rentree">Rentrée</label>
          <select id="arrete-rentree" className="fr-select" value={rentree} onChange={(e) => setRentree(Number(e.target.value))}>
            {[...new Set([rentree, ...rentrees])].sort((a, b) => b - a).map((r) => (
              <option key={r} value={r}>{`${r}-${r + 1}`}</option>
            ))}
          </select>
        </div>
        <div className="segments arrete__phase" role="radiogroup" aria-label="Arrêté de la phase">
          {PHASES.map((p) => (
            <button key={p.id} type="button" role="radio" aria-checked={phase === p.id} className="segments__option" onClick={() => setPhase(p.id)}>
              {p.nom}
            </button>
          ))}
        </div>
        <span className="arrete__etat" aria-live="polite">{etat}</span>
        <button type="button" className="fr-btn fr-btn--icon-left fr-icon-download-line" disabled={occupe || manquante || !lignes.length} onClick={() => void telechargerArrete()}>
          Télécharger l'arrêté
        </button>
      </div>

      {manquante && (
        <div className="fr-alert fr-alert--info fr-alert--sm fr-mb-2w">
          <p>Le document Grist n'a pas encore la table des mesures décidées : un administrateur la crée avec « Mettre à jour le document » (espace technicien).</p>
        </div>
      )}
      {!manquante && charge && !lignes.length && (
        <div className="fr-alert fr-alert--info fr-alert--sm fr-mb-2w">
          <p>Aucune mesure décidée pour la rentrée {rentree} à cette phase. Les mesures se saisissent dans l'onglet « Mesures » de la carte scolaire, ou s'y reprennent d'un scénario.</p>
        </div>
      )}
      {nonVotees > 0 && (
        <div className="fr-alert fr-alert--warning fr-alert--sm fr-mb-2w">
          <p>
            {nonVotees} mesure{nonVotees > 1 ? "s ne sont" : " n'est"} pas encore votée{nonVotees > 1 ? "s" : ""} : l'arrêté qui sort est un projet, pour la séance.
          </p>
        </div>
      )}
      {decharges.length > 0 && (
        <div className="arrete__propositions fr-mb-2w">
          <span className="arrete__propositions-icone fr-icon-lightbulb-line" aria-hidden="true" />
          <div>
            <p className="fr-mb-1v">
              <strong>
                {decharges.length === 1 ? "Une mesure change" : `${decharges.length} mesures changent`} la décharge de direction de l'école.
              </strong>{" "}
              Je propose d'ajouter {decharges.length === 1 ? "la ligne" : "ces lignes"} à l'arrêté :
            </p>
            <ul className="fr-text--sm fr-mb-1w">
              {decharges.map((d) => (
                <li key={`${d.uai}-${d.mesureLiee}`}>
                  {d.libelle} : {d.quantite > 0 ? "+" : "−"}{Math.abs(d.quantite).toLocaleString("fr-FR")} ({d.observation})
                </li>
              ))}
            </ul>
            <button type="button" className="fr-btn fr-btn--sm fr-btn--secondary fr-btn--icon-left fr-icon-add-line" disabled={occupe} onClick={() => void ajouterDecharges()}>
              Ajouter {decharges.length === 1 ? "la décharge" : `les ${decharges.length} décharges`}
            </button>
          </div>
        </div>
      )}
      {enAttente > 0 && (
        <p className="fr-text--sm arrete__note">
          <span className="fr-icon-time-line fr-icon--sm" aria-hidden="true" /> {enAttente} mesure{enAttente > 1 ? "s" : ""} conditionnelle{enAttente > 1 ? "s" : ""} n'entre{enAttente > 1 ? "nt" : ""} à l'arrêté qu'une fois levée{enAttente > 1 ? "s" : ""}, au constat de rentrée.
        </p>
      )}

      <div className="publipostage__onglets" role="tablist" aria-label="Arrêté et courriers">
        {onglets.map(([id, libelle, icone]) => (
          <button key={id} type="button" role="tab" aria-selected={onglet === id} className={`publipostage__onglet ${icone}${onglet === id ? " est-actif" : ""}`} onClick={() => setOnglet(id)}>
            {libelle}
            {id === "courriers" && courriers.communes.length > 0 && <span className="pastille-compte" aria-label={`${courriers.communes.length} communes`}>{courriers.communes.length}</span>}
          </button>
        ))}
      </div>

      <div role="tabpanel" className="publipostage__panneau">
        {onglet === "apercu" && <ApercuArrete textes={textes} parties={parties} bilan={bilan} />}
        {onglet === "textes" && <TextesForm textes={textes} setTextes={setTextes} modifies={textesModifies} occupe={occupe} onEnregistrer={() => void enregistrerTextes()} />}
        {onglet === "courriers" && (
          <div className="arrete__courriers">
            {!courriers.communes.length ? (
              <p>Aucune ouverture ni fermeture de poste dans cet arrêté : pas de courrier aux maires. Les décharges de direction ne leur sont pas écrites.</p>
            ) : (
              <>
                <p>
                  Un courrier par commune ({courriers.communes.length}), au maire, avec les mesures de toutes ses écoles. Le document s'ouvre dans Rédiger : vous relisez le texte une fois pour toutes les lettres, puis « Publiposter » donne l'aperçu lettre par lettre, le Word, les PDF, les courriels et le registre.
                </p>
                <ul className="arrete__communes">
                  {courriers.communes.map((c) => (
                    <li key={c.codeCommune || c.commune}>
                      <strong>{c.commune}</strong>
                      <ul>
                        {c.mesures.map((x) => (
                          <li key={x}>{x}</li>
                        ))}
                      </ul>
                    </li>
                  ))}
                </ul>
                {courriers.introuvables.length > 0 && (
                  <p className="fr-error-text">Absente{courriers.introuvables.length > 1 ? "s" : ""} de l'annuaire, sans courrier : {courriers.introuvables.join(", ")}.</p>
                )}
                <button type="button" className="fr-btn fr-btn--icon-right fr-icon-arrow-right-line" disabled={occupe} onClick={() => void ouvrirCourriers()}>
                  Préparer les courriers dans Rédiger
                </button>
              </>
            )}
          </div>
        )}
      </div>
    </Fenetre>
  );
}

/** L'arrêté à l'écran, comme sur le papier : l'article 1 et son tableau, l'article 2, la signature. */
function ApercuArrete({ textes, parties, bilan }: { textes: TextesArrete; parties: ReturnType<typeof partiesArrete>; bilan: ReturnType<typeof bilanArrete> }) {
  const nf = (n: number) => n.toLocaleString("fr-FR", { maximumFractionDigits: 2 });
  return (
    <div className="fiches-apercu">
      {parties.length > 0 && <p className="fr-text--sm arrete__resume">
        {bilan.postesPlus || bilan.postesMoins ? `${bilan.postesPlus} poste${bilan.postesPlus > 1 ? "s" : ""} ajouté${bilan.postesPlus > 1 ? "s" : ""}, ${bilan.postesMoins} retiré${bilan.postesMoins > 1 ? "s" : ""}` : "Aucun poste ajouté ni retiré"}, {bilan.ecoles} école{bilan.ecoles > 1 ? "s" : ""}. La première page (les « Vu ») est dans le classeur ; ses textes se règlent dans l'onglet « Textes de l'arrêté ».
      </p>}
      <div className="arrete-page">
        <p className="arrete-page__article">ARTICLE 1 :</p>
        <p className="arrete-page__intro">{avecAnnee(textes.article1, textes.rentree)}</p>
        <table className="arrete-page__table">
          <thead>
            <tr>
              <th scope="col">N° UAI</th>
              <th scope="col">Commune - école</th>
              <th scope="col" className="arrete-page__nb">+</th>
              <th scope="col" className="arrete-page__nb">−</th>
              <th scope="col">Observations</th>
            </tr>
          </thead>
          {parties.map((p) => (
            <tbody key={p.id}>
              <tr className="arrete-page__partie">
                <th scope="colgroup" colSpan={2}>{p.titre}</th>
                <td className="arrete-page__nb">+</td>
                <td className="arrete-page__nb">−</td>
                <td />
              </tr>
              {p.lignes.map((l: LigneArrete) => (
                <tr key={`${l.id}-${l.partie}`}>
                  <td className="arrete-page__uai">{l.uai}</td>
                  <td>{l.libelle?.trim() || libelleArrete(l.commune, l.ecole)}</td>
                  <td className="arrete-page__nb">{sens(l) === "plus" ? nf(l.quantite) : ""}</td>
                  <td className="arrete-page__nb">{sens(l) === "moins" ? nf(l.quantite) : ""}</td>
                  <td className="arrete-page__obs">{l.observation}</td>
                </tr>
              ))}
            </tbody>
          ))}
        </table>
        <p className="arrete-page__article">ARTICLE 2 :</p>
        <p>{textes.article2}</p>
        <p className="arrete-page__droite"><strong>{faitA(textes)}</strong></p>
        <p className="arrete-page__droite arrete-page__qualite"><strong>{textes.qualite}</strong></p>
        <p className="arrete-page__droite"><strong>{textes.signataire || "(signataire à indiquer dans « Textes de l'arrêté »)"}</strong></p>
      </div>
    </div>
  );
}

/** Les textes réglables, gardés pour toute l'équipe d'une année sur l'autre. */
function TextesForm({ textes, setTextes, modifies, occupe, onEnregistrer }: { textes: TextesArrete; setTextes: (t: TextesArrete) => void; modifies: boolean; occupe: boolean; onEnregistrer: () => void }) {
  const maj = (x: Partial<TextesArrete>) => setTextes({ ...textes, ...x });
  return (
    <div className="arrete__textes">
      <p className="fr-text--sm">Ces textes sont repris chaque année. Pensez aux dates des avis (CSA-SD, CDEN) et à la date de signature. « {"{rentree}"} » s'écrit {textes.rentree}.</p>
      <div className="fr-input-group">
        <label className="fr-label" htmlFor="arrete-vus">Les « Vu… » <span className="fr-hint-text">Un par paragraphe, séparés par une ligne vide.</span></label>
        <textarea id="arrete-vus" className="fr-input" rows={9} value={textes.vus.join("\n\n")} onChange={(e) => maj({ vus: e.target.value.split(/\n\s*\n/) })} />
      </div>
      <div className="fr-input-group">
        <label className="fr-label" htmlFor="arrete-autorite">L'autorité qui arrête</label>
        <textarea id="arrete-autorite" className="fr-input" rows={2} value={textes.autorite} onChange={(e) => maj({ autorite: e.target.value })} />
      </div>
      <div className="fr-input-group">
        <label className="fr-label" htmlFor="arrete-objet">Sous « ARRÊTE »</label>
        <textarea id="arrete-objet" className="fr-input" rows={2} value={textes.objet} onChange={(e) => maj({ objet: e.target.value })} />
      </div>
      <div className="fr-input-group">
        <label className="fr-label" htmlFor="arrete-a1">Article 1</label>
        <input id="arrete-a1" className="fr-input" value={textes.article1} onChange={(e) => maj({ article1: e.target.value })} />
      </div>
      <div className="fr-input-group">
        <label className="fr-label" htmlFor="arrete-a2">Article 2</label>
        <textarea id="arrete-a2" className="fr-input" rows={3} value={textes.article2} onChange={(e) => maj({ article2: e.target.value })} />
      </div>
      <div className="arrete__ligne">
        <div className="fr-input-group">
          <label className="fr-label" htmlFor="arrete-lieu">Fait à</label>
          <input id="arrete-lieu" className="fr-input" value={textes.lieu} onChange={(e) => maj({ lieu: e.target.value })} />
        </div>
        <div className="fr-input-group">
          <label className="fr-label" htmlFor="arrete-date">
            Le <span className="fr-hint-text">{textes.date ? dateLongue(textes.date) : "Vide : laissé en blanc, à dater à la signature."}</span>
          </label>
          <SaisieDate id="arrete-date" valeur={textes.date} onChange={(v) => maj({ date: v })} />
        </div>
      </div>
      <div className="arrete__ligne">
        <div className="fr-input-group">
          <label className="fr-label" htmlFor="arrete-qualite">Qualité du signataire</label>
          <textarea id="arrete-qualite" className="fr-input" rows={4} value={textes.qualite} onChange={(e) => maj({ qualite: e.target.value })} />
        </div>
        <div className="fr-input-group">
          <label className="fr-label" htmlFor="arrete-signataire">Signataire <span className="fr-hint-text">Prénom NOM</span></label>
          <input id="arrete-signataire" className="fr-input" value={textes.signataire} onChange={(e) => maj({ signataire: e.target.value })} />
          <label className="fr-label fr-mt-2w" htmlFor="arrete-service">En haut à droite de la première page</label>
          <textarea id="arrete-service" className="fr-input" rows={2} value={textes.service} onChange={(e) => maj({ service: e.target.value })} />
        </div>
      </div>
      <button type="button" className="fr-btn fr-btn--secondary fr-btn--icon-left fr-icon-save-line" disabled={occupe || !modifies} onClick={onEnregistrer}>
        {modifies ? "Enregistrer pour l'équipe" : "Textes enregistrés"}
      </button>
    </div>
  );
}
