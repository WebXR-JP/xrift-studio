/**
 * Builds the shared World/Item runtime shell for browser publication.
 *
 * An XRift world is a Module Federation remote: the official template builds
 * `dist/remoteEntry.js` exposing `./World`, and XRift's player loads it with
 * react/three/@xrift/world-components supplied as shared singletons. A browser
 * cannot produce a federated bundle, which is why web upload needs a shell
 * built ahead of time.
 *
 * The shell is world-agnostic. Its `World` renders nothing but
 * `<XriftWorld manifest=... />`, so the scene lives entirely in
 * `xrift-runtime.json` and one shell can host any Studio scene — swap the JSON
 * and the assets, keep the same code.
 *
 *   node scripts/build-world-runtime-shell.mjs --out public/xrift-runtime-shell
 *
 * Requires network and npm. Release-time tooling, not part of `pnpm dev`.
 *
 * Verified against @xrift/cli's world template on 2026-09-22. Two things in
 * here are not obvious and were found by building it:
 *
 * 1. The manifest URL must derive from `import.meta.url`. The runtime resolves
 *    a relative manifest against `document.baseURI`, which inside XRift is the
 *    player page — so a relative or absolute path silently loads the wrong
 *    origin and the world renders empty.
 * 2. `vite-plugin-dts` is dropped. It fails to load under pnpm's strict
 *    resolution (`@rollup/pluginutils` has no `createFilter` export for it),
 *    and an uploaded world has no use for `.d.ts` files anyway.
 *
 * The template's `vite.config.ts` has handed `defineConfig` an object and,
 * since it reads the build mode, a function that returns one. Both forms are
 * patched; the second was built on 2026-11-26.
 *
 * Scripts (2026-12-07). The World and Item import `xrift-world-scripts`, which
 * the build leaves as `./xrift-world-scripts.js` beside them. The shell ships
 * an empty one; a browser upload replaces it with the world's own registry of
 * Script modules. A Script's library imports reach the libraries XRift's
 * player shares through `xrift-script-env-<name>.js`, one per library, each
 * re-exporting an exposed module whose `import * as namespace` the federation
 * plugin turns into `importShared(...)`. Exposing them is what makes Vite emit
 * each as its own chunk with its export intact.
 */

import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { directRelativeModuleImports } from "./world-runtime-shell-imports.mjs";
import { copyReadableVrm, withReadableVrmAlias } from "./world-runtime-shell-vendor.mjs";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const RUNTIME_PACKAGE_DIR = path.join(repoRoot, "packages", "xrift-studio-runtime");
/**
 * Keep in step with COMPILER_WORLD_COMPONENTS_PACKAGE_SPEC in
 * src/lib/visual-editor/compiler/runtime-packages.ts — `pnpm cli:test` fails when they drift
 * (scripts/check-world-components-alignment.mjs).
 */
const WORLD_COMPONENTS_SPEC = "@xrift/world-components@0.82.0";
const SHELL_ENTRY = "remoteEntry.js";
/** Imported by the World and Item; a browser upload replaces the empty one. */
const WORLD_SCRIPTS_FILE = "xrift-world-scripts.js";
const WORLD_SCRIPTS_SPECIFIER = "xrift-world-scripts";
const SCRIPT_SPECIFIERS_SOURCE = path.join(
  repoRoot,
  "src",
  "lib",
  "visual-editor",
  "scripting",
  "specifiers.ts",
);
const RUNTIME_CONTRACT_SOURCE = path.join(
  RUNTIME_PACKAGE_DIR,
  "src",
  "schema.ts",
);

/**
 * Scene data and per-world files never belong in the shell: the shell is the
 * fixed part, and shipping a sample thumbnail or manifest would overwrite the
 * real ones at upload time.
 */
const EXCLUDED_FROM_SHELL = new Set([
  "xrift-runtime.json",
  "thumbnail.png",
  "index.html",
  ".vite/manifest.json",
]);

