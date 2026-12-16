import { isRecord } from "../json-guards";
import { isR3fSceneAuthoring } from "./r3f-scene-source";
import { validateXriftExtrudeProfile } from "../../../packages/xrift-studio-runtime/src/extrude-profile";
import { validateXriftCylinderGeometryOptions } from "../../../packages/xrift-studio-runtime/src/cylinder-geometry";
import {
  ASSET_MANIFEST_SCHEMA_VERSION,
  isValidAssetFolderName,
  normalizeMaterialProperties,
  normalizeTextureImportSettings,
  SCRIPT_ASSET_CONTRACT_VERSION,
  SCRIPT_ASSET_LANGUAGES,
  SHADER_ASSET_CONTRACT_VERSION,
  SHADER_ASSET_STAGES,
  AUDIO_MIME_BY_FORMAT,
  FONT_MIME_BY_FORMAT,
  LIGHTMAP_ASSET_FORMAT_VERSION,
  type AssetManifest,
  type ScriptAssetLanguage,
  type SkyboxAsset,
  type TextureAsset,
  type TextureSourceFormat,
} from "./asset-manifest";
import { getBuiltinPrefabRecipe } from "./builtin-prefab-catalog";
import { validateModelAssetContract } from "./model-import-contract";
import { validateKhrInteractivityExtension } from "./interactivity-graph";
import { isOpenBrushMaterialShader } from "./open-brush";
import {
  classicShaderUniformTextureAssetIds,
  isClassicR3fMaterialShader,
} from "./custom-shader-contract";
import {
  MATERIAL_EXTENSION_DESCRIPTORS,
  materialExtensionFieldNames,
  MATERIAL_EXTENSION_NAMES,
  type MaterialExtensionName,
} from "./material-extension-registry";
import { normalizeParticleProperties } from "./particle-system";
import { isTerrainGeometry } from "./terrain";
import { isTerrainGrassLayer, isTerrainGrassMask } from "./terrain-grass";
import { isSerializableJsonValue } from "./component-registry";
import {
  PREFAB_DOCUMENT_SCHEMA_VERSION,
  type PrefabDocument,
} from "./prefab-document";
import {
  DEFAULT_SCENE_SETTINGS,
  SCENE_LIGHT_BAKE_QUALITIES,
  SCENE_LIGHT_BAKE_RESOLUTIONS,
  SCENE_POST_EFFECT_ORDER_IDS,
} from "./scene-settings";
import {
  VISUAL_PROJECT_SCHEMA_VERSION,
  type VisualProjectDocument,
  type VisualProjectKind,
} from "./project-document";
import {
  ANIMATION_SPEED_MAX,
  ANIMATION_SPEED_MIN,
  COLLIDER_FIT_MODES,
  COLLIDER_MESH_MODES,
  RIGID_BODY_AUTO_COLLIDERS,
  RIGID_BODY_TYPES,
  SCENE_DOCUMENT_SCHEMA_VERSION,
  SCRIPT_CONTRACT_VERSION,
  SCRIPT_RUN_MODES,
  migrateLegacyParentRigidBodies,
  type ComponentAuthoringMetadata,
  type SceneDocument,
  type ScriptRunMode,
} from "./scene-document";
import { migrateXriftComponentPlacementIntoTransform } from "./xrift-component-placement";

export type DocumentValidationIssue = {
  path: string;
  code: string;
  message: string;
};

export type ParseDocumentResult<Document> =
  | { ok: true; document: Document; issues: [] }
  | { ok: false; issues: DocumentValidationIssue[] };

export type VisualDocumentCodec<Document> = {
  serialize(document: Document): string;
  parse(json: string): ParseDocumentResult<Document>;
};

export const assetManifestCodec: VisualDocumentCodec<AssetManifest> = {
  serialize: stableSerializeJson,
  parse: parseAssetManifestJson,
};

export const sceneDocumentCodec: VisualDocumentCodec<SceneDocument> = {
  serialize: stableSerializeJson,
  parse: (json) => {
    const parsedJson = parseJson(json);
    if (!parsedJson.ok) return parsedJson;
    // The postprocessing section was introduced after the first scene format.
    // A few early documents serialized it as a bare boolean, which otherwise
    // makes the whole project fail to open with a type error. Normalize only
    // that legacy shape; canonical objects continue through strict validation.
    const migrated = migrateLegacyInteractionTriggerAssetReferences(
      migrateLegacyScenePostprocessing(parsedJson.value),
    );
    migrateGrabbableVectors(migrated);
    const issues = validateSceneDocument(migrated);
    const parsed: ParseDocumentResult<SceneDocument> = issues.length > 0
      ? { ok: false, issues }
      : { ok: true, document: migrated as SceneDocument, issues: [] };
    return parsed.ok
      ? {
          ok: true,
          document: migrateXriftComponentPlacementIntoTransform(
            migrateLegacyParentRigidBodies(parsed.document),
          ),
          issues: [],
        }
      : parsed;
  },
};

/**
 * Fills in the Interaction Trigger's Asset dependency list.
 *
 * It was added when a graph gained Asset-valued properties — a sky image a
 * viewer's button switches to. Every project saved before that has the field
 * missing, and it is derived from the graph anyway, so an empty list is both
 * correct and immediately rewritten by the next reference sync.
 */
function migrateLegacyInteractionTriggerAssetReferences(value: unknown): unknown {
  if (!isRecord(value) || !isRecord(value.entities)) return value;
  let changed = false;
  const entities = Object.fromEntries(
    Object.entries(value.entities).map(([entityId, entity]) => {
      if (!isRecord(entity) || !Array.isArray(entity.components)) {
        return [entityId, entity];
      }
      let entityChanged = false;
      const components = entity.components.map((component) => {
        if (
          !isRecord(component) ||
          component.type !== "interaction-trigger" ||
          Array.isArray(component.assetReferences)
        ) {
          return component;
        }
        entityChanged = true;
        return { ...component, assetReferences: [] };
      });
      if (!entityChanged) return [entityId, entity];
      changed = true;
      return [entityId, { ...entity, components }];
    }),
  );
  return changed ? { ...value, entities } : value;
}

function migrateLegacyScenePostprocessing(value: unknown): unknown {
  if (!isRecord(value) || !isRecord(value.settings)) return value;
  const raw = value.settings.postprocessing;
  if (raw === undefined || isRecord(raw)) return value;

  return {
    ...value,
    settings: {
      ...value.settings,
      postprocessing: {
        ...DEFAULT_SCENE_SETTINGS.postprocessing,
        order: [...DEFAULT_SCENE_SETTINGS.postprocessing.order],
        bloom: { ...DEFAULT_SCENE_SETTINGS.postprocessing.bloom },
        enabled:
          typeof raw === "boolean"
            ? raw
            : DEFAULT_SCENE_SETTINGS.postprocessing.enabled,
      },
    },
  };
}

// Called only on freshly decoded documents, before they enter editor state.
function migrateGrabbableVectors(document: unknown): void {
  if (!isRecord(document) || !isRecord(document.entities)) return;
  for (const entity of Object.values(document.entities)) {
    if (!isRecord(entity) || !Array.isArray(entity.components)) continue;
    for (const component of entity.components) {
      if (!isRecord(component) || component.type !== "xrift-component" || component.schemaId !== "xrift.grabbable") continue;
      if (!isRecord(component.properties)) continue;
      const transform = component.properties.transform;
      if (!isRecord(transform)) continue;
      for (const key of ["position", "rotation"]) {
        const vector = transform[key];
        if (Array.isArray(vector) && vector.length === 3 &&
            vector.every((axis): axis is number => typeof axis === "number" && Number.isFinite(axis))) {
          const [x, y, z] = vector;
          transform[key] = { x, y, z };
        }
      }
    }
  }
}

export const prefabDocumentCodec: VisualDocumentCodec<PrefabDocument> = {
  serialize: stableSerializeJson,
  parse: (json) => parseTypedDocument(json, validatePrefabDocument, migrateGrabbableVectors),
};

export const visualProjectDocumentCodec: VisualDocumentCodec<VisualProjectDocument> = {
  serialize: stableSerializeJson,
  parse: (json) => parseTypedDocument(json, validateVisualProjectDocument),
};

export function stableSerializeJson(value: unknown): string {
  return `${JSON.stringify(sortJsonValue(value), null, 2)}\n`;
}

export function parseAssetManifestJson(
  json: string,
): ParseDocumentResult<AssetManifest> {
  const parsed = parseJson(json);
  if (!parsed.ok) return parsed;
  const issues = validateAssetManifest(parsed.value);
  if (issues.length > 0) return { ok: false, issues };

  const manifest = parsed.value as AssetManifest;
  const assets = Object.fromEntries(
    Object.entries(manifest.assets).map(([id, asset]) => [
      id,
      asset.kind === "material"
        ? {
            ...asset,
            properties: normalizeMaterialProperties(
              asset.properties as unknown as Parameters<
                typeof normalizeMaterialProperties
              >[0],
            ),
            ...(asset.savedMToonSettings ? {
              savedMToonSettings: normalizeMaterialProperties({
                extensions: { VRMC_materials_mtoon: asset.savedMToonSettings },
              }).extensions.VRMC_materials_mtoon,
            } : {}),
          }
        : asset.kind === "texture"
          ? {
              ...asset,
              importSettings: normalizeTextureImportSettings(
                asset.importSettings,
              ),
            }
          : asset.kind === "skybox"
            ? migrateLegacySkyboxAsset(asset)
            : asset.kind === "particle"
              ? {
                  ...asset,
                  properties: normalizeParticleProperties(asset.properties),
                }
              : asset,
    ]),
  );
  return { ok: true, document: { ...manifest, assets }, issues: [] };
}

function migrateLegacySkyboxAsset(asset: SkyboxAsset): TextureAsset {
  const sourceFormat = legacySkyboxSourceFormat(asset);
  const legacy = { ...asset };
  delete (legacy as Partial<SkyboxAsset>).sourceFormat;
  delete (legacy as Partial<SkyboxAsset>).byteLength;
  return {
    ...legacy,
    kind: "texture",
    usage: "environment",
    projection: asset.projection,
    importSettings: normalizeTextureImportSettings({
      colorSpace: "linear",
      generateMipmaps: true,
      flipY: false,
      resize: { mode: "original" },
      compression: { format: "source", quality: 80 },
    }),
    importMetadata: {
      sourceFormat,
      mimeType:
        sourceFormat === "hdr"
          ? "image/vnd.radiance"
          : sourceFormat === "exr"
            ? "image/x-exr"
            : "image/png",
      byteLength: asset.byteLength ?? 0,
    },
  };
}

function legacySkyboxSourceFormat(asset: SkyboxAsset): TextureSourceFormat {
  if (asset.sourceFormat === "hdr" || asset.sourceFormat === "exr") {
    return asset.sourceFormat;
  }
  if (asset.source.kind === "project") {
    const extension = asset.source.relativePath.split(".").pop()?.toLowerCase();
    if (extension === "jpg" || extension === "jpeg") return "jpeg";
    if (extension === "webp") return "webp";
  }
  return "png";
}

