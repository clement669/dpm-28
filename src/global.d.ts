/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §DEMARRAGE-CONSTANTES — Les valeurs que Vite inscrit dans le code au moment de la construction.
 *
 * Elles sont fixées dans vite.config.ts : le numéro de version (celui de package.json), le
 * commit Git, et la date de construction. On les affiche dans le pied de page et dans le
 * Diagnostic ; elles permettent de savoir, d'un coup d'œil, quelle version tourne sur un poste.
 * La quatrième, __POSTE__, vaut true dans la construction pour le logiciel Windows (npm run build:poste).
 */
declare const __VERSION__: string;
declare const __COMMIT__: string;
declare const __DATE_CONSTRUCTION__: string;
declare const __POSTE__: boolean;
