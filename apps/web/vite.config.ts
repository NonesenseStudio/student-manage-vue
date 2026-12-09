import vue from "@vitejs/plugin-vue";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath, URL } from "node:url";
import { defineConfig } from "vite";

const iconIndex = createRequire(import.meta.url).resolve(
  "@vicons/ionicons5/es/index.js",
);
const iconNames = [
  ...readFileSync(iconIndex, "utf8").matchAll(/export \{ default as (\w+) \}/g),
].map((match) => match[1]!);
const iconGroups = [...new Set(iconNames.map((name) => name[0]!))];
const knownIconNames = new Set(iconNames);
let isDev = false;

// https://vite.dev/config/
export default defineConfig({
  devtools: {
    // Remove this `apply` property to enable devtools for build as well
    apply: "serve",
  },
  plugins: [
    vue(),
    {
      name: "ionicons-groups",
      configResolved(config) {
        isDev = config.command === "serve";
      },
      resolveId(id) {
        if (id.startsWith("virtual:ionicons-")) return `\0${id}`;
      },
      load(id) {
        const icon = id.match(/^\0virtual:ionicons-component-(\w+)$/)?.[1];
        if (isDev && icon && knownIconNames.has(icon)) {
          return readFileSync(join(dirname(iconIndex), `${icon}.js`), "utf8");
        }
        if (id === "\0virtual:ionicons-registry") {
          return `export const names = ${JSON.stringify(iconNames)};\nexport const groups = {${iconGroups.map((group) => `${JSON.stringify(group)}: () => import('virtual:ionicons-${group}')`).join(",")}};`;
        }
        const group = id.match(/^\0virtual:ionicons-([A-Z])$/)?.[1];
        if (group) {
          return iconNames
            .filter((name) => name.startsWith(group))
            .map(
              (name) =>
                `export { default as ${name} } from '${isDev ? `virtual:ionicons-component-${name}` : `@vicons/ionicons5/es/${name}`}';`,
            )
            .join("\n");
        }
      },
    },
  ],
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  // Virtual icon groups are discovered on demand. Avoid repeatedly re-optimizing
  // newly discovered deep imports and reloading the page during development.
  optimizeDeps: {
    exclude: ["@vicons/ionicons5"],
  },
  server: {
    proxy: {
      "/api": "http://127.0.0.1:8787",
    },
  },
});