export function validateAssetManifest(value: unknown): DocumentValidationIssue[] {
  const issues: DocumentValidationIssue[] = [];
  if (!isRecord(value)) {
    return [issue("$", "type", "AssetManifest must be an object")];
  }
  if (value.schemaVersion !== ASSET_MANIFEST_SCHEMA_VERSION) {
    issues.push(issue("$.schemaVersion", "schema-version", "Unsupported AssetManifest schema"));
  }
  if (!isRecord(value.assets)) {
    issues.push(issue("$.assets", "type", "assets must be a record"));
    return issues;
  }
  if (value.folders !== undefined && !isRecord(value.folders)) {
    issues.push(issue("$.folders", "type", "folders must be a record"));
  }

  const folderIds = new Set(Object.keys(isRecord(value.folders) ? value.folders : {}));
  if (isRecord(value.folders)) {
    for (const [id, candidate] of Object.entries(value.folders)) {
      const path = `$.folders.${id}`;
      if (!isRecord(candidate)) {
        issues.push(issue(path, "type", "folder must be an object"));
        continue;
      }
      if (candidate.id !== id || !isValidAssetFolderName(candidate.name)) {
        issues.push(issue(path, "folder", "folder id/name is invalid"));
      }
      if (
        candidate.parentId !== null &&
        (typeof candidate.parentId !== "string" || !folderIds.has(candidate.parentId))
      ) {
        issues.push(issue(`${path}.parentId`, "reference", "parent folder is missing"));
      }
      if (!Number.isInteger(candidate.order) || Number(candidate.order) < 0) {
        issues.push(issue(`${path}.order`, "range", "folder order must be a non-negative integer"));
      }
    }
  }

  const validKinds = new Set([
    "primitive",
    "model",
    "material",
    "texture",
    "skybox",
    "particle",
    "interactivity",
    "audio",
    "font",
    "lightmap",
    "script",
    "shader",
    "template",
  ]);
  const prefabPaths = new Map<string, string>();
  const projectSourcePaths = new Map<string, string[]>();
  for (const [id, candidate] of Object.entries(value.assets)) {
    const path = `$.assets.${id}`;
    if (!isRecord(candidate)) {
      issues.push(issue(path, "type", "asset must be an object"));
      continue;
    }
    if (candidate.id !== id || typeof candidate.name !== "string" || !candidate.name.trim()) {
      issues.push(issue(path, "asset", "asset id/name is invalid"));
    }
    if (!validKinds.has(String(candidate.kind))) {
      issues.push(issue(`${path}.kind`, "enum", "unknown asset kind"));
    }
    if (candidate.kind === "material") {
      validateMaterialAsset(candidate, path, value.assets, issues);
      validateImportedAssetProvenance(
        candidate.importedFromModel,
        `${path}.importedFromModel`,
        "material",
        issues,
      );
    }
    if (candidate.kind === "texture") {
      validateImportedAssetProvenance(
        candidate.importedFromModel,
        `${path}.importedFromModel`,
        "texture",
        issues,
      );
    }
    if (candidate.kind === "model") {
      issues.push(...validateModelAssetContract(candidate, value.assets, path));
    }
    if (candidate.kind === "interactivity") {
      if (
        candidate.extensionName !== "KHR_interactivity" ||
        candidate.specStatus !== "release-candidate-2026-07-16"
      ) {
        issues.push(
          issue(
            path,
            "interactivity-version",
            "Interactivity Asset must declare the supported KHR_interactivity release candidate",
          ),
        );
      }
      for (const diagnostic of validateKhrInteractivityExtension(candidate.extension)) {
        if (diagnostic.severity === "error") {
          issues.push(
            issue(
              `${path}.extension${diagnostic.path === "$" ? "" : diagnostic.path.slice(1)}`,
              "interactivity-graph",
              diagnostic.message,
            ),
          );
        }
      }
    }
    if (candidate.kind === "script") {
      if (candidate.contractVersion !== SCRIPT_ASSET_CONTRACT_VERSION) {
        issues.push(
          issue(
            `${path}.contractVersion`,
            "script-version",
            "Script Asset must declare the supported scripting contract version",
          ),
        );
      }
      if (
        !SCRIPT_ASSET_LANGUAGES.includes(
          candidate.language as ScriptAssetLanguage,
        )
      ) {
        issues.push(
          issue(`${path}.language`, "enum", "Script language must be ts or tsx"),
        );
      }
      // Source text is a project file by contract; a document-backed Script
      // would put executable code inside the manifest. See docs/SCRIPTING.md.
      if (!isRecord(candidate.source) || candidate.source.kind !== "project") {
        issues.push(
          issue(
            `${path}.source`,
            "script-source",
            "Script Asset source must be a project file",
          ),
        );
      }
    }
    if (candidate.kind === "shader") {
      if (candidate.contractVersion !== SHADER_ASSET_CONTRACT_VERSION) {
        issues.push(
          issue(
            `${path}.contractVersion`,
            "shader-version",
            "Shader Asset must declare the supported shader contract version",
          ),
        );
      }
      if (candidate.language !== "glsl") {
        issues.push(
          issue(`${path}.language`, "enum", "Shader language must be glsl"),
        );
      }
      if (!SHADER_ASSET_STAGES.includes(candidate.stage as (typeof SHADER_ASSET_STAGES)[number])) {
        issues.push(
          issue(`${path}.stage`, "enum", "Shader stage must be vertex or fragment"),
        );
      }
      if (!isRecord(candidate.source) || candidate.source.kind !== "project") {
        issues.push(
          issue(
            `${path}.source`,
            "shader-source",
            "Shader Asset source must be a project file",
          ),
        );
      }
    }
    /** A stored Audio Asset must name a supported format and its one mime type. */
    const isAudioFormatPair = (format: unknown, mimeType: unknown): boolean =>
      typeof format === "string" &&
      format in AUDIO_MIME_BY_FORMAT &&
      AUDIO_MIME_BY_FORMAT[format as keyof typeof AUDIO_MIME_BY_FORMAT] === mimeType;
    if (candidate.kind === "audio") {
      if (
        !isRecord(candidate.importMetadata) ||
        !(
          isAudioFormatPair(
            candidate.importMetadata.sourceFormat,
            candidate.importMetadata.mimeType,
          )
        ) ||
        !Number.isInteger(candidate.importMetadata.byteLength) ||
        Number(candidate.importMetadata.byteLength) <= 0
      ) {
        issues.push(
          issue(
            `${path}.importMetadata`,
            "audio-metadata",
            "Audio Asset metadata must describe a non-empty MP3 or WAV source",
          ),
        );
      }
      if (!isRecord(candidate.source) || candidate.source.kind !== "project") {
        issues.push(
          issue(
            `${path}.source`,
            "audio-source",
            "Audio Asset source must be project-relative",
          ),
        );
      }
    }
    /** A stored Font Asset must name a container Text can actually render. */
    const isFontFormatPair = (format: unknown, mimeType: unknown): boolean =>
      typeof format === "string" &&
      format in FONT_MIME_BY_FORMAT &&
      FONT_MIME_BY_FORMAT[format as keyof typeof FONT_MIME_BY_FORMAT] === mimeType;
    if (candidate.kind === "font") {
      if (
        !isRecord(candidate.importMetadata) ||
        !isFontFormatPair(
          candidate.importMetadata.sourceFormat,
          candidate.importMetadata.mimeType,
        ) ||
        !Number.isInteger(candidate.importMetadata.byteLength) ||
        Number(candidate.importMetadata.byteLength) <= 0
      ) {
        issues.push(
          issue(
            `${path}.importMetadata`,
            "font-metadata",
            "Font Asset metadata must describe a non-empty TTF, OTF or WOFF source",
          ),
        );
      }
      if (!isRecord(candidate.source) || candidate.source.kind !== "project") {
        issues.push(
          issue(
            `${path}.source`,
            "font-source",
            "Font Asset source must be project-relative",
          ),
        );
      }
    }
    if (candidate.kind === "lightmap") {
      const lightmap = candidate.lightmap;
      if (
        !isRecord(lightmap) ||
        lightmap.formatVersion !== LIGHTMAP_ASSET_FORMAT_VERSION ||
        !Number.isInteger(lightmap.size) ||
        Number(lightmap.size) <= 0 ||
        typeof lightmap.dataPath !== "string" ||
        !lightmap.dataPath ||
        typeof lightmap.sceneId !== "string" ||
        !isUniqueStringArray(lightmap.entityIds, true) ||
        !isUniqueStringArray(lightmap.bakedLightComponentIds, true)
      ) {
        issues.push(
          issue(
            `${path}.lightmap`,
            "lightmap-metadata",
            "Lightmap Asset must describe its image size, UV data and baked Scene",
          ),
        );
      }
      if (!isRecord(candidate.source) || candidate.source.kind !== "project") {
        issues.push(
          issue(
            `${path}.source`,
            "lightmap-source",
            "Lightmap Asset image must be a project file",
          ),
        );
      }
    }
    if (
      candidate.folderId !== undefined &&
      candidate.folderId !== null &&
      (typeof candidate.folderId !== "string" || !folderIds.has(candidate.folderId))
    ) {
      issues.push(issue(`${path}.folderId`, "reference", "asset folder is missing"));
    }
    if (isRecord(candidate.source) && candidate.source.kind === "project") {
      if (typeof candidate.source.relativePath !== "string") {
        issues.push(issue(`${path}.source.relativePath`, "path", "project asset path is required"));
      } else {
        const owners = projectSourcePaths.get(candidate.source.relativePath) ?? [];
        projectSourcePaths.set(candidate.source.relativePath, [...owners, id]);
      }
    }

    const isPrefab = candidate.templateType === "prefab" || "prefabPath" in candidate;
    if (isPrefab) {
      const prefabPath = candidate.prefabPath;
      if (
        candidate.kind !== "template" ||
        candidate.templateType !== "prefab" ||
        typeof prefabPath !== "string" ||
        !isPrefabDocumentPath(prefabPath) ||
        candidate.templatePath !== prefabPath ||
        !isRecord(candidate.source) ||
        candidate.source.kind !== "project" ||
        candidate.source.relativePath !== prefabPath
      ) {
        issues.push(
          issue(
            path,
            "prefab-asset",
            "Prefab asset paths must agree and stay under prefabs/**.prefab.json",
          ),
        );
      } else if (prefabPaths.has(prefabPath)) {
        issues.push(issue(`${path}.prefabPath`, "duplicate", "Prefab path is already used"));
      } else {
        prefabPaths.set(prefabPath, id);
      }
    }
  }
  for (const [prefabPath, assetId] of prefabPaths) {
    const owners = projectSourcePaths.get(prefabPath) ?? [];
    if (owners.length !== 1 || owners[0] !== assetId) {
      issues.push(
        issue(
          `$.assets.${assetId}.prefabPath`,
          "collision",
          "Prefab path is also used by another manifest asset",
        ),
      );
    }
  }
  return issues;
}

