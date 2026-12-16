import type { VisualProjectKind } from "../project-document";

/** Build configuration for the compiler-owned copy of the official template. */
export function generatePublicationViteConfig(kind: VisualProjectKind): string {
  const component = kind === "world" ? "World" : "Item";
  // @originjs/vite-plugin-federation names the chunk for `./World` this way.
  const exposeChunkName = `__federation_expose_${component}`;
  return `import react from '@vitejs/plugin-react'
import path from 'node:path'
import { createRequire } from 'node:module'
import { build, defineConfig } from 'vite'
import dts from 'vite-plugin-dts'
import federation from '@originjs/vite-plugin-federation'
import { xriftDev } from '@xrift/sdk/vite'

// XRift serves each publication from a single directory. Scoped packages and
// package subpaths otherwise become directories in federation chunk names.
// Studio ships fallback packages too: the SDK reserves __federation_shared_*
// for host-only packages and excludes those names even without custom ignores.
const flatChunkFileName = (chunk: { name: string }) =>
  chunk.name.replace(/^__federation_shared_/, 'xrift-studio-shared-').replace(/[\\\\/]/g, '_') + '-[hash].js'

// vite preview serves the template's standalone page. Build its development
// environment on demand, outside the dist directory uploaded to XRift.
const previewMode = 'xrift-local-preview'
const previewDirectory = 'node_modules/.cache/xrift-local-preview'

export default defineConfig(({ command, mode, isPreview }) => ({
  // Modules and Vite's preload requests must stay under this publication URL.
  base: './',
  plugins: [
    react(),
    // Older templates only install this plugin when they provide dev:vr.
    mode === 'https' ? createRequire(import.meta.url)('@vitejs/plugin-basic-ssl')() : null,
    xriftDev(),
    mode !== previewMode && {
      name: 'xrift-world-runtime-exports',
      apply: 'build',
      enforce: 'pre',
      transform(source, id) {
        if (!id.endsWith('/@xrift/world-components/dist/index.js')) return
        // Federation bundles even unused exports in its shared fallback.
        // DevEnvironment and its local Item loader are only for the dev server.
        return source.replace(/^export [^\\n]* from ['"]\\.\\/components\\/DevEnvironment(?:\\/[^'"]*)?['"];?\\s*$/gm, '')
      },
    },
    {
      name: 'xrift-local-preview',
      async configurePreviewServer({ config }) {
        await build({ root: config.root, configFile: config.configFile, mode: previewMode })
      },
    },
    dts({ insertTypesEntry: true }),
    federation({
      name: 'xrift_studio_project',
      filename: 'remoteEntry.js',
      exposes: { './${component}': './src/index.tsx' },
      shared: {
        react: { requiredVersion: '*' },
        'react-dom': { requiredVersion: '*' },
        'react-dom/client': {},
        'react/jsx-runtime': {},
        three: { requiredVersion: '*' },
        'three/addons/loaders/GLTFLoader.js': {},
        'three/addons/loaders/DRACOLoader.js': {},
        'three/addons/loaders/KTX2Loader.js': {},
        '@react-three/fiber': { requiredVersion: '*' },
        '@react-three/rapier': { requiredVersion: '*' },
        '@react-three/drei': { requiredVersion: '*' },
        '@react-three/uikit': { requiredVersion: '*' },
        '@pmndrs/uikit': { requiredVersion: '*' },
        '@xrift/world-components': { requiredVersion: '*' },
      },
    }),
  ],
  build: {
    outDir: isPreview || mode === previewMode ? previewDirectory : 'dist',
    target: 'esnext',
    minify: false,
    cssCodeSplit: false,
    assetsDir: '',
    rollupOptions: {
      // The HTML entry starts DevEnvironment. XRift loads the federated module.
      // Federation finds the exposed chunk by the name ${exposeChunkName} and
      // writes its file name into remoteEntry.js. An unnamed entry for the same
      // module is named index instead, which leaves the import unresolved.
      input: command === 'build' && mode !== previewMode
        ? { ${exposeChunkName}: path.resolve(__dirname, 'src/index.tsx') }
        : path.resolve(__dirname, 'index.html'),
      output: {
        entryFileNames: flatChunkFileName,
        chunkFileNames: flatChunkFileName,
      },
    },
  },
  resolve: { alias: { '~': path.resolve(__dirname, './src') } },
  define: { global: 'globalThis' },
}))
`;
}
