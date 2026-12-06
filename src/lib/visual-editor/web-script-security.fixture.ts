import { CodeSecurityService, determineFileContext } from "@xrift/code-security";
import {
  checkWebScriptModules,
  SCRIPT_CODE_CHECK_FAILED_CODE,
  SCRIPT_CODE_CHECK_REJECTED_CODE,
} from "./web-script-security";
import { emitWebScriptModules, scriptEnvironmentModulePath } from "./web-script-modules";

/**
 * The browser runs XRift's own code check on the Script modules it ships, and
 * grades them as user code the way the desktop build's world chunk is graded.
 */
export async function runWebScriptSecurityFixtureAssertions(): Promise<void> {
  await assertGeneratedModulesPass();

  const clean = checkWebScriptModules(
    [{
      path: "xrift-script-0123456789abcdef.js",
      assetId: "asset_script_spinner",
      content: [
        'import { defineScript, prop } from "./xrift-script-lib-xrift-script-000000000000.js";',
        "export default defineScript({",
        '  name: "Spinner",',
        "  props: { speed: prop.number({ default: 1 }) },",
        "  start(ctx) { return { update(delta) { ctx.object.rotation.y += ctx.props.speed * delta; } }; },",
        "});",
      ].join("\n"),
    }],
    undefined,
  );
  assert(clean.length === 0, `a plain Script was flagged: ${clean.map((entry) => entry.message).join("; ")}`);

  const evaluating = checkWebScriptModules(
    [{
      path: "xrift-script-fedcba9876543210.js",
      assetId: "asset_script_eval",
      content: 'export function run(source) { return eval(source); }\n',
    }],
    undefined,
  );
  assert(
    evaluating.some((entry) =>
      entry.severity === "blocking" &&
      entry.code === SCRIPT_CODE_CHECK_REJECTED_CODE &&
      entry.assetId === "asset_script_eval" &&
      entry.message.includes("no-eval") &&
      entry.message.includes("該当箇所")),
    `eval in a Script was not refused with its Script and place: ${JSON.stringify(evaluating)}`,
  );

  // A rule a world may declare stops blocking once it is declared, and one it
  // may never declare keeps blocking whatever the world says.
  const obfuscated = {
    path: "xrift-script-0000000000000001.js",
    assetId: "asset_script_chars",
    content: "export const word = String.fromCharCode(72, 105);\n",
  };
  assert(
    checkWebScriptModules([obfuscated], undefined).some(
      (entry) => entry.severity === "blocking" && entry.message.includes("no-obfuscation"),
    ),
    "String.fromCharCode in a Script was not refused",
  );
  assert(
    !checkWebScriptModules([obfuscated], { allowedCodeRules: ["no-obfuscation"] }).some(
      (entry) => entry.severity === "blocking",
    ),
    "a rule the world declares still blocked its Script",
  );
  assert(
    checkWebScriptModules(
      [{ path: "xrift-script-0000000000000002.js", content: "eval('1');\n" }],
      { allowedCodeRules: ["no-eval"] },
    ).some((entry) => entry.severity === "blocking"),
    "a world could declare away a rule XRift never allows",
  );

  // Graded as user code. By its file name alone the checker would take the
  // module for a bundled library; whatever it refuses there, it must refuse
  // here too, and here it is held to the desktop world chunk's standard.
  const writesMarkup = "export function show(value) { document.body.innerHTML = value; }\n";
  const asLibrary = new CodeSecurityService().validate({
    code: writesMarkup,
    packageJson: { dependencies: {} },
    fileContext: determineFileContext("xrift-script-0000000000000003.js"),
  }).violations.critical.map((violation) => violation.rule);
  const asScript = checkWebScriptModules(
    [{ path: "xrift-script-0000000000000003.js", assetId: "asset_script_dom", content: writesMarkup }],
    undefined,
  );
  assert(
    asScript.some((entry) => entry.severity === "blocking" && entry.message.includes("no-dangerous-dom")) &&
      asLibrary.every((rule) => asScript.some((entry) => entry.severity === "blocking" && entry.message.includes(rule))),
    `a Script module was graded more leniently than user code: ${JSON.stringify({ asScript, asLibrary })}`,
  );

  const unreadable = checkWebScriptModules(
    [{ path: "xrift-script-0000000000000004.js", assetId: "asset_script_broken", content: "export const = ;\n" }],
    undefined,
  );
  assert(
    unreadable.some((entry) =>
      entry.severity === "blocking" &&
      entry.code === SCRIPT_CODE_CHECK_FAILED_CODE &&
      entry.assetId === "asset_script_broken"),
    "a module the checker could not parse was let through",
  );
}

/**
 * Studio's own files must pass as user code too: the library bridges and the
 * registry ship beside every Script, so a name the checker takes for
 * obfuscation there would refuse every Script work.
 */
async function assertGeneratedModulesPass(): Promise<void> {
  const libraries: Record<string, readonly string[]> = {
    "xrift:script": ["defineScript", "prop"],
    three: ["Quaternion", "Vector3"],
    "@xrift/world-components": ["Seat", "Vehicle"],
  };
  const emitted = await emitWebScriptModules(
    [
      {
        assetId: "asset_script_spinner",
        name: "Spinner",
        fileName: "scripts/spinner.js",
        source: [
          'import { defineScript, prop } from "xrift:script";',
          'import { Vector3 } from "three";',
          "const axis = new Vector3(0, 1, 0);",
          "export default defineScript({",
          '  name: "Spinner",',
          "  props: { speed: prop.number({ default: 1 }) },",
          "  start(ctx) { return { update(delta) { ctx.object3d.rotateOnAxis(axis, ctx.props.speed * delta); } }; },",
          "});",
        ].join("\n"),
      },
      {
        assetId: "asset_script_seat",
        name: "Seat",
        fileName: "scripts/seat.js",
        source: [
          'import { defineScript } from "xrift:script";',
          'import { Seat } from "@xrift/world-components";',
          'export default defineScript({ name: "Seat", renderMode: "wrap", start() {} });',
          "export const component = Seat;",
        ].join("\n"),
      },
    ],
    {
      transpile: async (source) => ({ ok: true, javaScript: source }),
      exportNames: (specifier) => libraries[specifier] ?? null,
    },
    new Set(Object.keys(libraries).map(scriptEnvironmentModulePath)),
  );
  assert(
    [...emitted.files.keys()].some((path) => path.startsWith("xrift-script-lib-")) &&
      emitted.files.has("xrift-world-scripts.js"),
    `the fixture did not emit library bridges and a registry: ${[...emitted.files.keys()].join(", ")}`,
  );
  const diagnostics = checkWebScriptModules(
    [...emitted.files].map(([path, content]) => ({ path, content, assetId: emitted.assetIdByPath.get(path) })),
    undefined,
  );
  assert(
    diagnostics.length === 0,
    `Studio's own Script files were flagged: ${diagnostics.map((entry) => entry.message).join("; ")}`,
  );
}

function assert(condition: boolean, message: string): void {
  if (!condition) throw new Error(`Web Script security fixture failed: ${message}`);
}
