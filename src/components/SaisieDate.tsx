/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §SAISIE-DATE-CHAMP — Version 0.90.0 : le champ de date unique de l'outil, à la française.
 *
 * Il remplace tous les champs `type="date"` du navigateur, qui affichaient « mm/dd/yyyy » sur un poste
 * qui n'est pas en français et ouvraient le calendrier de Windows, sans la matière ni rien de la division.
 * - On lit toujours jj/mm/aaaa ; on peut aussi écrire « 18/12 », « vendredi », « dans 2 semaines »,
 *   « fin janvier », « J-15 » (§SAISIE-DATE-LECTURE) : l'interprétation s'affiche pendant la frappe.
 * - Le calendrier (§SAISIE-DATE-CALENDRIER) montre les fériés, les vacances de la zone B, les fermetures
 *   du service et, si on la lui donne, les absences de la personne concernée ; il se pilote au clavier
 *   comme le veut le RGAA (flèches, Page précédente/suivante, Début/Fin, Entrée, Échap).
 * - Une date qui tombe un week-end, un jour férié ou un jour de fermeture reçoit un mot discret, avec le
 *   jour ouvré d'avant en un geste (§SAISIE-DATE-REMARQUE).
 *
 * La valeur échangée avec l'écran reste « AAAA-MM-JJ » (ou "" pour aucune date), comme avant : un écran
 * passe d'un `<input type="date">` à `<SaisieDate>` sans changer sa logique.
 */
import { CSSProperties, KeyboardEvent, ReactNode, useEffect, useId, useMemo, useRef, useState } from "react";
import { useMagasinFacultatif } from "../donnees/magasin";
import { usePiegeFocus } from "../hooks/usePiegeFocus";
import { absencesDuJour, depuisIso, ensembleConges, fermetureDu, texteAbsence } from "../lib/conges";
import { jourLocalIso } from "../lib/dates";
import { ajouterJours, jourDeLaSemaine } from "../lib/delais";
import {
  ajouterMoisIso, ContexteJours, dateEnToutesLettres, formaterDate, grilleDuMois, infosJour, isoValide, JOURS_LONGS, lireDate, MOIS_LONGS, phraseJour, raccourcisDate, remarqueJour,
} from "../lib/saisieDate";
import { useVacances } from "../technique/calendrierScolaire";
import { BulleFlottante } from "./BulleFlottante";

/** Ce que l'outil sait des jours (vacances, fermetures, absences de `agent`), pour le calendrier et les remarques. */
export function useContexteJours(agent?: number): ContexteJours {
  const vacances = useVacances();
  const m = useMagasinFacultatif();
  const fermetures = m?.fermetures;
  const conges = m?.conges;
  const indispos = m?.indisponibilites;
  const agents = m?.agents;
  return useMemo(() => {
    const poses = agent && conges ? ensembleConges(conges.filter((c) => c.agent === agent)) : null;
    const lui = agent ? agents?.filter((a) => a.id === agent) : undefined;
    return {
      vacances,
      fermeture: fermetures ? (iso: string) => fermetureDu(depuisIso(iso), fermetures)?.libelle ?? null : undefined,
      absence:
        poses && lui?.length
          ? (iso: string) => {
              const a = absencesDuJour(depuisIso(iso), lui, poses, indispos ?? [])[0];
              return a ? texteAbsence(a) : null;
            }
          : undefined,
    };
  }, [vacances, fermetures, conges, indispos, agents, agent]);
}

export interface ProprietesSaisieDate {
  /** « AAAA-MM-JJ », ou "" pour aucune date. */
  valeur: string;
  onChange: (iso: string) => void;
  /** Pour un `<label htmlFor>` ; sans id, donnez `libelle`. */
  id?: string;
  /** Nom accessible quand le champ n'a pas d'étiquette visible ; sert aussi de titre au calendrier. */
  libelle?: string;
  desactive?: boolean;
  petit?: boolean;
  /** Bornes, « AAAA-MM-JJ ». */
  min?: string;
  max?: string;
  /** Pour un formulaire lu par FormData : un champ caché porte la valeur « AAAA-MM-JJ ». */
  name?: string;
  requis?: boolean;
  /** Faux : pas de remarque sur les week-ends, fériés et vacances (une date de naissance, une fermeture…). */
  remarques?: boolean;
  /** La personne concernée : ses absences apparaissent dans le calendrier. */
  agent?: number;
  /** Raccourcis propres à l'écran (« Veille du CTSD »…), ajoutés à ceux de l'outil. */
  raccourcis?: { libelle: string; iso: string }[];
  /** Appelé à la sortie du champ (après l'éventuelle mise à jour). */
  onQuitter?: () => void;
}

