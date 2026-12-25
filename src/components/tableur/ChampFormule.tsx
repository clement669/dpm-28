/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §GRILLE-CHAMP — Version 0.111.0 : le champ où l'on tape, dans la case comme dans la barre de formule. Une
 * formule y est colorée (chaque référence a la couleur de son cadre dans la grille), les fonctions s'y proposent
 * dès la première lettre, et une bulle rappelle les arguments attendus.
 *
 * Un champ de texte ne sait pas colorier : un double, dessous, porte les couleurs, et le vrai champ, transparent,
 * ne montre que son curseur. Les deux ont exactement la même mise en page.
 */
import { createPortal } from "react-dom";
import { CSSProperties, KeyboardEvent, ReactNode, RefObject, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Guide } from "../../lib/classeur/guide";
import type { FicheFonction } from "../../lib/calcul/catalogue";
import { depuisFrancais, erreurFr } from "../../lib/classeur/jetons";
import { montrer } from "../../lib/classeur/formats";
import { estErreur } from "../../lib/classeur/modele";
import { cle } from "../../lib/classeur/refs";
import { Mat } from "../../lib/calcul/valeurs";
import type { Comprise } from "../../lib/classeur/francais";
import type { Session } from "../../lib/classeur/session";

export const COULEURS_REF = ["#0063cb", "#b34000", "#18753c", "#6e445a", "#ce0500", "#716043"];

/** Le texte, découpé en morceaux de couleur. */
function Double({ texte, guide }: { texte: string; guide: Guide | null }) {
  if (!guide) return <>{texte}{"\u200b"}</>;
  const r: React.ReactNode[] = [];
  let i = 0;
  for (const x of guide.refs) {
    if (x.de < i) continue;
    r.push(texte.slice(i, x.de), <span key={x.de} style={{ color: COULEURS_REF[x.teinte], fontWeight: 700 }}>{texte.slice(x.de, x.a)}</span>);
    i = x.a;
  }
  r.push(texte.slice(i), "\u200b");
  return <>{r}</>;
}

/** « RECHERCHEX(valeur cherchée ; plage où chercher ; …) », l'argument en cours en gras. */
export function Signature({ f, rang }: { f: FicheFonction; rang: number }) {
  const n = f.args.length;
  // Au-delà du dernier argument, on tourne sur ceux qui se répètent (critère1, plage2, critère2…).
  const repete = f.args[n - 1]?.repete;
  const i = rang < n ? rang : repete ? n - 1 : -1;
  return (
    <p className="aide-fonction__signature">
      <strong>{f.nom}</strong>(
      {f.args.map((a, k) => (
        <span key={k} className={k === i ? "est-en-cours" : undefined}>
          {k > 0 && " ; "}{a.facultatif ? `[${a.nom}]` : a.nom}{a.repete && "…"}
        </span>
      ))}
      )
    </p>
  );
}

/** Une aide sous le champ, hors de la grille qui la rognerait : décalée si elle déborde, au-dessus s'il n'y a pas la place. */
function SousChamp({ champ, texte, children }: { champ: RefObject<HTMLTextAreaElement | null>; texte: string; children: ReactNode }) {
  const boite = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const c = champ.current?.parentElement?.getBoundingClientRect();
    const b = boite.current;
    if (!c || !b) return;
    const sous = c.bottom + 6 + b.offsetHeight <= window.innerHeight - 8 || c.top < b.offsetHeight + 14;
    b.style.left = `${Math.max(8, Math.min(c.left, window.innerWidth - b.offsetWidth - 8))}px`;
    b.style.top = `${sous ? c.bottom + 6 : c.top - b.offsetHeight - 6}px`;
  }, [champ, texte]);
  return createPortal(<div ref={boite} className="sous-champ m-verre">{children}</div>, document.body);
}

