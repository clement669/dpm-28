/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §ACCUEIL-EN-TETE — L'en-tête de l'accueil : salutation, mot du jour, dossier en cours, victoires, retour d'absence.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { useMagasin } from "../donnees/magasin";
import { EntreeHistorique } from "../donnees/modele";
import { useHistorique } from "../hooks/useHistorique";
import { candidats, contexteAccueil, genreDe, ligneDossier, MESSAGES, rendre, texteVictoires, valeursMessage, victoiresDuJour } from "../lib/accueil";
import { estAnniversaire, normaliserEmail } from "../lib/agents";
import { aujourdhui } from "../lib/dates";
import { implication } from "../lib/dossiers";
import { elementsMessages } from "../lib/notifications";
import { useVacances } from "../technique/calendrierScolaire";
import { HORAIRES_PAR_DEFAUT, jourIso, joursOuvresEntre, lireHeure, moment, prochainesVacances, salutation } from "../lib/moments";
import { demandesPour } from "../lib/situations";
import { tirer } from "../lib/tirage";

/**
 * En-tête de l'accueil : salutation, message du jour (un par jour, stable, qui change avec les
 * moments marquants), ligne sur le dossier en cours, petites victoires du jour, et résumé au
 * retour d'une absence.
 */
export function EnTeteAccueil({ resume }: { resume: string }) {
  const m = useMagasin();
  const moi = m.moi!;
  const p = m.parametres;
  const historique = useHistorique();
  const maintenant = new Date();
  const jour = aujourdhui();
  const aujourdhuiIso = jourIso(maintenant);
  const genre = genreDe(moi);
  const tu = p.tutoiement;
  const horaires = {
    sortie: lireHeure(m.configuration.HeureSortie, HORAIRES_PAR_DEFAUT.sortie),
    sortieVendredi: lireHeure(m.configuration.HeureSortieVendredi, HORAIRES_PAR_DEFAUT.sortieVendredi),
  };
  const momentActuel = moment(maintenant, horaires);
  const vac = prochainesVacances(maintenant, useVacances());
  const vacances = vac ? { nom: vac.vacances.nom, jours: vac.jours, enCours: vac.enCours } : null;

  // Dernière visite lue une seule fois, avant d'être remplacée par aujourd'hui.
  const visitePrecedente = useRef(p.derniereVisite);
  const [retourMasque, setRetourMasque] = useState(false);
  const fait = useRef(false);

  const ctx = useMemo(
    () => contexteAccueil(moi, { dossiers: m.dossiers, taches: m.taches, situations: m.situations, historique: historique ?? [] }, maintenant, jour, momentActuel, vacances),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [moi, m.dossiers, m.taches, m.situations, historique, jour, momentActuel],
  );

  // Message du jour : tiré une fois par jour (et par moment), mémorisé dans les réglages.
  const memorise = p.accueil && p.accueil.jour === aujourdhuiIso && p.accueil.moment === momentActuel ? MESSAGES.find((x) => x.id === p.accueil!.id) : undefined;
  const [tire, setTire] = useState<string | null>(null);
  useEffect(() => {
    if (fait.current || historique === null) return;
    fait.current = true;
    const maj = { ...p, derniereVisite: aujourdhuiIso };
    if (p.ton > 0 && !memorise) {
      const r = tirer(candidats(ctx, p.ton), p.tirages.accueil);
      if (r) {
        setTire(r.id);
        maj.accueil = { jour: aujourdhuiIso, moment: momentActuel, id: r.id };
        maj.tirages = { ...p.tirages, accueil: r.etat };
      }
    }
    if (maj.derniereVisite !== p.derniereVisite || maj.accueil !== p.accueil) void m.enregistrerParametres(maj).catch(() => undefined);
  }, [historique]); // eslint-disable-line react-hooks/exhaustive-deps

  const def = memorise ?? MESSAGES.find((x) => x.id === tire);
  const message = p.ton > 0 && def ? rendre(def.texte, genre, tu, valeursMessage(ctx, tu)) : "";
  const ligne = historique
    ? ligneDossier({ moi, dossiers: m.dossiers, taches: m.taches, situations: m.situations, historique, jour, maintenant: Math.floor(maintenant.getTime() / 1000) }, genre, tu, () => ((jour / 86400) % 7) / 7)
    : null;
  const debutJournee = new Date(maintenant.getFullYear(), maintenant.getMonth(), maintenant.getDate()).getTime() / 1000;
  const victoires = historique ? texteVictoires(victoiresDuJour(moi, historique, m.situations, m.messages, debutJournee)) : [];

  // Retour d'absence : au moins deux jours ouvrés sans ouvrir l'outil.
  const precedente = visitePrecedente.current;
  const absence = precedente && precedente < aujourdhuiIso ? joursOuvresEntre(new Date(`${precedente}T12:00:00`), maintenant) : 0;

  const salut = estAnniversaire(moi) ? `Joyeux anniversaire ${moi.prenom} ! 🎂` : `${salutation(maintenant)} ${moi.prenom || ""} !`;

  return (
    <>
      <section className="accueil" data-visite="accueil">
        <h1 className="accueil__titre">{salut}</h1>
        {message && <p key={def?.id} className="accueil__message">{message}</p>}
        {ligne && (
          <p className={`accueil__ligne ${ligne.genre === "bravo" ? "accueil__ligne--bravo" : ""}`}>
            <span className={ligne.genre === "bravo" ? "fr-icon-award-line" : "fr-icon-arrow-right-line"} aria-hidden="true" />
            {ligne.dossier ? <a href={`#/dossiers/${ligne.dossier}`}>{ligne.texte}</a> : <span>{ligne.texte}</span>}
          </p>
        )}
        <p className="accueil__texte">{resume}</p>
        {victoires.length > 0 && (
          <p className="accueil__victoires">
            <span className="fr-icon-trophy-line fr-icon--sm" aria-hidden="true" /> {rendre("[Ta|Votre] journée", genre, tu)} :{" "}
            {victoires.map((v) => (
              <span key={v} className="victoire">{v}</span>
            ))}
          </p>
        )}
      </section>
      {absence >= 2 && !retourMasque && historique && <RetourAbsence historique={historique} depuis={precedente} jours={absence} onFermer={() => setRetourMasque(true)} />}
    </>
  );
}

