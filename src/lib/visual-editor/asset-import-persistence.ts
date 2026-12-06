import { catalogPublicAssetUrl } from "./catalog-public-url";
import { catalogMaterialTextures } from "./catalog-material-dependencies";
import { tauri } from "../tauri";
import { applyModelOptimization, planModelOptimization } from "./model-optimization";
import {
  commitAssetImportPlan,
  createAssetImportPlan,
  createModelReimportPlan,
  type AssetImportDiagnostic,
  type AssetImportPlan,
  type AssetImportWrite,
} from "./asset-import";
import { getModelAsset, type AssetManifest, type TextureImportSettingsPatch } from "./asset-manifest";
import { applyTextureProcessingBatch, planTextureProcessing, type TextureBatchProcessingProgress } from "./texture-processing";
import type { BuiltinRecipeAudioDefinition } from "./builtin-recipe-audio";
import type { BuiltinRecipeModelDefinition } from "./builtin-recipe-models";

export type ModelReimportPhase =
  | "reading-source"
  | "inspecting-source"
  | "committing-assets"
  | "complete"
  | "failed";

export type ModelReimportProgress = {
  phase: ModelReimportPhase;
  message: string;
};

export type ModelReimportResult =
  | {
      ok: true;
      manifest: AssetManifest;
      diagnostics: AssetImportDiagnostic[];
    }
  | {
      ok: false;
      /** Last-known-good manifest. Never contains a partially reimported Asset. */
      manifest: AssetManifest;
      diagnostics: AssetImportDiagnostic[];
      message: string;
    };

export type ModelReimportProgressListener = (
  progress: ModelReimportProgress,
) => void;

/**
 * Commits an import plan through the desktop shell's atomic Asset boundary.
 * The manifest is returned only after every source/thumbnail file is durable.
 */
export async function commitAssetImportPlanToDisk(
  projectPath: string,
  manifest: AssetManifest,
  plan: AssetImportPlan,
  onTextureProgress?: (progress: TextureBatchProcessingProgress) => void,
): Promise<AssetManifest> {
  const committed = await commitAssetImportPlan(manifest, plan, async (request) => {
    const writes = await Promise.all(
      request.writes.map(async (write) => ({
        relativePath: write.relativePath,
        dataUrl: await importWriteDataUrl(write),
      })),
    );
    await tauri.commitVisualAssetImport(
      projectPath,
      request.transactionId,
      writes,
    );
  });
  return processImportedTextures(projectPath, manifest, committed, onTextureProgress);
}

async function processImportedTextures(projectPath: string, previous: AssetManifest, candidate: AssetManifest, onProgress?: (progress: TextureBatchProcessingProgress) => void): Promise<AssetManifest> {
  const targets = Object.values(candidate.assets).filter((asset) => {
    if (asset.kind !== "texture" || asset === previous.assets[asset.id]) return false;
    const plan = planTextureProcessing(asset);
    return plan.supported && plan.pending;
  }).map((asset) => asset.id);
  if (!targets.length) return candidate;
  const result = await applyTextureProcessingBatch(projectPath, candidate, targets, onProgress);
  if (!result.ok) throw new Error(result.message);
  // Automatic import processing does not turn a synced Texture into a user override.
  for (const id of targets) {
    const asset = result.manifest.assets[id];
    const before = candidate.assets[id];
    if (asset.kind === "texture" && before.kind === "texture") {
      result.manifest.assets[id] = { ...asset, importedFromModel: before.importedFromModel };
    }
  }
  return result.manifest;
}

/**
 * Commits every file produced by a compound import in one native transaction.
 * Unity packages use this boundary so a package cannot leave half of its
 * convertible models and textures on disk when a later asset fails.
 */