function validateImportedAssetProvenance(
  value: unknown,
  path: string,
  kind: "material" | "texture",
  issues: DocumentValidationIssue[],
): void {
  if (value === undefined) return;
  if (!isRecord(value)) {
    issues.push(issue(path, "type", "imported model provenance must be an object"));
    return;
  }
  if (typeof value.modelAssetId !== "string" || !value.modelAssetId.trim()) {
    issues.push(issue(`${path}.modelAssetId`, "required", "source Model Asset ID is required"));
  }
  if (typeof value.sourceHash !== "string" || !/^[a-f0-9]{64}$/.test(value.sourceHash)) {
    issues.push(issue(`${path}.sourceHash`, "hash", "source Model hash must be SHA-256"));
  }
  if (typeof value.isUserOverridden !== "boolean") {
    issues.push(issue(`${path}.isUserOverridden`, "type", "override state must be boolean"));
  }
  if (kind === "material") {
    if (!Number.isInteger(value.sourceMaterialIndex) || Number(value.sourceMaterialIndex) < 0) {
      issues.push(issue(`${path}.sourceMaterialIndex`, "range", "source Material index is invalid"));
    }
    if (typeof value.sourceMaterialName !== "string" || !value.sourceMaterialName.trim()) {
      issues.push(issue(`${path}.sourceMaterialName`, "required", "source Material name is required"));
    }
    if (typeof value.sourceSlotId !== "string" || !value.sourceSlotId.trim()) {
      issues.push(issue(`${path}.sourceSlotId`, "required", "source Material slot ID is required"));
    }
    return;
  }
  if (!Number.isInteger(value.sourceImageIndex) || Number(value.sourceImageIndex) < 0) {
    issues.push(issue(`${path}.sourceImageIndex`, "range", "source image index is invalid"));
  }
  if (!Number.isInteger(value.sourceTextureIndex) || Number(value.sourceTextureIndex) < -1) {
    issues.push(issue(`${path}.sourceTextureIndex`, "range", "source Texture index is invalid"));
  }
}

const SUPPORTED_MATERIAL_EXTENSIONS = new Set<string>(MATERIAL_EXTENSION_NAMES);

function validateMaterialAsset(
  asset: Record<string, unknown>,
  path: string,
  assets: Record<string, unknown>,
  issues: DocumentValidationIssue[],
): void {
  if (asset.savedMToonSettings !== undefined) {
    const savedPath = `${path}.savedMToonSettings`;
    if (!isRecord(asset.savedMToonSettings)) {
      issues.push(issue(savedPath, "type", "saved MToon settings must be an object"));
    } else {
      validateMaterialExtension("VRMC_materials_mtoon", asset.savedMToonSettings, savedPath, assets, issues);
    }
  }
  if (
    asset.shader !== undefined &&
    !isOpenBrushMaterialShader(asset.shader) &&
    !isClassicR3fMaterialShader(asset.shader)
  ) {
    issues.push(
      issue(
        `${path}.shader`,
        "custom-material",
        "Custom Material shader descriptor is invalid",
      ),
    );
  }
  if (isClassicR3fMaterialShader(asset.shader)) {
    for (const [uniformName, uniform] of Object.entries(
      asset.shader.uniforms,
    )) {
      // A cube map names six Assets; every other texture kind names one.
      classicShaderUniformTextureAssetIds(uniform).forEach((assetId, index) => {
        const texture = assets[assetId];
        if (isRecord(texture) && texture.kind === "texture") return;
        issues.push(
          issue(
            uniform.kind === "texture-cube"
              ? `${path}.shader.uniforms.${uniformName}.faces.${index}.textureAssetId`
              : `${path}.shader.uniforms.${uniformName}.textureAssetId`,
            "reference",
            "Classic shader uniform must reference a Texture Asset",
          ),
        );
      });
    }
    if (asset.shader.sourceModelAssetId) {
      const model = assets[asset.shader.sourceModelAssetId];
      if (!isRecord(model) || model.kind !== "model") {
        issues.push(
          issue(
            `${path}.shader.sourceModelAssetId`,
            "reference",
            "Classic shader preview must reference a Model Asset",
          ),
        );
      }
    }
  }
  if (!isRecord(asset.properties)) {
    issues.push(issue(`${path}.properties`, "type", "material properties must be an object"));
    return;
  }
  const properties = asset.properties;
  validateMaterialTextureInfo(properties.opacityTexture, `${path}.properties.opacityTexture`, assets, issues, "core");
  if (isRecord(properties.pbrMetallicRoughness)) {
    validateMaterialTextureInfo(
      properties.pbrMetallicRoughness.baseColorTexture,
      `${path}.properties.pbrMetallicRoughness.baseColorTexture`,
      assets,
      issues,
      "core",
    );
    validateMaterialTextureInfo(
      properties.pbrMetallicRoughness.metallicRoughnessTexture,
      `${path}.properties.pbrMetallicRoughness.metallicRoughnessTexture`,
      assets,
      issues,
      "core",
    );
  }
  validateMaterialTextureInfo(
    properties.normalTexture,
    `${path}.properties.normalTexture`,
    assets,
    issues,
    "normal",
  );
  validateMaterialTextureInfo(
    properties.occlusionTexture,
    `${path}.properties.occlusionTexture`,
    assets,
    issues,
    "occlusion",
  );
  validateMaterialTextureInfo(
    properties.emissiveTexture,
    `${path}.properties.emissiveTexture`,
    assets,
    issues,
    "core",
  );
  if (properties.extensions === undefined) return;
  if (!isRecord(properties.extensions)) {
    issues.push(
      issue(`${path}.properties.extensions`, "type", "material extensions must be an object"),
    );
    return;
  }

  const extensions = properties.extensions;
  const extensionNames = Object.keys(extensions);
  for (const extensionName of extensionNames) {
    const extensionPath = `${path}.properties.extensions.${extensionName}`;
    if (!SUPPORTED_MATERIAL_EXTENSIONS.has(extensionName)) {
      issues.push(
        issue(
          extensionPath,
          "unsupported-extension",
          `Material extension is not supported by this editor: ${extensionName}`,
        ),
      );
      continue;
    }
    const extension = extensions[extensionName];
    if (!isRecord(extension)) {
      issues.push(issue(extensionPath, "type", "material extension must be an object"));
      continue;
    }
    validateMaterialExtension(
      extensionName,
      extension,
      extensionPath,
      assets,
      issues,
    );
  }

  const exclusive = MATERIAL_EXTENSION_NAMES.find(
    (name) =>
      MATERIAL_EXTENSION_DESCRIPTORS[name].exclusive === true &&
      name in extensions,
  );
  if (exclusive && extensionNames.some((name) => name !== exclusive &&
    !(SUPPORTED_MATERIAL_EXTENSIONS.has(name) && MATERIAL_EXTENSION_DESCRIPTORS[name as MaterialExtensionName].compatibleWithUnlit))) {
    issues.push(
      issue(
        `${path}.properties.extensions.${exclusive}`,
        "extension-conflict",
        "KHR_materials_unlit cannot be combined with lighting material extensions",
      ),
    );
  }
  for (const name of MATERIAL_EXTENSION_NAMES) {
    if (!(name in extensions)) continue;
    for (const required of MATERIAL_EXTENSION_DESCRIPTORS[name].requires ?? []) {
      if (required in extensions) continue;
      issues.push(
        issue(
          `${path}.properties.extensions.${name}`,
          "extension-dependency",
          `${name} requires ${required}`,
        ),
      );
    }
  }
}

function validateMaterialExtension(
  extensionName: string,
  extension: Record<string, unknown>,
  path: string,
  assets: Record<string, unknown>,
  issues: DocumentValidationIssue[],
): void {
  const name = extensionName as MaterialExtensionName;
  const descriptor = MATERIAL_EXTENSION_DESCRIPTORS[name];
  validateKnownKeys(
    extension,
    materialExtensionFieldNames(name),
    path,
    issues,
  );
  for (const field of descriptor.fields) {
    const key = field.name;
    if (field.kind === "enum" && field.required && !(key in extension)) {
      issues.push(issue(`${path}.${key}`, "required", `${key} is required`));
    }
    if (!(key in extension)) continue;
    switch (field.kind) {
      case "boolean":
        if (typeof extension[key] !== "boolean") {
          issues.push(issue(`${path}.${key}`, "type", `${key} must be a boolean`));
        }
        break;
      case "enum":
        if (typeof extension[key] !== "string" || !field.values.includes(extension[key] as string)) {
          issues.push(issue(`${path}.${key}`, "enum", `${key} must be ${field.values.join(" or ")}`));
        }
        break;
      case "integer":
        validateOptionalNumber(extension, key, path, issues,
          (value) => isFiniteNumber(value) && Number.isInteger(value) && value >= field.minimum && value <= field.maximum,
          `an integer from ${field.minimum} to ${field.maximum}`);
        break;
      case "booleanRecord": {
        const record = extension[key];
        if (!isRecord(record)) {
          issues.push(issue(`${path}.${key}`, "type", `${key} must be an object`));
          break;
        }
        validateKnownKeys(record, field.keys, `${path}.${key}`, issues);
        for (const [flag, value] of Object.entries(record)) {
          if (typeof value !== "boolean") issues.push(issue(`${path}.${key}.${flag}`, "type", `${flag} must be a boolean`));
        }
        break;
      }
      case "texture":
        validateMaterialTextureInfo(
          extension[key],
          `${path}.${key}`,
          assets,
          issues,
          "core",
        );
        break;
      case "normalTexture":
        validateMaterialTextureInfo(
          extension[key],
          `${path}.${key}`,
          assets,
          issues,
          "normal",
        );
        break;
      case "unit":
        validateOptionalNumber(
          extension,
          key,
          path,
          issues,
          isUnitNumber,
          "from 0 to 1",
        );
        break;
      case "nonNegative":
        validateOptionalNumber(
          extension,
          key,
          path,
          issues,
          isNonNegativeNumber,
          "a finite non-negative number",
        );
        break;
      case "finite":
        validateOptionalNumber(
          extension,
          key,
          path,
          issues,
          isFiniteNumber,
          "a finite number",
        );
        break;
      case "atLeastOne":
        validateOptionalNumber(
          extension,
          key,
          path,
          issues,
          (value) => isFiniteNumber(value) && value >= 1,
          "a finite number greater than or equal to 1",
        );
        break;
      case "ior":
        validateOptionalNumber(
          extension,
          key,
          path,
          issues,
          (value) => isFiniteNumber(value) && (value === 0 || value >= 1),
          "0 or a finite number greater than or equal to 1",
        );
        break;
      case "positiveOptional":
        validateOptionalNumber(
          extension,
          key,
          path,
          issues,
          (value) => isFiniteNumber(value) && value > 0,
          "a finite number greater than 0, or omitted for infinity",
        );
        break;
      case "unitColor3":
        validateOptionalColor3(
          extension,
          key,
          path,
          issues,
          isUnitColor3,
          "three numbers from 0 to 1",
        );
        break;
      case "nonNegativeColor3":
        validateOptionalColor3(
          extension,
          key,
          path,
          issues,
          isNonNegativeColor3,
          "three finite non-negative numbers",
        );
        break;
    }
  }
}

function validateKnownKeys(
  value: Record<string, unknown>,
  allowed: readonly string[],
  path: string,
  issues: DocumentValidationIssue[],
): void {
  const allowedKeys = new Set(allowed);
  for (const key of Object.keys(value)) {
    if (!allowedKeys.has(key)) {
      issues.push(
        issue(
          `${path}.${key}`,
          "unsupported-property",
          `property is not supported: ${key}`,
        ),
      );
    }
  }
}

function validateOptionalNumber(
  value: Record<string, unknown>,
  key: string,
  path: string,
  issues: DocumentValidationIssue[],
  predicate: (value: unknown) => boolean,
  expected: string,
): void {
  if (!(key in value)) return;
  if (!predicate(value[key])) {
    issues.push(issue(`${path}.${key}`, "range", `${key} must be ${expected}`));
  }
}

function validateOptionalColor3(
  value: Record<string, unknown>,
  key: string,
  path: string,
  issues: DocumentValidationIssue[],
  predicate: (value: unknown) => boolean,
  expected: string,
): void {
  if (!(key in value)) return;
  if (!predicate(value[key])) {
    issues.push(issue(`${path}.${key}`, "range", `${key} must contain ${expected}`));
  }
}

