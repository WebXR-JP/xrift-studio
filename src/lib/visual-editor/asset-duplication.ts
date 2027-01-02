import {
  isUserLibraryAsset,
  type AssetManifest,
  type PrefabAsset,
  type SceneAsset,
} from "./asset-manifest";
import { createDocumentId } from "./document-id";
import type { PrefabDocument } from "./prefab-document";

export type AssetDuplicationDocuments = {
  assets: AssetManifest;
  prefabs: Readonly<Record<string, PrefabDocument>>;
};

export type AssetClipboardItem = {
  /** Immutable snapshot captured when the asset was copied. */
  asset: SceneAsset;
  /** Snapshot of the PrefabDocument when `asset` is a Prefab. */
  prefab?: PrefabDocument;
  /** Snapshot of the source text for Script / Shader assets. */
  textSource?: string;
};

export type AssetClipboard = {
  items: AssetClipboardItem[];
};

export type DuplicateAssetOptions = {
  /** Destination folder ID (`null` for Assets root). Defaults to the source asset's folder. */
  folderId?: string | null;
  /** Explicit ID for the new asset (mainly for tests). */
  assetId?: string;
  /** Explicit ID for the cloned PrefabDocument (mainly for tests). */
  prefabId?: string;
  /** New project-relative path for a duplicated Script or Shader file. */
  projectRelativePath?: string;
  /** Explicit name override. Defaults to a non-colliding copy name. */
  name?: string;
  /** Optional PrefabDocument snapshot when cloning from clipboard. */
  sourcePrefab?: PrefabDocument;
};

export type DuplicateAssetResult = {
  assets: AssetManifest;
  prefabs: Record<string, PrefabDocument>;
  assetId: string;
  prefabId: string | null;
  asset: SceneAsset;
};

/**
 * Returns a localized explanation when an Asset cannot be copied/duplicated,
 * or `null` when it is eligible.
 */
export function getAssetDuplicateDisabledReason(
  asset: SceneAsset | undefined,
): string | null {
  if (!asset) return "コピーするアセットが見つかりません";
  if (!isUserLibraryAsset(asset)) {
    return "基本形状はコピーできません";
  }
  if (asset.kind === "lightmap") {
    return "ライトマップはコピーできません";
  }
  if (asset.kind === "template" && asset.templateType !== "prefab") {
    return "このテンプレートはコピーできません";
  }
  if (asset.status !== "ready") {
    return "読み込みが完了していないアセットはコピーできません";
  }
  return null;
}

export function canDuplicateAsset(asset: SceneAsset | undefined): boolean {
  return getAssetDuplicateDisabledReason(asset) === null;
}

export function assetRequiresFileCopy(asset: SceneAsset | undefined): boolean {
  return asset?.kind === "script" || asset?.kind === "shader";
}

/**
 * Produces a non-colliding copy name inside the target folder.
 * Examples:
 * - "Wood" -> "Wood コピー"
 * - "Wood コピー" -> "Wood コピー 2"
 * - "Wood コピー 2" -> "Wood コピー 3"
 */
export function createDuplicatedAssetName(
  sourceName: string,
  existingNames: Iterable<string>,
): string {
  const trimmed = sourceName.trim() || "アセット";
  const baseName = trimmed.replace(/\s+コピー(?:\s+\d+)?$/, "").trim() || trimmed;
  const taken = new Set(
    Array.from(existingNames, (name) => name.trim().toLocaleLowerCase()),
  );
  const firstCandidate = `${baseName} コピー`;
  if (!taken.has(firstCandidate.toLocaleLowerCase())) {
    return firstCandidate;
  }
  let counter = 2;
  while (taken.has(`${baseName} コピー ${counter}`.toLocaleLowerCase())) {
    counter += 1;
  }
  return `${baseName} コピー ${counter}`;
}

export function findPrefabDocumentForAsset(
  asset: SceneAsset,
  prefabs: Readonly<Record<string, PrefabDocument>>,
): { prefabId: string; document: PrefabDocument } | null {
  if (asset.kind !== "template" || asset.templateType !== "prefab") return null;
  const prefabPath =
    "prefabPath" in asset && typeof asset.prefabPath === "string"
      ? asset.prefabPath
      : asset.templatePath;
  const pathId = prefabPath
    .slice(prefabPath.lastIndexOf("/") + 1)
    .replace(/\.prefab\.json$/, "");
  if (prefabs[pathId]) {
    return { prefabId: pathId, document: prefabs[pathId] };
  }
  const normalizedPath = prefabPath.replace(/\\/g, "/");
  const matched = Object.values(prefabs).find(
    (prefab) =>
      `prefabs/${prefab.prefabId}.prefab.json` === normalizedPath ||
      prefab.name === asset.name,
  );
  return matched ? { prefabId: matched.prefabId, document: matched } : null;
}

/**
 * Captures an immutable snapshot of a single Asset for the editor clipboard.
 * Callers must supply `textSource` for Script / Shader assets.
 */
export function createAssetClipboardItem(
  documents: AssetDuplicationDocuments,
  assetId: string,
  textSource?: string,
): AssetClipboardItem | null {
  const asset = documents.assets.assets[assetId];
  if (!asset || !canDuplicateAsset(asset)) return null;
  const clonedAsset = cloneValue(asset);
  if (clonedAsset.kind === "template" && clonedAsset.templateType === "prefab") {
    const found = findPrefabDocumentForAsset(clonedAsset, documents.prefabs);
    if (!found) return null;
    return {
      asset: clonedAsset,
      prefab: cloneValue(found.document),
    };
  }
  if (assetRequiresFileCopy(clonedAsset)) {
    if (typeof textSource !== "string") return null;
    return {
      asset: clonedAsset,
      textSource,
    };
  }
  return { asset: clonedAsset };
}

