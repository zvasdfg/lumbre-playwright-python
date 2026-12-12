import { cpSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { QUICK_COOKS } from "../data/quick-cooks.ts";
import { quickRecipePreparations } from "../data/quick-recipes.ts";

const root = dirname(fileURLToPath(import.meta.url));
const portal = resolve(root, "..");
const outDir = resolve(portal, "dist-static");

export default defineConfig({
  root,
  publicDir: false,
  appType: "mpa",
  plugins: [react(), {
    name: "recipe-card-index",
    resolveId(id) {
      if (id === "virtual:lumbre-recipe-index") return "\0virtual:lumbre-recipe-index";
    },
    load(id) {
      if (id !== "\0virtual:lumbre-recipe-index") return;
      // Only the time labels need a build-time index; the titles and descriptions
      // come from the same preparation catalog used by the two calculators.
      const times = Object.fromEntries(QUICK_COOKS.map(cook => [cook.recipeId, quickRecipePreparations[cook.recipeId].cookTime]));
      return `export default ${JSON.stringify(times)};`;
    },
    generateBundle(_options, bundle) {
      const chunks = Object.values(bundle).filter(item => item.type === "chunk");
      const initial = new Set<string>();
      const visit = (name: string) => {
        if (initial.has(name)) return;
        initial.add(name);
        const chunk = bundle[name];
        if (chunk?.type === "chunk") chunk.imports.forEach(visit);
      };
      chunks.filter(chunk => chunk.isEntry).forEach(chunk => visit(chunk.fileName));
      const detailsModule = /\/quick-recipes\.ts$/;
      for (const chunk of chunks) {
        if (initial.has(chunk.fileName) && Object.keys(chunk.modules).some(id => detailsModule.test(id))) {
          this.error("Full recipe preparations must remain outside initial JavaScript.");
        }
      }
      if (!chunks.some(chunk => !initial.has(chunk.fileName) && Object.keys(chunk.modules).some(id => detailsModule.test(id)))) {
        this.error("Missing deferred recipe preparations: recipe sheets must retain their content.");
      }
    },
  }, {
    name: "static-only-boundary",
    moduleParsed(info) {
      if (/\/server\/|\/app\/api\/.*\.(tsx?|jsx?)$|better-auth|drizzle|cloudflare|vinext|next\//.test(info.id)) {
        this.error(`Backend code is forbidden in the static artifact: ${info.id}`);
      }
    },
    closeBundle() {
      cpSync(resolve(root, "_headers"), resolve(outDir, "_headers"));
      // Explicit public asset allowlist: no OpenAPI documents or server artifacts.
      const archivedAssets = new Set([
        resolve(portal, "public/editorial/recipes"),
        resolve(portal, "public/editorial/ingredients"),
        resolve(portal, "public/editorial/ingredient-illustrations/color-r001"),
      ]);
      for (const directory of ["brand", "editorial"]) {
        cpSync(resolve(portal, "public", directory), resolve(outDir, directory), {
          recursive: true,
          filter: src => !archivedAssets.has(src),
        });
      }
    },
  }],
  build: { outDir, emptyOutDir: true, sourcemap: false },
  preview: { host: "127.0.0.1", port: 3001, strictPort: true },
});
