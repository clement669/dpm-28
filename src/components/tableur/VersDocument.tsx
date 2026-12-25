/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §TABLEUR-VERS-DOCUMENT — Version 0.117.0 : « Insérer dans un document… » : la sélection du tableur dans un document
 * de Rédiger, nouveau ou existant ; liée au classeur (avec un avis, ou toute seule), ou figée (§ECRITS-TABLEAU).
 */
import { FormEvent, useMemo, useState } from "react";
import { useMagasin } from "../../donnees/magasin";
import type { FicheClasseur } from "../../lib/classeurs";
import { montrer } from "../../lib/classeur/formats";
import { region, utile, valeurDe } from "../../lib/classeur/parcourir";
import { dansPlage, ecrirePlage, Plage } from "../../lib/classeur/refs";
import type { Session } from "../../lib/classeur/session";
import { avecMaPolice } from "../../lib/maPolice";
import { reglagesDe } from "../../lib/editeurProcedure";
import { sansAccents, texteDuDocument } from "../../lib/procedures";
import { ajuster, CASES_MAX, lier, tableauDepuis } from "../../lib/tableauEcrit";
import { lienVers } from "../../navigation";
import { Fenetre } from "../Fenetre";
import { deposerTableau } from "../TableauxEcrit";

type Mode = "avis" | "auto" | "fige";
const MODES: [Mode, string, string][] = [
  ["avis", "Lié, avec un avis", "Si le classeur change, le document le signale et se met à jour d'un clic."],
  ["auto", "Lié, automatique", "Les changements arrivent d'eux-mêmes, dès que quelqu'un ouvre le document."],
  ["fige", "Figé", "Le tableau reste tel qu'il est maintenant, et se modifie dans le document."],
];
/** Une case seule : tout le tableau, ou toutes les données, où elle se trouve. */
function plageVoulue(s: Session): Plage {
  const p = s.plage;
  if (p.l1 !== p.l2 || p.c1 !== p.c2) return utile(s.f, p);
  return s.f.tableaux.find((t) => dansPlage(t.plage, p.l1, p.c1))?.plage ?? region(s.f, p.l1, p.c1);
}

