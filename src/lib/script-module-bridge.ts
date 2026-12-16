const STRICT_MODE_FORBIDDEN_BINDINGS = new Set([
  "arguments",
  "await",
  "break",
  "case",
  "catch",
  "class",
  "const",
  "continue",
  "debugger",
  "default",
  "delete",
  "do",
  "else",
  "enum",
  "eval",
  "export",
  "extends",
  "false",
  "finally",
  "for",
  "function",
  "if",
  "implements",
  "import",
  "in",
  "instanceof",
  "interface",
  "let",
  "new",
  "null",
  "package",
  "private",
  "protected",
  "public",
  "return",
  "static",
  "super",
  "switch",
  "this",
  "throw",
  "true",
  "try",
  "typeof",
  "var",
  "void",
  "while",
  "with",
  "yield",
]);

/**
 * Bridge modules use strict ESM bindings. Keep names that are both valid
 * identifiers and legal bindings; `default` is emitted separately.
 */
export function isSafeScriptModuleNamedExport(name: string): boolean {
  return (
    /^[A-Za-z_$][\w$]*$/.test(name) &&
    !STRICT_MODE_FORBIDDEN_BINDINGS.has(name)
  );
}

/**
 * Vite wraps CommonJS dependencies such as React in an ESM namespace whose
 * named values may live under `default`. Merge both shapes so JSX and hooks
 * resolve the same way in development and production.
 */
export function collectScriptModuleNamedExportNames(
  namespace: Readonly<Record<string, unknown>>,
): string[] {
  const names = new Set(Object.keys(namespace));
  const fallback = namespace.default;
  if (
    fallback !== null &&
    (typeof fallback === "object" || typeof fallback === "function")
  ) {
    Object.keys(fallback).forEach((name) => names.add(name));
  }
  return [...names].filter(isSafeScriptModuleNamedExport).sort();
}

export function createScriptModuleBridgeSource(
  registryGlobal: string,
  specifier: string,
  namespace: Readonly<Record<string, unknown>>,
): string {
  return [
    `const xriftScriptNamespace = globalThis[${JSON.stringify(registryGlobal)}][${JSON.stringify(specifier)}];`,
    ...scriptModuleBridgeBody(collectScriptModuleNamedExportNames(namespace)),
  ].join("\n");
}

/**
 * The same bridge for a world published from the browser, which has no
 * registry global: the library arrives through a module the runtime shell
 * ships, exporting it as `namespace`. `names` are the ones Play's bridge
 * exports for that library, so a script sees the same bindings in both.
 */
export function createStaticScriptModuleBridgeSource(
  environmentModuleUrl: string,
  names: readonly string[],
): string {
  return [
    `import { namespace as xriftScriptNamespace } from ${JSON.stringify(environmentModuleUrl)};`,
    ...scriptModuleBridgeBody(names.filter(isSafeScriptModuleNamedExport)),
  ].join("\n");
}

function scriptModuleBridgeBody(names: readonly string[]): string[] {
  const declarations = names.map(
    (name, index) =>
      `const xriftScriptExport${index} = xriftScriptRead(${JSON.stringify(name)});`,
  );
  const exports =
    names.length > 0
      ? [
          "export {",
          ...names.map(
            (name, index) =>
              `  xriftScriptExport${index} as ${name}${index === names.length - 1 ? "" : ","}`,
          ),
          "};",
        ]
      : [];

  return [
    "const xriftScriptDefault = xriftScriptNamespace.default ?? xriftScriptNamespace;",
    "const xriftScriptRead = (name) => Object.prototype.hasOwnProperty.call(xriftScriptNamespace, name)",
    "  ? xriftScriptNamespace[name]",
    "  : xriftScriptDefault[name];",
    ...declarations,
    ...exports,
    "export default xriftScriptDefault;",
  ];
}
