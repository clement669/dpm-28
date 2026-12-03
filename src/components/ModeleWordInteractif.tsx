/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §COURRIERS-WORD-CLIC — Le modèle Word, préparé à la souris.
 *
 * Le texte du modèle s'affiche, paragraphe par paragraphe (la mise en page reste celle de Word, et
 * ne se voit pas ici : on travaille sur les mots). Un clic entre deux mots ouvre le sélecteur de
 * champ, avec les suggestions de l'endroit ; une sélection propose de remplacer le passage par un
 * champ. Au-dessus, ce que l'outil a reconnu d'emblée dans la lettre (§COURRIERS-RECONNAISSANCE) :
 * on coche, et tout devient champ d'un seul geste. Chaque modification s'annule, et le modèle
 * préparé se télécharge, pour le garder parmi ses fichiers Word.
 *
 * Le passage d'un clic à une position dans le XML se fait par les attributs data-p (le paragraphe)
 * et data-debut (où commence le morceau dans le texte du paragraphe) : voir positionDe.
 */
import { CSSProperties, ReactNode, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Fiche } from "../lib/annuaire";
import { CHAMPS, lireJeton, MOTIF_JETON } from "../lib/publipostage";
import { reconnaitre, Reconnaissance } from "../lib/reconnaissance";
import { lireUsage, noterUsage } from "../lib/suggestions";
import { appliquerReconnaissances, avecDocument, ModeleWord, modifierTexte, octetsModele, paragraphesPositionnes } from "../lib/word";
import { telecharger } from "../technique/xlsx";
import { ChoixChamp, ContexteFixe } from "./EditeurCourrier";

const TYPE_DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

interface Cible {
  paragraphe: number;
  debut: number;
  fin: number;
  rect: DOMRect;
}

/** La position (paragraphe, caractère) d'un point de la sélection, d'après les attributs posés au rendu. */
function positionDe(noeud: Node | null, decalage: number): { paragraphe: number; position: number } | null {
  if (!noeud) return null;
  const element = noeud.nodeType === Node.TEXT_NODE ? noeud.parentElement : (noeud as Element);
  const morceau = element?.closest<HTMLElement>("[data-debut]");
  const paragraphe = element?.closest<HTMLElement>("[data-p]");
  if (!paragraphe) return null;
  if (!morceau) return { paragraphe: Number(paragraphe.dataset.p), position: 0 };
  const dedans = noeud.nodeType === Node.TEXT_NODE ? decalage : 0;
  const longueur = Number(morceau.dataset.longueur ?? 0);
  return { paragraphe: Number(paragraphe.dataset.p), position: Number(morceau.dataset.debut) + Math.min(dedans, longueur) };
}

