import { useEffect, useMemo, useRef, useState } from "react";
import { Download, ExternalLink, Eye, EyeOff, Upload } from "lucide-react";
import { imageDataUrlToPng } from "../lib/project-thumbnail";
import { readBrowserFile, readBrowserUploadAttempt, writeBrowserUploadAttempt, clearBrowserUploadAttempt, type BrowserUploadAttempt } from "../lib/browser-project-storage";
import { tauri } from "../lib/tauri";
import {
  askBrowserToSaveXriftApiKey,
  canUseBrowserPasswordManager,
  readSavedXriftApiKey,
} from "../lib/visual-editor/browser-api-key";
import type { AssetManifest } from "../lib/visual-editor/asset-manifest";
import type { PrototypeVisualProject } from "../lib/visual-editor/prototype-project";
import type { XriftUploadResult } from "../lib/visual-editor/publish";
import {
  formatPublishProblemReport,
  publishProblemFromDiagnostic,
  readPublishProblems,
  sortPublishProblems,
  type PublishProblem,
} from "../lib/visual-editor/publish-problems";
import type { PublishReviewRequest, PublishReviewResult } from "../lib/visual-editor/publish-review";
import { listScriptAssets } from "../lib/visual-editor/scripting/script-files";
import { usePublishReview } from "../lib/visual-editor/use-publish-review";
import { PublishProblemList } from "./PublishProblemList";

type WebUploadState =
  | { phase: "review" }
  | { phase: "running"; label: string; percent: number; detail?: string }
  | { phase: "done"; result: XriftUploadResult }
  | { phase: "save-failed"; result: XriftUploadResult; message: string }
  /** `problems` and `report` are present when the project could not be converted. */
  | { phase: "failed"; message: string; problems?: PublishProblem[]; report?: string }
  | { phase: "needs-check"; message: string };

const DEFAULT_DESCRIPTION = "XRift Studioで制作するビジュアルプロジェクト";

function metadataReady(bundle: PrototypeVisualProject): boolean {
  const { title, description } = bundle.project.metadata;
  return Boolean(title.trim() && description.trim());
}

function hasSampleMetadata(bundle: PrototypeVisualProject): boolean {
  const { title, description } = bundle.project.metadata;
  return title.trim() === "新しいワールド" || title.trim() === "サンプルワールド" ||
    title.trim() === "新しいアイテム" || title.trim() === "サンプルアイテム" ||
    description.trim() === DEFAULT_DESCRIPTION ||
    description.trim() === "React Three FiberとRapierで作られたサンプルワールドです";
}

function uploadedContentId(result: XriftUploadResult): string {
  return result.itemId ?? result.worldId ?? result.contentId ?? "";
}

/**
 * Reads every Script Asset's source. One that cannot be read is left out, so
 * the compiler reports it by name instead of this failing without context.
 */
async function readScriptSources(projectPath: string, assets: AssetManifest): Promise<Record<string, string>> {
  const entries = await Promise.all(listScriptAssets(assets).map(async (asset) => {
    try {
      return [asset.id, await tauri.readTextFile(projectPath, asset.source.relativePath)] as const;
    } catch {
      return null;
    }
  }));
  return Object.fromEntries(entries.filter((entry): entry is readonly [string, string] => entry !== null));
}

