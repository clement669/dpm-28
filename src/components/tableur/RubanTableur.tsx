/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §TABLEUR-RUBAN — Version 0.111.0 : le ruban du tableur. Une seule rangée sur un écran d'ordinateur, dans l'ordre
 * où l'on s'en sert : revenir en arrière, écrire (police, couleurs, bordures), disposer, chiffrer, puis agir
 * sur les données (somme, tri, filtre). Ce qui sert moins souvent est rangé dans trois menus.
 */
import { ReactNode, useState } from "react";
import { BulleFlottante } from "../BulleFlottante";
import { formatFrancais, montrer } from "../../lib/classeur/formats";
import type { Style, Trait } from "../../lib/classeur/modele";
import type { Bords } from "../../lib/classeur/operations";
import { valeurDe } from "../../lib/classeur/parcourir";
import type { Session } from "../../lib/classeur/session";
import { Entree, MenuTableur } from "./Menu";
import type { PriseGrille } from "./Grille";

export const FORMATS: { nom: string; fmt: string; exemple: number }[] = [
  { nom: "Automatique", fmt: "", exemple: 1234.5 },
  { nom: "Nombre", fmt: "#,##0.00", exemple: 1234.5 },
  { nom: "Nombre entier", fmt: "#,##0", exemple: 1234 },
  { nom: "Euros", fmt: '#,##0.00 "€"', exemple: 1234.5 },
  { nom: "Pourcentage", fmt: "0.0%", exemple: 0.125 },
  { nom: "Date", fmt: "dd/mm/yyyy", exemple: 46266 },
  { nom: "Date en lettres", fmt: "dddd d mmmm yyyy", exemple: 46266 },
  { nom: "Mois et année", fmt: "mmmm yyyy", exemple: 46266 },
  { nom: "Heure", fmt: "hh:mm", exemple: 0.4375 },
  { nom: "Date et heure", fmt: "dd/mm/yyyy hh:mm", exemple: 46266.4375 },
  { nom: "Texte (tel quel)", fmt: "@", exemple: 0 },
];
/** Des fonds clairs, sur lesquels un texte noir se lit ; et trois fonds soutenus, pour des titres en blanc. */
const FONDS: [string, string][] = [
  ["Bleu France clair", "E3E3FD"], ["Bleu clair", "E8EDFF"], ["Vert clair", "B8FEC9"], ["Jaune clair", "FEECC2"], ["Orange clair", "FFE9E6"], ["Rose clair", "FEE7FC"],
  ["Gris très clair", "F6F6F6"], ["Gris clair", "DDDDDD"], ["Gris", "929292"], ["Bleu France", "000091"], ["Vert", "18753C"], ["Rouge Marianne", "E1000F"],
];
const TEXTES: [string, string][] = [
  ["Bleu France", "000091"], ["Bleu", "0063CB"], ["Vert", "18753C"], ["Rouge", "CE0500"], ["Orange", "B34000"], ["Violet", "6E445A"], ["Brun", "716043"], ["Gris foncé", "3A3A3A"], ["Gris", "666666"], ["Blanc", "FFFFFF"],
];
const POLICES = ["Arial", "Marianne", "Calibri", "Times New Roman", "Courier New"];
const TAILLES = [8, 9, 10, 11, 12, 14, 16, 18, 20, 24, 28, 36];

