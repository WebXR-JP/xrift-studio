import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { CodeSecurityService, determineFileContext } from "@xrift/code-security";
import { directRelativeModuleImports } from "./world-runtime-shell-imports.mjs";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const schemaPath = path.join(
  repoRoot,
  "packages",
  "xrift-studio-runtime",
  "src",
  "schema.ts",
);
const webUploadPath = path.join(
  repoRoot,
  "src",
  "lib",
  "visual-editor",
  "web-upload.ts",
);
const compilerPath = path.join(
  repoRoot,
  "src",
  "lib",
  "visual-editor",
  "compiler",
  "compile.ts",
);
const shellBuilderPath = path.join(repoRoot, "scripts", "build-world-runtime-shell.mjs");
const webScriptModulesPath = path.join(repoRoot, "src", "lib", "visual-editor", "web-script-modules.ts");
const scriptSpecifiersPath = path.join(repoRoot, "src", "lib", "visual-editor", "scripting", "specifiers.ts");
const readableVrmPath = path.join(repoRoot, "packages", "xrift-studio-runtime", "src", "vendor", "three-vrm-readable.js");
const manifestPath = path.join(
  repoRoot,
  "public",
  "xrift-runtime-shell",
  "shell-manifest.json",
);

const schema = await fs.readFile(schemaPath, "utf8");
const expected = schema.match(
  /XRIFT_RUNTIME_CONTRACT_VERSION\s*=\s*[\r\n\s]*"([^"]+)"/,
)?.[1];
if (!expected) {
  throw new Error(`Runtime contract version is missing from ${schemaPath}`);
}
const webUpload = await fs.readFile(webUploadPath, "utf8");
const compiler = await fs.readFile(compilerPath, "utf8");
const shellBuilder = await fs.readFile(shellBuilderPath, "utf8");
const required = webUpload.match(
  /REQUIRED_RUNTIME_SHELL_CONTRACT\s*=\s*[\r\n\s]*"([^"]+)"/,
)?.[1];
if (required !== expected) {
  throw new Error(
    `Runtime contract constants disagree. schema=${expected} web-upload=${required ?? "missing"}`,
  );
}
const uploadedManifest = webUpload.match(/const RUNTIME_MANIFEST_PATH = "([^"]+)"/)?.[1];
const compiledManifest = compiler.match(/const PUBLISHED_RUNTIME_MANIFEST_FILE = "([^"]+)"/)?.[1];
if (!uploadedManifest || uploadedManifest !== compiledManifest) {
  throw new Error(
    `Web upload and compiler manifest paths differ. upload=${uploadedManifest ?? "missing"} compiler=${compiledManifest ?? "missing"}`,
  );
}
const shellManifestUrl = `new URL("./${uploadedManifest}", import.meta.url)`;
if (!shellBuilder.includes(shellManifestUrl)) {
  throw new Error(`Runtime shell source must load the uploaded ${uploadedManifest} from the world root`);
}
if (!shellBuilder.includes('<XriftWorld manifest={MANIFEST_URL} physics="inherit" scripts={scripts} />')) {
  throw new Error("Runtime shell source must inherit the XRift player Physics provider and pass the world's Scripts");
}
// The browser upload writes the registry the shell's entry imports; both
// sides have to name the same file.
const webScriptModules = await fs.readFile(webScriptModulesPath, "utf8");
const uploadedScripts = webScriptModules.match(/WORLD_SCRIPTS_MODULE_PATH = "([^"]+)"/)?.[1];
const shellScripts = shellBuilder.match(/const WORLD_SCRIPTS_FILE = "([^"]+)"/)?.[1];
if (!uploadedScripts || uploadedScripts !== shellScripts) {
  throw new Error(`Web upload and runtime shell name the Script registry differently. upload=${uploadedScripts ?? "missing"} shell=${shellScripts ?? "missing"}`);
}
const scriptSpecifierList = (await fs.readFile(scriptSpecifiersPath, "utf8"))
  .match(/SCRIPT_MODULE_SPECIFIERS\s*=\s*\[([^\]]*)\]/)?.[1] ?? "";
