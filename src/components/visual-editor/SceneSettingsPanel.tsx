import { GuideLink } from "../guide/GuideLink";
import { useCallback, useEffect, useState, type DragEvent, type ReactNode } from "react";
import { ChevronDown, ChevronUp, CheckCircle2, ImagePlus, X } from "lucide-react";
import { ThumbnailEditor } from "../ThumbnailEditor";
import { tauri } from "../../lib/tauri";
import { PROJECT_THUMBNAIL_CHANGED_EVENT } from "../../lib/project-thumbnail";
import {
  isEnvironmentTextureAsset,
  isSkyShaderMaterialAsset,
  resolveSceneSettings,
  resolveSkyShaderMaterial,
  type AssetManifest,
  type ScenePostEffectOrderId,
  type ScenePostprocessingSettings,
  type SceneDocument,
  type SceneSettings,
  type VisualProjectKind,
  type VisualProjectMetadata,
} from "../../lib/visual-editor";
import {
  clearEditorDragData,
  hasEditorDragData,
  readEditorDragData,
} from "./editor-drag-data";
import { SKYBOX_DRAG_MIME, TEXTURE_DRAG_MIME } from "./types";
import { ScrubNumberInput } from "./ScrubNumberInput";

type SceneSettingsInspectorProps = {
  scene: SceneDocument;
  assets: AssetManifest;
  metadata: VisualProjectMetadata;
  projectKind: VisualProjectKind;
  projectPath?: string;
  readOnly: boolean;
  onChange: (settings: SceneSettings) => void;
  onMetadataChange: (metadata: Pick<VisualProjectMetadata, "title" | "description">) => void;
  onThumbnailChanged: () => void;
  /** Opens an Asset in the Inspector, used to reach a sky shader's uniforms. */
  onOpenAsset: (assetId: string) => void;
};

function Section({
  title,
  reading,
  description,
  children,
}: {
  title: string;
  reading?: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <section className="rounded-md border border-slate-200 bg-white shadow-sm">
      <div className="border-b border-slate-100 px-3 py-2.5">
        <h3 className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-[13px] font-semibold text-slate-800">
          <span lang={reading ? "en" : undefined}>{title}</span>
          {reading ? <span lang="ja" className="text-[11px] font-normal text-slate-500">{reading}</span> : null}
        </h3>
        {description ? (
          <p className="mt-0.5 text-[11px] leading-4 text-slate-500">{description}</p>
        ) : null}
      </div>
      <div className="space-y-2.5 p-3">{children}</div>
    </section>
  );
}

function Toggle({
  label,
  description,
  title,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  description?: string;
  title?: string;
  checked: boolean;
  disabled: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label
      title={title}
      className="flex cursor-pointer items-start justify-between gap-3"
    >
      <span>
        <span className="block text-xs font-medium text-slate-700">{label}</span>
        {description ? <span className="block text-[11px] leading-4 text-slate-500">{description}</span> : null}
      </span>
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.currentTarget.checked)}
        className="mt-0.5 h-4 w-4 rounded border-slate-300 text-violet-600 focus:ring-violet-500 disabled:cursor-not-allowed"
      />
    </label>
  );
}

/**
 * One post effect in the pipeline list.
 *
 * The order is the point: bloom and grading each work on what the pass before
 * them produced, so a row carries its position, its own switch, and the moves
 * that change that position — rather than sitting in a flat list of toggles
 * that hides which one runs first.
 */
function PostEffectLayer({
  position,
  label,
  reading,
  description,
  enabled,
  disabled,
  onToggle,
  onMoveUp,
  onMoveDown,
  fixedNote,
  children,
}: {
  position: number;
  label: string;
  reading?: string;
  description: string;
  enabled: boolean;
  /** Post effects are off entirely, or the Scene is read-only. */
  disabled: boolean;
  onToggle: (enabled: boolean) => void;
  /** Absent when this layer cannot move, which the note explains. */
  onMoveUp?: () => void;
  onMoveDown?: () => void;
  fixedNote?: string;
  children?: ReactNode;
}) {
  const moveButton = (
    direction: "up" | "down",
    onMove: (() => void) | undefined,
  ) => {
    const Icon = direction === "up" ? ChevronUp : ChevronDown;
    const title = direction === "up" ? `${label}を1つ前へ` : `${label}を1つ後ろへ`;
    return (
      <button
        type="button"
        title={title}
        aria-label={title}
        disabled={disabled || !onMove}
        onClick={() => onMove?.()}
        className="rounded border border-slate-200 p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-800 disabled:cursor-not-allowed disabled:border-slate-100 disabled:text-slate-300 disabled:hover:bg-transparent"
      >
        <Icon size={13} aria-hidden="true" />
      </button>
    );
  };
  return (
    <li className="rounded-md border border-slate-200 bg-white">
      <div className="flex items-start gap-2 px-2.5 py-2">
        <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded bg-slate-100 text-[11px] font-semibold text-slate-600">
          {position}
        </span>
        <label className="flex min-w-0 flex-1 cursor-pointer items-start gap-2">
          <input
            type="checkbox"
            aria-label={`${label}を有効にする`}
            checked={enabled}
            disabled={disabled}
            onChange={(event) => onToggle(event.currentTarget.checked)}
            className="mt-0.5 h-4 w-4 rounded border-slate-300 text-violet-600 focus:ring-violet-500 disabled:cursor-not-allowed"
          />
          <span>
            <span className="flex flex-wrap items-baseline gap-x-2 text-xs font-medium text-slate-700">
              <span lang={reading ? "en" : undefined}>{label}</span>
              {reading ? <span lang="ja" className="text-[11px] font-normal text-slate-500">{reading}</span> : null}
            </span>
            <span className="block text-[11px] leading-4 text-slate-500">{description}</span>
            {fixedNote ? (
              <span className="mt-0.5 block text-[11px] leading-4 text-slate-400">{fixedNote}</span>
            ) : null}
          </span>
        </label>
        <span className="flex shrink-0 gap-1">
          {moveButton("up", onMoveUp)}
          {moveButton("down", onMoveDown)}
        </span>
      </div>
      {children ? (
        <div className="space-y-2.5 border-t border-slate-100 px-2.5 py-2">{children}</div>
      ) : null}
    </li>
  );
}

