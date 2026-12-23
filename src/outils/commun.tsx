/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §BOITE-COMMUN — Version 0.22.0 : les pièces communes aux écrans de la boîte à outils.
 *
 * Chaque outil suit le même chemin : déposer un fichier, régler, lancer, télécharger le résultat.
 * Les pièces de ce fichier donnent à tous les outils la même allure et les mêmes réflexes : zone
 * de dépôt, barre d'avancement, message d'erreur clair, résultat avec son poids.
 */
import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { tailleLisible } from "../lib/documents";
import { Genre, genreFichier, outil as trouverOutil, outilsApres } from "../lib/boiteOutils";
import { telecharger } from "../technique/xlsx";

export interface ProprietesOutil {
  /** Les fichiers déposés sur la boîte à outils avant d'ouvrir l'outil. */
  fichiers: File[];
  /**
   * 0.95.0 (§BOITE-RECETTES) : l'outil est une étape d'une recette, ses fichiers en main : il se lance
   * seul, avec ses réglages par défaut, s'il le peut (sinon on règle et on lance comme d'habitude).
   */
  automatique?: boolean;
}

/**
 * §BOITE-ENSUITE — 0.95.0 (souhait de Clément : « jonction des outils ») : le résultat d'un outil passe à un
 * autre sans être téléchargé puis redéposé. La boîte (§BOITE-CONTENU) fournit ce contexte ; hors d'elle
 * (un outil ouvert ailleurs), le résultat se télécharge comme avant.
 */
export interface Enchainement {
  /** L'outil en cours. */
  outil: string;
  /** Passer ce fichier à cet outil (étape suivante). */
  ouvrir: (outil: string, fichier: File) => void;
  /** L'étape suivante d'une recette en cours, s'il y en a une. */
  prochaine?: { outil: string; rang: number; total: number };
}
export const ContexteEnchainement = createContext<Enchainement | null>(null);

/**
 * « Ensuite… » : les outils qui prennent ce résultat, et la prochaine étape d'une recette. Un outil qui n'a
 * rien changé (un PDF déjà léger, déjà cherchable) le pose sous son message, avec le fichier d'origine :
 * la recette ne reste pas en plan.
 */