export function ModeleWordInteractif({ modele, onModifier, fiches, contexte, nom }: { modele: ModeleWord; onModifier: (m: ModeleWord) => void; fiches: Fiche[]; contexte: () => ContexteFixe; nom: string }) {
  const [historique, setHistorique] = useState<ModeleWord[]>([]);
  const [cible, setCible] = useState<Cible | null>(null);
  const [survol, setSurvol] = useState<string | null>(null);
  const [inverses, setInverses] = useState<Set<string>>(new Set());
  const [message, setMessage] = useState("");
  const paragraphes = useMemo(() => paragraphesPositionnes(modele.document), [modele.document]);
  const trouvailles = useMemo(() => reconnaitre(paragraphes.map((p) => p.texte), fiches), [paragraphes, fiches]);
  const cochee = (r: Reconnaissance) => r.parDefaut !== inverses.has(r.cle);
  const choisies = trouvailles.filter(cochee);

  useEffect(() => {
    if (!message) return;
    const t = window.setTimeout(() => setMessage(""), 5000);
    return () => window.clearTimeout(t);
  }, [message]);

  const modifier = (document: string, texte: string) => {
    setHistorique((h) => [...h.slice(-19), modele]);
    onModifier(avecDocument(modele, document));
    setMessage(texte);
  };

  const selectionner = () => {
    const sel = window.getSelection();
    if (!sel || !sel.rangeCount) return;
    const a = positionDe(sel.anchorNode, sel.anchorOffset);
    const b = positionDe(sel.focusNode, sel.focusOffset);
    if (!a || !b) return;
    if (a.paragraphe !== b.paragraphe) {
      setMessage("Choisissez un passage à l'intérieur d'un seul paragraphe.");
      return;
    }
    const range = sel.getRangeAt(0);
    const rect = range.getClientRects()[0] ?? range.getBoundingClientRect();
    setCible({ paragraphe: a.paragraphe, debut: Math.min(a.position, b.position), fin: Math.max(a.position, b.position), rect });
  };

  const poser = (jeton: string) => {
    if (!cible) return;
    const p = paragraphes[cible.paragraphe];
    const remplace = p.texte.slice(cible.debut, cible.fin);
    modifier(modifierTexte(modele.document, cible.paragraphe, cible.debut, cible.fin, `«${jeton}»`), remplace ? `« ${remplace} » est devenu «${jeton}».` : `«${jeton}» est posé.`);
    if (!jeton.includes("|")) noterUsage(jeton);
    setCible(null);
    window.getSelection()?.removeAllRanges();
  };

  /** Le texte avant la cible : la fin du paragraphe précédent, et le début de celui-ci. */
  const avant = cible ? [paragraphes[cible.paragraphe - 1]?.texte ?? "", paragraphes[cible.paragraphe].texte.slice(0, cible.debut)].join("\n") : "";
  const debutDeLettre = cible ? !paragraphes.slice(0, cible.paragraphe).some((p) => p.texte.trim()) && !paragraphes[cible.paragraphe].texte.slice(0, cible.debut).trim() : false;

  const surlignes = (i: number) => (survol ? trouvailles.find((r) => r.cle === survol)?.occurrences.filter((o) => o.paragraphe === i || (trouvailles.find((r) => r.cle === survol)?.bloc && i >= o.paragraphe && i <= (trouvailles.find((r) => r.cle === survol)?.bloc?.fin ?? -1))) ?? [] : []);

  return (
    <div className="modele-word">
      {trouvailles.length > 0 && (
        <section className="modele-word__trouvailles bloc">
          <h3 className="fr-h6 fr-mb-1v"><span aria-hidden="true">✦</span> {trouvailles.length > 1 ? `${trouvailles.length} valeurs reconnues` : "Une valeur reconnue"} dans votre lettre</h3>
          <p className="fr-text--sm texte-discret">Elles changent d'un destinataire à l'autre : cochez celles à transformer en champs. Survolez-en une pour la voir dans le texte.</p>
          <ul className="modele-word__liste">
            {trouvailles.map((r) => (
              <li key={r.cle} onMouseEnter={() => setSurvol(r.cle)} onMouseLeave={() => setSurvol(null)} className={survol === r.cle ? "est-survolee" : ""}>
                <div className="fr-checkbox-group fr-checkbox-group--sm">
                  <input type="checkbox" id={`t-${r.cle}`} checked={cochee(r)} onChange={() => setInverses((s) => { const n = new Set(s); if (n.has(r.cle)) n.delete(r.cle); else n.add(r.cle); return n; })} />
                  <label className="fr-label" htmlFor={`t-${r.cle}`}>
                    <span className="modele-word__valeur">« {r.valeur.length > 70 ? `${r.valeur.slice(0, 68)}…` : r.valeur} »</span>
                    <span className="fr-icon-arrow-right-line fr-icon--sm texte-discret" aria-hidden="true" />
                    <span className="etiquette-champ etiquette-champ--champ etiquette-champ--fixe"><span className="etiquette-champ__corps">{r.champ}</span></span>
                    <span className="fr-hint-text">{r.raison}{r.occurrences.length > 1 ? ` · ${r.occurrences.length} fois` : ""}</span>
                  </label>
                </div>
              </li>
            ))}
          </ul>
          <button type="button" className="fr-btn fr-btn--sm fr-icon-magic-line fr-btn--icon-left" disabled={!choisies.length} onClick={() => modifier(appliquerReconnaissances(modele.document, choisies), `${choisies.length} valeur${choisies.length > 1 ? "s transformées" : " transformée"} en champs.`)}>
            Transformer en champs ({choisies.length})
          </button>
        </section>
      )}

      <div className="modele-word__barre">
        <p className="fr-text--sm fr-mb-0"><span className="fr-icon-cursor-line fr-icon--sm" aria-hidden="true" /> Cliquez dans le texte pour y poser un champ, ou sélectionnez un passage pour le remplacer.</p>
        <div className="modele-word__boutons">
          <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary fr-icon-arrow-go-back-line fr-btn--icon-left" disabled={!historique.length} onClick={() => { const precedent = historique[historique.length - 1]; setHistorique((h) => h.slice(0, -1)); onModifier(precedent); setMessage("Dernière modification annulée."); }}>
            Annuler
          </button>
          <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary fr-icon-download-line fr-btn--icon-left" onClick={() => telecharger(octetsModele(modele), nom.replace(/(\.docx)?$/i, " (préparé).docx"), TYPE_DOCX)}>
            Télécharger le modèle préparé
          </button>
        </div>
      </div>
      {message && <p className="modele-word__message fr-text--sm" role="status"><span className="fr-icon-check-line fr-icon--sm" aria-hidden="true" /> {message}</p>}

      <div className="feuille-cadre">
        <div className="feuille feuille--apercu modele-word__texte" lang="fr" onMouseUp={selectionner} role="document" aria-label="Le texte de votre modèle Word">
          {paragraphes.map((p, i) => (
            <p key={i} data-p={i} className={p.texte ? "" : "modele-word__vide"}>
              <Morceaux texte={p.texte} surlignes={surlignes(i)} entier={!!trouvailles.find((r) => r.cle === survol)?.bloc && surlignes(i).length > 0} />
            </p>
          ))}
        </div>
      </div>

      {cible && (
        <BulleCible cible={cible} onFermer={() => setCible(null)}>
          <ChoixChamp
            titre={cible.debut === cible.fin ? "Poser un champ ici" : `Remplacer « ${paragraphes[cible.paragraphe].texte.slice(cible.debut, cible.fin).slice(0, 40)} » par`}
            contexte={{ ...contexte(), avant, debutDeLettre, zone: "word", usage: lireUsage() }}
            onChoisir={poser}
          />
        </BulleCible>
      )}
    </div>
  );
}

