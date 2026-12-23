/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §CLASSEUR-PRESENCE — Version 0.112.0 : qui d'autre a ce classeur ouvert, sur quelle case, et ce que chacun vient
 * de changer. Une ligne par onglet dans PresencesClasseurs, réécrite quand la sélection change et effacée en
 * partant ; un poste éteint sans prévenir disparaît de lui-même après 45 secondes (§PROCEDURES-PRESENCE).
 */
import { useEffect, useRef, useState } from "react";
import { useMagasin } from "../donnees/magasin";
import { transport } from "../donnees/transport";
import { nomAgent, trouverAgent } from "../lib/agents";
import type { Conflit, Vue } from "../lib/classeur/atelier";
import { place, touchees } from "../lib/classeur/recaler";
import type { Op } from "../lib/classeur/operations";
import type { Plage } from "../lib/classeur/refs";
import type { Session } from "../lib/classeur/session";
import { PresenceClasseur, presentsSur, versPresenceClasseur } from "../lib/classeurs";
import { couleurCurseur } from "../lib/procedures";
import { secondes } from "../technique/classeurs";
import { identifiantDuPoste } from "../technique/onglet";

/** La case choisie part au plus toutes les 1,5 s ; un signe de vie toutes les 15 s, comme dans les documents. */
const PRESENCE_MS = 1500;
const VIE_MS = 15_000;
const SECOURS_MS = 5_000;
const ECLAIR_MS = 1700;

export interface Eclair {
  cle: string;
  f: string;
  plage: Plage;
  couleur: string;
}
export interface PresencesOuvertes {
  presents: PresenceClasseur[];
  eclairs: Eclair[];
  conflit: Conflit[] | null;
  oublierConflit: () => void;
}
/** Le curseur d'un collègue suit les lignes insérées, en attendant qu'il dise lui-même où il est. */
function suivre(v: Vue | null, gestes: Op[]): Vue | null {
  if (!v) return v;
  let { l, c, l2 = v.l, c2 = v.c } = v;
  for (const g of gestes) {
    if (g.o !== "dec" || g.f !== v.f) continue;
    const a = place(v.f, l, c, g);
    const b = place(v.f, l2, c2, g);
    if (a) ({ l, c } = a);
    if (b) ({ l: l2, c: c2 } = b);
  }
  return { ...v, l, c, l2, c2 };
}