function validateMaterialTextureInfo(
  value: unknown,
  path: string,
  assets: Record<string, unknown>,
  issues: DocumentValidationIssue[],
  kind: "core" | "normal" | "occlusion",
): void {
  if (value === undefined) return;
  if (!isRecord(value)) {
    issues.push(issue(path, "type", "texture info must be an object"));
    return;
  }
  validateKnownKeys(
    value,
    [
      "textureAssetId",
      "texCoord",
      "transform",
      ...(kind === "normal" ? ["scale"] : []),
      ...(kind === "occlusion" ? ["strength"] : []),
    ],
    path,
    issues,
  );
  if (typeof value.textureAssetId !== "string" || !value.textureAssetId.trim()) {
    issues.push(issue(`${path}.textureAssetId`, "reference", "texture asset id is required"));
  } else {
    const referenced = assets[value.textureAssetId];
    if (!isRecord(referenced) || referenced.kind !== "texture") {
      issues.push(
        issue(`${path}.textureAssetId`, "reference", "referenced texture asset is missing"),
      );
    } else if (
      referenced.usage === "environment" ||
      (isRecord(referenced.importMetadata) &&
        (referenced.importMetadata.sourceFormat === "hdr" ||
          referenced.importMetadata.sourceFormat === "exr"))
    ) {
      issues.push(
        issue(
          `${path}.textureAssetId`,
          "texture-usage",
          "environment texture cannot be used as a surface material texture",
        ),
      );
    }
  }
  if (!Number.isInteger(value.texCoord) || Number(value.texCoord) < 0) {
    issues.push(
      issue(`${path}.texCoord`, "range", "texture coordinate must be a non-negative integer"),
    );
  }
  if (kind === "normal" && !isFiniteNumber(value.scale)) {
    issues.push(issue(`${path}.scale`, "range", "normal texture scale must be finite"));
  }
  if (kind === "occlusion" && !isUnitNumber(value.strength)) {
    issues.push(
      issue(`${path}.strength`, "range", "occlusion texture strength must be from 0 to 1"),
    );
  }
  validateMaterialTextureTransform(value.transform, `${path}.transform`, issues);
}

