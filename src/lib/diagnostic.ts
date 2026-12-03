/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §DIAGNOSTIC-RESSOURCES — Les ressources chargées depuis une autre adresse que celle du widget.
 *
 * L'objectif du projet est qu'il n'y en ait aucune : le widget embarque tout ce dont il a besoin.
 * Les adresses « data: » et « blob: » sont locales et ne comptent pas.
 */
export function ressourcesExternes(adresses: string[], origine: string): string[] {
  return adresses.filter((adresse) => {
    if (adresse.startsWith("data:") || adresse.startsWith("blob:")) return false;
    try {
      return new URL(adresse).origin !== origine;
    } catch {
      return false;
    }
  });
}