export async function commitAssetImportPlansToDisk(
  projectPath: string,
  manifest: AssetManifest,
  plans: readonly AssetImportPlan[],
): Promise<AssetManifest> {
  let candidate = manifest;
  const writes = new Map<string, AssetImportWrite>();

  for (const plan of plans) {
    candidate = await commitAssetImportPlan(candidate, plan, async (request) => {
      for (const write of request.writes) {
        // Import destinations are content-addressed. Repeated package entries
        // with the same destination therefore represent the same source.
        writes.set(write.relativePath, write);
      }
    });
  }

  if (writes.size === 0) return candidate;
  const transactionId = `asset-import-unity-${Date.now().toString(36)}`;
  await tauri.commitVisualAssetImport(
    projectPath,
    transactionId,
    await Promise.all(
      [...writes.values()].map(async (write) => ({
        relativePath: write.relativePath,
        dataUrl: await importWriteDataUrl(write),
      })),
    ),
  );
  return processImportedTextures(projectPath, manifest, candidate);
}

/**
 * Imports one of the app's bundled recipe GLBs into the open project, unless
 * that project already has it. Mirrors `ensureBuiltinMaterialAsset`
 * (prototype-project.ts): idempotent, no I/O once the Asset already exists,
 * safe to call every time a `SceneRecipe` "model" part is placed.
 *
 * Returns null on any fetch/hash/import failure so the caller can fail the
 * whole recipe placement rather than silently dropping one part.
 */
export async function ensureBuiltinModelAsset(
  projectPath: string,
  manifest: AssetManifest,
  definition: BuiltinRecipeModelDefinition,
): Promise<AssetManifest | null> {
  if (manifest.assets[definition.assetId]?.kind === "model") return manifest;

  let response: Response;
  try {
    response = await fetch(catalogPublicAssetUrl(definition.publicPath), { cache: "reload" });
  } catch {
    return null;
  }
  if (!response.ok) return null;

  const bytes = new Uint8Array(await response.arrayBuffer());
  if (bytes.byteLength !== definition.byteLength) return null;
  if ((await sha256Bytes(bytes)) !== definition.sha256) return null;

  const plan = await createAssetImportPlan({
    fileName: definition.fileName,
    bytes,
    mimeType: "model/gltf-binary",
    displayName: definition.displayName,
    folderId: null,
    existingManifest: manifest,
  });
  if (!plan.canCommit || !plan.asset) return null;
  return commitAssetImportPlanToDisk(projectPath, manifest, plan);
}

/**
 * Imports one of the app's bundled recipe sounds into the open project, unless
 * that project already has it. Same contract as `ensureBuiltinModelAsset`:
 * idempotent, no I/O once the Asset exists, and null on any failure so the
 * caller fails the whole placement rather than landing an Audio Source that
 * points at nothing.
 */
export async function ensureBuiltinAudioAsset(
  projectPath: string,
  manifest: AssetManifest,
  definition: BuiltinRecipeAudioDefinition,
): Promise<AssetManifest | null> {
  if (manifest.assets[definition.assetId]?.kind === "audio") return manifest;

  let response: Response;
  try {
    response = await fetch(catalogPublicAssetUrl(definition.publicPath), { cache: "reload" });
  } catch {
    return null;
  }
  if (!response.ok) return null;

  const bytes = new Uint8Array(await response.arrayBuffer());
  if (bytes.byteLength !== definition.byteLength) return null;
  if ((await sha256Bytes(bytes)) !== definition.sha256) return null;

  const plan = await createAssetImportPlan({
    fileName: definition.fileName,
    bytes,
    // The tutorial sounds are WAV; a world's music and sounds stay compressed.
    mimeType: /\.mp3$/i.test(definition.fileName)
      ? "audio/mpeg"
      : /\.ogg$/i.test(definition.fileName)
        ? "audio/ogg"
        : "audio/wav",
    displayName: definition.displayName,
    folderId: null,
    existingManifest: manifest,
  });
  if (!plan.canCommit || !plan.asset) return null;
  return commitAssetImportPlanToDisk(projectPath, manifest, plan);
}