/** One publish attempt. The API key lives only in this mounted dialog. */
export function WebUploadDialog({ bundle, projectPath, thumbnailRefreshKey, thumbnailCaptureBusy, thumbnailCaptureError, onCaptureThumbnail, onClose, onExport, onUploaded }: {
  bundle: PrototypeVisualProject;
  projectPath: string;
  thumbnailRefreshKey: number;
  thumbnailCaptureBusy: boolean;
  thumbnailCaptureError: string | null;
  onCaptureThumbnail: () => void;
  onClose: () => void;
  onExport: () => void;
  onUploaded: (bundle: PrototypeVisualProject, result: XriftUploadResult) => Promise<void>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const tokenInput = useRef<HTMLInputElement>(null);
  const [token, setToken] = useState("");
  const [showToken, setShowToken] = useState(false);
  const [canSaveWithBrowser, setCanSaveWithBrowser] = useState(canUseBrowserPasswordManager);
  const [savedKeyInUse, setSavedKeyInUse] = useState(false);
  const [credentialAction, setCredentialAction] = useState<"save" | "verify" | null>(null);
  const [credentialSaveRequested, setCredentialSaveRequested] = useState(false);
  const [credentialMessage, setCredentialMessage] = useState<string | null>(null);
  const tokenEdited = useRef(false);
  const [state, setState] = useState<WebUploadState>({ phase: "review" });
  const [attemptLoading, setAttemptLoading] = useState(true);
  const [thumbnail, setThumbnail] = useState<Uint8Array | null>(null);
  const [thumbnailUrl, setThumbnailUrl] = useState<string | null>(null);
  const [thumbnailLoading, setThumbnailLoading] = useState(true);
  const [thumbnailSaving, setThumbnailSaving] = useState(false);
  const [thumbnailError, setThumbnailError] = useState<string | null>(null);
  const running = state.phase === "running";
  const scrollArea = useRef<HTMLDivElement>(null);
  // スマートフォンでは入力欄だけで画面が埋まるため、送信結果が出たら見える位置まで移動する。
  useEffect(() => {
    if (state.phase === "done" || state.phase === "save-failed") scrollArea.current?.scrollTo({ top: 0 });
    else if (state.phase === "failed" || state.phase === "needs-check") scrollArea.current?.querySelector("[data-upload-outcome]")?.scrollIntoView({ block: "nearest" });
  }, [state.phase]);
  const credentialBusy = credentialAction !== null;
  const isWorld = bundle.project.projectKind === "world";
  const kind = bundle.project.projectKind;
  const contentLabel = isWorld ? "ワールド" : "アイテム";
  const scope = isWorld ? "write:worlds" : "write:items";
  const resultsUrl = isWorld ? "https://app.xrift.net/worlds" : "https://app.xrift.net";
  const resultsLabel = isWorld ? "ワールド一覧を開く" : "XRiftを開く";
  const complete = metadataReady(bundle);
  const sampleMetadata = hasSampleMetadata(bundle);
  const targetId = (isWorld ? bundle.project.lastPublication?.worldId : bundle.project.lastPublication?.itemId) ?? bundle.project.lastPublication?.contentId;
  // Scripts are checked against their current sources, like the upload does.
  const [scriptSources, setScriptSources] = useState<{ assets: AssetManifest; sources: Record<string, string> } | null>(null);
  useEffect(() => {
    let active = true;
    void readScriptSources(projectPath, bundle.assets).then((sources) => {
      if (active) setScriptSources({ assets: bundle.assets, sources });
    });
    return () => { active = false; };
  }, [projectPath, bundle.assets]);
  // The check the upload runs, started as the dialog opens so the author sees
  // what will not work before entering a key. The upload checks again on its
  // own; a failed or unfinished check here never blocks it.
  const reviewRequest = useMemo<PublishReviewRequest | null>(
    () => scriptSources?.assets === bundle.assets
      ? { bundle, scriptSources: scriptSources.sources, outputMode: "classic-runtime" }
      : null,
    [bundle, scriptSources],
  );
  const review = usePublishReview(reviewRequest);
  // The review worker only says which Scripts ship. Turning them into modules
  // and running XRift's code check needs Play's transpiler, which lives on the
  // page, so that part runs here once the review is back.
  const [scriptReview, setScriptReview] = useState<{
    result: PublishReviewResult;
    problems?: PublishProblem[];
    failed?: boolean;
  } | null>(null);
  useEffect(() => {
    const result = review.result;
    if (!result || !reviewRequest || result.scriptAssetIds.length === 0) return;
    let active = true;
    void import("../lib/visual-editor/web-script-review")
      .then(({ reviewWebScripts }) => reviewWebScripts({
        kind,
        documents: {
          project: reviewRequest.bundle.project,
          scenes: { [reviewRequest.bundle.scene.sceneId]: reviewRequest.bundle.scene },
          assets: reviewRequest.bundle.assets,
          prefabs: reviewRequest.bundle.prefabs,
          scriptSources: reviewRequest.scriptSources,
        },
        scriptAssetIds: result.scriptAssetIds,
        permissions: result.permissions,
      }))
      .then((problems) => { if (active) setScriptReview({ result, problems }); })
      .catch(() => { if (active) setScriptReview({ result, failed: true }); });
    return () => { active = false; };
  }, [review.result, reviewRequest, kind]);
  const currentScriptReview = review.result && scriptReview?.result === review.result ? scriptReview : null;
  const scriptReviewPending = Boolean(review.result && review.result.scriptAssetIds.length > 0 && !currentScriptReview);
  const reviewChecking = review.checking || reviewRequest === null || scriptReviewPending;
  const reviewFailed = review.failed || Boolean(currentScriptReview?.failed);
  const precheck = useMemo(() => {
    if (!review.result || scriptReviewPending) return null;
    const problems = sortPublishProblems([
      ...review.result.diagnostics.map(publishProblemFromDiagnostic),
      ...(currentScriptReview?.problems ?? []),
    ]);
    return {
      problems,
      report: formatPublishProblemReport(problems, {
        projectTitle: bundle.project.metadata.title,
        projectKind: kind,
        channel: "browser",
        compilerVersion: review.result.compilerVersion,
      }),
      blocking: problems.some((problem) => problem.severity === "blocking"),
    };
  }, [review.result, scriptReviewPending, currentScriptReview, bundle, kind]);
  const precheckBlocks = precheck?.blocking ?? false;

  useEffect(() => {
    dialog.current?.showModal();
    return () => dialog.current?.close();
  }, []);

  const heldAttemptMessage = (attempt: BrowserUploadAttempt) => {
    const target = attempt.targetId ? ` ${contentLabel}ID: ${attempt.targetId}` : "";
    return `前回の送信結果が未確認です。XRiftで公開状態を確認してください。${target}`;
  };

  useEffect(() => {
    let active = true;
    void readBrowserUploadAttempt(projectPath).then(attempt => {
      if (active && attempt) setState({ phase: "needs-check", message: heldAttemptMessage(attempt) });
    }).catch(() => {
      if (active) setState({ phase: "failed", message: "前回の送信記録を読み込めませんでした。公開画面を開き直してください。" });
    }).finally(() => { if (active) setAttemptLoading(false); });
    return () => { active = false; };
  }, [projectPath]);

  useEffect(() => {
    if (!canSaveWithBrowser) return;
    let active = true;
    void readSavedXriftApiKey().then((saved) => {
      if (active && saved && !tokenEdited.current) {
        setToken(saved);
        setSavedKeyInUse(true);
        setCredentialMessage("ブラウザのパスワード管理機能からキーを読み込みました。");
      }
    }).catch((error: unknown) => {
      if (active && error instanceof Error && (error.name === "NotSupportedError" || error.name === "SecurityError")) {
        setCanSaveWithBrowser(false);
      }
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    setThumbnailLoading(true);
    void readBrowserFile(projectPath, "public/thumbnail.png")
      .then((bytes) => { if (active) setThumbnail(bytes); })
      .catch((error: unknown) => {
        if (active && !(error instanceof Error && error.message.includes("見つかりません"))) {
          setThumbnailError("サムネイルを読み込めませんでした。もう一度選択してください。");
        }
      })
      .finally(() => { if (active) setThumbnailLoading(false); });
    return () => { active = false; };
  }, [projectPath, thumbnailRefreshKey]);

  useEffect(() => {
    if (!thumbnail) { setThumbnailUrl(null); return; }
    const url = URL.createObjectURL(new Blob([new Uint8Array(thumbnail).buffer], { type: "image/png" }));
    setThumbnailUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [thumbnail]);

  const close = () => { setToken(""); onClose(); };

  const chooseSavedKey = async () => {
    try {
      const saved = await readSavedXriftApiKey("required");
      if (saved) {
        tokenEdited.current = false;
        setToken(saved);
        setSavedKeyInUse(true);
        setCredentialMessage("ブラウザのパスワード管理機能からキーを読み込みました。");
      } else {
        setCredentialMessage("このサイト用の保存済みキーが見つかりませんでした。");
      }
    } catch {
      setCredentialMessage("保存済みキーを読み込めませんでした。手入力してください。");
    }
  };

  const saveCredential = async () => {
    if (!canSaveWithBrowser || credentialBusy || !token.trim()) return;
    setCredentialAction("save");
    setCredentialMessage("ブラウザにキーの保存を依頼しています。");
    try {
      await askBrowserToSaveXriftApiKey(token.trim());
      setCredentialSaveRequested(true);
      setCredentialMessage("ブラウザの保存確認で「保存」を選んでください。保存が終わったら「保存済みキーを確認」を押してください。");
    } catch (error) {
      if (error instanceof Error && (error.name === "NotSupportedError" || error.name === "SecurityError")) {
        setCanSaveWithBrowser(false);
        setCredentialMessage("このブラウザではパスワード管理機能への保存を利用できません。次回はキーを入力してください。");
      } else {
        setCredentialMessage("ブラウザに保存できませんでした。パスワード保存の設定を確認して、もう一度試してください。");
      }
    } finally {
      setCredentialAction(null);
    }
  };

  const verifyCredential = async () => {
    if (!canSaveWithBrowser || credentialBusy || !token.trim()) return;
    setCredentialAction("verify");
    setCredentialMessage("ブラウザで今回保存したキーを選んでください。");
    try {
      const saved = await readSavedXriftApiKey("required");
      if (saved === token.trim()) {
        setSavedKeyInUse(true);
        setToken("");
        setCredentialMessage("保存済みキーを確認しました。次回の公開時はブラウザからキーを選べます。");
      } else if (saved) {
        setCredentialMessage("今回使ったAPIキーと異なるキーが選ばれました。今回のキーをブラウザに保存し、もう一度確認してください。");
      } else {
        setCredentialMessage("保存済みキーを確認できませんでした。ブラウザで保存を完了してから、もう一度確認してください。");
      }
    } catch {
      setCredentialMessage("保存済みキーを読み込めませんでした。ブラウザの設定を確認して、もう一度確認してください。");
    } finally {
      setCredentialAction(null);
    }
  };

  const chooseThumbnail = async (file: File | undefined) => {
    if (!file || thumbnailSaving) return;
    setThumbnailSaving(true);
    setThumbnailError(null);
    const sourceUrl = URL.createObjectURL(file);
    try {
      const png = await imageDataUrlToPng(sourceUrl);
      await tauri.writeThumbnail(projectPath, png);
      setThumbnail(await readBrowserFile(projectPath, "public/thumbnail.png"));
    } catch (error) {
      setThumbnailError(error instanceof Error ? error.message : "サムネイルを保存できませんでした。");
    } finally {
      URL.revokeObjectURL(sourceUrl);
      setThumbnailSaving(false);
    }
  };

  const start = async () => {
    if (running || attemptLoading || (state.phase !== "review" && state.phase !== "failed")) return;
    if (!complete) {
      setState({ phase: "failed", message: "タイトルと説明が未入力です。「シーン設定」の「公開情報」から入力してください。" });
      return;
    }
    const submittedToken = (token || tokenInput.current?.value || "").trim();
    if (!submittedToken) {
      setState({ phase: "failed", message: `XRift APIキーを入力してください。XRiftの設定画面で${scope}権限を付けて発行できます。` });
      return;
    }
    setToken(submittedToken);
    tokenEdited.current = true;
    if (thumbnailLoading || thumbnailSaving) {
      setState({ phase: "failed", message: "サムネイルの処理が終わってから送信してください。" });
      return;
    }
    setShowToken(false);
    setCredentialMessage(null);
    setState({ phase: "running", label: "送信するファイルを準備しています", percent: 4 });
    let remoteStarted = false;
    let attemptWritten = false;
    let result: XriftUploadResult;
    try {
      const pending = await readBrowserUploadAttempt(projectPath);
      if (pending) {
        setState({ phase: "needs-check", message: heldAttemptMessage(pending) });
        return;
      }
      const attempt: BrowserUploadAttempt = { kind, startedAt: new Date().toISOString(), targetId };
      await writeBrowserUploadAttempt(projectPath, attempt);
      attemptWritten = true;
      const { loadRuntimeShell, uploadVisualProjectFromWeb } = await import("../lib/visual-editor/web-upload");
      const shellFiles = await loadRuntimeShell(undefined, undefined, kind, (completed, total) => {
        setState({ phase: "running", label: "公開用ファイルを準備しています",
          percent: 4 + Math.floor(completed / Math.max(1, total) * 8), detail: `${completed} / ${total} ファイル` });
      });
      // Read again at send time: what ships is what is saved now.
      const sources = await readScriptSources(projectPath, bundle.assets);
      // Play's transpiler and libraries turn the Scripts into modules; a
      // project without Scripts never loads them.
      const scriptCompiler = Object.keys(sources).length > 0
        ? (await import("../lib/script-modules")).createWebScriptCompiler()
        : undefined;
      result = await uploadVisualProjectFromWeb({
        kind,
        documents: {
          project: bundle.project,
          scenes: { [bundle.scene.sceneId]: bundle.scene },
          assets: bundle.assets,
          prefabs: bundle.prefabs,
          scriptSources: sources,
        },
        token: submittedToken,
        shellFiles,
        ...(scriptCompiler ? { scriptCompiler } : {}),
        thumbnail: thumbnail ?? undefined,
        ...(isWorld ? { worldId: targetId } : { itemId: targetId }),
        onRemoteCreated: (id) => writeBrowserUploadAttempt(projectPath, { ...attempt, targetId: id }),
        readAssetBytes: (relativePath) => readBrowserFile(projectPath, relativePath),
        report: (progress) => {
          if (progress.stage === "uploading" || progress.stage === "processing") remoteStarted = true;
          setState({ phase: "running", label: progress.label, percent: progress.percent ?? 0, detail: progress.detail });
        },
        signal: new AbortController().signal,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const retrySafe = error instanceof Error && "retrySafe" in error && error.retrySafe === true;
      if (attemptWritten && (!remoteStarted || retrySafe)) {
        try { await clearBrowserUploadAttempt(projectPath); }
        catch {
          setState({ phase: "needs-check", message: `${message} 送信保留の記録を解除できませんでした。公開状態を確認してから解除してください。` });
          return;
        }
      }
      const conversion = readPublishProblems(error);
      setState(remoteStarted && !retrySafe
        ? { phase: "needs-check", message }
        : { phase: "failed", message, ...(conversion ? { problems: conversion.problems, report: conversion.report } : {}) });
      return;
    }
    // Keep the key in this mounted dialog only so saving can be started by a
    // direct user action after the upload. close() discards it.
    if (!canSaveWithBrowser || savedKeyInUse) setToken("");
    try {
      await onUploaded(bundle, result);
      await clearBrowserUploadAttempt(projectPath);
      setState({ phase: "done", result });
    } catch (error) {
      setState({ phase: "save-failed", result, message: error instanceof Error ? error.message : String(error) });
    }
  };

  const retrySavingResult = async (result: XriftUploadResult) => {
    setState({ phase: "running", label: "公開結果をこのブラウザに保存しています", percent: 99 });
    try {
      await onUploaded(bundle, result);
      await clearBrowserUploadAttempt(projectPath);
      setState({ phase: "done", result });
    } catch (error) {
      setState({ phase: "save-failed", result, message: error instanceof Error ? error.message : String(error) });
    }
  };

  const releaseHeldAttempt = async () => {
    setState({ phase: "running", label: "送信保留を解除しています", percent: 0 });
    try {
      await clearBrowserUploadAttempt(projectPath);
      setState({ phase: "review" });
    } catch {
      setState({ phase: "needs-check", message: "送信保留を解除できませんでした。制作データを保存してから公開画面を開き直してください。" });
    }
  };

  return <dialog
    ref={dialog}
    aria-labelledby="web-upload-title"
    aria-busy={running || credentialBusy}
    className="preview-dialog-theme m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-lg flex-col overflow-hidden rounded-xl border border-zinc-200 bg-white p-0 text-zinc-900 shadow-2xl open:flex backdrop:bg-zinc-900/45"
    onKeyDown={(event) => event.stopPropagation()}
    onCancel={(event) => { event.preventDefault(); if (!running && !credentialBusy) close(); }}
  >
    <h2 id="web-upload-title" className="shrink-0 border-b border-zinc-200 px-5 py-4 text-base font-semibold">XRiftへ公開</h2>
    <div ref={scrollArea} className="min-h-0 space-y-4 overflow-y-auto px-5 py-4 text-sm">
      {state.phase !== "done" && state.phase !== "save-failed" ? <>
        <section aria-label="公開する作品" className="space-y-2 rounded-lg border border-zinc-200 bg-zinc-50 p-3">
          <p className="text-xs font-semibold text-zinc-500">公開する作品</p>
          <p className="font-semibold text-zinc-900">{bundle.project.metadata.title || "タイトル未設定"}</p>
          <p className="text-xs leading-relaxed text-zinc-600">{bundle.project.metadata.description || "説明未設定"}</p>
          <p className="break-all text-xs text-zinc-500">{state.phase === "needs-check" ? "送信結果を確認するまで、新しい送信は保留します。" : targetId ? `更新先: ${targetId}` : `新しい${contentLabel}として送信`}</p>
        </section>
        {!complete ? <p role="alert" className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs leading-relaxed text-amber-900">タイトルと説明が未入力です。一度閉じて「シーン設定」の「公開情報」から入力してください。</p> : null}
        {complete && sampleMetadata ? <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs leading-relaxed text-amber-900">タイトルまたは説明が初期値のままです。このまま送信もできますが、作品に合わせて変更したい場合は「シーン設定」の「公開情報」から編集してください。</p> : null}
        <section className="space-y-2">
          <p className="text-xs font-semibold text-zinc-700">サムネイル</p>
          {thumbnailUrl ? <img src={thumbnailUrl} alt="公開用サムネイル" className="max-h-40 w-full rounded-lg border border-zinc-200 bg-zinc-100 object-contain" /> : <p className="rounded-lg border border-dashed border-zinc-300 p-3 text-xs text-zinc-600">サムネイルは未設定です。このまま送信することもできます。</p>}
          <div className="flex flex-wrap gap-2">
          <button type="button" onClick={onCaptureThumbnail} disabled={running || thumbnailCaptureBusy || thumbnailSaving} className="preview-button preview-button-light min-h-10 text-xs disabled:opacity-50">{thumbnailCaptureBusy ? "シーンを撮影中…" : "シーンから撮影"}</button>
          <label className="preview-button preview-button-light inline-flex min-h-10 cursor-pointer text-xs">
            {thumbnailSaving ? "画像を保存中…" : thumbnail ? "画像を変更" : "画像を選ぶ"}
            <input type="file" accept="image/png,image/jpeg,image/webp,image/avif" className="sr-only" disabled={running || thumbnailSaving} onChange={(event) => { void chooseThumbnail(event.currentTarget.files?.[0]); event.currentTarget.value = ""; }} />
          </label>
          </div>
          {thumbnailCaptureError ? <p role="alert" className="text-xs text-rose-700">{thumbnailCaptureError}</p> : null}
          {thumbnailError ? <p role="alert" className="text-xs text-rose-700">{thumbnailError}</p> : null}
        </section>
        <section className="space-y-2 border-t border-zinc-200 pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label htmlFor="web-upload-token" className="text-xs font-semibold text-zinc-700">XRift APIキー</label>
            <a href="https://app.xrift.net/settings" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs font-medium text-brand-600 underline underline-offset-2">設定画面で取得 <ExternalLink size={12} aria-hidden="true" /></a>
          </div>
          <form onSubmit={(event) => event.preventDefault()} className="flex items-center gap-2">
            <input ref={tokenInput} id="web-upload-token" type={showToken ? "text" : "password"} value={token} onChange={(event) => { tokenEdited.current = true; setSavedKeyInUse(false); setToken(event.target.value); setCredentialMessage(null); }} placeholder="xrift_sk_..." autoComplete="current-password" spellCheck={false} disabled={running} className="min-h-11 min-w-0 flex-1 rounded-md border border-zinc-300 px-3 font-mono text-sm focus-visible:border-brand-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-100" />
            <button type="button" onClick={() => setShowToken(!showToken)} disabled={running} aria-label={showToken ? "APIキーを隠す" : "APIキーを表示"} className="flex min-h-11 min-w-11 items-center justify-center rounded-md border border-zinc-300 text-zinc-600 disabled:opacity-50">{showToken ? <EyeOff size={16} /> : <Eye size={16} />}</button>
          </form>
          <p className="text-xs leading-relaxed text-zinc-500">XRiftの設定画面で<code>{scope}</code>権限を付けて発行してください。キーはプロジェクトデータやブラウザのローカル領域には保存されません。</p>
          {canSaveWithBrowser ? <div className="space-y-2 rounded-lg border border-zinc-200 bg-zinc-50 p-3 text-xs text-zinc-700">
            <p className="leading-relaxed text-zinc-600">送信が完了したら、この画面からブラウザのパスワード管理機能へキーを保存できます。保存と端末間の同期はブラウザの設定に従います。</p>
            {!token ? <button type="button" onClick={() => void chooseSavedKey()} disabled={running} className="font-medium text-brand-600 underline underline-offset-2 disabled:opacity-50">保存済みキーを選ぶ</button> : null}
          </div> : null}
          {credentialMessage ? <p role="status" className="text-xs text-zinc-600">{credentialMessage}</p> : null}
        </section>
        <section aria-label="公開前のチェック" className="space-y-2 border-t border-zinc-200 pt-4">
          <p className="text-xs font-semibold text-zinc-700">公開前のチェック</p>
          {reviewChecking ? <p role="status" className="text-xs text-zinc-500">作品をチェックしています…</p> : null}
          {reviewFailed ? <p className="text-xs leading-relaxed text-zinc-500">チェックを完了できませんでした。アップロード時にもう一度確認します。</p> : null}
          {precheck && precheck.problems.length === 0 && !reviewFailed ? <p className="text-xs text-zinc-600">問題は見つかりませんでした。</p> : null}
          {precheck && precheck.problems.length > 0 && !(state.phase === "failed" && state.problems?.length)
            ? <PublishProblemList key={precheck.report} problems={precheck.problems} report={precheck.report} />
            : null}
        </section>
        <section aria-label="作品ファイルの保存" className="space-y-2 rounded-lg border border-sky-200 bg-sky-50 p-3 text-xs leading-relaxed text-sky-950">
          <p className="font-semibold">作品をファイルにも保存しておきましょう</p>
          <p>ブラウザ版の作品は、このブラウザの中に保存されています。ブラウザのデータを消去すると作品も消えてしまうため、アップロードの前後に.xriftstudioファイルとして書き出して、手元に保存してください。</p>
          <button type="button" onClick={onExport} disabled={running} className="preview-button preview-button-light min-h-10 text-xs disabled:opacity-50"><Download size={13} aria-hidden="true" />プロジェクトを書き出す</button>
        </section>
      </> : null}
      {state.phase === "done" || state.phase === "save-failed" ? <div className="space-y-2 rounded-lg border border-zinc-200 bg-zinc-50 p-3">
        <p className="font-semibold">{state.phase === "done" ? "XRiftへのファイル送信が完了しました" : "ファイル送信は完了しました"}</p>
        <p className="break-all text-xs text-zinc-600">{contentLabel}ID: {uploadedContentId(state.result)}</p>
        {state.result.versionNumber !== undefined ? <p className="text-xs text-zinc-600">バージョン: {state.result.versionNumber}</p> : null}
        {state.phase === "save-failed" ? <p role="alert" className="text-xs leading-relaxed text-rose-700">公開結果をこのブラウザに保存できませんでした（{state.message}）。同じ{contentLabel}を再送せず、まず保存をやり直してください。</p> : <p className="text-xs text-zinc-500">XRiftの{isWorld ? "マイワールド" : "マイアイテム"}で、送信した{contentLabel}が{isWorld ? "再生" : "使用"}できる状態か確認してください。</p>}
        {canSaveWithBrowser && !savedKeyInUse && token ? <div className="flex flex-wrap gap-2">
          {credentialSaveRequested ? <button type="button" onClick={() => void verifyCredential()} disabled={credentialBusy} className="preview-button preview-button-light min-h-10 text-xs disabled:opacity-50">{credentialAction === "verify" ? "保存済みキーを確認中…" : "保存済みキーを確認"}</button> : null}
          <button type="button" onClick={() => void saveCredential()} disabled={credentialBusy} className="preview-button preview-button-light min-h-10 text-xs disabled:opacity-50">{credentialAction === "save" ? "保存を依頼中…" : credentialSaveRequested ? "保存をもう一度依頼" : "APIキーをブラウザに保存"}</button>
        </div> : null}
        {credentialMessage ? <p role="status" className="text-xs text-zinc-600">{credentialMessage}</p> : null}
        <section aria-label="作品ファイルの保存" className="space-y-2 rounded-lg border border-sky-200 bg-sky-50 p-3 text-xs leading-relaxed text-sky-950">
          <p className="font-semibold">作品を.xriftstudioファイルに書き出してください</p>
          <p>作業が終わったら、作品をファイルに書き出して手元に保存しておきましょう。ブラウザのデータを消去すると、このブラウザに保存された作品は消えてしまいます。</p>
          <button type="button" onClick={onExport} className="preview-button preview-button-primary min-h-10 text-xs"><Download size={13} aria-hidden="true" />プロジェクトを書き出す</button>
        </section>
        <p className="text-xs text-zinc-500">この画面を閉じると制作画面に戻ります。</p>
        <a className="preview-button preview-button-light inline-flex min-h-10 text-xs" href={resultsUrl} target="_blank" rel="noreferrer">{resultsLabel} <ExternalLink size={13} aria-hidden="true" /></a>
      </div> : null}
      {state.phase === "failed" ? <p data-upload-outcome role="alert" className="scroll-my-4 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs leading-relaxed text-rose-700">{state.message}</p> : null}
      {state.phase === "failed" && state.problems && state.problems.length > 0 && state.report
        ? <PublishProblemList key={state.report} problems={state.problems} report={state.report} />
        : null}
      {state.phase === "needs-check" ? <div data-upload-outcome role="alert" className="scroll-my-4 space-y-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs leading-relaxed text-amber-900"><p>{state.message}</p><p>送信結果を確認できません。XRiftの{isWorld ? "マイワールド" : "マイアイテム"}で公開状態を確かめてください。結果が分かるまで再送しないでください。</p><a href={resultsUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 underline">{resultsLabel} <ExternalLink size={12} aria-hidden="true" /></a></div> : null}
      {state.phase === "needs-check" ? <p className="text-xs leading-relaxed text-zinc-600">XRiftで公開されていないことを確認した場合だけ、送信保留を解除してやり直してください。</p> : null}
    </div>
    {running ? <div role="status" className="shrink-0 space-y-2 border-t border-zinc-200 bg-white px-5 py-3">
      <p className="text-sm font-semibold">{state.label}</p>
      <div role="progressbar" aria-valuenow={state.percent} aria-valuemin={0} aria-valuemax={100} aria-label="公開の進捗" className="h-2 overflow-hidden rounded-full bg-zinc-100"><div className="h-full bg-brand-600 transition-[width]" style={{ width: `${state.percent}%` }} /></div>
      {state.detail ? <p className="line-clamp-2 break-all text-xs text-zinc-500">{state.detail}</p> : null}
    </div> : null}
    <div className="flex shrink-0 flex-wrap justify-end gap-2 border-t border-zinc-200 bg-white px-5 py-3">
      <button type="button" onClick={close} disabled={running || credentialBusy} className="preview-button preview-button-light min-h-11 disabled:opacity-50">{state.phase === "done" || complete ? "閉じる" : "編集に戻る"}</button>
      {state.phase === "save-failed" ? <button type="button" onClick={() => void retrySavingResult(state.result)} className="preview-button preview-button-primary min-h-11">公開結果を保存し直す</button> : null}
      {state.phase === "needs-check" ? <button type="button" onClick={() => void releaseHeldAttempt()} className="preview-button preview-button-light min-h-11">未公開を確認して送信保留を解除</button> : null}
      {state.phase === "review" || state.phase === "failed" ? <button type="button" onClick={() => void start()} disabled={attemptLoading || precheckBlocks} className="preview-button preview-button-primary min-h-11 disabled:opacity-50"><Upload size={15} aria-hidden="true" />{targetId ? `この${contentLabel}を更新` : `${contentLabel}をアップロード`}</button> : null}
    </div>
  </dialog>;
}
