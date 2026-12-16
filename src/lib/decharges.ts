/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §DECHARGES-DIRECTION — Version 0.92.0 : le barème des décharges de direction d'école, et la ligne
 * de décharge qui suit une ouverture ou une fermeture de classe.
 *
 * Le barème (décret n° 2023-777 et circulaire de rentrée) se lit au nombre de classes de l'école,
 * ULIS comprises : 1 à 3 classes, des jours dans l'année et aucune quotité hebdomadaire ; 4 et 5
 * classes, un quart ; 6 à 8, un tiers ; 9 à 11, une demi-décharge ; 12 et plus, une décharge totale.
 * L'arrêté écrit l'écart arrondi au centième (un tiers moins un quart : 0,08 ; une demie moins un
 * tiers : 0,17), comme le fichier de la division.
 */

/** La quotité de décharge, exacte (1/3 et non 0,33), pour un nombre de classes. */
export function quotiteDecharge(classes: number): number {
  if (classes >= 12) return 1;
  if (classes >= 9) return 1 / 2;
  if (classes >= 6) return 1 / 3;
  if (classes >= 4) return 1 / 4;
  return 0;
}

/** Une quotité arrondie au centième, telle que l'arrêté l'imprime (0,08, 0,17, 0,25, 0,5). */
export const arrondiCentieme = (q: number) => Math.round(q * 100) / 100;

/** « 0,33 », « 0,5 », « 0,25 » : la quotité en français, sans zéro inutile. */
export const texteQuotite = (q: number) => arrondiCentieme(q).toLocaleString("fr-FR", { maximumFractionDigits: 2 });

/** La décharge après la mesure, dans les mots de l'arrêté : « décharge à 0,33 », « décharge totale ». */
export const texteDechargeApres = (q: number) => (q >= 1 ? "décharge totale" : `décharge à ${texteQuotite(q)}`);

/** « 6e », « 11e » (l'arrêté écrit aussi « 11ème » : je garde la forme recommandée). */
export const ordinal = (n: number) => (n === 1 ? "1er" : `${n}e`);

export interface DechargeSuivante {
  /** L'écart signé, arrondi au centième : +0,08, −0,08, +0,5. */
  quantite: number;
  /** La décharge après la mesure, exacte. */
  apres: number;
  /** « suite ouverture 6e poste - décharge à 0,33 ». */
  observation: string;
}

/**
 * La décharge de direction qui suit une mesure de postes : `avant` et `apres` sont les nombres de
 * classes de l'école (ULIS comprises) ; `rang` est le poste ouvert ou fermé (« 6e poste »). Rien
 * quand la quotité ne change pas (une 7e classe dans une école qui en avait 6).
 */
export function dechargeSuivante(avant: number, apres: number, rang?: number): DechargeSuivante | null {
  const qa = quotiteDecharge(avant);
  const qp = quotiteDecharge(apres);
  const quantite = arrondiCentieme(qp - qa);
  if (!quantite) return null;
  const poste = rang ?? (apres > avant ? apres : avant);
  const cause = apres > avant ? `suite ouverture ${ordinal(poste)} poste` : `suite fermeture du ${ordinal(poste)} poste`;
  return { quantite, apres: qp, observation: `${cause} - ${texteDechargeApres(qp)}` };
}
