/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §TABLEUR-ALBERT — Version 0.118.0 : le volet « Demander à Albert ». On décrit ce qu'on veut ; Albert propose une
 * formule, notre moteur la vérifie et montre son résultat, et un clic l'écrit (§CLASSEUR-ASSISTANT). Albert ne
 * reçoit que la forme du classeur : le volet montre, à la demande, le texte exact qui part.
 *
 * Dans le navigateur, Albert est hors de portée : le volet l'explique, comme dans Rédiger (§POSTE-ALBERT-REDIGER).
 */
import { FormEvent, useEffect, useRef, useState } from "react";
import { expliquer } from "../../lib/calcul/expliquer";
import { decrire, Echange, lireReponse, messagesTableur, places, verifier, Verifiee } from "../../lib/classeur/assistant";
import { depuisFrancais } from "../../lib/classeur/jetons";
import { estErreur } from "../../lib/classeur/modele";
import { adresse, ecrirePlage, lettres } from "../../lib/classeur/refs";
import type { Session } from "../../lib/classeur/session";
import { appareilConcerne } from "../../lib/logiciel";
import { modeleAlbert } from "../../poste/albertPoste";
import { albertDiscuter, lireReglages } from "../../poste/pont";
import { BoutonOuvrirDansLogiciel } from "../OuvrirDansLogiciel";
import type { PriseGrille } from "./Grille";
import { VoletTableur } from "./Volets";

interface Tour extends Echange {
  n: number;
  feuille: string;
  /** La réponse d'Albert, sans les formules. */
  dit: string;
  propositions: Verifiee[];
  ecrites: number[];
}
type Etat = { nom: "pret" } | { nom: "attente"; quoi: string } | { nom: "erreur"; message: string } | { nom: "sans-cle" };

