/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §MESSAGERIE-MENTIONS — Version 0.28.2 (lot 17c) : « @ » et « # » dans les messages.
 *
 * En tapant « @ », la saisie propose les membres de la conversation ; en tapant « # », les
 * dossiers, les établissements et les communes. Le choix s'écrit en clair dans la saisie (« @Hélène
 * Morin »), puis devient à l'envoi un marqueur (§TCHAT-MENTIONS) : à l'affichage, une pastille,
 * qui suit les changements de nom et mène, pour un « # », à l'endroit désigné. Une mention retouchée
 * à la main redevient du simple texte : rien n'est deviné.
 *
 * Toutes les suggestions viennent de ce que l'outil a déjà sous la main : aucune recherche ne part
 * ailleurs.
 */
import { Fragment, ReactNode, useMemo } from "react";
import { useMagasin } from "../../donnees/magasin";
import { useFichesAnnuaire } from "../../ecrans/Annuaire";
import { useReperes } from "../../hooks/useReperes";
import { Agent, nomAgent } from "../../lib/agents";
import { normaliser, rechercher } from "../../lib/annuaire";
import { communesDe } from "../../lib/annuaireOutils";
import { estClos } from "../../lib/referentiels";
import { Repere, repereCommune, repereDossier, repereFiche } from "../../lib/reperes";
import { morceauxMessage } from "../../lib/tchat";
import { Avatar } from "../Avatar";

export interface Proposition {
  cle: string;
  libelle: string;
  detail: string;
  agent?: Agent;
  repere?: Repere;
  icone?: string;
}

/** Les propositions pour « @… » (membres) ou « #… » (dossiers, établissements, communes). */
export function usePropositions(signe: "@" | "#" | null, requete: string, membres: number[]): Proposition[] {
  const m = useMagasin();
  const r = useReperes();
  const fiches = useFichesAnnuaire();
  return useMemo(() => {
    if (!signe || !m.moi) return [];
    const n = normaliser(requete);
    if (signe === "@")
      return m.agents
        .filter((a) => membres.includes(a.id) && a.id !== m.moi!.id && (!n || normaliser(`${a.prenom} ${a.nom}`).includes(n) || normaliser(a.nom).startsWith(n)))
        .slice(0, 6)
        .map((a) => ({ cle: `a${a.id}`, libelle: nomAgent(a), detail: a.bureaux.join(", ") || a.role, agent: a }));
    const dossiers = m.dossiers
      .filter((d) => !d.archive && (!n || normaliser(d.titre).includes(n)))
      .sort((a, b) => Number(estClos(a.avancement)) - Number(estClos(b.avancement)))
      .slice(0, n ? 4 : 5)
      .map((d) => repereDossier({ ...d, avancement: estClos(d.avancement) ? "Dossier clos" : d.avancement }));
    const etablissements = n.length >= 2 ? rechercher(fiches, requete).slice(0, 4).map(repereFiche) : [];
    const communes = n.length >= 2 ? communesDe(fiches).filter((c) => normaliser(c.nom).startsWith(n)).slice(0, 3).map((c) => repereCommune(c.code, c.nom)) : [];
    return [...dossiers, ...etablissements, ...communes].map((x) => {
      const a = r.afficher(x);
      return { cle: `${x.type}:${JSON.stringify(x.cible)}`, libelle: a.titre, detail: a.detail, repere: x, icone: a.icone };
    });
  }, [signe, requete, membres, m.agents, m.dossiers, m.moi, fiches]); // eslint-disable-line react-hooks/exhaustive-deps
}

/** La liste des propositions, au-dessus de la saisie. */
export function ListePropositions({ propositions, actif, onChoisir, signe }: { propositions: Proposition[]; actif: number; onChoisir: (p: Proposition) => void; signe: "@" | "#" }) {
  return (
    <div className="tchat-propositions" role="listbox" aria-label={signe === "@" ? "Mentionner une personne" : "Désigner un dossier, un établissement, une commune"}>
      <p className="tchat-propositions__titre">{signe === "@" ? "Mentionner" : "Désigner"}</p>
      {propositions.length === 0 ? (
        <p className="tchat-propositions__vide">{signe === "@" ? "Aucun membre de la conversation ne correspond." : "Rien trouvé. Continuez à taper."}</p>
      ) : (
        propositions.map((p, i) => (
          <button
            key={p.cle}
            type="button"
            role="option"
            aria-selected={i === actif}
            className={`tchat-propositions__choix${i === actif ? " est-actif" : ""}`}
            // mousedown : le choix se fait avant que la saisie ne perde le focus.
            onMouseDown={(e) => {
              e.preventDefault();
              onChoisir(p);
            }}
          >
            {p.agent ? <Avatar nom={p.libelle} email={p.agent.email} taille="sm" statut /> : <span className={`tchat-propositions__icone ${p.icone}`} aria-hidden="true" />}
            <span className="tchat-propositions__textes">
              <span>{p.libelle}</span>
              {p.detail && <span className="fr-hint-text">{p.detail}</span>}
            </span>
          </button>
        ))
      )}
    </div>
  );
}

/** Le texte d'un message : mentions en pastilles, liens cliquables. */
export function TexteMessage({ texte, reperes, moi, liens }: { texte: string; reperes?: Repere[]; moi: number; liens: (t: string) => ReactNode }) {
  const m = useMagasin();
  const r = useReperes();
  return (
    <>
      {morceauxMessage(texte, reperes).map((x, i) => {
        if (typeof x === "string") return <Fragment key={i}>{liens(x)}</Fragment>;
        if ("agent" in x) {
          const a = m.agents.find((y) => y.id === x.agent);
          return (
            <span key={i} className={`mention${x.agent === moi ? " mention--moi" : ""}`}>
              @{a ? nomAgent(a) : "ancien collègue"}
            </span>
          );
        }
        const a = r.afficher(x.repere);
        return a.disparu ? (
          <span key={i} className="mention mention--repere mention--disparu" title={a.detail}>
            #{a.titre}
          </span>
        ) : (
          <a key={i} className="mention mention--repere" href={a.lien} title={a.detail}>
            <span className={`${a.icone} fr-icon--xs`} aria-hidden="true" />
            {a.titre}
          </a>
        );
      })}
    </>
  );
}
