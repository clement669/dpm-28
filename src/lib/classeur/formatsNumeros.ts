/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §CLASSEUR-FORMATS-NUMEROS — Version 0.110.0 : les formats qu'Excel désigne par un numéro, sans les écrire dans
 * le fichier. Ceux de date et de monnaie dépendent de la langue d'Excel : voici ce qu'un Excel français montre.
 */
export const FORMATS_NUMEROTES: Record<number, string> = {
  1: "0", 2: "0.00", 3: "#,##0", 4: "#,##0.00",
  5: '#,##0\\ "€";\\-#,##0\\ "€"', 6: '#,##0\\ "€";[Red]\\-#,##0\\ "€"', 7: '#,##0.00\\ "€";\\-#,##0.00\\ "€"', 8: '#,##0.00\\ "€";[Red]\\-#,##0.00\\ "€"',
  9: "0%", 10: "0.00%", 11: "0.00E+00", 12: "# ?/?", 13: "# ??/??",
  14: "dd/mm/yyyy", 15: "d-mmm-yy", 16: "d-mmm", 17: "mmm-yy", 18: "h:mm AM/PM", 19: "h:mm:ss AM/PM", 20: "h:mm", 21: "h:mm:ss", 22: "dd/mm/yyyy h:mm",
  37: "#,##0\\ _€;\\-#,##0\\ _€", 38: "#,##0\\ _€;[Red]\\-#,##0\\ _€", 39: "#,##0.00\\ _€;\\-#,##0.00\\ _€", 40: "#,##0.00\\ _€;[Red]\\-#,##0.00\\ _€",
  41: '_-* #,##0\\ _€_-;\\-* #,##0\\ _€_-;_-* "-"\\ _€_-;_-@_-', 42: '_-* #,##0\\ "€"_-;\\-* #,##0\\ "€"_-;_-* "-"\\ "€"_-;_-@_-',
  43: '_-* #,##0.00\\ _€_-;\\-* #,##0.00\\ _€_-;_-* "-"??\\ _€_-;_-@_-', 44: '_-* #,##0.00\\ "€"_-;\\-* #,##0.00\\ "€"_-;_-* "-"??\\ "€"_-;_-@_-',
  45: "mm:ss", 46: "[h]:mm:ss", 47: "mm:ss.0", 48: "##0.0E+0", 49: "@",
};
/** Le chemin inverse ; les dates 14 et 22, qui changent avec la langue d'Excel, s'écrivent en toutes lettres. */
export const NUMERO_DU_FORMAT = new Map(Object.entries(FORMATS_NUMEROTES).filter(([n]) => n !== "14" && n !== "22").map(([n, f]) => [f, Number(n)]));
