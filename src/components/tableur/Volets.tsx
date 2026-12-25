/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §TABLEUR-VOLETS — Version 0.111.0 : ce qui s'ouvre à droite de la grille sans la cacher, pour qu'on puisse
 * continuer à choisir des cases : les fonctions, les règles de saisie, la mise en forme conditionnelle, et la
 * recherche.
 */
import { FormEvent, ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { chercherFonctions, FAMILLES_FONCTIONS, FicheFonction } from "../../lib/calcul/catalogue";
import { depuisFrancais, nomDeFeuille, versFrancais } from "../../lib/classeur/jetons";
import { montrer } from "../../lib/classeur/formats";
import type { RegleMfc, Style, Validation } from "../../lib/classeur/modele";
import { chercher, utile, valeurDe } from "../../lib/classeur/parcourir";
import { regleEn } from "../../lib/classeur/controler";
import type { Op } from "../../lib/classeur/operations";
import { relire } from "../../lib/classeur/guide";
import { lireSaisie } from "../../lib/classeur/saisie";
import { adresse, ecrirePlage, Plage, seCroisent } from "../../lib/classeur/refs";
import type { Session } from "../../lib/classeur/session";
import { Signature } from "./ChampFormule";
import type { PriseGrille } from "./Grille";

export function VoletTableur({ titre, onFermer, children }: { titre: string; onFermer: () => void; children: ReactNode }) {
  return (
    <aside className="volet-tableur" aria-label={titre} onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); onFermer(); } }}>
      <div className="volet-tableur__tete">
        <h2>{titre}</h2>
        <button type="button" className="ruban__bouton fr-icon-close-line fr-icon--sm" title="Fermer (Échap)" aria-label="Fermer" onClick={onFermer} />
      </div>
      <div className="volet-tableur__corps">{children}</div>
    </aside>
  );
}

/** §TABLEUR-FONCTIONS — Trouver une fonction par ce qu'elle fait, et l'écrire dans la case. */
export function VoletFonctions({ s, prise, onFermer }: { s: Session; prise: React.RefObject<PriseGrille | null>; onFermer: () => void }) {
  const [mots, setMots] = useState("");
  const [ouverte, setOuverte] = useState("");
  const trouvees = useMemo(() => chercherFonctions(mots), [mots]);
  const prendre = (f: FicheFonction) => {
    if (s.saisie?.texte.startsWith("=")) {
      const { texte, curseur } = s.saisie;
      s.taper(`${texte.slice(0, curseur)}${f.nom}(${texte.slice(curseur)}`, curseur + f.nom.length + 1);
    } else if (s.valider()) s.commencer(`=${f.nom}(`);
    prise.current?.focus();
  };
  const une = (f: FicheFonction) => (
    <li key={f.nom} className={ouverte === f.nom ? "est-ouverte" : undefined}>
      <button type="button" aria-expanded={ouverte === f.nom} onClick={() => setOuverte(ouverte === f.nom ? "" : f.nom)} onDoubleClick={() => prendre(f)}>
        <strong>{f.nom}</strong><span>{f.aide}</span>
      </button>
      {ouverte === f.nom && (
        <div>
          <Signature f={f} rang={-1} />
          <button type="button" className="fr-btn fr-btn--sm" disabled={s.lectureSeule} onMouseDown={(e) => e.preventDefault()} onClick={() => prendre(f)}>Écrire en {s.saisie ? adresse(s.saisie.l, s.saisie.c) : adresse(s.ancre.l, s.ancre.c)}</button>
        </div>
      )}
    </li>
  );
  return (
    <VoletTableur titre="Fonctions" onFermer={onFermer}>
      <input className="fr-input" type="search" autoFocus aria-label="Que voulez-vous calculer ?" placeholder="Que voulez-vous calculer ?" value={mots} onChange={(e) => setMots(e.target.value)} />
      <p className="fr-text--xs texte-discret fr-my-1v">{mots ? "Un ou deux mots suffisent : « compter condition », « date mois », « chercher »." : "Choisissez une fonction, puis montrez les cases à la souris : l'outil écrit les adresses et vous guide."}</p>
      {mots ? <ul className="liste-fonctions">{trouvees.slice(0, 60).map(une)}{!trouvees.length && <li className="texte-discret fr-text--sm">Aucune fonction ne répond à ces mots.</li>}</ul>
        : FAMILLES_FONCTIONS.map((n, i) => (
          <details key={n} open={i === 0} className="famille-fonctions"><summary>{n}</summary><ul className="liste-fonctions">{trouvees.filter((f) => f.famille === n).map(une)}</ul></details>
        ))}
    </VoletTableur>
  );
}