/** The world-agnostic entry that replaces the template's sample world. */
const SHELL_WORLD_SOURCE = `import type { FC } from "react";
import { XriftWorld } from "xrift-studio-runtime/react-three-fiber";
import { scripts } from "${WORLD_SCRIPTS_SPECIFIER}";

export interface WorldProps {
  position?: [number, number, number];
  scale?: number;
}

// The runtime resolves a relative manifest against document.baseURI, which
// inside XRift is the player page, not this world's storage path. Deriving the
// URL from import.meta.url pins it to wherever this chunk was uploaded.
const MANIFEST_URL = new URL("./xrift-runtime.json", import.meta.url).href;

export const World: FC<WorldProps> = ({ position = [0, 0, 0], scale = 1 }) => (
  <group position={position} scale={scale}>
    <XriftWorld manifest={MANIFEST_URL} physics="inherit" scripts={scripts} />
  </group>
);
`;

/** Item uses the same authored Scene runtime without world-level settings. */
const SHELL_ITEM_SOURCE = `import type { FC } from "react";
import { XriftItem } from "xrift-studio-runtime/react-three-fiber";
import { scripts } from "${WORLD_SCRIPTS_SPECIFIER}";

const MANIFEST_URL = new URL("./xrift-runtime.json", import.meta.url).href;
export interface ItemProps {
  position?: [number, number, number];
  scale?: number;
}
export const Item: FC<ItemProps> = ({ position = [0, 0, 0], scale = 1 }) => (
  <group position={position} scale={scale}>
    <XriftItem manifest={MANIFEST_URL} scripts={scripts} />
  </group>
);
export default Item;
`;

/** Types the template's own `tsc` checks the entry's import against. */
const WORLD_SCRIPTS_DECLARATION = `declare module "${WORLD_SCRIPTS_SPECIFIER}" {
  export const scripts: import("xrift-studio-runtime/react-three-fiber").XriftRuntimeScriptModules;
}
`;

/** What the shell ships until a browser upload brings the world's Scripts. */
const EMPTY_WORLD_SCRIPTS_SOURCE = "export const scripts = {};\n";

/**
 * Marks the registry external so the build keeps `./xrift-world-scripts.js` as
 * a plain relative import, resolved beside the World chunk at the world root.
 * It only declares bindings, and saying so keeps Rollup's chunking as it was:
 * an external it must assume has side effects moves World out of its exposed
 * chunk, because the template's dev entry imports World too.
 */
const WORLD_SCRIPTS_PLUGIN_SOURCE = `{
      name: 'xrift-studio-world-scripts',
      enforce: 'pre',
      resolveId(id) {
        return id === '${WORLD_SCRIPTS_SPECIFIER}'
          ? { id: './${WORLD_SCRIPTS_FILE}', external: true, moduleSideEffects: false }
          : null;
      },
    },`;

/** Same rule as `scriptModuleFileStem` in src/lib/visual-editor/web-script-modules.ts. */
function scriptModuleFileStem(specifier) {
  return specifier.replace(/^@/, "").replace(/[^A-Za-z0-9]+/g, "-");
}

/**
 * One exposed module per library a Script may import, each exporting the
 * library as `namespace`. Seat and Interactable are Studio's wrappers, as in
 * Play and in a world the desktop app builds; `xrift:script` is the runtime's
 * Script API, the same module instance the World's own host uses.
 */
function scriptEnvironmentSource(specifier) {
  if (specifier === "xrift:script") {
    return 'import * as namespace from "xrift-studio-runtime/script";\nexport { namespace };\n';
  }
  if (specifier === "@xrift/world-components") {
    return [
      'import * as shared from "@xrift/world-components";',
      'import { XriftInteractable, XriftSeat } from "xrift-studio-runtime/script";',
      "",
      "export const namespace: Record<string, unknown> = {",
      "  ...shared,",
      "  Seat: XriftSeat,",
      "  Interactable: XriftInteractable,",
      "};",
      "",
    ].join("\n");
  }
  return `import * as namespace from ${JSON.stringify(specifier)};\nexport { namespace };\n`;
}

async function readScriptSpecifiers() {
  const source = await fs.readFile(SCRIPT_SPECIFIERS_SOURCE, "utf8");
  const list = source.match(/SCRIPT_MODULE_SPECIFIERS\s*=\s*\[([^\]]*)\]/)?.[1];
  const specifiers = [...(list ?? "").matchAll(/"([^"]+)"/g)].map((match) => match[1]);
  if (specifiers.length === 0) {
    throw new Error(`Script module specifiers could not be read from ${SCRIPT_SPECIFIERS_SOURCE}`);
  }
  return specifiers;
}

