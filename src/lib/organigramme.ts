/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §ORGANIGRAMME-REGLES — L'organigramme de la division, déduit de la table Agents.
 *
 * Rien à saisir : le rôle et les bureaux de chacun suffisent. En tête, le chef de division (et
 * les personnes rattachées à la seule « Division ») ; puis un bloc par bureau, sa cheffe en tête,
 * ses agents ensuite. Une personne rattachée aux deux bureaux figure dans les deux. Les personnes
 * désactivées n'y sont pas, ni celles que l'administrateur en a retirées (sans toucher à leur
 * fiche). Une absence s'y lit « absente », sans jamais de motif : c'est la règle de toute la maison.
 */
import { Agent, estChefDivision, estCheffeBureau, nomAgent } from "./agents";

export interface BlocBureau {
  bureau: string;
  libelle: string;
  responsables: Agent[];
  membres: Agent[];
}

export interface Organigramme {
  division: Agent[];
  bureaux: BlocBureau[];
}

const LIBELLES: Record<string, string> = { "1D": "Bureau du premier degré", "2D": "Bureau du second degré" };

const parNom = (a: Agent, b: Agent) => nomAgent(a).localeCompare(nomAgent(b), "fr");

export function organigramme(agents: Agent[]): Organigramme {
  const presents = agents.filter((a) => a.actif && !a.horsOrganigramme);
  const bureauxDe = (a: Agent) => a.bureaux.filter((b) => b !== "Division");
  const division = presents.filter((a) => estChefDivision(a) || !bureauxDe(a).length).sort((a, b) => Number(estChefDivision(b)) - Number(estChefDivision(a)) || parNom(a, b));
  const bureaux = [...new Set(presents.flatMap(bureauxDe))].sort().map((bureau) => {
    const ici = presents.filter((a) => !estChefDivision(a) && bureauxDe(a).includes(bureau));
    return {
      bureau,
      libelle: LIBELLES[bureau] ?? `Bureau ${bureau}`,
      responsables: ici.filter(estCheffeBureau).sort(parNom),
      membres: ici.filter((a) => !estCheffeBureau(a)).sort(parNom),
    };
  });
  return { division, bureaux };
}

/** « absente », « absent », ou « absence » si le genre n'est pas précisé (jamais de motif). */
export function motAbsence(a: Agent): string {
  return a.genre === "Féminin" ? "absente aujourd'hui" : a.genre === "Masculin" ? "absent aujourd'hui" : "absence aujourd'hui";
}
