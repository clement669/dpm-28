/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §TABLEUR-BARRE — Version 0.111.0 : la barre de formule. À gauche, où l'on est (tapez-y une adresse pour y
 * aller) ; au milieu, le contenu de la case ; dessous, la formule dite en une phrase, ou ce qui n'y va pas.
 */
import { KeyboardEvent, useMemo, useRef, useState } from "react";
import { expliquer } from "../../lib/calcul/expliquer";
import { depuisFrancais, erreurFr } from "../../lib/classeur/jetons";
import { montrer } from "../../lib/classeur/formats";
import { estErreur } from "../../lib/classeur/modele";
import { valeurDe } from "../../lib/classeur/parcourir";
import { relire } from "../../lib/classeur/guide";
import { adresse, cle, COLONNES_MAX, ecrirePlage, LIGNES_MAX, lirePlage, Plage } from "../../lib/classeur/refs";
import type { Session } from "../../lib/classeur/session";
import { Mat } from "../../lib/calcul/valeurs";
import { ChampFormule } from "./ChampFormule";
import type { PriseGrille } from "./Grille";

/** Une erreur de calcul, dite pour quelqu'un qui n'a jamais écrit de formule. */
const ERREURS: Record<string, string> = {
  "#N/A": "La valeur cherchée est introuvable. SIERREUR ou le quatrième argument de RECHERCHEX permettent d'écrire autre chose à la place.",
  "#DIV/0!": "Le calcul divise par zéro, ou par une case vide.",
  "#VALUE!": "Le calcul porte sur un texte là où il attend un nombre.",
  "#REF!": "La formule désigne une case, une colonne ou une feuille qui a été supprimée.",
  "#NAME?": "Un nom n'est pas reconnu : fonction mal orthographiée, ou texte sans guillemets.",
  "#NUM!": "Le résultat est impossible, ou trop grand.",
  "#NULL!": "Les deux plages n'ont aucune case en commun.",
  "#SPILL!": "Le résultat remplit plusieurs cases, mais certaines sont déjà occupées : videz-les.",
  "#CALC!": "Le résultat est une liste vide : le quatrième argument de FILTRE permet de dire quoi écrire alors.",
  "#BOUCLE!": "La formule dépend de son propre résultat : elle passe par une case qui renvoie à elle.",
};

