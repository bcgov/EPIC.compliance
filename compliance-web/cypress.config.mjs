import { defineConfig } from "cypress";
import { defineConfig as defineViteConfig } from "vite";

import react from "@vitejs/plugin-react-swc";
import { TanStackRouterVite } from "@tanstack/router-plugin/vite";
import istanbul from "vite-plugin-istanbul";
import tsconfigPaths from "vite-tsconfig-paths";
import codeCoverageTask from "@cypress/code-coverage/task.js";

import path from "node:path";
import { fileURLToPath } from "node:url";

const dirname = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  component: {
    setupNodeEvents(on, config) {
      return codeCoverageTask(on, config);
    },
    devServer: {
      framework: "react",
      bundler: "vite",
      viteConfig: defineViteConfig({
        plugins: [
          TanStackRouterVite(),
          react(),
          tsconfigPaths(),
          istanbul({ cypress: true, requireEnv: false }),
        ],
        resolve: {
          alias: {
            "@": path.resolve(dirname, "src"),
          },
        },
        // Pre-bundle deps that specs only import late in the run. Otherwise Vite finds them
        // mid-run, re-optimizes and reloads, and the support file import in flight fails.
        optimizeDeps: {
          include: [
            "react-dom/client",
            "@tanstack/query-core",
            "@tanstack/react-query-devtools",
            "@epic/centre-analytics",
          ],
        },
      }),
    },
  },
});