export function ChampFormule({ s, ou, champ, style, className, onTouche, onFocus, etiquette, bulle, ...autres }: {
  s: Session;
  ou: "case" | "barre";
  champ: RefObject<HTMLTextAreaElement | null>;
  style?: CSSProperties;
  className?: string;
  /** Les touches que ce champ ne prend pas pour lui ; vrai si elles ont servi. */
  onTouche: (e: KeyboardEvent<HTMLTextAreaElement>) => void;
  onFocus?: () => void;
  etiquette: string;
  /** Montrer propositions et bulle d'aide sous ce champ. */
  bulle: boolean;
  onCopy?: React.ClipboardEventHandler;
  onCut?: React.ClipboardEventHandler;
  onPaste?: React.ClipboardEventHandler;
}) {
  const enCours = s.saisie;
  const ici = enCours?.dans === ou;
  const guide = enCours ? s.guide : null;
  const texte = ou === "barre" ? s.texteBarre : (enCours?.texte ?? "");
  const [rang, setRang] = useState(0);
  const [ferme, setFerme] = useState("");
  const props = ici && bulle && guide?.propositions && ferme !== texte ? guide.propositions : null;
  useEffect(() => setRang(0), [texte]);
  // §GRILLE-CHAMP-FRANCAIS — Version 0.116.0 : « = moyenne CM2 », lu comme du français, avec son résultat avant d'écrire.
  const lecture = ici && bulle && ferme !== texte ? s.lecture : null;
  const comprises = lecture?.liste.length ? lecture : null;
  const resultat = (x: Comprise) => {
    const f = enCours && s.a.feuille(enCours.f);
    if (!f || x.curseur !== undefined) return "";
    let v = s.a.moteur.essayer(f, cle(enCours.l, enCours.c), depuisFrancais(x.formule.slice(1)), true);
    if (v instanceof Mat) v = v.d[0];
    return estErreur(v) ? erreurFr(v.e) : montrer(typeof v === "number" ? Math.round(v * 1e4) / 1e4 : v).t;
  };

  // Quand l'outil écrit lui-même (une adresse pointée, une fonction choisie), le curseur doit suivre.
  useLayoutEffect(() => {
    const e = champ.current;
    if (e && ici && enCours && document.activeElement === e && e.selectionEnd !== enCours.curseur) e.setSelectionRange(enCours.curseur, enCours.curseur);
  });

  const touche = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.nativeEvent.isComposing) return;
    if (comprises) {
      const n = comprises.liste.length;
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        return setFerme(texte);
      }
      if (comprises.seule && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
        e.preventDefault();
        return setRang((rang + (e.key === "ArrowDown" ? 1 : n - 1)) % n);
      }
      const x = comprises.liste[Math.min(rang, n - 1)];
      // La formule tapée a déjà un sens (« =CM2/CE1 », deux cases) : il faut demander l'autre exprès.
      if (!comprises.seule ? e.key === "ArrowDown" && e.altKey : e.key === "Tab" || e.key === "Enter") {
        e.preventDefault();
        s.prendre(x);
        // Le résultat était sous les yeux : Entrée écrit et valide d'un coup.
        if (e.key !== "Enter" || x.curseur !== undefined) return;
      }
    }
    if (!lecture && props) {
      const n = props.liste.length;
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        return setRang((rang + (e.key === "ArrowDown" ? 1 : n - 1)) % n);
      }
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        return setFerme(texte);
      }
      const mot = texte.slice(props.de, props.a).toLowerCase();
      const nomDuClasseur = s.a.cl.noms.some((x) => x.nom.toLowerCase() === mot);
      if (e.key === "Tab" || (e.key === "Enter" && !nomDuClasseur && !e.ctrlKey)) {
        e.preventDefault();
        return s.proposer(props.liste[Math.min(rang, n - 1)].nom);
      }
    }
    onTouche(e);
  };

  return (
    <div className={`champ-formule${className ? ` ${className}` : ""}`} style={style}>
      <div className="champ-formule__double" aria-hidden="true"><Double texte={texte} guide={guide} /></div>
      <textarea
        ref={champ}
        className="champ-formule__texte"
        aria-label={etiquette}
        value={texte}
        rows={1}
        spellCheck={false}
        autoComplete="off"
        autoCapitalize="off"
        readOnly={s.lectureSeule}
        onChange={(e) => (enCours ? s.taper(e.target.value, e.target.selectionEnd) : s.commencer(e.target.value, ou, e.target.selectionEnd))}
        onSelect={(e) => ici && s.taper(e.currentTarget.value, e.currentTarget.selectionEnd)}
        onKeyDown={touche}
        onFocus={onFocus}
        {...autres}
      />
      {comprises && (
        <SousChamp champ={champ} texte={texte}><ul className="propositions-fonctions est-comprise" role="listbox" aria-label="Ce que l'outil a compris">
          {comprises.liste.map((x, i) => (
            <li key={x.formule} role="option" aria-selected={comprises.seule && i === rang} className={comprises.seule && i === rang ? "est-choisi" : undefined} onMouseEnter={() => setRang(i)} onMouseDown={(e) => { e.preventDefault(); s.prendre(x); }}>
              <span>{x.phrase}{x.curseur === undefined && <code>{x.formule}</code>}</span>
              {x.curseur === undefined && <strong>{resultat(x)}</strong>}
            </li>
          ))}
          <li className="propositions-fonctions__pied" aria-hidden="true">{!comprises.seule ? <>Vous vouliez dire ces colonnes ? Cliquez, ou <kbd>Alt</kbd> <kbd>↓</kbd></> : <>{comprises.liste.length > 1 && <><kbd>↑</kbd> <kbd>↓</kbd> choisir · </>}{comprises.liste[0].curseur === undefined && <><kbd>Entrée</kbd> valider · </>}<kbd>Tab</kbd> prendre{comprises.liste[0].curseur === undefined && " et retoucher"}</>}</li>
        </ul></SousChamp>
      )}
      {lecture?.manque && !comprises && <SousChamp champ={champ} texte={texte}><div className="aide-fonction" role="status"><p>{lecture.manque}</p></div></SousChamp>}
      {!lecture && props && (
        <SousChamp champ={champ} texte={texte}><ul className="propositions-fonctions" role="listbox" aria-label="Fonctions proposées">
          {props.liste.map((f, i) => (
            <li key={f.nom} role="option" aria-selected={i === rang} className={i === rang ? "est-choisi" : undefined} onMouseEnter={() => setRang(i)} onMouseDown={(e) => { e.preventDefault(); s.proposer(f.nom); }}>
              <strong>{f.nom}</strong>
              <span>{f.aide}</span>
            </li>
          ))}
          <li className="propositions-fonctions__pied" aria-hidden="true"><kbd>↑</kbd> <kbd>↓</kbd> choisir · <kbd>Tab</kbd> prendre</li>
        </ul></SousChamp>
      )}
      {!lecture && !props && ici && bulle && guide?.fonction && (
        <SousChamp champ={champ} texte={texte}><div className="aide-fonction" role="status">
          <Signature {...guide.fonction} />
          <p>{guide.fonction.f.aide}</p>
        </div></SousChamp>
      )}
    </div>
  );
}
