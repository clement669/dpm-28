/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §REPERES-ECRITURES — Version 0.26.0 : poser, ranger, retirer et envoyer des repères (§REPERES).
 *
 * Un repère n'existe qu'une fois (table Reperes, par sa clé) ; chaque endroit où on le range est
 * une ligne de Placements. Poser un repère déjà connu met à jour le titre et le détail qu'il garde
 * (une école renommée), sans créer de doublon. Les écritures passent par le signal : une liste
 * partagée se met à jour aussitôt chez les collègues.
 */
import { useMemo } from "react";
import { useMagasin } from "../donnees/magasin";
import { useFichesAnnuaire } from "../ecrans/Annuaire";
import { CATEGORIES } from "../lib/annuaire";
import { communesDe } from "../lib/annuaireOutils";
import { estClos } from "../lib/referentiels";
import {
  cleRepere,
  ContexteRepere,
  Destination,
  lienRepere,
  listesVisibles,
  NATURES_REPERE,
  ordreSuivant,
  placementsDe,
  Repere,
  resoudre,
  valeursDestination,
} from "../lib/reperes";
import { useAnnuaireOfficiel } from "../technique/annuaire";
import { nomAgent } from "../lib/agents";

const maintenant = () => Math.floor(Date.now() / 1000);

/** Ce qu'il faut pour afficher les repères à jour (§REPERES-RESOUDRE). */
export function useContexteRepere(): ContexteRepere {
  const m = useMagasin();
  const fiches = useFichesAnnuaire();
  const officiel = useAnnuaireOfficiel();
  return useMemo(() => {
    const pret = fiches.length > 0 && !officiel.enCours;
    return {
      fiches: pret ? new Map(fiches.map((f) => [f.cle, f])) : null,
      communes: new Map(communesDe(fiches).map((c) => [c.code, c.nom])),
      dossiers: new Map(m.dossiers.map((d) => [d.id, { titre: d.titre, avancement: estClos(d.avancement) ? "Dossier clos" : d.avancement }])),
      taches: new Map(m.taches.map((t) => [t.id, { titre: t.titre, dossier: t.dossier }])),
      jalons: new Map(m.jalons.map((j) => [j.id, { titre: j.titre, dossier: j.dossier }])),
      ecrits: new Map(m.procedures.map((p) => [p.id, { titre: p.titre, nature: p.nature, retire: p.archivee }])),
      icones: Object.fromEntries(CATEGORIES.map((c) => [c.id, c.icone])),
    };
  }, [fiches, officiel.enCours, m.dossiers, m.taches, m.jalons, m.procedures]);
}

