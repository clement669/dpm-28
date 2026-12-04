/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §BOITE-ANNOTER — Version 0.22.0 : un filigrane en diagonale (« Document de travail »…) et la
 * numérotation des pages (§BOITE-PDF-ANNOTER). Les pages gardent leur texte : rien n'est redessiné.
 */
import { useState } from "react";
import { nomDerive } from "../lib/pages";
import type { FormatNumero, PositionNumero } from "../technique/pdfOutils";
import { Avance, Depot, FichierChoisi, ProprietesOutil, Resultat, useTravail } from "./commun";

const MODELES = ["Document de travail", "Projet", "Copie", "Confidentiel", "Ne pas diffuser"];

export default function Annoter({ fichiers }: ProprietesOutil) {
  const [fichier, setFichier] = useState<File | null>(fichiers[0] ?? null);
  const [avecFiligrane, setAvecFiligrane] = useState(true);
  const [texte, setTexte] = useState(MODELES[0]);
  const [opacite, setOpacite] = useState(0.18);
  const [avecNumeros, setAvecNumeros] = useState(false);
  const [format, setFormat] = useState<FormatNumero>("n / N");
  const [position, setPosition] = useState<PositionNumero>("bas-droite");
  const [premiere, setPremiere] = useState(true);
  const [debut, setDebut] = useState(1);
  const [sortie, setSortie] = useState<Uint8Array | null>(null);
  const t = useTravail();
  const pret = (avecFiligrane && texte.trim()) || avecNumeros;

  const lancer = () =>
    fichier &&
    void t.lancer(async () => {
      const { annoter } = await import("../technique/pdfOutils");
      setSortie(
        await annoter(new Uint8Array(await fichier.arrayBuffer()), {
          filigrane: avecFiligrane ? { texte, opacite } : undefined,
          numeros: avecNumeros ? { format, position, premiere, debut } : undefined,
        }),
      );
    });
  const change = <T,>(f: (v: T) => void) => (v: T) => {
    f(v);
    setSortie(null);
  };

  if (!fichier) return <Depot accepte={["pdf"]} onFichiers={(f) => setFichier(f[0])} />;
  return (
    <>
      <FichierChoisi fichier={fichier} onChanger={() => setFichier(null)} />
      <div className="fr-toggle fr-mb-1w">
        <input type="checkbox" className="fr-toggle__input" id="annoter-filigrane" checked={avecFiligrane} onChange={(e) => change(setAvecFiligrane)(e.target.checked)} />
        <label className="fr-toggle__label" htmlFor="annoter-filigrane">Filigrane en diagonale</label>
      </div>
      {avecFiligrane && (
        <div className="outil-reglages fr-ml-4w">
          <div className="fr-input-group fr-mb-0">
            <label className="fr-label" htmlFor="annoter-texte">Texte du filigrane</label>
            <input id="annoter-texte" className="fr-input" value={texte} maxLength={40} onChange={(e) => change(setTexte)(e.target.value)} />
            <div className="fr-tags-group fr-mt-1w">
              {MODELES.map((m) => (
                <button key={m} type="button" className="fr-tag fr-tag--sm" aria-pressed={texte === m} onClick={() => change(setTexte)(m)}>{m}</button>
              ))}
            </div>
          </div>
          <div className="fr-range-group">
            <label className="fr-label" htmlFor="annoter-opacite">Intensité : {Math.round(opacite * 100)} %</label>
            <input id="annoter-opacite" type="range" min={0.08} max={0.5} step={0.02} value={opacite} onChange={(e) => change(setOpacite)(Number(e.target.value))} />
          </div>
        </div>
      )}
      <div className="fr-toggle fr-mb-1w">
        <input type="checkbox" className="fr-toggle__input" id="annoter-numeros" checked={avecNumeros} onChange={(e) => change(setAvecNumeros)(e.target.checked)} />
        <label className="fr-toggle__label" htmlFor="annoter-numeros">Numéroter les pages</label>
      </div>
      {avecNumeros && (
        <div className="outil-reglages outil-reglages--colonnes fr-ml-4w">
          <div className="fr-select-group fr-mb-0">
            <label className="fr-label" htmlFor="annoter-format">Écriture</label>
            <select id="annoter-format" className="fr-select" value={format} onChange={(e) => change(setFormat)(e.target.value as FormatNumero)}>
              <option value="n">1</option>
              <option value="n / N">1 / 12</option>
              <option value="Page n sur N">Page 1 sur 12</option>
            </select>
          </div>
          <div className="fr-select-group fr-mb-0">
            <label className="fr-label" htmlFor="annoter-position">Emplacement</label>
            <select id="annoter-position" className="fr-select" value={position} onChange={(e) => change(setPosition)(e.target.value as PositionNumero)}>
              <option value="bas-droite">En bas à droite</option>
              <option value="bas-centre">En bas au centre</option>
              <option value="haut-droite">En haut à droite</option>
            </select>
          </div>
          <div className="fr-input-group fr-mb-0">
            <label className="fr-label" htmlFor="annoter-debut">Premier numéro<span className="fr-hint-text">Pour une annexe qui suit un autre document.</span></label>
            <input id="annoter-debut" className="fr-input" type="number" min={1} value={debut} onChange={(e) => change(setDebut)(Math.max(1, Number(e.target.value) || 1))} />
          </div>
          <div className="fr-checkbox-group fr-checkbox-group--sm">
            <input type="checkbox" id="annoter-premiere" checked={!premiere} onChange={(e) => change(setPremiere)(!e.target.checked)} />
            <label className="fr-label" htmlFor="annoter-premiere">Pas de numéro sur la première page (un courrier, une page de garde)</label>
          </div>
        </div>
      )}
      <div className="outil-actions">
        <button type="button" className="fr-btn" disabled={t.occupe || !pret} onClick={lancer}>Appliquer</button>
      </div>
      {t.avance && <Avance {...t.avance} />}
      {t.erreur && <p className="fr-error-text">{t.erreur}</p>}
      {sortie && <Resultat octets={sortie} nom={nomDerive(fichier.name, avecFiligrane && texte.trim() ? texte.trim().toLowerCase() : "numéroté")} />}
    </>
  );
}