function ColorField({
  label,
  value,
  disabled,
  onChange,
}: {
  label: string;
  value: string;
  disabled: boolean;
  onChange: (value: string) => void;
}) {
  return (
    <label className="flex items-center justify-between gap-3">
      <span className="text-xs font-medium text-slate-700">{label}</span>
      <span className="flex items-center gap-2">
        <input
          type="color"
          aria-label={`${label}の色`}
          value={value}
          disabled={disabled}
          onChange={(event) => onChange(event.currentTarget.value)}
          className="h-7 w-9 cursor-pointer rounded border border-slate-300 bg-white p-0.5 disabled:cursor-not-allowed"
        />
        <code className="w-[58px] text-right text-[11px] text-slate-500">{value}</code>
      </span>
    </label>
  );
}

function NumberField({
  label,
  description,
  ariaLabel,
  value,
  min,
  max,
  step,
  scrubStep,
  disabled,
  onChange,
}: {
  label: string;
  description?: string;
  ariaLabel?: string;
  value: number;
  min?: number;
  max?: number;
  step?: number;
  scrubStep?: number;
  disabled: boolean;
  onChange: (value: number) => void;
}) {
  return (
    <label className="flex items-start justify-between gap-3">
      <span className="min-w-0">
        <span className="block text-xs font-medium text-slate-700">{label}</span>
        {description ? <span className="mt-0.5 block text-[11px] leading-4 text-slate-500">{description}</span> : null}
      </span>
      <ScrubNumberInput
        value={value}
        min={min}
        max={max}
        step={step}
        scrubStep={scrubStep}
        disabled={disabled}
        ariaLabel={ariaLabel ?? label}
        scrubLabel={label}
        onChange={onChange}
        size="sm"
        wrapperClassName="w-24 shrink-0"
      />
    </label>
  );
}

function MetadataField({
  label,
  value,
  multiline = false,
  maxLength,
  disabled,
  onChange,
}: {
  label: string;
  value: string;
  multiline?: boolean;
  maxLength: number;
  disabled: boolean;
  onChange: (value: string) => void;
}) {
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);

  const commit = () => {
    const next = draft.trim();
    setDraft(next);
    if (next !== value) onChange(next);
  };
  const commonClassName =
    "w-full rounded border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-800 outline-none placeholder:text-slate-400 focus:border-violet-500 focus:ring-2 focus:ring-violet-100 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400";

  return (
    <label className="block">
      <span className="mb-1 block text-xs font-medium text-slate-700">{label}</span>
      {multiline ? (
        <textarea
          value={draft}
          rows={4}
          maxLength={maxLength}
          disabled={disabled}
          onChange={(event) => setDraft(event.currentTarget.value)}
          onBlur={commit}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              setDraft(value);
              event.currentTarget.blur();
            }
          }}
          className={`${commonClassName} min-h-20 resize-y leading-5`}
        />
      ) : (
        <input
          type="text"
          value={draft}
          maxLength={maxLength}
          disabled={disabled}
          onChange={(event) => setDraft(event.currentTarget.value)}
          onBlur={commit}
          onKeyDown={(event) => {
            if (event.key === "Enter") event.currentTarget.blur();
            if (event.key === "Escape") {
              setDraft(value);
              event.currentTarget.blur();
            }
          }}
          className={commonClassName}
        />
      )}
    </label>
  );
}

function SkyboxProjectionField({
  value,
  disabled,
  onChange,
}: {
  value: SceneSettings["skybox"]["projection"];
  disabled: boolean;
  onChange: (value: SceneSettings["skybox"]["projection"]) => void;
}) {
  const descriptions: Record<SceneSettings["skybox"]["projection"], string> = {
    infinite: "移動しても遠ざからない、無限遠の背景です。",
    box: "箱に投影します。底面の高さは位置Yです。",
    dome: "底が平らなドームへ投影します。地面の位置に合わせて調整できます。",
  };
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-medium text-slate-700">Projection（投影方式）</span>
      <select
        value={value}
        disabled={disabled}
        onChange={(event) =>
          onChange(
            event.currentTarget.value as SceneSettings["skybox"]["projection"],
          )
        }
        className="h-8 w-full rounded border border-slate-300 bg-white px-2 text-xs text-slate-800 outline-none focus:border-violet-500 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400"
      >
        <option value="infinite">Infinite（無限遠）</option>
        <option value="box">Box（箱型）</option>
        <option value="dome">Dome（半球型）</option>
      </select>
      <span className="mt-1 block text-[11px] leading-4 text-slate-500">
        {descriptions[value]}
      </span>
    </label>
  );
}

function VectorAxisInput({
  axis,
  value,
  min,
  step,
  disabled,
  onChange,
}: {
  axis: "X" | "Y" | "Z";
  value: number;
  min?: number;
  step: number;
  disabled: boolean;
  onChange: (value: number) => void;
}) {
  return (
    <label className="min-w-0">
      <span className="mb-0.5 block text-[10px] font-semibold text-slate-500">
        {axis}
      </span>
      <ScrubNumberInput
        value={value}
        min={min}
        step={step}
        disabled={disabled}
        ariaLabel={`${axis}軸`}
        scrubLabel={`${axis}軸`}
        onChange={onChange}
        size="sm"
        compact
      />
    </label>
  );
}

function Vector3Field({
  label,
  description,
  value,
  min,
  step = 0.1,
  disabled,
  onChange,
}: {
  label: string;
  description?: string;
  title?: string;
  value: [number, number, number];
  min?: number;
  step?: number;
  disabled: boolean;
  onChange: (value: [number, number, number]) => void;
}) {
  return (
    <fieldset>
      <legend className="text-xs font-medium text-slate-700">{label}</legend>
      {description ? (
        <p className="mt-0.5 text-[11px] leading-4 text-slate-500">{description}</p>
      ) : null}
      <div className="mt-1 grid grid-cols-3 gap-1.5">
        {(["X", "Y", "Z"] as const).map((axis, index) => (
          <VectorAxisInput
            key={axis}
            axis={axis}
            value={value[index]}
            min={min}
            step={step}
            disabled={disabled}
            onChange={(next) => {
              const updated: [number, number, number] = [...value];
              updated[index] = next;
              onChange(updated);
            }}
          />
        ))}
      </div>
    </fieldset>
  );
}