export function BarreFormule({ s, prise, onFonctions }: { s: Session; prise: React.RefObject<PriseGrille | null>; onFonctions: () => void }) {
  const champ = useRef<HTMLTextAreaElement>(null);
  const [lieu, setLieu] = useState<string | null>(null);
  const { f } = s;
  const x = s.active;
  const texte = s.texteBarre;
  const v = valeurDe(f, s.ancre.l, s.ancre.c);

  /** Le titre d'une colonne citée : le premier texte en haut du tableau où elle se trouve. */
  const titre = (nom: string | undefined, p: Plage) => {
    const g = nom ? s.a.cl.feuilles.find((y) => y.nom.toLowerCase() === nom.toLowerCase()) : f;
    if (!g || p.c1 !== p.c2 || p.l1 === 0) return "";
    // La première ligne occupée de la colonne porte le titre, si c'est un texte et qu'elle est au-dessus.
    for (let l = 0; l < Math.min(p.l1, 12); l++) {
      const y = g.cel.get(cle(l, p.c1));
      if (y?.v === null || y?.v === undefined) continue;
      return typeof y.v === "string" && y.f === undefined && y.v.length <= 40 ? `« ${y.v.replace(/\s+/g, " ")} »` : "";
    }
    return "";
  };
  // Tant qu'un nom de fonction s'écrit, il n'y a rien à dire de la formule.
  const enFormule = texte.startsWith("=") && texte.length > 1 && !(s.saisie && (s.guide?.propositions || s.lecture?.seule));
  const aide = useMemo(() => {
    if (!enFormule) return "";
    const r = relire(texte);
    return "faute" in r ? "" : expliquer(depuisFrancais(r.texte.slice(1)), titre);
  }, [texte, enFormule, s.a.version, s.feuille]); // eslint-disable-line react-hooks/exhaustive-deps
  /** Pendant qu'on écrit, le résultat qu'aurait la formule. */
  const essai = useMemo(() => {
    if (!s.saisie || !enFormule) return "";
    const r = relire(texte);
    const g = s.a.feuille(s.saisie.f);
    if ("faute" in r || !g) return "";
    const y = s.a.moteur.essayer(g, cle(s.saisie.l, s.saisie.c), depuisFrancais(r.texte.slice(1)), true);
    if (y instanceof Mat) return y.d.length === 1 ? montrer(y.d[0]).t : `${y.h} × ${y.w} cases, à commencer par ${montrer(y.d[0]).t || "une case vide"}`;
    // Une formule à moitié écrite se trompe forcément : on attend qu'elle soit finie pour le dire.
    if (estErreur(y) && r.texte !== texte.trimEnd()) return "";
    return estErreur(y) ? erreurFr(y.e) : montrer(y).t;
  }, [texte, enFormule, s.saisie, s.a.version]); // eslint-disable-line react-hooks/exhaustive-deps

  const aller = (t: string) => {
    setLieu(null);
    const m = /^(?:'?([^'!]+)'?!)?(.+)$/.exec(t.trim());
    const nomme = s.a.cl.noms.find((n) => n.nom.toLowerCase() === t.trim().toLowerCase());
    const c = nomme ? /^(?:'?([^'!]+)'?!)?(.+)$/.exec(nomme.f) : m;
    const p = c && lirePlage(c[2]);
    const g = c?.[1] ? s.a.cl.feuilles.find((y) => y.nom.toLowerCase() === c[1].toLowerCase()) : f;
    if (!p || !g) return s.dire(`« ${t} » n'est pas une adresse de case. Écrivez par exemple B12, ou A1:D20.`, "info");
    if (g.id !== s.feuille) s.aller(g.id);
    s.choisirPlage(p);
    prise.current?.focus();
  };
  const touche = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      s.abandonner();
      return prise.current?.focus();
    }
    if (e.key === "F4") {
      e.preventDefault();
      return s.figerReference();
    }
    if (e.key === "Enter" && e.altKey) {
      e.preventDefault();
      const c = e.currentTarget;
      return s.taper(`${texte.slice(0, c.selectionStart)}\n${texte.slice(c.selectionEnd)}`, c.selectionStart + 1);
    }
    if (e.key === "Enter" || e.key === "Tab") {
      e.preventDefault();
      if (!s.valider(e.key === "Enter" && e.ctrlKey)) return;
      if (e.key === "Enter" && !e.ctrlKey) s.deplacer("l", e.shiftKey ? -1 : 1, (_, i, sens) => Math.min(LIGNES_MAX - 1, Math.max(0, i + sens)));
      if (e.key === "Tab") s.deplacer("c", e.shiftKey ? -1 : 1, (_, i, sens) => Math.min(COLONNES_MAX - 1, Math.max(0, i + sens)));
      prise.current?.focus();
    }
  };
  const venue = s.venueDe;
  const message = s.message;
  const cachee = x?.s?.masquee && f.protection;
  const erreur = estErreur(v) && !s.saisie ? ERREURS[v.e] : "";
  const phrase = message ? message.texte
    : venue && !s.saisie ? `Cette case est remplie par la formule de ${adresse(venue.l, venue.c)} : c'est là qu'elle se modifie.`
    : erreur || (enFormule ? aide : "");
  return (
    <div className="barre-formule">
      <div className="barre-formule__ligne">
        <input
          className="barre-formule__lieu"
          aria-label="Case active : tapez une adresse pour y aller"
          title="Case active. Tapez une adresse (B12, Feuille!A1) pour y aller."
          value={lieu ?? (s.entier || s.autres.length ? s.ou : ecrirePlage(s.plage))}
          onFocus={(e) => e.currentTarget.select()}
          onChange={(e) => setLieu(e.target.value)}
          onBlur={() => setLieu(null)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              // Sans cela, la touche finirait dans la case où l'on vient d'arriver, sous forme de ligne vide.
              e.preventDefault();
              aller(e.currentTarget.value);
            }
            if (e.key === "Escape") {
              setLieu(null);
              prise.current?.focus();
            }
          }}
        />
        {s.saisie ? (
          <span className="barre-formule__boutons">
            <button type="button" className="ruban__bouton fr-icon-close-line fr-icon--sm" title="Abandonner (Échap)" aria-label="Abandonner la saisie" onMouseDown={(e) => e.preventDefault()} onClick={() => { s.abandonner(); prise.current?.focus(); }} />
            <button type="button" className="ruban__bouton fr-icon-check-line fr-icon--sm" title="Valider (Entrée)" aria-label="Valider la saisie" onMouseDown={(e) => e.preventDefault()} onClick={() => s.valider() && prise.current?.focus()} />
          </span>
        ) : (
          <button type="button" className="ruban__bouton barre-formule__fx" title="Trouver une fonction et se faire guider" aria-label="Insérer une fonction" disabled={s.lectureSeule} onMouseDown={(e) => e.preventDefault()} onClick={onFonctions}><em>f</em>x</button>
        )}
        <ChampFormule
          s={s}
          ou="barre"
          champ={champ}
          className="barre-formule__champ"
          etiquette={cachee ? "Formule masquée" : "Contenu de la case"}
          bulle
          onTouche={touche}
          onFocus={() => {
            if (s.lectureSeule) return;
            const c = champ.current?.selectionEnd ?? texte.length;
            if (!s.saisie) s.commencer(null, "barre", c);
            else if (s.saisie.dans !== "barre") {
              s.saisie = { ...s.saisie, dans: "barre", tapee: false, curseur: c };
              s.changer();
            }
          }}
        />
      </div>
      <p className={`barre-formule__aide${message?.genre === "erreur" || (!message && erreur) ? " est-erreur" : ""}`} role={message ? "alert" : undefined}>
        {(message?.genre === "erreur" || (!message && erreur)) && <span className="fr-icon-error-warning-line fr-icon--sm" aria-hidden="true" />}
        <span className="barre-formule__phrase" title={phrase}>{phrase}</span>
        {essai !== "" && !message && <span className="barre-formule__essai">= {essai}</span>}
      </p>
    </div>
  );
}
