/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §MAIL-MENU — Version 0.103.0 : un petit menu d'actions (« ⋯ »). Les flèches vont d'une entrée à l'autre ;
 * Échap, un clic ailleurs ou un défilement le referment. Il s'affiche au-dessus de tout, sans être coupé par
 * une colonne qui défile.
 */
import { KeyboardEvent, ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

export interface EntreeMenu {
  libelle: string;
  icone?: string;
  aide?: string;
  faire: () => void;
  separe?: boolean;
}

export function MenuMail({ entrees, libelle, className = "fr-btn fr-btn--sm fr-btn--tertiary-no-outline fr-icon-more-line", children, pied }: { entrees: EntreeMenu[]; libelle: string; className?: string; children?: ReactNode; /** 0.105.0 : sous les entrées, des boutons (role="menuitemradio") ; reçoit de quoi fermer. */ pied?: (fermer: () => void) => ReactNode }) {
  const [ouvert, setOuvert] = useState(false);
  const bouton = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const [place, setPlace] = useState({ left: 0, top: 0 });
  useLayoutEffect(() => {
    if (!ouvert || !bouton.current || !menu.current) return;
    const b = bouton.current.getBoundingClientRect();
    const { offsetWidth: l, offsetHeight: h } = menu.current;
    setPlace({ left: Math.max(8, Math.min(b.right - l, innerWidth - l - 8)), top: b.bottom + 4 + h > innerHeight - 8 ? Math.max(8, b.top - h - 4) : b.bottom + 4 });
    menu.current.querySelector("button")?.focus({ preventScroll: true });
  }, [ouvert]);
  useEffect(() => {
    if (!ouvert) return;
    const ailleurs = (e: Event) => !menu.current?.contains(e.target as Node) && !bouton.current?.contains(e.target as Node) && setOuvert(false);
    document.addEventListener("mousedown", ailleurs);
    document.addEventListener("scroll", ailleurs, true);
    const quitter = () => setOuvert(false);
    window.addEventListener("blur", quitter);
    return () => {
      document.removeEventListener("mousedown", ailleurs);
      document.removeEventListener("scroll", ailleurs, true);
      window.removeEventListener("blur", quitter);
    };
  }, [ouvert]);
  const clavier = (e: KeyboardEvent) => {
    e.stopPropagation();
    if (e.key === "Escape" || e.key === "Tab") {
      setOuvert(false);
      bouton.current?.focus();
      if (e.key === "Escape") e.preventDefault();
      return;
    }
    const l = [...(menu.current?.querySelectorAll("button") ?? [])];
    const i = l.indexOf(document.activeElement as HTMLButtonElement);
    const cible = { ArrowDown: (i + 1) % l.length, ArrowUp: (i - 1 + l.length) % l.length, Home: 0, End: l.length - 1 }[e.key];
    if (cible === undefined) return;
    e.preventDefault();
    l[cible].focus();
  };
  return (
    <>
      <button ref={bouton} type="button" className={className} title={libelle} aria-label={libelle} aria-haspopup="menu" aria-expanded={ouvert} onClick={(e) => { e.stopPropagation(); setOuvert(!ouvert); }}>{children}</button>
      {ouvert &&
        createPortal(
          <div ref={menu} className="mail-menu m-verre-leger" role="menu" aria-label={libelle} style={place} onKeyDown={clavier} onClick={(e) => e.stopPropagation()}>
            {entrees.map((x) => (
              <button key={x.libelle} type="button" role="menuitem" className={x.separe ? "mail-menu__separe" : ""} onClick={() => { setOuvert(false); x.faire(); }}>
                <span className={`${x.icone ?? ""} fr-icon--sm`} aria-hidden="true" />
                <span>{x.libelle}{x.aide && <small>{x.aide}</small>}</span>
              </button>
            ))}
            {pied?.(() => setOuvert(false))}
          </div>,
          document.body,
        )}
    </>
  );
}