/** Une borne tapée (« 24 », « 01/09/2026 », « =B2 »), dans l'écriture du classeur ; null si elle est fausse. */
function borne(t: string, texte = false): string | null {
  if (t.trim().startsWith("=")) {
    const r = relire(t.trim());
    return "faute" in r ? null : depuisFrancais(r.texte.slice(1));
  }
  const v = lireSaisie(t.trim()).v;
  if (typeof v === "number") return String(v);
  return texte ? `"${t.trim().replace(/"/g, '""')}"` : null;
}
function direBorne(f: string | undefined, fmt?: string): string {
  if (f === undefined) return "";
  if (f !== "" && Number.isFinite(Number(f))) return montrer(Number(f), fmt).t;
  const m = /^"([\s\S]*)"$/.exec(f);
  return m ? m[1].replace(/""/g, '"') : `=${versFrancais(f).replace(/^=/, "")}`;
}

const TYPES: [string, string][] = [["list", "une liste de choix"], ["whole", "un nombre entier"], ["decimal", "un nombre"], ["date", "une date"], ["textLength", "un texte d'une longueur donnée"], ["custom", "ce que dit une formule"]];
const BORNES: [string, string][] = [["between", "entre"], ["notBetween", "en dehors de"], ["equal", "égal à"], ["notEqual", "différent de"], ["greaterThanOrEqual", "au moins"], ["lessThanOrEqual", "au plus"], ["greaterThan", "plus grand que"], ["lessThan", "plus petit que"]];

