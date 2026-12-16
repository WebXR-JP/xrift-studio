// Fails when the @xrift/world-components versions drift apart.
//
// Three places must name the same version, and each one reaches authors
// through a different door:
//
//   * package.json `dependencies` — what the editor and Play run against.
//   * COMPILER_WORLD_COMPONENTS_PACKAGE_SPEC
//     (src/lib/visual-editor/compiler/runtime-packages.ts) — what a published
//     world's staging installs over the official template and what a Classic
//     export records in the target package.json.
//   * WORLD_COMPONENTS_SPEC (scripts/build-world-runtime-shell.mjs) — what the
//     prebuilt web-upload shell bundles.
//
// When they disagree, a world that works in Play can fail its publish build or
// run against different Components after upload, and nothing surfaces that
// until an author hits it. The drift shipped once (package.json moved to
// 0.47.0 while both specs stayed at 0.43.0), so the invariant is enforced
// here instead of by comments alone.

import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const read = (relativePath) =>
  fs.readFileSync(path.join(repoRoot, relativePath), "utf8");

const packageVersion = JSON.parse(read("package.json")).dependencies?.[
  "@xrift/world-components"
];
if (!packageVersion || /[~^<>*x]/i.test(packageVersion)) {
  throw new Error(
    `package.json must pin @xrift/world-components to an exact version (found ${packageVersion ?? "nothing"})`,
  );
}

const specPattern = /@xrift\/world-components@([0-9][^"']*)/;

const compilerSpec = read(
  "src/lib/visual-editor/compiler/runtime-packages.ts",
).match(specPattern)?.[1];
const shellSpec = read("scripts/build-world-runtime-shell.mjs").match(
  specPattern,
)?.[1];
const catalogVersion = read("src/lib/visual-editor/component-registry.ts").match(
  /XRIFT_COMPONENT_API_VERSION\s*=\s*"([^"]+)"/,
)?.[1];

const mismatches = [
  [
    "src/lib/visual-editor/compiler/runtime-packages.ts COMPILER_WORLD_COMPONENTS_PACKAGE_SPEC",
    compilerSpec,
  ],
  ["scripts/build-world-runtime-shell.mjs WORLD_COMPONENTS_SPEC", shellSpec],
  ["src/lib/visual-editor/component-registry.ts XRIFT_COMPONENT_API_VERSION", catalogVersion],
].filter(([, version]) => version !== packageVersion);

if (mismatches.length > 0) {
  const lines = mismatches
    .map(([label, version]) => `  ${label} = ${version ?? "missing"}`)
    .join("\n");
  throw new Error(
    `@xrift/world-components versions drifted. package.json = ${packageVersion}\n${lines}\n` +
      "Published worlds must build and run against the same version Play uses. " +
      "Update the stale spec(s) to match package.json.",
  );
}

// The compiler and editor must resolve the same React pair. A caret range
// admits 19.3 even while the official template's R3F peers reject it.
const editorManifest = JSON.parse(read("package.json"));
const compilerPackages = read("src/lib/visual-editor/compiler/runtime-packages.ts");
const runtimeManifest = JSON.parse(read("packages/xrift-studio-runtime/package.json"));
for (const name of ["@react-three/uikit", "@pmndrs/uikit"]) {
  if (runtimeManifest.devDependencies[name] !== editorManifest.dependencies[name]) throw new Error(`${name} must match in Editor and runtime development`);
}
if (editorManifest.dependencies["@react-three/uikit"] !== editorManifest.dependencies["@pmndrs/uikit"]) throw new Error("UIKit React and core must share an exact version");
for (const name of ["react", "react-dom"]) {
  const version = editorManifest.dependencies[name];
  if (!/^19\.2\.\d+$/.test(version) || !compilerPackages.includes(`"${name}@${version}"`)) {
    throw new Error(`${name} must pin the same React 19.2 patch in editor and compiler`);
  }
}
if (editorManifest.dependencies.react !== editorManifest.dependencies["react-dom"] ||
    runtimeManifest.devDependencies.react !== editorManifest.dependencies.react ||
    runtimeManifest.devDependencies["@xrift/world-components"] !== packageVersion) {
  throw new Error("Editor and runtime dependency versions drifted");
}