/** Le texte d'un paragraphe : morceaux simples, champs déjà posés, passages surlignés. */
function Morceaux({ texte, surlignes, entier }: { texte: string; surlignes: { debut: number; fin: number }[]; entier: boolean }) {
  if (!texte) return <span data-debut={0} data-longueur={0}>{"​"}</span>;
  const bornes = new Set<number>([0, texte.length]);
  const champs = [...texte.matchAll(MOTIF_JETON)].filter((m) => lireJeton(m[1] ?? m[2]).sorte !== "texte").map((m) => [m.index!, m.index! + m[0].length] as const);
  for (const [a, b] of champs) bornes.add(a).add(b);
  for (const s of surlignes) bornes.add(Math.max(0, s.debut)).add(Math.min(texte.length, s.fin));
  const points = [...bornes].sort((a, b) => a - b);
  const r: ReactNode[] = [];
  for (let k = 0; k < points.length - 1; k++) {
    const [a, b] = [points[k], points[k + 1]];
    const t = texte.slice(a, b);
    const champ = champs.find(([x, y]) => x <= a && b <= y);
    const marque = entier || surlignes.some((s) => s.debut <= a && b <= s.fin);
    const sorte = champ ? lireJeton(t.slice(1, -1)).sorte : "";
    const classe = champ ? `etiquette-champ__corps modele-word__champ modele-word__champ--${sorte === "accord" ? "accord" : sorte === "inconnu" ? "inconnu" : "champ"}` : marque ? "modele-word__surligne" : "";
    r.push(<span key={a} data-debut={a} data-longueur={t.length} className={classe || undefined} title={champ ? (CHAMPS.find((c) => `«${c.nom}»` === t)?.aide ?? undefined) : undefined}>{t}</span>);
  }
  return <>{r}</>;
}

/** La bulle posée à l'endroit du clic. */
function BulleCible({ cible, onFermer, children }: { cible: Cible; onFermer: () => void; children: ReactNode }) {
  const boite = useRef<HTMLDivElement>(null);
  const [style, setStyle] = useState<CSSProperties>({ visibility: "hidden" });
  useLayoutEffect(() => {
    const b = boite.current?.getBoundingClientRect();
    if (!b) return;
    const r = cible.rect;
    const dessous = r.bottom + 8 + b.height < window.innerHeight || r.top - 8 - b.height < 0;
    setStyle({ top: dessous ? r.bottom + 8 : r.top - 8 - b.height, left: Math.max(8, Math.min(r.left, window.innerWidth - b.width - 8)) });
  }, [cible]);
  const fermer = useRef(onFermer);
  fermer.current = onFermer;
  useEffect(() => {
    const clic = (e: MouseEvent) => !boite.current?.contains(e.target as Node) && fermer.current();
    const touche = (e: KeyboardEvent) => e.key === "Escape" && fermer.current();
    // Le clic qui a ouvert la bulle ne doit pas la refermer aussitôt.
    const t = window.setTimeout(() => document.addEventListener("mousedown", clic), 0);
    document.addEventListener("keydown", touche);
    return () => {
      window.clearTimeout(t);
      document.removeEventListener("mousedown", clic);
      document.removeEventListener("keydown", touche);
    };
  }, []);
  return (
    <div ref={boite} className="bulle-champ bulle-champ--cible" role="dialog" aria-label="Choisir un champ" style={style}>
      {children}
    </div>
  );
}
