/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §CORRECTEUR-CONTEXTE — Le correcteur dans l'interface : ce qui est commun à toutes les zones.
 *
 * Le fournisseur rassemble ce qui décide de ce qu'on souligne : les réglages de chacun, les règles
 * écartées par la division (contestations tranchées), les mots connus (dictionnaire de la division,
 * noms des agents, établissements, communes et maires de l'annuaire). Il offre aussi les gestes :
 * ignorer, ajouter au dictionnaire, contester.
 *
 * La bulle de correction (§CORRECTEUR-BULLE) est la même partout, dans l'éditeur des courriers
 * comme dans un simple champ : la raison, les suggestions d'un clic, « Pourquoi ? » avec la
 * source, et les trois gestes. Elle ne prend jamais le curseur : on peut continuer d'écrire.
 */
import { reglerCompletion } from "../poste/completionAlbert";
import { abonnerRelecteur, reglerRelecteur, versionRelecteur } from "../poste/relecteurAlbert";
import { createContext, CSSProperties, FormEvent, ReactNode, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { useMagasin } from "../donnees/magasin";
import { estAdministrateur, estChefDivision } from "../lib/agents";
import {
  appliquerReglages,
  aspect,
  cleIgnore,
  corriger,
  definirMotsConnus,
  etatCorrecteur,
  EtatCorrecteur,
  LIBELLES_FAMILLES,
  REGLAGES_CORRECTEUR_PAR_DEFAUT,
  ReglagesCorrecteur,
  surEtatCorrecteur,
} from "../lib/correcteur";
import { ContexteRedaction, phrases, Remarque } from "../lib/redaction";
import { useAnnuaireOfficiel } from "../technique/annuaire";
import { Fenetre } from "./Fenetre";

export interface ValeurCorrecteur {
  reglages: ReglagesCorrecteur;
  /** Règles écartées par la division (contestations tranchées). */
  ecartees: ReadonlySet<string>;
  /** Change à chaque décision qui modifie ce qu'on souligne : les zones se relisent. */
  version: string;
  filtrer(r: Remarque[]): Remarque[];
  ignorer(r: Remarque): void;
  ajouterMot(mot: string): void;
  contester(r: Remarque, texte: string): void;
  /** Peut trancher les contestations (chef de division, administrateur). */
  decideur: boolean;
}

const INACTIF: ValeurCorrecteur = {
  reglages: { ...REGLAGES_CORRECTEUR_PAR_DEFAUT, actif: false },
  ecartees: new Set(),
  version: "inactif",
  filtrer: () => [],
  ignorer: () => {},
  ajouterMot: () => {},
  contester: () => {},
  decideur: false,
};

const Contexte = createContext<ValeurCorrecteur>(INACTIF);

export function useCorrecteur(): ValeurCorrecteur {
  return useContext(Contexte);
}

export function useEtatCorrecteur(): EtatCorrecteur {
  return useSyncExternalStore(surEtatCorrecteur, etatCorrecteur, etatCorrecteur);
}

/** Les mots d'une phrase (« Jean-Pierre Martin » → Jean-Pierre, Martin, Jean, Pierre). */
function mots(s: string, sortie: Set<string>) {
  for (const m of s.match(/[\p{L}][\p{L}'’-]*/gu) ?? []) {
    sortie.add(m);
    if (m.includes("-")) m.split("-").forEach((x) => x && sortie.add(x));
    const apres = m.replace(/^[\p{L}]['’]/u, "");
    if (apres !== m) sortie.add(apres);
  }
}

export function FournisseurCorrecteur({ children }: { children: ReactNode }) {
  const m = useMagasin();
  const officiel = useAnnuaireOfficiel();
  const reglages = m.parametres.correcteur;
  const [contestee, setContestee] = useState<{ r: Remarque; passage: string } | null>(null);

  const ecartees = useMemo(() => {
    // La dernière décision sur une règle fait foi.
    const parRegle = new Map<string, string>();
    for (const c of [...m.contestations].sort((a, b) => a.decideLe - b.decideLe)) if (c.decision) parRegle.set(c.regle, c.decision);
    return new Set([...parRegle].filter(([, d]) => d === "Règle écartée").map(([r]) => r));
  }, [m.contestations]);

  // Les mots connus : envoyés au travailleur une fois, puis seulement s'ils changent.
  useEffect(() => {
    const connus = new Set<string>();
    m.dictionnaire.forEach((d) => connus.add(d.mot));
    m.agents.forEach((a) => mots(`${a.prenom} ${a.nom}`, connus));
    officiel.fiches.forEach((f) => {
      mots(f.nom, connus);
      mots(f.commune, connus);
      if (f.responsable) mots(f.responsable.nom, connus);
    });
    officiel.maires.forEach((x) => mots(x.nom, connus));
    definirMotsConnus([...connus].sort());
  }, [m.dictionnaire, m.agents, officiel.fiches, officiel.maires]);

  // §POSTE-ALBERT-RELECTEUR : dans le logiciel, Albert relit aussi ; ses réponses relancent la relecture.
  const versionAlbert = useSyncExternalStore(abonnerRelecteur, versionRelecteur);
  useEffect(() => {
    if (__POSTE__) reglerRelecteur(reglages.actif && reglages.albert);
  }, [reglages.actif, reglages.albert]);
  // §POSTE-ALBERT-COMPLETION : la suite au fil de la saisie, indépendante du soulignement.
  useEffect(() => {
    if (__POSTE__) reglerCompletion(reglages.completion);
  }, [reglages.completion]);

  const enregistrer = useCallback(
    (c: Partial<ReglagesCorrecteur>) => void m.enregistrerParametres({ ...m.parametres, correcteur: { ...m.parametres.correcteur, ...c } }),
    [m],
  );

  const valeur = useMemo<ValeurCorrecteur>(
    () => ({
      reglages,
      ecartees,
      version: `${reglages.actif}|${reglages.niveau}|${reglages.ignores.length}|${reglages.regles.join(",")}|${[...ecartees].join(",")}|${m.dictionnaire.length}|${reglages.albert}|${versionAlbert}`,
      filtrer: (r) => appliquerReglages(r, reglages, ecartees),
      ignorer: (r) => enregistrer({ ignores: [...reglages.ignores.filter((x) => x !== cleIgnore(r)), cleIgnore(r)] }),
      ajouterMot: (mot) => {
        if (m.dictionnaire.some((d) => d.mot === mot)) return;
        void m.ecrireAvecSignal([["AddRecord", "Dictionnaire", null, { Mot: mot, AjouteLe: Date.now() / 1000 }]]);
      },
      contester: (r, texte) => {
        const p = phrases(texte).find((x) => x.debut <= r.debut && r.fin <= x.fin);
        setContestee({ r, passage: (p?.texte ?? r.extrait).slice(0, 300) });
      },
      decideur: estChefDivision(m.moi) || estAdministrateur(m.moi),
    }),
    [reglages, ecartees, enregistrer, m, versionAlbert],
  );

  return (
    <Contexte.Provider value={valeur}>
      {children}
      {contestee && (
        <FenetreContestation
          remarque={contestee.r}
          passage={contestee.passage}
          onFermer={() => setContestee(null)}
          onEnvoyer={(motif, commentaire, pourMoi) => {
            const r = contestee.r;
            void m.ecrireAvecSignal([
              ["AddRecord", "Contestations", null, { Regle: r.regle, Titre: r.titre, Extrait: r.extrait, Passage: contestee.passage, Motif: motif, Commentaire: commentaire, Le: Date.now() / 1000 }],
            ]);
            if (pourMoi) enregistrer({ regles: [...reglages.regles.filter((x) => x !== r.regle), r.regle] });
            else enregistrer({ ignores: [...reglages.ignores.filter((x) => x !== cleIgnore(r)), cleIgnore(r)] });
            setContestee(null);
          }}
        />
      )}
    </Contexte.Provider>
  );
}

// ————————————————————————————————————————————————————————————— Relire un texte

/** Les remarques sur un texte, relues un instant après la dernière frappe. */
export function useRemarques(texte: string, ctx: ContexteRedaction | null): Remarque[] {
  const c = useCorrecteur();
  const [brutes, setBrutes] = useState<{ texte: string; r: Remarque[] }>({ texte: "", r: [] });
  const cle = ctx ? JSON.stringify(ctx) : "";
  useEffect(() => {
    if (!ctx || !c.reglages.actif || !texte.trim()) {
      setBrutes({ texte, r: [] });
      return;
    }
    let vivant = true;
    const t = window.setTimeout(() => {
      void corriger(texte, ctx).then((r) => vivant && setBrutes({ texte, r }));
    }, 350);
    return () => {
      vivant = false;
      window.clearTimeout(t);
    };
    // c.version : un mot ajouté au dictionnaire, une règle écartée… et l'on relit.
  }, [texte, cle, c.reglages.actif, c.version]); // eslint-disable-line react-hooks/exhaustive-deps
  return useMemo(() => {
    // Pendant qu'on écrit, les anciennes remarques restent tant que leur passage n'a pas bougé.
    const r = brutes.texte === texte ? brutes.r : brutes.r.filter((x) => texte.slice(x.debut, x.fin) === x.extrait);
    return c.filtrer(r);
  }, [brutes, texte, c]);
}

// ————————————————————————————————————————————————————————————— La bulle

export interface Ancre {
  gauche: number;
  haut: number;
  bas: number;
}

const ORIGINE = (r: Remarque) => (r.origine === "albert" ? "Albert (IA)" : r.origine === "grammalecte" ? "Grammalecte" : r.source.libelle.startsWith("Charte") ? "Charte de l'État" : r.source.libelle.startsWith("Article") ? "Droit" : "Règle maison");

/**
 * §CORRECTEUR-BULLE — La bulle d'une remarque (ou de plusieurs au même endroit).
 * Rien ici ne prend le curseur : chaque bouton retient le clic (mousedown) pour que la zone de
 * texte garde la main, et Échap se traite dans la zone elle-même.
 */
export function BulleCorrection({ remarques, ancre, onAppliquer, onFermer, texte }: { remarques: Remarque[]; ancre: Ancre; onAppliquer: (r: Remarque, s: string) => void; onFermer: () => void; texte: string }) {
  const c = useCorrecteur();
  const boite = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<CSSProperties>({ left: ancre.gauche, top: ancre.bas + 6, visibility: "hidden" });
  const [pourquoi, setPourquoi] = useState<number | null>(null);

  useLayoutEffect(() => {
    const b = boite.current;
    if (!b) return;
    const l = b.offsetWidth;
    const h = b.offsetHeight;
    const gauche = Math.max(8, Math.min(ancre.gauche, window.innerWidth - l - 8));
    const dessous = ancre.bas + 6 + h < window.innerHeight - 8;
    setPos({ left: gauche, top: dessous ? ancre.bas + 6 : Math.max(8, ancre.haut - h - 6) });
  }, [ancre.gauche, ancre.haut, ancre.bas, remarques, pourquoi]);

  useEffect(() => {
    const dehors = (e: MouseEvent) => {
      if (boite.current && !boite.current.contains(e.target as Node)) onFermer();
    };
    const defile = () => onFermer();
    document.addEventListener("mousedown", dehors, true);
    window.addEventListener("scroll", defile, true);
    return () => {
      document.removeEventListener("mousedown", dehors, true);
      window.removeEventListener("scroll", defile, true);
    };
  }, [onFermer]);

  const retenir = (e: React.MouseEvent) => e.preventDefault();

  return createPortal(
    <div className="bulle-cor" ref={boite} style={pos} role="dialog" aria-label="Suggestion de correction" onMouseDown={retenir}>
      {remarques.slice(0, 3).map((r, i) => (
        <section key={`${r.regle}-${r.debut}-${i}`} className="bulle-cor__remarque">
          <p className="bulle-cor__tete">
            <span className={`bulle-cor__pastille bulle-cor__pastille--${aspect(r.famille)}`} aria-hidden="true" />
            <span className="bulle-cor__titre">{r.titre}</span>
            <span className="bulle-cor__origine">{ORIGINE(r)}</span>
          </p>
          <p className="bulle-cor__message">{r.message}</p>
          {r.suggestions.length > 0 && (
            <div className="bulle-cor__suggestions">
              {r.suggestions.slice(0, 5).map((s, n) => (
                <button key={s} type="button" className={`bulle-cor__suggestion ${n === 0 ? "bulle-cor__suggestion--premiere" : ""}`} onMouseDown={retenir} onClick={() => onAppliquer(r, s)} title={`Remplacer « ${r.extrait} » par « ${s} »`}>
                  {s.replace(/ /g, " ") || "(supprimer)"}
                </button>
              ))}
            </div>
          )}
          {pourquoi === i && (
            <div className="bulle-cor__pourquoi">
              <p>{r.explication}</p>
              <a className="fr-link fr-link--sm" href={r.source.url} target="_blank" rel="noopener noreferrer" title={`${r.source.libelle} — nouvelle fenêtre`}>
                {r.source.libelle}
              </a>
            </div>
          )}
          <p className="bulle-cor__actions">
            <button type="button" className="bulle-cor__action" aria-expanded={pourquoi === i} onMouseDown={retenir} onClick={() => setPourquoi(pourquoi === i ? null : i)}>
              <span className="fr-icon-question-line fr-icon--sm" aria-hidden="true" /> Pourquoi ?
            </button>
            <button type="button" className="bulle-cor__action" onMouseDown={retenir} onClick={() => { c.ignorer(r); onFermer(); }}>
              Ignorer
            </button>
            {r.famille === "orthographe" && r.origine === "grammalecte" && (
              <button type="button" className="bulle-cor__action" onMouseDown={retenir} onClick={() => { c.ajouterMot(r.extrait); onFermer(); }} title="Le mot ne sera plus signalé, pour personne dans la division">
                Ajouter au dictionnaire
              </button>
            )}
            {/* Une remarque d'Albert ne vient pas d'une règle : rien à contester auprès de la division, on l'ignore. */}
            {r.origine !== "albert" && (
              <button type="button" className="bulle-cor__action" onMouseDown={retenir} onClick={() => { c.contester(r, texte); onFermer(); }}>
                Contester
              </button>
            )}
          </p>
        </section>
      ))}
    </div>,
    document.body,
  );
}

// ————————————————————————————————————————————————————————————— Contester

const MOTIFS = [
  { valeur: "Pas une faute ici", texte: "Ce n'est pas une faute dans ce contexte" },
  { valeur: "Règle inadaptée à la division", texte: "La règle ne convient pas à nos courriers" },
  { valeur: "Autre", texte: "Autre raison" },
];

function FenetreContestation({ remarque, passage, onFermer, onEnvoyer }: { remarque: Remarque; passage: string; onFermer: () => void; onEnvoyer: (motif: string, commentaire: string, pourMoi: boolean) => void }) {
  const [motif, setMotif] = useState(MOTIFS[0].valeur);
  const [commentaire, setCommentaire] = useState("");
  const [pourMoi, setPourMoi] = useState(false);
  const envoyer = (e: FormEvent) => {
    e.preventDefault();
    onEnvoyer(motif, commentaire.trim(), pourMoi);
  };
  return (
    <Fenetre titre="Contester une remarque du correcteur" onFermer={onFermer}>
      <form onSubmit={envoyer}>
        <div className="contestation__rappel">
          <p className="fr-text--sm fr-mb-1v"><strong>{remarque.titre}</strong> — {remarque.message}</p>
          <p className="fr-text--xs texte-discret fr-mb-0">« {passage} »</p>
        </div>
        <fieldset className="fr-fieldset fr-mt-2w">
          <legend className="fr-fieldset__legend fr-text--regular">Pourquoi la contestez-vous ?</legend>
          {MOTIFS.map((x) => (
            <div className="fr-fieldset__element" key={x.valeur}>
              <div className="fr-radio-group">
                <input type="radio" id={`motif-${x.valeur}`} name="motif" checked={motif === x.valeur} onChange={() => setMotif(x.valeur)} />
                <label className="fr-label" htmlFor={`motif-${x.valeur}`}>{x.texte}</label>
              </div>
            </div>
          ))}
        </fieldset>
        <div className="fr-input-group">
          <label className="fr-label" htmlFor="contestation-commentaire">
            Un mot d'explication <span className="fr-hint-text">Facultatif. Il aidera à trancher.</span>
          </label>
          <textarea id="contestation-commentaire" className="fr-input" rows={3} value={commentaire} onChange={(e) => setCommentaire(e.target.value)} />
        </div>
        <div className="fr-checkbox-group fr-mb-2w">
          <input type="checkbox" id="contestation-pour-moi" checked={pourMoi} onChange={(e) => setPourMoi(e.target.checked)} />
          <label className="fr-label" htmlFor="contestation-pour-moi">
            Ne plus me signaler cette règle, nulle part
            <span className="fr-hint-text">Sinon, seule cette remarque disparaît. Vous pourrez revenir sur ce choix dans Mes réglages.</span>
          </label>
        </div>
        <p className="fr-text--sm texte-discret">
          Votre contestation, avec le passage cité, est visible de l'équipe dans la page du correcteur. Le chef de division ou l'administrateur peut décider d'écarter la règle pour toute la division.
        </p>
        <ul className="fr-btns-group fr-btns-group--inline fr-btns-group--right">
          <li><button type="button" className="fr-btn fr-btn--secondary" onClick={onFermer}>Annuler</button></li>
          <li><button type="submit" className="fr-btn">Envoyer la contestation</button></li>
        </ul>
      </form>
    </Fenetre>
  );
}

// ————————————————————————————————————————————————————————————— Un champ de texte corrigé

// Les attributs d'un textarea : ceux d'un input s'y retrouvent tous (id, placeholder, required…).
type AttributsZone = Omit<React.TextareaHTMLAttributes<HTMLTextAreaElement>, "value" | "onChange">;

/**
 * §CORRECTEUR-ZONE — Une zone de saisie ordinaire (textarea ou input), soulignée.
 *
 * Le navigateur ne sait pas souligner une partie d'un champ de saisie. Un calque transparent,
 * posé exactement au-dessus et réglé sur la même police, les mêmes marges et le même défilement,
 * porte les soulignements ; il laisse passer les clics. Un clic dans un mot souligné (ou les
 * flèches du clavier) ouvre la bulle.
 */
export function ZoneCorrigee({
  valeur,
  onValeur,
  profil,
  multiligne = true,
  champRef,
  ...attributs
}: AttributsZone & {
  valeur: string;
  onValeur: (v: string) => void;
  profil: ContexteRedaction["profil"] | null;
  multiligne?: boolean;
  champRef?: React.Ref<HTMLTextAreaElement & HTMLInputElement>;
}) {
  const c = useCorrecteur();
  const actif = c.reglages.actif && profil !== null;
  const remarques = useRemarques(valeur, actif && profil ? { profil } : null);
  const champ = useRef<HTMLTextAreaElement & HTMLInputElement>(null);
  const calque = useRef<HTMLDivElement>(null);
  const [style, setStyle] = useState<CSSProperties>({});
  const [ouvert, setOuvert] = useState<{ remarques: Remarque[]; ancre: Ancre } | null>(null);

  const lier = useCallback(
    (el: HTMLTextAreaElement & HTMLInputElement) => {
      (champ as React.MutableRefObject<typeof el>).current = el;
      if (typeof champRef === "function") champRef(el);
      else if (champRef) (champRef as React.MutableRefObject<typeof el>).current = el;
    },
    [champRef],
  );

  // Le calque copie la géométrie du champ, et la suit.
  useLayoutEffect(() => {
    const el = champ.current;
    if (!el || !actif) return;
    const copier = () => {
      const s = getComputedStyle(el);
      const barre = el.offsetWidth - el.clientWidth - parseFloat(s.borderLeftWidth) - parseFloat(s.borderRightWidth);
      setStyle({
        font: s.font,
        letterSpacing: s.letterSpacing,
        lineHeight: s.lineHeight,
        textIndent: s.textIndent,
        textTransform: s.textTransform,
        paddingTop: s.paddingTop,
        paddingBottom: s.paddingBottom,
        paddingLeft: s.paddingLeft,
        paddingRight: `calc(${s.paddingRight} + ${Math.max(0, barre)}px)`,
        borderTopWidth: s.borderTopWidth,
        borderBottomWidth: s.borderBottomWidth,
        borderLeftWidth: s.borderLeftWidth,
        borderRightWidth: s.borderRightWidth,
        width: el.offsetWidth,
        height: el.offsetHeight,
        top: el.offsetTop,
        left: el.offsetLeft,
      });
    };
    copier();
    const o = new ResizeObserver(copier);
    o.observe(el);
    return () => o.disconnect();
  }, [actif, multiligne]);

  const defiler = () => {
    if (calque.current && champ.current) {
      calque.current.scrollTop = champ.current.scrollTop;
      calque.current.scrollLeft = champ.current.scrollLeft;
    }
  };
  useEffect(defiler, [valeur, remarques]);

  const ouvrirAuCurseur = () => {
    const el = champ.current;
    if (!el || el.selectionStart !== el.selectionEnd) return setOuvert(null);
    const p = el.selectionStart ?? 0;
    const ici = remarques.filter((r) => p >= r.debut && p <= r.fin);
    if (!ici.length) return setOuvert(null);
    const i = remarques.indexOf(ici[0]);
    const marque = calque.current?.querySelector<HTMLElement>(`[data-cor="${i}"]`);
    const rect = (marque ?? el).getBoundingClientRect();
    setOuvert({ remarques: ici, ancre: { gauche: rect.left, haut: rect.top, bas: rect.bottom } });
  };

  const appliquer = (r: Remarque, s: string) => {
    const nouveau = valeur.slice(0, r.debut) + s + valeur.slice(r.fin);
    onValeur(nouveau);
    setOuvert(null);
    requestAnimationFrame(() => {
      const el = champ.current;
      if (el) {
        el.focus();
        el.setSelectionRange(r.debut + s.length, r.debut + s.length);
      }
    });
  };

  const { onKeyDown, onKeyUp, onMouseUp, onScroll, className, ...reste } = attributs;
  const commun = {
    ...reste,
    ref: lier,
    className,
    value: valeur,
    spellCheck: actif ? false : reste.spellCheck,
    onChange: (e: React.ChangeEvent<HTMLTextAreaElement & HTMLInputElement>) => {
      setOuvert(null);
      onValeur(e.target.value);
    },
    onScroll: (e: React.UIEvent<HTMLTextAreaElement & HTMLInputElement>) => {
      defiler();
      onScroll?.(e as never);
    },
    onKeyDown: (e: React.KeyboardEvent<HTMLTextAreaElement & HTMLInputElement>) => {
      if (e.key === "Escape" && ouvert) {
        e.preventDefault();
        e.stopPropagation();
        setOuvert(null);
        return;
      }
      onKeyDown?.(e as never);
    },
    onKeyUp: (e: React.KeyboardEvent<HTMLTextAreaElement & HTMLInputElement>) => {
      if (/^(Arrow|Home|End|Page)/.test(e.key)) ouvrirAuCurseur();
      onKeyUp?.(e as never);
    },
    onMouseUp: (e: React.MouseEvent<HTMLTextAreaElement & HTMLInputElement>) => {
      ouvrirAuCurseur();
      onMouseUp?.(e as never);
    },
  };

  if (!actif) return multiligne ? <textarea {...(commun as React.TextareaHTMLAttributes<HTMLTextAreaElement>)} /> : <input {...(commun as React.InputHTMLAttributes<HTMLInputElement>)} />;

  // Le texte du calque, découpé autour des remarques (sans chevauchement : la première l'emporte).
  const morceaux: ReactNode[] = [];
  let curseur = 0;
  remarques.forEach((r, i) => {
    if (r.debut < curseur) return;
    morceaux.push(valeur.slice(curseur, r.debut));
    morceaux.push(
      <mark key={i} data-cor={i} className={`cor cor--${aspect(r.famille)}`}>
        {valeur.slice(r.debut, r.fin)}
      </mark>,
    );
    curseur = r.fin;
  });
  morceaux.push(valeur.slice(curseur) + (multiligne ? "​" : ""));

  return (
    <span className={`zone-cor ${multiligne ? "zone-cor--multi" : ""}`}>
      {multiligne ? <textarea {...(commun as React.TextareaHTMLAttributes<HTMLTextAreaElement>)} /> : <input {...(commun as React.InputHTMLAttributes<HTMLInputElement>)} />}
      <div className={`zone-cor__calque ${multiligne ? "" : "zone-cor__calque--ligne"}`} ref={calque} style={style} aria-hidden="true">
        {morceaux}
      </div>
      {remarques.length > 0 && (
        <span className="fr-sr-only" aria-live="polite">
          {remarques.length} {remarques.length > 1 ? "remarques" : "remarque"} du correcteur
        </span>
      )}
      {ouvert && <BulleCorrection remarques={ouvert.remarques} ancre={ouvert.ancre} texte={valeur} onAppliquer={appliquer} onFermer={() => setOuvert(null)} />}
    </span>
  );
}

/** Le résumé d'une liste de remarques, par famille (« 2 fautes, 1 détail de typographie »). */
export function resumeRemarques(r: Remarque[]): { faute: number; typo: number; style: number } {
  return {
    faute: r.filter((x) => aspect(x.famille) === "faute").length,
    typo: r.filter((x) => aspect(x.famille) === "typo").length,
    style: r.filter((x) => aspect(x.famille) === "style").length,
  };
}

export { LIBELLES_FAMILLES };