// World Play mounts the parts DevEnvironment composes rather than a Studio
// rewrite of them, so Play walks, jumps, grabs and aims by the same numbers a
// world author gets from `npm run dev`. Those parts are reached by path because
// the package's entry point exports only `DevEnvironment` itself, which opens
// its own Canvas and cannot be nested in the Scene View. A package upgrade that
// moves or renames them must fail here rather than at runtime, where the
// symptom is a Play session with no player in it.
const PLAY_PLAYER_MODULES = [
  "components/DevEnvironment/constants",
  "components/DevEnvironment/utils",
  "components/DevEnvironment/components/PhysicsPlayer",
  "components/DevEnvironment/components/DevSeat/store",
  "components/DevEnvironment/components/DevTeleport/store",
  "components/DevEnvironment/components/Crosshair",
  "components/DevEnvironment/components/GrabSystem/index",
  "components/DevEnvironment/components/GrabSystem/constants",
  "components/DevEnvironment/components/GrabSystem/store",
];

const missingPlayModules = PLAY_PLAYER_MODULES.filter((relativePath) =>
  ["js", "d.ts"].some(
    (extension) =>
      !fs.existsSync(
        path.join(
          repoRoot,
          "node_modules/@xrift/world-components/dist",
          `${relativePath}.${extension}`,
        ),
      ),
  ),
);

if (missingPlayModules.length > 0) {
  throw new Error(
    "World Play's player parts are missing from @xrift/world-components " +
      `${packageVersion}:\n${missingPlayModules.map((name) => `  dist/${name}`).join("\n")}\n` +
      "src/components/visual-editor/WorldPlayPlayer.tsx imports these by path. " +
      "Update the imports to the new layout, or take the parts from the " +
      "package's public entry point if it now exports them.",
  );
}

// Being on disk is not being importable. From 0.75 the package declares an
// `exports` map that lists only its entry points, so a bundler and TypeScript
// both refuse `dist/...` even though the files are there. Studio reopens those
// paths with a pnpm patch that adds one `./dist/*` line to that map and changes
// no code. The patch is tied to the exact version, so resolve each part the way
// an importer does instead of trusting the file list above.
const requireFromEditor = createRequire(path.join(repoRoot, "package.json"));
const unreachablePlayModules = PLAY_PLAYER_MODULES.filter((relativePath) => {
  try {
    requireFromEditor.resolve(`@xrift/world-components/dist/${relativePath}`);
    return false;
  } catch {
    return true;
  }
});

if (unreachablePlayModules.length > 0) {
  throw new Error(
    "World Play's player parts are installed but cannot be imported from " +
      `@xrift/world-components ${packageVersion}:\n` +
      `${unreachablePlayModules.map((name) => `  dist/${name}`).join("\n")}\n` +
      "The package's `exports` map does not list `./dist/*`. Carry " +
      "`patches/@xrift__world-components@<version>.patch` over to this version " +
      "(`pnpm patch @xrift/world-components@<version>`, add the `./dist/*` entry, " +
      "`pnpm patch-commit`) and reinstall.",
  );
}

process.stdout.write(
  `@xrift/world-components aligned across editor, publish staging and shell: ${packageVersion}\n`,
);
process.stdout.write(
  `World Play player parts resolved: ${PLAY_PLAYER_MODULES.length} modules\n`,
);


// Script templates must resolve their official API in Edit/Play and published shells.
const officialTypes = read("node_modules/@xrift/world-components/dist/index.d.ts");
for (const name of ["Vehicle", "Seat", "SeatControlInput", "VehiclePose", "GrabUseEvent", "GrabHoldEvent"]) {
  if (!new RegExp(`\\b${name}\\b`).test(officialTypes)) {
    throw new Error(`Official authoring API is missing: ${name}`);
  }
}
