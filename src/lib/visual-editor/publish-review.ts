import { compileVisualProject } from "./compiler/compile";
import { PublishModelTransformError } from "./compiler/download-plan";
import {
  VISUAL_COMPILER_VERSION,
  type CompilerDiagnostic,
  type VisualCompilerDocuments,
  type VisualCompilerOptions,
} from "./compiler/types";
import { describeCompilerDiagnostics } from "./publish-problem-locations";
import type { PublishProblemPlace } from "./publish-problems";
import type { PrototypeVisualProject } from "./prototype-project";
import { estimateWorldVram } from "./vram-estimate";

export type PublishReviewRequest = {
  bundle: PrototypeVisualProject;
  scriptSources: Readonly<Record<string, string>>;
  /**
   * The output the publish will build. The browser uploads Runtime JSON and
   * checks for it; the desktop default is the Classic JSX it builds locally.
   */
  outputMode?: VisualCompilerOptions["outputMode"];
};

/** A review diagnostic with the names the editor shows for its target. */
export type PublishReviewDiagnostic = CompilerDiagnostic & {
  places?: PublishProblemPlace[];
};

function reviewDocuments({ bundle, scriptSources }: PublishReviewRequest): VisualCompilerDocuments {
  return {
    project: bundle.project,
    scenes: { [bundle.scene.sceneId]: bundle.scene },
    assets: bundle.assets,
    prefabs: bundle.prefabs,
    scriptSources,
  };
}

export function analyzePublishReview(request: PublishReviewRequest) {
  let diagnostics: CompilerDiagnostic[];
  let scriptAssetIds: string[] = [];
  let permissions: ReviewedWorldPermissions | undefined;
  try {
    const compilation = compileVisualProject(
      reviewDocuments(request),
      request.outputMode ? { outputMode: request.outputMode } : {},
    );
    diagnostics = compilation.diagnostics;
    scriptAssetIds = compilation.scriptModules.map(({ assetId }) => assetId);
    if (compilation.publishPermissions) {
      permissions = {
        allowedCodeRules: compilation.publishPermissions.allowedCodeRules,
        allowedDomains: compilation.publishPermissions.allowedDomains,
      };
    }
  } catch (error) {
    if (!(error instanceof PublishModelTransformError)) throw error;
    // Keep the actionable setting error in the normal review UI. The worker's
    // generic failure would otherwise ask the author to reload the application.
    diagnostics = [{
      severity: "blocking",
      code: "publish-only-model-transform-disabled",
      message: error.message,
      assetId: error.assetId,
      fieldPath: "importSettings.mergeStaticMeshes",
    }];
  }
  return {
    diagnostics,
    vramEstimate: estimateWorldVram(request.bundle),
    /** For the copied report, which says which compiler found the problems. */
    compilerVersion: VISUAL_COMPILER_VERSION,
    /**
     * The Scripts the publish ships and the permissions it declares. The
     * browser dialog checks those Scripts' code on the page, where Play's
     * transpiler is, after this review returns.
     */
    scriptAssetIds,
    permissions,
  };
}

/** The `permissions` the compiler writes into `xrift.json`. */
export type ReviewedWorldPermissions = {
  allowedCodeRules: string[];
  allowedDomains: string[];
};

/**
 * The review the publish dialog shows. Each diagnostic also carries the names
 * the editor uses for its target, so the author can find it without an ID.
 */
export function analyzePublishReviewForDialog(request: PublishReviewRequest) {
  const review = analyzePublishReview(request);
  return {
    ...review,
    diagnostics: withPlaces(review.diagnostics, reviewDocuments(request)),
  };
}

function withPlaces(
  diagnostics: readonly CompilerDiagnostic[],
  documents: VisualCompilerDocuments,
): PublishReviewDiagnostic[] {
  try {
    const problems = describeCompilerDiagnostics(diagnostics, documents);
    return diagnostics.map((diagnostic, index) => ({
      ...diagnostic,
      places: problems[index]?.places ?? [],
    }));
  } catch {
    // Names only help the author find a problem. Without them the review still
    // lists every problem by ID, which must not turn into a failed review.
    return [...diagnostics];
  }
}

export type PublishReviewResult = ReturnType<typeof analyzePublishReviewForDialog>;
export type PublishReviewResponse = { result: PublishReviewResult } | { failed: true };

export const PUBLISH_REVIEW_FAILURE: CompilerDiagnostic = {
  severity: "blocking",
  code: "visual-compiler-unavailable",
  message: "公開データを確認できませんでした。「戻る」で閉じて、公開画面を開き直してください。繰り返す場合は、制作データを保存してアプリを再読み込みしてください。",
};
