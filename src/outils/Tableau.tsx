/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §BOITE-TABLEAU — Version 0.22.0 : le tableau d'une page, hors de tout dossier. Même lecture que
 * pour une pièce jointe (§NUMERISATION-TABLEAU) : page remise à l'endroit, filets, cases lues une à une.
 */
import { useState } from "react";
import { TableauExtrait } from "../components/Numerisation";
import { genreFichier } from "../lib/boiteOutils";
import { Depot, FichierChoisi, ProprietesOutil } from "./commun";

export const chargerFichier = async (f: File): Promise<Uint8Array | Blob> => (genreFichier(f) === "pdf" ? new Uint8Array(await f.arrayBuffer()) : f);

export default function Tableau({ fichiers }: ProprietesOutil) {
  const [fichier, setFichier] = useState<File | null>(fichiers[0] ?? null);
  if (!fichier) return <Depot accepte={["pdf", "image"]} onFichiers={(f) => setFichier(f[0])} />;
  return (
    <>
      <FichierChoisi fichier={fichier} onChanger={() => setFichier(null)} />
      <TableauExtrait key={`${fichier.name}${fichier.lastModified}`} nom={fichier.name} charger={() => chargerFichier(fichier)} />
    </>
  );
}