const FORMAT_COMPLET = /^\s*\d{1,2}[/.\s-]\d{1,2}[/.\s-]\d{4}\s*$/;

export function SaisieDate({ valeur, onChange, id, libelle, desactive = false, petit = false, min, max, name, requis = false, remarques = true, agent, raccourcis, onQuitter }: ProprietesSaisieDate) {
  const auto = useId();
  const idChamp = id ?? `date-${auto}`;
  const idMessage = `${idChamp}-message`;
  const ctx = useContexteJours(agent);
  const [texte, setTexte] = useState(formaterDate(valeur));
  const [ouvert, setOuvert] = useState(false);
  const [actif, setActif] = useState(false); // le focus est dans le champ (ou son calendrier)
  const racine = useRef<HTMLSpanElement>(null);
  const bouton = useRef<HTMLButtonElement>(null);
  const aujourdhui = jourLocalIso();

  // La valeur change de l'extérieur (enregistrement, autre poste) : on réaffiche, sauf pendant la frappe.
  const derniere = useRef(valeur);
  useEffect(() => {
    if (valeur !== derniere.current) {
      derniere.current = valeur;
      setTexte(formaterDate(valeur));
    }
  }, [valeur]);

  const lu = lireDate(texte, aujourdhui);
  const horsBornes = !!lu && ((min && lu < min) || (max && lu > max));
  const enAttente = lu !== null && lu !== valeur; // tapé mais pas encore pris en compte
  const remarque = remarques && actif && !enAttente && valeur ? remarqueJour(valeur, ctx) : null;

  const valider = (iso: string) => {
    derniere.current = iso;
    setTexte(formaterDate(iso));
    if (iso !== valeur) onChange(iso);
  };
  /** Prend en compte ce qui est tapé ; vrai si c'est fait. */
  const prendre = () => {
    if (lu === null || horsBornes) return false;
    valider(lu);
    return true;
  };

  const message: { texte: ReactNode; ton: "info" | "erreur" | "remarque" } | null = !actif
    ? lu === null
      ? { texte: "Date non comprise : écrivez-la sous la forme jj/mm/aaaa.", ton: "erreur" }
      : null
    : lu === null
      ? { texte: <>Je ne comprends pas cette date. Essayez « 18/12/2026 », « vendredi » ou « dans 2 semaines ».</>, ton: "erreur" }
      : horsBornes
        ? { texte: min && lu < min ? `Choisissez une date à partir du ${formaterDate(min)}.` : `Choisissez une date jusqu'au ${formaterDate(max!)}.`, ton: "erreur" }
        : enAttente && lu && !FORMAT_COMPLET.test(texte)
          ? { texte: <>{dateEnToutesLettres(lu)} <kbd>Entrée</kbd></>, ton: "info" }
          : remarque
            ? {
                texte: (
                  <>
                    {remarque.texte}
                    {remarque.proposition ? (
                      <>
                        {" : "}
                        <button type="button" className="saisie-date__proposition" onClick={() => valider(remarque.proposition!)}>
                          le {dateEnToutesLettres(remarque.proposition, false)} ?
                        </button>
                      </>
                    ) : "."}
                  </>
                ),
                ton: "remarque",
              }
            : null;

  const clavier = (e: KeyboardEvent<HTMLInputElement>) => {
    if ((e.key === "ArrowDown" && (e.altKey || !texte)) || (e.key === "F4" && !e.altKey)) {
      e.preventDefault();
      setOuvert(true);
    } else if (e.key === "Enter" && enAttente) {
      // Première Entrée : on prend la date ; la suivante envoie le formulaire, comme d'habitude.
      e.preventDefault();
      prendre();
    } else if ((e.key === "ArrowUp" || e.key === "ArrowDown") && valeur && !enAttente) {
      // Flèches haut et bas : un jour de plus ou de moins (Maj : une semaine), comme dans un tableur.
      e.preventDefault();
      valider(ajouterJours(valeur, (e.key === "ArrowUp" ? 1 : -1) * (e.shiftKey ? 7 : 1)));
    }
  };

  return (
    <span
      ref={racine}
      className={`saisie-date${petit ? " saisie-date--petit" : ""}${desactive ? " saisie-date--desactive" : ""}`}
      onFocus={() => setActif(true)}
      onBlur={(e) => {
        const vers = e.relatedTarget as Node | null;
        if (vers && (racine.current?.contains(vers) || document.querySelector(".saisie-date-cal")?.contains(vers))) return;
        setActif(false);
      }}
    >
      <input
        id={idChamp}
        type="text"
        className={`fr-input saisie-date__champ${petit ? " fr-input--sm" : ""}${message?.ton === "erreur" ? " fr-input--error" : ""}`}
        aria-label={id ? undefined : libelle}
        aria-describedby={message ? idMessage : undefined}
        aria-invalid={message?.ton === "erreur" || undefined}
        placeholder="jj/mm/aaaa"
        autoComplete="off"
        spellCheck={false}
        disabled={desactive}
        required={requis}
        value={texte}
        onChange={(e) => {
          const t = e.target.value;
          setTexte(t);
          // Une date complète en chiffres se prend tout de suite (un formulaire peut l'envoyer sans sortir du champ).
          const l = lireDate(t, aujourdhui);
          if (l !== null && (FORMAT_COMPLET.test(t) || l === "") && !((min && l && l < min) || (max && l && l > max))) {
            derniere.current = l;
            if (l !== valeur) onChange(l);
          }
        }}
        onKeyDown={clavier}
        onBlur={(e) => {
          const vers = e.relatedTarget as Node | null;
          if (vers && document.querySelector(".saisie-date-cal")?.contains(vers)) return;
          prendre();
          onQuitter?.();
        }}
      />
      <button
        ref={bouton}
        type="button"
        className="saisie-date__bouton fr-icon-calendar-line"
        aria-label={`Choisir dans le calendrier${libelle ? ` : ${libelle}` : ""}`}
        title="Choisir dans le calendrier (Alt + flèche bas)"
        aria-haspopup="dialog"
        aria-expanded={ouvert}
        disabled={desactive}
        onClick={() => setOuvert((o) => !o)}
      />
      {name && <input type="hidden" name={name} value={valeur} />}
      {message && (
        <span id={idMessage} className={`saisie-date__message saisie-date__message--${message.ton}`} role={message.ton === "erreur" ? "alert" : "status"}>
          {message.texte}
        </span>
      )}
      {ouvert && (
        <CalendrierDate
          ancre={racine.current}
          titre={libelle ?? "Choisir une date"}
          valeur={lu && !horsBornes ? lu : valeur}
          min={min}
          max={max}
          ctx={ctx}
          raccourcis={raccourcis}
          effacable={!requis}
          onChoisir={(iso) => {
            valider(iso);
            setOuvert(false);
            requestAnimationFrame(() => racine.current?.querySelector<HTMLInputElement>("input")?.focus());
          }}
          onFermer={() => setOuvert(false)}
        />
      )}
    </span>
  );
}