function validateMaterialTextureTransform(
  value: unknown,
  path: string,
  issues: DocumentValidationIssue[],
): void {
  if (value === undefined) return;
  if (!isRecord(value)) {
    issues.push(issue(path, "type", "texture transform must be an object"));
    return;
  }
  validateKnownKeys(value, ["offset", "rotation", "scale"], path, issues);
  if (!isFiniteVector2(value.offset)) {
    issues.push(issue(`${path}.offset`, "range", "texture offset must contain two finite numbers"));
  }
  if (!isFiniteNumber(value.rotation)) {
    issues.push(issue(`${path}.rotation`, "range", "texture rotation must be finite"));
  }
  if (!isFiniteVector2(value.scale)) {
    issues.push(issue(`${path}.scale`, "range", "texture scale must contain two finite numbers"));
  }
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function isFiniteVector2(value: unknown): value is [number, number] {
  return Array.isArray(value) && value.length === 2 && value.every(isFiniteNumber);
}

function isUnitNumber(value: unknown): value is number {
  return isFiniteNumber(value) && value >= 0 && value <= 1;
}

function isNonNegativeNumber(value: unknown): value is number {
  return isFiniteNumber(value) && value >= 0;
}

function isUnitColor3(value: unknown): value is [number, number, number] {
  return Array.isArray(value) && value.length === 3 && value.every(isUnitNumber);
}

function isNonNegativeColor3(value: unknown): value is [number, number, number] {
  return (
    Array.isArray(value) &&
    value.length === 3 &&
    value.every(isNonNegativeNumber)
  );
}

export function validateSceneDocument(value: unknown): DocumentValidationIssue[] {
  const issues = validateEntityDocument(
    value,
    SCENE_DOCUMENT_SCHEMA_VERSION,
    "SceneDocument",
    true,
  );
  if (isRecord(value) && value.settings !== undefined) {
    validateSceneSettings(value.settings, "$.settings", issues);
  }
  validateSceneComponentShapes(value, issues);
  return issues;
}

function validateSceneSettings(
  value: unknown,
  path: string,
  issues: DocumentValidationIssue[],
): void {
  if (!isRecord(value)) {
    issues.push(issue(path, "type", "scene settings must be an object"));
    return;
  }
  validateKnownKeys(
    value,
    [
      "shadowMapType",
      "skybox",
      "fog",
      "ambient",
      "camera",
      "postprocessing",
      "vegetation",
      "physics",
      "lightBake",
      "editor",
    ],
    path,
    issues,
  );
  if (value.shadowMapType !== undefined &&
      value.shadowMapType !== "basic" &&
      value.shadowMapType !== "pcf" &&
      value.shadowMapType !== "pcfSoft" &&
      value.shadowMapType !== "vsm") {
    issues.push(issue(`${path}.shadowMapType`, "value", "shadowMapType must be basic, pcf, pcfSoft, or vsm"));
  }
  validateSceneSettingsObject(
    value.skybox,
    [
      "enabled",
      "iblEnabled",
      "projection",
      "imageAssetId",
      "materialAssetId",
      "topColor",
      "bottomColor",
      "offset",
      "exponent",
      "rotationDegrees",
      "flipY",
      "exposure",
      "meshPosition",
      "meshRotationDegrees",
      "meshScale",
      "center",
    ],
    `${path}.skybox`,
    issues,
    (entry) => {
      validateBoolean(entry, "enabled", `${path}.skybox`, issues);
      validateBoolean(entry, "iblEnabled", `${path}.skybox`, issues);
      validateColor(entry, "topColor", `${path}.skybox`, issues);
      validateColor(entry, "bottomColor", `${path}.skybox`, issues);
      validateFinite(entry, "offset", `${path}.skybox`, issues);
      validateFinite(entry, "exponent", `${path}.skybox`, issues, 0.01);
      if (
        entry.projection !== undefined &&
        entry.projection !== "infinite" &&
        entry.projection !== "box" &&
        entry.projection !== "dome"
      ) {
        issues.push(
          issue(
            `${path}.skybox.projection`,
            "enum",
            "projection must be infinite, box, or dome",
          ),
        );
      }
      if (
        entry.imageAssetId !== undefined &&
        (typeof entry.imageAssetId !== "string" || !entry.imageAssetId.trim())
      ) {
        issues.push(issue(`${path}.skybox.imageAssetId`, "type", "imageAssetId must be a non-empty string when set"));
      }
      if (
        entry.materialAssetId !== undefined &&
        (typeof entry.materialAssetId !== "string" || !entry.materialAssetId.trim())
      ) {
        issues.push(issue(`${path}.skybox.materialAssetId`, "type", "materialAssetId must be a non-empty string when set"));
      }
      validateFinite(entry, "rotationDegrees", `${path}.skybox`, issues);
      validateBoolean(entry, "flipY", `${path}.skybox`, issues);
      validateFinite(entry, "exposure", `${path}.skybox`, issues, 0);
      validateOptionalVec3(entry, "meshPosition", `${path}.skybox`, issues);
      validateOptionalVec3(
        entry,
        "meshRotationDegrees",
        `${path}.skybox`,
        issues,
      );
      validateOptionalVec3(
        entry,
        "meshScale",
        `${path}.skybox`,
        issues,
        0.001,
      );
      validateOptionalVec3(entry, "center", `${path}.skybox`, issues);
    },
  );
  validateSceneSettingsObject(
    value.fog,
    ["enabled", "color", "near", "far"],
    `${path}.fog`,
    issues,
    (entry) => {
      validateBoolean(entry, "enabled", `${path}.fog`, issues);
      validateColor(entry, "color", `${path}.fog`, issues);
      validateFinite(entry, "near", `${path}.fog`, issues, 0);
      validateFinite(entry, "far", `${path}.fog`, issues, 0.001);
      if (
        isFiniteNumber(entry.near) &&
        isFiniteNumber(entry.far) &&
        entry.far <= entry.near
      ) {
        issues.push(issue(`${path}.fog.far`, "range", "fog far must be greater than near"));
      }
    },
  );
  validateSceneSettingsObject(
    value.ambient,
    ["enabled", "color", "intensity"],
    `\.ambient`,
    issues,
    (entry) => {
      validateBoolean(entry, "enabled", `\.ambient`, issues);
      validateColor(entry, "color", `\.ambient`, issues);
      validateFinite(entry, "intensity", `\.ambient`, issues, 0);
    },
  );
  validateSceneSettingsObject(
    value.camera,
    ["near", "far", "fov"],
    `${path}.camera`,
    issues,
    (entry) => {
      validateFinite(entry, "near", `${path}.camera`, issues, 0.0001);
      validateFinite(entry, "far", `${path}.camera`, issues, 0.0001);
      validateFinite(entry, "fov", `${path}.camera`, issues, 1);
      if (
        isFiniteNumber(entry.near) &&
        isFiniteNumber(entry.far) &&
        entry.far <= entry.near
      ) {
        issues.push(issue(`${path}.camera.far`, "range", "camera far must be greater than near"));
      }
    },
  );
  validateSceneSettingsObject(
    value.postprocessing,
    ["enabled", "order", "hdr", "bloom", "ao", "grading", "exposure"],
    `${path}.postprocessing`,
    issues,
    (entry) => {
      validateBoolean(entry, "enabled", `${path}.postprocessing`, issues);
      validateFinite(entry, "exposure", `${path}.postprocessing`, issues, 0);
      validatePostEffectOrder(entry, `${path}.postprocessing`, issues);
      validateSceneSettingsObject(
        entry.hdr,
        ["enabled", "toneMapping"],
        `${path}.postprocessing.hdr`,
        issues,
        (hdr) => {
          validateBoolean(
            hdr,
            "enabled",
            `${path}.postprocessing.hdr`,
            issues,
          );
          if (
            hdr.toneMapping !== undefined &&
            hdr.toneMapping !== "aces" &&
            hdr.toneMapping !== "none"
          ) {
            issues.push(
              issue(
                `${path}.postprocessing.hdr.toneMapping`,
                "value",
                "toneMapping must be aces or none",
              ),
            );
          }
        },
      );
      validateSceneSettingsObject(
        entry.bloom,
        ["enabled", "threshold", "strength", "radius"],
        `${path}.postprocessing.bloom`,
        issues,
        (bloom) => {
          validateBoolean(
            bloom,
            "enabled",
            `${path}.postprocessing.bloom`,
            issues,
          );
          validateFinite(
            bloom,
            "threshold",
            `${path}.postprocessing.bloom`,
            issues,
            0,
          );
          validateFinite(
            bloom,
            "strength",
            `${path}.postprocessing.bloom`,
            issues,
            0,
          );
          validateFinite(
            bloom,
            "radius",
            `${path}.postprocessing.bloom`,
            issues,
            0,
          );
        },
      );
      validateSceneSettingsObject(
        entry.grading,
        ["enabled", "contrast", "saturation", "temperature", "tint"],
        `\.postprocessing.grading`,
        issues,
        (grading) => {
          validateBoolean(
            grading,
            "enabled",
            `\.postprocessing.grading`,
            issues,
          );
          validateFinite(
            grading,
            "contrast",
            `\.postprocessing.grading`,
            issues,
            0,
          );
          validateFinite(
            grading,
            "saturation",
            `\.postprocessing.grading`,
            issues,
            0,
          );
          validateFinite(
            grading,
            "temperature",
            `\.postprocessing.grading`,
            issues,
          );
          validateFinite(
            grading,
            "tint",
            `\.postprocessing.grading`,
            issues,
          );
        },
      );
      validateSceneSettingsObject(
        entry.ao,
        ["enabled", "radius", "minDistance", "maxDistance"],
        `${path}.postprocessing.ao`,
        issues,
        (ao) => {
          validateBoolean(
            ao,
            "enabled",
            `${path}.postprocessing.ao`,
            issues,
          );
          validateFinite(ao, "radius", `${path}.postprocessing.ao`, issues, 0.1);
          validateFinite(
            ao,
            "minDistance",
            `${path}.postprocessing.ao`,
            issues,
            0,
          );
          validateFinite(
            ao,
            "maxDistance",
            `${path}.postprocessing.ao`,
            issues,
            0.001,
          );
          if (
            isFiniteNumber(ao.minDistance) &&
            isFiniteNumber(ao.maxDistance) &&
            ao.maxDistance <= ao.minDistance
          ) {
            issues.push(
              issue(
                `${path}.postprocessing.ao.maxDistance`,
                "range",
                "AO maxDistance must be greater than minDistance",
              ),
            );
          }
        },
      );
    },
  );
  validateSceneSettingsObject(
    value.vegetation,
    [
      "enabled",
      "windStrength",
      "windSpeed",
      "gustStrength",
      "windDirectionDegrees",
    ],
    `${path}.vegetation`,
    issues,
    (entry) => {
      validateBoolean(entry, "enabled", `${path}.vegetation`, issues);
      validateFinite(entry, "windStrength", `${path}.vegetation`, issues, 0);
      validateFinite(entry, "windSpeed", `${path}.vegetation`, issues, 0);
      validateFinite(entry, "gustStrength", `${path}.vegetation`, issues, 0);
      validateFinite(entry, "windDirectionDegrees", `${path}.vegetation`, issues);
    },
  );
  validateSceneSettingsObject(
    value.physics,
    ["gravity", "allowInfiniteJump"],
    `${path}.physics`,
    issues,
    (entry) => {
      // Zero gravity is a valid world; only a negative magnitude is rejected,
      // because XRift derives the downward direction from this value.
      validateFinite(entry, "gravity", `${path}.physics`, issues, 0);
      validateBoolean(entry, "allowInfiniteJump", `${path}.physics`, issues);
    },
  );
  validateSceneSettingsObject(
    value.lightBake,
    ["lightmapAssetId", "resolution", "quality", "softness"],
    `${path}.lightBake`,
    issues,
    (entry) => {
      if (entry.lightmapAssetId !== undefined && typeof entry.lightmapAssetId !== "string") {
        issues.push(issue(`${path}.lightBake.lightmapAssetId`, "type", "lightmapAssetId must be a string"));
      }
      if (
        entry.resolution !== undefined &&
        !(SCENE_LIGHT_BAKE_RESOLUTIONS as readonly unknown[]).includes(entry.resolution)
      ) {
        issues.push(issue(`${path}.lightBake.resolution`, "value", "lightmap resolution must be 256, 512, 1024, 2048 or 4096"));
      }
      if (
        entry.quality !== undefined &&
        !(SCENE_LIGHT_BAKE_QUALITIES as readonly unknown[]).includes(entry.quality)
      ) {
        issues.push(issue(`${path}.lightBake.quality`, "value", "light bake quality must be draft, standard or high"));
      }
      validateFinite(entry, "softness", `${path}.lightBake`, issues, 0);
    },
  );
  validateSceneSettingsObject(
    value.editor,
    ["backgroundColor", "gizmo"],
    `${path}.editor`,
    issues,
    (entry) => {
      validateColor(entry, "backgroundColor", `${path}.editor`, issues);
      validateSceneSettingsObject(
        entry.gizmo,
        [
          "size",
          "gridVisible",
          "gridSize",
          "gridDivisions",
          "snapEnabled",
          "snapHoldShift",
          "translateSnap",
          "rotateSnapDegrees",
          "scaleSnap",
        ],
        `${path}.editor.gizmo`,
        issues,
        (gizmo) => {
          validateFinite(gizmo, "size", `${path}.editor.gizmo`, issues, 0.1);
          validateBoolean(gizmo, "gridVisible", `${path}.editor.gizmo`, issues);
          validateFinite(gizmo, "gridSize", `${path}.editor.gizmo`, issues, 1);
          if (
            gizmo.gridDivisions !== undefined &&
            (!Number.isInteger(gizmo.gridDivisions) ||
              Number(gizmo.gridDivisions) < 1)
          ) {
            issues.push(issue(`${path}.editor.gizmo.gridDivisions`, "range", "grid divisions must be a positive integer"));
          }
          validateBoolean(gizmo, "snapEnabled", `${path}.editor.gizmo`, issues);
          validateBoolean(gizmo, "snapHoldShift", `${path}.editor.gizmo`, issues);
          validateFinite(gizmo, "translateSnap", `${path}.editor.gizmo`, issues, 0.001);
          validateFinite(gizmo, "rotateSnapDegrees", `${path}.editor.gizmo`, issues, 0.1);
          validateFinite(gizmo, "scaleSnap", `${path}.editor.gizmo`, issues, 0.001);
        },
      );
    },
  );
}

/**
 * Validates one scene settings section. An absent section is valid: sections
 * keep being added to SceneSettings, and resolveSceneSettings fills the default
 * for every one it does not find. Requiring a section here would mean every
 * project saved before that section existed stops opening after an update.
 * Only a section that is present but not an object is a real defect.
 */
/**
 * The author's layer order. Absent is valid — resolveSceneSettings supplies the
 * default — and so is a shorter list, because a project saved before a layer
 * existed cannot name it. Only an entry that is present and unknown, or one
 * repeated, is reported.
 */
function validatePostEffectOrder(
  value: Record<string, unknown>,
  path: string,
  issues: DocumentValidationIssue[],
): void {
  const order = value.order;
  if (order === undefined) return;
  if (!Array.isArray(order)) {
    issues.push(issue(`${path}.order`, "type", "order must be an array"));
    return;
  }
  const seen = new Set<string>();
  for (const entry of order) {
    if (
      typeof entry !== "string" ||
      !(SCENE_POST_EFFECT_ORDER_IDS as readonly string[]).includes(entry)
    ) {
      issues.push(
        issue(
          `${path}.order`,
          "enum",
          `order entries must be one of ${SCENE_POST_EFFECT_ORDER_IDS.join(", ")}`,
        ),
      );
      continue;
    }
    if (seen.has(entry)) {
      issues.push(
        issue(`${path}.order`, "duplicate", `order lists ${entry} more than once`),
      );
    }
    seen.add(entry);
  }
}

function validateSceneSettingsObject(
  value: unknown,
  keys: readonly string[],
  path: string,
  issues: DocumentValidationIssue[],
  validate: (entry: Record<string, unknown>) => void,
): void {
  if (value === undefined) return;
  if (!isRecord(value)) {
    issues.push(issue(path, "type", "scene settings section must be an object"));
    return;
  }
  validateKnownKeys(value, keys, path, issues);
  validate(value);
}

// The field-level helpers below follow the same rule as the section helper: an
// absent value takes the default from resolveSceneSettings, so only a value
// that is present and wrong is reported.

function validateBoolean(
  value: Record<string, unknown>,
  key: string,
  path: string,
  issues: DocumentValidationIssue[],
): void {
  if (value[key] === undefined) return;
  if (typeof value[key] !== "boolean") {
    issues.push(issue(`${path}.${key}`, "type", `${key} must be a boolean`));
  }
}

function validateColor(
  value: Record<string, unknown>,
  key: string,
  path: string,
  issues: DocumentValidationIssue[],
): void {
  if (value[key] === undefined) return;
  if (typeof value[key] !== "string" || !/^#[0-9a-f]{6}$/i.test(value[key])) {
    issues.push(issue(`${path}.${key}`, "color", `${key} must be a #RRGGBB color`));
  }
}

function validateFinite(
  value: Record<string, unknown>,
  key: string,
  path: string,
  issues: DocumentValidationIssue[],
  min?: number,
): void {
  if (value[key] === undefined) return;
  if (!isFiniteNumber(value[key]) || (min !== undefined && value[key] < min)) {
    issues.push(issue(`${path}.${key}`, "range", `${key} must be a finite number${min === undefined ? "" : ` greater than or equal to ${min}`}`));
  }
}

export function validatePrefabDocument(value: unknown): DocumentValidationIssue[] {
  const issues = validateEntityDocument(
    value,
    PREFAB_DOCUMENT_SCHEMA_VERSION,
    "PrefabDocument",
    false,
  );
  if (!isRecord(value)) return issues;
  if (typeof value.prefabId !== "string" || !value.prefabId.trim()) {
    issues.push(issue("$.prefabId", "required", "prefabId is required"));
  }
  if (typeof value.name !== "string" || !value.name.trim()) {
    issues.push(issue("$.name", "required", "Prefab name is required"));
  }
  if (!isUniqueStringArray(value.rootEntityIds, false)) {
    issues.push(
      issue(
        "$.rootEntityIds",
        "reference",
        "rootEntityIds must be a non-empty unique string array",
      ),
    );
  }
  if (!isRecord(value.source)) {
    issues.push(issue("$.source", "type", "Prefab source is required"));
  } else {
    if (typeof value.source.sceneId !== "string" || !value.source.sceneId.trim()) {
      issues.push(issue("$.source.sceneId", "required", "source sceneId is required"));
    }
    if (!isUniqueStringArray(value.source.rootEntityIds, false)) {
      issues.push(
        issue(
          "$.source.rootEntityIds",
          "reference",
          "source rootEntityIds must be a non-empty unique string array",
        ),
      );
    }
  }
  if (!isRecord(value.entities) || !Array.isArray(value.rootEntityIds)) return issues;

  if (value.sourceEntityMap !== undefined) {
    if (!isRecord(value.sourceEntityMap)) {
      issues.push(
        issue("$.sourceEntityMap", "type", "sourceEntityMap must be an object"),
      );
    } else {
      const sourceIds = new Set<string>();
      for (const [prefabEntityId, sourceEntityId] of Object.entries(
        value.sourceEntityMap,
      )) {
        if (
          !value.entities[prefabEntityId] ||
          typeof sourceEntityId !== "string" ||
          !sourceEntityId.trim() ||
          sourceIds.has(sourceEntityId)
        ) {
          issues.push(
            issue(
              `$.sourceEntityMap.${prefabEntityId}`,
              "reference",
              "sourceEntityMap entry is invalid or duplicated",
            ),
          );
        } else {
          sourceIds.add(sourceEntityId);
        }
      }
    }
  }

  const rootIds = new Set(value.rootEntityIds.filter((id): id is string => typeof id === "string"));
  const componentIds = new Set<string>();
  for (const [entityId, candidate] of Object.entries(value.entities)) {
    const path = `$.entities.${entityId}`;
    if (!isRecord(candidate)) continue;
    if (candidate.id !== entityId) {
      issues.push(issue(`${path}.id`, "id", "entity id must match its record key"));
    }
    const isRoot = rootIds.has(entityId);
    const parent =
      typeof candidate.parentId === "string" ? value.entities[candidate.parentId] : undefined;
    const parentHasChild =
      isRecord(parent) &&
      Array.isArray(parent.children) &&
      parent.children.includes(entityId);
    if (
      (isRoot && candidate.parentId !== null) ||
      (!isRoot &&
        (typeof candidate.parentId !== "string" || !parent || !parentHasChild))
    ) {
      issues.push(issue(`${path}.parentId`, "reference", "entity parent is invalid"));
    }
    if (!isUniqueStringArray(candidate.children, true)) {
      issues.push(issue(`${path}.children`, "reference", "children must be unique entity ids"));
    } else {
      for (const childId of candidate.children) {
        const child = value.entities[childId];
        if (!isRecord(child) || child.parentId !== entityId || childId === entityId) {
          issues.push(issue(`${path}.children`, "reference", `child link is invalid: ${childId}`));
        }
      }
    }
    if (!Array.isArray(candidate.components)) {
      issues.push(issue(`${path}.components`, "type", "components must be an array"));
      continue;
    }
    for (const [index, component] of candidate.components.entries()) {
      const componentPath = `${path}.components.${index}`;
      if (!isRecord(component) || typeof component.id !== "string" || !component.id.trim()) {
        issues.push(issue(componentPath, "id", "component id is required"));
      } else if (componentIds.has(component.id)) {
        issues.push(issue(`${componentPath}.id`, "duplicate", "component id is duplicated"));
      } else {
        componentIds.add(component.id);
      }
      if (isRecord(component)) validatePrefabComponentShape(component, componentPath, issues);
    }
  }
  const pending = [...rootIds];
  const reachable = new Set<string>();
  while (pending.length > 0) {
    const entityId = pending.pop()!;
    if (reachable.has(entityId)) {
      issues.push(issue("$.entities", "cycle", `Prefab hierarchy contains a cycle: ${entityId}`));
      break;
    }
    reachable.add(entityId);
    const entity = value.entities[entityId];
    if (isRecord(entity) && Array.isArray(entity.children)) {
      pending.push(...entity.children.filter((id): id is string => typeof id === "string"));
    }
  }
  if (reachable.size !== Object.keys(value.entities).length) {
    issues.push(issue("$.entities", "reference", "Prefab contains unreachable entities"));
  }
  return issues;
}

export function validateVisualProjectDocument(
  value: unknown,
): DocumentValidationIssue[] {
  if (!isRecord(value)) return [issue("$", "type", "VisualProjectDocument must be an object")];
  const issues: DocumentValidationIssue[] = [];
  if (value.schemaVersion !== VISUAL_PROJECT_SCHEMA_VERSION) {
    issues.push(issue("$.schemaVersion", "schema-version", "Unsupported project schema"));
  }
  if (value.projectKind !== "world" && value.projectKind !== "item") {
    issues.push(issue("$.projectKind", "enum", "projectKind must be world or item"));
  }
  if (typeof value.projectId !== "string" || !value.projectId.trim()) {
    issues.push(issue("$.projectId", "required", "projectId is required"));
  }
  if (!isRecord(value.scenePaths) || typeof value.assetManifestPath !== "string") {
    issues.push(issue("$", "paths", "scenePaths and assetManifestPath are required"));
  }
  if (value.lastPublication !== undefined) {
    if (!isRecord(value.lastPublication)) {
      issues.push(issue("$.lastPublication", "type", "lastPublication must be an object"));
    } else {
      if (
        typeof value.lastPublication.uploadedAt !== "string" ||
        !Number.isFinite(Date.parse(value.lastPublication.uploadedAt))
      ) {
        issues.push(
          issue(
            "$.lastPublication.uploadedAt",
            "date",
            "lastPublication.uploadedAt must be an ISO date",
          ),
        );
      }
      if (
        value.lastPublication.url !== undefined &&
        (typeof value.lastPublication.url !== "string" ||
          !/^https?:\/\//i.test(value.lastPublication.url))
      ) {
        issues.push(
          issue(
            "$.lastPublication.url",
            "url",
            "lastPublication.url must be an HTTP(S) URL returned by XRift",
          ),
        );
      }
      for (const field of [
        "worldId",
        "itemId",
        "contentId",
        "versionId",
        "contentHash",
        "status",
      ] as const) {
        const fieldValue = value.lastPublication[field];
        if (
          fieldValue !== undefined &&
          (typeof fieldValue !== "string" || !fieldValue.trim())
        ) {
          issues.push(
            issue(
              `$.lastPublication.${field}`,
              "type",
              `lastPublication.${field} must be a non-empty string`,
            ),
          );
        }
      }
      if (
        value.lastPublication.versionNumber !== undefined &&
        (!Number.isInteger(value.lastPublication.versionNumber) ||
          Number(value.lastPublication.versionNumber) < 0)
      ) {
        issues.push(
          issue(
            "$.lastPublication.versionNumber",
            "range",
            "lastPublication.versionNumber must be a non-negative integer",
          ),
        );
      }
    }
  }
  return issues;
}

export type SourceDocumentHash = {
  path: string;
  sha256: string;
};

export type CompilationProvenance = {
  sourceDocuments: SourceDocumentHash[];
  compilerVersion: string;
  targetKind: VisualProjectKind;
  generatedAt: string;
};

export type CompilationArtifactMetadata = {
  provenance: CompilationProvenance;
  outputPath: string;
};

export function isCompilationStale(
  provenance: CompilationProvenance,
  current: {
    sourceDocuments: SourceDocumentHash[];
    compilerVersion: string;
    targetKind: VisualProjectKind;
  },
): boolean {
  if (
    provenance.compilerVersion !== current.compilerVersion ||
    provenance.targetKind !== current.targetKind ||
    provenance.sourceDocuments.length !== current.sourceDocuments.length
  ) {
    return true;
  }
  const hashes = new Map(
    provenance.sourceDocuments.map((document) => [document.path, document.sha256]),
  );
  return current.sourceDocuments.some(
    (document) => hashes.get(document.path) !== document.sha256,
  );
}

function parseTypedDocument<Document>(
  json: string,
  validate: (value: unknown) => DocumentValidationIssue[],
  migrate?: (value: unknown) => void,
): ParseDocumentResult<Document> {
  const parsed = parseJson(json);
  if (!parsed.ok) return parsed;
  migrate?.(parsed.value);
  const issues = validate(parsed.value);
  return issues.length > 0
    ? { ok: false, issues }
    : { ok: true, document: parsed.value as Document, issues: [] };
}

function parseJson(
  json: string,
): { ok: true; value: unknown; issues: [] } | { ok: false; issues: DocumentValidationIssue[] } {
  try {
    return { ok: true, value: JSON.parse(json) as unknown, issues: [] };
  } catch {
    return { ok: false, issues: [issue("$", "json", "Invalid JSON")] };
  }
}

function validateEntityDocument(
  value: unknown,
  schemaVersion: string,
  label: string,
  needsSceneId: boolean,
): DocumentValidationIssue[] {
  if (!isRecord(value)) return [issue("$", "type", `${label} must be an object`)];
  const issues: DocumentValidationIssue[] = [];
  if (value.schemaVersion !== schemaVersion) {
    issues.push(issue("$.schemaVersion", "schema-version", `Unsupported ${label} schema`));
  }
  if (needsSceneId && (typeof value.sceneId !== "string" || !value.sceneId.trim())) {
    issues.push(issue("$.sceneId", "required", "sceneId is required"));
  }
  if (!Array.isArray(value.rootEntityIds) || !isRecord(value.entities)) {
    issues.push(issue("$", "entities", "rootEntityIds and entities are required"));
    return issues;
  }
  for (const rootId of value.rootEntityIds) {
    if (typeof rootId !== "string" || !value.entities[rootId]) {
      issues.push(issue("$.rootEntityIds", "reference", "root entity is missing"));
    }
  }
  return issues;
}

function sortJsonValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortJsonValue);
  if (!isRecord(value)) return value;
  return Object.fromEntries(
    Object.entries(value)
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([key, entry]) => [key, sortJsonValue(entry)]),
  );
}

