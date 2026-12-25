/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §TABLEUR-VERIFIER — Version 0.116.0 : le volet « Résumer et vérifier ». La colonne où l'on est, en un coup d'œil ;
 * ce qui gêne les calculs, avec un exemple avant et après ; les formules qui détonnent. Un clic corrige, Ctrl Z défait.
 */
import { useMemo } from "react";
import { montrer } from "../../lib/classeur/formats";
import { adresse, ecrirePlage } from "../../lib/classeur/refs";
import type { Session } from "../../lib/classeur/session";
import { aCote, doublons, GenreNettoyage, Nettoyage, nettoyages, Resume, resumer, suspectes } from "../../lib/classeur/verifier";
import type { PriseGrille } from "./Grille";
import { VoletTableur } from "./Volets";

const NETTOYER: Record<GenreNettoyage, { un: string; des: string; geste: string; fait: string }> = {
  espaces: { un: "case avec des espaces en trop", des: "cases avec des espaces en trop", geste: "Retirer", fait: "Espaces en trop retirés" },
  nombres: { un: "nombre écrit comme du texte", des: "nombres écrits comme du texte", geste: "Convertir", fait: "Textes convertis en nombres" },
  dates: { un: "date écrite comme du texte", des: "dates écrites comme du texte", geste: "Convertir", fait: "Textes convertis en dates" },
  casse: { un: "nom tout en majuscules", des: "noms tout en majuscules", geste: "Récrire", fait: "Majuscules récrites" },
};
const nb = (n: number) => n.toLocaleString("fr-FR");
/** Les espaces en trop ne se voient pas : un point les montre. */
const espaces = (t: string) => t.replace(/^\s+|\s+$|\s{2,}/g, (x) => "·".repeat(x.length));

function Chiffres({ r }: { r: Resume }) {
  const x = r.chiffres;
  if (!x) return null;
  const dire = (v: number) => (x.fmt && x.fmt !== "General" ? montrer(v, x.fmt).t : (Math.round(v * 100) / 100).toLocaleString("fr-FR"));
  const haut = Math.max(1, ...x.tranches.map((t) => t.n));
  return (
    <>
      <dl className="resume-chiffres">
        {!x.date && <><div><dt>Somme</dt><dd>{dire(x.somme)}</dd></div><div><dt>Moyenne</dt><dd>{dire(x.moyenne)}</dd></div></>}
        <div><dt title="Autant de valeurs au-dessus qu'en dessous">Médiane</dt><dd>{dire(x.mediane)}</dd></div>
        <div><dt>{x.date ? "Première" : "Plus petit"}</dt><dd>{dire(x.min)}</dd></div>
        <div><dt>{x.date ? "Dernière" : "Plus grand"}</dt><dd>{dire(x.max)}</dd></div>
      </dl>
      {x.tranches.length > 0 && (
        <div className="resume-tranches" role="img" aria-label={`Répartition : ${x.tranches.map((t) => `${t.n} de ${dire(t.de)} à ${dire(t.a)}`).join(", ")}`}>
          {x.tranches.map((t) => <span key={t.de} title={`${nb(t.n)} de ${dire(t.de)} à ${dire(t.a)}`}><i style={{ height: `${(100 * t.n) / haut}%` }} /></span>)}
        </div>
      )}
    </>
  );
}

