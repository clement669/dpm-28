/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §FICHIER-OUVERT — Lot 10 (0.107.0) : un fichier ouvert depuis l'Explorateur, quand l'agent a choisi
 * Pilotage DPM pour ce genre de fichier (§POSTE-PAR-DEFAUT).
 *
 * - Un PDF s'affiche dans la visionneuse de Windows (celle d'Edge, intégrée au logiciel) : recherche,
 *   impression, miniatures, surlignage, formulaires à remplir, comme d'habitude. Au-dessus, ce que seul
 *   l'outil sait faire : le joindre à un dossier, l'améliorer ou le modifier dans la boîte à outils.
 * - Un courriel (.eml) se lit, se joint à un dossier (§COURRIEL-DEPOSE) ou reçoit une réponse.
 * - Un rendez-vous (.ics) s'inscrit au calendrier de la division.
 * Toujours : « Ouvrir avec une autre application » et « Afficher dans l'Explorateur ».
 */
import { useEffect, useMemo, useState } from "react";
import { ouvrirBoite } from "../components/BoiteAOutils";
import { FenetreCourriel } from "../components/CourrielDepose";
import { FenetreEvenement } from "../components/FenetreEvenement";
import { useMagasin } from "../donnees/magasin";
import type { Dossier } from "../donnees/modele";
import { outilsPourFichiers } from "../lib/boiteOutils";
import { CourrielLu, htmlEnTexte, lireCourriel, nomExpediteur, pieceAccessoire } from "../lib/courrielLu";
import { tailleLisible } from "../lib/documents";
import { lireInvitation, RendezVous, uneHeureApres } from "../lib/mailContexte";
import { ouvertConnu } from "../poste/ouverture";
import { ouvertAvec, ouvertDossier, ouvertLire } from "../poste/pont";
import { ChoixDossier } from "../poste/mail/VoletContexte";
import { joindreFichier } from "../technique/joindre";

const TYPES = { pdf: "application/pdf", eml: "message/rfc822", ics: "text/calendar" } as const;
const ICONES = { pdf: "fr-icon-file-pdf-line", eml: "fr-icon-mail-line", ics: "fr-icon-calendar-event-line" } as const;
const GENRES = { pdf: "Document PDF", eml: "Courriel", ics: "Rendez-vous" } as const;