/* ------------------------------------------------------------------------------------------------
 * §SAISIE-DATE-CALENDRIER — Le calendrier déroulant, en verre léger, accroché au champ ou à la pastille.
 * --------------------------------------------------------------------------------------------- */

const JOURS_ENTETE = ["L", "M", "M", "J", "V", "S", "D"];
const JOURS_ENTETE_LONGS = ["lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche"];
const capitale = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function CalendrierDate({ ancre, titre, valeur, min, max, ctx, raccourcis = [], effacable = true, onChoisir, onFermer }: {
  ancre: HTMLElement | null;
  titre: string;
  valeur: string;
  min?: string;
  max?: string;
  ctx: ContexteJours;
  raccourcis?: { libelle: string; iso: string }[];
  effacable?: boolean;
  onChoisir: (iso: string) => void;
  onFermer: () => void;
}) {
  const aujourdhui = jourLocalIso();
  const depart = isoValide(valeur) ? valeur : min && aujourdhui < min ? min : aujourdhui;
  const [actif, setActif] = useState(depart);
  const [sens, setSens] = useState(0);
  const [survol, setSurvol] = useState<string | null>(null);
  const boite = useRef<HTMLDivElement>(null);
  const grille = useRef<HTMLDivElement>(null);
  const idTitre = useId();
  usePiegeFocus(boite, { initial: "aucun" });

  const annee = Number(actif.slice(0, 4));
  const mois = Number(actif.slice(5, 7));
  const jours = useMemo(() => grilleDuMois(annee, mois), [annee, mois]);
  const semaines = jours.slice(35).some((j) => Number(j.slice(5, 7)) === mois) ? 6 : 5;
  const infos = useMemo(() => new Map(jours.map((j) => [j, infosJour(j, ctx)])), [jours, ctx]);
  const permis = (j: string) => (!min || j >= min) && (!max || j <= max);
  const tous = [...raccourcisDate(aujourdhui, ctx.vacances), ...raccourcis].filter((r) => permis(r.iso));

  // Le focus suit le jour actif (après la mise en place de la bulle, qui pose le sien).
  const premier = useRef(true);
  useEffect(() => {
    const poser = () => grille.current?.querySelector<HTMLButtonElement>(`[data-jour="${actif}"]`)?.focus({ preventScroll: true });
    if (premier.current) {
      premier.current = false;
      const t = requestAnimationFrame(poser);
      return () => cancelAnimationFrame(t);
    }
    poser();
  }, [actif]);

  const aller = (iso: string) => {
    if (iso.slice(0, 7) !== actif.slice(0, 7)) setSens(iso > actif ? 1 : -1);
    setActif(iso);
  };
  const clavier = (e: KeyboardEvent) => {
    const pas: Record<string, () => string> = {
      ArrowLeft: () => ajouterJours(actif, -1),
      ArrowRight: () => ajouterJours(actif, 1),
      ArrowUp: () => ajouterJours(actif, -7),
      ArrowDown: () => ajouterJours(actif, 7),
      Home: () => ajouterJours(actif, -((jourDeLaSemaine(actif) + 6) % 7)),
      End: () => ajouterJours(actif, 6 - ((jourDeLaSemaine(actif) + 6) % 7)),
      PageUp: () => ajouterMoisIso(actif, e.shiftKey ? -12 : -1),
      PageDown: () => ajouterMoisIso(actif, e.shiftKey ? 12 : 1),
    };
    if (pas[e.key]) {
      e.preventDefault();
      e.stopPropagation();
      aller(pas[e.key]());
    }
  };

  const montre = survol ?? actif;
  const infoMontre = infos.get(montre) ?? infosJour(montre, ctx);
  const ligneInfo = [infoMontre.weekEnd && !infoMontre.ferie ? "Week-end" : "", phraseJour(infoMontre)].filter(Boolean).join(" · ");
  const presents = {
    ferme: jours.some((j) => { const i = infos.get(j)!; return Number(j.slice(5, 7)) === mois && (i.ferie || i.fermeture); }),
    vacances: jours.some((j) => Number(j.slice(5, 7)) === mois && infos.get(j)!.vacances),
    absence: jours.some((j) => Number(j.slice(5, 7)) === mois && infos.get(j)!.absence),
  };

  return (
    <BulleFlottante ancre={ancre} titre={titre} onFermer={onFermer} largeur={20.5}>
      <div
        ref={boite}
        className="saisie-date-cal"
        onKeyDown={(e) => {
          // Le calendrier est rendu hors du formulaire, mais React fait remonter ses touches vers l'écran
          // qui contient le champ : on garde pour lui Entrée et Espace (Tab, lui, doit passer : §PIEGE-FOCUS).
          if (e.key === "Enter" || e.key === " ") e.stopPropagation();
        }}
      >
        <div className="saisie-date-cal__tete">
          <button type="button" className="saisie-date-cal__fleche fr-icon-arrow-left-s-line m-aimantable" aria-label="Mois précédent" title="Mois précédent (Page précédente)" onClick={() => aller(ajouterMoisIso(actif, -1))} />
          <strong id={idTitre} className="saisie-date-cal__mois" aria-live="polite">{capitale(MOIS_LONGS[mois - 1])} {annee}</strong>
          <button type="button" className="saisie-date-cal__fleche fr-icon-arrow-right-s-line m-aimantable" aria-label="Mois suivant" title="Mois suivant (Page suivante)" onClick={() => aller(ajouterMoisIso(actif, 1))} />
        </div>
        {tous.length > 0 && (
          <div className="saisie-date-cal__raccourcis" role="group" aria-label="Raccourcis">
            {tous.map((r) => (
              <button key={r.libelle} type="button" className="saisie-date-cal__raccourci" title={dateEnToutesLettres(r.iso)} onClick={() => onChoisir(r.iso)}>
                {r.libelle}
              </button>
            ))}
          </div>
        )}
        <div ref={grille} role="grid" aria-labelledby={idTitre} className="saisie-date-cal__grille" onKeyDown={clavier} onMouseLeave={() => setSurvol(null)}>
          <div role="row" className="saisie-date-cal__ligne">
            {JOURS_ENTETE.map((j, i) => (
              <span key={i} role="columnheader" className="saisie-date-cal__entete" title={JOURS_ENTETE_LONGS[i]}>
                <abbr title={JOURS_ENTETE_LONGS[i]}>{j}</abbr>
              </span>
            ))}
          </div>
          <div key={`${annee}-${mois}`} className="saisie-date-cal__corps" style={{ "--sens": sens } as CSSProperties}>
            {Array.from({ length: semaines }, (_, s) => (
              <div role="row" key={s} className="saisie-date-cal__ligne">
                {jours.slice(s * 7, s * 7 + 7).map((j, c) => {
                  const i = infos.get(j)!;
                  const veille = c > 0 ? infos.get(jours[s * 7 + c - 1]) : undefined;
                  const lendemain = c < 6 ? infos.get(jours[s * 7 + c + 1]) : undefined;
                  const classes = [
                    "saisie-date-cal__jour",
                    Number(j.slice(5, 7)) !== mois && "est-hors-mois",
                    i.weekEnd && "est-week-end",
                    (i.ferie || i.fermeture) && "est-ferme",
                    i.vacances && "est-vacances",
                    i.vacances && veille?.vacances !== i.vacances && "est-vacances-debut",
                    i.vacances && lendemain?.vacances !== i.vacances && "est-vacances-fin",
                    i.absence && "est-absent",
                    j === aujourdhui && "est-aujourdhui",
                    j === valeur && "est-choisi",
                  ].filter(Boolean).join(" ");
                  const phrase = phraseJour(i);
                  return (
                    <span role="gridcell" key={j} className="saisie-date-cal__case" aria-selected={j === valeur}>
                      <button
                        type="button"
                        data-jour={j}
                        className={classes}
                        tabIndex={j === actif ? 0 : -1}
                        disabled={!permis(j)}
                        aria-label={`${capitale(dateEnToutesLettres(j))}${j === aujourdhui ? ", aujourd'hui" : ""}${phrase ? `, ${phrase}` : ""}`}
                        aria-current={j === aujourdhui ? "date" : undefined}
                        onClick={() => onChoisir(j)}
                        onMouseEnter={() => setSurvol(j)}
                        onFocus={() => setActif(j)}
                      >
                        <span className="saisie-date-cal__num">{Number(j.slice(8, 10))}</span>
                      </button>
                    </span>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
        <p className="saisie-date-cal__info" aria-hidden="true">
          <strong>{capitale(JOURS_LONGS[jourDeLaSemaine(montre)])} {Number(montre.slice(8, 10)) === 1 ? "1er" : Number(montre.slice(8, 10))} {MOIS_LONGS[Number(montre.slice(5, 7)) - 1]}</strong>
          {ligneInfo && <span> · {ligneInfo}</span>}
        </p>
        {(presents.ferme || presents.vacances || presents.absence) && (
          <p className="saisie-date-cal__legende" aria-hidden="true">
            {presents.ferme && <span><i className="saisie-date-cal__marque saisie-date-cal__marque--ferme" /> Férié ou fermé</span>}
            {presents.vacances && <span><i className="saisie-date-cal__marque saisie-date-cal__marque--vacances" /> Vacances (zone B)</span>}
            {presents.absence && <span><i className="saisie-date-cal__marque saisie-date-cal__marque--absent" /> Absence</span>}
          </p>
        )}
        {effacable && valeur && (
          <div className="saisie-date-cal__pied">
            <button type="button" className="fr-btn fr-btn--tertiary-no-outline fr-btn--sm fr-icon-close-circle-line fr-btn--icon-left" onClick={() => onChoisir("")}>Effacer la date</button>
          </div>
        )}
      </div>
    </BulleFlottante>
  );
}