function parseArguments(argv) {
  const options = { out: path.join("public", "xrift-runtime-shell"), keepTemp: false, templateDir: null };
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    if (argument === "--out") options.out = argv[++index] ?? options.out;
    else if (argument === "--template-dir") {
      if (!argv[index + 1] || argv[index + 1].startsWith("--")) throw new Error("--template-dir requires a directory");
      options.templateDir = path.resolve(argv[++index]);
    }
    else if (argument === "--if-stale") options.ifStale = true;
    else if (argument === "--keep-temp") options.keepTemp = true;
    else if (argument === "--help" || argument === "-h") options.help = true;
    else throw new Error(`Unknown argument: ${argument}`);
  }
  return options;
}

function run(command, args, cwd) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd,
      stdio: "inherit",
      shell: process.platform === "win32",
    });
    child.on("error", reject);
    child.on("close", (code) =>
      code === 0
        ? resolve()
        : reject(new Error(`${command} ${args.join(" ")} exited with ${code}`)),
    );
  });
}

async function collectFiles(root, prefix = "") {
  const found = [];
  for (const entry of await fs.readdir(path.join(root, prefix), { withFileTypes: true })) {
    const relative = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) found.push(...(await collectFiles(root, relative)));
    else found.push(relative);
  }
  return found;
}