export function FichierOuvert({ jeton }: { jeton: string }) {
  const connu = ouvertConnu(jeton);
  const [fichier, setFichier] = useState<File | null>(null);
  const [erreur, setErreur] = useState("");
  const [statut, setStatut] = useState("");
  const [joindre, setJoindre] = useState(false);
  const [depot, setDepot] = useState<Dossier | null>(null);
  const m = useMagasin();
  const genre = (connu?.genre ?? "pdf") as keyof typeof TYPES;

  useEffect(() => {
    let vivant = true;
    setFichier(null);
    setErreur("");
    ouvertLire(jeton).then(
      (o) => vivant && setFichier(new File([o as BlobPart], connu?.nom || `fichier.${genre}`, { type: TYPES[genre] })),
      (e) => vivant && setErreur(String(e instanceof Error ? e.message : e)),
    );
    return () => {
      vivant = false;
    };
  }, [jeton]); // eslint-disable-line react-hooks/exhaustive-deps

  const outils = useMemo(() => (fichier && genre === "pdf" ? outilsPourFichiers([fichier]) : []), [fichier, genre]);
  const agir = (f: () => Promise<void>) => void f().catch((e) => setStatut(String(e instanceof Error ? e.message : e)));
  const joindreA = async (d: Dossier) => {
    if (!fichier) return;
    setJoindre(false);
    if (genre === "eml") return setDepot(d);
    setStatut(`Envoi vers « ${d.titre} »…`);
    try {
      await joindreFichier(m, d, fichier);
      setStatut(`Joint au dossier « ${d.titre} ».`);
    } catch (e) {
      setStatut(`Le fichier n'a pas pu être joint : ${e instanceof Error ? e.message : String(e)}`);
    }
  };

  if (!connu)
    return (
      <div className="fr-container fr-py-4w">
        <p>Ce fichier n'est plus disponible ici. Rouvrez-le depuis l'Explorateur.</p>
      </div>
    );
  return (
    <div className={`ouvert ouvert--${genre}`}>
      <header className="ouvert-entete">
        <span className={`ouvert-entete__icone ${ICONES[genre]}`} aria-hidden="true" />
        <div className="ouvert-entete__nom">
          <h1 className="fr-h6 fr-mb-0">{connu.nom}</h1>
          <p className="fr-text--xs fr-mb-0 texte-discret">
            {GENRES[genre]} · {tailleLisible(connu.taille)}
          </p>
        </div>
        <div className="ouvert-entete__actions">
          {genre !== "ics" && (
            <button type="button" className="fr-btn fr-btn--sm fr-btn--icon-left fr-icon-folder-2-line" disabled={!fichier} onClick={() => setJoindre(true)}>
              Joindre à un dossier
            </button>
          )}
          {outils.length > 0 && (
            <button type="button" className="fr-btn fr-btn--sm fr-btn--secondary fr-btn--icon-left fr-icon-tools-line" title={outils.slice(0, 3).map((o) => o.titre).join(", ")} onClick={() => fichier && ouvrirBoite({ fichiers: [fichier] })}>
              Améliorer ou modifier
            </button>
          )}
          <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary fr-btn--icon-left fr-icon-external-link-line" onClick={() => agir(() => ouvertAvec(jeton))}>
            Ouvrir avec…
          </button>
          <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline fr-btn--icon-left fr-icon-folder-2-line" onClick={() => agir(() => ouvertDossier(jeton))}>
            Afficher dans l'Explorateur
          </button>
        </div>
      </header>
      {statut && (
        <p className="fr-text--sm ouvert-statut" role="status">
          {statut}
        </p>
      )}
      {erreur ? (
        <div className="fr-alert fr-alert--error fr-alert--sm fr-m-2w">
          <p>{erreur}</p>
        </div>
      ) : !fichier ? (
        <p className="fr-p-2w texte-discret">Ouverture…</p>
      ) : genre === "pdf" ? (
        <VuePdf fichier={fichier} />
      ) : genre === "eml" ? (
        <VueCourriel fichier={fichier} />
      ) : (
        <VueRendezVous fichier={fichier} />
      )}
      {joindre && <ChoixDossier titre={genre === "eml" ? "Joindre le courriel à quel dossier ?" : "Joindre à quel dossier ?"} onFermer={() => setJoindre(false)} onChoisir={(d) => void joindreA(d)} />}
      {depot && fichier && (
        <FenetreCourriel
          fichier={fichier}
          dossier={depot}
          onFermer={() => setDepot(null)}
          onDeposer={async (fichiers) => {
            for (const f of fichiers) await joindreFichier(m, depot, f);
            setStatut(`Courriel joint au dossier « ${depot.titre} ».`);
          }}
        />
      )}
    </div>
  );
}

/** Le PDF dans la visionneuse intégrée (celle d'Edge dans le logiciel) ; un aperçu simple en secours. */
function VuePdf({ fichier }: { fichier: File }) {
  const url = useMemo(() => URL.createObjectURL(fichier), [fichier]);
  useEffect(() => () => URL.revokeObjectURL(url), [url]);
  return <iframe className="ouvert-pdf" src={url} title={`Document : ${fichier.name}`} />;
}

