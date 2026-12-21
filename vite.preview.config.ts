import { fileURLToPath, URL } from "node:url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { localThreeVendorAssets } from "./scripts/vite-local-three-vendor.ts";
import { localTextFontAssets } from "./scripts/vite-local-text-fonts.ts";
import { staticGuide } from "./scripts/vite-guide.mjs";

export default defineConfig({
  base: "./",
  plugins: [
    react(),
    tailwindcss(),
    // editor.html is the same Visual Editor as the desktop app and fetches the
    // Draco / KTX2 decoders and the Text fonts from its own origin. They are
    // not in public/, so without these plugins GitHub Pages answers 404 and
    // adding a Draco-compressed Model from the store fails.
    localThreeVendorAssets(),
    localTextFontAssets(),
    staticGuide({ publish: true }),
  ],
  // Editor and workspace runtime must use the same provider contexts/classes,
  // including when pnpm resolves an optional UIKit peer from another location.
  resolve: {
    dedupe: [
      "react",
      "react-dom",
      "three",
      "@react-three/fiber",
      "@react-three/drei",
      "@react-three/rapier",
      "@react-three/xr",
      "@react-three/uikit",
      "@pmndrs/uikit",
      "@xrift/world-components",
    ],
  },
  server: {
    port: 4173,
    strictPort: true,
  },
  build: {
    outDir: "preview-dist",
    emptyOutDir: true,
    // UIKit's R3F adapters register vanilla classes by constructor.name.
    // Renaming several classes to the same short name makes Containers resolve
    // to Text/Textarea and crashes the Canvas during mounting and cleanup.
    rolldownOptions: {
      input: {
        preview: fileURLToPath(new URL("./preview.html", import.meta.url)),
        editor: fileURLToPath(new URL("./editor.html", import.meta.url)),
        // The guide is emitted as static HTML by staticGuide, without the app bundle.
      },
      output: {
        keepNames: true,
      },
    },
  },
});
