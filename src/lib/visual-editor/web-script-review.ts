import type { ProjectKind } from "../tauri";
import type { CompilerDiagnostic, VisualCompilerDocuments } from "./compiler/types";
import { describeCompilerDiagnostics } from "./publish-problem-locations";
import type { PublishProblem } from "./publish-problems";
import type { ReviewedWorldPermissions } from "./publish-review";
import {
  emitWebScriptModules,
  SCRIPT_WEB_MODULE_FAILED_CODE,
  WebScriptModuleError,
  webScriptSources,
} from "./web-script-modules";
import { checkWebScriptModules } from "./web-script-security";
import { loadRuntimeShellManifest } from "./web-upload";

export type WebScriptReviewRequest = {
  kind: ProjectKind;
  documents: VisualCompilerDocuments;
  /** From the publish review: the Scripts the world ships. */
  scriptAssetIds: readonly string[];
  /** From the publish review: what the world declares in `xrift.json`. */
  permissions: ReviewedWorldPermissions | undefined;
};

/**
 * What the upload would say about a world's Scripts, said before a key is
 * entered.
 *
 * The publish review runs in a worker that has no TypeScript transpiler, so it
 * can only say which Scripts ship. This turns each of them into the modules the
 * upload would send, with Play's transpiler, and puts them through XRift's code
 * check, as `prepareWebUpload` does. The upload repeats both steps on the
 * sources it reads at send time; this result only lets the author fix a
 * problem before entering a key.
 */
export async function reviewWebScripts(
  request: WebScriptReviewRequest,
): Promise<PublishProblem[]> {
  if (request.scriptAssetIds.length === 0) return [];
  const [{ createWebScriptCompiler }, shell] = await Promise.all([
    import("../script-modules"),
    loadRuntimeShellManifest(undefined, undefined, request.kind),
  ]);
  let diagnostics: CompilerDiagnostic[];
  try {
    const emitted = await emitWebScriptModules(
      webScriptSources(
        request.scriptAssetIds,
        request.documents.assets,
        request.documents.scriptSources,
      ),
      createWebScriptCompiler(),
      new Set(shell.files),
    );
    diagnostics = checkWebScriptModules(
      [...emitted.files].map(([path, content]) => {
        const assetId = emitted.assetIdByPath.get(path);
        return assetId ? { path, content, assetId } : { path, content };
      }),
      request.permissions,
    );
  } catch (error) {
    if (!(error instanceof WebScriptModuleError)) throw error;
    diagnostics = [{
      severity: "blocking",
      code: SCRIPT_WEB_MODULE_FAILED_CODE,
      message: error.message,
      assetId: error.assetId,
    }];
  }
  return describeCompilerDiagnostics(diagnostics, request.documents);
}