/** §TABLEUR-REGLE-SAISIE — La liste déroulante, et les autres règles de saisie. */
export function VoletSaisie({ s, onFermer }: { s: Session; onFermer: () => void }) {
  // Pendant qu'on montre les cases où sont les choix, la règle reste celle des cases de départ.
  const [fige, setFige] = useState<Depart | null>(null);
  const montrer_ = (oui: boolean) => {
    if (oui) return setFige({ f: s.feuille, plage: s.plage, autres: s.autres, ou: s.ou, cle: `${s.feuille}:${s.ou}` });
    if (!fige) return;
    setFige(null);
    s.aller(fige.f);
    s.choisirPlage(fige.plage);
    s.autres = fige.autres;
    s.changer();
  };
  return <VoletTableur titre="Liste et règles de saisie" onFermer={() => { montrer_(false); onFermer(); }}><FormeSaisie key={fige?.cle ?? `${s.feuille}:${s.ou}`} s={s} fige={fige} onMontrer={montrer_} /></VoletTableur>;
}
interface Depart {
  f: string;
  plage: Plage;
  autres: Plage[];
  ou: string;
  cle: string;
}
function FormeSaisie({ s, fige, onMontrer }: { s: Session; fige: Depart | null; onMontrer: (oui: boolean) => void }) {
  const [ou] = useState(s.ou);
  const [r] = useState(() => { const x = regleEn(s.f, s.ancre.l, s.ancre.c); return x?.forme ? undefined : x; });
  // Les cases choisies pendant qu'on montre deviennent la source de la liste.
  const montree = fige ? `${nomDeFeuille(s.f.nom)}!${ecrirePlage(utile(s.f, s.plage)).replace(/([A-Z]+)(\d+)/g, "$$$1$$$2")}` : "";
  useEffect(() => {
    if (fige && montree && `${s.feuille}:${s.ou}` !== fige.cle) setPlage(montree);
  }, [montree]); // eslint-disable-line react-hooks/exhaustive-deps
  const directe = r?.type === "list" ? /^"([\s\S]*)"$/.exec(r.f1 ?? "") : null;
  const [type, setType] = useState(r && TYPES.some(([k]) => k === r.type) ? r.type : "list");
  const [choix, setChoix] = useState(directe ? directe[1].split(/[,;]/).map((x) => x.trim()).join("\n") : "");
  const [source, setSource] = useState<"choix" | "plage">(r?.type === "list" && !directe ? "plage" : "choix");
  const [plage, setPlage] = useState(r?.type === "list" && !directe && r.f1 ? versFrancais(r.f1).replace(/^=/, "") : "");
  const [op, setOp] = useState(r?.op ?? "between");
  const fmt = type === "date" ? "dd/mm/yyyy" : undefined;
  const [a, setA] = useState(r && r.type !== "list" ? direBorne(r.f1, r.type === "date" ? "dd/mm/yyyy" : undefined) : "");
  const [b, setB] = useState(r?.f2 ? direBorne(r.f2, fmt) : "");
  const [stricte, setStricte] = useState(r ? r.erreur !== false && r.erreur !== undefined : true);
  const [message, setMessage] = useState(r?.erreur ? (r.erreur.texte ?? "") : "");
  const [faute, setFaute] = useState("");
  const deux = op === "between" || op === "notBetween";
  const poser = (e: FormEvent) => {
    e.preventDefault();
    setFaute("");
    onMontrer(false);
    const base = { videPermis: true, erreur: stricte ? { genre: "stop", ...(message.trim() ? { texte: message.trim().slice(0, 225) } : {}) } : (false as const) };
    let v: Omit<Validation, "plages">;
    if (type === "list") {
      let f1: string;
      if (source === "choix") {
        const xs = [...new Set(choix.split(/\n/).map((x) => x.trim()).filter(Boolean))];
        if (!xs.length) return setFaute("Écrivez au moins un choix.");
        if (xs.some((x) => /[,;"]/.test(x))) return setFaute("Un choix ne peut contenir ni virgule, ni point-virgule, ni guillemet. Écrivez les choix dans des cases, et prenez la liste « dans des cases ».");
        if (xs.join(",").length > 255) return setFaute("Excel n'accepte pas plus de 255 caractères ici. Écrivez les choix dans des cases, et prenez la liste « dans des cases ».");
        f1 = `"${xs.join(",")}"`;
      } else {
        const t = relire(`=${plage.trim().replace(/^=/, "")}`);
        if (!plage.trim() || "faute" in t) return setFaute("Montrez les cases où se trouvent les choix.");
        f1 = depuisFrancais(t.texte.slice(1));
      }
      v = { type, f1, ...base };
    } else if (type === "custom") {
      const f1 = a.trim().startsWith("=") ? borne(a) : null;
      if (!f1) return setFaute("Écrivez une formule qui commence par « = » et donne VRAI quand la saisie est bonne.");
      v = { type, f1, ...base };
    } else {
      const f1 = borne(a);
      const f2 = deux ? borne(b) : undefined;
      if (f1 === null || f2 === null) return setFaute(type === "date" ? "Écrivez des dates, comme 01/09/2026." : "Écrivez des nombres.");
      v = { type, op, f1, ...(f2 !== undefined ? { f2 } : {}), ...base };
    }
    s.regleSaisie(v);
    s.dire(type === "list" ? `Liste déroulante posée en ${s.ou}.` : `Règle posée en ${s.ou}.`, "info");
  };
  return (
    <form className="volet-forme" onSubmit={poser}>
      <p className="volet-forme__ou">Pour <strong>{ou}</strong></p>
      <label className="fr-label">N'accepter que
        <select className="fr-select" value={type} onChange={(e) => { setType(e.target.value); setA(""); setB(""); }}>{TYPES.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select>
      </label>
      {type === "list" ? <>
        <div className="ruban__bascule" role="group" aria-label="Où sont les choix">
          <button type="button" className={source === "choix" ? "est-actif" : ""} aria-pressed={source === "choix"} onClick={() => setSource("choix")}>Écrits ici</button>
          <button type="button" className={source === "plage" ? "est-actif" : ""} aria-pressed={source === "plage"} onClick={() => setSource("plage")}>Dans des cases</button>
        </div>
        {source === "choix" ? (
          <label className="fr-label">Les choix, un par ligne<textarea className="fr-input" rows={6} value={choix} onChange={(e) => setChoix(e.target.value)} placeholder={"Oui\nNon\nÀ vérifier"} /></label>
        ) : (
          <div>
            <label className="fr-label">Où sont les choix<input className="fr-input" value={plage} placeholder="Seuils!$A$2:$A$12" onChange={(e) => setPlage(e.target.value)} /></label>
            <button type="button" className={`fr-btn fr-btn--sm fr-btn--secondary fr-mt-1w${fige ? " fr-icon-check-line fr-btn--icon-left" : ""}`} onClick={() => onMontrer(!fige)}>{fige ? "C'est cette plage" : "Montrer les cases"}</button>
            {fige && <p className="fr-hint-text fr-mt-1v">Choisissez les cases dans la grille, sur n'importe quelle feuille.</p>}
          </div>
        )}
      </> : type === "custom" ? (
        <label className="fr-label">Formule<span className="fr-hint-text">Écrite pour la première case : {`=NBCAR(${adresse(s.plage.l1, s.plage.c1)})=8`}</span><input className="fr-input" value={a} onChange={(e) => setA(e.target.value)} /></label>
      ) : <>
        <label className="fr-label">Condition<select className="fr-select" value={op} onChange={(e) => setOp(e.target.value)}>{BORNES.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
        <div className="volet-forme__bornes">
          <input className="fr-input" aria-label={deux ? "De" : "Valeur"} value={a} onChange={(e) => setA(e.target.value)} />
          {deux && <><span>et</span><input className="fr-input" aria-label="À" value={b} onChange={(e) => setB(e.target.value)} /></>}
        </div>
      </>}
      <div className="fr-checkbox-group fr-checkbox-group--sm">
        <input type="checkbox" id="vs-stricte" checked={stricte} onChange={(e) => setStricte(e.target.checked)} />
        <label className="fr-label" htmlFor="vs-stricte">Refuser toute autre saisie</label>
      </div>
      {stricte && <label className="fr-label">Message en cas de refus (facultatif)<input className="fr-input" value={message} onChange={(e) => setMessage(e.target.value)} /></label>}
      {faute && <p className="fr-error-text" role="alert">{faute}</p>}
      <div className="filtre-colonne__pied">
        <button type="submit" className="fr-btn fr-btn--sm" disabled={s.lectureSeule}>{r ? "Remplacer la règle" : "Poser la règle"}</button>
        {r && <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline" disabled={s.lectureSeule} onClick={() => s.regleSaisie(null)}>Retirer</button>}
      </div>
    </form>
  );
}

/** Les allures proposées : un fond clair, un texte foncé, lisibles l'un sur l'autre. */
const ALLURES: [string, Style][] = [
  ["Rouge", { fond: "FFE9E9", coul: "CE0500" }], ["Orange", { fond: "FFE9E6", coul: "B34000" }], ["Jaune", { fond: "FEECC2", coul: "716043" }],
  ["Vert", { fond: "B8FEC9", coul: "18753C" }], ["Bleu", { fond: "E8EDFF", coul: "0063CB" }], ["Gras", { gras: true }], ["Gris barré", { coul: "929292", barre: true }],
];
const CAS: [string, string][] = [
  ["greaterThan", "le nombre est plus grand que"], ["lessThan", "le nombre est plus petit que"], ["between", "le nombre est entre"], ["equal", "la case vaut"], ["notEqual", "la case ne vaut pas"],
  ["containsText", "le texte contient"], ["duplicateValues", "la valeur est en double"], ["containsBlanks", "la case est vide"], ["top", "c'est l'un des plus grands"], ["bottom", "c'est l'un des plus petits"],
  ["expression", "une formule est vraie"], ["colorScale", "toujours : un dégradé, du plus petit au plus grand"], ["dataBar", "toujours : une barre de la longueur du nombre"],
];
const DEGRADES: [string, string[]][] = [["Blanc vers bleu", ["FFFFFF", "6A6AF4"]], ["Blanc vers vert", ["FFFFFF", "68A532"]], ["Vert, jaune, rouge", ["88FDAA", "FEEBD0", "FFBDBD"]], ["Rouge, jaune, vert", ["FFBDBD", "FEEBD0", "88FDAA"]]];

/** Une règle, dite en français. */
function direRegle(r: RegleMfc): string {
  const [a, b] = [direBorne(r.formules[0]), direBorne(r.formules[1])];
  if (r.type === "cellIs") return r.op === "between" ? `entre ${a} et ${b}` : r.op === "notBetween" ? `en dehors de ${a} à ${b}` : `${{ greaterThan: "plus grand que", lessThan: "plus petit que", greaterThanOrEqual: "au moins", lessThanOrEqual: "au plus", equal: "égal à", notEqual: "différent de" }[r.op ?? ""] ?? ""} ${a}`;
  if (r.type === "expression") return `si ${a}`;
  if (r.type === "top10") return `les ${r.autres?.rank ?? 10}${r.autres?.percent === "1" ? " %" : ""} plus ${r.autres?.bottom === "1" ? "petits" : "grands"}`;
  const t = r.autres?.text ?? "";
  return { containsText: `contient « ${t} »`, notContainsText: `ne contient pas « ${t} »`, beginsWith: `commence par « ${t} »`, endsWith: `finit par « ${t} »`, duplicateValues: "valeur en double", uniqueValues: "valeur unique", containsBlanks: "case vide", notContainsBlanks: "case remplie", containsErrors: "case en erreur", notContainsErrors: "case sans erreur", aboveAverage: r.autres?.aboveAverage === "0" ? "sous la moyenne" : "au-dessus de la moyenne", colorScale: "dégradé de couleurs", dataBar: "barre de données", iconSet: "jeu d'icônes (gardé, non affiché ici)", timePeriod: "selon la date" }[r.type] ?? "règle d'Excel, gardée telle quelle";
}

/** §TABLEUR-REGLES-ALLURE — La mise en forme conditionnelle : les règles des cases choisies, et une nouvelle. */
export function VoletRegles({ s, onFermer }: { s: Session; onFermer: () => void }) {
  const [cas, setCas] = useState("greaterThan");
  const [a, setA] = useState("");
  const [b, setB] = useState("");
  const [allure, setAllure] = useState(0);
  const [degrade, setDegrade] = useState(0);
  const [faute, setFaute] = useState("");
  const f = s.f;
  const ps = s.plages;
  const regles = f.mfc.flatMap((m, i) => m.regles.map((r, j) => ({ m, r, i, j }))).sort((x, y) => x.r.priorite - y.r.priorite);
  const ici = regles.filter((x) => x.m.plages.some((p) => ps.some((q) => seCroisent(p, q))));
  const ailleurs = regles.filter((x) => !ici.includes(x));
  const rangs = cas === "top" || cas === "bottom";
  const visuel = cas === "colorScale" || cas === "dataBar";
  const sansValeur = visuel || cas === "duplicateValues" || cas === "containsBlanks";
  const premiere = adresse(Math.min(...ps.map((p) => p.l1)), Math.min(...ps.map((p) => p.c1)));
  const poser = (e: FormEvent) => {
    e.preventDefault();
    setFaute("");
    const st = { s: ALLURES[allure][1] };
    if (cas === "colorScale") {
      const couleurs = DEGRADES[degrade][1];
      return s.regleAllure({ type: "colorScale", formules: [], couleurs, bornes: couleurs.length === 2 ? [{ type: "min" }, { type: "max" }] : [{ type: "min" }, { type: "percentile", val: "50" }, { type: "max" }] });
    }
    if (cas === "dataBar") return s.regleAllure({ type: "dataBar", formules: [], couleurs: ["6A6AF4"], bornes: [{ type: "min" }, { type: "max" }] });
    if (cas === "duplicateValues") return s.regleAllure({ type: cas, formules: [], ...st });
    if (cas === "containsBlanks") return s.regleAllure({ type: cas, formules: [`LEN(TRIM(${premiere}))=0`], ...st });
    if (cas === "containsText") {
      if (!a.trim()) return setFaute("Écrivez le texte à repérer.");
      return s.regleAllure({ type: cas, op: cas, formules: [`NOT(ISERROR(SEARCH("${a.trim().replace(/"/g, '""')}",${premiere})))`], autres: { text: a.trim() }, ...st });
    }
    if (rangs) {
      const n = Math.round(Number(a || 10));
      if (!(n >= 1 && n <= 1000)) return setFaute("Écrivez combien de cases repérer, entre 1 et 1 000.");
      return s.regleAllure({ type: "top10", formules: [], autres: { rank: String(n), ...(cas === "bottom" ? { bottom: "1" } : {}) }, ...st });
    }
    const texte = cas === "equal" || cas === "notEqual";
    const f1 = cas === "expression" && !a.trim().startsWith("=") ? null : a.trim() || texte ? borne(a, texte) : null;
    const f2 = cas === "between" ? borne(b) : undefined;
    if (f1 === null || f2 === null) return setFaute(cas === "expression" ? `Écrivez une formule qui commence par « = », comme =$B${premiere.replace(/\D/g, "")}>24.` : "Écrivez un nombre, une date, ou une formule qui commence par « = ».");
    s.regleAllure(cas === "expression" ? { type: "expression", formules: [f1], ...st } : { type: "cellIs", op: cas, formules: [f1, ...(f2 !== undefined ? [f2] : [])], ...st });
  };
  const ligne = (x: (typeof regles)[number]) => (
    <li key={`${x.i}-${x.j}`}>
      <span className="regle-allure__apercu" style={{ background: x.r.type === "colorScale" ? `linear-gradient(90deg, ${(x.r.couleurs ?? []).map((c) => `#${c}`).join(", ")})` : x.r.type === "dataBar" ? `linear-gradient(90deg, #${x.r.couleurs?.[0] ?? "6A6AF4"} 60%, #fff 60%)` : x.r.s?.fond ? `#${x.r.s.fond}` : "#fff", color: x.r.s?.coul ? `#${x.r.s.coul}` : "#161616", fontWeight: x.r.s?.gras ? 700 : undefined, textDecoration: x.r.s?.barre ? "line-through" : undefined }}>{x.r.type === "colorScale" || x.r.type === "dataBar" ? "" : "Ab"}</span>
      <button type="button" className="regle-allure__dite" title="Choisir ces cases" onClick={() => s.choisirPlage(x.m.plages[0])}><span>{direRegle(x.r)}</span><small>{x.m.plages.map(ecrirePlage).join(" ; ")}</small></button>
      {!s.lectureSeule && <button type="button" className="ruban__bouton fr-icon-delete-bin-line fr-icon--sm" title="Retirer cette règle" aria-label={`Retirer la règle : ${direRegle(x.r)}`} onClick={() => s.retirerRegle(x.i, x.j)} />}
    </li>
  );
  return (
    <VoletTableur titre="Mise en forme conditionnelle" onFermer={onFermer}>
      {ici.length > 0 && <><h3>Règles sur ces cases</h3><ul className="regles-allure">{ici.map(ligne)}</ul></>}
      {!s.lectureSeule && (
        <form className="volet-forme" onSubmit={poser}>
          <h3>Nouvelle règle</h3>
          <p className="volet-forme__ou">Pour <strong>{s.ou}</strong> (choisissez les cases dans la grille)</p>
          <label className="fr-label">Mettre en valeur quand<select className="fr-select" value={cas} onChange={(e) => { setCas(e.target.value); setFaute(""); }}>{CAS.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
          {!sansValeur && (
            <div className="volet-forme__bornes">
              <input className="fr-input" aria-label={rangs ? "Combien" : cas === "expression" ? "Formule" : "Valeur"} placeholder={rangs ? "10" : cas === "expression" ? `=$B${premiere.replace(/\D/g, "")}>24` : ""} value={a} onChange={(e) => setA(e.target.value)} />
              {cas === "between" && <><span>et</span><input className="fr-input" aria-label="Et" value={b} onChange={(e) => setB(e.target.value)} /></>}
            </div>
          )}
          {cas === "expression" && <p className="fr-hint-text">Écrite pour la première case ({premiere}). Un $ devant la lettre fixe la colonne : la ligne entière peut ainsi changer de couleur.</p>}
          {cas === "colorScale" ? (
            <div className="allures-regles" role="radiogroup" aria-label="Dégradé">{DEGRADES.map(([n, c], i) => <button key={n} type="button" role="radio" aria-checked={i === degrade} aria-label={n} title={n} className={i === degrade ? "est-choisie" : ""} style={{ background: `linear-gradient(90deg, ${c.map((x) => `#${x}`).join(", ")})` }} onClick={() => setDegrade(i)}>&nbsp;</button>)}</div>
          ) : cas !== "dataBar" && (
            <div className="allures-regles" role="radiogroup" aria-label="Allure">{ALLURES.map(([n, x], i) => <button key={n} type="button" role="radio" aria-checked={i === allure} className={i === allure ? "est-choisie" : ""} style={{ background: x.fond ? `#${x.fond}` : "#fff", color: `#${x.coul ?? "161616"}`, fontWeight: x.gras ? 700 : undefined, textDecoration: x.barre ? "line-through" : undefined }} onClick={() => setAllure(i)}>{n}</button>)}</div>
          )}
          {faute && <p className="fr-error-text" role="alert">{faute}</p>}
          <button type="submit" className="fr-btn fr-btn--sm">Ajouter la règle</button>
        </form>
      )}
      {ailleurs.length > 0 && <><h3>Ailleurs dans la feuille</h3><ul className="regles-allure">{ailleurs.map(ligne)}</ul></>}
    </VoletTableur>
  );
}

const TROUVEES = 200;
/** §TABLEUR-CHERCHER — Chercher dans tout le classeur, et remplacer dans les cases trouvées. */
export function VoletRecherche({ s, version, onFermer }: { s: Session; version: number; onFermer: () => void }) {
  const [mots, setMots] = useState("");
  const [par, setPar] = useState("");
  const [rang, setRang] = useState(-1);
  const champ = useRef<HTMLInputElement>(null);
  const trouvees = useMemo(() => chercher(s.a.cl, mots, s.feuille, (v, fmt) => montrer(v, fmt).t), [mots, version]); // eslint-disable-line react-hooks/exhaustive-deps
  const aller = (i: number) => {
    const x = trouvees[i];
    if (!x) return;
    setRang(i);
    if (s.valider()) s.aller(x.f, { l: x.l, c: x.c });
  };
  /** On ne remplace que ce qui est écrit dans une case, jamais le résultat d'une formule. */
  const remplacer = () => {
    const motif = new RegExp(mots.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi");
    let n = 0;
    const gestes = trouvees.flatMap((x): Op[] => {
      const f = s.a.feuille(x.f)!;
      const y = f.cel.get(x.l * 16384 + x.c);
      if (!y || y.f !== undefined || typeof y.v !== "string") return [];
      const t = y.v.replace(motif, () => par);
      if (t === y.v) return [];
      n++;
      const c = s.contenu(f, x.l, x.c, t);
      return "faute" in c ? [] : [{ o: "cel", f: f.id, d: [[x.l, x.c, c.x]] }];
    });
    if (gestes.length) s.faire(gestes, `« ${mots.trim()} » remplacé par « ${par} » dans ${n} case${n > 1 ? "s" : ""}`);
    s.dire(n ? `${n} case${n > 1 ? "s modifiées" : " modifiée"}. Ctrl Z défait tout.` : "Rien à remplacer : ces cases sont des nombres ou des formules.", "info");
  };
  useEffect(() => champ.current?.focus(), []);
  return (
    <VoletTableur titre="Rechercher" onFermer={onFermer}>
      <input ref={champ} className="fr-input" type="search" aria-label="Rechercher dans le classeur" placeholder="Un mot, un nombre…" value={mots} onChange={(e) => { setMots(e.target.value); setRang(-1); }} onKeyDown={(e) => { if (e.key === "Enter" && trouvees.length) { e.preventDefault(); aller((rang + (e.shiftKey ? trouvees.length - 1 : 1)) % trouvees.length); } }} />
      {mots.trim() && <p className="fr-text--xs texte-discret fr-my-1w" role="status">{trouvees.length ? `${trouvees.length} case${trouvees.length > 1 ? "s" : ""}. Entrée passe de l'une à l'autre.` : "Rien trouvé."}</p>}
      <ul className="cases-trouvees">
        {trouvees.slice(0, TROUVEES).map((x, i) => {
          const f = s.a.feuille(x.f)!;
          return <li key={`${x.f}${x.l}-${x.c}`}><button type="button" className={i === rang ? "est-choisi" : undefined} onClick={() => aller(i)}><small>{f.id !== s.feuille || s.a.cl.feuilles.length > 1 ? `${f.nom} · ` : ""}{adresse(x.l, x.c)}</small><span>{montrer(valeurDe(f, x.l, x.c), f.cel.get(x.l * 16384 + x.c)?.s?.fmt).t}</span></button></li>;
        })}
      </ul>
      {!s.lectureSeule && trouvees.length > 0 && (
        <div className="volet-forme">
          <label className="fr-label">Remplacer par<input className="fr-input" value={par} onChange={(e) => setPar(e.target.value)} /></label>
          <button type="button" className="fr-btn fr-btn--sm fr-btn--secondary" onClick={remplacer}>Remplacer partout</button>
        </div>
      )}
    </VoletTableur>
  );
}
