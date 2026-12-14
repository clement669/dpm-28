/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §POSTE-CLE-ALBERT-RAPIDE — Lot I : la clé Albert, demandée dans le panneau des paramètres tant
 * qu'elle manque (logiciel pour Windows seulement : dans le navigateur, Albert est hors de portée,
 * §POSTE-PILOTAGE-COEUR).
 *
 * La clé part dans le coffre de Windows, comme depuis les réglages du poste ; elle n'est jamais
 * relue par l'interface. Elle n'est pas rangée dans Grist : la table des agents est lisible par
 * toute l'équipe, et un « hachage » rendrait la clé inutilisable (Albert attend la clé elle-même).
 * Une fois enregistrée et reconnue, le champ disparaît pour de bon.
 */
import { useEffect, useState } from "react";
import { lireVerification } from "../lib/poste";
import { enregistrerReglages, lireReglages, verifier } from "./pont";

/** Le guide officiel d'Albert : créer son compte, puis sa clé (pages tenues par la DINUM). */
export const GUIDE_CLE_ALBERT = "https://guides.ia.numerique.gouv.fr/albert-api/compte-and-usage/api-keys";

export function CleAlbertRapide({ onAide }: { onAide: () => void }) {
  const [manque, setManque] = useState(false);
  const [cle, setCle] = useState("");
  const [etat, setEtat] = useState<{ niveau: "ok" | "ko" | "en-cours"; texte: string } | null>(null);
  useEffect(() => {
    void lireReglages().then((r) => setManque(!r.cle_albert), () => undefined);
  }, []);
  if (!manque && etat?.niveau !== "ok") return null;
  if (etat?.niveau === "ok") {
    return (
      <p className="cle-rapide cle-rapide--ok" role="status">
        <span className="fr-icon-checkbox-circle-line fr-icon--sm" aria-hidden="true" /> {etat.texte}
      </p>
    );
  }
  const enregistrer = async () => {
    setEtat({ niveau: "en-cours", texte: "Vérification auprès d'Albert…" });
    try {
      await enregistrerReglages({ cle_albert: cle.trim() });
      setCle("");
      const l = lireVerification("albert", await verifier("albert"));
      setEtat(l.niveau === "ok" ? { niveau: "ok", texte: "Clé Albert enregistrée et reconnue." } : { niveau: "ko", texte: `Clé enregistrée, mais ${l.texte.charAt(0).toLowerCase()}${l.texte.slice(1)}` });
    } catch (e) {
      setEtat({ niveau: "ko", texte: (e as Error).message });
    }
  };
  return (
    <form className="cle-rapide" onSubmit={(e) => { e.preventDefault(); if (cle.trim()) void enregistrer(); }}>
      <label className="cle-rapide__titre" htmlFor="cle-albert-rapide">
        <span className="fr-icon-sparkling-2-line fr-icon--sm" aria-hidden="true" /> Activer Albert, l'IA de l'État
      </label>
      <p className="cle-rapide__texte">Collez votre clé API : elle va dans le coffre de Windows, nulle part ailleurs.</p>
      <div className="cle-rapide__ligne">
        <input id="cle-albert-rapide" className="fr-input" type="password" autoComplete="off" spellCheck={false} placeholder="Clé API Albert" value={cle} onChange={(e) => setCle(e.target.value)} />
        <button type="submit" className="fr-btn fr-btn--sm" disabled={!cle.trim() || etat?.niveau === "en-cours"}>Enregistrer</button>
      </div>
      {etat && <p className={`cle-rapide__etat${etat.niveau === "ko" ? " cle-rapide__etat--ko" : ""}`} role="status">{etat.texte}</p>}
      <p className="cle-rapide__liens">
        <button type="button" className="fr-link fr-link--sm" onClick={onAide}>Comment l'obtenir, pas à pas</button>
        {" · "}
        <a className="fr-link fr-link--sm" href={GUIDE_CLE_ALBERT} target="_blank" rel="noopener noreferrer">Le guide officiel d'Albert</a>
      </p>
    </form>
  );
}
