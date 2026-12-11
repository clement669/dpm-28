/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §DEPOT-DOSSIERS — Version 0.46.0 : un dossier entier déposé depuis l'Explorateur.
 *
 * Quand on dépose un dossier, le navigateur (et le logiciel pour Windows) ne donne pas ses fichiers dans
 * la liste habituelle : il faut parcourir le dossier, sous-dossiers compris. Je le fais ici, en écartant
 * les fichiers cachés et de verrou (§DOCUMENTS-DOSSIER-DEPOSE), avec une limite raisonnable.
 */
import { fichierIgnore } from "../lib/documents";

export interface Depot {
  fichiers: File[];
  /** Les noms des dossiers déposés (vide : rien que des fichiers). */
  dossiers: string[];
  /** Au-delà de la limite, des fichiers n'ont pas été pris. */
  tronque: boolean;
}

export const LIMITE_FICHIERS = 200;

type Entree = FileSystemEntry;

const lireFichier = (e: FileSystemFileEntry) => new Promise<File>((ok, ko) => e.file(ok, ko));
const lireLot = (r: FileSystemDirectoryReader) => new Promise<FileSystemEntry[]>((ok, ko) => r.readEntries(ok, ko));

async function parcourir(e: Entree, sortie: File[]): Promise<boolean> {
  if (sortie.length >= LIMITE_FICHIERS) return true;
  if (fichierIgnore(e.name)) return false;
  if (e.isFile) {
    sortie.push(await lireFichier(e as FileSystemFileEntry));
    return false;
  }
  if (!e.isDirectory) return false;
  const lecteur = (e as FileSystemDirectoryEntry).createReader();
  let tronque = false;
  // readEntries rend les entrées par paquets (100 dans Chrome) : on relit jusqu'au paquet vide.
  for (let lot = await lireLot(lecteur); lot.length; lot = await lireLot(lecteur)) {
    for (const x of lot) tronque = (await parcourir(x, sortie)) || tronque;
  }
  return tronque;
}

/**
 * Ce qui a été déposé. À appeler pendant l'événement « drop » lui-même : la liste des entrées n'est
 * lisible qu'à ce moment-là (je la relève donc avant toute attente).
 */
export async function lireDepot(dt: DataTransfer): Promise<Depot> {
  const entrees = [...dt.items].filter((i) => i.kind === "file").map((i) => i.webkitGetAsEntry?.() ?? null);
  const simples = [...dt.files];
  if (!entrees.length || entrees.some((e) => !e)) return { fichiers: simples, dossiers: [], tronque: false };
  const fichiers: File[] = [];
  let tronque = false;
  for (const e of entrees as Entree[]) tronque = (await parcourir(e, fichiers)) || tronque;
  return { fichiers, dossiers: (entrees as Entree[]).filter((e) => e.isDirectory).map((e) => e.name), tronque };
}
