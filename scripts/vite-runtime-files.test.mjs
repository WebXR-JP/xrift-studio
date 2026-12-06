import test, { after } from "node:test";
import assert from "node:assert/strict";
import { createServer, loadConfigFromFile } from "vite";

// The Visual Editor fetches the Draco / KTX2 decoders and the Text fonts from
// its own origin while it runs. They are not in public/: Vite plugins serve
// them from the pinned dependencies and emit them into the build, so a build
// whose config leaves the plugins out ships an editor that answers 404 at the
// first Draco-compressed Model. Both builds that ship the editor are checked:
// the desktop app and the browser editor deployed to GitHub Pages.
const BUILDS = [
  { name: "desktop app", configFile: "vite.config.ts" },
  { name: "browser editor on GitHub Pages", configFile: "vite.preview.config.ts" },
];
const RUNTIME_FILE_PLUGINS = ["xrift-local-three-vendor-assets", "xrift-local-text-font-assets"];

const server = await createServer({ configFile: false, cacheDir: "node_modules/.vite-runtime-files-tests",
  optimizeDeps: { noDiscovery: true }, server: { middlewareMode: true, watch: null, hmr: false, ws: false } });
after(() => server.close());
const { VENDOR_BUNDLES } = await server.ssrLoadModule("/src/lib/visual-editor/vendor-assets.ts");
const { TEXT_FONT_CATALOG, TEXT_FONT_DIRECTORY, textFontFileName } =
  await server.ssrLoadModule("/packages/xrift-studio-runtime/src/text-font-catalog.ts");

// Paths the editor requests, relative to its base URL, read from the same
// tables the loaders use.
const runtimeFiles = [
  ...Object.values(VENDOR_BUNDLES).flatMap(bundle =>
    bundle.files.map(file => `${bundle.localDirectory}/${file}`)),
  ...TEXT_FONT_CATALOG.flatMap(font =>
    font.weights.map(weight => `${TEXT_FONT_DIRECTORY}/${textFontFileName(font, weight)}`)),
];

async function emittedRuntimeFiles(configFile) {
  const loaded = await loadConfigFromFile({ command: "build", mode: "production" }, configFile, undefined, "silent");
  const emitted = new Map();
  const context = { emitFile: file => { emitted.set(file.fileName, file.source); return file.fileName; } };
  for (const plugin of loaded.config.plugins.flat(Infinity)) {
    if (!RUNTIME_FILE_PLUGINS.includes(plugin?.name)) continue;
    const hook = plugin.generateBundle;
    await (typeof hook === "function" ? hook : hook.handler).call(context);
  }
  return emitted;
}

test("the runtime file list covers both decoders and the bundled fonts", () => {
  for (const expected of [
    "visual-editor/vendor/three-draco/draco_wasm_wrapper.js",
    "visual-editor/vendor/three-draco/draco_decoder.wasm",
    "visual-editor/vendor/three-basis/basis_transcoder.wasm",
    "xrift-studio/vendor/text-fonts/noto-sans-jp-japanese-400-normal.woff",
  ]) assert.ok(runtimeFiles.includes(expected), `${expected} is missing from the runtime file list`);
});

for (const { name, configFile } of BUILDS) {
  test(`the ${name} build emits every decoder and font the Visual Editor fetches`, async () => {
    const emitted = await emittedRuntimeFiles(configFile);
    assert.deepEqual(runtimeFiles.filter(file => !emitted.has(file)), [],
      `${configFile} does not emit these files, so the editor it builds gets 404 for them`);
    for (const file of runtimeFiles) {
      assert.ok(emitted.get(file).byteLength > 0, `${configFile} emits ${file} empty`);
    }
  });
}