function VueCourriel({ fichier }: { fichier: File }) {
  const [c, setC] = useState<CourrielLu | null>(null);
  const [erreur, setErreur] = useState("");
  useEffect(() => {
    fichier.arrayBuffer().then(
      (b) => setC(lireCourriel(new Uint8Array(b))),
      () => setErreur("Ce courriel n'a pas pu être lu."),
    );
  }, [fichier]);
  if (erreur) return <p className="fr-p-2w">{erreur}</p>;
  if (!c) return null;
  const pieces = c.pieces.filter((p) => !pieceAccessoire(p));
  const texte = c.texte || htmlEnTexte(c.html);
  const repondre = async () => {
    const adresse = /<([^>]+)>/.exec(c.de)?.[1] ?? c.de.trim();
    location.hash = "#/boite-mail";
    const { ecrire } = await import("../poste/mail/redactions");
    window.setTimeout(() => ecrire({ a: [{ nom: nomExpediteur(c.de), adresse }], objet: /^re\s*:/i.test(c.objet) ? c.objet : `RE: ${c.objet}` }), 300);
  };
  return (
    <article className="ouvert-courriel">
      <h2 className="fr-h4 fr-mb-1w">{c.objet || "(sans objet)"}</h2>
      <dl className="ouvert-courriel__entete">
        <dt>De</dt>
        <dd>{c.de}</dd>
        {c.a && (
          <>
            <dt>À</dt>
            <dd>{c.a}</dd>
          </>
        )}
        {c.date && (
          <>
            <dt>Date</dt>
            <dd>{c.date.toLocaleString("fr-FR", { dateStyle: "full", timeStyle: "short" })}</dd>
          </>
        )}
      </dl>
      {pieces.length > 0 && (
        <p className="fr-text--sm">
          <span className="fr-icon-attachment-line fr-icon--sm" aria-hidden="true" /> {pieces.length} pièce{pieces.length > 1 ? "s" : ""} jointe{pieces.length > 1 ? "s" : ""} : {pieces.map((p) => p.nom).join(", ")}
        </p>
      )}
      <div className="ouvert-courriel__texte">{texte}</div>
      <button type="button" className="fr-btn fr-btn--sm fr-btn--secondary fr-btn--icon-left fr-icon-reply-line fr-mt-2w" onClick={() => void repondre()}>
        Répondre depuis la boîte mail
      </button>
    </article>
  );
}

function VueRendezVous({ fichier }: { fichier: File }) {
  const m = useMagasin();
  const [r, setR] = useState<RendezVous | null | undefined>(undefined);
  const [planifier, setPlanifier] = useState(false);
  const [fait, setFait] = useState("");
  useEffect(() => {
    void fichier.text().then((t) => setR(lireInvitation(t)));
  }, [fichier]);
  if (r === undefined) return null;
  if (!r) return <p className="fr-p-2w">Ce fichier ne contient pas de rendez-vous lisible.</p>;
  const long = new Date(`${r.jour}T12:00:00`).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  const jour = long.charAt(0).toUpperCase() + long.slice(1);
  return (
    <article className="ouvert-rdv">
      <p className="ouvert-rdv__quand">
        <span className="fr-icon-calendar-2-line" aria-hidden="true" /> {jour}
        {r.debut && ` · ${r.debut.replace(":", " h ")}${r.fin ? ` à ${r.fin.replace(":", " h ")}` : ""}`}
      </p>
      <h2 className="fr-h3">{r.titre || "Rendez-vous"}</h2>
      {r.lieu && (
        <p>
          <span className="fr-icon-map-pin-2-line fr-icon--sm" aria-hidden="true" /> {r.lieu}
        </p>
      )}
      {r.visio && (
        <p>
          <a className="fr-link fr-icon-video-chat-line fr-link--icon-left" href={r.visio} target="_blank" rel="noreferrer">
            Lien de la visioconférence
          </a>
        </p>
      )}
      {fait ? (
        <p className="fr-badge fr-badge--success">{fait}</p>
      ) : (
        <button type="button" className="fr-btn fr-btn--icon-left fr-icon-calendar-event-line" onClick={() => setPlanifier(true)}>
          Ajouter au calendrier de la division
        </button>
      )}
      {planifier && (
        <FenetreEvenement
          propose={{ titre: r.titre, jour: r.jour, ...(r.debut ? { debut: r.debut, fin: r.fin || uneHeureApres(r.debut) } : {}), lieu: r.lieu, visio: r.visio, participants: m.moi ? [m.moi.id] : [], description: r.extrait ? r.extrait.slice(0, 1000) : "" }}
          onEnregistre={() => setFait("Inscrit au calendrier")}
          onFermer={() => setPlanifier(false)}
        />
      )}
    </article>
  );
}
