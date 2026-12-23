/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §MAIL-CADRE — Version 0.103.0 : le corps d'un message, dans un cadre isolé où rien ne s'exécute
 * (§MAIL-ASSAINIR). Le cadre prend la hauteur du message : la page défile, jamais un petit cadre dans la page.
 * Les clics sur les liens passent par l'outil, qui montre où ils mènent quand le texte annonce autre chose.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { Fenetre } from "../../components/Fenetre";
import { domaineLien, lienTrompeur, separerCitation } from "../../lib/mail";
import { ouvrirLien } from "../pont";
import { assainir } from "./assainir";
import type { Corps } from "./magasin";

const LIEN = /(https?:\/\/[^\s<>"']+[^\s<>"'.,;:!?)\]]|[\w.+-]+@[\w-]+(?:\.[\w-]+)+)/g;

/** Du texte brut, avec ses liens cliquables. */
function TexteAvecLiens({ texte, suivre }: { texte: string; suivre: (url: string, texte: string) => void }) {
  return (
    <>
      {texte.split(LIEN).map((x, i) =>
        i % 2 ? (
          <a key={i} href={x.includes("://") ? x : `mailto:${x}`} onClick={(e) => { e.preventDefault(); suivre(x.includes("://") ? x : `mailto:${x}`, x); }}>{x}</a>
        ) : (
          x
        ),
      )}
    </>
  );
}

/** Le thème affiché, suivi en direct : un message sobre prend les couleurs de l'outil. */
function useThemeSombre() {
  const lire = () => document.documentElement.getAttribute("data-fr-theme") === "dark";
  const [sombre, setSombre] = useState(lire);
  useEffect(() => {
    const o = new MutationObserver(() => setSombre(lire()));
    o.observe(document.documentElement, { attributes: true, attributeFilter: ["data-fr-theme"] });
    return () => o.disconnect();
  }, []);
  return sombre;
}

export function CorpsMessage({ corps }: { corps: Corps }) {
  const [images, setImages] = useState(false);
  const [suspect, setSuspect] = useState<{ url: string; annonce: string } | null>(null);
  const [erreur, setErreur] = useState("");
  const cadre = useRef<HTMLIFrameElement>(null);
  const sombre = useThemeSombre();
  const { html, texte, pieces } = corps.lu;
  const sain = useMemo(() => (html.trim() ? assainir(html, pieces, images, "Marianne, 'Segoe UI', arial, sans-serif") : null), [html, pieces, images]);
  const citation = useMemo(() => separerCitation(texte), [texte]);

  const ouvrir = (url: string) => void ouvrirLien(url).then(() => setErreur(""), (e: Error) => setErreur(`Ce lien n'a pas pu s'ouvrir : ${e.message}`));
  const suivre = (url: string, montre: string) => {
    const annonce = lienTrompeur(montre, url);
    if (annonce) setSuspect({ url, annonce });
    else ouvrir(url);
  };
  const surLien = useRef(suivre);
  surLien.current = suivre;

  // Les couleurs de l'outil, données au message ; une page blanche pour ceux qui ont les leurs.
  const habiller = () => {
    const d = cadre.current?.contentDocument?.documentElement;
    if (!d) return;
    const s = getComputedStyle(document.documentElement);
    d.style.setProperty("--encre", sain?.sobre ? s.getPropertyValue("--text-default-grey") : "#161616");
    d.style.setProperty("--lien", sain?.sobre ? s.getPropertyValue("--text-action-high-blue-france") : "#000091");
    // Le cadre et son contenu gardent le même jeu de couleurs : sinon le navigateur peint un fond opaque.
    d.style.colorScheme = cadre.current!.style.colorScheme = sain?.sobre && sombre ? "dark" : "light";
    d.style.setProperty("--eclaircir", sain?.sobre && sombre ? "45%" : "0%");
  };
  useEffect(habiller, [sombre, sain]); // eslint-disable-line react-hooks/exhaustive-deps

  const nettoyage = useRef<() => void>(() => undefined);
  useEffect(() => () => nettoyage.current(), []);
  const charge = () => {
    nettoyage.current();
    const f = cadre.current;
    const d = f?.contentDocument;
    if (!f || !d?.body) return;
    habiller();
    // Un tableau plus large que la colonne (les lettres d'information) se réduit, plutôt que de déborder.
    const mesurer = () => {
      d.body.style.zoom = "";
      const large = d.documentElement.scrollWidth;
      if (large > f.clientWidth + 4) d.body.style.zoom = String(Math.max(0.6, f.clientWidth / large));
      f.style.height = `${Math.ceil(d.body.getBoundingClientRect().height + 8 + (d.documentElement.scrollWidth > f.clientWidth ? 16 : 0))}px`;
    };
    let largeur = 0;
    const o = new ResizeObserver(() => mesurer());
    const oCadre = new ResizeObserver(() => {
      if (f.clientWidth !== largeur) {
        largeur = f.clientWidth;
        mesurer();
      }
    });
    mesurer();
    o.observe(d.body);
    oCadre.observe(f);
    const clic = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.("a");
      if (!a) return;
      e.preventDefault();
      const url = a.getAttribute("href");
      if (url) surLien.current(url.trim(), a.textContent ?? "");
    };
    // Une touche tapée dans le message sert aussi les raccourcis de la boîte mail.
    const touche = (e: KeyboardEvent) => {
      if (!f.dispatchEvent(new KeyboardEvent("keydown", { key: e.key, code: e.code, ctrlKey: e.ctrlKey, shiftKey: e.shiftKey, altKey: e.altKey, metaKey: e.metaKey, bubbles: true, cancelable: true }))) {
        e.preventDefault();
        // Le cadre va peut-être disparaître avec son message : le clavier revient à la page.
        f.blur();
        window.focus();
      }
    };
    d.addEventListener("click", clic);
    d.addEventListener("auxclick", clic);
    d.addEventListener("keydown", touche);
    nettoyage.current = () => {
      o.disconnect();
      oCadre.disconnect();
      d.removeEventListener("click", clic);
      d.removeEventListener("auxclick", clic);
      d.removeEventListener("keydown", touche);
    };
  };

  return (
    <>
      {sain && sain.imagesBloquees > 0 && (
        <p className="mail-images">
          <span className="fr-icon-image-line fr-icon--sm" aria-hidden="true" />
          <span>{sain.imagesBloquees > 1 ? `${sain.imagesBloquees} images distantes masquées` : "Une image distante masquée"} : les afficher dirait à l'expéditeur que vous avez ouvert le message.</span>
          <button type="button" className="fr-link fr-text--sm" onClick={() => setImages(true)}>Afficher</button>
        </p>
      )}
      {erreur && <p className="fr-error-text">{erreur}</p>}
      {sain ? (
        <div className={`mail-corps${sain.sobre ? "" : " mail-corps--papier"}`}>
          <iframe ref={cadre} title="Le message" sandbox="allow-same-origin" srcDoc={sain.html} onLoad={charge} />
        </div>
      ) : (
        <div className="mail-corps mail-corps--texte">
          <TexteAvecLiens texte={citation.neuf || "(message vide)"} suivre={suivre} />
          {citation.cite && (
            <details className="mail-historique">
              <summary>Messages précédents</summary>
              <TexteAvecLiens texte={citation.cite} suivre={suivre} />
            </details>
          )}
        </div>
      )}
      {suspect && (
        <Fenetre titre="Ce lien ne mène pas où il le dit" onFermer={() => setSuspect(null)}>
          <p>Le texte annonce <strong>{suspect.annonce}</strong>, mais le lien ouvre <strong>{domaineLien(suspect.url)}</strong>. C'est un procédé courant de l'hameçonnage : ne saisissez aucun mot de passe sur une page ouverte ainsi.</p>
          <p className="fr-text--xs texte-discret mail-url">{suspect.url}</p>
          <ul className="fr-btns-group fr-btns-group--inline fr-btns-group--right">
            {/* Le choix sûr en premier : c'est lui qui reçoit le focus, donc la touche Entrée. */}
            <li><button type="button" className="fr-btn" onClick={() => setSuspect(null)}>Ne pas ouvrir</button></li>
            <li><button type="button" className="fr-btn fr-btn--secondary" onClick={() => { ouvrir(suspect.url); setSuspect(null); }}>Ouvrir quand même</button></li>
          </ul>
        </Fenetre>
      )}
    </>
  );
}
