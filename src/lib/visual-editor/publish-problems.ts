/**
 * Publish problems as the author reads them and as they paste them.
 *
 * A compiler diagnostic names its target by ID, and the editor never shows an
 * ID. The browser publish dialog used to stop at "there are 5 problems" with no
 * way to see which, so neither the author nor anyone they asked could find
 * them. A problem here carries the Entity, Component and Asset names the
 * Hierarchy and Inspector show, and the copy keeps the IDs as well, because a
 * report is read by someone looking at the project file.
 *
 * Deliberately free of compiler imports: the browser dialog loads the compiler
 * only after the author presses upload, and reading a failure must not pull it
 * into the dialog's first chunk. Names are resolved where the documents are,
 * in `publish-problem-locations.ts`.
 */

export type PublishProblemSeverity = "blocking" | "warning";

/** One place to look, in the editor's own words. */
export type PublishProblemPlace = {
  /** `Entity`, `Component`, `Asset`, `シーン` or `プレハブ`. */
  label: string;
  /** What the editor shows; a fixed note when the target no longer exists. */
  name: string;
  /** Kept for the copied report. Never shown on its own. */
  id?: string;
};

export type PublishProblem = {
  severity: PublishProblemSeverity;
  code: string;
  message: string;
  /** Outermost first: the Entity before its Component, then an Asset. */
  places: PublishProblemPlace[];
  fieldPath?: string;
};

/** Where the author tried to publish from. Both paths check differently. */
export type PublishProblemChannel = "browser" | "desktop";

export type PublishProblemReportContext = {
  projectTitle?: string;
  projectKind?: "world" | "item";
  channel?: PublishProblemChannel;
  compilerVersion?: string;
};

/** Shown when a place's target cannot be found in the project any more. */
export const MISSING_PLACE_NAME = "見つかりません";

/** What a diagnostic says about its target, with names when they are known. */
export type PublishProblemSource = {
  severity: PublishProblemSeverity;
  code: string;
  message: string;
  entityId?: string;
  componentId?: string;
  assetId?: string;
  fieldPath?: string;
  /** Names resolved against the documents, when the caller had them. */
  places?: PublishProblemPlace[];
};

/**
 * A diagnostic as a problem. Without resolved names the IDs stand in, so a
 * list never loses an entry because its target could not be named.
 */
export function publishProblemFromDiagnostic(
  diagnostic: PublishProblemSource,
): PublishProblem {
  return {
    severity: diagnostic.severity,
    code: diagnostic.code,
    message: diagnostic.message,
    places: diagnostic.places ?? [
      ...(diagnostic.entityId ? [{ label: "Entity", name: diagnostic.entityId }] : []),
      ...(diagnostic.componentId ? [{ label: "Component", name: diagnostic.componentId }] : []),
      ...(diagnostic.assetId ? [{ label: "Asset", name: diagnostic.assetId }] : []),
    ],
    ...(diagnostic.fieldPath ? { fieldPath: diagnostic.fieldPath } : {}),
  };
}

/** Blocking problems first, keeping the compiler's order within each group. */
export function sortPublishProblems(
  problems: readonly PublishProblem[],
): PublishProblem[] {
  return [
    ...problems.filter((problem) => problem.severity === "blocking"),
    ...problems.filter((problem) => problem.severity !== "blocking"),
  ];
}

/** The place lines a dialog shows under a problem, without IDs. */
export function formatPublishProblemPlaces(problem: PublishProblem): string[] {
  return problem.places.map((place) => `${place.label}: ${place.name}`);
}

/**
 * The problem list as plain text, for pasting into a report or a chat.
 *
 * Every line a developer needs to find the record is here: names for reading,
 * IDs and the diagnostic code for searching the project file.
 */
export function formatPublishProblemReport(
  problems: readonly PublishProblem[],
  context: PublishProblemReportContext = {},
): string {
  const ordered = sortPublishProblems(problems);
  const blockingCount = ordered.filter((problem) => problem.severity === "blocking").length;
  const warningCount = ordered.length - blockingCount;
  const kindLabel =
    context.projectKind === "item"
      ? "アイテム"
      : context.projectKind === "world"
        ? "ワールド"
        : null;
  const header = ["XRift Studio 公開チェックの結果"];
  const title = context.projectTitle?.trim();
  if (title || kindLabel) {
    header.push(`作品: ${title || "タイトル未設定"}${kindLabel ? `（${kindLabel}）` : ""}`);
  }
  if (context.channel) {
    header.push(`公開方法: ${context.channel === "browser" ? "ブラウザ版" : "デスクトップ版"}`);
  }
  if (context.compilerVersion) {
    header.push(`変換処理のバージョン: ${context.compilerVersion}`);
  }
  header.push(`変換できない問題: ${blockingCount}件 / 注意: ${warningCount}件`);

  const entries = ordered.map((problem, index) => {
    const lines = [
      `${index + 1}. [${problem.severity === "blocking" ? "変換できない問題" : "注意"}] ${problem.message}`,
      ...problem.places.map(
        (place) => `   ${place.label}: ${place.name}${place.id ? ` (${place.id})` : ""}`,
      ),
    ];
    if (problem.fieldPath) lines.push(`   項目: ${problem.fieldPath}`);
    lines.push(`   コード: ${problem.code}`);
    return lines.join("\n");
  });
  return [header.join("\n"), ...entries].join("\n\n");
}

/**
 * Reads the problem list a failed publish carries, without importing the class
 * that threw it.
 *
 * The compiler's error lives in the publish module, which the browser dialog
 * only loads on demand. The dialog recognises the failure by shape instead.
 */
export function readPublishProblems(
  error: unknown,
): { problems: PublishProblem[]; report: string } | null {
  if (!(error instanceof Error) || error.name !== "VisualCompilationError") return null;
  const candidate = error as Error & { problems?: unknown; detail?: unknown };
  if (!Array.isArray(candidate.problems) || typeof candidate.detail !== "string") {
    return null;
  }
  return {
    problems: candidate.problems as PublishProblem[],
    report: candidate.detail,
  };
}