/**
 * Inserts an independent copy of `sourceAsset` into `documents`.
 *
 * - Document assets (`material`, `particle`, `interactivity`) are deep-cloned
 *   so edits on the copy never mutate the source.
 * - Derived glTF/VRM provenance (`importedFromModel`) is stripped so later
 *   model reimports never overwrite the user's copy.
 * - `thumbnail` is cleared so background thumbnail queues generate a fresh
 *   thumbnail bound to the new Asset ID.
 * - Prefab assets clone their `PrefabDocument` under a new `prefabId`.
 * - Script / Shader assets require `options.projectRelativePath` pointing to
 *   the newly written copy of the source file.
 */
export function duplicateAssetIntoDocuments(
  documents: AssetDuplicationDocuments,
  sourceAsset: SceneAsset,
  options: DuplicateAssetOptions = {},
): DuplicateAssetResult | null {
  if (!canDuplicateAsset(sourceAsset)) return null;

  const requestedFolderId =
    options.folderId !== undefined ? options.folderId : (sourceAsset.folderId ?? null);
  const targetFolderId =
    requestedFolderId && documents.assets.folders?.[requestedFolderId]
      ? requestedFolderId
      : null;

  const existingNames = Object.values(documents.assets.assets)
    .filter((asset) => (asset.folderId ?? null) === targetFolderId)
    .map((asset) => asset.name);
  const name =
    options.name?.trim() ||
    createDuplicatedAssetName(sourceAsset.name, existingNames);

  const assetId = (
    options.assetId?.trim() ||
    createDocumentId(idPrefixForAssetKind(sourceAsset.kind))
  ).trim();
  if (!assetId || documents.assets.assets[assetId]) return null;

  const order = nextFolderAssetOrder(documents.assets, targetFolderId);

  if (sourceAsset.kind === "template" && sourceAsset.templateType === "prefab") {
    const sourcePrefab =
      options.sourcePrefab ??
      findPrefabDocumentForAsset(sourceAsset, documents.prefabs)?.document;
    if (!sourcePrefab) return null;
    const prefabId = (
      options.prefabId?.trim() || createDocumentId("prefab")
    ).trim();
    if (!prefabId || documents.prefabs[prefabId]) return null;

    const prefabPath = `prefabs/${prefabId}.prefab.json`;
    const nextPrefab: PrefabDocument = {
      ...cloneValue(sourcePrefab),
      prefabId,
      name,
    };
    const nextAsset: PrefabAsset = {
      ...cloneValue(sourceAsset as PrefabAsset),
      id: assetId,
      name,
      folderId: targetFolderId,
      order,
      templateType: "prefab",
      templatePath: prefabPath,
      prefabPath,
      source: { kind: "project", relativePath: prefabPath },
    };
    delete nextAsset.thumbnail;

    return {
      assets: {
        ...documents.assets,
        assets: {
          ...documents.assets.assets,
          [assetId]: nextAsset,
        },
      },
      prefabs: {
        ...documents.prefabs,
        [prefabId]: nextPrefab,
      },
      assetId,
      prefabId,
      asset: nextAsset,
    };
  }

  if (sourceAsset.kind === "script" || sourceAsset.kind === "shader") {
    const relativePath = options.projectRelativePath?.trim();
    if (!relativePath) return null;
    const nextAsset: SceneAsset = {
      ...cloneValue(sourceAsset),
      id: assetId,
      name,
      folderId: targetFolderId,
      order,
      source: { kind: "project", relativePath },
    };
    delete nextAsset.thumbnail;
    return {
      assets: {
        ...documents.assets,
        assets: {
          ...documents.assets.assets,
          [assetId]: nextAsset,
        },
      },
      prefabs: { ...documents.prefabs },
      assetId,
      prefabId: null,
      asset: nextAsset,
    };
  }

  const cloned = cloneValue(sourceAsset);
  cloned.id = assetId;
  cloned.name = name;
  cloned.folderId = targetFolderId;
  cloned.order = order;
  delete cloned.thumbnail;

  if (cloned.kind === "material") {
    delete cloned.importedFromModel;
  } else if (cloned.kind === "texture") {
    delete cloned.importedFromModel;
  }

  return {
    assets: {
      ...documents.assets,
      assets: {
        ...documents.assets.assets,
        [assetId]: cloned,
      },
    },
    prefabs: { ...documents.prefabs },
    assetId,
    prefabId: null,
    asset: cloned,
  };
}

function idPrefixForAssetKind(kind: SceneAsset["kind"]): string {
  switch (kind) {
    case "material":
      return "material";
    case "particle":
      return "particle";
    case "interactivity":
      return "interactivity";
    case "template":
      return "asset-prefab";
    case "script":
      return "script";
    case "shader":
      return "shader";
    default:
      return "asset";
  }
}

function nextFolderAssetOrder(
  manifest: AssetManifest,
  folderId: string | null,
): number {
  return (
    Math.max(
      -1,
      ...Object.values(manifest.assets)
        .filter((asset) => (asset.folderId ?? null) === folderId)
        .map((asset) => asset.order ?? -1),
    ) + 1
  );
}

function cloneValue<T>(value: T): T {
  if (typeof structuredClone === "function") {
    return structuredClone(value);
  }
  return JSON.parse(JSON.stringify(value)) as T;
}
