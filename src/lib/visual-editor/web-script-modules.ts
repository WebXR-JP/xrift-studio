import { createStaticScriptModuleBridgeSource } from "../script-module-bridge";
import type { AssetManifest } from "./asset-manifest";
import { sha256Utf8 } from "./compiler/hash";
import {
  collectDynamicScriptImports,
  collectUnsupportedUseFrameImports,
  describeScriptSpecifierRejection,
  isAllowedScriptSpecifier,
  isRelativeScriptSpecifier,
  isRemoteScriptSpecifier,
  rewriteScriptSpecifiers,
  type ScriptSpecifierResolution,
} from "./scripting/specifiers";

/**
 * Script modules for a world published from the browser.
 *
 * The desktop path builds every Script into the world with Vite. A browser
 * has no bundler, so this does the two things the bundler would: TypeScript
 * becomes JavaScript through the transpiler Play uses, and each library import
 * is pointed at a module beside it. The world still holds only static imports,
 * which is what VISUAL_EDITOR_ARCHITECTURE.md 4.8 requires of published
 * output; nothing is evaluated from a string at any point.
 *
 *   xrift-world-scripts.js               imported by the shell's World and Item
 *     xrift-script-<hash>.js             one per Script Asset
 *       xrift-script-lib-<name>-<hash>.js  one library's named exports
 *         xrift-script-env-<name>.js     in the shell: the library as XRift's
 *                                        player shares it
 *
 * Every file sits at the world root, because a published world serves nothing
 * below it.
 */

/** Imported by the shell's World and Item; the shell ships an empty one. */
export const WORLD_SCRIPTS_MODULE_PATH = "xrift-world-scripts.js";

export type WebScriptTranspileResult =
  | { ok: true; javaScript: string }
  | { ok: false; message: string };

/**
 * What only the hosting page can supply: Play's transpiler, and the names Play
 * exports from each library a Script may import. Taking both from Play keeps a
 * Script that runs there runnable after upload.
 */
export type WebScriptCompiler = {
  transpile(source: string, fileName: string): Promise<WebScriptTranspileResult>;
  /** Null for a library Play does not provide. */
  exportNames(specifier: string): readonly string[] | null;
};

export type WebScriptSource = {
  assetId: string;
  /** Shown in errors. */
  name: string;
  /** The Script Asset's project path; its extension selects TSX parsing. */
  fileName: string;
  source: string;
};

export class WebScriptModuleError extends Error {
  constructor(
    readonly assetId: string,
    message: string,
  ) {
    super(message);
    this.name = "WebScriptModuleError";
  }
}

/** A Script the browser could not turn into a module, as a review problem. */
export const SCRIPT_WEB_MODULE_FAILED_CODE = "script-web-module-failed";

/** What `emitWebScriptModules` adds to a world. */
export type WebScriptModules = {
  /** Every file, keyed by world-root path. */
  files: Map<string, string>;
  /** The Script Asset each Script module holds, by path. Library bridges and the registry are Studio's own. */
  assetIdByPath: Map<string, string>;
};

/**
 * The Scripts a compilation names, with their saved sources. The compiler
 * refuses a Script it could not read, so a missing source here means the
 * documents changed under the caller.
 */
export function webScriptSources(
  assetIds: readonly string[],
  assets: AssetManifest,
  sources: Readonly<Record<string, string>> | undefined,
): WebScriptSource[] {
  return assetIds.map((assetId) => {
    const asset = assets.assets[assetId];
    const source = sources?.[assetId];
    if (asset?.kind !== "script" || source === undefined) {
      throw new Error(`スクリプト「${assetId}」の元データを読み込めませんでした。`);
    }
    return {
      assetId,
      name: asset.name,
      fileName: asset.source.relativePath,
      source,
    };
  });
}

/** The shell module that hands one library to a Script, by specifier. */
export function scriptEnvironmentModulePath(specifier: string): string {
  return `xrift-script-env-${scriptModuleFileStem(specifier)}.js`;
}

/** `@react-three/fiber` → `react-three-fiber`, `xrift:script` → `xrift-script`. */
export function scriptModuleFileStem(specifier: string): string {
  return specifier.replace(/^@/, "").replace(/[^A-Za-z0-9]+/g, "-");
}

/**
 * Builds the files a world needs to run its Scripts, keyed by world-root path.
 *
 * `shellPaths` are the files the runtime shell ships; a library whose
 * environment module is missing there is refused rather than left to fail in
 * XRift's player.
 */