/** Après une absence : l'essentiel, dans l'ordre, sans culpabiliser. */
function RetourAbsence({ historique, depuis, jours, onFermer }: { historique: EntreeHistorique[]; depuis: string; jours: number; onFermer: () => void }) {
  const m = useMagasin();
  const moi = m.moi!;
  const genre = genreDe(moi);
  const tu = m.parametres.tutoiement;
  const depuisS = new Date(`${depuis}T23:59:59`).getTime() / 1000;
  const e = normaliserEmail(moi.email);
  const mesDossiers = new Map(m.dossiers.filter((d) => implication(d, m.taches, moi.id) !== null).map((d) => [d.id, d]));
  const parDossier = new Map<number, number>();
  for (const h of historique) {
    if (!h.quand || h.quand <= depuisS || normaliserEmail(h.par) === e) continue;
    const id = h.dossier || (h.table === "Dossiers" ? h.ligne : 0);
    if (mesDossiers.has(id)) parDossier.set(id, (parDossier.get(id) ?? 0) + 1);
  }
  const bouges = [...parDossier].sort((a, b) => b[1] - a[1]);
  const messages = elementsMessages(moi, m.dossiers, m.taches, m.jalons, m.agents, m.messages, m.lectures, m.procedures).length;
  const demandes = demandesPour(moi.id, m.situations).length;

  return (
    <section className="bloc retour-absence" aria-labelledby="retour-titre">
      <h2 className="bloc__titre" id="retour-titre"><span className="fr-icon-sun-line" aria-hidden="true" /> {rendre("Quel plaisir de [te|vous] revoir !", genre, tu)}</h2>
      <p>{rendre("Pas d'inquiétude : voici l'essentiel de ce qui s'est passé pendant [ton|votre] absence ($jours ouvrés). Le reste peut attendre.", genre, tu, { jours: `${jours} jour${jours > 1 ? "s" : ""}` })}</p>
      <ul className="retour-absence__liste">
        {bouges.length > 0 ? (
          <li>
            <strong>{bouges.length} dossier{bouges.length > 1 ? "s ont" : " a"} bougé</strong> :{" "}
            {bouges.slice(0, 5).map(([id, n], i) => (
              <span key={id}>
                {i > 0 && ", "}
                <a href={`#/dossiers/${id}`}>{mesDossiers.get(id)!.titre}</a> <span className="texte-discret">({n} modification{n > 1 ? "s" : ""})</span>
              </span>
            ))}
            {bouges.length > 5 && <span className="texte-discret"> et {bouges.length - 5} autre{bouges.length > 6 ? "s" : ""}</span>}
          </li>
        ) : (
          <li>{rendre("Aucun de [tes|vos] dossiers n'a bougé : tout [t'attendait|vous attendait] sagement.", genre, tu)}</li>
        )}
        {messages > 0 && <li><strong>{messages} discussion{messages > 1 ? "s" : ""}</strong> avec des messages non lus (la cloche, en haut à droite).</li>}
        {demandes > 0 && <li><strong>{demandes} demande{demandes > 1 ? "s" : ""}</strong> {rendre("[t'attendent|vous attendent]", genre, tu)} dans « À faire pour moi ».</li>}
      </ul>
      <button type="button" className="fr-btn fr-btn--secondary fr-btn--sm" onClick={onFermer}>C'est noté</button>
    </section>
  );
}