const fin: Trait = { g: "thin" };
const epais: Trait = { g: "medium" };
const BORDURES: { nom: string; b: Bords; d: string }[] = [
  { nom: "Toutes les bordures", b: { h: fin, b: fin, g: fin, d: fin, ih: fin, iv: fin }, d: "M2 2h14v14H2zM9 2v14M2 9h14" },
  { nom: "Contour", b: { h: fin, b: fin, g: fin, d: fin }, d: "M2 2h14v14H2z" },
  { nom: "Contour épais", b: { h: epais, b: epais, g: epais, d: epais }, d: "M2.5 2.5h13v13h-13zM3 3h12v12H3z" },
  { nom: "Bordure en haut", b: { h: fin }, d: "M2 2h14" },
  { nom: "Bordure en bas", b: { b: fin }, d: "M2 16h14" },
  { nom: "Trait double en bas (total)", b: { b: { g: "double" } }, d: "M2 13h14M2 16h14" },
  { nom: "Lignes intérieures", b: { ih: fin }, d: "M2 9h14" },
  { nom: "Aucune bordure", b: { h: null, b: null, g: null, d: null, ih: null, iv: null }, d: "" },
];
const Trace = ({ d }: { d: string }) => (
  <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d="M2 2h14v14H2zM9 2v14M2 9h14" fill="none" stroke="currentColor" strokeWidth="1" strokeDasharray="1 2" opacity="0.45" /><path d={d} fill="none" stroke="currentColor" strokeWidth="1.6" /></svg>
);
const Dessin = ({ d }: { d: string }) => <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d={d} fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" /></svg>;
const DESSINS = {
  renvoi: "M2 3h14M2 8h11a2.5 2.5 0 0 1 0 5H9m2-2L9 13l2 2M2 13h4",
  fusion: "M2 3h14v12H2zM5 9h3m-1.5-1.5L8 9l-1.500 1.500M13 9h-3m1.500-1.500L10 9l1.500 1.500",
  haut: "M3 3h12M9 15V6m-2.500 2.500L9 6l2.500 2.500",
  milieu: "M3 9h12M9 1.500v5M7 4.500l2 2 2-2M9 16.500v-5M7 13.500l2-2 2 2",
  bas: "M3 15h12M9 3v9M6.500 9.500L9 12l2.500-2.500",
  figer: "M2 2h14v14H2zM2 6.500h14M6.500 2v14",
};

export type Fenetres = "regles" | "liste" | "fonctions" | "tri" | "note";