function isUniqueStringArray(value: unknown, allowEmpty: boolean): value is string[] {
  if (!Array.isArray(value) || (!allowEmpty && value.length === 0)) return false;
  return value.every((entry) => typeof entry === "string" && entry.length > 0) &&
    new Set(value).size === value.length;
}

function isPrefabDocumentPath(value: string): boolean {
  return (
    /^prefabs\/(?:[^/]+\/)*[^/]+\.prefab\.json$/.test(value) &&
    !value.includes("..") &&
    !value.includes("\\")
  );
}

function validatePrefabComponentShape(
  component: Record<string, unknown>,
  path: string,
  issues: DocumentValidationIssue[],
): void {
  if (typeof component.type !== "string") {
    issues.push(issue(`${path}.type`, "required", "component type is required"));
    return;
  }
  if (component.type === "mesh") {
    if (
      component.renderOrder !== undefined &&
      (typeof component.renderOrder !== "number" ||
        !Number.isSafeInteger(component.renderOrder) ||
        Math.abs(component.renderOrder) > 1000)
    ) {
      issues.push(
        issue(
          `${path}.renderOrder`,
          "range",
          "Mesh renderOrder must be a whole number between -1000 and 1000",
        ),
      );
    }
    if (
      component.maxDistance !== undefined &&
      (typeof component.maxDistance !== "number" ||
        !Number.isFinite(component.maxDistance) ||
        component.maxDistance < 0.1 ||
        component.maxDistance > 1_000_000)
    ) {
      issues.push(
        issue(
          `${path}.maxDistance`,
          "range",
          "Mesh maxDistance must be between 0.1 and 1000000",
        ),
      );
    }
    if (!Array.isArray(component.materialBindings)) {
      issues.push(issue(`${path}.materialBindings`, "type", "materialBindings must be an array"));
    } else if (
      component.materialBindings.some(
        (binding) =>
          !isRecord(binding) ||
          typeof binding.materialAssetId !== "string" ||
          !binding.materialAssetId ||
          (binding.sourceNodeIndex !== undefined &&
            (!Number.isInteger(binding.sourceNodeIndex) ||
              Number(binding.sourceNodeIndex) < 0)),
      )
    ) {
      issues.push(issue(`${path}.materialBindings`, "reference", "material binding is invalid"));
    }
    if (
      isRecord(component.geometry) &&
      component.geometry.kind === "asset" &&
      (typeof component.geometry.assetId !== "string" || !component.geometry.assetId)
    ) {
      issues.push(issue(`${path}.geometry.assetId`, "reference", "geometry asset is invalid"));
    }
    if (
      isRecord(component.geometry) &&
      component.geometry.kind === "terrain" &&
      !isTerrainGeometry(component.geometry.terrain)
    ) {
      issues.push(
        issue(
          `${path}.geometry.terrain`,
          "range",
          "terrain height samples are invalid",
        ),
      );
    }
    if (isRecord(component.geometry) && component.geometry.kind === "extrude") {
      const error = validateXriftExtrudeProfile(component.geometry.extrude);
      if (error) issues.push(issue(`${path}.geometry.extrude`, "range", error));
    }
    if (component.cylinder !== undefined) {
      const error = validateXriftCylinderGeometryOptions(component.cylinder);
      if (error) issues.push(issue(`${path}.cylinder`, "range", error));
    }
    // Grass is validated here rather than inside isTerrainGeometry so the
    // terrain module keeps a type-only dependency on the grass module and the
    // two never form an import cycle.
    if (
      isRecord(component.geometry) &&
      component.geometry.kind === "terrain" &&
      isRecord(component.geometry.terrain) &&
      component.geometry.terrain.grass !== undefined
    ) {
      const grass = component.geometry.terrain.grass;
      const terrain = component.geometry.terrain;
      const maskFits =
        Array.isArray(grass) &&
        grass.every(
          (layer) =>
            !isRecord(layer) ||
            layer.mask === undefined ||
            (typeof terrain.resolution === "number" &&
              isTerrainGrassMask(
                { resolution: terrain.resolution },
                layer.mask,
              )),
        );
      if (!Array.isArray(grass) || !grass.every(isTerrainGrassLayer) || !maskFits) {
        issues.push(
          issue(
            `${path}.geometry.terrain.grass`,
            "range",
            "terrain grass layers are invalid",
          ),
        );
      }
    }
    if (
      isRecord(component.geometry) &&
      component.geometry.kind === "asset" &&
      component.geometry.sourceNodeIndex !== undefined &&
      (!Number.isInteger(component.geometry.sourceNodeIndex) ||
        Number(component.geometry.sourceNodeIndex) < 0)
    ) {
      issues.push(
        issue(
          `${path}.geometry.sourceNodeIndex`,
          "range",
          "sourceNodeIndex must be a non-negative integer",
        ),
      );
    }
    if (
      isRecord(component.geometry) &&
      component.geometry.kind === "asset" &&
      component.geometry.sourceNodeName !== undefined &&
      (typeof component.geometry.sourceNodeName !== "string" ||
        !component.geometry.sourceNodeName.trim() ||
        component.geometry.sourceNodeName.length > 160)
    ) {
      issues.push(
        issue(
          `${path}.geometry.sourceNodeName`,
          "range",
          "sourceNodeName must be a non-empty bounded string",
        ),
      );
    }
    if (component.modelPose !== undefined) {
      validateModelPoseShape(component.modelPose, `${path}.modelPose`, issues);
    }
  } else if (component.type === "collider") {
    validateColliderComponentShape(component, path, issues);
  } else if (component.type === "rigid-body") {
    validateRigidBodyComponentShape(component, path, issues);
  } else if (component.type === "audio-source") {
    validateAudioSourceComponentShape(component, path, issues);
  } else if (component.type === "animation") {
    validateAnimationComponentShape(component, path, issues);
  } else if (component.type === "vegetation-wind") {
    if (typeof component.enabled !== "boolean") {
      issues.push(issue(`${path}.enabled`, "type", "vegetation wind enabled must be a boolean"));
    }
    for (const field of ["windStrength", "windSpeed", "gustStrength"] as const) {
      const value = component[field];
      if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
        issues.push(
          issue(
            `${path}.${field}`,
            "range",
            `${field} must be a finite number >= 0`,
          ),
        );
      }
    }
  } else if (
    component.type === "particle-emitter" &&
    (typeof component.particleAssetId !== "string" || !component.particleAssetId)
  ) {
    issues.push(issue(`${path}.particleAssetId`, "reference", "particle asset is invalid"));
  } else if (component.type === "prefab-instance") {
    if (typeof component.prefabAssetId !== "string" || !component.prefabAssetId) {
      issues.push(issue(`${path}.prefabAssetId`, "reference", "Prefab asset is invalid"));
    }
    if (typeof component.sourceEntityId !== "string" || !component.sourceEntityId) {
      issues.push(issue(`${path}.sourceEntityId`, "reference", "Prefab source entity is invalid"));
    }
  } else if (component.type === "script") {
    if (typeof component.scriptAssetId !== "string" || !component.scriptAssetId) {
      issues.push(issue(`${path}.scriptAssetId`, "reference", "Script asset is invalid"));
    }
    if (component.contractVersion !== SCRIPT_CONTRACT_VERSION) {
      issues.push(
        issue(
          `${path}.contractVersion`,
          "script-version",
          "Script component must declare the supported scripting contract version",
        ),
      );
    }
    // Values only. Executable code never reaches a document; see docs/SCRIPTING.md.
    if (!isRecord(component.properties) || !isSerializableJsonValue(component.properties)) {
      issues.push(issue(`${path}.properties`, "type", "script properties must be plain JSON"));
    }
    if (!isUniqueStringArray(component.assetReferences, true)) {
      issues.push(issue(`${path}.assetReferences`, "reference", "assetReferences are invalid"));
    }
    if (!isUniqueStringArray(component.entityReferences, true)) {
      issues.push(issue(`${path}.entityReferences`, "reference", "entityReferences are invalid"));
    }
    if (!SCRIPT_RUN_MODES.includes(component.runIn as ScriptRunMode)) {
      issues.push(issue(`${path}.runIn`, "enum", "script runIn is invalid"));
    }
  } else if (component.type === "interaction-trigger") {
    if (
      typeof component.interactivityAssetId !== "string" ||
      !component.interactivityAssetId
    ) {
      issues.push(
        issue(
          `${path}.interactivityAssetId`,
          "reference",
          "Interaction Trigger asset is invalid",
        ),
      );
    }
    if (!isUniqueStringArray(component.entityReferences, true)) {
      issues.push(
        issue(`${path}.entityReferences`, "reference", "entityReferences are invalid"),
      );
    }
    if (!isUniqueStringArray(component.assetReferences, true)) {
      issues.push(
        issue(`${path}.assetReferences`, "reference", "assetReferences are invalid"),
      );
    }
  } else if (component.type === "xrift-component") {
    if (!isUniqueStringArray(component.assetReferences, true)) {
      issues.push(issue(`${path}.assetReferences`, "reference", "assetReferences are invalid"));
    }
    if (!isUniqueStringArray(component.entityReferences, true)) {
      issues.push(issue(`${path}.entityReferences`, "reference", "entityReferences are invalid"));
    }
    if (component.authoring !== undefined) {
      if (!isValidComponentAuthoringMetadata(component.authoring)) {
        issues.push(
          issue(
            `${path}.authoring`,
            "type",
            "XRift component authoring metadata is invalid",
          ),
        );
      } else {
        const recipe = getBuiltinPrefabRecipe(component.authoring.recipeId);
        const editablePropertyNames =
          component.authoring.editablePropertyNames ?? [];
        if (!recipe) {
          issues.push(
            issue(
              `${path}.authoring.recipeId`,
              "reference",
              "XRift component recipe is not registered",
            ),
          );
        } else {
          if (component.schemaId !== recipe.schemaId) {
            issues.push(
              issue(
                `${path}.schemaId`,
                "reference",
                "XRift component schema does not match its protected recipe",
              ),
            );
          }
          if (
            editablePropertyNames.some(
              (propertyName) =>
                !recipe.editablePropertyNames.includes(propertyName),
            )
          ) {
            issues.push(
              issue(
                `${path}.authoring.editablePropertyNames`,
                "reference",
                "XRift component editable properties exceed its protected recipe",
              ),
            );
          }
        }
      }
    }
  }
}

