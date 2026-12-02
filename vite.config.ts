import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
import { readFileSync } from "node:fs";

const pkg = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8"));
const dossierGrist = fileURLToPath(new URL("./vendor/grist-plugin-api/app/plugin/", import.meta.url));

export default defineConfig({
  // Chemins relatifs : le widget fonctionne quelle que soit l'adresse de publication.
  base: "./",
  plugins: [react()],
  resolve: {
    // Le code de l'API Grist (copié depuis grist-core) importe ses modules sous la forme « app/plugin/... ».
    alias: [{ find: /^app\/plugin\//, replacement: dossierGrist }],
  },
  define: {
    __VERSION__: JSON.stringify(pkg.version),
    __COMMIT__: JSON.stringify((process.env.GITHUB_SHA ?? "local").slice(0, 7)),
    __DATE_CONSTRUCTION__: JSON.stringify(new Date().toISOString()),
  },
  build: {
    // Aucune ressource n'est intégrée en base64 : polices et icônes restent des fichiers
    // servis par la même adresse que le widget (aucun appel extérieur).
    assetsInlineLimit: 0,
    chunkSizeWarningLimit: 1500,
  },
  test: {
    include: ["src/**/*.test.ts"],
  },
});