export function Ensuite({ fichier }: { fichier: File }) {
  const e = useContext(ContexteEnchainement);
  if (!e) return null;
  const suite = e.prochaine ? trouverOutil(e.prochaine.outil) : undefined;
  const autres = outilsApres(fichier, e.outil).filter((o) => o.id !== suite?.id);
  if (!suite && !autres.length) return null;
  return (
    <div className="ensuite">
      {suite && (
        <button type="button" className="fr-btn fr-btn--sm fr-icon-arrow-right-line fr-btn--icon-right ensuite__suite" onClick={() => e.ouvrir(suite.id, fichier)}>
          Continuer : {suite.titre} (étape {e.prochaine!.rang} sur {e.prochaine!.total})
        </button>
      )}
      {autres.length > 0 && (
        <>
          <p className="ensuite__titre">{suite ? "Ou ensuite, sans télécharger :" : "Ensuite, sans télécharger :"}</p>
          <ul className="ensuite__outils">
            {autres.map((o) => (
              <li key={o.id}>
                <button type="button" className="ensuite__outil" title={o.resume} onClick={() => e.ouvrir(o.id, fichier)}>
                  <span className={`${o.icone} fr-icon--sm`} aria-hidden="true" /> {o.titre}
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

const TYPES: Record<Genre, string> = { pdf: "application/pdf,.pdf", image: "image/*,.svg", tableau: ".xlsx,.xlsm,.csv,.tsv", autre: "" };
const LIBELLES: Record<Genre, string> = { pdf: "PDF", image: "image", tableau: "Excel ou CSV", autre: "" };
/** Ce que la zone de dépôt dit accepter : « PDF ou image », ou « tout type de fichier ». */
const libelleGenres = (accepte: Genre[]) => (accepte.includes("autre") ? "tout type de fichier" : accepte.map((g) => LIBELLES[g]).join(" ou "));

/** §BOITE-DEPOT — La zone où l'on dépose (ou choisit) les fichiers à traiter. */
export function Depot({ accepte, plusieurs = false, onFichiers, compact = false }: { accepte: Genre[]; plusieurs?: boolean; onFichiers: (f: File[]) => void; compact?: boolean }) {
  const entree = useRef<HTMLInputElement>(null);
  const [survol, setSurvol] = useState(false);
  const [refus, setRefus] = useState("");
  const recevoir = (liste: FileList | null) => {
    const tous = [...(liste ?? [])];
    const ok = tous.filter((f) => accepte.includes(genreFichier(f)));
    const xls = tous.some((f) => /\.xls$/i.test(f.name)) && accepte.includes("tableau");
    setRefus(ok.length < tous.length ? (xls ? "Un fichier .xls (Excel 97-2003) ne se lit pas ici : ouvrez-le dans Excel, « Enregistrer sous » au format .xlsx, puis recommencez." : `${tous.length - ok.length > 1 ? "Des fichiers ont été écartés" : "Un fichier a été écarté"} : cet outil prend ${libelleGenres(accepte)}.`) : "");
    if (ok.length) onFichiers(plusieurs ? ok : ok.slice(0, 1));
  };
  return (
    <div
      className={`depot${survol ? " depot--survol" : ""}${compact ? " depot--compact" : ""}`}
      onDragOver={(e) => {
        e.preventDefault();
        setSurvol(true);
      }}
      onDragLeave={() => setSurvol(false)}
      onDrop={(e) => {
        e.preventDefault();
        e.stopPropagation();
        setSurvol(false);
        recevoir(e.dataTransfer.files);
      }}
    >
      <span className="fr-icon-upload-2-line depot__icone" aria-hidden="true" />
      <p className="fr-mb-1w">
        {plusieurs ? "Glissez ici vos fichiers" : "Glissez ici votre fichier"} ({libelleGenres(accepte)}), ou
      </p>
      <button type="button" className="fr-btn fr-btn--sm fr-btn--secondary" onClick={() => entree.current?.click()}>
        {plusieurs ? "Choisir des fichiers" : "Choisir un fichier"}
      </button>
      <input
        ref={entree}
        type="file"
        hidden
        multiple={plusieurs}
        accept={accepte.includes("autre") ? undefined : accepte.map((g) => TYPES[g]).join(",")}
        onChange={(e) => {
          recevoir(e.target.files);
          e.target.value = "";
        }}
      />
      <p className="fr-hint-text fr-mt-1w fr-mb-0">Le fichier reste sur votre poste : rien n'est envoyé.</p>
      {refus && <p className="fr-error-text fr-mt-1w">{refus}</p>}
    </div>
  );
}

export function Avance({ message, part }: { message: string; part?: number }) {
  return (
    <div className="lecture-avance" role="status">
      <p className="fr-text--sm fr-mb-1w">{message}</p>
      <div className="lecture-avance__barre" aria-hidden="true">
        <span style={{ width: `${Math.round((part ?? 0.1) * 100)}%` }} />
      </div>
    </div>
  );
}

/**
 * Un travail long (lecture, assemblage) : son avancement, son erreur éventuelle, en clair. Un
 * travail lancé alors qu'un autre tourne encore remplace le premier (ses résultats sont ignorés).
 */
export function useTravail() {
  const [avance, setAvance] = useState<{ message: string; part?: number } | null>(null);
  const [erreur, setErreur] = useState("");
  const numero = useRef(0);
  const lancer = useCallback(async <T,>(travail: (surAvance: (message: string, part?: number) => void) => Promise<T>): Promise<T | undefined> => {
    const n = ++numero.current;
    setErreur("");
    setAvance({ message: "Préparation…" });
    try {
      const r = await travail((message, part) => n === numero.current && setAvance({ message, part }));
      return n === numero.current ? r : undefined;
    } catch (e) {
      if (n === numero.current) setErreur(messageErreur(e));
      return undefined;
    } finally {
      if (n === numero.current) setAvance(null);
    }
  }, []);
  return { avance, erreur, lancer, occupe: avance !== null };
}

/** Les erreurs des bibliothèques PDF, dites en français. */
export function messageErreur(e: unknown): string {
  const t = e instanceof Error ? e.message : String(e);
  if (/password|encrypt/i.test(t)) return "Ce PDF est protégé par un mot de passe : ouvrez-le, enregistrez-en une copie sans protection, puis recommencez.";
  if (/Invalid PDF|No PDF header|Failed to parse/i.test(t)) return "Ce fichier n'est pas un PDF lisible (peut-être abîmé, ou d'un autre format).";
  return `Le traitement n'a pas abouti : ${t}`;
}

type EtatTexte = { etat: "lecture"; message: string; part?: number } | { etat: "fait"; mots: number; redressees: number } | { etat: "rien" } | null;

/**
 * §BOITE-TEXTE-AUTO — Version 0.32.0 : tout PDF produit par la boîte à outils dont des pages n'ont
 * pas de texte (une photo, un scan) le reçoit, en arrière-plan, sans toucher à ses images
 * (§NUMERISATION-COUCHE-TEXTE) : on peut télécharger tout de suite, et le fichier devient cherchable
 * dès que la lecture est finie (le bouton télécharge alors cette version).
 */
function useTexteAuto(octets: Uint8Array, actif: boolean) {
  const [etat, setEtat] = useState<EtatTexte>(null);
  const [lu, setLu] = useState<Uint8Array | null>(null);
  useEffect(() => {
    setEtat(null);
    setLu(null);
    if (!actif) return;
    let vivant = true;
    void (async () => {
      try {
        const n = await import("../technique/numerisation");
        const r = await n.ajouterTexte(octets, (message, part) => vivant && setEtat({ etat: "lecture", message, part }));
        if (!vivant) return;
        if (!r) return setEtat(null);
        setLu(r.octets);
        const mots = r.texte.split(/\s+/).filter(Boolean).length;
        setEtat(mots ? { etat: "fait", mots, redressees: r.pagesRedressees } : { etat: "rien" });
      } catch (e) {
        console.warn("Lecture du texte impossible :", e);
        if (vivant) setEtat(null);
      }
    })();
    return () => {
      vivant = false;
    };
  }, [octets, actif]);
  return { etat, lu };
}

/** §BOITE-RESULTAT — Le fichier produit : son nom, son poids, le bouton pour le télécharger. */
export function Resultat({ octets: brut, nom, type = "application/pdf", avant, children, onRecommencer, texteAuto = true }: { octets: Uint8Array; nom: string; type?: string; avant?: number; children?: ReactNode; onRecommencer?: () => void; texteAuto?: boolean }) {
  const texte = useTexteAuto(brut, texteAuto && type === "application/pdf");
  const octets = texte.lu ?? brut;
  const gain = avant ? Math.round((1 - octets.length / avant) * 100) : 0;
  // Le résultat en fichier, pour l'outil suivant (§BOITE-ENSUITE) : la version cherchable dès qu'elle est prête.
  const fichier = useMemo(() => new File([octets as BlobPart], nom, { type }), [octets, nom, type]);
  return (
    <div className="resultat-outil" role="status">
      <span className="fr-icon-checkbox-circle-line resultat-outil__icone" aria-hidden="true" />
      <div className="resultat-outil__texte">
        <p className="fr-mb-0">
          <strong>{nom}</strong>
        </p>
        <p className="fr-text--sm texte-discret fr-mb-0">
          {tailleLisible(octets.length)}
          {avant ? (gain > 0 ? ` · ${gain} % plus léger (${tailleLisible(avant)} au départ)` : ` · ${tailleLisible(avant)} au départ`) : ""}
        </p>
        {children}
        {texte.etat?.etat === "lecture" && (
          <p className="fr-text--xs texte-discret fr-mb-0 fr-mt-1v resultat-outil__texte-auto" role="status">
            <span className="fr-icon-refresh-line fr-icon--xs resultat-outil__tourne" aria-hidden="true" /> {texte.etat.message}… (vous pouvez déjà télécharger ; le fichier deviendra cherchable dans un instant)
          </p>
        )}
        {texte.etat?.etat === "fait" && (
          <p className="fr-text--xs fr-mb-0 fr-mt-1v resultat-outil__texte-ok" role="status">
            <span className="fr-icon-search-line fr-icon--xs" aria-hidden="true" /> Texte reconnu ({texte.etat.mots} mots) : le PDF se cherche et se copie
            {texte.etat.redressees ? ` ; ${texte.etat.redressees} page${texte.etat.redressees > 1 ? "s remises" : " remise"} à l'endroit` : ""}.
          </p>
        )}
      </div>
      <ul className="fr-btns-group fr-btns-group--inline-sm fr-btns-group--sm fr-btns-group--icon-left fr-mb-0">
        <li>
          <button type="button" className="fr-btn fr-btn--sm fr-icon-download-line fr-btn--icon-left" onClick={() => telecharger(octets, nom, type)}>
            Télécharger
          </button>
        </li>
        {onRecommencer && (
          <li>
            <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary" onClick={onRecommencer}>
              Recommencer
            </button>
          </li>
        )}
      </ul>
      <Ensuite fichier={fichier} />
    </div>
  );
}

/** Le fichier en cours de traitement, avec de quoi en changer. */
const ICONES_GENRE: Record<Genre, string> = { pdf: "fr-icon-file-pdf-line", image: "fr-icon-image-line", tableau: "fr-icon-table-line", autre: "fr-icon-file-line" };

export function FichierChoisi({ fichier, onChanger, details }: { fichier: File; onChanger: () => void; details?: string }) {
  return (
    <div className="fichier-choisi">
      <span className={`${ICONES_GENRE[genreFichier(fichier)]} fichier-choisi__icone`} aria-hidden="true" />
      <span className="fichier-choisi__nom">
        {fichier.name}
        <span className="fr-hint-text">
          {tailleLisible(fichier.size)}
          {details ? ` · ${details}` : ""}
        </span>
      </span>
      <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline fr-icon-refresh-line fr-btn--icon-left" onClick={onChanger}>
        Changer de fichier
      </button>
    </div>
  );
}

/**
 * L'adresse locale (blob:) d'un fichier, pour l'afficher ; libérée quand le fichier change ou que
 * l'écran se ferme. Créée dans un effet, et non au rendu, pour rester valable en mode strict.
 */
export function useAdresseFichier(fichier: Blob | null): string {
  const [url, setUrl] = useState("");
  useEffect(() => {
    if (!fichier) return setUrl("");
    const u = URL.createObjectURL(fichier);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [fichier]);
  return url;
}

/**
 * §BOITE-COLLER — 0.101.0 : coller une image (Ctrl + V), par exemple une capture d'écran faite avec
 * Windows + Maj + S : elle arrive dans l'outil comme un fichier déposé. Sans effet quand on colle
 * dans un champ de texte.
 */
export function useCollerImages(surImages: (f: File[]) => void, actif = true) {
  const rappel = useRef(surImages);
  rappel.current = surImages;
  useEffect(() => {
    if (!actif) return;
    let n = 0;
    const coller = (e: ClipboardEvent) => {
      const cible = e.target as HTMLElement | null;
      if (cible?.closest("input, textarea, [contenteditable=true]")) return;
      const images = [...(e.clipboardData?.items ?? [])].filter((i) => i.kind === "file" && i.type.startsWith("image/")).map((i) => i.getAsFile()).filter((f): f is File => Boolean(f));
      if (!images.length) return;
      e.preventDefault();
      const heure = new Date().toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }).replace(":", " h ");
      rappel.current(images.map((f) => new File([f], `Capture ${heure}${++n > 1 ? ` (${n})` : ""}.${f.type.split("/")[1] === "jpeg" ? "jpg" : f.type.split("/")[1] || "png"}`, { type: f.type })));
    };
    document.addEventListener("paste", coller);
    return () => document.removeEventListener("paste", coller);
  }, [actif]);
}