function validateRigidBodyComponentShape(
  component: Record<string, unknown>,
  path: string,
  issues: DocumentValidationIssue[],
): void {
  if (typeof component.enabled !== "boolean") {
    issues.push(
      issue(`${path}.enabled`, "type", "Rigid Body enabled must be a boolean"),
    );
  }
  if (!isStringEnumValue(component.bodyType, RIGID_BODY_TYPES)) {
    issues.push(
      issue(
        `${path}.bodyType`,
        "enum",
        "Rigid Body type must be fixed, dynamic, kinematicPosition, or kinematicVelocity",
      ),
    );
  }
  if (
    !isStringEnumValue(component.autoColliders, RIGID_BODY_AUTO_COLLIDERS)
  ) {
    issues.push(
      issue(
        `${path}.autoColliders`,
        "enum",
        "Rigid Body autoColliders must be none, ball, cuboid, hull, or trimesh",
      ),
    );
  }
  if (typeof component.isTrigger !== "boolean") {
    issues.push(
      issue(`${path}.isTrigger`, "type", "Rigid Body trigger must be a boolean"),
    );
  }
  if (
    typeof component.friction !== "number" ||
    !Number.isFinite(component.friction) ||
    component.friction < 0
  ) {
    issues.push(
      issue(
        `${path}.friction`,
        "range",
        "Rigid Body friction must be a finite non-negative number",
      ),
    );
  }
  if (
    typeof component.restitution !== "number" ||
    !Number.isFinite(component.restitution) ||
    component.restitution < 0 ||
    component.restitution > 1
  ) {
    issues.push(
      issue(
        `${path}.restitution`,
        "range",
        "Rigid Body restitution must be a finite number from 0 to 1",
      ),
    );
  }
  if (
    typeof component.gravityScale !== "number" ||
    !Number.isFinite(component.gravityScale) ||
    Math.abs(component.gravityScale) > 100
  ) {
    issues.push(
      issue(`${path}.gravityScale`, "range", "Rigid Body gravityScale is invalid"),
    );
  }
  for (const field of ["linearDamping", "angularDamping"] as const) {
    const value = component[field];
    if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
      issues.push(
        issue(`${path}.${field}`, "range", `Rigid Body ${field} is invalid`),
      );
    }
  }
  for (const field of [
    "canSleep",
    "ccd",
    "lockTranslations",
    "lockRotations",
  ] as const) {
    if (typeof component[field] !== "boolean") {
      issues.push(
        issue(`${path}.${field}`, "type", `Rigid Body ${field} must be boolean`),
      );
    }
  }
}

function isValidComponentAuthoringMetadata(
  value: unknown,
): value is ComponentAuthoringMetadata {
  return (
    isRecord(value) &&
    value.source === "builtin-prefab" &&
    typeof value.recipeId === "string" &&
    value.recipeId.trim().length > 0 &&
    value.readOnly === true &&
    (value.editablePropertyNames === undefined ||
      (isUniqueStringArray(value.editablePropertyNames, true) &&
        value.editablePropertyNames.every(
          (propertyName) => propertyName.trim().length > 0,
        )))
  );
}

function validateSceneComponentShapes(
  value: unknown,
  issues: DocumentValidationIssue[],
): void {
  if (!isRecord(value) || !isRecord(value.entities)) return;
  for (const [entityId, entity] of Object.entries(value.entities)) {
    if (!isRecord(entity) || !Array.isArray(entity.components)) continue;
    if (entity.codeAuthoring !== undefined && !isR3fSceneAuthoring(entity.codeAuthoring)) {
      issues.push(issue(`$.entities.${entityId}.codeAuthoring`, "type", "R3F source authoring metadata is invalid"));
    }
    if (
      entity.modelNode !== undefined &&
      !isValidModelNodeAuthoringMetadata(entity.modelNode)
    ) {
      issues.push(
        issue(
          `$.entities.${entityId}.modelNode`,
          "type",
          "Model node authoring metadata is invalid",
        ),
      );
    }
    for (const [index, component] of entity.components.entries()) {
      if (!isRecord(component)) continue;
      validatePrefabComponentShape(
        component,
        `$.entities.${entityId}.components.${index}`,
        issues,
      );
    }
  }
}