function ThumbnailDialog({
  projectPath,
  projectKind,
  onClose,
  onChanged,
}: {
  projectPath: string;
  projectKind: VisualProjectKind;
  onClose: () => void;
  onChanged: () => void;
}) {
  return (
    <div
      data-app-modal-backdrop
      className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/30 p-5 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="サムネイルを編集"
      onPointerDown={onClose}
    >
      <div
        data-app-modal-surface
        className="flex h-[min(640px,calc(100dvh-1.5rem))] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl"
        onPointerDown={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">サムネイル</h2>
            <p className="mt-0.5 text-[11px] text-slate-500">一覧と公開情報に使う画像を設定します</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="サムネイル設定を閉じる"
            title="サムネイル設定を閉じる"
            className="rounded p-1.5 text-slate-500 hover:bg-slate-200 hover:text-slate-800"
          >
            <X size={15} aria-hidden="true" />
          </button>
        </div>
        <div className="min-h-0 flex-1">
          <ThumbnailEditor
            projectPath={projectPath}
            projectKind={projectKind}
            onChanged={onChanged}
          />
        </div>
      </div>
    </div>
  );
}

function SkyboxImageField({
  assets,
  imageAssetId,
  disabled,
  onChange,
}: {
  assets: AssetManifest;
  imageAssetId: string | undefined;
  disabled: boolean;
  onChange: (imageAssetId: string | undefined) => void;
}) {
  const skyboxes = Object.values(assets.assets).filter(
    (asset) =>
      (asset.kind === "skybox" || asset.kind === "texture") &&
      asset.source.kind === "project",
  );
  const assigned = imageAssetId ? assets.assets[imageAssetId] : undefined;
  const canDrop = (event: DragEvent<HTMLDivElement>) =>
    !disabled &&
    (hasEditorDragData(event.dataTransfer, SKYBOX_DRAG_MIME) ||
      hasEditorDragData(event.dataTransfer, TEXTURE_DRAG_MIME));

  return (
    <div className="space-y-2">
      <label className="block">
        <span className="mb-1 block text-xs font-medium text-slate-700">Skybox Texture（360度の背景画像）</span>
        <select
          value={imageAssetId ?? ""}
          disabled={disabled || skyboxes.length === 0}
          onChange={(event) => onChange(event.currentTarget.value || undefined)}
          className="h-8 w-full rounded border border-slate-300 bg-white px-2 text-xs text-slate-800 outline-none focus:border-violet-500 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400"
        >
          <option value="">なし</option>
          {skyboxes.map((skybox) => (
            <option key={skybox.id} value={skybox.id}>
              {skybox.name}
              {isEnvironmentTextureAsset(skybox) ? "（HDRIテクスチャ）" : "（画像テクスチャ）"}
            </option>
          ))}
        </select>
      </label>
      <p className="text-[11px] leading-4 text-slate-500">
        360度ペイントなどのPNG / JPEGを「Assets → ファイルから素材を追加」で取り込み、ここで選びます。横:縦が2:1の全天球画像（Equirectangular）を使ってください。HDR / EXRにも対応しています。
      </p>
      <div
        className={`rounded border border-dashed px-2.5 py-2 text-xs leading-4 transition-colors ${
          disabled
            ? "border-slate-200 bg-slate-50 text-slate-400"
            : "border-slate-300 bg-slate-50 text-slate-600 hover:border-violet-400 hover:bg-violet-50"
        }`}
        onDragOverCapture={(event) => {
          if (!canDrop(event)) return;
          event.preventDefault();
          event.dataTransfer.dropEffect = "copy";
        }}
        onDropCapture={(event) => {
          if (!canDrop(event)) return;
          event.preventDefault();
          event.stopPropagation();
          const nextAssetId =
            readEditorDragData(event.dataTransfer, SKYBOX_DRAG_MIME) ||
            readEditorDragData(event.dataTransfer, TEXTURE_DRAG_MIME);
          clearEditorDragData();
          const dropped = assets.assets[nextAssetId];
          if (
            (dropped?.kind === "skybox" || dropped?.kind === "texture") &&
            dropped.source.kind === "project"
          ) onChange(nextAssetId);
        }}
      >
        {(assigned?.kind === "skybox" || assigned?.kind === "texture") && assigned.source.kind === "project"
          ? "Assetsから別のテクスチャをドロップして変更できます。"
          : imageAssetId
            ? "設定した画像がAssetsに見つかりません。別のテクスチャを選んでください。"
            : "取り込んだ画像をAssetsからここへドロップすることもできます。"}
      </div>
    </div>
  );
}

/**
 * Assigns a Custom Shader Material to the sky. The shader draws the background
 * instead of the gradient or the Skybox image, so this control also says which
 * gradient values it is currently overriding and where to retune the shader.
 */
function SkyShaderField({
  assets,
  materialAssetId,
  disabled,
  onChange,
  onOpenAsset,
}: {
  assets: AssetManifest;
  materialAssetId: string | undefined;
  disabled: boolean;
  onChange: (materialAssetId: string | undefined) => void;
  onOpenAsset: (assetId: string) => void;
}) {
  const candidates = Object.values(assets.assets).filter(isSkyShaderMaterialAsset);
  const resolution = resolveSkyShaderMaterial(assets, materialAssetId);

  return (
    <div className="space-y-2">
      <label className="block">
        <span className="mb-1 block text-xs font-medium text-slate-700">
          Skybox Shader
        </span>
        <select
          value={materialAssetId ?? ""}
          disabled={disabled || (candidates.length === 0 && !materialAssetId)}
          onChange={(event) => onChange(event.currentTarget.value || undefined)}
          className="h-8 w-full rounded border border-slate-300 bg-white px-2 text-xs text-slate-800 outline-none focus:border-violet-500 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400"
        >
          <option value="">使用しない</option>
          {candidates.map((material) => (
            <option key={material.id} value={material.id}>
              {material.name}
            </option>
          ))}
        </select>
      </label>
      {resolution.status === "ready" ? (
        <div className="rounded border border-slate-200 bg-slate-50 px-2.5 py-2 text-[11px] leading-4 text-slate-600">
          <p>
            Skybox Textureより優先して背景を描きます。
          </p>
          <button
            type="button"
            onClick={() => onOpenAsset(resolution.asset.id)}
            className="mt-1.5 rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
          >
            {resolution.asset.name}を編集
          </button>
        </div>
      ) : resolution.status === "unavailable" ? (
        <p className="rounded border border-amber-200 bg-amber-50 px-2.5 py-2 text-[11px] leading-4 text-amber-800">
          {resolution.reason}。代わりにSkybox Textureまたはグラデーションを使います。
        </p>
      ) : (
        <p className="rounded border border-dashed border-slate-300 bg-slate-50 px-2.5 py-2 text-[11px] leading-4 text-slate-600">
          {candidates.length === 0
            ? "「アセットストア → Skybox Shader」で追加できます。"
            : "Skybox Shaderを使わない場合は、Skybox Textureまたはグラデーションを表示します。"}
        </p>
      )}
    </div>
  );
}

/** Content for the right Inspector view; it intentionally has no modal shell. */
export function SceneSettingsInspector({
  scene,
  assets,
  metadata,
  projectKind,
  projectPath,
  readOnly,
  onChange,
  onMetadataChange,
  onThumbnailChanged,
  onOpenAsset,
}: SceneSettingsInspectorProps) {
  const [thumbnailOpen, setThumbnailOpen] = useState(false);
  const [thumbnailPreview, setThumbnailPreview] = useState<string | null>(null);
  const [thumbnailLoading, setThumbnailLoading] = useState(Boolean(projectPath));
  const [thumbnailError, setThumbnailError] = useState<string | null>(null);
  const settings = resolveSceneSettings(scene.settings);
  const update = (next: SceneSettings) => onChange(next);
  const post = settings.postprocessing;
  const updatePostprocessing = (patch: Partial<ScenePostprocessingSettings>) =>
    update({ ...settings, postprocessing: { ...post, ...patch } });
  /** The quick switch: every layer at once, without the master compositor. */
  const setPostEffectLayersEnabled = (enabled: boolean) =>
    updatePostprocessing({
      ao: { ...post.ao, enabled },
      bloom: { ...post.bloom, enabled },
      grading: { ...post.grading, enabled },
    });
  const movePostEffectLayer = (id: ScenePostEffectOrderId, offset: -1 | 1) => {
    const order = [...post.order];
    const index = order.indexOf(id);
    const target = index + offset;
    if (index < 0 || target < 0 || target >= order.length) return;
    order[index] = order[target];
    order[target] = id;
    updatePostprocessing({ order });
  };
  const postLayersDisabled = readOnly || !post.enabled;
  const everyPostLayerEnabled =
    post.ao.enabled && post.bloom.enabled && post.grading.enabled;
  const everyPostLayerDisabled =
    !post.ao.enabled && !post.bloom.enabled && !post.grading.enabled;
  const disabledHint = readOnly
    ? "設定を変更するには動作確認を停止してください"
    : undefined;
  const imageControlsDisabled = readOnly || !settings.skybox.imageAssetId;
  const skyboxControlsDisabled = readOnly || !settings.skybox.enabled;
  const exposureControlsDisabled =
    readOnly || (!settings.skybox.enabled && !settings.skybox.iblEnabled);
  // A Sky Shader draws the background itself, so the gradient values stop
  // affecting the scene while it is assigned.
  const skyShaderActive =
    settings.skybox.enabled &&
    resolveSkyShaderMaterial(assets, settings.skybox.materialAssetId).status ===
      "ready";
  const gradientControlsDisabled =
    readOnly ||
    !settings.skybox.enabled ||
    skyShaderActive ||
    Boolean(settings.skybox.imageAssetId);
  const rotationControlsDisabled =
    readOnly || (!settings.skybox.imageAssetId && !skyShaderActive);
  const loadThumbnail = useCallback(async () => {
    if (!projectPath) {
      setThumbnailPreview(null);
      setThumbnailLoading(false);
      setThumbnailError(null);
      return;
    }
    setThumbnailLoading(true);
    setThumbnailError(null);
    setThumbnailPreview(null);
    try {
      setThumbnailPreview(await tauri.readThumbnail(projectPath));
    } catch (error) {
      setThumbnailError(`${error}`);
    } finally {
      setThumbnailLoading(false);
    }
  }, [projectPath]);

  useEffect(() => {
    void loadThumbnail();
  }, [loadThumbnail]);

  useEffect(() => {
    const reloadThumbnail = () => void loadThumbnail();
    window.addEventListener(PROJECT_THUMBNAIL_CHANGED_EVENT, reloadThumbnail);
    return () =>
      window.removeEventListener(
        PROJECT_THUMBNAIL_CHANGED_EVENT,
        reloadThumbnail,
      );
  }, [loadThumbnail]);

  return (
    <>
      <div className="space-y-3">
        <GuideLink page="lighting" label="ライトと明るさの使い方" />
        <GuideLink page="sky-and-water" label="Skyboxと水の使い方" />
        <Section
          title="公開情報"
          description="一覧と公開ページに表示する名前と説明です。"
        >
          <MetadataField
            label={projectKind === "world" ? "ワールド名" : "アイテム名"}
            value={metadata.title}
            maxLength={120}
            disabled={readOnly}
            onChange={(title) =>
              onMetadataChange({ title, description: metadata.description })
            }
          />
          <MetadataField
            label="説明"
            value={metadata.description}
            multiline
            maxLength={1000}
            disabled={readOnly}
            onChange={(description) =>
              onMetadataChange({ title: metadata.title, description })
            }
          />
        </Section>

        <Section title="サムネイル" description="一覧と公開情報に表示する画像です。">
          <div className="relative aspect-video overflow-hidden rounded-md border border-slate-200 bg-slate-100">
            {thumbnailLoading ? (
              <div className="flex h-full items-center justify-center text-[11px] text-slate-500">
                サムネイルを確認中…
              </div>
            ) : thumbnailPreview ? (
              <>
                <img
                  src={thumbnailPreview}
                  alt="現在設定されているサムネイル"
                  className="h-full w-full object-cover"
                />
                <span className="absolute right-2 top-2 flex items-center gap-1 rounded-full bg-emerald-600 px-2 py-1 text-[10px] font-semibold text-white shadow-sm">
                  <CheckCircle2 size={11} aria-hidden="true" />
                  設定済み
                </span>
              </>
            ) : (
              <div className="flex h-full flex-col items-center justify-center gap-1 text-slate-500">
                <ImagePlus size={22} strokeWidth={1.5} aria-hidden="true" />
                <span className="text-[11px] font-medium">サムネイル未設定</span>
              </div>
            )}
          </div>
          {thumbnailError ? (
            <div className="rounded border border-rose-200 bg-rose-50 px-2.5 py-2 text-[11px] text-rose-700">
              <p>サムネイルを確認できませんでした。</p>
              <button
                type="button"
                onClick={() => void loadThumbnail()}
                className="mt-1 font-semibold underline underline-offset-2"
              >
                再試行
              </button>
            </div>
          ) : null}
          <button
            type="button"
            disabled={!projectPath || readOnly}
            onClick={() => setThumbnailOpen(true)}
            title={
              readOnly
                ? "動作確認を停止してからサムネイルを変更できます"
                : projectPath
                  ? "サムネイルを変更"
                  : "保存済みプロジェクトを開くと設定できます"
            }
            className="w-full rounded border border-slate-300 bg-white px-3 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400"
          >
            {projectPath
              ? thumbnailPreview
                ? "サムネイルを変更"
                : "サムネイルを設定"
              : "保存後にサムネイルを設定"}
          </button>
        </Section>

        {projectKind === "item" ? (
          // An Item is placed in somebody else's world. These settings are how
          // it looks while it is being made; the world it is placed in has its
          // own, and those are the ones a visitor gets.
          <p className="rounded border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] leading-4 text-slate-600">
            Skybox、Fog、Ambient Light、Shadow Map、Post Processing、プレイヤーの物理、カメラは、編集中とPlayでアイテムを確認するための設定です。ワールドに置いたときは、そのワールドの設定が使われます。
          </p>
        ) : null}

        <Section title="Skybox" reading="背景" description="空や周囲の景色を、シーンの背景に表示します。">
          <Toggle
            label="背景に表示"
            title="Skyboxの表示を切り替えます。IBLは別に設定します。"
            checked={settings.skybox.enabled}
            disabled={readOnly}
            onChange={(enabled) => update({ ...settings, skybox: { ...settings.skybox, enabled } })}
          />
          <Toggle
            label="IBL（画像による照明）"
            description={settings.skybox.imageAssetId
              ? "Skybox Textureの明るさと色を、照明と反射に使います。背景を非表示にしても使えます。"
              : "先にSkybox Textureを選んでください。"}
            checked={settings.skybox.iblEnabled}
            disabled={readOnly || !settings.skybox.imageAssetId}
            onChange={(iblEnabled) =>
              update({ ...settings, skybox: { ...settings.skybox, iblEnabled } })
            }
          />
          <SkyboxProjectionField
            value={settings.skybox.projection}
            disabled={skyboxControlsDisabled}
            onChange={(projection) =>
              update({ ...settings, skybox: { ...settings.skybox, projection } })
            }
          />
          <SkyShaderField
            assets={assets}
            materialAssetId={settings.skybox.materialAssetId}
            disabled={skyboxControlsDisabled}
            onChange={(materialAssetId) =>
              update({
                ...settings,
                skybox: { ...settings.skybox, materialAssetId },
              })
            }
            onOpenAsset={onOpenAsset}
          />
          <SkyboxImageField
            assets={assets}
            imageAssetId={settings.skybox.imageAssetId}
            disabled={readOnly}
            onChange={(imageAssetId) => {
              const hadImage = Boolean(settings.skybox.imageAssetId);
              update({
                ...settings,
                skybox: {
                  ...settings.skybox,
                  imageAssetId,
                  iblEnabled: imageAssetId
                    ? hadImage
                      ? settings.skybox.iblEnabled
                      : true
                    : false,
                },
              });
            }}
          />
          <NumberField label="Rotation（水平回転・度）" value={settings.skybox.rotationDegrees} step={1} disabled={rotationControlsDisabled} onChange={(rotationDegrees) => update({ ...settings, skybox: { ...settings.skybox, rotationDegrees } })} />
          <Toggle
            label="Flip Y（上下反転）"
            title="テクスチャ自体の設定は変えず、このシーンだけ画像の上下を反転します。"
            checked={settings.skybox.flipY}
            disabled={imageControlsDisabled}
            onChange={(flipY) => update({ ...settings, skybox: { ...settings.skybox, flipY } })}
          />
          <NumberField label="Intensity（明るさ）" description="1が標準です。背景とIBLの明るさを調整します。" value={settings.skybox.exposure} min={0} step={0.05} disabled={exposureControlsDisabled} onChange={(exposure) => update({ ...settings, skybox: { ...settings.skybox, exposure } })} />
          <ColorField label="上空の色" value={settings.skybox.topColor} disabled={gradientControlsDisabled} onChange={(topColor) => update({ ...settings, skybox: { ...settings.skybox, topColor } })} />
          <ColorField label="地平線の色" value={settings.skybox.bottomColor} disabled={gradientControlsDisabled} onChange={(bottomColor) => update({ ...settings, skybox: { ...settings.skybox, bottomColor } })} />
          <NumberField label="オフセット" value={settings.skybox.offset} step={0.05} disabled={gradientControlsDisabled} onChange={(offset) => update({ ...settings, skybox: { ...settings.skybox, offset } })} />
          <NumberField label="グラデーション" value={settings.skybox.exponent} min={0.01} step={0.01} disabled={gradientControlsDisabled} onChange={(exponent) => update({ ...settings, skybox: { ...settings.skybox, exponent } })} />
          {settings.skybox.projection !== "infinite" ? (
            <div className="space-y-2.5 rounded border border-slate-200 bg-slate-50 p-2.5">
              <p className="text-[11px] leading-4 text-slate-600">
                背景の位置と大きさです。位置Yを地面の高さに合わせます。
              </p>
              <Vector3Field
                label="メッシュ位置"
                value={settings.skybox.meshPosition}
                disabled={skyboxControlsDisabled}
                onChange={(meshPosition) =>
                  update({ ...settings, skybox: { ...settings.skybox, meshPosition } })
                }
              />
              <Vector3Field
                label="メッシュ回転 (度)"
                value={settings.skybox.meshRotationDegrees}
                step={1}
                disabled={skyboxControlsDisabled}
                onChange={(meshRotationDegrees) =>
                  update({ ...settings, skybox: { ...settings.skybox, meshRotationDegrees } })
                }
              />
              <Vector3Field
                label="メッシュスケール"
                value={settings.skybox.meshScale}
                min={0.001}
                step={1}
                disabled={skyboxControlsDisabled}
                onChange={(meshScale) =>
                  update({ ...settings, skybox: { ...settings.skybox, meshScale } })
                }
              />
              <Vector3Field
                label="投影中心"
                description="撮影位置をメッシュ内の比率で指定します。スケール100でY 0.01は高さ1に相当します。"
                value={settings.skybox.center}
                step={0.01}
                disabled={skyboxControlsDisabled}
                onChange={(center) =>
                  update({ ...settings, skybox: { ...settings.skybox, center } })
                }
              />
            </div>
          ) : null}
        </Section>

        <Section title="Fog" reading="霧" description="遠くのものを霧でかすませます。">
          <Toggle label="Fogを有効にする" checked={settings.fog.enabled} disabled={readOnly} onChange={(enabled) => update({ ...settings, fog: { ...settings.fog, enabled } })} />
          <ColorField label="Color（色）" value={settings.fog.color} disabled={readOnly || !settings.fog.enabled} onChange={(color) => update({ ...settings, fog: { ...settings.fog, color } })} />
          <NumberField label="Near（開始距離）" description="カメラから、この距離を超えると霧がかかり始めます。" value={settings.fog.near} min={0} max={settings.fog.far - 0.001} step={0.5} disabled={readOnly || !settings.fog.enabled} onChange={(near) => update({ ...settings, fog: { ...settings.fog, near } })} />
          <NumberField label="Far（終了距離）" description="この距離で霧が最も濃くなります。" value={settings.fog.far} min={0} step={0.5} disabled={readOnly || !settings.fog.enabled} onChange={(far) => update({ ...settings, fog: { ...settings.fog, far: Math.max(far, settings.fog.near + 0.001) } })} />
        </Section>

        <Section
          title="Ambient Light"
          reading="環境光"
          description="全体を均一に照らします。影や映り込みは作りません。"
        >
          <Toggle
            label="Ambient Lightを有効にする"
            checked={settings.ambient.enabled}
            disabled={readOnly}
            onChange={(enabled) =>
              update({ ...settings, ambient: { ...settings.ambient, enabled } })
            }
          />
          <ColorField label="Color（色）" value={settings.ambient.color} disabled={readOnly || !settings.ambient.enabled} onChange={(color) => update({ ...settings, ambient: { ...settings.ambient, color } })} />
          <NumberField label="Intensity（強さ）" value={settings.ambient.intensity} min={0} step={0.05} disabled={readOnly || !settings.ambient.enabled} onChange={(intensity) => update({ ...settings, ambient: { ...settings.ambient, intensity } })} />
        </Section>

        <Section title="Shadow Map" reading="影の種類" description="シーン内のすべてのライトに適用します。初期値はソフトなPCFShadowMapです。">
          <label className="grid grid-cols-[minmax(0,1fr)_160px] items-center gap-3 text-xs text-slate-700">
            Type（影の描き方）
            <select value={settings.shadowMapType} disabled={readOnly} onChange={(event) => update({ ...settings, shadowMapType: event.currentTarget.value as SceneSettings["shadowMapType"] })} className="h-8 rounded border border-slate-300 bg-white px-2 text-xs text-slate-800 outline-none focus:border-violet-500 disabled:bg-slate-100">
              <option value="basic">BasicShadowMap（くっきり）</option>
              <option value="pcf">PCFShadowMap（ソフト・初期値）</option>
              <option value="pcfSoft">PCFSoftShadowMap（旧方式）</option>
              <option value="vsm">VSMShadowMap（なめらか）</option>
            </select>
          </label>
          {settings.shadowMapType === "pcfSoft" ? <p className="text-[11px] text-slate-500">現在のThree.jsではPCFShadowMapへ変換されます。</p> : null}
        </Section>

        <Section
          title="Post Processing"
          reading="画面効果"
          description="上から順に重ねます。順番によって見た目が変わります。"
        >
          <Toggle
            label="Post Processingを有効にする"
            description="オフにしても、各効果の設定は残ります。"
            checked={post.enabled}
            disabled={readOnly}
            onChange={(enabled) => updatePostprocessing({ enabled })}
          />
          <div className="flex items-center justify-between gap-2 pt-0.5">
            <span className="text-[11px] font-medium text-slate-500">
              レイヤー（上から順に適用）
            </span>
            <span className="flex gap-1">
              <button
                type="button"
                title="すべてのレイヤーを有効にする"
                disabled={postLayersDisabled || everyPostLayerEnabled}
                onClick={() => setPostEffectLayersEnabled(true)}
                className="rounded border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-800 disabled:cursor-not-allowed disabled:border-slate-100 disabled:text-slate-300 disabled:hover:bg-transparent"
              >
                すべて有効
              </button>
              <button
                type="button"
                title="すべてのレイヤーを無効にする"
                disabled={postLayersDisabled || everyPostLayerDisabled}
                onClick={() => setPostEffectLayersEnabled(false)}
                className="rounded border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-800 disabled:cursor-not-allowed disabled:border-slate-100 disabled:text-slate-300 disabled:hover:bg-transparent"
              >
                すべて無効
              </button>
            </span>
          </div>
          <ul className="space-y-2">
            <PostEffectLayer
              position={1}
              label="SSAO"
              reading="接地部分や隙間の陰影"
              description="物の接地部分や隙間に陰影を加えます。"
              fixedNote="常に最初に適用します。"
              enabled={settings.postprocessing.ao.enabled}
              disabled={postLayersDisabled}
              onToggle={(enabled) =>
                updatePostprocessing({ ao: { ...post.ao, enabled } })
              }
            >
              <NumberField
                label="Radius（範囲）"
                ariaLabel="SSAO Radius"
                value={settings.postprocessing.ao.radius}
                min={0.1}
                step={0.5}
                disabled={postLayersDisabled || !post.ao.enabled}
                onChange={(radius) =>
                  updatePostprocessing({ ao: { ...post.ao, radius } })
                }
              />
              <NumberField
                label="Max Distance（最大距離）"
                ariaLabel="SSAO Max Distance"
                value={settings.postprocessing.ao.maxDistance}
                min={settings.postprocessing.ao.minDistance + 0.001}
                step={0.01}
                disabled={postLayersDisabled || !post.ao.enabled}
                onChange={(maxDistance) =>
                  updatePostprocessing({
                    ao: {
                      ...post.ao,
                      maxDistance: Math.max(
                        maxDistance,
                        post.ao.minDistance + 0.001,
                      ),
                    },
                  })
                }
              />
            </PostEffectLayer>
            {settings.postprocessing.order.map((id, index) => {
              // AO holds the first slot, so the movable layers start at two.
              const position = index + 2;
              const onMoveUp =
                index === 0 ? undefined : () => movePostEffectLayer(id, -1);
              const onMoveDown =
                index === post.order.length - 1
                  ? undefined
                  : () => movePostEffectLayer(id, 1);
              if (id === "bloom") {
                return (
                  <PostEffectLayer
                    key={id}
                    position={position}
                    label="Bloom"
                    description="明るい部分の光をにじませます。周囲を照らす効果ではありません。"
                    enabled={settings.postprocessing.bloom.enabled}
                    disabled={postLayersDisabled}
                    onToggle={(enabled) =>
                      updatePostprocessing({ bloom: { ...post.bloom, enabled } })
                    }
                    onMoveUp={onMoveUp}
                    onMoveDown={onMoveDown}
                  >
                    <NumberField
                      label="Threshold（しきい値）"
                      ariaLabel="Bloom Threshold"
                      description="この明るさを超えた部分に適用します。"
                      value={settings.postprocessing.bloom.threshold}
                      min={0}
                      step={0.01}
                      disabled={postLayersDisabled || !post.bloom.enabled}
                      onChange={(threshold) =>
                        updatePostprocessing({
                          bloom: { ...post.bloom, threshold },
                        })
                      }
                    />
                    <NumberField
                      label="Strength（強さ）"
                      ariaLabel="Bloom Strength"
                      description="0でにじみなし。大きくすると強くなります。"
                      value={settings.postprocessing.bloom.strength}
                      min={0}
                      step={0.05}
                      disabled={postLayersDisabled || !post.bloom.enabled}
                      onChange={(strength) =>
                        updatePostprocessing({
                          bloom: { ...post.bloom, strength },
                        })
                      }
                    />
                    <NumberField
                      label="Radius（広がり）"
                      ariaLabel="Bloom Radius"
                      description="大きくすると、光が広がって見えます。"
                      value={settings.postprocessing.bloom.radius}
                      min={0}
                      max={1}
                      step={0.01}
                      disabled={postLayersDisabled || !post.bloom.enabled}
                      onChange={(radius) =>
                        updatePostprocessing({
                          bloom: { ...post.bloom, radius },
                        })
                      }
                    />
                  </PostEffectLayer>
                );
              }
              return (
                <PostEffectLayer
                  key={id}
                  position={position}
                  label="Color Grading"
                  reading="色調補正"
                  description="画面全体の明暗差や色味を調整します。"
                  enabled={settings.postprocessing.grading.enabled}
                  disabled={postLayersDisabled}
                  onToggle={(enabled) =>
                    updatePostprocessing({
                      grading: { ...post.grading, enabled },
                    })
                  }
                  onMoveUp={onMoveUp}
                  onMoveDown={onMoveDown}
                >
                  <NumberField
                    label="Contrast（明暗差）"
                    value={settings.postprocessing.grading.contrast}
                    min={0}
                    max={3}
                    step={0.05}
                    disabled={postLayersDisabled || !post.grading.enabled}
                    onChange={(contrast) =>
                      updatePostprocessing({
                        grading: { ...post.grading, contrast },
                      })
                    }
                  />
                  <NumberField
                    label="Saturation（彩度）"
                    value={settings.postprocessing.grading.saturation}
                    min={0}
                    max={3}
                    step={0.05}
                    disabled={postLayersDisabled || !post.grading.enabled}
                    onChange={(saturation) =>
                      updatePostprocessing({
                        grading: { ...post.grading, saturation },
                      })
                    }
                  />
                  <NumberField
                    label="Temperature（色温度）"
                    value={settings.postprocessing.grading.temperature}
                    min={-1}
                    max={1}
                    step={0.05}
                    disabled={postLayersDisabled || !post.grading.enabled}
                    onChange={(temperature) =>
                      updatePostprocessing({
                        grading: { ...post.grading, temperature },
                      })
                    }
                  />
                  <NumberField
                    label="Tint（色かぶり）"
                    value={settings.postprocessing.grading.tint}
                    min={-1}
                    max={1}
                    step={0.05}
                    disabled={postLayersDisabled || !post.grading.enabled}
                    onChange={(tint) =>
                      updatePostprocessing({ grading: { ...post.grading, tint } })
                    }
                  />
                </PostEffectLayer>
              );
            })}
          </ul>
          <Toggle
            label="HDRレンダリング"
            description="明るい部分の階調を保って描画します。"
            title="Half FloatのHDRバッファとACES Tone Mappingを使用します"
            checked={settings.postprocessing.hdr.enabled}
            disabled={postLayersDisabled}
            onChange={(enabled) =>
              updatePostprocessing({ hdr: { ...post.hdr, enabled } })
            }
          />
          <NumberField
            label="Exposure（露出）"
            description="1が標準です。画面全体の明るさを調整します。"
            value={settings.postprocessing.exposure}
            min={0}
            step={0.05}
            disabled={postLayersDisabled}
            onChange={(exposure) => updatePostprocessing({ exposure })}
          />
        </Section>

        <Section
          title="風（グローバル）"
          description="風のComponentと、風に対応したシェーダーに適用します。"
        >
          <Toggle
            label="風を有効にする"
            checked={settings.vegetation.enabled}
            disabled={readOnly}
            onChange={(enabled) =>
              update({ ...settings, vegetation: { ...settings.vegetation, enabled } })
            }
          />
          <NumberField
            label="風の強さ"
            value={settings.vegetation.windStrength}
            min={0}
            step={0.01}
            disabled={readOnly || !settings.vegetation.enabled}
            onChange={(windStrength) =>
              update({ ...settings, vegetation: { ...settings.vegetation, windStrength } })
            }
          />
          <NumberField
            label="風の速度"
            value={settings.vegetation.windSpeed}
            min={0}
            step={0.05}
            disabled={readOnly || !settings.vegetation.enabled}
            onChange={(windSpeed) =>
              update({ ...settings, vegetation: { ...settings.vegetation, windSpeed } })
            }
          />
          <NumberField
            label="突風の強さ"
            value={settings.vegetation.gustStrength}
            min={0}
            step={0.05}
            disabled={readOnly || !settings.vegetation.enabled}
            onChange={(gustStrength) =>
              update({ ...settings, vegetation: { ...settings.vegetation, gustStrength } })
            }
          />
          <NumberField
            label="風向き (度)"
            value={settings.vegetation.windDirectionDegrees}
            step={5}
            disabled={readOnly || !settings.vegetation.enabled}
            onChange={(windDirectionDegrees) =>
              update({
                ...settings,
                vegetation: { ...settings.vegetation, windDirectionDegrees },
              })
            }
          />
        </Section>

        <Section
          title="プレイヤーの物理"
          description={projectKind === "world"
            ? "重力とジャンプを調整します。公開後も同じ設定を使います。"
            : "重力とジャンプを調整します。"}
        >
          <NumberField
            label="重力"
            value={settings.physics.gravity}
            min={0}
            max={100}
            step={0.01}
            disabled={readOnly}
            onChange={(gravity) =>
              update({ ...settings, physics: { ...settings.physics, gravity } })
            }
          />
          <Toggle
            label="無限ジャンプを許可"
            description="空中でも繰り返しジャンプできるようにします。"
            checked={settings.physics.allowInfiniteJump}
            disabled={readOnly}
            onChange={(allowInfiniteJump) =>
              update({
                ...settings,
                physics: { ...settings.physics, allowInfiniteJump },
              })
            }
          />
        </Section>

        <Section
          title="カメラ"
          description={projectKind === "world"
            ? "カメラに映す距離と画角です。公開後も同じ設定を使います。"
            : "カメラに映す距離と画角です。"}
        >
          <NumberField label="Near Clip（描画する最短距離）" value={settings.camera.near} min={0.01} max={settings.camera.far - 0.0001} step={0.01} disabled={readOnly} onChange={(near) => update({ ...settings, camera: { ...settings.camera, near } })} />
          <NumberField label="Far Clip（描画する最長距離）" value={settings.camera.far} min={1} step={1} disabled={readOnly} onChange={(far) => update({ ...settings, camera: { ...settings.camera, far: Math.max(far, settings.camera.near + 0.0001) } })} />
          <NumberField label="視野角" value={settings.camera.fov} min={1} max={179} step={1} disabled={readOnly} onChange={(fov) => update({ ...settings, camera: { ...settings.camera, fov } })} />
        </Section>

        <Section title="ギズモとグリッド" description="移動スナップを変えると、グリッドサイズと分割数も間隔に合わせて調整します。分割数は手動で変更できます。">
          <Toggle label="グリッドを表示" checked={settings.editor.gizmo.gridVisible} disabled={readOnly} onChange={(gridVisible) => update({ ...settings, editor: { ...settings.editor, gizmo: { ...settings.editor.gizmo, gridVisible } } })} />
          <NumberField label="グリッドサイズ" value={settings.editor.gizmo.gridSize} min={1} step={1} disabled={readOnly || !settings.editor.gizmo.gridVisible} onChange={(gridSize) => update({ ...settings, editor: { ...settings.editor, gizmo: { ...settings.editor.gizmo, gridSize } } })} />
          <NumberField label="分割数" value={settings.editor.gizmo.gridDivisions} min={1} step={1} disabled={readOnly || !settings.editor.gizmo.gridVisible} onChange={(gridDivisions) => update({ ...settings, editor: { ...settings.editor, gizmo: { ...settings.editor.gizmo, gridDivisions: Math.round(gridDivisions) } } })} />
          <NumberField label="ギズモの大きさ" value={settings.editor.gizmo.size} min={0.1} step={0.01} disabled={readOnly} onChange={(size) => update({ ...settings, editor: { ...settings.editor, gizmo: { ...settings.editor.gizmo, size } } })} />
          <Toggle label="スナップを有効にする" description="移動・回転・拡縮を一定間隔に揃えます。" checked={settings.editor.gizmo.snapEnabled} disabled={readOnly} onChange={(snapEnabled) => update({ ...settings, editor: { ...settings.editor, gizmo: { ...settings.editor.gizmo, snapEnabled } } })} />
          <Toggle label="Shiftを押している間は反転する" description="スナップがオフなら一時的にオンになり、オンなら一時的に自由に動かせます。" checked={settings.editor.gizmo.snapHoldShift} disabled={readOnly} onChange={(snapHoldShift) => update({ ...settings, editor: { ...settings.editor, gizmo: { ...settings.editor.gizmo, snapHoldShift } } })} />
          <NumberField label="移動スナップ" value={settings.editor.gizmo.translateSnap} min={0.001} step={0.1} disabled={readOnly} onChange={(translateSnap) => update({ ...settings, editor: { ...settings.editor, gizmo: { ...settings.editor.gizmo, translateSnap } } })} />
          <NumberField label="回転スナップ (度)" value={settings.editor.gizmo.rotateSnapDegrees} min={0.1} step={1} disabled={readOnly} onChange={(rotateSnapDegrees) => update({ ...settings, editor: { ...settings.editor, gizmo: { ...settings.editor.gizmo, rotateSnapDegrees } } })} />
          <NumberField label="拡縮スナップ" value={settings.editor.gizmo.scaleSnap} min={0.001} step={0.05} disabled={readOnly} onChange={(scaleSnap) => update({ ...settings, editor: { ...settings.editor, gizmo: { ...settings.editor.gizmo, scaleSnap } } })} />
          <ColorField label="編集背景" value={settings.editor.backgroundColor} disabled={readOnly} onChange={(backgroundColor) => update({ ...settings, editor: { ...settings.editor, backgroundColor } })} />
        </Section>

        {disabledHint ? <p className="rounded border border-amber-200 bg-amber-50 px-3 py-2 text-xs leading-4 text-amber-800">{disabledHint}</p> : null}
      </div>

      {thumbnailOpen && projectPath ? (
        <ThumbnailDialog
          projectPath={projectPath}
          projectKind={projectKind}
          onClose={() => setThumbnailOpen(false)}
          onChanged={() => {
            setThumbnailOpen(false);
            onThumbnailChanged();
          }}
        />
      ) : null}
    </>
  );
}