async function main() {
  const options = parseArguments(process.argv.slice(2));
  if (options.help) {
    process.stdout.write(
      "Usage: node scripts/build-world-runtime-shell.mjs [--if-stale] [--out <dir>] [--keep-temp] [--template-dir <official-template-checkout>]\n",
    );
    return 0;
  }

  const outputDir = path.resolve(repoRoot, options.out);
  const runtimeContract = await readRuntimeContractVersion();
  if (options.ifStale) {
    const manifest = await fs.readFile(path.join(outputDir, "shell-manifest.json"), "utf8")
      .catch(error => {
        if (error.code !== "ENOENT") throw error;
        return null;
      });
    if (manifest && JSON.parse(manifest).runtimeContract === runtimeContract) return 0;
  }
  const scriptSpecifiers = await readScriptSpecifiers();
  const cliVersion = await readBundledCliVersion();
  const npmrc = await fs.readFile(path.join(repoRoot, ".npmrc"), "utf8");
  const registry = npmrc.match(/^registry\s*=\s*(\S+)\s*$/m)?.[1];
  if (!registry) throw new Error("The repository .npmrc must configure the package registry");
  const studioPackage = JSON.parse(await fs.readFile(path.join(repoRoot, "package.json"), "utf8"));
  const tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), "xrift-shell-"));
  const projectName = "xrift-studio-runtime-shell";
  const projectDir = path.join(tempRoot, projectName);

  try {
    // Temporary projects must use the same screened registry as Studio.
    await fs.writeFile(path.join(tempRoot, ".npmrc"), npmrc, "utf8");
    process.stdout.write("1/6 XRift公式テンプレートを取得しています\n");
    if (options.templateDir) {
      // A checked-out official template also supports repeatable builds when
      // this environment cannot fetch GitHub's source archive directly.
      await fs.cp(options.templateDir, projectDir, {
        recursive: true,
        filter: (source) => ![".git", "node_modules", "dist"].includes(path.basename(source)),
      });
    } else {
      await run(
        "npx",
        ["--registry", registry, "--yes", `@xrift/cli@${cliVersion}`, "create", "world", projectName,
          "--template", "WebXR-JP/xrift-world-template", "--skip-install", "--no-interactive"],
        tempRoot,
      );
    }
    await fs.writeFile(path.join(projectDir, ".npmrc"), npmrc, "utf8");

    process.stdout.write("2/6 テンプレートをシェル用に置き換えています\n");
    await fs.writeFile(
      path.join(projectDir, "src", "World.tsx"),
      SHELL_WORLD_SOURCE,
      "utf8",
    );
    await fs.writeFile(path.join(projectDir, "src", "Item.tsx"), SHELL_ITEM_SOURCE, "utf8");
    await fs.writeFile(
      path.join(projectDir, "src", "xrift-world-scripts.d.ts"),
      WORLD_SCRIPTS_DECLARATION,
      "utf8",
    );
    await fs.mkdir(path.join(projectDir, "src", "xrift-script-modules"), { recursive: true });
    for (const specifier of scriptSpecifiers) {
      await fs.writeFile(
        path.join(projectDir, "src", "xrift-script-modules", `${scriptModuleFileStem(specifier)}.ts`),
        scriptEnvironmentSource(specifier),
        "utf8",
      );
    }
    // The template's Skybox and panorama would otherwise be built into every
    // published world.
    await fs.rm(path.join(projectDir, "src", "components"), {
      recursive: true,
      force: true,
    });
    await fs.rm(path.join(projectDir, "src", "constants.ts"), { force: true });
    await fs.rm(path.join(projectDir, "src", "dev.tsx"), { force: true });
    await fs.rm(path.join(projectDir, "public", "tokyo-station.jpg"), { force: true });
    await removeDtsPlugin(path.join(projectDir, "vite.config.ts"));
    // Use the same pinned upstream code as Classic publication. This changes
    // only known private bindings rejected by the SDK, retaining its license,
    // exports, shader, VRM loader and public constructor names.
    await run("node", ["scripts/prepare-readable-three-vrm.mjs", "--check"], repoRoot);
    await copyReadableVrm(repoRoot, projectDir);
    const viteConfigPath = path.join(projectDir, "vite.config.ts");
    let viteConfig = withReadableVrmAlias(await fs.readFile(viteConfigPath, "utf8"));
    if (!/exposes:\s*\{/.test(viteConfig)) throw new Error("Template Module Federation exports are missing");
    viteConfig = viteConfig.replace(/exposes:\s*\{/, () => [
      "exposes: {",
      "        './Item': './src/Item.tsx',",
      ...scriptSpecifiers.map((specifier) => {
        const stem = scriptModuleFileStem(specifier);
        return `        './XriftScriptModule_${stem}': './src/xrift-script-modules/${stem}.ts',`;
      }),
    ].join("\n"));
    if (!/\bplugins:\s*\[/.test(viteConfig)) throw new Error("Template Vite plugins are missing");
    viteConfig = viteConfig.replace(/\bplugins:\s*\[/, (match) => `${match}\n    ${WORLD_SCRIPTS_PLUGIN_SOURCE}`);
    if (!/\bbuild:\s*\{/.test(viteConfig)) throw new Error("Template Vite build configuration is missing");
    // A federated World runs inside the player's document. Vite's default
    // module preloads resolve against that host instead of this world's URL.
    // Native relative imports already load these chunks from the right origin.
    await fs.writeFile(viteConfigPath, viteConfig.replace(/\bbuild:\s*\{/, "$&\n    modulePreload: false,"), "utf8");

    process.stdout.write("3/6 xrift-studio-runtime をパックしています\n");
    await run("pnpm", ["runtime:build"], repoRoot);
    await run("npm", ["pack", "--pack-destination", tempRoot], RUNTIME_PACKAGE_DIR);
    const tarball = (await fs.readdir(tempRoot)).find((name) => name.endsWith(".tgz"));
    if (!tarball) throw new Error("xrift-studio-runtime のtarballを作成できませんでした");

    process.stdout.write("4/6 依存関係をインストールしています\n");
    // Constrain React before the first resolution; installing the old template
    // first can already fail with ERESOLVE.
    const sharedPackages = ["react", "react-dom", "three", "@react-three/fiber",
      "@react-three/drei", "@react-three/rapier", "@react-three/uikit", "@pmndrs/uikit", "hls.js"];
    const typePackages = ["@types/react", "@types/react-dom", "@types/three"];
    await run(
      "npm",
      [
        "--registry", registry,
        "install",
        "--no-audit",
        "--no-fund",
        "--save-exact",
        WORLD_COMPONENTS_SPEC,
        ...sharedPackages.map((name) => `${name}@${studioPackage.dependencies[name]}`),
        ...typePackages.map((name) => `${name}@${studioPackage.devDependencies[name]}`),
        path.join(tempRoot, tarball),
      ],
      projectDir,
    );

    process.stdout.write("5/6 シェルをビルドしています\n");
    await run("npm", ["run", "build", "--", "--manifest"], projectDir);

    process.stdout.write("6/6 シェル成果物を書き出しています\n");
    const distDir = path.join(projectDir, "dist");
    const viteManifestForScripts = JSON.parse(await fs.readFile(path.join(distDir, ".vite/manifest.json"), "utf8"));
    // Fixed names a browser upload can point at, whatever hash Vite gave the
    // exposed chunk behind each.
    const scriptModules = {};
    for (const specifier of scriptSpecifiers) {
      const stem = scriptModuleFileStem(specifier);
      const chunk = viteManifestForScripts[`src/xrift-script-modules/${stem}.ts`]?.file;
      if (!chunk || chunk.includes("/")) {
        throw new Error(`スクリプト用の ${specifier} がシェルのルートに出力されていません。`);
      }
      const environmentFile = `xrift-script-env-${stem}.js`;
      await fs.writeFile(
        path.join(distDir, environmentFile),
        `export { namespace } from ${JSON.stringify(`./${chunk}`)};\n`,
        "utf8",
      );
      scriptModules[specifier] = environmentFile;
    }
    await fs.writeFile(path.join(distDir, WORLD_SCRIPTS_FILE), EMPTY_WORLD_SCRIPTS_SOURCE, "utf8");
    const built = await collectFiles(distDir);
    // Only remoteEntry and its exposed modules run in the host. The template's
    // preview and federation fallbacks also produce standalone emulator rooms.
    // Keep decoder/worker assets, including JS emitted as assets rather than chunks.
    const viteManifest = JSON.parse(await fs.readFile(path.join(distDir, ".vite/manifest.json"), "utf8"));
    const chunks = new Set(Object.values(viteManifest).filter(entry =>
      entry.file.endsWith(".js") && (entry.isEntry || entry.isDynamicEntry || !entry.src)
    ).map(entry => entry.file));
    // Studio also loads the shell's standalone Rapier WASM for physics checks.
    const shellEntries = new Set([
      SHELL_ENTRY,
      viteManifest["src/index.tsx"].file,
      viteManifest["src/Item.tsx"].file,
      viteManifest["node_modules/@dimforge/rapier3d-compat/rapier.mjs"].file,
      WORLD_SCRIPTS_FILE,
      ...Object.values(scriptModules),
    ]);
    // Drop federation fallback packages that XRift's player supplies as
    // shared singletons. A few loader subpaths are imported directly by the
    // generated World chunk, so add those and their direct dependencies back.
    const { filterFiles, DEFAULT_IGNORE_PATTERNS } = await import("@xrift/sdk");
    const templateConfig = JSON.parse(
      await fs.readFile(path.join(projectDir, "xrift.json"), "utf8"),
    );
    const initialShellFiles = filterFiles(
      built.filter(
        (file) => !EXCLUDED_FROM_SHELL.has(file) && !file.endsWith(".map") &&
          (!chunks.has(file) || shellEntries.has(file)),
      ),
      [...DEFAULT_IGNORE_PATTERNS, ...(templateConfig.world?.ignore ?? [])],
    );
    const builtFiles = new Set(built);
    const selectedFiles = new Set(initialShellFiles);
    const queue = initialShellFiles.filter((file) => file.endsWith(".js"));
    const directDependencies = new Map();
    for (let index = 0; index < queue.length; index += 1) {
      const sourceFile = queue[index];
      const source = await fs.readFile(path.join(distDir, sourceFile), "utf8");
      const dependencies = directRelativeModuleImports(sourceFile, source);
      directDependencies.set(sourceFile, dependencies);
      for (const dependency of dependencies) {
        if (!builtFiles.has(dependency)) {
          throw new Error(`シェルの ${sourceFile} が参照する ${dependency} がビルド結果にありません。`);
        }
        if (selectedFiles.has(dependency)) continue;
        selectedFiles.add(dependency);
        if (dependency.endsWith(".js")) queue.push(dependency);
      }
    }
    const shellFiles = [...selectedFiles].sort();
    const dependencies = Object.fromEntries(
      shellFiles.filter((file) => file.endsWith(".js")).map((file) => {
        const imports = directDependencies.get(file);
        if (!imports) throw new Error(`シェルの ${file} の依存関係を解析できませんでした。`);
        return [file, imports];
      }),
    );
    if (!shellFiles.includes(SHELL_ENTRY)) {
      throw new Error(
        `ビルド結果に ${SHELL_ENTRY} がありません。テンプレートのfederation設定を確認してください。`,
      );
    }
    const entrySource = await fs.readFile(path.join(distDir, SHELL_ENTRY), "utf8");
    for (const module of ["./World", "./Item"]) {
      if (!entrySource.includes(JSON.stringify(module)) && !entrySource.includes(`'${module}'`)) {
        throw new Error(`ランタイムシェルに ${module} の公開口がありません。`);
      }
    }
    const reaches = (from, target, seen = new Set()) => {
      if (from === target) return true;
      if (seen.has(from)) return false;
      seen.add(from);
      return (directDependencies.get(from) ?? []).some((next) => reaches(next, target, seen));
    };
    for (const exposed of [viteManifest["src/index.tsx"].file, viteManifest["src/Item.tsx"].file]) {
      if (!reaches(exposed, WORLD_SCRIPTS_FILE)) {
        throw new Error(`${exposed} から ${WORLD_SCRIPTS_FILE} を読み込んでいません。スクリプトが動かないシェルになります。`);
      }
    }

    await fs.rm(outputDir, { recursive: true, force: true });
    await fs.mkdir(outputDir, { recursive: true });
    const digest = createHash("sha256");
    let totalBytes = 0;
    for (const file of shellFiles.sort()) {
      const bytes = await fs.readFile(path.join(distDir, file));
      const target = path.join(outputDir, file);
      await fs.mkdir(path.dirname(target), { recursive: true });
      await fs.writeFile(target, bytes);
      digest.update(file).update(bytes);
      totalBytes += bytes.byteLength;
    }

    // Content-derived so a changed shell is detectable and an identical
    // rebuild stays stable.
    const version = digest.digest("hex").slice(0, 12);
    await fs.writeFile(
      path.join(outputDir, "shell-manifest.json"),
      `${JSON.stringify(
        {
          version,
          runtimeContract,
          cliVersion,
          worldComponentsVersion: WORLD_COMPONENTS_SPEC.slice(WORLD_COMPONENTS_SPEC.lastIndexOf("@") + 1),
          entry: SHELL_ENTRY,
          modules: ["./World", "./Item"],
          worldScripts: WORLD_SCRIPTS_FILE,
          scriptModules,
          files: shellFiles.sort(),
          dependencies,
        },
        null,
        2,
      )}\n`,
      "utf8",
    );

    process.stdout.write(
      `\nランタイムシェルを書き出しました\n  出力: ${path.relative(repoRoot, outputDir)}\n  version: ${version}\n  ファイル数: ${shellFiles.length}\n  合計: ${(totalBytes / 1024 / 1024).toFixed(2)} MB\n`,
    );
    return 0;
  } finally {
    if (options.keepTemp) {
      process.stdout.write(`一時ディレクトリを残しました: ${tempRoot}\n`);
    } else {
      await fs.rm(tempRoot, { recursive: true, force: true });
    }
  }
}

async function readBundledCliVersion() {
  const source = await fs.readFile(path.join(repoRoot, "src-tauri/src/runtime_installation.rs"), "utf8");
  const version = source.match(/pub const XRIFT_CLI_VERSION:\s*&str\s*=\s*"(\d+\.\d+\.\d+)"/)?.[1];
  if (!version) throw new Error("The bundled XRift CLI version could not be read");
  return version;
}

async function readRuntimeContractVersion() {
  const source = await fs.readFile(RUNTIME_CONTRACT_SOURCE, "utf8");
  const match = source.match(
    /XRIFT_RUNTIME_CONTRACT_VERSION\s*=\s*[\r\n\s]*"([^"]+)"/,
  );
  if (!match?.[1]) {
    throw new Error(
      `Runtime contract version could not be read from ${RUNTIME_CONTRACT_SOURCE}`,
    );
  }
  return match[1];
}

/** See the note at the top of this file for why dts has to go. */
async function removeDtsPlugin(configPath) {
  const source = await fs.readFile(configPath, "utf8");
  const patched = source
    .replace(/^\s*import dts from 'vite-plugin-dts'\r?\n/m, "")
    .replace(/\s*dts\(\{[^}]*\}\),/, "");
  await fs.writeFile(configPath, patched, "utf8");
}

main().then(
  (code) => process.exit(code),
  (error) => {
    process.stderr.write(`${error?.message ?? error}\n`);
    process.exit(1);
  },
);
