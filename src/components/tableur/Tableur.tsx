/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §TABLEUR — Version 0.111.0 : le tableur ouvert : ruban, barre de formule, grille, onglets, et les fenêtres qui
 * s'y accrochent. Tout l'état est dans la Session (§CLASSEUR-SESSION) ; ici, on ne fait que l'écouter.
 */
import { ReactNode, useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { Axe } from "../../lib/classeur/refs";
import type { Session } from "../../lib/classeur/session";
import { UAI } from "../../lib/annuaireOutils";
import { rabatEn } from "../../lib/classeur/rabats";
import { zonesFiltre } from "../../lib/classeur/trierFiltrer";
import { entreesRabat } from "./Rabats";
import { BarreFormule } from "./BarreFormule";
import { ApercuEcole, OngletEcoles, VoletEcoles } from "./Ecoles";
import { VoletAlbert } from "./Albert";
import { VoletGraphique } from "./Graphique";
import { VoletVerifier } from "./Verifier";
import { ChoixListe, FenetreTri, FiltreColonne, NoteCase } from "./Bulles";
import { Curseur, Grille, PriseGrille } from "./Grille";
import { Entree, MenuTableur } from "./Menu";
import { Onglets } from "./Onglets";
import { Imprimer } from "./Imprimer";
import { entreesCocher, entreesFiger, Fenetres, RubanTableur } from "./RubanTableur";
import { VoletFonctions, VoletRecherche, VoletRegles, VoletSaisie } from "./Volets";

const CLE_RABATS = "pilotage-dpm:rabats-tableur";
const CLE_ZOOM = "pilotage-dpm:zoom-tableur";
const lireZoom = () => {
  try {
    const z = Number(localStorage.getItem(CLE_ZOOM));
    return z >= 0.5 && z <= 2 ? z : 1;
  } catch {
    return 1;
  }
};

export function Tableur({ s, titre, plein, moi, curseurs, eclairs, volet, onVoletFerme, onDocument }: {
  s: Session;
  /** Le titre du classeur, pour le pied des pages imprimées. */
  titre: string;
  /** Le plein écran, et de quoi l'ouvrir ou le quitter (§TABLEUR-PLEIN). */
  plein: { oui: boolean; basculer: () => void; etat?: ReactNode };
  /** Mon nom, pour signer une note. */
  moi: string;
  curseurs?: Curseur[];
  eclairs?: { cle: string; plage: Curseur["plage"]; couleur: string }[];
  /** 0.117.0 : insérer la sélection dans un document de Rédiger (§TABLEUR-VERS-DOCUMENT). */
  onDocument?: () => void;
  /** Un volet de plus (l'historique), qui prend la place des autres. */
  volet?: ReactNode;
  onVoletFerme?: () => void;
}) {
  const version = useSyncExternalStore(s.abonner, s.lireVersion);
  const prise = useRef<PriseGrille>(null);
  const milieu = useRef<HTMLDivElement>(null);
  const [ecole, setEcole] = useState<OngletEcoles | null>(null);
  const [zoom, setZoom] = useState(lireZoom);
  const [cote, setCote] = useState<Fenetres | "recherche" | null>(null);
  const [menu, setMenu] = useState<{ x: number; y: number; axe: Axe | null } | null>(null);
  const [filtre, setFiltre] = useState<{ c: number; ancre: HTMLElement; tableau?: string } | null>(null);
  const [choix, setChoix] = useState<HTMLElement | null>(null);
  const [note, setNote] = useState<HTMLElement | null>(null);
  const [tri, setTri] = useState(false);
  const [impression, setImpression] = useState(false);
  const imprimer = () => s.valider() && setImpression(true);

  // Ce que j'ai plié reste plié d'une fois sur l'autre, sur ce poste.
  useEffect(() => {
    try {
      for (const [id, oui] of JSON.parse(localStorage.getItem(CLE_RABATS) ?? "[]") as [string, boolean][]) if (!s.plies.has(id)) s.plies.set(id, oui);
    } catch {
      /* rien de gardé : chaque rabat est dans son état de départ */
    }
    s.surPlis = () => {
      try {
        const m = new Map([...(JSON.parse(localStorage.getItem(CLE_RABATS) ?? "[]") as [string, boolean][]), ...s.plies]);
        localStorage.setItem(CLE_RABATS, JSON.stringify([...m].slice(-400)));
      } catch {
        /* sans stockage, l'état ne dure que la séance */
      }
    };
    s.changer();
    return () => void (s.surPlis = null);
  }, [s]);

  const changerZoom = (z: number) => {
    setZoom(z);
    try {
      localStorage.setItem(CLE_ZOOM, String(z));
    } catch {
      /* sans stockage, le zoom repart à 100 % la prochaine fois */
    }
  };
  const rendre = useCallback(() => prise.current?.focus(), []);
  /** Un repère invisible sous la case active, pour y accrocher une bulle. */
  const ancre = () => {
    const r = prise.current?.rectangle(s.ancre.l, s.ancre.c);
    const e = document.createElement("span");
    Object.assign(e.style, { position: "fixed", left: `${r?.left ?? 200}px`, top: `${r?.top ?? 200}px`, width: `${r?.width ?? 0}px`, height: `${r?.height ?? 0}px`, pointerEvents: "none" });
    document.body.appendChild(e);
    return e;
  };
  const ouvrirNote = () => setNote((n) => n ?? ancre());
  const fermerNote = () => {
    note?.remove();
    setNote(null);
    rendre();
  };
  const ouvrir = (f: Fenetres) => {
    if (f === "note") return ouvrirNote();
    if (f === "tri") return setTri(true);
    onVoletFerme?.();
    setEcole(null);
    setCote(cote === f && f !== "graphique" ? null : f);
  };
  const recherche = () => {
    if (!s.valider()) return;
    onVoletFerme?.();
    setCote("recherche");
  };
  const fermerCote = () => {
    setCote(null);
    rendre();
  };

  const entrees = (axe: Axe | null): Entree[] => {
    const n = axe === "l" ? s.plage.l2 - s.plage.l1 + 1 : s.plage.c2 - s.plage.c1 + 1;
    const copier: Entree[] = [
      { libelle: "Couper", icone: "fr-icon-scissors-cut-line", touche: "Ctrl X", inactive: s.lectureSeule, action: () => prise.current?.copier(true) },
      { libelle: "Copier", icone: "fr-icon-clipboard-line", touche: "Ctrl C", action: () => prise.current?.copier(false) },
    ];
    if (s.lectureSeule) return copier.slice(1);
    const coller: Entree[] = s.copie
      ? [
          { libelle: "Coller", icone: "fr-icon-clipboard-fill", touche: "Ctrl V", action: () => s.copie && s.coller(s.copie) },
          { libelle: "Coller les valeurs seules", touche: "Ctrl Maj V", action: () => s.copie && s.coller(s.copie, "valeurs") },
          { libelle: "Coller la mise en forme", action: () => s.copie && s.coller(s.copie, "allure") },
          { libelle: "Coller en échangeant lignes et colonnes", action: () => s.copie && s.coller(s.copie, "transposer") },
        ]
      : [{ libelle: "Coller", icone: "fr-icon-clipboard-fill", touche: "Ctrl V", action: () => s.dire("Pour coller ce qui vient d'un autre logiciel, utilisez Ctrl V.", "info") }];
    if (axe) {
      const un = axe === "l" ? "ligne" : "colonne";
      const s_ = n > 1 ? "s" : "";
      const combien = n > 1 ? `${n} ${un}s` : `une ${un}`;
      return [
        ...copier, ...coller, null,
        { libelle: `Insérer ${combien} ${axe === "l" ? "au-dessus" : "à gauche"}`, icone: "fr-icon-add-line", action: () => s.inserer(axe) },
        { libelle: `Insérer ${combien} ${axe === "l" ? "au-dessous" : "à droite"}`, icone: "fr-icon-add-line", action: () => s.inserer(axe, true) },
        { libelle: `Supprimer ${n > 1 ? "ces" : "cette"} ${un}${s_}`, icone: "fr-icon-delete-bin-line", danger: true, action: () => s.supprimer(axe) },
        { libelle: "Effacer le contenu", icone: "fr-icon-eraser-line", touche: "Suppr", action: () => s.effacer() },
        null,
        ...entreesFiger(s, axe),
        ...(axe === "c" ? [
          null,
          ...entreesRabat(s, s.f.rabats && rabatEn(s.f, s.plage.c1)),
          ...(n === 1 ? [
            { libelle: "Déplacer la colonne à gauche", icone: "fr-icon-arrow-left-line", inactive: s.plage.c1 === 0, action: () => s.deplacerColonne(s.plage.c1, s.plage.c1 - 1) } as Entree,
            { libelle: "Déplacer la colonne à droite", icone: "fr-icon-arrow-right-line", action: () => s.deplacerColonne(s.plage.c1, s.plage.c1 + 1) } as Entree,
          ] : []),
        ] : []),
        null,
        { libelle: axe === "l" ? "Hauteur ajustée au contenu" : "Largeur ajustée au contenu", action: () => prise.current?.ajuster(axe) },
        { libelle: `Masquer ${n > 1 ? "ces" : "cette"} ${un}${s_}`, icone: "fr-icon-eye-off-line", action: () => s.masquer(axe, true) },
        { libelle: `Réafficher les ${un}s masquées ici`, icone: "fr-icon-eye-line", action: () => s.masquer(axe, false) },
        ...(axe === "c" ? [null, { libelle: "Trier du plus petit au plus grand", icone: "fr-icon-sort-asc", action: () => s.trier(1) } as Entree, { libelle: "Trier du plus grand au plus petit", icone: "fr-icon-sort-desc", action: () => s.trier(-1) } as Entree] : []),
      ];
    }
    return [
      ...copier, ...coller, null,
      { libelle: "Insérer une ligne au-dessus", icone: "fr-icon-add-line", inactive: s.entier === "tout", action: () => s.inserer("l") },
      { libelle: "Insérer une colonne à gauche", icone: "fr-icon-add-line", inactive: s.entier === "tout", action: () => s.inserer("c") },
      { libelle: s.plage.l2 > s.plage.l1 ? "Supprimer ces lignes" : "Supprimer la ligne", icone: "fr-icon-delete-bin-line", danger: true, inactive: s.entier === "tout", action: () => s.supprimer("l") },
      { libelle: s.plage.c2 > s.plage.c1 ? "Supprimer ces colonnes" : "Supprimer la colonne", icone: "fr-icon-delete-bin-line", danger: true, inactive: s.entier === "tout", action: () => s.supprimer("c") },
      { libelle: "Effacer le contenu", icone: "fr-icon-eraser-line", touche: "Suppr", action: () => s.effacer() },
      null,
      { libelle: s.active?.note ? "Modifier la note" : "Ajouter une note", icone: "fr-icon-chat-3-line", touche: "Maj F2", action: ouvrirNote },
      ...(s.objet ? [] : [{ libelle: "Mettre en tableau", icone: "fr-icon-table-2", inactive: s.entier === "tout", action: () => s.creerTableau() } as Entree]),
      { libelle: "Graphique", icone: "fr-icon-bar-chart-box-line", inactive: s.entier === "tout", action: () => { if (s.creerGraphique()) ouvrir("graphique"); } },
      ...entreesCocher(s),
      { libelle: "Annuaire des écoles…", icone: "fr-icon-building-line", action: () => { onVoletFerme?.(); setEcole(typeof s.active?.v === "string" && UAI.test(s.active.v.trim()) ? "une" : null); setCote("ecoles"); } },
      { libelle: "Résumer et vérifier…", icone: "fr-icon-line-chart-line", action: () => ouvrir("verifier") },
      { libelle: "Demander à Albert…", icone: "fr-icon-sparkling-2-line", touche: "Ctrl J", action: () => ouvrir("albert") },
      { libelle: "Liste déroulante…", icone: "fr-icon-list-unordered", action: () => ouvrir("liste") },
      { libelle: "Mise en forme conditionnelle…", icone: "fr-icon-palette-line", action: () => ouvrir("regles") },
      null,
      ...(onDocument ? [{ libelle: "Insérer dans un document…", icone: "fr-icon-file-add-line", inactive: s.entier === "tout", action: () => s.valider() && onDocument() } as Entree] : []),
      { libelle: s.plage.l1 !== s.plage.l2 || s.plage.c1 !== s.plage.c2 ? "Imprimer la sélection…" : "Imprimer…", icone: "fr-icon-printer-line", touche: "Ctrl P", action: imprimer },
    ];
  };

  return (
    <div className="tableur" onKeyDown={(e) => { if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === "j") { e.preventDefault(); ouvrir("albert"); } }}>
      <RubanTableur s={s} prise={prise} onOuvrir={ouvrir} onRecherche={recherche} />
      <BarreFormule s={s} prise={prise} onFonctions={() => ouvrir("fonctions")} />
      <div className="tableur__milieu" ref={milieu}>
        <Grille ref={prise} s={s} version={version} zoom={zoom} curseurs={curseurs} eclairs={eclairs} onMenu={setMenu} onFiltre={(c, a, t) => setFiltre({ c, ancre: a, tableau: t })} onChoix={setChoix} onNote={ouvrirNote} onRecherche={recherche} onImprimer={imprimer} onGraphique={() => { onVoletFerme?.(); setCote("graphique"); }} />
        {volet ?? (cote === "recherche" ? <VoletRecherche s={s} version={version} onFermer={fermerCote} />
          : cote === "fonctions" ? <VoletFonctions s={s} prise={prise} onFermer={fermerCote} />
          : cote === "ecoles" ? <VoletEcoles key={ecole ?? ""} s={s} version={version} prise={prise} depart={ecole} onFermer={fermerCote} />
          : cote === "verifier" ? <VoletVerifier s={s} version={version} prise={prise} onFermer={fermerCote} />
          : cote === "albert" ? <VoletAlbert s={s} version={version} prise={prise} onFermer={fermerCote} />
          : cote === "graphique" ? <VoletGraphique s={s} version={version} prise={prise} onFermer={fermerCote} />
          : cote === "liste" ? <VoletSaisie s={s} onFermer={fermerCote} />
          : cote === "regles" ? <VoletRegles s={s} onFermer={fermerCote} /> : null)}
        <ApercuEcole s={s} prise={prise} zone={milieu} />
      </div>
      <Onglets s={s} version={version} prise={prise} zoom={zoom} onZoom={changerZoom} plein={plein} onImprimer={imprimer} />
      {menu && <MenuTableur point={menu} titre={s.ou === "toute la feuille" ? "Toute la feuille" : s.ou} entrees={entrees(menu.axe)} onFermer={() => { setMenu(null); rendre(); }} largeur={21} />}
      {filtre && zonesFiltre(s.f).some((z) => z.tableau === filtre.tableau) && <FiltreColonne s={s} c={filtre.c} tableau={filtre.tableau} ancre={filtre.ancre} onFermer={() => { setFiltre(null); rendre(); }} />}
      {choix && <ChoixListe s={s} ancre={choix} onFermer={() => { setChoix(null); rendre(); }} />}
      {note && <NoteCase s={s} ancre={note} nom={moi} onFermer={fermerNote} />}
      {impression && <Imprimer s={s} titre={titre} onFermer={() => { setImpression(false); rendre(); }} />}
      {tri && <FenetreTri s={s} onFermer={() => { setTri(false); rendre(); }} />}
    </div>
  );
}
