/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §CLASSEUR-OUVERT — Version 0.111.0 : ouvre un classeur, le tient à jour et l'enregistre au fil de l'eau.
 *
 * Chaque geste part dans le journal du classeur dès qu'il est fait ; le contenu entier est photographié de temps
 * en temps, et quand on s'en va, pour que la prochaine ouverture soit rapide (§CLASSEURS-RANGEMENT).
 */
import { useEffect, useRef, useState } from "react";
import { useMagasin } from "../donnees/magasin";
import { transport } from "../donnees/transport";
import { Atelier } from "../lib/classeur/atelier";
import { Session } from "../lib/classeur/session";
import { emballer, FicheClasseur, versLigneClasseur } from "../lib/classeurs";
import { lireClasseur, menage, photographier, secondes } from "../technique/classeurs";

/** Une photo dès que cinquante lignes de journal se sont accumulées, ou une minute après le dernier geste. */
const PHOTO_LIGNES = 50;
const PHOTO_CALME_MS = 60_000;
/** Sans mise à jour en direct, on relit le journal à ce rythme ; avec elle, quatre fois moins souvent, par sûreté. */
const SECOURS_MS = 5_000;

export interface ClasseurOuvert {
  session: Session | null;
  erreur: string;
  /** Relit et photographie ; à appeler avant d'exporter une copie, par exemple. */
  poser: () => Promise<void>;
}

export function useClasseurOuvert(fiche: FicheClasseur): ClasseurOuvert {
  const m = useMagasin();
  const [session, setSession] = useState<Session | null>(null);
  const [erreur, setErreur] = useState("");
  const poser = useRef<() => Promise<void>>(async () => undefined);
  const magasin = useRef(m);
  magasin.current = m;
  const { id } = fiche;
  const lectureSeule = Boolean(m.enTantQue) || Boolean(m.horsLigne);

  useEffect(() => {
    let fini = false;
    let fermer = () => undefined as void;
    const cle = `Classeurs:${id}`;
    void lireClasseur(id, fiche.photo).then(
      ({ photo, cl, suite }) => {
        if (fini) return;
        const client = Math.random().toString(36).slice(2, 10);
        const a = new Atelier(
          cl,
          client,
          {
            lire: async (apres) => (await transport.lireDepuis("EtapesClasseurs", "Classeur", id, apres)).map(versLigneClasseur),
            ecrire: async (base, gestes, quoi, envoi) => {
              const r = await transport.appliquerDirect([
                ["AddRecord", "EtapesClasseurs", null, { Classeur: id, Base: base, Gestes: emballer(gestes), Quoi: quoi.slice(0, 200), Client: client, Envoi: envoi, Moment: secondes() }],
                magasin.current.actionDirect(cle),
              ]);
              return Number(r.retValues[0]);
            },
          },
          { marque: photo.marque, faites: photo.faites },
        );
        a.integrer(suite);
        const s = new Session(a);
        s.lectureSeule = Boolean(magasin.current.enTantQue) || Boolean(magasin.current.horsLigne);

        let derniere = photo.marque;
        let depuis = suite.length;
        let auteur = suite[suite.length - 1]?.auteur ?? "";
        let enCours = false;
        const photo_ = async (final: boolean) => {
          if (enCours || s.lectureSeule || a.marque <= derniere) return;
          if (!a.calme && !(await a.vider(3000))) return;
          enCours = true;
          try {
            const ecrire = (x: unknown[][]) => (final ? magasin.current.ecrireAvecSignal(x) : transport.appliquerDirect([...x, magasin.current.actionDirect(cle)]));
            const marque = await photographier(id, a, auteur || magasin.current.session.email, ecrire);
            if (marque) {
              derniere = marque;
              depuis = 0;
              if (!final) await menage(id);
            }
          } catch {
            /* la photo suivante s'en chargera : le journal, lui, a tout */
          } finally {
            enCours = false;
          }
        };
        poser.current = () => photo_(false);
        // Un classeur longtemps modifié sans photo : on en pose une tout de suite, la prochaine ouverture ira vite.
        if (depuis >= PHOTO_LIGNES) void photo_(false);

        let calme: number | undefined;
        let marque = a.marque;
        const arretAtelier = a.abonner(() => {
          if (a.marque === marque) return;
          depuis += 1;
          marque = a.marque;
          auteur = magasin.current.session.email;
          window.clearTimeout(calme);
          calme = window.setTimeout(() => void photo_(false), depuis >= PHOTO_LIGNES ? 2000 : PHOTO_CALME_MS);
        });
        // Deux avis rapprochés n'en font qu'un, au nom du dernier : quel que soit le nom, on regarde. La lecture est minuscule.
        const desabonner = magasin.current.surDirect(() => void a.recevoir());
        let tours = 0;
        const secours = window.setInterval(() => {
          if (document.visibilityState !== "visible") return;
          tours += 1;
          if (!magasin.current.enDirect || tours % 4 === 0) void a.recevoir();
        }, SECOURS_MS);
        const partir = () => {
          s.valider();
          void photo_(true);
        };
        const cacher = () => {
          if (document.visibilityState === "hidden") void photo_(false);
        };
        const retenir = (e: BeforeUnloadEvent) => {
          if (!a.calme) e.preventDefault();
        };
        window.addEventListener("pagehide", partir);
        window.addEventListener("beforeunload", retenir);
        document.addEventListener("visibilitychange", cacher);
        fermer = () => {
          window.removeEventListener("pagehide", partir);
          window.removeEventListener("beforeunload", retenir);
          document.removeEventListener("visibilitychange", cacher);
          window.clearInterval(secours);
          window.clearTimeout(calme);
          desabonner();
          arretAtelier();
          s.valider();
          void photo_(true).then(() => a.vider(8000)).then(() => {
            a.arreter();
            s.fermer();
          });
        };
        setSession(s);
      },
      (e: unknown) => !fini && setErreur(e instanceof Error ? e.message : String(e)),
    );
    return () => {
      fini = true;
      fermer();
    };
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!session || session.lectureSeule === lectureSeule) return;
    session.lectureSeule = lectureSeule;
    session.changer();
  }, [session, lectureSeule]);

  return { session, erreur, poser: () => poser.current() };
}
