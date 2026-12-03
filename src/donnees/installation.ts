/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §DONNEES-INSTALLATION — La lecture de la structure du document, et la création de ce qui manque.
 *
 * C'est le bras armé de schema.ts (§SCHEMA-REGLE) : ce fichier interroge Grist pour savoir quelles
 * tables et colonnes existent, puis applique les actions d'installation quand l'administrateur l'a
 * demandé. On y trouve aussi les « contenus livrés après coup », comme les nouvelles blagues d'une
 * version, ajoutés une seule fois aux documents déjà installés.
 */
import { texte } from "../lib/colonnes";
import { nombre } from "./valeurs";
import { actionsFinitions, actionsInstallation, EtatDocument, InfoColonne, TABLE_SIGNAL, TABLES } from "../grist/schema";
import { transport } from "./transport";
import { actionsBlaguesInitiales, CLE_LOT_BLAGUES, LOT_BLAGUES } from "../lib/blagues";

/**
 * Décrit les tables utiles au widget. Utilise les tables techniques de Grist (types et numéros
 * des colonnes) ; à défaut, se contente de la liste des colonnes de chaque table.
 */
export async function etatDocument(): Promise<EtatDocument> {
  const utiles = new Set(TABLES.map((t) => t.id));
  const etat: EtatDocument = {};
  for (const t of TABLES) etat[t.id] = undefined;
  try {
    const tables = await transport.lireTable("_grist_Tables");
    const colonnes = await transport.lireTable("_grist_Tables_column");
    const idParRef = new Map<number, string>();
    for (const t of tables) {
      const id = texte(t.tableId);
      if (utiles.has(id)) {
        idParRef.set(t.id, id);
        etat[id] = {};
      }
    }
    for (const c of colonnes) {
      const tableId = idParRef.get(Number(c.parentId));
      if (!tableId) continue;
      const info: InfoColonne = { ref: c.id, type: texte(c.type), visibleCol: nombre(c.visibleCol) ?? 0 };
      etat[tableId]![texte(c.colId)] = info;
    }
    return etat;
  } catch {
    // Repli : sans les tables techniques, on lit chaque table pour en connaître les colonnes.
    const existantes = new Set(await transport.listerTables());
    for (const t of TABLES) {
      if (!existantes.has(t.id)) continue;
      const lignes = await transport.lireTable(t.id);
      const noms = lignes.length ? Object.keys(lignes[0]) : t.colonnes.map((c) => c.id);
      etat[t.id] = Object.fromEntries(noms.map((n) => [n, {}]));
    }
    return etat;
  }
}

/** Crée tables et colonnes manquantes, la ligne unique de « Signal », puis les finitions. */
export async function installer(etat: EtatDocument): Promise<void> {
  const actions = actionsInstallation(etat);
  if (actions.length) await transport.appliquer(actions);

  // Lot 7 : les blagues de départ, à la création de la table seulement.
  if (!etat.Blagues) {
    await transport.appliquer([...actionsBlaguesInitiales(), ["AddRecord", "Configuration", null, { Cle: CLE_LOT_BLAGUES, Valeur: String(LOT_BLAGUES) }]]);
  }

  const signal = await transport.lireTable(TABLE_SIGNAL.id);
  if (signal.length === 0) {
    await transport.appliquer([["AddRecord", TABLE_SIGNAL.id, null, { Quand: Math.floor(Date.now() / 1000) }]]);
  }

  // Finitions d'affichage : facultatives, un échec ne doit rien bloquer.
  try {
    const finitions = actionsFinitions(await etatDocument());
    if (finitions.length) await transport.appliquer(finitions);
  } catch (e) {
    console.warn("Finitions d'affichage non appliquées :", e);
  }
}

/**
 * Contenus livrés après coup (nouvelles blagues…) : ajoutés une seule fois, sans toucher à ce que
 * l'équipe a modifié. Un document créé au lot 7 n'a pas de numéro de lot : il a reçu le lot 1.
 */
let contenusEnCours = false;

export async function mettreAJourContenus(configuration: Record<string, string>): Promise<boolean> {
  const lot = Number(configuration[CLE_LOT_BLAGUES] || 1);
  if (lot >= LOT_BLAGUES || contenusEnCours) return false;
  contenusEnCours = true;
  try {
    return await ajouterContenus(lot);
  } finally {
    contenusEnCours = false;
  }
}

async function ajouterContenus(lot: number): Promise<boolean> {
  const lignes = await transport.lireTable("Configuration");
  const existante = lignes.find((l) => String(l.Cle) === CLE_LOT_BLAGUES);
  if (existante && Number(existante.Valeur) >= LOT_BLAGUES) return false;
  // Jamais de doublon, même si deux personnes ouvrent l'outil au même instant.
  const deja = new Set((await transport.lireTable("Blagues")).map((l) => String(l.Debut ?? "").trim()));
  await transport.appliquer([
    ...actionsBlaguesInitiales(lot).filter((a) => !deja.has(String((a[3] as { Debut: string }).Debut).trim())),
    existante ? ["UpdateRecord", "Configuration", existante.id, { Valeur: String(LOT_BLAGUES) }] : ["AddRecord", "Configuration", null, { Cle: CLE_LOT_BLAGUES, Valeur: String(LOT_BLAGUES) }],
  ]);
  return true;
}