export function RubanTableur({ s, prise, onOuvrir, onRecherche }: { s: Session; prise: React.RefObject<PriseGrille | null>; onOuvrir: (f: Fenetres) => void; onRecherche: () => void }) {
  const [menu, setMenu] = useState<{ quoi: string; ancre: HTMLElement } | null>(null);
  const a: Style = s.allureActive ?? {};
  const actif = !s.lectureSeule;
  const f = s.f;
  const { defaut } = s.a.cl;
  const fermer = () => {
    setMenu(null);
    prise.current?.focus();
  };
  /** Une commande : valide d'abord ce qui était en cours de saisie, puis rend la main à la grille. */
  const agir = (fn: () => void) => () => {
    if (!s.valider()) return;
    fn();
    prise.current?.focus();
  };
  const bouton = (libelle: string, touche: string, contenu: ReactNode, action: () => void, o: { actif?: boolean; inactif?: boolean; classe?: string } = {}) => (
    <button type="button" className={`ruban__bouton${o.actif ? " est-actif" : ""}${o.classe ?? ""}`} aria-pressed={o.actif} aria-label={libelle} title={touche ? `${libelle} (${touche})` : libelle} disabled={!actif || o.inactif} onMouseDown={(e) => e.preventDefault()} onClick={agir(action)}>
      {contenu}
    </button>
  );
  const ouvrir = (quoi: string, libelle: string, contenu: ReactNode, classe = "") => (
    <button type="button" className={`ruban__bouton ruban-tableur__menu${classe}`} aria-label={libelle} title={libelle} aria-haspopup="menu" aria-expanded={menu?.quoi === quoi} disabled={!actif} onMouseDown={(e) => e.preventDefault()} onClick={(e) => { const x = e.currentTarget; if (s.valider()) setMenu(menu?.quoi === quoi ? null : { quoi, ancre: x }); }}>
      {contenu}
      <span className="fr-icon-arrow-down-s-line ruban-tableur__fleche" aria-hidden="true" />
    </button>
  );
  const icone = (c: string) => <span className={`${c} fr-icon--sm`} aria-hidden="true" />;
  const palette = (couleurs: [string, string][], k: "fond" | "coul", aucun: string, quoi: string) => (
    <div className="palette-tableur">
      <button type="button" className={`menu-texte__entree${a[k] ? "" : " est-choisie"}`} onClick={() => { fermer(); s.allure({ [k]: null }, quoi); }}>{aucun}</button>
      <div className="palette-tableur__pastilles">
        {couleurs.map(([nom, v]) => (
          <button key={v} type="button" className={`palette-tableur__pastille${a[k] === v ? " est-choisie" : ""}`} style={{ background: `#${v}` }} title={nom} aria-label={nom} aria-pressed={a[k] === v} onClick={() => { fermer(); s.allure({ [k]: v }, quoi); }} />
        ))}
        <label className="palette-tableur__pastille palette-tableur__autre" title="Une autre couleur">
          <span className="fr-sr-only">Une autre couleur</span>
          {/* « change », le vrai : la couleur est prise quand on referme le nuancier de Windows, pas à chaque nuance traversée. */}
          <input type="color" defaultValue={`#${a[k] ?? "000091"}`} ref={(e) => { if (e) e.onchange = () => { fermer(); s.allure({ [k]: e.value.slice(1).toUpperCase() }, quoi); }; }} />
        </label>
      </div>
    </div>
  );
  const fmt = a.fmt && !/^general$/i.test(a.fmt) ? a.fmt : "";
  const connu = FORMATS.find((x) => x.fmt === fmt);
  const v = valeurDe(f, s.ancre.l, s.ancre.c);
  const fusionnee = f.fusions.some((p) => p.l1 <= s.ancre.l && p.l2 >= s.ancre.l && p.c1 <= s.ancre.c && p.c2 >= s.ancre.c);
  const [n1, n2] = [s.plage.l2 - s.plage.l1 + 1, s.plage.c2 - s.plage.c1 + 1];
  const pluriel = (n: number, un: string) => (n > 1 && n < 10000 ? `${n} ${un}s` : `une ${un}`);

  const menus: Record<string, Entree[]> = {
    disposer: [
      { titre: "En hauteur" },
      { libelle: "En haut", visuel: <Dessin d={DESSINS.haut} />, coche: a.v === "top" ? true : undefined, action: () => s.allure({ v: "top" }, "Aligner en haut") },
      { libelle: "Au milieu", visuel: <Dessin d={DESSINS.milieu} />, coche: a.v === "center" ? true : undefined, action: () => s.allure({ v: "center" }, "Aligner au milieu") },
      { libelle: "En bas", visuel: <Dessin d={DESSINS.bas} />, coche: !a.v ? true : undefined, action: () => s.allure({ v: null }, "Aligner en bas") },
      null,
      { libelle: "Décaler vers la droite", icone: "fr-icon-indent-increase", action: () => s.allure({ h: "left", retrait: (a.retrait ?? 0) + 1 }, "Retrait") },
      { libelle: "Ramener vers la gauche", icone: "fr-icon-indent-decrease", inactive: !a.retrait, action: () => s.allure({ retrait: (a.retrait ?? 1) - 1 || null }, "Retrait") },
      { libelle: "Texte vertical", icone: "fr-icon-text-direction-r", action: () => s.allure({ rot: a.rot ? null : 90 }, "Texte vertical"), coche: a.rot ? true : undefined },
      { libelle: "Barré", icone: "fr-icon-strikethrough", action: () => s.basculer("barre", "Barré"), coche: a.barre ? true : undefined },
      null,
      { libelle: "Effacer la mise en forme", icone: "fr-icon-eraser-line", action: () => s.effacer("allure") },
    ],
    inserer: [
      { libelle: `Insérer ${pluriel(n1, "ligne")} au-dessus`, icone: "fr-icon-arrow-up-line", action: () => s.inserer("l"), inactive: s.entier === "c" || s.entier === "tout" },
      { libelle: `Insérer ${pluriel(n1, "ligne")} au-dessous`, icone: "fr-icon-arrow-down-line", action: () => s.inserer("l", true), inactive: s.entier === "c" || s.entier === "tout" },
      { libelle: `Insérer ${pluriel(n2, "colonne")} à gauche`, icone: "fr-icon-arrow-left-line", action: () => s.inserer("c"), inactive: s.entier === "l" || s.entier === "tout" },
      { libelle: `Insérer ${pluriel(n2, "colonne")} à droite`, icone: "fr-icon-arrow-right-line", action: () => s.inserer("c", true), inactive: s.entier === "l" || s.entier === "tout" },
      null,
      { libelle: n1 > 1 ? "Supprimer ces lignes" : "Supprimer cette ligne", icone: "fr-icon-delete-bin-line", danger: true, action: () => s.supprimer("l"), inactive: s.entier === "c" || s.entier === "tout" },
      { libelle: n2 > 1 ? "Supprimer ces colonnes" : "Supprimer cette colonne", icone: "fr-icon-delete-bin-line", danger: true, action: () => s.supprimer("c"), inactive: s.entier === "l" || s.entier === "tout" },
      null,
      { libelle: "Largeur ajustée au contenu", icone: "fr-icon-arrow-left-right-line", action: () => prise.current?.ajuster("c") },
      { libelle: "Masquer les lignes", icone: "fr-icon-eye-off-line", action: () => s.masquer("l", true), inactive: s.entier === "c" || s.entier === "tout" },
      { libelle: "Masquer les colonnes", icone: "fr-icon-eye-off-line", action: () => s.masquer("c", true), inactive: s.entier === "l" || s.entier === "tout" },
      { libelle: "Réafficher autour de la sélection", icone: "fr-icon-eye-line", action: () => { s.masquer("l", false); s.masquer("c", false); } },
      null,
      { libelle: s.active?.note ? "Modifier la note" : "Ajouter une note", icone: "fr-icon-chat-3-line", touche: "Maj F2", action: () => onOuvrir("note") },
    ],
    donnees: [
      { libelle: "Trier du plus petit au plus grand", icone: "fr-icon-sort-asc", action: () => s.trier(1) },
      { libelle: "Trier du plus grand au plus petit", icone: "fr-icon-sort-desc", action: () => s.trier(-1) },
      { libelle: "Trier sur plusieurs colonnes…", icone: "fr-icon-list-ordered", action: () => onOuvrir("tri") },
      null,
      { libelle: f.filtre ? "Retirer le filtre" : "Filtrer", icone: "fr-icon-filter-line", touche: "Ctrl L", action: () => s.basculerFiltre() },
      ...(f.filtre?.criteres.length ? [{ libelle: "Réappliquer le filtre", icone: "fr-icon-refresh-line", action: () => s.reappliquer() } as Entree] : []),
      null,
      { libelle: "Liste déroulante et règles de saisie…", icone: "fr-icon-checkbox-line", action: () => onOuvrir("liste") },
      { libelle: "Mise en forme conditionnelle…", icone: "fr-icon-palette-line", action: () => onOuvrir("regles") },
      null,
      { titre: "Figer pendant le défilement" },
      { libelle: "La première ligne", visuel: <Dessin d={DESSINS.figer} />, coche: f.figer?.l === 1 && !f.figer.c ? true : undefined, action: () => s.figer({ l: 1, c: 0 }) },
      { libelle: "La première colonne", visuel: <Dessin d={DESSINS.figer} />, coche: f.figer?.c === 1 && !f.figer.l ? true : undefined, action: () => s.figer({ l: 0, c: 1 }) },
      { libelle: "Tout ce qui précède la case active", visuel: <Dessin d={DESSINS.figer} />, inactive: !s.ancre.l && !s.ancre.c, action: () => s.figer({ l: s.ancre.l, c: s.ancre.c }) },
      { libelle: "Ne rien figer", inactive: !f.figer, action: () => s.figer(null) },
    ],
    somme: [
      { libelle: "Somme", touche: "Alt =", action: () => s.somme() },
      { libelle: "Moyenne", action: () => s.somme("MOYENNE") },
      { libelle: "Compter les nombres", action: () => s.somme("NB") },
      { libelle: "Le plus grand", action: () => s.somme("MAX") },
      { libelle: "Le plus petit", action: () => s.somme("MIN") },
      null,
      { libelle: "Toutes les fonctions…", icone: "fr-icon-search-line", action: () => onOuvrir("fonctions") },
    ],
    bordures: BORDURES.map((b): Entree => ({ libelle: b.nom, visuel: <Trace d={b.d} />, action: () => s.bordures(b.b, b.nom) })),
  };

  return (
    <div className="ruban ruban-tableur" role="toolbar" aria-label="Outils du tableur">
      <div className="ruban__groupe">
        {bouton(s.a.annulable ? `Annuler : ${s.a.annulable}` : "Annuler", "Ctrl Z", icone("fr-icon-arrow-go-back-line"), () => s.annuler(), { inactif: !s.a.annulable })}
        {bouton(s.a.retablissable ? `Rétablir : ${s.a.retablissable}` : "Rétablir", "Ctrl Y", icone("fr-icon-arrow-go-forward-line"), () => s.retablir(), { inactif: !s.a.retablissable })}
        {bouton("Reproduire la mise en forme : cliquez ici, puis sur les cases à habiller", "", icone("fr-icon-brush-line"), () => s.prendrePinceau(), { actif: Boolean(s.pinceau) })}
      </div>
      <div className="ruban__groupe">
        <select className="ruban__liste ruban-tableur__police" aria-label="Police" title="Police" disabled={!actif} value={a.police ?? defaut.police} onChange={(e) => agir(() => s.allure({ police: e.target.value === defaut.police ? null : e.target.value }, "Police"))()}>
          {[...new Set([defaut.police, ...POLICES, ...(a.police ? [a.police] : [])])].map((p) => <option key={p}>{p}</option>)}
        </select>
        <select className="ruban__liste ruban-tableur__taille" aria-label="Taille" title="Taille du texte" disabled={!actif} value={a.taille ?? defaut.taille} onChange={(e) => agir(() => s.allure({ taille: Number(e.target.value) === defaut.taille ? null : Number(e.target.value) }, "Taille du texte"))()}>
          {[...new Set([...TAILLES, defaut.taille, a.taille ?? defaut.taille])].sort((x, y) => x - y).map((t) => <option key={t} value={t}>{String(t).replace(".", ",")}</option>)}
        </select>
        {bouton("Gras", "Ctrl G", <strong>G</strong>, () => s.basculer("gras", "Gras"), { actif: Boolean(a.gras) })}
        {bouton("Italique", "Ctrl I", <em>I</em>, () => s.basculer("ital", "Italique"), { actif: Boolean(a.ital) })}
        {bouton("Souligné", "Ctrl U", <u>S</u>, () => s.allure({ soul: a.soul ? null : "single" }, "Souligné"), { actif: Boolean(a.soul) })}
        {ouvrir("texte", "Couleur du texte", <span className="ruban-tableur__couleur"><b>A</b><i style={{ background: `#${a.coul ?? "161616"}` }} /></span>)}
        {ouvrir("fond", "Couleur de fond", <span className="ruban-tableur__couleur"><span className="fr-icon-paint-line fr-icon--sm" aria-hidden="true" /><i style={{ background: a.fond ? `#${a.fond}` : "transparent" }} /></span>)}
        {ouvrir("bordures", "Bordures", <Trace d="M2 2h14v14H2z" />)}
      </div>
      <div className="ruban__groupe">
        {([["left", "Aligner à gauche", "fr-icon-align-left"], ["center", "Centrer", "fr-icon-align-center"], ["right", "Aligner à droite", "fr-icon-align-right"]] as const).map(([h, nom, i]) => (
          <span key={h}>{bouton(nom, "", icone(i), () => s.allure({ h: a.h === h ? null : h, retrait: null }, nom), { actif: a.h === h })}</span>
        ))}
        {bouton("Texte sur plusieurs lignes dans la case", "", <Dessin d={DESSINS.renvoi} />, () => s.basculer("renvoi", "Texte sur plusieurs lignes"), { actif: Boolean(a.renvoi) })}
        {bouton(fusionnee ? "Annuler la fusion" : "Fusionner et centrer", "", <Dessin d={DESSINS.fusion} />, () => s.fusionner(), { actif: fusionnee })}
        {ouvrir("disposer", "Autres dispositions", <span className="fr-icon-more-line fr-icon--sm" aria-hidden="true" />, " ruban-tableur__menu--seul")}
      </div>
      <div className="ruban__groupe">
        <select className="ruban__liste ruban-tableur__format" aria-label="Format" title={`Format : ${fmt ? formatFrancais(fmt) : "automatique"}`} disabled={!actif} value={connu ? connu.fmt : "autre"} onChange={(e) => agir(() => s.allure({ fmt: e.target.value || null }, "Format"))()}>
          {FORMATS.map((x) => <option key={x.fmt} value={x.fmt}>{x.nom}{x.fmt && x.fmt !== "@" ? ` : ${montrer(typeof v === "number" ? v : x.exemple, x.fmt).t}` : ""}</option>)}
          {!connu && <option value="autre">{formatFrancais(fmt)}</option>}
        </select>
        {bouton("Euros", "", "€", () => s.allure({ fmt: '#,##0.00 "€"' }, "Format en euros"), { actif: fmt.includes("€") })}
        {bouton("Pourcentage", "", "%", () => s.allure({ fmt: "0.0%" }, "Format en pourcentage"), { actif: fmt.includes("%") })}
        {bouton("Un chiffre de moins après la virgule", "", <span className="ruban-tableur__dec">,0<sub>−</sub></span>, () => s.decimales(-1))}
        {bouton("Un chiffre de plus après la virgule", "", <span className="ruban-tableur__dec">,00<sub>+</sub></span>, () => s.decimales(1))}
      </div>
      <div className="ruban__groupe">
        {ouvrir("somme", "Somme et autres calculs", <span className="ruban-tableur__sigma">Σ</span>)}
        {ouvrir("inserer", "Lignes, colonnes et notes", <>{icone("fr-icon-table-line")}<span className="ruban-tableur__mot ruban-tableur__mot--long">Lignes et colonnes</span></>)}
        {ouvrir("donnees", "Trier, filtrer, figer, règles", <>{icone("fr-icon-filter-line")}<span className="ruban-tableur__mot">Données</span></>)}
        <button type="button" className="ruban__bouton" title="Rechercher (Ctrl F)" aria-label="Rechercher dans le classeur" onClick={onRecherche}>{icone("fr-icon-search-line")}</button>
      </div>
      {menu && (menu.quoi === "texte" || menu.quoi === "fond" ? (
        <BulleFlottante ancre={menu.ancre} titre={menu.quoi === "texte" ? "Couleur du texte" : "Couleur de fond"} largeur={14.5} onFermer={() => setMenu(null)}>
          {menu.quoi === "texte" ? palette(TEXTES, "coul", "Automatique (noir)", "Couleur du texte") : palette(FONDS, "fond", "Aucun fond", "Couleur de fond")}
        </BulleFlottante>
      ) : (
        <MenuTableur ancre={menu.ancre} titre="Menu" entrees={menus[menu.quoi]} onFermer={fermer} largeur={menu.quoi === "somme" ? 16 : 20} />
      ))}
    </div>
  );
}
