/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §CONSTRUCTION — La configuration de Vite (construction du widget) et de Vitest (tests).
 *
 * Trois choses y vivent, qu'il faut connaître avant d'y toucher :
 *   - deux petits greffons réservés au développement, qui imitent l'API de Grist pour le banc
 *     d'essai (pièces jointes, téléchargement du document) : §BANC-PIECES-JOINTES ;
 *   - le lanceur, qui réécrit index.html pour toujours charger la dernière version publiée, même
 *     depuis une page gardée en cache par Safari ou l'application installée : §CONSTRUCTION-LANCEUR ;
 *   - la version, le commit et la date de construction, injectés dans le code (page Diagnostic).
 */
import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
import { readFileSync } from "node:fs";

const pkg = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8"));
const commit = (process.env.GITHUB_SHA ?? "local").slice(0, 7);
const dateConstruction = new Date().toISOString();
const dossierGrist = fileURLToPath(new URL("./vendor/grist-plugin-api/app/plugin/", import.meta.url));

/**
 * §CONSTRUCTION-OCR — Version 0.20.1 : la reconnaissance de texte (Tesseract.js) servie par l'outil
 * lui-même, sans aucun appel extérieur. Ses fichiers (le travailleur, le moteur WebAssembly, les
 * données du français) sont copiés depuis node_modules dans le dossier « ocr/ » de la publication,
 * et servis tels quels en développement : rien à ranger à la main dans le dépôt.
 */
const FICHIERS_OCR: Record<string, string> = {
  "ocr/worker.min.js": "node_modules/tesseract.js/dist/worker.min.js",
  "ocr/core/tesseract-core-lstm.wasm.js": "node_modules/tesseract.js-core/tesseract-core-lstm.wasm.js",
  "ocr/core/tesseract-core-simd-lstm.wasm.js": "node_modules/tesseract.js-core/tesseract-core-simd-lstm.wasm.js",
  "ocr/core/tesseract-core-relaxedsimd-lstm.wasm.js": "node_modules/tesseract.js-core/tesseract-core-relaxedsimd-lstm.wasm.js",
  "ocr/lang/fra.traineddata.gz": "node_modules/@tesseract.js-data/fra/4.0.0_best_int/fra.traineddata.gz",
  "ocr/LICENCE-TESSERACT.txt": "node_modules/tesseract.js-core/LICENSE",
  "licences/LICENCE-HYPERFORMULA.txt": "node_modules/hyperformula/LICENSE.txt",
};

/**
 * §CONSTRUCTION-POSTE — « vite build --mode poste » (npm run build:poste) construit l'interface du logiciel
 * pour Windows (poste/pilotage) : __POSTE__ vaut true, le résultat va dans poste/pilotage/dist, et le
 * lanceur est retiré (le logiciel embarque sa propre version de l'interface, il n'en cherche pas d'autre).
 */