export async function emitWebScriptModules(
  scripts: readonly WebScriptSource[],
  compiler: WebScriptCompiler,
  shellPaths: ReadonlySet<string>,
): Promise<WebScriptModules> {
  const files = new Map<string, string>();
  const assetIdByPath = new Map<string, string>();
  if (scripts.length === 0) return { files, assetIdByPath };
  const libraryPaths = new Map<string, string>();
  const libraryPath = (specifier: string): string | null => {
    const known = libraryPaths.get(specifier);
    if (known) return known;
    const environment = scriptEnvironmentModulePath(specifier);
    const names = compiler.exportNames(specifier);
    if (!names || !shellPaths.has(environment)) return null;
    const source = `${createStaticScriptModuleBridgeSource(`./${environment}`, names)}\n`;
    const path = `xrift-script-lib-${scriptModuleFileStem(specifier)}-${sha256Utf8(source).slice(0, 12)}.js`;
    files.set(path, source);
    libraryPaths.set(specifier, path);
    return path;
  };

  const modules: Array<{ assetId: string; path: string }> = [];
  const sorted = [...scripts].sort((left, right) =>
    left.assetId < right.assetId ? -1 : left.assetId > right.assetId ? 1 : 0,
  );
  for (const script of sorted) {
    // The compiler already refused these in the source; the transpiled output
    // is checked as well, since it is what actually ships.
    if (collectUnsupportedUseFrameImports(script.source).length > 0) {
      throw scriptModuleError(script, "useFrameなど、R3Fのフレーム更新APIは使えません。defineScript(...).start()が返すupdate(delta)を使ってください。");
    }
    const transpiled = await compiler.transpile(script.source, script.fileName);
    if (!transpiled.ok) throw scriptModuleError(script, transpiled.message);
    if (collectDynamicScriptImports(transpiled.javaScript).length > 0) {
      throw scriptModuleError(script, "動的インポート（import(...)）は使えません。許可されたモジュールを静的にインポートしてください。");
    }
    const { source, rejected } = rewriteScriptSpecifiers(
      transpiled.javaScript,
      (specifier): ScriptSpecifierResolution => {
        if (isAllowedScriptSpecifier(specifier)) {
          const path = libraryPath(specifier);
          return path
            ? { kind: "resolved", url: `./${path}` }
            : { kind: "rejected", reason: "unknown-module" };
        }
        if (isRemoteScriptSpecifier(specifier)) {
          return { kind: "rejected", reason: "remote-not-allowed" };
        }
        return {
          kind: "rejected",
          reason: isRelativeScriptSpecifier(specifier)
            ? "relative-not-supported"
            : "unknown-module",
        };
      },
    );
    if (rejected.length > 0) {
      throw scriptModuleError(
        script,
        rejected
          .map(({ specifier, reason }) =>
            isAllowedScriptSpecifier(specifier)
              ? `${specifier} は、このブラウザ版のランタイムシェルから読み込めません。ページを再読み込みしてから、もう一度公開してください。`
              : reason === "remote-not-allowed"
                ? `${specifier} はネットワークから読み込むモジュールです。公開ワールドへは出力できません。`
                : describeScriptSpecifierRejection(specifier, reason),
          )
          .join(" "),
      );
    }
    const content = source.endsWith("\n") ? source : `${source}\n`;
    const path = `xrift-script-${sha256Utf8(content).slice(0, 16)}.js`;
    files.set(path, content);
    assetIdByPath.set(path, script.assetId);
    modules.push({ assetId: script.assetId, path });
  }

  files.set(WORLD_SCRIPTS_MODULE_PATH, createWorldScriptsModuleSource(modules));
  return { files, assetIdByPath };
}

function scriptModuleError(
  script: WebScriptSource,
  reason: string,
): WebScriptModuleError {
  return new WebScriptModuleError(
    script.assetId,
    `スクリプト「${script.name}」を公開用に変換できませんでした。${reason}`,
  );
}

/** The registry the shell's entry imports: each module under its Asset id. */
function createWorldScriptsModuleSource(
  modules: readonly { assetId: string; path: string }[],
): string {
  return [
    "// Generated by XRift Studio: this world's Script modules, by Script Asset id.",
    ...modules.map(
      (module, index) =>
        `import * as xriftScriptModule${index} from ${JSON.stringify(`./${module.path}`)};`,
    ),
    "export const scripts = {",
    ...modules.map(
      (module, index) =>
        `  ${JSON.stringify(module.assetId)}: xriftScriptModule${index},`,
    ),
    "};",
    "",
  ].join("\n");
}