const scriptSpecifiers = [...scriptSpecifierList.matchAll(/"([^"]+)"/g)].map((match) => match[1]);
if (scriptSpecifiers.length === 0) throw new Error(`Script module specifiers are missing from ${scriptSpecifiersPath}`);

let manifest;
try {
  manifest = JSON.parse(await fs.readFile(manifestPath, "utf8"));
} catch (error) {
  throw new Error(
    `Runtime shell manifest could not be read: ${manifestPath}\n${error instanceof Error ? error.message : String(error)}`,
  );
}
if (manifest.runtimeContract !== expected) {
  throw new Error(
    `Runtime shell is stale. expected=${expected} detected=${manifest.runtimeContract ?? "missing"}. Run node scripts/build-world-runtime-shell.mjs before release.`,
  );
}
const studioPackage = JSON.parse(await fs.readFile(path.join(repoRoot, "package.json"), "utf8"));
const worldComponentsVersion = studioPackage.dependencies["@xrift/world-components"];
if (manifest.worldComponentsVersion !== worldComponentsVersion) {
  throw new Error(
    `Runtime shell Components differ from the editor. expected=${worldComponentsVersion} detected=${manifest.worldComponentsVersion ?? "missing"}. Rebuild the runtime shell.`,
  );
}
const runtimeInstallation = await fs.readFile(path.join(repoRoot, "src-tauri/src/runtime_installation.rs"), "utf8");
const cliVersion = runtimeInstallation.match(/pub const XRIFT_CLI_VERSION:\s*&str\s*=\s*"(\d+\.\d+\.\d+)"/)?.[1];
if (!cliVersion || manifest.cliVersion !== cliVersion) {
  throw new Error(`Runtime shell CLI differs from setup. expected=${cliVersion ?? "missing"} detected=${manifest.cliVersion ?? "missing"}`);
}
if (manifest.entry !== "remoteEntry.js") {
  throw new Error(`Runtime shell entry must be remoteEntry.js (detected ${manifest.entry ?? "missing"})`);
}
if (!Array.isArray(manifest.modules) || !["./World", "./Item"].every(module => manifest.modules.includes(module))) {
  throw new Error("Runtime shell must expose both ./World and ./Item; rebuild before release");
}
if (!Array.isArray(manifest.files) || !manifest.files.includes("remoteEntry.js")) {
  throw new Error("Runtime shell manifest does not list remoteEntry.js");
}
const exposedWorldFiles = manifest.files.filter((file) => /^__federation_expose_World-[^/]+\.js$/.test(file));
if (exposedWorldFiles.length !== 1) {
  throw new Error(`Runtime shell must contain one exposed World chunk (detected ${exposedWorldFiles.length})`);
}
/**
 * The chunk that defines an exposed module: the exposed chunk itself, or the
 * one it re-exports from when Rollup shares the module with the template's
 * dev entry.
 */
async function definingChunk(exposedFile) {
  for (const file of [exposedFile, ...(manifest.dependencies?.[exposedFile] ?? [])]) {
    const source = await fs.readFile(path.join(repoRoot, "public", "xrift-runtime-shell", file), "utf8");
    if (source.includes(shellManifestUrl)) return source;
  }
  return fs.readFile(path.join(repoRoot, "public", "xrift-runtime-shell", exposedFile), "utf8");
}
const exposedWorld = await definingChunk(exposedWorldFiles[0]);
const runtimeSources = (await Promise.all(manifest.files.filter(file => file.endsWith(".js")).map(file =>
  fs.readFile(path.join(repoRoot, "public", "xrift-runtime-shell", file), "utf8")))).join("\n");
