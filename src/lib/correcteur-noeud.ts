/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §CORRECTEUR-ESSAIS — Le travailleur du correcteur, lancé hors navigateur pour les essais.
 *
 * Les tests (Vitest, sous Node) ne savent pas créer de travailleur. Ce petit montage lui prête
 * ce qu'un navigateur lui donnerait (location, importScripts, XMLHttpRequest, postMessage) en
 * lisant les fichiers du dossier public/correcteur. Le code essayé est exactement celui publié.
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const RACINE = fileURLToPath(new URL("../../public/", import.meta.url));
const ADRESSE = "http://banc/correcteur/travailleur.js";

function chemin(url: string): string {
  return RACINE + new URL(url, ADRESSE).pathname.replace(/^\//, "");
}

export interface TravailleurEssai {
  verifier(texte: string, mots?: string[]): Record<string, unknown>[];
}

export function travailleurEssai(): TravailleurEssai {
  const recus: Record<string, unknown>[] = [];
  class Requete {
    responseText = "";
    private url = "";
    open(_m: string, url: string) {
      this.url = url;
    }
    overrideMimeType() {}
    send() {
      this.responseText = readFileSync(chemin(this.url), "utf8");
    }
  }
  const contexte = vm.createContext({
    console: { log() {}, error: console.error, warn() {} },
    URL,
    XMLHttpRequest: Requete,
    postMessage: (m: Record<string, unknown>) => recus.push(m),
  });
  const global = vm.runInContext("this", contexte) as Record<string, unknown>;
  global.self = global;
  global.location = { href: ADRESSE, protocol: "http:", host: "banc" };
  global.importScripts = (...urls: string[]) => {
    for (const u of urls) vm.runInContext(readFileSync(chemin(u), "utf8"), contexte, { filename: u });
  };
  vm.runInContext(readFileSync(chemin(ADRESSE), "utf8"), contexte, { filename: "travailleur.js" });
  const surMessage = global.onmessage as (e: { data: unknown }) => void;
  let n = 0;
  return {
    verifier(texte, mots = []) {
      recus.length = 0;
      surMessage({ data: { type: "verifier", id: ++n, texte, mots } });
      const r = recus[0];
      if (!r || r.type !== "resultat") throw new Error(String(r?.message ?? "pas de réponse"));
      return r.remarques as Record<string, unknown>[];
    },
  };
}
