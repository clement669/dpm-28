/**
 * Liste les ressources chargées depuis une autre adresse que celle du widget.
 * Objectif du projet : aucune. Les « data: » et « blob: » sont locales et ne comptent pas.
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