const entrySource = await fs.readFile(path.join(repoRoot, "public", "xrift-runtime-shell", "remoteEntry.js"), "utf8");
for (const module of ["./World", "./Item"]) {
  if (!entrySource.includes(JSON.stringify(module)) && !entrySource.includes(`'${module}'`)) {
    throw new Error(`Runtime shell entry is missing ${module}`);
  }
}
const exposedItemFiles = manifest.files.filter(file => /^__federation_expose_Item-[^/]+\.js$/.test(file));
if (exposedItemFiles.length !== 1) throw new Error("Runtime shell must contain one exposed Item chunk");
const exposedItem = await definingChunk(exposedItemFiles[0]);
if (!exposedItem.includes(shellManifestUrl) || !/\bjsx\w*\(XriftItem,\s*\{\s*manifest:\s*MANIFEST_URL,\s*scripts(?::\s*scripts)?\s*\}\)/.test(exposedItem)) {
  throw new Error("Runtime shell Item must load the authored manifest and Scripts through the compiler's XriftItem adapter");
}
const readableVrm = await fs.readFile(readableVrmPath, "utf8");
const upstreamSha = readableVrm.match(/Original lib\/three-vrm\.module\.js SHA-256: ([a-f0-9]{64})/)?.[1];
for (const marker of ["VRMC_materials_mtoon", "xriftVrm0CompatShade", "VRMLoaderPlugin", "vrmDefineEnumerableProperty", "Copyright (c) 2019-2026 pixiv Inc.", upstreamSha]) {
  if (!marker || !runtimeSources.includes(marker)) {
    throw new Error(`Bundled Runtime shell is missing the shared MToon/VRM code or pinned license: ${marker ?? "upstream SHA"}`);
  }
}
for (const assignment of ["diffuseColor.rgb *= vColor.rgb;", "material.shadeColor.rgb *= vColor.rgb;"]) {
  if (!runtimeSources.includes(assignment)) {
    throw new Error("Bundled Runtime shell is missing the shared Three r185 MToon vertex color compatibility fix");
  }
}
if (!exposedWorld.includes(shellManifestUrl)) {
  throw new Error(`Bundled Runtime shell must load the uploaded ${uploadedManifest} from the world root`);
}
if (!runtimeSources.includes("createOpenBrushMaterialExtension")) {
  throw new Error("Bundled Runtime shell must use the editor's shared Open Brush material loader");
}
if (exposedWorld.includes("__vite__mapDeps")) {
  throw new Error("Federated World chunks must load from the world origin without player-relative preloads");
}
const mountProps = exposedWorld.match(/\bjsx\w*\(XriftWorld,\s*\{([^}]+)\}\)/)?.[1];
if (!mountProps || !/\bmanifest:\s*MANIFEST_URL\b/.test(mountProps) || !/\bphysics:\s*["']inherit["']/.test(mountProps)) {
  throw new Error("Bundled Runtime shell must mount XriftWorld in the XRift player Physics provider");
}
if (!/\bscripts\b/.test(mountProps)) {
  throw new Error("Bundled Runtime shell must hand the world's Script modules to XriftWorld");
}
if (manifest.worldScripts !== uploadedScripts || !manifest.files.includes(uploadedScripts)) {
  throw new Error(`Runtime shell must ship an empty ${uploadedScripts} for worlds without Scripts`);
}
const emptyScripts = await fs.readFile(path.join(repoRoot, "public", "xrift-runtime-shell", uploadedScripts), "utf8");
if (emptyScripts.trim() !== "export const scripts = {};") {
  throw new Error(`The shell's ${uploadedScripts} must register no Script`);
}
const reaches = (from, target, seen = new Set()) => {
  if (from === target) return true;
  if (seen.has(from)) return false;
  seen.add(from);
  return (manifest.dependencies?.[from] ?? []).some((next) => reaches(next, target, seen));
};
for (const exposed of [exposedWorldFiles[0], exposedItemFiles[0]]) {
  if (!reaches(exposed, uploadedScripts)) {
    throw new Error(`${exposed} must import ${uploadedScripts}, or a published world's Scripts never run`);
  }
}
if (!manifest.scriptModules || typeof manifest.scriptModules !== "object") {
  throw new Error("Runtime shell manifest must list the module behind each Script library");
}
for (const specifier of scriptSpecifiers) {
  // Same rule as scriptModuleFileStem in web-script-modules.ts.
  const file = `xrift-script-env-${specifier.replace(/^@/, "").replace(/[^A-Za-z0-9]+/g, "-")}.js`;
  if (manifest.scriptModules[specifier] !== file || !manifest.files.includes(file)) {
    throw new Error(`Runtime shell is missing ${file} for Scripts that import ${specifier}`);
  }
  const environment = await fs.readFile(path.join(repoRoot, "public", "xrift-runtime-shell", file), "utf8");
  const target = environment.match(/^export \{ namespace \} from "\.\/(__federation_expose_XriftScriptModule_[^"/]+\.js)";\s*$/)?.[1];
  if (!target || !manifest.files.includes(target)) {
    throw new Error(`${file} must re-export one exposed shell module at the world root`);
  }
  // Every library but the Script API must be the player's shared instance; a
  // bundled copy would break instanceof and React Three Fiber reconciliation.
  if (specifier !== "xrift:script") {
    const chunk = await fs.readFile(path.join(repoRoot, "public", "xrift-runtime-shell", target), "utf8");
    if (!chunk.includes(`importShared('${specifier}')`)) {
      throw new Error(`${target} must take ${specifier} from the XRift player's shared modules`);
    }
  }
}
const shellFiles = new Set(manifest.files);
const modules = manifest.files.filter((entry) => entry.endsWith(".js")).sort();
if (!manifest.dependencies || typeof manifest.dependencies !== "object" || Array.isArray(manifest.dependencies)) {
  throw new Error("Runtime shell manifest must declare direct module dependencies");
}
if (JSON.stringify(Object.keys(manifest.dependencies).sort()) !== JSON.stringify(modules)) {
  throw new Error("Runtime shell dependency map must contain every listed JS file exactly once");
}
for (const file of modules) {
  const source = await fs.readFile(path.join(repoRoot, "public", "xrift-runtime-shell", file), "utf8");
  const directImports = directRelativeModuleImports(file, source);
  if (JSON.stringify(manifest.dependencies[file]) !== JSON.stringify(directImports)) {
    throw new Error(`Runtime shell dependency map differs from compiled imports: ${file}`);
  }
  for (const dependency of directImports) {
    if (!shellFiles.has(dependency)) {
      throw new Error(`Runtime shell is missing a direct module dependency: ${file} -> ${dependency}`);
    }
  }
}
const digest = createHash("sha256");
for (const file of [...manifest.files].sort()) {
  digest.update(file);
  digest.update(await fs.readFile(path.join(repoRoot, "public", "xrift-runtime-shell", file)));
}
const version = digest.digest("hex").slice(0, 12);
if (manifest.version !== version) {
  throw new Error(`Runtime shell content differs from its manifest version. expected=${version} detected=${manifest.version ?? "missing"}`);
}
// Every world published from the browser ships these files unchanged, and
// the browser checks only the Script modules it adds. XRift's own checker, as
// `xrift check` runs it on a built world, has to approve the shell under the
// one permission every browser upload declares; anything it would refuse or
// flag here would be refused or flagged in every such world.
const shellNetworkRule = webUpload.match(/const SHELL_NETWORK_RULE = "([^"]+)"/)?.[1];
if (!shellNetworkRule) throw new Error(`The shell's network rule is missing from ${webUploadPath}`);
const codeSecurity = new CodeSecurityService();
const codeCheckFindings = [];
for (const file of modules) {
  const source = await fs.readFile(path.join(repoRoot, "public", "xrift-runtime-shell", file), "utf8");
  const { violations } = codeSecurity.validate({
    code: source,
    packageJson: { dependencies: {} },
    fileContext: determineFileContext(file),
    worldPermissions: { allowedCodeRules: [shellNetworkRule] },
  });
  for (const violation of [...violations.critical, ...violations.warnings]) {
    codeCheckFindings.push(`${file}: [${violation.severity}] ${violation.rule} ${violation.message}`);
  }
}
if (codeCheckFindings.length > 0) {
  throw new Error(`XRift's code check does not approve the runtime shell:\n${codeCheckFindings.join("\n")}`);
}
process.stdout.write(`Runtime shell contract ready: ${expected}\n`);