/** Persist every bundled map before publishing the referring Material to the editor.
 * Hashes and deterministic ids follow the same boundary as GLB/audio imports. */
export async function ensureCatalogMaterialTextures(
  projectPath: string,
  manifest: AssetManifest,
  properties: unknown,
): Promise<AssetManifest | null> {
  let next = manifest;
  try {
    for (const definition of catalogMaterialTextures(properties)) {
      if (next.assets[definition.assetId]?.kind === "texture") continue;
      const response = await fetch(catalogPublicAssetUrl(definition.publicPath), { cache: "reload" });
      if (!response.ok) return null;
      const bytes = new Uint8Array(await response.arrayBuffer());
      if (bytes.byteLength !== definition.byteLength ||
          await sha256Bytes(bytes) !== definition.sha256) return null;
      const plan = await createAssetImportPlan({
        fileName: definition.fileName, bytes, mimeType: definition.mimeType ?? "image/png",
        displayName: definition.displayName, folderId: null, existingManifest: next,
        textureImportSettings: { colorSpace: definition.colorSpace, flipY: false },
      });
      if (!plan.canCommit || plan.asset?.id !== definition.assetId) return null;
      next = await commitAssetImportPlanToDisk(projectPath, next, plan);
      if (next.assets[definition.assetId]?.kind !== "texture") return null;
    }
    return next;
  } catch {
    return null;
  }
}

async function sha256Bytes(bytes: Uint8Array): Promise<string> {
  if (!globalThis.crypto?.subtle) {
    throw new Error("Web Crypto SHA-256 is unavailable");
  }
  const owned = new Uint8Array(bytes.byteLength);
  owned.set(bytes);
  const digest = await globalThis.crypto.subtle.digest("SHA-256", owned.buffer);
  return [...new Uint8Array(digest)]
    .map((value) => value.toString(16).padStart(2, "0"))
    .join("");
}

/**
 * Reimports a Model from its current project-relative source. IPC, data URL
 * transport, inspection and the atomic Asset commit stay outside React. A
 * failure always returns the exact input manifest as the last-known-good state.
 */
