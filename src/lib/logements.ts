/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §LOGEMENTS — Version 0.43.0 (lot 22) : les logements neufs par commune (Sitadel).
 *
 * Les permis de construire et les mises en chantier de logements sont recensés dans Sitadel, la base
 * du service statistique du ministère de la Transition écologique (SDES), et non par l'Insee. Le SDES
 * les publie en données ouvertes sur sa plateforme DiDo : « Logements autorisés et commencés, séries
 * annuelles (données non estimées) », fichier « Données annuelles communales - Logements ». Une ligne
 * par commune, par année et par type de logement :
 *   ANNEE ; COMM (code Insee) ; TYPE_LGT (« Tous Logements », « Individuel pur »…) ;
 *   LOG_AUT (logements autorisés) ; LOG_COM (logements commencés) ; SDP_AUT ; SDP_COM (surfaces).
 * Seul le type « Tous Logements » est gardé. Les logements commencés de l'année la plus récente ne
 * sont pas encore connus (cellule vide) : ils restent absents, et non à zéro.
 */
import { ajouter, commune, duDepartement, Naissances, nombre } from "./naissances";

/** Code Insee de la commune → année → logements (même forme que les naissances). */
export type ParCommune = Naissances;

export interface Logements {
  autorises: ParCommune;
  commences: ParCommune;
}

export const logementsVides = (): Logements => ({ autorises: new Map(), commences: new Map() });

const sansAccent = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

/** Les lignes de DiDo (JSON : [{ ANNEE, COMM, TYPE_LGT, LOG_AUT, LOG_COM }…]). */
export function lireDido(json: unknown, dep = "28"): Logements {
  const r = logementsVides();
  const lignes = Array.isArray(json) ? json : Array.isArray((json as { data?: unknown[] } | null)?.data) ? (json as { data: unknown[] }).data : [];
  for (const l of lignes as Record<string, unknown>[]) {
    if (l.TYPE_LGT !== undefined && !/^tous/i.test(String(l.TYPE_LGT))) continue;
    const code = commune(l.COMM);
    const an = Number(String(l.ANNEE ?? "").slice(0, 4));
    if (!duDepartement(code, dep)) continue;
    const a = nombre(l.LOG_AUT);
    const c = nombre(l.LOG_COM);
    if (a !== null) ajouter(r.autorises, code, an, a);
    if (c !== null) ajouter(r.commences, code, an, c);
  }
  return r;
}

/**
 * Un fichier téléchargé sur DiDo (CSV ou classeur) : la ligne d'intitulés est cherchée dans les
 * 15 premières (ANNEE, COMM, LOG_AUT, LOG_COM, TYPE_LGT s'il y est).
 */
export function lireTableauLogements(lignes: string[][], dep = "28"): Logements {
  for (let h = 0; h < Math.min(15, lignes.length); h++) {
    const t = lignes[h].map((c) => sansAccent(String(c ?? "")).replace(/"/g, ""));
    const i = (re: RegExp) => t.findIndex((x) => re.test(x));
    const iAn = i(/^(annee|an)$/);
    const iCom = i(/^(comm|codgeo|code ?commune|code_commune|depcom|com)$/);
    const iAut = i(/^log_aut$|autoris/);
    const iCo = i(/^log_com$|commenc/);
    if (iAn < 0 || iCom < 0 || (iAut < 0 && iCo < 0)) continue;
    const iType = i(/^type_lgt$|type/);
    return lireDido(
      lignes.slice(h + 1).map((l) => ({ ANNEE: l[iAn], COMM: l[iCom], TYPE_LGT: iType >= 0 ? l[iType] : undefined, LOG_AUT: iAut >= 0 ? l[iAut] : "", LOG_COM: iCo >= 0 ? l[iCo] : "" })),
      dep,
    );
  }
  return logementsVides();
}