export function VersDocument({ s, c, onFermer }: { s: Session; c: FicheClasseur; onFermer: () => void }) {
  const m = useMagasin();
  const [p] = useState(() => plageVoulue(s));
  const [ou, setOu] = useState<number | "nouveau">("nouveau");
  const [titre, setTitre] = useState(c.titre);
  const [mots, setMots] = useState("");
  const [mode, setMode] = useState<Mode>("avis");
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState("");
  const documents = useMemo(() => {
    const x = sansAccents(mots.trim());
    return m.procedures.filter((d) => d.nature === "Document" && !d.archivee && (!x || sansAccents(d.titre).includes(x))).sort((a, b) => b.modifieeLe - a.modifieeLe);
  }, [m.procedures, mots]);
  const plies = s.replies.map((r) => r.id);
  const cases = (p.l2 - p.l1 + 1) * (p.c2 - p.c1 + 1);
  const trop = cases > CASES_MAX;
  const vide = cases === 1 && !montrer(valeurDe(s.f, p.l1, p.c1)).t;

  const inserer = async (e: FormEvent) => {
    e.preventDefault();
    setEnvoi(true);
    setErreur("");
    try {
      let tableau = tableauDepuis(s.a.cl, s.a.moteur, s.f, p, plies);
      if (mode !== "fige") {
        const { lien, noms } = lier(s.a.cl, s.f, p, { classeur: c.id, titre: c.titre, mode, plies, suivre: !s.lectureSeule });
        // Un nom caché suit ces cases dans le classeur : une ligne insérée au-dessus ne décale pas le document.
        if (noms) s.faire([{ o: "noms", v: noms }], "Lien vers un document");
        tableau = { ...tableau, attrs: { lien } };
        if (!(await s.a.vider(5000))) throw new Error("le classeur n'est pas encore enregistré ; réessayez dans un instant");
      }
      if (ou !== "nouveau") {
        deposerTableau({ document: ou, tableau, titre: c.titre });
        window.location.hash = lienVers({ page: "documents", id: ou });
        return;
      }
      const vierge = avecMaPolice({ type: "doc", attrs: { ...(m.moiReel?.email ? { auteur: m.moiReel.email } : {}) } as Record<string, unknown>, content: [] as unknown[] }, m.parametres.maPolice);
      const { gauche, droite } = reglagesDe(vierge.attrs).marges;
      const depart = JSON.stringify({ ...vierge, content: [{ type: "paragraph" }, ajuster(tableau, Math.floor(((21 - gauche - droite) * 96) / 2.54)), { type: "paragraph" }] });
      const quand = Math.floor(Date.now() / 1000);
      const t = titre.trim() || c.titre;
      const id = await m.creer(
        "Procedures",
        { Nature: "Document", Titre: t, Resume: "", Bureau: "Division", Contenu: depart, Initial: depart, Texte: texteDuDocument(depart), Version: 0, Marque: 0, Validations: "[]", CreeLe: quand, ModifieeLe: quand, ModifieePar: m.session.email },
        t,
      );
      window.location.hash = lienVers({ page: "documents", id });
    } catch (x) {
      setErreur(x instanceof Error ? x.message : String(x));
      setEnvoi(false);
    }
  };
  return (
    <Fenetre titre="Insérer dans un document" onFermer={onFermer}>
      <form className="vers-document" onSubmit={(e) => void inserer(e)}>
        <p className="fr-text--sm fr-mb-0">Les cases <strong>{ecrirePlage(p)}</strong> de « {s.f.nom} », avec leurs couleurs et leurs bordures.</p>
        <fieldset>
          <legend>Dans quel document ?</legend>
          <label className={`vers-document__choix${ou === "nouveau" ? " est-choisi" : ""}`}><input type="radio" name="vd-ou" checked={ou === "nouveau"} onChange={() => setOu("nouveau")} /> <span>Un nouveau document</span></label>
          {ou === "nouveau" && <input className="fr-input" aria-label="Titre du nouveau document" value={titre} onChange={(e) => setTitre(e.target.value)} />}
          {m.procedures.some((d) => d.nature === "Document" && !d.archivee) && (
            <>
              <input className="fr-input" type="search" aria-label="Chercher un document existant" placeholder="Ou un document existant : cherchez son titre" value={mots} onChange={(e) => setMots(e.target.value)} />
              <div className="vers-document__liste">
                {documents.slice(0, 30).map((d) => <label key={d.id} className={`vers-document__choix${ou === d.id ? " est-choisi" : ""}`}><input type="radio" name="vd-ou" checked={ou === d.id} onChange={() => setOu(d.id)} /> <span>{d.titre}</span></label>)}
                {!documents.length && <p className="fr-text--sm texte-discret fr-mb-0">Aucun document ne porte ce titre.</p>}
              </div>
            </>
          )}
        </fieldset>
        <fieldset>
          <legend>Et ensuite ?</legend>
          {MODES.map(([k, t, dit]) => <label key={k} className={`vers-document__choix${mode === k ? " est-choisi" : ""}`}><input type="radio" name="vd-mode" checked={mode === k} onChange={() => setMode(k)} /> <span>{t}<small>{dit}</small></span></label>)}
        </fieldset>
        {trop && <p className="fr-error-text fr-mt-0">Cette sélection compte {cases.toLocaleString("fr-FR")} cases : au-delà de {CASES_MAX.toLocaleString("fr-FR")}, un document devient trop lent. Choisissez une partie du tableau.</p>}
        {vide && <p className="fr-error-text fr-mt-0">Ces cases sont vides : choisissez d'abord celles à insérer.</p>}
        {erreur && <p className="fr-error-text fr-mt-0" role="alert">Le tableau n'a pas pu être inséré : {erreur}.</p>}
        <div className="fenetre__actions">
          <button type="button" className="fr-btn fr-btn--secondary" onClick={onFermer}>Annuler</button>
          <button type="submit" className="fr-btn" disabled={envoi || trop || vide}>{ou === "nouveau" ? "Créer le document" : "Ouvrir et insérer"}</button>
        </div>
      </form>
    </Fenetre>
  );
}