export function VoletVerifier({ s, version, prise, onFermer }: { s: Session; version: number; prise: React.RefObject<PriseGrille | null>; onFermer: () => void }) {
  const { f } = s;
  // Pendant une saisie, rien ne bouge : on relit la feuille quand elle est validée.
  const z = s.zone;
  const zone = `${f.id}|${ecrirePlage(z.donnees)}|${z.titres}|${s.a.version}`;
  const resume = useMemo(() => resumer(f, z, s.ancre.c), [zone, s.ancre.c, version]); // eslint-disable-line react-hooks/exhaustive-deps
  const { net, doubles, gene } = useMemo(() => {
    const d = doublons(f, z);
    return { net: nettoyages(f, z), doubles: d, gene: d.length ? aCote(f, d, z.donnees) : "" };
  }, [zone]); // eslint-disable-line react-hooks/exhaustive-deps
  const etranges = useMemo(() => suspectes(f), [f.id, s.a.version]); // eslint-disable-line react-hooks/exhaustive-deps
  const surs = net.filter((x) => x.genre !== "casse");
  const agir = (fn: () => void) => () => {
    if (s.valider()) fn();
    prise.current?.focus();
  };
  const nettoyer = (xs: Nettoyage[], quoi: string) => agir(() => {
    s.nettoyer(xs, quoi);
    s.dire(`${quoi}. Ctrl Z défait tout.`, "info");
  });
  return (
    <VoletTableur titre="Résumer et vérifier" onFermer={onFermer}>
      <section className="volet-verifier" aria-label="Résumé de la colonne">
        <h3>{resume ? resume.titre : "La colonne"}</h3>
        {!resume ? <p className="volet-forme__ou">Placez-vous dans une colonne remplie pour voir son résumé.</p> : (
          <>
            <p className="volet-forme__ou">{nb(resume.total - resume.vides)} case{resume.total - resume.vides > 1 ? "s remplies" : " remplie"}{resume.vides ? `, ${nb(resume.vides)} vide${resume.vides > 1 ? "s" : ""}` : ""}, {nb(resume.differentes)} valeur{resume.differentes > 1 ? "s différentes" : ""}{resume.erreurs ? `, ${nb(resume.erreurs)} erreur${resume.erreurs > 1 ? "s" : ""}` : ""}.</p>
            <Chiffres r={resume} />
            {!resume.chiffres && resume.frequentes.length > 0 && (
              <ul className="resume-frequentes">
                {resume.frequentes.map((x) => <li key={x.t}><span title={x.t}>{x.t}</span><b>{nb(x.n)}</b><i style={{ width: `${(100 * x.n) / resume.frequentes[0].n}%` }} /></li>)}
              </ul>
            )}
          </>
        )}
      </section>
      <section className="volet-verifier" aria-label="À nettoyer">
        <h3>À nettoyer <small>{ecrirePlage(z.donnees)}</small></h3>
        {!net.length && !doubles.length && <p className="volet-forme__ou est-bon"><span className="fr-icon-check-line fr-icon--sm" aria-hidden="true" /> Rien à signaler dans ces cases.</p>}
        {net.map((x) => {
          const d = NETTOYER[x.genre];
          return (
            <div key={x.genre} className="a-nettoyer">
              <p><b>{nb(x.d.length)}</b> {x.d.length > 1 ? d.des : d.un}</p>
              {x.exemples.slice(0, 2).map((e) => <p key={e.ou} className="a-nettoyer__exemple"><small>{e.ou}</small> <del>{espaces(e.avant)}</del> <span aria-hidden="true">→</span> <ins>{e.apres}</ins></p>)}
              {!s.lectureSeule && <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary" onClick={nettoyer([x], d.fait)}>{d.geste}</button>}
            </div>
          );
        })}
        {surs.length > 1 && !s.lectureSeule && <button type="button" className="fr-btn fr-btn--sm" onClick={nettoyer(surs, "Nettoyage fait")}>Tout corriger{surs.length < net.length ? ", sauf les majuscules" : ""}</button>}
        {doubles.length > 0 && (
          <div className="a-nettoyer">
            <p><b>{nb(doubles.length)}</b> ligne{doubles.length > 1 ? "s répètent" : " répète"} une ligne plus haut</p>
            <p className="a-nettoyer__exemple"><small>Ligne{doubles.length > 1 ? "s" : ""} {doubles.slice(0, 8).map((l) => l + 1).join(", ")}{doubles.length > 8 ? "…" : ""}</small></p>
            {!s.lectureSeule && <>
              <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary" onClick={agir(() => s.dedoublonner(doubles, false))}>Surligner</button>
              <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary" disabled={Boolean(gene)} title={gene ? `Ces lignes portent aussi autre chose à côté (${gene}) : les supprimer l'emporterait.` : undefined} onClick={agir(() => s.dedoublonner(doubles, true))}>Supprimer</button>
            </>}
          </div>
        )}
      </section>
      <section className="volet-verifier" aria-label="Formules à vérifier">
        <h3>Formules à vérifier <small>toute la feuille</small></h3>
        {!etranges.length && <p className="volet-forme__ou est-bon"><span className="fr-icon-check-line fr-icon--sm" aria-hidden="true" /> Aucune formule ne détonne.</p>}
        <ul className="cases-trouvees">
          {etranges.slice(0, 50).map((x) => (
            <li key={`${x.l}:${x.c}`} className="formule-suspecte">
              <button type="button" onClick={agir(() => s.choisir({ l: x.l, c: x.c }))}><small>{adresse(x.l, x.c)}</small>{x.texte}</button>
              {x.correction !== undefined && !s.lectureSeule && <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary" onClick={agir(() => { s.choisir({ l: x.l, c: x.c }); s.corriger(x); })}>Corriger</button>}
            </li>
          ))}
        </ul>
      </section>
    </VoletTableur>
  );
}
