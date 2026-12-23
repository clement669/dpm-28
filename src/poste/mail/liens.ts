/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §MAIL-LIENS — Version 0.103.0 : ce que l'agent a appris à l'outil (« [EILE], c'est ce dossier »), et la
 * lecture d'un courriel à la lumière de l'outil : qui écrit, quel dossier, quel rendez-vous, quelle réponse
 * attendue (§MAIL-CONTEXTE pour la logique). Les liens appris restent sur le poste.
 */
import { useMemo, useSyncExternalStore } from "react";
import { useMagasin } from "../../donnees/magasin";
import { useFichesAnnuaire } from "../../ecrans/Annuaire";
import { normaliser } from "../../lib/annuaire";
import { reponsesAttenduesDe } from "../../lib/campagnes";
import { peutModifier } from "../../lib/droits";
import { cleConversation, Personne, Resume } from "../../lib/mail";
import { DossierReconnu, dossiersDuCourriel, expediteurDe, indexerFiches, LiensAppris, lireInvitation, rendezVousDuCourriel, SANS_LIENS } from "../../lib/mailContexte";
import { estClos } from "../../lib/referentiels";
import type { Corps } from "./magasin";

const CLE = "dpm-mail-liens";
let appris: LiensAppris = (() => {
  try {
    const l = JSON.parse(localStorage.getItem(CLE) ?? "null") as LiensAppris | null;
    return l ? { balises: l.balises ?? {}, conversations: l.conversations ?? {} } : SANS_LIENS;
  } catch {
    return SANS_LIENS;
  }
})();
const abonnes = new Set<() => void>();
function garder(l: LiensAppris) {
  appris = l;
  try {
    localStorage.setItem(CLE, JSON.stringify(l));
  } catch {
    /* rien à retenir : le lien vaut pour cette fois */
  }
  abonnes.forEach((f) => f());
}
export const useLiensAppris = () => useSyncExternalStore((f) => (abonnes.add(f), () => void abonnes.delete(f)), () => appris);
/** Une valeur nulle oublie le lien. */
export function relierBalise(balise: string, dossier: number | null) {
  const { [normaliser(balise)]: _, ...reste } = appris.balises;
  garder({ ...appris, balises: dossier ? { ...reste, [normaliser(balise)]: dossier } : reste });
}
export function relierConversation(objet: string, dossier: number | null) {
  const cle = cleConversation(objet);
  if (!cle) return;
  const { [cle]: _, ...reste } = appris.conversations;
  garder({ ...appris, conversations: dossier ? { ...reste, [cle]: dossier } : reste });
}

/** Rend une fonction « objet → dossiers reconnus », avec mémoire : la liste l'appelle pour chaque message. */
export function useDossiersReconnus(): (objet: string) => DossierReconnu[] {
  const m = useMagasin();
  const liens = useLiensAppris();
  return useMemo(() => {
    const visibles = m.dossiers.filter((d) => peutModifier(m.moi, d, m.taches));
    const memoire = new Map<string, DossierReconnu[]>();
    return (objet: string) => {
      let r = memoire.get(objet);
      if (!r) memoire.set(objet, (r = dossiersDuCourriel(objet, visibles, m.etiquettes, liens, (d) => d.archive || estClos(d.avancement))));
      return r;
    };
  }, [m.dossiers, m.taches, m.etiquettes, m.moi, liens]);
}

/** Rend une fonction « expéditeur → agent, fiche de l'annuaire, ou inconnu ». */
export function useExpediteurs() {
  const m = useMagasin();
  const fiches = useFichesAnnuaire();
  return useMemo(() => {
    const index = indexerFiches(fiches);
    return { fiches, qui: (p: Personne | undefined) => expediteurDe(p, m.agents, index) };
  }, [fiches, m.agents]);
}

/** Tout ce que l'outil comprend d'un message ouvert. */
export function useContexte(resume: Resume, corps: Corps | null) {
  const m = useMagasin();
  const { fiches, qui } = useExpediteurs();
  const reconnaitre = useDossiersReconnus();
  const expediteur = useMemo(() => qui(resume.de), [qui, resume.de]);
  const rendezVous = useMemo(() => {
    if (!corps) return [];
    const ics = corps.lu.pieces.find((p) => /text\/calendar/i.test(p.type) || /\.ics$/i.test(p.nom));
    const invitation = ics ? lireInvitation(new TextDecoder().decode(ics.octets)) : null;
    return invitation ? [invitation] : rendezVousDuCourriel(corps.lu.objet, corps.lu.texte, resume.date ?? new Date());
  }, [corps, resume.date]);
  const attendues = useMemo(() => {
    if (!corps || !resume.de) return [];
    const parCle = new Map(fiches.map((f) => [f.cle, f]));
    return reponsesAttenduesDe({ de: resume.de.adresse, objet: corps.lu.objet, texte: corps.lu.texte, pieces: corps.lu.pieces.filter((p) => !p.enLigne).map((p) => p.nom) }, m.campagnes, m.reponsesCampagnes, parCle);
  }, [corps, resume.de, fiches, m.campagnes, m.reponsesCampagnes]);
  return { expediteur, dossiers: reconnaitre(resume.objet), rendezVous, attendues };
}
export type Contexte = ReturnType<typeof useContexte>;
