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
import { ReactNode, useCallback, useRef, useState } from "react";
import { tailleLisible } from "../lib/documents";
import { Genre, genreFichier } from "../lib/boiteOutils";
import { telecharger } from "../technique/xlsx";

export interface ProprietesOutil {
  /** Les fichiers déposés sur la boîte à outils avant d'ouvrir l'outil. */
  fichiers: File[];
}

const TYPES: Record<Genre, string> = { pdf: "application/pdf,.pdf", image: "image/*,.svg", autre: "" };
const LIBELLES: Record<Genre, string> = { pdf: "PDF", image: "image", autre: "" };

/** §BOITE-DEPOT — La zone où l'on dépose (ou choisit) les fichiers à traiter. */
export function Depot({ accepte, plusieurs = false, onFichiers, compact = false }: { accepte: Genre[]; plusieurs?: boolean; onFichiers: (f: File[]) => void; compact?: boolean }) {
  const entree = useRef<HTMLInputElement>(null);
  const [survol, setSurvol] = useState(false);
  const [refus, setRefus] = useState("");
  const recevoir = (liste: FileList | null) => {
    const tous = [...(liste ?? [])];
    const ok = tous.filter((f) => accepte.includes(genreFichier(f)));
    setRefus(ok.length < tous.length ? `${tous.length - ok.length > 1 ? "Des fichiers ont été écartés" : "Un fichier a été écarté"} : cet outil prend ${accepte.map((g) => LIBELLES[g]).join(" ou ")}.` : "");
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
        {plusieurs ? "Glissez ici vos fichiers" : "Glissez ici votre fichier"} ({accepte.map((g) => LIBELLES[g]).join(" ou ")}), ou
      </p>
      <button type="button" className="fr-btn fr-btn--sm fr-btn--secondary" onClick={() => entree.current?.click()}>
        {plusieurs ? "Choisir des fichiers" : "Choisir un fichier"}
      </button>
      <input
        ref={entree}
        type="file"
        hidden
        multiple={plusieurs}
        accept={accepte.map((g) => TYPES[g]).join(",")}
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

/** §BOITE-RESULTAT — Le fichier produit : son nom, son poids, le bouton pour le télécharger. */
export function Resultat({ octets, nom, type = "application/pdf", avant, children, onRecommencer }: { octets: Uint8Array; nom: string; type?: string; avant?: number; children?: ReactNode; onRecommencer?: () => void }) {
  const gain = avant ? Math.round((1 - octets.length / avant) * 100) : 0;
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
      </div>
      <ul className="fr-btns-group fr-btns-group--inline-sm fr-btns-group--sm fr-mb-0">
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
    </div>
  );
}

/** Le fichier en cours de traitement, avec de quoi en changer. */
export function FichierChoisi({ fichier, onChanger, details }: { fichier: File; onChanger: () => void; details?: string }) {
  return (
    <div className="fichier-choisi">
      <span className={`${genreFichier(fichier) === "pdf" ? "fr-icon-file-pdf-line" : "fr-icon-image-line"} fichier-choisi__icone`} aria-hidden="true" />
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