export function VoletAlbert({ s, prise, onFermer }: { s: Session; version: number; prise: React.RefObject<PriseGrille | null>; onFermer: () => void }) {
  const [question, setQuestion] = useState("");
  const [tours, setTours] = useState<Tour[]>([]);
  const [etat, setEtat] = useState<Etat>({ nom: "pret" });
  const essai = useRef(0);
  const champ = useRef<HTMLTextAreaElement>(null);
  const fin = useRef<HTMLDivElement>(null);
  useEffect(() => () => void essai.current++, []);
  useEffect(() => void champ.current?.focus(), []);
  // La dernière réponse en haut du volet, sans faire défiler la page.
  useEffect(() => {
    const corps = fin.current?.closest(".volet-tableur__corps");
    const cible = etat.nom === "pret" ? fin.current?.parentElement?.querySelector("article:last-of-type") : fin.current;
    if (corps && cible) corps.scrollTop += cible.getBoundingClientRect().top - corps.getBoundingClientRect().top - (etat.nom === "pret" ? 6 : 80);
  }, [tours.length, etat.nom]);

  const active = s.active;
  const enErreur = active?.f !== undefined && active.v !== undefined && active.v !== null && estErreur(active.v);
  const idees = [
    ...(enErreur ? [`Pourquoi ${adresse(s.ancre.l, s.ancre.c)} est-elle en erreur, et comment la corriger ?`] : active?.f !== undefined ? [`Peut-on écrire plus simplement la formule de ${adresse(s.ancre.l, s.ancre.c)} ?`] : []),
    "Quels calculs utiles faire avec ces colonnes ?",
  ];

  const demander = async (q: string) => {
    if (!q.trim() || etat.nom === "attente" || !s.valider()) return;
    const n = ++essai.current;
    const f = s.f;
    const ou = places(s.a.cl, f, s.ancre);
    const description = decrire(s.a.cl, f, s.ancre, ou);
    const avant = tours.map(({ question: a, reponse: b }) => ({ question: a, reponse: b }));
    setEtat({ nom: "attente", quoi: "Albert réfléchit" });
    try {
      if (!(await lireReglages()).cle_albert) return void (n === essai.current && setEtat({ nom: "sans-cle" }));
      const modele = await modeleAlbert();
      const lire = async (refus?: string) => {
        const r = lireReponse(await albertDiscuter(modele, messagesTableur(q, description, avant, refus)));
        return { texte: r.texte, xs: r.propositions.map((x) => verifier(s.a.moteur, s.a.cl, f, x, ou)) };
      };
      let r = await lire();
      if (n !== essai.current) return;
      if (r.xs.length && r.xs.every((x) => x.refus)) {
        setEtat({ nom: "attente", quoi: "Formule refusée par l'outil, second essai" });
        r = await lire(r.xs.map((x) => `${x.formule} : ${x.refus}`).join("\n"));
        if (n !== essai.current) return;
      }
      if (!r.texte && !r.xs.length) throw new Error("Albert n'a rien proposé. Reformulez votre demande.");
      setTours((t) => [...t, { n, feuille: f.id, question: q.trim(), reponse: [r.texte, ...r.xs.filter((x) => !x.refus).map((x) => x.formule)].join("\n"), propositions: r.xs, ecrites: [], dit: r.texte }]);
      setQuestion("");
      setEtat({ nom: "pret" });
    } catch (e) {
      if (n === essai.current) setEtat({ nom: "erreur", message: e instanceof Error ? e.message : String(e) });
    }
  };
  const envoyer = (e: FormEvent) => {
    e.preventDefault();
    void demander(question);
  };
  const ecrire = (t: Tour, i: number) => {
    if (!s.a.feuille(t.feuille)) return s.dire("La feuille de cette formule n'existe plus.");
    if (s.feuille !== t.feuille) s.aller(t.feuille);
    // La feuille a pu bouger depuis la réponse : on revérifie avant d'écrire.
    const x = t.propositions[i];
    const ou = { une: { l: x.ou.l1, c: x.ou.c1 }, ligne: x.parLigne ? { c: x.ou.c1, l1: x.ou.l1, l2: x.ou.l2 } : null };
    const y = verifier(s.a.moteur, s.a.cl, s.f, x, ou);
    if (y.refus) return s.dire(`La feuille a changé : ${y.refus}. Redemandez à Albert.`);
    if (s.ecrireProposee(y)) {
      setTours((ts) => ts.map((z) => (z === t ? { ...z, ecrites: [...z.ecrites, i] } : z)));
      s.dire(`Formule écrite en ${ecrirePlage(y.ou)}. Ctrl Z la retire.`, "info");
    }
    prise.current?.focus();
  };

  if (!__POSTE__) {
    return (
      <VoletTableur titre="Demander à Albert" onFermer={onFermer}>
        <p className="fr-text--sm">Albert, l'IA de l'État, propose des formules pour votre feuille, et l'outil les vérifie. Il passe par le <strong>logiciel pour Windows</strong> : son service refuse les appels venus d'une page web.</p>
        {appareilConcerne(navigator.userAgent, navigator.maxTouchPoints)
          ? <BoutonOuvrirDansLogiciel classe="fr-btn fr-btn--sm">Ouvrir ce classeur dans le logiciel</BoutonOuvrirDansLogiciel>
          : <a className="fr-link fr-link--sm" href="#/aide/installer/logiciel">Le logiciel pour Windows</a>}
        <p className="volet-forme__ou volet-albert__sans">Sans Albert, l'outil comprend déjà des phrases simples : écrivez « = moyenne CM2 si commune = Dreux » dans une case.</p>
      </VoletTableur>
    );
  }
  return (
    <VoletTableur titre="Demander à Albert" onFermer={onFermer}>
      <div className="volet-albert">
        {!tours.length && etat.nom === "pret" && <p className="volet-forme__ou">Dites ce que vous voulez calculer, avec les titres de vos colonnes. L'outil vérifie chaque formule avant de vous la montrer.</p>}
        {tours.map((t) => (
          <article key={t.n} className="volet-albert__tour">
            <p className="volet-albert__question">{t.question}</p>
            {t.dit && <p className="volet-albert__reponse">{t.dit}</p>}
            {t.propositions.map((x, i) => (x.refus ? (
              <div key={i} className="a-nettoyer volet-albert__refusee">
                <p><b>Formule écartée</b> : {x.refus}.</p>
                <p className="a-nettoyer__exemple"><code>{x.formule}</code></p>
              </div>
            ) : (
              <div key={i} className="a-nettoyer">
                <p className="volet-albert__formule"><code>{x.formule}</code></p>
                <p>{x.explication || expliquer(depuisFrancais(x.formule.slice(1)))}</p>
                <p>{x.parLigne ? `Ligne ${x.ou.l1 + 1}` : "Résultat"} : <b>{x.resultat || "(vide)"}</b></p>
                {x.prudence && <p className="volet-albert__prudence"><span className="fr-icon-warning-line fr-icon--sm" aria-hidden="true" /> {x.prudence}</p>}
                {!s.lectureSeule && (t.ecrites.includes(i)
                  ? <p className="est-bon"><span className="fr-icon-check-line fr-icon--sm" aria-hidden="true" /> Écrite en {ecrirePlage(x.ou)}</p>
                  : <button type="button" className={`fr-btn fr-btn--sm${i ? " fr-btn--tertiary" : ""}`} onClick={() => ecrire(t, i)}>{x.parLigne ? `Remplir la colonne ${lettres(x.ou.c1)}` : `Écrire en ${adresse(x.ou.l1, x.ou.c1)}`}</button>)}
              </div>
            )))}
          </article>
        ))}
        {etat.nom === "attente" && (
          <div className="albert albert--attente" role="status">
            <span className="albert__onde" aria-hidden="true" />
            <span>{etat.quoi}…</span>
            <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline" onClick={() => { essai.current++; setEtat({ nom: "pret" }); }}>Arrêter</button>
          </div>
        )}
        {etat.nom === "erreur" && <div className="fr-alert fr-alert--error fr-alert--sm" role="alert"><p>{etat.message}</p></div>}
        {etat.nom === "sans-cle" && (
          <div className="fr-alert fr-alert--info fr-alert--sm">
            <p>Ajoutez d'abord votre clé Albert : <strong>Paramètres</strong> (l'écrou), en haut à droite. <a href="#/aide/installer/albert">Où la trouver</a></p>
          </div>
        )}
        <div ref={fin} />
      </div>
      <form className="volet-albert__demande" onSubmit={envoyer}>
        {etat.nom !== "attente" && !question && !tours.length && (
          <div className="volet-albert__idees">{idees.map((t) => <button key={t} type="button" onClick={() => void demander(t)}>{t}</button>)}</div>
        )}
        <label className="fr-label" htmlFor="albert-tableur">Votre demande</label>
        <textarea id="albert-tableur" ref={champ} className="fr-input" rows={tours.length ? 2 : 3} maxLength={1500} placeholder="Ex. : la moyenne d'élèves par classe des écoles primaires" value={question} onChange={(e) => setQuestion(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void demander(question); } }} />
        <button type="submit" className="fr-btn fr-btn--sm" disabled={!question.trim() || etat.nom === "attente"}>Demander</button>
        <details className="volet-albert__envoi">
          <summary>Ce qu'Albert reçoit</summary>
          <p>Votre demande, la liste des fonctions de l'outil et ce texte. Jamais le contenu de vos cases.</p>
          <pre>{decrire(s.a.cl, s.f, s.ancre, places(s.a.cl, s.f, s.ancre))}</pre>
        </details>
      </form>
    </VoletTableur>
  );
}
