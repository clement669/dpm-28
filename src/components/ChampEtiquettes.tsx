/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §ETIQUETTES-SAISIE — La pose des étiquettes d'un dossier, avec autocomplétion.
 */
import { KeyboardEvent, useState } from "react";
import { actionsEtiquettesDossier } from "../donnees/actions";
import { useMagasin } from "../donnees/magasin";
import { Dossier, Etiquette } from "../donnees/modele";
import { normaliser } from "../donnees/valeurs";
import { nomAgent, trouverAgent } from "../lib/agents";
import { couleurParDefaut, doublon, estDe, etiquettesAffichees, suggestions } from "../lib/etiquettes";
import { PuceEtiquette } from "./Etiquette";

/**
 * Étiquettes d'un dossier, avec ajout par autocomplétion : on tape, les étiquettes existantes
 * s'affichent ; Entrée choisit la première ou crée une nouvelle étiquette du type choisi.
 */
export function ChampEtiquettes({ dossier: d, detail, modifiable }: { dossier: Dossier; detail: boolean; modifiable: boolean }) {
  const m = useMagasin();
  const [saisie, setSaisie] = useState("");
  const [ouvert, setOuvert] = useState(false);
  const [type, setType] = useState<"Équipe" | "Personnelle">(modifiable ? "Équipe" : "Personnelle");
  const [selection, setSelection] = useState(0);
  const [erreur, setErreur] = useState("");
  const affichees = etiquettesAffichees(d, m.etiquettes, m.moi, detail);
  // Sans droit de modification, on ne peut poser que ses étiquettes personnelles.
  const candidates = suggestions(saisie, m.etiquettes, m.moi, d.etiquettes).filter((e) => modifiable || e.type === "Personnelle");
  const nomAuteur = (email: string) => nomAgent(trouverAgent(m.agents, email)) || email;
  const signaler = (e: unknown) => setErreur(`L'enregistrement a échoué : ${e instanceof Error ? e.message : String(e)}`);
  const ctx = () => ({ signal: m.signal, quand: Math.floor(Date.now() / 1000) });

  /** `connues` : la liste des étiquettes, y compris une étiquette tout juste créée. */
  const poser = (ids: number[], connues: Etiquette[] = m.etiquettes) =>
    m.ecrire(actionsEtiquettesDossier(d.id, d.etiquettes, ids, connues, ctx())).catch(signaler);

  async function ajouter(choix?: number) {
    const nom = saisie.trim();
    try {
      let id = choix;
      let connues = m.etiquettes;
      if (!id) {
        if (!nom) return;
        id = doublon(nom, type, m.etiquettes, m.moi)?.id;
      }
      if (!id) {
        const valeurs = { Nom: nom, NomNormalise: normaliser(nom), Type: type, Couleur: couleurParDefaut(nom), CreeLe: Math.floor(Date.now() / 1000) };
        const r = await m.ecrire([["AddRecord", "Etiquettes", null, valeurs]]);
        id = Number(r[0]);
        connues = [...m.etiquettes, { id, nom, nomNormalise: valeurs.NomNormalise, type, portee: "", couleur: valeurs.Couleur, auteur: m.session.email }];
      }
      setSaisie("");
      setSelection(0);
      if (!d.etiquettes.includes(id)) await poser([...d.etiquettes, id], connues);
    } catch (e) {
      signaler(e);
    }
  }

  const touche = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Escape") {
      setOuvert(false);
      setSaisie("");
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      setSelection((s) => Math.min(s + 1, candidates.length));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSelection((s) => Math.max(s - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      void ajouter(selection < candidates.length ? candidates[selection]?.id : undefined);
    }
  };

  const creationPossible = saisie.trim() && !candidates.some((c) => normaliser(c.nom) === normaliser(saisie));

  return (
    <div className="champ-etiquettes">
      {affichees.map((e) => {
        const retirable = e.type === "Personnelle" ? estDe(e, m.moi) : modifiable;
        return <PuceEtiquette key={e.id} etiquette={e} auteur={nomAuteur(e.auteur)} onRetirer={retirable ? () => void poser(d.etiquettes.filter((x) => x !== e.id)) : undefined} />;
      })}
      {!ouvert ? (
        <button type="button" className="etiquette etiquette--ajout" onClick={() => setOuvert(true)}>
          + Étiquette
        </button>
      ) : (
        <span className="champ-etiquettes__saisie">
          <input
            autoFocus
            className="fr-input fr-input--sm"
            aria-label="Ajouter une étiquette"
            placeholder="Tapez pour chercher ou créer…"
            value={saisie}
            onChange={(e) => {
              setSaisie(e.target.value);
              setSelection(0);
            }}
            onKeyDown={touche}
            onBlur={() => setTimeout(() => !saisie && setOuvert(false), 200)}
          />
          <span className="champ-etiquettes__menu" role="listbox" aria-label="Suggestions">
            {candidates.map((c, i) => (
              <button key={c.id} type="button" role="option" aria-selected={i === selection} className="champ-etiquettes__option" onMouseDown={(e) => e.preventDefault()} onClick={() => void ajouter(c.id)}>
                <PuceEtiquette etiquette={c} auteur={nomAuteur(c.auteur)} />
              </button>
            ))}
            {creationPossible && (
              <span className={`champ-etiquettes__creation ${selection === candidates.length ? "champ-etiquettes__creation--active" : ""}`}>
                <button type="button" className="champ-etiquettes__option" onMouseDown={(e) => e.preventDefault()} onClick={() => void ajouter()}>
                  Créer « {saisie.trim()} »
                </button>
                {modifiable && (
                  <span className="bascule" role="radiogroup" aria-label="Type de la nouvelle étiquette">
                    <button type="button" role="radio" aria-checked={type === "Équipe"} onMouseDown={(e) => e.preventDefault()} onClick={() => setType("Équipe")} title="Visible de tous ceux qui voient ce dossier">
                      <span className="fr-icon-team-line fr-icon--xs" aria-hidden="true" /> Équipe
                    </button>
                    <button type="button" role="radio" aria-checked={type === "Personnelle"} onMouseDown={(e) => e.preventDefault()} onClick={() => setType("Personnelle")} title="Visible de vous seul">
                      <span className="fr-icon-lock-line fr-icon--xs" aria-hidden="true" /> Perso
                    </button>
                  </span>
                )}
              </span>
            )}
            {!creationPossible && candidates.length === 0 && <span className="texte-discret fr-text--sm champ-etiquettes__vide">Tapez un nom d'étiquette.</span>}
          </span>
        </span>
      )}
      {erreur && <span className="fr-error-text">{erreur}</span>}
    </div>
  );
}
