import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { env } from "node:process";
import { localThreeVendorAssets } from "./scripts/vite-local-three-vendor.ts";
import { localTextFontAssets } from "./scripts/vite-local-text-fonts.ts";
import { staticGuide } from "./scripts/vite-guide.mjs";

const host = env.TAURI_DEV_HOST;

// https://vite.dev/config/
export default defineConfig(async ({ mode }) => ({
  cacheDir: mode === "e2e"
    ? env.XRIFT_E2E_CACHE_DIR ?? `node_modules/.vite-e2e-${env.XRIFT_E2E_PORT ?? "1420"}`
    : undefined,
  plugins: [
    // Compiler templates are strings, including when imported inside a Worker.
    // React Refresh assumes window exists and must never wrap these raw modules.
    react({ exclude: [/\/node_modules\//, /[?&]raw(?:&|$)/] }),
    tailwindcss(), localThreeVendorAssets(), localTextFontAssets(), staticGuide(),
  ],
  // three-icosa publishes a valid ESM `module` entry but no Node-style `main`.
  // Serving that module directly avoids a missing optimized dependency when
  // the lazily loaded Visual Editor first enables Open Brush rendering.
  optimizeDeps: {
    // The Visual Editor and Play compiler are loaded lazily. Include both in
    // the initial pass so first Play never triggers a dependency re-optimization
    // and full page reload in the middle of Script preparation.
    include: [
      "@xrift/world-components",
      // The encoder is only imported by a Worker. Discovering it on the
      // first encode otherwise re-optimizes dependencies and reloads the
      // page while the caller is waiting for the result.
      "ktx2-encoder",
      // Same for the lightmap writer: only the light bake Worker imports it,
      // and a reload in the middle of the first bake would throw the bake away.
      "three/examples/jsm/exporters/EXRExporter.js",
      // Built-shell fixtures import loader subpaths before the lazy Editor loads.
      // Prebundle them so the first browser test keeps a stable module graph.
      ...(mode === "e2e" ? [
        "three/addons/loaders/GLTFLoader.js",
        "three/addons/loaders/DRACOLoader.js",
        "three/addons/loaders/KTX2Loader.js",
        "three/examples/jsm/loaders/RGBELoader.js",
        "three/examples/jsm/objects/Reflector.js",
      ] : []),
      "monaco-editor/esm/vs/language/typescript/lib/typescriptServices.js",
    ],
    exclude: ["three-icosa"],
  },

  // Vite options tailored for Tauri development and only applied in `tauri dev` or `tauri build`
  //
  // 1. prevent Vite from obscuring rust errors
  clearScreen: false,
  // UIKit's R3F adapters register vanilla classes by constructor.name.
  // Renaming several classes to the same short name makes Containers resolve
  // to Text/Textarea and crashes the Canvas during mounting and cleanup.
  build: { rolldownOptions: { output: { keepNames: true } } },
  // Editor and workspace runtime must use the same provider contexts/classes,
  // including when pnpm resolves an optional UIKit peer from another location.
  resolve: { dedupe: ["react", "react-dom", "three", "@react-three/fiber", "@react-three/drei", "@react-three/rapier", "@react-three/xr", "@react-three/uikit", "@pmndrs/uikit", "@xrift/world-components"] },
  // 2. tauri expects a fixed port, fail if that port is not available
  server: {
    port: 1420,
    strictPort: true,
    host: host || false,
    hmr: mode === "e2e" ? false : host
      ? {
          protocol: "ws",
          host,
          port: 1421,
        }
      : undefined,
    watch: {
      // 3. tell Vite to ignore watching `src-tauri`
      ignored: ["**/src-tauri/**"],
    },
  },
}));