export default defineConfig(({ mode }) => {
  const poste = mode === "poste";
  return {
    // Chemins relatifs : le widget fonctionne quelle que soit l'adresse de publication.
    base: "./",
    plugins: [
      react(),
      {
        name: "fichiers-ocr",
        configureServer(server) {
          server.middlewares.use((req, res, next) => {
            const chemin = (req.url ?? "").split("?")[0].replace(/^\//, "");
            const source = FICHIERS_OCR[chemin];
            if (!source) return next();
            res.setHeader("Content-Type", chemin.endsWith(".js") ? "text/javascript" : "application/octet-stream");
            res.end(readFileSync(new URL(`./${source}`, import.meta.url)));
          });
        },
        generateBundle() {
          for (const [nom, source] of Object.entries(FICHIERS_OCR)) {
            this.emitFile({ type: "asset", fileName: nom, source: readFileSync(new URL(`./${source}`, import.meta.url)) });
          }
        },
      },
      {
        // §BANC-PIECES-JOINTES — Les pièces jointes et le téléchargement simulés du banc d'essai.
        // Développement seulement : imite l'API des pièces jointes de Grist
        // (POST /attachments avec un champ « upload », GET /attachments/:id/download), en mémoire.
        name: "banc-pieces-jointes",
        apply: "serve",
        configureServer(server) {
          const fichiers = new Map<number, { nom: string; type: string; octets: Buffer }>([
            [1, { nom: "Note au DASEN 2026.pdf", type: "application/pdf", octets: Buffer.from("%PDF-1.4\n% Banc d'essai : document fictif\n%%EOF\n") }],
          ]);
          // Lot 13 : téléchargement du document (.grist, .xlsx).
          server.middlewares.use("/banc-api/docs/banc/download", (req, res) => {
            // Comme sur Grist : lien ouvert dans un nouvel onglet, avec la session de l'agent (simulée ici).
            const url = new URL(req.url ?? "/", "http://banc");
            const xlsx = url.pathname === "/xlsx";
            res.setHeader("Content-Disposition", `attachment; filename="Banc d'essai.${xlsx ? "xlsx" : "grist"}"`);
            res.setHeader("Content-Type", xlsx ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" : "application/x-sqlite3");
            return res.end(Buffer.from(xlsx ? "PK banc d'essai : classeur fictif" : "SQLite format 3\u0000 banc d'essai : document fictif"));
          });
          server.middlewares.use("/banc-api/docs/banc/attachments", (req, res) => {
            const url = new URL(req.url ?? "/", "http://banc");
            if (url.searchParams.get("auth") !== "jeton-banc") {
              res.statusCode = 401;
              return res.end("auth manquant");
            }
            res.setHeader("Access-Control-Allow-Origin", "*");
            const telechargement = /^\/(\d+)\/download$/.exec(url.pathname);
            if (req.method === "GET" && telechargement) {
              const f = fichiers.get(Number(telechargement[1]));
              if (!f) {
                res.statusCode = 404;
                return res.end();
              }
              res.setHeader("Content-Type", f.type);
              res.setHeader("Content-Disposition", `attachment; filename="${encodeURIComponent(f.nom)}"`);
              return res.end(f.octets);
            }
            if (req.method === "GET" && url.pathname === "/") {
              res.setHeader("Content-Type", "application/json");
              return res.end(JSON.stringify({ records: [...fichiers.keys()].map((id) => ({ id })) }));
            }
            if (req.method === "POST" && url.pathname === "/") {
              const morceaux: Buffer[] = [];
              req.on("data", (c: Buffer) => morceaux.push(c));
              req.on("end", () => {
                const corps = Buffer.concat(morceaux);
                const frontiere = /boundary=(.+)$/.exec(req.headers["content-type"] ?? "")?.[1];
                const texte = corps.toString("latin1");
                const nom = /filename="([^"]*)"/.exec(texte)?.[1] ?? "fichier";
                const type = /Content-Type: ([^\r\n]+)/.exec(texte.slice(texte.indexOf("filename=")))?.[1] ?? "application/octet-stream";
                const debut = texte.indexOf("\r\n\r\n", texte.indexOf("filename=")) + 4;
                const fin = frontiere ? texte.lastIndexOf(`\r\n--${frontiere}`) : corps.length;
                const id = Math.max(0, ...fichiers.keys()) + 1;
                fichiers.set(id, { nom: Buffer.from(nom, "latin1").toString("utf8"), type, octets: corps.subarray(debut, fin) });
                res.setHeader("Content-Type", "application/json");
                res.end(JSON.stringify([id]));
              });
              return;
            }
            res.statusCode = 405;
            res.end();
          });
        },
      },
      {
        // Dans le logiciel, sans lanceur : on garde seulement le thème mémorisé, appliqué avant tout affichage.
        name: "theme-du-poste",
        apply: () => poste,
        transformIndexHtml: (html: string) =>
          html.replace(
            "</head>",
            `<style>html[data-fr-theme=dark]{background:#161616;color-scheme:dark}</style>
<script>try{var t=localStorage.getItem("dpm-theme");if(t==="sombre"||(t==="systeme"&&matchMedia("(prefers-color-scheme: dark)").matches))document.documentElement.setAttribute("data-fr-theme","dark")}catch(x){}</script>
  </head>`,
          ),
      },
      {
        // §CONSTRUCTION-LANCEUR — Le lanceur, qui charge toujours la dernière version publiée.
        // index.html ne charge plus directement le code. Il lit d'abord version.json (jamais en
        // cache) puis charge les fichiers de la version en ligne. Ainsi, même si un navigateur (Safari,
        // app installée sur iOS) garde une ancienne page index.html en cache, il obtient la dernière version.
        // Les fichiers de code ont un nom qui change à chaque version : ils ne posent pas de problème de cache.
        name: "lanceur-et-version",
        enforce: "post",
        apply: () => !poste,
        generateBundle(_options, bundle) {
          const page = bundle["index.html"];
          if (!page || page.type !== "asset") throw new Error("index.html introuvable : lanceur impossible");
          let html = String(page.source);
          const js = /<script type="module"[^>]*src="([^"]+)"[^>]*><\/script>\s*/.exec(html);
          if (!js) throw new Error("Script d'entrée introuvable dans index.html");
          const css: string[] = [];
          html = html.replace(js[0], "").replace(/<link rel="stylesheet"[^>]*href="([^"]+)"[^>]*>\s*/g, (_t, href: string) => {
            css.push(href);
            return "";
          });
          const entree = { js: js[1], css };
          const lanceur = `<style>html[data-fr-theme=dark]{background:#161616;color-scheme:dark}</style>
  <script>
  (function () {
    // Thème mémorisé sur cet appareil : appliqué avant tout affichage (pas d'éclair blanc).
    try {
      var t = localStorage.getItem("dpm-theme");
      if (t === "sombre" || (t === "systeme" && matchMedia("(prefers-color-scheme: dark)").matches)) document.documentElement.setAttribute("data-fr-theme", "dark");
    } catch (x) {}
    var secours = ${JSON.stringify(entree)};
    var parti = false;
    function charger(e) {
      if (parti) return;
      parti = true;
      var script = function (src) {
        var s = document.createElement("script");
        s.type = "module";
        s.src = src || e.js;
        // Fichier introuvable (publication en cours…) : on charge la version de cette page.
        s.onerror = function () { if (s.src.indexOf(secours.js.slice(1)) < 0) script(secours.js); };
        document.head.appendChild(s);
      };
      var reste = e.css.length;
      if (!reste) return script();
      e.css.forEach(function (href) {
        var l = document.createElement("link");
        l.rel = "stylesheet";
        l.href = href;
        l.onload = l.onerror = function () { if (--reste === 0) script(); };
        document.head.appendChild(l);
      });
    }
    setTimeout(function () { charger(secours); }, 4000);
    fetch("./version.json?t=" + Date.now(), { cache: "no-store" })
      .then(function (r) { return r.json(); })
      .then(function (v) { charger(v && v.entree && v.entree.js ? v.entree : secours); })
      .catch(function () { charger(secours); });
  })();
  </script>
  `;
          page.source = html.replace("</head>", lanceur + "  </head>");
          this.emitFile({
            type: "asset",
            fileName: "version.json",
            source: JSON.stringify({ version: pkg.version, commit, date: dateConstruction, entree }),
          });
        },
      },
    ],
    resolve: {
      // Le code de l'API Grist (copié depuis grist-core) importe ses modules sous la forme « app/plugin/... ».
      alias: [{ find: /^app\/plugin\//, replacement: dossierGrist }],
    },
    define: {
      __VERSION__: JSON.stringify(pkg.version),
      __COMMIT__: JSON.stringify(commit),
      __DATE_CONSTRUCTION__: JSON.stringify(dateConstruction),
      __POSTE__: JSON.stringify(poste),
    },
    build: {
      // Aucune ressource n'est intégrée en base64 : polices et icônes restent des fichiers
      // servis par la même adresse que le widget (aucun appel extérieur).
      assetsInlineLimit: 0,
      chunkSizeWarningLimit: 1500,
      ...(poste ? { outDir: "poste/pilotage/dist", emptyOutDir: true } : {}),
    },
    test: {
      include: ["src/**/*.test.ts"],
    },
  };
});