export async function reimportModelAssetFromDisk(
  projectPath: string,
  manifest: AssetManifest,
  assetId: string,
  onProgress?: ModelReimportProgressListener,
  textureImportSettings?: TextureImportSettingsPatch,
): Promise<ModelReimportResult> {
  const asset = getModelAsset(manifest, assetId);
  if (!asset || asset.source.kind !== "project") {
    return failedModelReimport(
      manifest,
      [],
      "再取り込みできるプロジェクト内の3Dモデルを選択してください",
      onProgress,
    );
  }

  const sourcePath = asset.optimizedFrom?.source.kind === "project"
    ? asset.optimizedFrom.source.relativePath : asset.source.relativePath;
  const fileName = sourcePath.split("/").pop() ?? `${asset.id}.glb`;
  const extension = fileName.toLowerCase().split(".").pop();
  const sourceFormat =
    extension === "glb" ||
    extension === "gltf" ||
    extension === "obj" ||
    extension === "vrm"
      ? extension
      : undefined;
  if (!sourceFormat) {
    return failedModelReimport(
      manifest,
      [],
      "再取り込み元はGLB、glTF、OBJまたはVRMである必要があります",
      onProgress,
    );
  }

  let diagnostics: AssetImportDiagnostic[] = [];
  try {
    reportModelReimport(onProgress, "reading-source", "モデルファイルを読み込んでいます");
    const dataUrl = await tauri.readProjectFileDataUrl(projectPath, asset.blenderSource?.relativePath ?? sourcePath);
    const sourceBytes = await dataUrlToArrayBuffer(dataUrl);
    const bytes = asset.blenderSource
      ? await (await import("./blender-source")).convertBlendBytes(projectPath, new Uint8Array(sourceBytes))
      : sourceBytes;
    reportModelReimport(onProgress, "inspecting-source", "モデル構造を検査しています");
    const plan = await createModelReimportPlan(asset, {
      textureImportSettings,
      fileName,
      bytes,
      mimeType:
        sourceFormat === "glb"
          ? "model/gltf-binary"
          : sourceFormat === "gltf"
            ? "model/gltf+json"
            : sourceFormat === "obj"
              ? "model/obj"
              : "model/vrm",
    }, manifest);
    diagnostics = plan.diagnostics;
    if (!plan.canCommit || !plan.asset) {
      const blocking = plan.diagnostics.find(
        (diagnostic) => diagnostic.severity === "blocking",
      );
      return failedModelReimport(
        manifest,
        plan.diagnostics,
        blocking?.message ?? "モデルの検査を完了できませんでした",
        onProgress,
      );
    }

    reportModelReimport(
      onProgress,
      "committing-assets",
      "検査済みモデルを保存しています",
    );
    let committed = await commitAssetImportPlanToDisk(
      projectPath,
      manifest,
      plan,
      (progress) => reportModelReimport(onProgress, "committing-assets", `${progress.message}（${Math.min(progress.completed + 1, progress.total)}/${progress.total}）`),
    );
    if (asset.importSettings.optimizeMeshes || asset.importSettings.compressWithDraco) {
      reportModelReimport(onProgress, "committing-assets", "読み込み設定でモデルを最適化しています");
      const options = {
        optimizeMeshes: asset.importSettings.optimizeMeshes,
        compressWithDraco: asset.importSettings.compressWithDraco === true,
      };
      const model = getModelAsset(committed, assetId)!;
      const optimization = planModelOptimization(model, options);
      if (!optimization.supported) throw new Error(optimization.reason);
      if (optimization.steps.length > 0) {
        const optimized = await applyModelOptimization(projectPath, committed, assetId, options);
        if (!optimized.ok) throw new Error(optimized.message);
        committed = optimized.manifest;
      }
    }
    reportModelReimport(onProgress, "complete", "モデルを再取り込みしました");
    return {
      ok: true,
      manifest: committed,
      diagnostics,
    };
  } catch {
    return failedModelReimport(
      manifest,
      diagnostics,
      "モデルの再取り込みに失敗しました。元の素材はそのまま残っています",
      onProgress,
    );
  }
}

async function importWriteDataUrl(write: AssetImportWrite): Promise<string> {
  if (write.payload.encoding === "data-url") return write.payload.dataUrl;
  const owned = new Uint8Array(write.payload.bytes.byteLength);
  owned.set(write.payload.bytes);
  return blobToDataUrl(new Blob([owned.buffer], { type: write.mediaType }));
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.addEventListener("load", () => {
      if (typeof reader.result === "string") resolve(reader.result);
      else reject(new Error("Asset payload could not be encoded"));
    });
    reader.addEventListener("error", () =>
      reject(reader.error ?? new Error("Asset payload could not be read")),
    );
    reader.readAsDataURL(blob);
  });
}

async function dataUrlToArrayBuffer(dataUrl: string): Promise<ArrayBuffer> {
  if (!/^data:[^,]*;base64,/i.test(dataUrl)) {
    throw new Error("Project source did not use a base64 data URL");
  }
  const response = await fetch(dataUrl);
  if (!response.ok) throw new Error("Project source data could not be decoded");
  return response.arrayBuffer();
}

function failedModelReimport(
  manifest: AssetManifest,
  diagnostics: AssetImportDiagnostic[],
  message: string,
  listener?: ModelReimportProgressListener,
): ModelReimportResult {
  reportModelReimport(listener, "failed", message);
  return { ok: false, manifest, diagnostics, message };
}

function reportModelReimport(
  listener: ModelReimportProgressListener | undefined,
  phase: ModelReimportPhase,
  message: string,
): void {
  try {
    listener?.({ phase, message });
  } catch {
    // Progress rendering cannot invalidate an already verified import plan.
  }
}