export function useReperes() {
  const m = useMagasin();
  const ctx = useContexteRepere();
  const email = m.moi?.email ?? "";
  const listes = useMemo(() => listesVisibles(m.listes, email), [m.listes, email]);
  const parCle = useMemo(() => new Map(m.reperes.map((r) => [r.cle, r])), [m.reperes]);

  /** La ligne du repère (créée s'il le faut), titre et détail tenus à jour. */
  const assurer = async (r: Repere): Promise<number> => {
    const cle = cleRepere(r);
    const existant = parCle.get(cle);
    if (existant) {
      if (existant.titre !== r.titre || existant.detail !== r.detail) await m.ecrire([["UpdateRecord", "Reperes", existant.id, { Titre: r.titre, Detail: r.detail }]]);
      return existant.id;
    }
    const [id] = await m.ecrire([["AddRecord", "Reperes", null, { Cle: cle, Type: r.type, Cible: JSON.stringify(r.cible), Titre: r.titre, Detail: r.detail, CreeLe: maintenant() }]]);
    return Number(id);
  };

  const placementsDuRepere = (r: Repere) => {
    const e = parCle.get(cleRepere(r));
    return e ? m.placements.filter((p) => p.repere === e.id) : [];
  };
  const estDans = (r: Repere, d: Destination) => {
    const e = parCle.get(cleRepere(r));
    return Boolean(e && placementsDe(m.placements, d).some((p) => p.repere === e.id));
  };

  /** §REPERES-RANGER — Range un repère (rien si il y est déjà). */
  const placer = async (r: Repere, d: Destination, note = "") => {
    if (estDans(r, d)) return;
    const id = await assurer(r);
    await m.ecrireAvecSignal([["AddRecord", "Placements", null, { Repere: id, ...valeursDestination(d), Note: note, Ordre: ordreSuivant(placementsDe(m.placements, d)), AjouteLe: maintenant() }]]);
  };

  const retirerDe = async (r: Repere, d: Destination) => {
    const e = parCle.get(cleRepere(r));
    if (!e) return;
    const ids = placementsDe(m.placements, d).filter((p) => p.repere === e.id).map((p) => p.id);
    if (ids.length) await m.ecrireAvecSignal(ids.map((id) => ["RemoveRecord", "Placements", id]));
  };
  const retirer = (idPlacement: number) => m.ecrireAvecSignal([["RemoveRecord", "Placements", idPlacement]]);
  const noter = (idPlacement: number, note: string) => m.ecrireAvecSignal([["UpdateRecord", "Placements", idPlacement, { Note: note }]]);

  const creerListe = async (nom: string, partagee = false, favoris = false, description = "") => {
    const ordre = Math.max(0, ...m.listes.filter((l) => l.proprietaire.toLowerCase() === email.toLowerCase()).map((l) => l.ordre)) + 1;
    const [id] = await m.ecrireAvecSignal([["AddRecord", "Listes", null, { Nom: nom.trim() || "Nouvelle liste", Partagee: partagee, Favoris: favoris, Ordre: ordre, Description: description, CreeLe: maintenant() }]]);
    return Number(id);
  };
  const modifierListe = (id: number, valeurs: Record<string, unknown>) => m.ecrireAvecSignal([["UpdateRecord", "Listes", id, valeurs]]);
  const supprimerListe = (id: number) =>
    m.ecrireAvecSignal([...m.placements.filter((p) => p.liste === id).map((p) => ["RemoveRecord", "Placements", p.id]), ["RemoveRecord", "Listes", id]]);

  /** La liste des favoris de l'agent, créée au premier usage. */
  const listeFavoris = async () => listes.favoris?.id ?? (await creerListe("Favoris", false, true));
  const estFavori = (r: Repere) => Boolean(listes.favoris && estDans(r, { liste: listes.favoris.id }));
  const basculerFavori = async (r: Repere) => {
    if (estFavori(r)) await retirerDe(r, { liste: listes.favoris!.id });
    else await placer(r, { liste: await listeFavoris() });
  };

  /** §REPERES-ENVOYER — Envoie un repère à des collègues : une notification qui y mène d'un clic. */
  const envoyer = async (r: Repere, destinataires: number[], mot: string) => {
    const qui = m.moi ? nomAgent(m.moi) : "Un collègue";
    await m.notifier([
      {
        destinataires,
        type: "partage",
        titre: `${qui} vous envoie : ${r.titre || NATURES_REPERE[r.type]}`,
        texte: mot.trim() || `${NATURES_REPERE[r.type]}${r.detail ? ` · ${r.detail}` : ""}`,
        dossier: r.type === "dossier" ? Number(r.cible.id) || 0 : 0,
        lien: lienRepere(r),
      },
    ]);
  };

  const afficher = (r: Repere) => resoudre(r, ctx);

  return { listes, ctx, placer, retirer, retirerDe, noter, estDans, placementsDuRepere, creerListe, modifierListe, supprimerListe, estFavori, basculerFavori, envoyer, afficher, email };
}

/** Les listes visibles qui contiennent des fiches de l'annuaire (favoris d'abord), avec leurs clés. */
export function useListesEtablissements(fiches: { cle: string }[]): { id: number; nom: string; favoris: boolean; cles: Set<string> }[] {
  const m = useMagasin();
  const email = m.moi?.email ?? "";
  return useMemo(() => {
    // Seules comptent les fiches encore dans l'annuaire (une école fermée sort de la liste).
    const existantes = new Set(fiches.map((f) => f.cle));
    const v = listesVisibles(m.listes, email);
    const fichesDe = new Map(m.reperes.filter((r) => r.type === "fiche").map((r) => [r.id, String(r.cible.cle)]));
    return [...(v.favoris ? [v.favoris] : []), ...v.miennes, ...v.equipe]
      .map((l) => ({ id: l.id, nom: l.favoris ? "Favoris" : l.nom, favoris: l.favoris, cles: new Set(m.placements.filter((p) => p.liste === l.id && fichesDe.has(p.repere)).map((p) => fichesDe.get(p.repere)!).filter((c) => existantes.has(c))) }))
      .filter((l) => l.cles.size > 0);
  }, [m.listes, m.reperes, m.placements, email, fiches]);
}

