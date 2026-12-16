import {
  CodeSecurityService,
  type Violation,
  type WorldPermissions,
} from "@xrift/code-security";
import type { CompilerDiagnostic } from "./compiler/types";

/**
 * XRift's code check, run on the modules a browser upload adds for its Scripts.
 *
 * A desktop upload runs `xrift check`, which reads the built world with XRift's
 * own checker, `@xrift/code-security`. The browser has no build to check, so it
 * runs the same checker on what it generated, before anything is sent. A Script
 * is then judged by the same rules wherever it is published from.
 *
 * The checker grades a file by its name. The desktop build bundles each Script
 * into the world's own chunk, which it reads as user code, the strictest
 * grade; a module of its own beside the shell would be read as a bundled
 * library and judged more leniently. These modules are graded as user code
 * instead, so a Script publishes from the browser only if it would pass on the
 * desktop. The runtime shell is the same for every world and is checked when
 * it is built (`scripts/check-world-runtime-shell.mjs`).
 */

/** A rule XRift refuses: the world would be rejected. */
export const SCRIPT_CODE_CHECK_REJECTED_CODE = "script-code-check-rejected";
/** A rule XRift flags for review: the world still publishes. */
export const SCRIPT_CODE_CHECK_REVIEW_CODE = "script-code-check-review";
/** The checker could not read a module at all. */
export const SCRIPT_CODE_CHECK_FAILED_CODE = "script-code-check-failed";

export type WebScriptCheckedModule = {
  /** World-root path the module is uploaded at. */
  path: string;
  content: string;
  /** The Script Asset the module holds. Absent for Studio's own bridges. */
  assetId?: string;
};

/** The snippet a finding quotes, kept to one readable line. */
const LOCATION_SNIPPET_MAX_CHARS = 80;

/**
 * Checks each module as user code under the world's declared permissions, the
 * ones the compiler writes into `xrift.json`. A rule the checker refuses
 * becomes a blocking diagnostic; one it only flags becomes a warning, as
 * `xrift check` passes a world that only needs review.
 */
export function checkWebScriptModules(
  modules: readonly WebScriptCheckedModule[],
  permissions: WorldPermissions | undefined,
): CompilerDiagnostic[] {
  const service = new CodeSecurityService();
  const diagnostics: CompilerDiagnostic[] = [];
  for (const module of modules) {
    let violations: { critical: Violation[]; warnings: Violation[] };
    try {
      violations = service.validate({
        code: module.content,
        packageJson: { dependencies: {} },
        fileContext: {
          filePath: module.path,
          isUserCode: true,
          isSharedLibrary: false,
          isBundledDependency: false,
        },
        ...(permissions ? { worldPermissions: permissions } : {}),
      }).violations;
    } catch (error) {
      // The checker parses the module first. A module it cannot parse is one
      // XRift could not approve either.
      diagnostics.push({
        severity: "blocking",
        code: SCRIPT_CODE_CHECK_FAILED_CODE,
        message: `公開用に変換したスクリプトを、XRiftのコード検査にかけられませんでした。${error instanceof Error ? error.message : String(error)}`,
        ...(module.assetId ? { assetId: module.assetId } : {}),
      });
      continue;
    }
    for (const violation of violations.critical) {
      diagnostics.push(violationDiagnostic(module, violation, "blocking"));
    }
    for (const violation of violations.warnings) {
      diagnostics.push(violationDiagnostic(module, violation, "warning"));
    }
  }
  return diagnostics;
}

function violationDiagnostic(
  module: WebScriptCheckedModule,
  violation: Violation,
  severity: CompilerDiagnostic["severity"],
): CompilerDiagnostic {
  const snippet = violation.location?.code.replace(/\s+/g, " ").trim();
  const sentences = [
    severity === "blocking"
      ? "XRiftのコード検査で拒否される書き方があります。"
      : "XRiftのコード検査で確認が必要と判定される書き方があります。",
    `${violation.message}（${violation.rule}）。`,
    snippet
      ? `該当箇所: ${snippet.length > LOCATION_SNIPPET_MAX_CHARS ? `${snippet.slice(0, LOCATION_SNIPPET_MAX_CHARS)}…` : snippet}`
      : "",
  ];
  return {
    severity,
    code: severity === "blocking"
      ? SCRIPT_CODE_CHECK_REJECTED_CODE
      : SCRIPT_CODE_CHECK_REVIEW_CODE,
    message: sentences.join(""),
    ...(module.assetId ? { assetId: module.assetId } : {}),
  };
}
