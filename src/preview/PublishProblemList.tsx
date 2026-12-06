import { useEffect, useId, useRef, useState } from "react";
import { Copy } from "lucide-react";
import {
  formatPublishProblemPlaces,
  type PublishProblem,
} from "../lib/visual-editor/publish-problems";

/**
 * The problems a browser publish found, listed where the author can read them
 * and copied as one block of text for a report.
 *
 * The list shows the names the Hierarchy and Inspector use. The copied text
 * adds IDs and diagnostic codes, which the author never needs to read but
 * whoever answers the report does. When the clipboard is unavailable the same
 * text appears in a field the author can select by hand, so a report never
 * depends on clipboard permission.
 *
 * A list of warnings alone says so: those do not stop the upload, and the
 * author decides whether to fix them first.
 */
export function PublishProblemList({
  problems,
  report,
}: {
  problems: readonly PublishProblem[];
  report: string;
}) {
  const [copyState, setCopyState] = useState<"idle" | "copied" | "failed">("idle");
  const fallbackField = useRef<HTMLTextAreaElement>(null);
  const titleId = useId();
  const blockingCount = problems.filter((problem) => problem.severity === "blocking").length;
  const warningCount = problems.length - blockingCount;

  useEffect(() => {
    if (copyState === "failed") fallbackField.current?.select();
  }, [copyState]);

  const copyReport = async () => {
    try {
      await navigator.clipboard.writeText(report);
      setCopyState("copied");
    } catch {
      setCopyState("failed");
    }
  };

  return <section aria-labelledby={titleId} className="space-y-2">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h3 id={titleId} className="text-xs font-semibold text-zinc-700">
        {blockingCount > 0
          ? `問題の一覧（変換できない問題 ${blockingCount}件${warningCount > 0 ? `・注意 ${warningCount}件` : ""}）`
          : `注意の一覧（${warningCount}件）`}
      </h3>
      <button type="button" onClick={() => void copyReport()} className="preview-button preview-button-light min-h-10 text-xs">
        <Copy size={13} aria-hidden="true" />
        {copyState === "copied" ? "コピーしました" : "問題の内容をコピー"}
      </button>
    </div>
    {copyState === "copied" ? <p role="status" className="sr-only">問題の内容をコピーしました。</p> : null}
    <ol className="max-h-72 space-y-2 overflow-y-auto rounded-lg border border-zinc-200 bg-zinc-50 p-2">
      {problems.map((problem, index) => <li key={index} className="space-y-1 rounded-md border border-zinc-200 bg-white p-2.5 text-xs leading-relaxed">
        <p className={problem.severity === "blocking" ? "font-semibold text-rose-700" : "font-semibold text-amber-800"}>
          {problem.severity === "blocking" ? "変換できない問題" : "注意"}
        </p>
        <p className="text-zinc-900">{problem.message}</p>
        {formatPublishProblemPlaces(problem).map((line, lineIndex) => <p key={lineIndex} className="break-all text-zinc-600">{line}</p>)}
      </li>)}
    </ol>
    {copyState === "failed" ? <div className="space-y-1">
      <p role="alert" className="text-xs text-rose-700">自動でコピーできませんでした。下の枠内のテキストを選択してコピーしてください。</p>
      <textarea ref={fallbackField} readOnly value={report} rows={6} aria-label="コピー用の問題の内容" className="w-full rounded-md border border-zinc-300 bg-white p-2 font-mono text-[11px] leading-5 text-zinc-800" />
    </div> : null}
    <p className="text-xs leading-relaxed text-zinc-500">
      {blockingCount > 0
        ? "この画面を閉じてHierarchyで該当するEntityを選び、Inspectorで修正してから、もう一度送信してください。"
        : "注意があってもアップロードできます。直す場合は、この画面を閉じてHierarchyで該当するEntityを選び、Inspectorで修正してください。"}
      直し方が分からないときは、コピーした内容を添えて報告してください。
    </p>
  </section>;
}