function validateColliderComponentShape(
  component: Record<string, unknown>,
  path: string,
  issues: DocumentValidationIssue[],
): void {
  if (typeof component.enabled !== "boolean") {
    issues.push(
      issue(`${path}.enabled`, "type", "Collider enabled must be a boolean"),
    );
  }
  if (component.shape !== "box" && component.shape !== "mesh") {
    issues.push(issue(`${path}.shape`, "enum", "Collider shape must be box or mesh"));
  }
  if (typeof component.isTrigger !== "boolean") {
    issues.push(issue(`${path}.isTrigger`, "type", "Collider trigger must be a boolean"));
  }
  if (
    typeof component.friction !== "number" ||
    !Number.isFinite(component.friction) ||
    component.friction < 0
  ) {
    issues.push(
      issue(
        `${path}.friction`,
        "range",
        "Collider friction must be a finite non-negative number",
      ),
    );
  }
  if (
    typeof component.restitution !== "number" ||
    !Number.isFinite(component.restitution) ||
    component.restitution < 0 ||
    component.restitution > 1
  ) {
    issues.push(
      issue(
        `${path}.restitution`,
        "range",
        "Collider restitution must be a finite number from 0 to 1",
      ),
    );
  }
  if (
    component.bodyType !== undefined &&
    !isStringEnumValue(component.bodyType, RIGID_BODY_TYPES)
  ) {
    issues.push(
      issue(
        `${path}.bodyType`,
        "enum",
        "Rigid Body type must be fixed, dynamic, kinematicPosition, or kinematicVelocity",
      ),
    );
  }
  if (
    component.gravityScale !== undefined &&
    (typeof component.gravityScale !== "number" ||
      !Number.isFinite(component.gravityScale) ||
      Math.abs(component.gravityScale) > 100)
  ) {
    issues.push(
      issue(`${path}.gravityScale`, "range", "Rigid Body gravityScale is invalid"),
    );
  }
  for (const field of ["linearDamping", "angularDamping"] as const) {
    const value = component[field];
    if (
      value !== undefined &&
      (typeof value !== "number" || !Number.isFinite(value) || value < 0)
    ) {
      issues.push(
        issue(`${path}.${field}`, "range", `Rigid Body ${field} is invalid`),
      );
    }
  }
  for (const field of [
    "canSleep",
    "ccd",
    "lockTranslations",
    "lockRotations",
  ] as const) {
    if (component[field] !== undefined && typeof component[field] !== "boolean") {
      issues.push(
        issue(`${path}.${field}`, "type", `Rigid Body ${field} must be boolean`),
      );
    }
  }

  if (component.shape === "box") {
    if (!isFiniteNumberVec3(component.center)) {
      issues.push(
        issue(
          `${path}.center`,
          "type",
          "Box Collider center must be a finite vec3",
        ),
      );
    }
    if (!isFiniteNumberVec3(component.halfExtents)) {
      issues.push(
        issue(
          `${path}.halfExtents`,
          "type",
          "Box Collider halfExtents must be a finite vec3",
        ),
      );
    } else if (component.halfExtents.some((entry) => entry <= 0)) {
      issues.push(
        issue(
          `${path}.halfExtents`,
          "range",
          "Box Collider halfExtents must be positive",
        ),
      );
    }
    if (!isStringEnumValue(component.fitMode, COLLIDER_FIT_MODES)) {
      issues.push(
        issue(
          `${path}.fitMode`,
          "enum",
          "Box Collider fitMode must be manual or auto",
        ),
      );
    }
  } else if (component.shape === "mesh") {
    if (component.fitMode !== "auto") {
      issues.push(
        issue(
          `${path}.fitMode`,
          "enum",
          "Mesh Collider fitMode must be auto",
        ),
      );
    }
    if (!isStringEnumValue(component.meshMode, COLLIDER_MESH_MODES)) {
      issues.push(
        issue(
          `${path}.meshMode`,
          "enum",
          "Mesh Collider meshMode must be convex or trimesh",
        ),
      );
    }
  }
}

function validateModelPoseShape(
  value: unknown,
  path: string,
  issues: DocumentValidationIssue[],
): void {
  if (!isRecord(value) || !isRecord(value.bones) || !isRecord(value.morphTargets)) {
    issues.push(issue(path, "type", "Model pose must contain bone and shape-key maps"));
    return;
  }
  for (const [key, rotation] of Object.entries(value.bones)) {
    if (!key.trim() || !isFiniteNumberVec3(rotation)) {
      issues.push(
        issue(
          `${path}.bones.${key}`,
          "range",
          "Model bone rotation must contain three finite numbers",
        ),
      );
    }
  }
  for (const [key, weight] of Object.entries(value.morphTargets)) {
    if (
      !key.trim() ||
      typeof weight !== "number" ||
      !Number.isFinite(weight) ||
      weight < 0 ||
      weight > 1
    ) {
      issues.push(
        issue(
          `${path}.morphTargets.${key}`,
          "range",
          "Model shape-key weight must be from 0 to 1",
        ),
      );
    }
  }
  if (value.nodes !== undefined) {
    if (!isRecord(value.nodes)) {
      issues.push(issue(`${path}.nodes`, "type", "Model node pose must be a map"));
    } else {
      for (const [key, transform] of Object.entries(value.nodes)) {
        if (
          !/^\d+$/.test(key) ||
          !isRecord(transform) ||
          !isFiniteNumberVec3(transform.position) ||
          !isFiniteNumberVec3(transform.rotation) ||
          !isFiniteNumberVec3(transform.scale) ||
          transform.scale.some((entry) => Math.abs(entry) < 0.0001)
        ) {
          issues.push(
            issue(
              `${path}.nodes.${key}`,
              "range",
              "Model node pose must contain finite position, rotation, and non-zero scale",
            ),
          );
        } else if (
          transform.visible !== undefined &&
          typeof transform.visible !== "boolean"
        ) {
          issues.push(
            issue(
              `${path}.nodes.${key}.visible`,
              "type",
              "Model node visibility must be a boolean",
            ),
          );
        }
      }
    }
  }
}

function validateOptionalVec3(
  value: Record<string, unknown>,
  key: string,
  path: string,
  issues: DocumentValidationIssue[],
  min?: number,
): void {
  const candidate = value[key];
  if (candidate === undefined) return;
  if (
    !Array.isArray(candidate) ||
    candidate.length !== 3 ||
    candidate.some(
      (entry) =>
        !isFiniteNumber(entry) ||
        (min !== undefined && entry < min),
    )
  ) {
    issues.push(
      issue(
        `${path}.${key}`,
        "range",
        `${key} must contain three finite numbers${
          min === undefined ? "" : ` greater than or equal to ${min}`
        }`,
      ),
    );
  }
}

function validateAudioSourceComponentShape(
  component: Record<string, unknown>,
  path: string,
  issues: DocumentValidationIssue[],
): void {
  if (typeof component.enabled !== "boolean") {
    issues.push(issue(`${path}.enabled`, "type", "Audio Source enabled must be a boolean"));
  }
  if (
    component.audioAssetId !== undefined &&
    (typeof component.audioAssetId !== "string" ||
      component.audioAssetId.length > 256)
  ) {
    issues.push(issue(`${path}.audioAssetId`, "reference", "Audio Asset reference is invalid"));
  }
  if (
    component.sourceUrl !== undefined &&
    (typeof component.sourceUrl !== "string" ||
      component.sourceUrl.length > 2048 ||
      /^javascript:/i.test(component.sourceUrl.trim()))
  ) {
    issues.push(issue(`${path}.sourceUrl`, "url", "Legacy Audio Source URL is invalid"));
  }
  if (
    typeof component.volume !== "number" ||
    !Number.isFinite(component.volume) ||
    component.volume < 0 ||
    component.volume > 1
  ) {
    issues.push(issue(`${path}.volume`, "range", "Audio Source volume must be from 0 to 1"));
  }
  for (const field of ["loop", "autoplay", "spatial"] as const) {
    if (typeof component[field] !== "boolean") {
      issues.push(issue(`${path}.${field}`, "type", `Audio Source ${field} must be a boolean`));
    }
  }
  if (
    typeof component.refDistance !== "number" ||
    !Number.isFinite(component.refDistance) ||
    component.refDistance <= 0
  ) {
    issues.push(issue(`${path}.refDistance`, "range", "Audio Source reference distance must be positive"));
  }
  if (
    typeof component.rolloffFactor !== "number" ||
    !Number.isFinite(component.rolloffFactor) ||
    component.rolloffFactor < 0
  ) {
    issues.push(issue(`${path}.rolloffFactor`, "range", "Audio Source rolloff must be non-negative"));
  }
  if (
    typeof component.maxDistance !== "number" ||
    !Number.isFinite(component.maxDistance) ||
    component.maxDistance <= 0 ||
    (typeof component.refDistance === "number" &&
      component.maxDistance < component.refDistance)
  ) {
    issues.push(issue(`${path}.maxDistance`, "range", "Audio Source max distance must cover its reference distance"));
  }
}

function isValidModelNodeAuthoringMetadata(value: unknown): boolean {
  return (
    isRecord(value) &&
    typeof value.modelEntityId === "string" &&
    value.modelEntityId.trim().length > 0 &&
    typeof value.modelAssetId === "string" &&
    value.modelAssetId.trim().length > 0 &&
    Number.isInteger(value.sourceNodeIndex) &&
    Number(value.sourceNodeIndex) >= 0 &&
    ["node", "mesh", "skinned-mesh", "bone"].includes(
      String(value.nodeType),
    ) &&
    Array.isArray(value.sourceMaterialIndices) &&
    value.sourceMaterialIndices.every(
      (entry) => Number.isInteger(entry) && Number(entry) >= 0,
    ) &&
    isFiniteNumberVec3(value.restPosition) &&
    isFiniteNumberVec3(value.restRotation) &&
    isFiniteNumberVec3(value.restScale) &&
    value.restScale.every((entry) => Math.abs(entry) >= 0.0001) &&
    (value.rootImportScale === undefined ||
      (typeof value.rootImportScale === "number" &&
        Number.isFinite(value.rootImportScale) &&
        Math.abs(value.rootImportScale) >= 0.0001)) &&
    (value.rootVrm0Rotation === undefined || value.rootVrm0Rotation === true)
  );
}

/**
 * Reads the Animation Component v1 removed.
 *
 * Kept because a document saved before v1 still has them and the conversion on
 * open has to be able to read the clip, the loop and the speed the author
 * chose. Nothing writes one: after the conversion no document has any.
 */
function validateAnimationComponentShape(
  component: Record<string, unknown>,
  path: string,
  issues: DocumentValidationIssue[],
): void {
  for (const field of ["enabled", "autoplay", "loop"] as const) {
    if (typeof component[field] !== "boolean") {
      issues.push(
        issue(
          `${path}.${field}`,
          "type",
          `Animation ${field} must be a boolean`,
        ),
      );
    }
  }
  if (
    component.clipName !== undefined &&
    (typeof component.clipName !== "string" || component.clipName.trim() === "")
  ) {
    issues.push(
      issue(
        `${path}.clipName`,
        "type",
        "Animation clipName must be a non-empty string",
      ),
    );
  }
  if (component.speed !== undefined) {
    if (
      typeof component.speed !== "number" ||
      !Number.isFinite(component.speed)
    ) {
      issues.push(
        issue(`${path}.speed`, "type", "Animation speed must be a finite number"),
      );
    } else if (
      component.speed < ANIMATION_SPEED_MIN ||
      component.speed > ANIMATION_SPEED_MAX
    ) {
      issues.push(
        issue(
          `${path}.speed`,
          "range",
          `Animation speed must be between ${ANIMATION_SPEED_MIN} and ${ANIMATION_SPEED_MAX}`,
        ),
      );
    }
  }
}

function isFiniteNumberVec3(value: unknown): value is [number, number, number] {
  return (
    Array.isArray(value) &&
    value.length === 3 &&
    value.every(
      (entry) => typeof entry === "number" && Number.isFinite(entry),
    )
  );
}

function isStringEnumValue(
  value: unknown,
  allowed: readonly string[],
): value is string {
  return typeof value === "string" && allowed.includes(value);
}

function issue(path: string, code: string, message: string): DocumentValidationIssue {
  return { path, code, message };
}
