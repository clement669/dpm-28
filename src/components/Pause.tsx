/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §PAUSE-BOUTON — Le bouton « Une pause ? » : une blague racontée en trois temps.
 *
 * Rien n'est tracé, ni le clic, ni la blague : personne ne sait qui fait une pause, pas même
 * l'administrateur. Si vous touchez à ce composant, gardez cette promesse.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { useMagasin } from "../donnees/magasin";
import { Blague } from "../donnees/modele";
import { candidatsBlagues, idBlague, morceaux } from "../lib/blagues";
import { tirer } from "../lib/tirage";
import { Fenetre } from "./Fenetre";

const DELAI_MILIEU_MS = 1600;
const DELAI_CHUTE_MS = 2000;

const reduit = () => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

function Texte({ t }: { t: string }) {
  return (
    <>
      {morceaux(t).map((x, i) => (x.italique ? <em key={i}>{x.texte}</em> : <span key={i}>{x.texte}</span>))}
    </>
  );
}

/**
 * Bouton « Une pause ? » de la barre du haut : une blague tirée sans répétition, racontée en
 * trois temps (début, milieu, chute). Rien n'est tracé : personne ne sait qui fait une pause.
 */
export function BoutonPause() {
  const m = useMagasin();
  const [blague, setBlague] = useState<Blague | null>(null);
  const [etape, setEtape] = useState(0);
  const [copie, setCopie] = useState(false);
  const [info, setInfo] = useState("");
  const minuteurs = useRef<number[]>([]);

  const vider = () => {
    minuteurs.current.forEach((t) => window.clearTimeout(t));
    minuteurs.current = [];
  };

  const raconter = useCallback(
    (b: Blague) => {
      vider();
      setBlague(b);
      setCopie(false);
      setEtape(0);
      if (reduit()) return; // Bouton « Et alors ? » à la place des délais.
      const etapes = b.milieu ? [DELAI_MILIEU_MS, DELAI_MILIEU_MS + DELAI_CHUTE_MS] : [DELAI_CHUTE_MS];
      etapes.forEach((d, i) => minuteurs.current.push(window.setTimeout(() => setEtape(i + 1), d)));
    },
    [],
  );

  const suivante = useCallback(
    (bof: string[] = m.parametres.blagues.bof) => {
      const p = m.parametres;
      const r = tirer(candidatsBlagues(m.blagues, m.moi, bof), p.tirages.blagues);
      if (!r) {
        setInfo("Plus aucune blague disponible pour l'instant. Vous pouvez en ajouter dans la table « Blagues » de Grist !");
        setBlague(null);
        return;
      }
      setInfo("");
      raconter(m.blagues.find((b) => idBlague(b) === r.id)!);
      void m.enregistrerParametres({ ...p, blagues: { ...p.blagues, bof }, tirages: { ...p.tirages, blagues: r.etat } }).catch(() => undefined);
    },
    [m, raconter],
  );

  useEffect(() => vider, []);

  const ouvert = blague !== null || info !== "";
  const fermer = () => {
    vider();
    setBlague(null);
    setInfo("");
  };
  const derniere = blague ? (blague.milieu ? 2 : 1) : 0;
  const id = blague ? idBlague(blague) : "";
  const aime = m.parametres.blagues.aime.includes(id);

  const voter = (positif: boolean) => {
    const p = m.parametres;
    if (positif) {
      const liste = aime ? p.blagues.aime.filter((x) => x !== id) : [...p.blagues.aime, id];
      void m.enregistrerParametres({ ...p, blagues: { ...p.blagues, aime: liste } }).catch(() => undefined);
    } else {
      suivante([...p.blagues.bof, id]);
      setInfo("C'est noté : celle-là ne reviendra plus. En voici une autre.");
      window.setTimeout(() => setInfo(""), 3000);
    }
  };

  const copier = async () => {
    if (!blague) return;
    const t = [blague.debut, blague.milieu, blague.chute].filter(Boolean).join(" ").replace(/\*/g, "");
    try {
      await navigator.clipboard.writeText(t);
      setCopie(true);
      window.setTimeout(() => setCopie(false), 2000);
    } catch {
      /* presse-papier indisponible */
    }
  };

  return (
    <>
      <button data-visite="pause" className="rond fr-icon-cup-line" title="Une pause ?" aria-label="Une pause ? Une blague pour décompresser" onClick={() => suivante()} />
      {ouvert && (
        <Fenetre titre="Une petite pause ☕" onFermer={fermer}>
          {blague && (
            <div className="blague" onClick={() => etape < derniere && setEtape(derniere)} aria-live="polite">
              <p className="blague__debut"><Texte t={blague.debut} /></p>
              {blague.milieu && etape >= 1 && <p className="blague__milieu"><Texte t={blague.milieu} /></p>}
              {etape >= derniere && <p className="blague__chute"><Texte t={blague.chute} /></p>}
              {etape < derniere && (
                <button type="button" className="fr-btn fr-btn--tertiary-no-outline fr-btn--sm blague__suite" onClick={(e) => { e.stopPropagation(); setEtape(etape + 1); }}>
                  Et alors ?
                </button>
              )}
            </div>
          )}
          {info && <p className="fr-text--sm texte-discret blague__info">{info}</p>}
          <div className="blague__actions">
            {blague && etape >= derniere && (
              <>
                <button type="button" className={`fr-btn fr-btn--tertiary fr-btn--sm ${aime ? "fr-icon-thumb-up-fill" : "fr-icon-thumb-up-line"}`} aria-pressed={aime} title="J'aime" aria-label="J'aime cette blague" onClick={() => voter(true)} />
                <button type="button" className="fr-btn fr-btn--tertiary fr-btn--sm fr-icon-thumb-down-line" title="Je ne veux plus la revoir" aria-label="Je ne veux plus revoir cette blague" onClick={() => voter(false)} />
                <button type="button" className="fr-btn fr-btn--tertiary fr-btn--sm fr-btn--icon-left fr-icon-clipboard-line" onClick={() => void copier()}>
                  {copie ? "Copiée !" : "Copier"}
                </button>
              </>
            )}
            <span className="blague__espace" />
            <button type="button" className="fr-btn fr-btn--sm fr-btn--icon-left fr-icon-refresh-line" onClick={() => suivante()}>Une autre</button>
          </div>
        </Fenetre>
      )}
    </>
  );
}