export function usePresenceClasseur(id: number, s: Session): PresencesOuvertes {
  const m = useMagasin();
  const magasin = useRef(m);
  magasin.current = m;
  const [presents, setPresents] = useState<PresenceClasseur[]>([]);
  const [eclairs, setEclairs] = useState<Eclair[]>([]);
  const [conflit, setConflit] = useState<Conflit[] | null>(null);

  useEffect(() => {
    const poste = identifiantDuPoste(s.a.client);
    const canal = `Classeurs:${id}`;
    const prevenir = () => magasin.current.actionDirect(canal);
    let maLigne = 0;
    let parti = false;
    let derniere = 0;
    let differee: number | undefined;
    let ecrite = "";
    let n = 0;
    const minuteries = new Set<number>();
    const ou = () => JSON.stringify(s.vue);
    const effacer = () => {
      if (maLigne) void transport.appliquerDirect([["RemoveRecord", "PresencesClasseurs", maLigne], prevenir()]).catch(() => undefined);
      maLigne = 0;
    };

    const lire = async (): Promise<PresenceClasseur[]> => {
      try {
        const toutes = (await transport.lireDepuis("PresencesClasseurs", "Classeur", id, 0)).map(versPresenceClasseur);
        if (!parti) setPresents(presentsSur(toutes, id, poste, secondes()));
        return toutes;
      } catch {
        return [];
      }
    };
    const ecrire = () => {
      window.clearTimeout(differee);
      if (!maLigne || parti) return;
      const attente = PRESENCE_MS - (Date.now() - derniere);
      if (attente > 0) {
        differee = window.setTimeout(ecrire, attente);
        return;
      }
      derniere = Date.now();
      ecrite = ou();
      void transport.appliquerDirect([["UpdateRecord", "PresencesClasseurs", maLigne, { Selection: ecrite, Moment: secondes() }], prevenir()]).catch(() => undefined);
    };

    s.a.surReception = (l) => {
      const auteur = nomAgent(trouverAgent(magasin.current.agents, l.auteur)) || l.auteur || "Un collègue";
      s.recevoir(l.gestes, auteur);
      setPresents((p) => p.map((x) => ({ ...x, vue: suivre(x.vue, l.gestes) })));
      const couleur = couleurCurseur(l.auteur);
      const neufs = touchees(l.gestes).slice(0, 60).map((x) => ({ ...x, couleur, cle: `${l.id}-${n++}` }));
      if (!neufs.length) return;
      setEclairs((e) => [...e, ...neufs]);
      const t = window.setTimeout(() => {
        minuteries.delete(t);
        setEclairs((e) => e.filter((x) => !neufs.includes(x)));
      }, ECLAIR_MS);
      minuteries.add(t);
    };
    s.a.surConflit = setConflit;

    const desabonner = magasin.current.surDirect((c) => {
      if (c.startsWith(`${canal}:`)) void lire();
    });
    const arretSession = s.abonner(() => {
      if (ou() !== ecrite) ecrire();
    });
    if (magasin.current.enTantQue || magasin.current.horsLigne) void lire();
    else
      void (async () => {
        const toutes = await lire();
        // Ménage : les postes éteints sans prévenir depuis plus d'un jour, et cet onglet avant son rechargement.
        const vieilles = toutes.filter((p) => secondes() - p.moment > 86400 || p.client === poste).map((p) => p.id);
        if (parti) return;
        try {
          ecrite = ou();
          const r = await transport.appliquerDirect([
            ["AddRecord", "PresencesClasseurs", null, { Classeur: id, Client: poste, Selection: ecrite, Moment: secondes() }],
            ...(vieilles.length ? [["BulkRemoveRecord", "PresencesClasseurs", vieilles]] : []),
            prevenir(),
          ]);
          maLigne = Number(r.retValues[0]) || 0;
          // Page quittée pendant l'écriture : on efface aussitôt.
          if (parti) effacer();
          else if (ou() !== ecrite) ecrire();
        } catch {
          /* sans présence, le travail à plusieurs fonctionne quand même */
        }
      })();
    const vie = window.setInterval(() => {
      derniere = 0;
      ecrire();
      void lire();
    }, VIE_MS);
    const secours = window.setInterval(() => {
      if (document.visibilityState === "visible" && !magasin.current.enDirect) void lire();
    }, SECOURS_MS);
    const partir = () => {
      parti = true;
      effacer();
    };
    window.addEventListener("pagehide", partir);
    return () => {
      partir();
      window.removeEventListener("pagehide", partir);
      window.clearInterval(vie);
      window.clearInterval(secours);
      window.clearTimeout(differee);
      minuteries.forEach((t) => window.clearTimeout(t));
      desabonner();
      arretSession();
      s.a.surReception = undefined;
      s.a.surConflit = undefined;
    };
  }, [id, s]);

  return { presents, eclairs, conflit, oublierConflit: () => setConflit(null) };
}

/** Les présences de tous les classeurs, pour la liste. */
export function usePresencesClasseurs(actif: boolean): PresenceClasseur[] {
  const { surDirect } = useMagasin();
  const [toutes, setToutes] = useState<PresenceClasseur[]>([]);
  useEffect(() => {
    if (!actif) return;
    let vivant = true;
    const lire = () => void transport.lireTable("PresencesClasseurs").then((l) => vivant && setToutes(l.map(versPresenceClasseur)), () => undefined);
    lire();
    const desabonner = surDirect((c) => c.startsWith("Classeurs:") && lire());
    const t = window.setInterval(lire, 20_000);
    return () => {
      vivant = false;
      desabonner();
      window.clearInterval(t);
    };
  }, [surDirect, actif]);
  return toutes;
}
