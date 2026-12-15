/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §LOGICIEL-SIGNAL — Lot H : côté logiciel, le signal de vie et l'appairage avec le navigateur
 * (règles : §LOGICIEL-PROPOSER). Le code de l'appareil est tiré une fois et gardé sur le poste.
 */
import { useEffect, useState } from "react";
import { useMagasin, useMagasinFacultatif } from "../donnees/magasin";
import { adresseApplication } from "../lib/application";
import { CLE_COPIE_INSTALLEUR, lireCopieInstalleur, noterPassage, signalAEcrire } from "../lib/logiciel";
import { estAdministrateur } from "../lib/agents";
import { comparerVersions } from "../lib/feuilleDeRoute";
import { estPrincipale } from "./fenetres";
import { installeurVersGrist, ouvrirLien, versionLogiciel } from "./pont";

const CLE_CODE = "pilotage-dpm:logiciel:code";

export function codeDuPoste(): string {
  try {
    let c = localStorage.getItem(CLE_CODE);
    if (!c) {
      c = (crypto.randomUUID?.() ?? `${Date.now()}-${Math.random()}`).replace(/-/g, "").slice(0, 16);
      localStorage.setItem(CLE_CODE, c);
    }
    return c;
  } catch {
    return "";
  }
}

/** À chaque ouverture (fenêtre principale, données fraîches) : le logiciel note son passage, au plus deux fois par jour. */
export function useSignalLogiciel() {
  const m = useMagasin();
  const pret = Boolean(m.moi) && !m.provisoire && m.horsLigne === null;
  useEffect(() => {
    if (!pret || !estPrincipale()) return;
    let fini = false;
    void versionLogiciel()
      .then((version) => {
        const code = codeDuPoste();
        if (fini || !code || !signalAEcrire(m.parametres.logiciels, code, version, Date.now())) return;
        return m.enregistrerParametres({ ...m.parametres, logiciels: noterPassage(m.parametres.logiciels, code, version, Date.now()) });
      })
      .catch(() => undefined);
    return () => {
      fini = true;
    };
  }, [pret]); // eslint-disable-line react-hooks/exhaustive-deps
}

/**
 * §LOGICIEL-COPIE-GRIST-POSTE — Le logiciel de l'administrateur, à jour, dépose son installeur dans Grist quand
 * la copie qui s'y trouve est plus ancienne : l'outil web le propose alors en téléchargement direct, sans
 * passer par GitHub. L'ancienne copie est retirée (Grist efface ensuite la pièce jointe orpheline).
 */
export function useCopieInstalleur() {
  const m = useMagasin();
  const pret = Boolean(m.moi) && !m.provisoire && m.horsLigne === null && estAdministrateur(m.moiReel);
  useEffect(() => {
    if (!pret || !estPrincipale()) return;
    let fini = false;
    void (async () => {
      const version = await versionLogiciel();
      const avant = lireCopieInstalleur(m.configuration[CLE_COPIE_INSTALLEUR]);
      if (avant && comparerVersions(avant.version, version) >= 0) return;
      const ids = JSON.parse(await installeurVersGrist()) as number[];
      if (fini || !ids[0]) return;
      const r = await m.ecrireAvecSignal([
        ["AddRecord", "PiecesJointes", null, { Dossier: 0, Fichier: ["L", ids[0]], Nom: "Pilotage-DPM-setup.exe", TypeMime: "application/vnd.microsoft.portable-executable", AjouteLe: Math.floor(Date.now() / 1000), Texte: "", Traitement: "" }],
      ]);
      await m.configurer(CLE_COPIE_INSTALLEUR, JSON.stringify({ version, piece: Number(r[0]) || 0, fichier: ids[0] }));
      if (avant?.piece) await m.ecrireAvecSignal([["RemoveRecord", "PiecesJointes", avant.piece]]).catch(() => undefined);
    })().catch((e) => console.warn("Copie de l'installeur dans Grist :", e));
    return () => {
      fini = true;
    };
  }, [pret]); // eslint-disable-line react-hooks/exhaustive-deps
}

/** §LOGICIEL-RELIER — Relier ce poste au navigateur : la demande est notée, puis l'outil s'ouvre dans le navigateur. */
export function SectionRelier() {
  // (§DONNEES-MAGASIN-HORS-ARBRE) : ces réglages sont hors du fournisseur de l'outil.
  const m = useMagasinFacultatif();
  const [etat, setEtat] = useState("");
  const adresse = adresseApplication(m?.configuration.AdresseApplication ?? "");
  const relier = async () => {
    setEtat("");
    if (!m) return;
    try {
      const code = codeDuPoste();
      const version = await versionLogiciel();
      await m.enregistrerParametres({ ...m.parametres, logiciels: noterPassage(m.parametres.logiciels, code, version, Date.now(), Date.now()) });
      if (!adresse) throw new Error("l'adresse de l'outil n'est pas encore enregistrée (Paramètres → Installer, dans le navigateur).");
      await ouvrirLien(adresse);
      setEtat("Votre navigateur s'ouvre sur l'outil : choisissez « Relier ce navigateur » (dans le quart d'heure).");
    } catch (e) {
      setEtat(`Impossible de relier : ${(e as Error).message}`);
    }
  };
  if (!m) return null;
  return (
    <section className="bloc">
      <h2 className="bloc__titre"><span className="fr-icon-link" aria-hidden="true" /> Mon navigateur</h2>
      <p className="fr-text--sm">
        Reliez ce poste à votre navigateur : l'outil, ouvert dans le navigateur de ce poste, saura que le logiciel est installé et cessera de vous le proposer.
        À faire une fois par poste.
      </p>
      <button type="button" className="fr-btn fr-btn--secondary fr-icon-link fr-btn--icon-left" onClick={() => void relier()}>Relier à mon navigateur</button>
      {etat && <p className="fr-text--sm fr-mt-1w fr-mb-0" role="status">{etat}</p>}
    </section>
  );
}
