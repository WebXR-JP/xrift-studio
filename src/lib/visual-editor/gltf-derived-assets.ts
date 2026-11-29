import { safeIdSegment } from "./document-id";
import { errorMessage } from "../json-guards";
import { textureProcessingSettings } from "./texture-processing";
import {
  normalizeMaterialProperties,
  normalizeTextureImportSettings,
  type AssetManifest,
  type Color3,
  type MaterialAlphaMode,
  type MaterialAsset,
  type MaterialAssetPatch,
  type MaterialExtensionsPatch,
  type MaterialSlotDefinition,
  type MaterialTextureInfoPatch,
  type MaterialTextureTransformPatch,
  type NormalTextureInfoPatch,
  type OcclusionTextureInfoPatch,
  type TextureAsset,
  type TextureImportSettings,
  type TextureImportSettingsPatch,
  type TextureImportMetadata,
  type TextureSamplerSettings,
} from "./asset-manifest";
import {
  MATERIAL_EXTENSION_DESCRIPTORS,
  MATERIAL_EXTENSION_NAMES,
  pruneMaterialExtensions,
  type MaterialExtensionName,
} from "./material-extension-registry";
import {
  extractOpenBrushMaterialShader,
  openBrushBuiltinTextureKey,
  type OpenBrushModelMetadata,
} from "./open-brush";
import { convertVrm0MaterialsForAuthoring } from "./vrm-material-conversion";

type JsonObject = Record<string, unknown>;
type GltfTextureInfoPatch = Exclude<
  MaterialTextureInfoPatch,
  string | null
>;

export type GltfJson = {
  asset?: { version?: unknown };
  materials?: JsonObject[];
  meshes?: Array<{ primitives?: Array<{ material?: unknown }> }>;
  nodes?: unknown[];
  animations?: Array<{ name?: unknown }>;
  buffers?: JsonObject[];
  bufferViews?: JsonObject[];
  images?: JsonObject[];
  textures?: JsonObject[];
  samplers?: JsonObject[];
  extensionsUsed?: unknown;
  extensionsRequired?: unknown;
  extensions?: JsonObject;
};

export type GltfDerivedAssetWrite = {
  relativePath: string;
  mediaType: string;
  sha256: string;
  bytes: Uint8Array;
};

export type GltfDerivedAssetWarning = {
  code: string;
  message: string;
  fieldPath: string;
};

export type ExpandGltfAssetsInput = {
  json: GltfJson;
  modelBytes: Uint8Array;
  sourceFormat: "glb" | "gltf";
  modelAssetId: string;
  modelSourceHash: string;
  materialSlots: readonly MaterialSlotDefinition[];
  manifest?: AssetManifest;
  materialFolderId: string;
  textureFolderId: string;
  hashBytes: (bytes: Uint8Array) => Promise<string>;
  /**
   * 取り込み時に、展開したTextureへ最初から入れておくImport設定。
   *
   * glTFのsampler由来の設定を土台にして、その上へ重ねる。最大解像度のような
   * 「取り込みの既定」をモデル内蔵Textureにも同じように効かせるために使う。
   */
  textureImportSettings?: TextureImportSettingsPatch;
  /** Retains three-icosa brush presets instead of treating them as PBR maps. */
  openBrush?: OpenBrushModelMetadata;
};

export type ExpandedGltfAssets = {
  materialAssets: MaterialAsset[];
  textureAssets: TextureAsset[];
  materialSlots: MaterialSlotDefinition[];
  writes: GltfDerivedAssetWrite[];
  warnings: GltfDerivedAssetWarning[];
};

type EmbeddedImage = {
  index: number;
  name: string;
  mediaType: TextureImportMetadata["mimeType"];
  extension: TextureImportMetadata["sourceFormat"];
  bytes: Uint8Array;
  hash: string;
  dimensions?: { width: number; height: number };
};

type ExpandedTexture = {
  asset: TextureAsset;
  sourceImageIndex: number;
  sourceTextureIndex: number;
};

/**
 * Expands embedded glTF materials and images into ordinary authoring Assets.
 * The function is filesystem-free; extracted image writes are returned to the
 * same atomic import transaction as the Model source and thumbnail.
 */
export async function expandGltfAssets(
  input: ExpandGltfAssetsInput,
): Promise<ExpandedGltfAssets> {
  const warnings: GltfDerivedAssetWarning[] = [];
  input = { ...input, json: await convertVrm0MaterialsForAuthoring(input.json, warnings) };
  const images = await extractImages(input, warnings);
  const textureExpansion = expandTextures(input, images, warnings);
  if (input.openBrush) {
    const builtin = expandOpenBrushTextures(input, warnings);
    textureExpansion.textures.push(...builtin.textures);
    for (const [index, id] of builtin.textureAssetIds) textureExpansion.textureAssetIds.set(index, id);
  }
  const materialAssets = expandMaterials(
    input,
    textureExpansion.textureAssetIds,
    warnings,
  );
  const materialByIndex = new Map(
    materialAssets.map((asset) => [
      asset.importedFromModel?.sourceMaterialIndex,
      asset,
    ]),
  );
  const materialSlots = input.materialSlots.map((slot) => {
    const generated =
      slot.sourceMaterialIndex === undefined
        ? undefined
        : materialByIndex.get(slot.sourceMaterialIndex);
    if (!generated) return { ...slot };
    const currentBinding = slot.defaultMaterialAssetId
      ? input.manifest?.assets[slot.defaultMaterialAssetId]
      : undefined;
    const bindingIsGeneratedForThisModel =
      currentBinding?.kind === "material" &&
      currentBinding.importedFromModel?.modelAssetId === input.modelAssetId;
    return !slot.defaultMaterialAssetId || bindingIsGeneratedForThisModel
      ? { ...slot, defaultMaterialAssetId: generated.id }
      : { ...slot };
  });

  const writesByPath = new Map<string, GltfDerivedAssetWrite>();
  for (const image of images) {
    const relativePath = textureSourcePath(image);
    if (!writesByPath.has(relativePath)) {
      writesByPath.set(relativePath, {
        relativePath,
        mediaType: image.mediaType,
        sha256: image.hash,
        bytes: image.bytes.slice(),
      });
    }
  }

  return {
    materialAssets,
    textureAssets: textureExpansion.textures.map((entry) => entry.asset),
    materialSlots,
    writes: [...writesByPath.values()],
    warnings,
  };
}

async function extractImages(
  input: ExpandGltfAssetsInput,
  warnings: GltfDerivedAssetWarning[],
): Promise<EmbeddedImage[]> {
  const buffers = await resolveBuffers(input);
  const results: EmbeddedImage[] = [];
  for (const [index, candidate] of (input.json.images ?? []).entries()) {
    const uri = stringValue(candidate.uri);
    if (input.openBrush && uri && openBrushBuiltinTextureKey(uri)) continue;
    try {
      const decoded = await resolveImageBytes(candidate, input.json, buffers);
      const detected = detectImageFormat(decoded.bytes, decoded.mediaType);
      if (!detected) {
        warnings.push({
          code: "gltf-image-format-unsupported",
          message: `埋め込み画像 ${index + 1} の形式を素材化できませんでした`,
          fieldPath: `images[${index}]`,
        });
        continue;
      }
      const hash = await input.hashBytes(decoded.bytes);
      results.push({
        index,
        name: stringValue(candidate.name) ?? `Texture ${index + 1}`,
        mediaType: detected.mediaType,
        extension: detected.extension,
        bytes: decoded.bytes,
        hash,
        ...(readImageDimensions(decoded.bytes, detected.extension) ?? {}),
      });
    } catch (error) {
      warnings.push({
        code: "gltf-image-extract-failed",
        message: `埋め込み画像 ${index + 1} を展開できませんでした: ${errorMessage(error)}`,
        fieldPath: `images[${index}]`,
      });
    }
  }
  return results;
}

async function resolveBuffers(
  input: ExpandGltfAssetsInput,
): Promise<Map<number, Uint8Array>> {
  const buffers = new Map<number, Uint8Array>();
  const glbBinary =
    input.sourceFormat === "glb" ? readGlbBinaryChunk(input.modelBytes) : undefined;
  for (const [index, buffer] of (input.json.buffers ?? []).entries()) {
    const uri = stringValue(buffer.uri);
    if (uri?.startsWith("data:")) {
      buffers.set(index, await decodeDataUri(uri));
    } else if (!uri && index === 0 && glbBinary) {
      buffers.set(index, glbBinary);
    }
  }
  if (glbBinary && !buffers.has(0)) buffers.set(0, glbBinary);
  return buffers;
}

async function resolveImageBytes(
  image: JsonObject,
  json: GltfJson,
  buffers: ReadonlyMap<number, Uint8Array>,
): Promise<{ bytes: Uint8Array; mediaType?: string }> {
  const uri = stringValue(image.uri);
  if (uri?.startsWith("data:")) {
    return {
      bytes: await decodeDataUri(uri),
      mediaType: dataUriMediaType(uri) ?? stringValue(image.mimeType),
    };
  }
  const bufferViewIndex = integerValue(image.bufferView);
  if (bufferViewIndex === undefined) {
    throw new Error("画像にdata URIまたはbufferViewがありません");
  }
  const view = json.bufferViews?.[bufferViewIndex];
  if (!view) throw new Error("画像のbufferViewが見つかりません");
  const bufferIndex = integerValue(view.buffer) ?? 0;
  const buffer = buffers.get(bufferIndex);
  if (!buffer) throw new Error("画像のbufferが見つかりません");
  const offset = nonNegativeIntegerValue(view.byteOffset) ?? 0;
  const length = nonNegativeIntegerValue(view.byteLength);
  if (length === undefined || offset + length > buffer.byteLength) {
    throw new Error("画像のbufferView範囲が不正です");
  }
  return {
    bytes: buffer.slice(offset, offset + length),
    mediaType: stringValue(image.mimeType),
  };
}

/**
 * Extensions that let a texture draw a picture core glTF does not list
 * (core glTF images are PNG or JPEG). Such a texture names its picture inside
 * the extension, and its own `source` is either a PNG/JPEG fallback or absent.
 */
const IMAGE_FORMAT_EXTENSIONS = ["EXT_texture_webp", "EXT_texture_avif", "KHR_texture_basisu"] as const;

/**
 * The image a glTF texture draws.
 *
 * Reading only `source` left every WebP-only texture without a picture: the
 * image itself was still imported, but no Material pointed at it, so the model
 * drew in its plain factors (a white metal when its metalness lives in a
 * picture). The core image wins when both are present, so a file that carries
 * a fallback keeps importing exactly what it imported before.
 */
function textureImageIndex(texture: unknown): number | undefined {
  const value = objectValue(texture);
  const core = integerValue(value?.source);
  if (core !== undefined) return core;
  const extensions = objectValue(value?.extensions);
  for (const name of IMAGE_FORMAT_EXTENSIONS) {
    const index = integerValue(objectValue(extensions?.[name])?.source);
    if (index !== undefined) return index;
  }
  return undefined;
}

function expandTextures(
  input: ExpandGltfAssetsInput,
  images: readonly EmbeddedImage[],
  warnings: GltfDerivedAssetWarning[],
): { textures: ExpandedTexture[]; textureAssetIds: Map<number, string> } {
  const imageByIndex = new Map(images.map((image) => [image.index, image]));
  const existing = Object.values(input.manifest?.assets ?? {}).filter(
    (asset): asset is TextureAsset => asset.kind === "texture",
  );
  const textures: ExpandedTexture[] = [];
  const textureAssetIds = new Map<number, string>();
  const sharedByRecipe = new Map<string, TextureAsset>();
  const referencedImages = new Set<number>();

  for (const [textureIndex, texture] of (input.json.textures ?? []).entries()) {
    const imageIndex = textureImageIndex(texture);
    const uri = imageIndex === undefined ? undefined : stringValue(input.json.images?.[imageIndex]?.uri);
    if (input.openBrush && uri && openBrushBuiltinTextureKey(uri)) continue;
    const image = imageIndex === undefined ? undefined : imageByIndex.get(imageIndex);
    if (!image || imageIndex === undefined) {
      warnings.push({
        code: "gltf-texture-source-missing",
        message: `Texture ${textureIndex + 1} の画像を素材化できませんでした`,
        fieldPath: `textures[${textureIndex}].source`,
      });
      continue;
    }
    referencedImages.add(imageIndex);
    const settings = textureSettings(input.json, texture, input.textureImportSettings);
    const recipeKey = `${image.hash}:${JSON.stringify(settings.sampler)}`;
    const shared = sharedByRecipe.get(recipeKey);
    if (shared) {
      textureAssetIds.set(textureIndex, shared.id);
      continue;
    }
    const expanded = createExpandedTexture(
      input,
      image,
      textureIndex,
      stringValue(texture.name) ?? image.name,
      settings,
      existing,
    );
    textures.push(expanded);
    sharedByRecipe.set(recipeKey, expanded.asset);
    textureAssetIds.set(textureIndex, expanded.asset.id);
  }

  for (const image of images) {
    if (referencedImages.has(image.index)) continue;
    // Texture slotを持たない画像にも、取り込み時の共通設定は同じように入れる。
    const settings = normalizeTextureImportSettings(input.textureImportSettings);
    const recipeKey = `${image.hash}:${JSON.stringify(settings.sampler)}`;
    if (sharedByRecipe.has(recipeKey)) continue;
    const expanded = createExpandedTexture(
      input,
      image,
      -1,
      image.name,
      settings,
      existing,
    );
    textures.push(expanded);
    sharedByRecipe.set(recipeKey, expanded.asset);
  }

  return { textures, textureAssetIds };
}

/**
 * OpenBrush files retain the original Tilt Brush image URLs. The editor ships
 * the matching, version-pinned brush library, so expose those images as normal
 * builtin Texture Assets instead of discarding their glTF texture slots.
 */
function expandOpenBrushTextures(
  input: ExpandGltfAssetsInput,
  warnings: GltfDerivedAssetWarning[],
): { textures: ExpandedTexture[]; textureAssetIds: Map<number, string> } {
  const existing = Object.values(input.manifest?.assets ?? {}).filter(
    (asset): asset is TextureAsset => asset.kind === "texture",
  );
  const textures: ExpandedTexture[] = [];
  const textureAssetIds = new Map<number, string>();
  const sharedByRecipe = new Map<string, TextureAsset>();

  for (const [textureIndex, texture] of (input.json.textures ?? []).entries()) {
    const imageIndex = textureImageIndex(texture);
    const image = imageIndex === undefined ? undefined : input.json.images?.[imageIndex];
    const sourceUri = image ? stringValue(image.uri) : undefined;
    const builtinKey = sourceUri ? openBrushBuiltinTextureKey(sourceUri) : undefined;
    // Embedded pixels were expanded above through the standard glTF path.
    if (image && (integerValue(image.bufferView) !== undefined || sourceUri?.startsWith("data:"))) continue;
    if (imageIndex === undefined || !image || !builtinKey) {
      warnings.push({
        code: "openbrush-texture-source-unavailable",
        message: `OpenBrush Texture ${textureIndex + 1} をブラシ素材へ対応付けられませんでした`,
        fieldPath: `textures[${textureIndex}].source`,
      });
      continue;
    }
    // Open Brushのブラシ素材は組み込みsourceで、公開時の変換対象にならない。
    // 取り込みの既定を入れても効かないので、sampler由来の設定だけにする。
    const settings = textureSettings(input.json, texture, undefined);
    const recipeKey = `${builtinKey}:${JSON.stringify(settings.sampler)}`;
    const shared = sharedByRecipe.get(recipeKey);
    if (shared) {
      textureAssetIds.set(textureIndex, shared.id);
      continue;
    }
    const previous = existing.find(
      (asset) =>
        asset.importedFromModel?.modelAssetId === input.modelAssetId &&
        asset.importedFromModel.sourceTextureIndex === textureIndex &&
        asset.importedFromModel.sourceImageIndex === imageIndex,
    );
    const reused = previous ?? existing.find(
      (asset) =>
        asset.source.kind === "builtin" &&
        asset.source.key === builtinKey &&
        JSON.stringify(asset.importSettings.sampler) === JSON.stringify(settings.sampler),
    );
    if (reused && !previous) {
      textures.push({
        asset: reused,
        sourceImageIndex: imageIndex,
        sourceTextureIndex: textureIndex,
      });
      sharedByRecipe.set(recipeKey, reused);
      textureAssetIds.set(textureIndex, reused.id);
      continue;
    }
    const extension = openBrushTextureFormat(builtinKey);
    const asset: TextureAsset = {
      id: reused?.id ?? `texture-${safeIdSegment(input.modelAssetId)}-${textureIndex}`,
      name: reused?.name ?? cleanName(stringValue(texture.name), openBrushTextureName(builtinKey)),
      kind: "texture",
      status: "ready",
      source: { kind: "builtin", key: builtinKey },
      sourceHash: input.modelSourceHash,
      thumbnail: { status: "missing" },
      folderId: reused?.folderId ?? input.textureFolderId,
      ...(reused?.order === undefined ? {} : { order: reused.order }),
      importSettings:
        previous?.importedFromModel?.isUserOverridden
          ? previous.importSettings
          : settings,
      importMetadata: {
        sourceFormat: extension,
        mimeType: extension === "jpeg" ? "image/jpeg" : extension === "webp" ? "image/webp" : "image/png",
        byteLength: 0,
      },
      importedFromModel: {
        modelAssetId: input.modelAssetId,
        sourceImageIndex: imageIndex,
        sourceTextureIndex: textureIndex,
        sourceHash: input.modelSourceHash,
        isUserOverridden:
          previous?.importedFromModel?.isUserOverridden ?? false,
      },
    };
    const expanded = { asset, sourceImageIndex: imageIndex, sourceTextureIndex: textureIndex };
    textures.push(expanded);
    sharedByRecipe.set(recipeKey, asset);
    textureAssetIds.set(textureIndex, asset.id);
  }
  return { textures, textureAssetIds };
}

function openBrushTextureFormat(
  key: string,
): TextureImportMetadata["sourceFormat"] {
  if (/\.jpe?g$/i.test(key)) return "jpeg";
  return /\.webp$/i.test(key) ? "webp" : "png";
}

function openBrushTextureName(key: string): string {
  const fileName = key.slice(key.lastIndexOf("/") + 1);
  return fileName.replace(/\.[^.]+$/, "") || "OpenBrush Texture";
}

function createOpenBrushMaterialShader(
  input: ExpandGltfAssetsInput,
  material: JsonObject,
  materialIndex: number,
  textureAssetIds: ReadonlyMap<number, string>,
) {
  if (!input.openBrush) return undefined;
  const shader = extractOpenBrushMaterialShader(input.json, materialIndex);
  if (!shader) return undefined;
  const textureBindings = openBrushTextureBindings(
    input.json,
    material,
    textureAssetIds,
  );
  return Object.keys(textureBindings).length > 0
    ? { ...shader, textureBindings }
    : shader;
}

function openBrushTextureBindings(
  json: GltfJson,
  material: JsonObject,
  textureAssetIds: ReadonlyMap<number, string>,
): Record<string, { textureAssetId: string }> {
  const bindings: Record<string, { textureAssetId: string }> = {};
  const candidates: Array<[unknown, "u_MainTex" | "u_BumpMap" | "u_AlphaMask"]> = [
    [objectValue(material.pbrMetallicRoughness)?.baseColorTexture, "u_MainTex"],
    [material.normalTexture, "u_BumpMap"],
    [material.emissiveTexture, "u_AlphaMask"],
  ];
  for (const [textureInfo, fallbackUniform] of candidates) {
    const textureIndex = integerValue(objectValue(textureInfo)?.index);
    const textureAssetId =
      textureIndex === undefined ? undefined : textureAssetIds.get(textureIndex);
    if (textureIndex === undefined || !textureAssetId) continue;
    const sourceImageIndex = textureImageIndex(json.textures?.[textureIndex]);
    const sourceUri =
      sourceImageIndex === undefined
        ? undefined
        : stringValue(json.images?.[sourceImageIndex]?.uri);
    const uniform = openBrushSamplerUniform(sourceUri) ?? fallbackUniform;
    bindings[uniform] = { textureAssetId };
  }
  return bindings;
}

function openBrushSamplerUniform(
  sourceUri: string | undefined,
): "u_MainTex" | "u_BumpMap" | "u_AlphaMask" | undefined {
  if (!sourceUri) return undefined;
  if (/alphamask/i.test(sourceUri)) return "u_AlphaMask";
  if (/bumpmap/i.test(sourceUri)) return "u_BumpMap";
  return /maintex/i.test(sourceUri) ? "u_MainTex" : undefined;
}

function createExpandedTexture(
  input: ExpandGltfAssetsInput,
  image: EmbeddedImage,
  textureIndex: number,
  requestedName: string,
  settings: TextureImportSettings,
  existing: readonly TextureAsset[],
): ExpandedTexture {
  const previous = existing.find(
    (asset) =>
      asset.importedFromModel?.modelAssetId === input.modelAssetId &&
      asset.importedFromModel.sourceTextureIndex === textureIndex &&
      asset.importedFromModel.sourceImageIndex === image.index,
  );
  const sameRecipe = existing.find(
    (asset) =>
      asset.sourceHash === image.hash &&
      JSON.stringify(asset.importSettings) === JSON.stringify(settings),
  );
  const reused = previous ?? sameRecipe;
  if (sameRecipe && !previous) {
    return {
      asset: sameRecipe,
      sourceImageIndex: image.index,
      sourceTextureIndex: textureIndex,
    };
  }
  const id =
    reused?.id ??
    `texture-${safeIdSegment(input.modelAssetId)}-${textureIndex >= 0 ? textureIndex : `image-${image.index}`}`;
  const importSettings =
    previous?.importedFromModel?.isUserOverridden
      ? textureProcessingSettings(previous)
      : previous?.optimizedFrom
        ? { ...settings, compression: textureProcessingSettings(previous).compression }
        : settings;
  const asset: TextureAsset = {
    id,
    name: reused?.name ?? cleanName(requestedName, `Texture ${image.index + 1}`),
    kind: "texture",
    status: "ready",
    source: { kind: "project", relativePath: textureSourcePath(image) },
    sourceHash: image.hash,
    thumbnail: { status: "missing" },
    folderId: reused?.folderId ?? input.textureFolderId,
    ...(reused?.order === undefined ? {} : { order: reused.order }),
    importSettings,
    importMetadata: {
      sourceFormat: image.extension,
      mimeType: image.mediaType,
      byteLength: image.bytes.byteLength,
      ...(image.dimensions ?? {}),
    },
    importedFromModel: {
      modelAssetId: input.modelAssetId,
      sourceImageIndex: image.index,
      sourceTextureIndex: textureIndex,
      sourceHash: input.modelSourceHash,
      isUserOverridden:
        previous?.importedFromModel?.isUserOverridden ?? false,
    },
  };
  return { asset, sourceImageIndex: image.index, sourceTextureIndex: textureIndex };
}

function expandMaterials(
  input: ExpandGltfAssetsInput,
  textureAssetIds: ReadonlyMap<number, string>,
  warnings: GltfDerivedAssetWarning[],
): MaterialAsset[] {
  const existing = Object.values(input.manifest?.assets ?? {}).filter(
    (asset): asset is MaterialAsset => asset.kind === "material",
  );
  const slotByMaterialIndex = new Map(
    input.materialSlots
      .filter((slot) => slot.sourceMaterialIndex !== undefined)
      .map((slot) => [slot.sourceMaterialIndex as number, slot]),
  );

  return (input.json.materials ?? []).map((material, materialIndex) => {
    const slot = slotByMaterialIndex.get(materialIndex);
    const sourceName = cleanName(
      stringValue(material.name),
      `Material ${materialIndex + 1}`,
    );
    const previous = existing.find(
      (asset) =>
        asset.importedFromModel?.modelAssetId === input.modelAssetId &&
        (asset.importedFromModel.sourceSlotId === slot?.slot ||
          asset.importedFromModel.sourceMaterialIndex === materialIndex),
    );
    const provenance = {
      modelAssetId: input.modelAssetId,
      sourceMaterialIndex: materialIndex,
      sourceMaterialName: sourceName,
      sourceSlotId: slot?.slot ?? `material-${materialIndex}`,
      sourceHash: input.modelSourceHash,
      isUserOverridden:
        previous?.importedFromModel?.isUserOverridden ?? false,
    };
    if (previous?.importedFromModel?.isUserOverridden) {
      return { ...previous, importedFromModel: provenance };
    }
    const properties = normalizeMaterialProperties(
      materialPatch(
        material,
        materialIndex,
        textureAssetIds,
        warnings,
      ),
    );
    const shader = createOpenBrushMaterialShader(
      input,
      material,
      materialIndex,
      textureAssetIds,
    );
    return {
      id:
        previous?.id ??
        `material-${safeIdSegment(input.modelAssetId)}-${materialIndex}`,
      name: previous?.name ?? sourceName,
      kind: "material",
      status: "ready",
      source: { kind: "document" },
      thumbnail: previous?.thumbnail ?? { status: "missing" },
      folderId: previous?.folderId ?? input.materialFolderId,
      ...(previous?.order === undefined ? {} : { order: previous.order }),
      properties,
      ...(shader ? { shader } : {}),
      importedFromModel: provenance,
    };
  });
}

function materialPatch(
  material: JsonObject,
  materialIndex: number,
  textureAssetIds: ReadonlyMap<number, string>,
  warnings: GltfDerivedAssetWarning[],
): MaterialAssetPatch {
  const pbr = objectValue(material.pbrMetallicRoughness) ?? {};
  const baseColorTexture = textureInfo(
    pbr.baseColorTexture,
    textureAssetIds,
    `materials[${materialIndex}].pbrMetallicRoughness.baseColorTexture`,
    warnings,
  );
  const metallicRoughnessTexture = textureInfo(
    pbr.metallicRoughnessTexture,
    textureAssetIds,
    `materials[${materialIndex}].pbrMetallicRoughness.metallicRoughnessTexture`,
    warnings,
  );
  const normal = normalTextureInfo(
    material.normalTexture,
    textureAssetIds,
    `materials[${materialIndex}].normalTexture`,
    warnings,
  );
  const occlusion = occlusionTextureInfo(
    material.occlusionTexture,
    textureAssetIds,
    `materials[${materialIndex}].occlusionTexture`,
    warnings,
  );
  const emissive = textureInfo(
    material.emissiveTexture,
    textureAssetIds,
    `materials[${materialIndex}].emissiveTexture`,
    warnings,
  );
  const baseColorFactor = colorTuple(pbr.baseColorFactor, 4, [1, 1, 1, 1]);
  const emissiveFactor = colorTuple(material.emissiveFactor, 3, [0, 0, 0]);
  return {
    pbrMetallicRoughness: {
      baseColorFactor,
      metallicFactor: unitNumber(pbr.metallicFactor, 1),
      roughnessFactor: unitNumber(pbr.roughnessFactor, 1),
      ...(baseColorTexture ? { baseColorTexture } : {}),
      ...(metallicRoughnessTexture ? { metallicRoughnessTexture } : {}),
    },
    ...(normal ? { normalTexture: normal } : {}),
    ...(occlusion ? { occlusionTexture: occlusion } : {}),
    emissiveFactor,
    ...(emissive ? { emissiveTexture: emissive } : {}),
    alphaMode: alphaMode(material.alphaMode),
    alphaCutoff: nonNegativeNumber(material.alphaCutoff, 0.5),
    doubleSided: material.doubleSided === true,
    extensions: materialExtensions(
      objectValue(material.extensions),
      textureAssetIds,
      materialIndex,
      warnings,
    ),
  };
}

function materialExtensions(
  extensions: JsonObject | undefined,
  textureAssetIds: ReadonlyMap<number, string>,
  materialIndex: number,
  warnings: GltfDerivedAssetWarning[],
): MaterialExtensionsPatch {
  if (!extensions) return {};
  const collected: Partial<Record<MaterialExtensionName, JsonObject>> = {};

  for (const name of MATERIAL_EXTENSION_NAMES) {
    const source = objectValue(extensions[name]);
    if (!source) continue;
    const basePath = `materials[${materialIndex}].extensions.${name}`;
    if (name === "VRMC_materials_mtoon") {
      if (source.specVersion !== "1.0") {
        warnings.push({
          code: "gltf-material-extension-version-unsupported",
          message: "MToonはspecVersion 1.0に対応しています。別の版の設定は取り込みませんでした",
          fieldPath: `${basePath}.specVersion`,
        });
        continue;
      }
      const supported = new Set(MATERIAL_EXTENSION_DESCRIPTORS[name].fields.map((field) => field.name));
      for (const key of Object.keys(source)) {
        if (supported.has(key) || key === "extensions" || key === "extras") continue;
        warnings.push({
          code: "gltf-material-extension-property-unsupported",
          message: `MToonの ${key} は現在のマテリアル編集に対応していないため取り込みませんでした`,
          fieldPath: `${basePath}.${key}`,
        });
      }
    }
    const value: JsonObject = {};
    for (const field of MATERIAL_EXTENSION_DESCRIPTORS[name].fields) {
      const raw = source[field.name];
      const path = `${basePath}.${field.name}`;
      switch (field.kind) {
        case "boolean":
          value[field.name] = typeof raw === "boolean" ? raw : field.default;
          break;
        case "enum":
          value[field.name] = typeof raw === "string" && field.values.includes(raw) ? raw : field.default;
          break;
        case "integer": {
          const number = finiteNumber(raw, field.default);
          value[field.name] = Number.isInteger(number) && number >= field.minimum && number <= field.maximum ? number : field.default;
          break;
        }
        case "booleanRecord": {
          const sourceRecord = objectValue(raw);
          const record: Record<string, boolean> = {};
          for (const key of field.keys) {
            if (typeof sourceRecord?.[key] === "boolean") record[key] = sourceRecord[key];
          }
          if (Object.keys(record).length) value[field.name] = record;
          break;
        }
        case "texture": {
          const texture = textureInfo(raw, textureAssetIds, path, warnings);
          if (texture) value[field.name] = texture;
          break;
        }
        case "normalTexture": {
          const texture = normalTextureInfo(
            raw,
            textureAssetIds,
            path,
            warnings,
          );
          if (texture) value[field.name] = texture;
          break;
        }
        case "positiveOptional": {
          const number = finiteNumber(raw, Number.NaN);
          if (Number.isFinite(number) && number > 0) value[field.name] = number;
          break;
        }
        case "unitColor3":
          value[field.name] = colorTuple(raw, 3, field.default);
          break;
        case "nonNegativeColor3":
          // The extension deliberately allows HDR values above 1, so this
          // must not clamp the way `colorTuple` does.
          value[field.name] = nonNegativeColorTuple(raw, field.default);
          break;
        case "unit":
          value[field.name] = unitNumber(raw, field.default);
          break;
        case "nonNegative":
          value[field.name] = nonNegativeNumber(raw, field.default);
          break;
        case "finite":
          value[field.name] = finiteNumber(raw, field.default);
          break;
        case "atLeastOne": {
          const number = finiteNumber(raw, field.default);
          value[field.name] = number >= 1 ? number : field.default;
          break;
        }
        case "ior": {
          const number = finiteNumber(raw, field.default);
          value[field.name] =
            number === 0 || number >= 1 ? number : field.default;
          break;
        }
      }
    }
    collected[name] = value;
  }

  const pruned = pruneMaterialExtensions(collected, (name, reason) => {
    warnings.push({
      code:
        reason === "dependency"
          ? "gltf-material-extension-dependency-unmet"
          : "gltf-material-extension-unlit-conflict",
      message:
        reason === "dependency"
          ? `${name} が必要とする拡張が同じマテリアルに存在しないため取り込みませんでした`
          : `${name} はKHR_materials_unlitと併用できないため取り込みませんでした`,
      fieldPath: `materials[${materialIndex}].extensions.${name}`,
    });
  });
  return pruned as MaterialExtensionsPatch;
}

function nonNegativeColorTuple(
  value: unknown,
  fallback: Color3,
): [number, number, number] {
  return Array.isArray(value) &&
    value.length === 3 &&
    value.every(
      (entry) => typeof entry === "number" && Number.isFinite(entry) && entry >= 0,
    )
    ? [Number(value[0]), Number(value[1]), Number(value[2])]
    : [...fallback];
}

function textureInfo(
  value: unknown,
  textureAssetIds: ReadonlyMap<number, string>,
  path: string,
  warnings: GltfDerivedAssetWarning[],
): GltfTextureInfoPatch | undefined {
  const candidate = objectValue(value);
  if (!candidate) return undefined;
  const index = integerValue(candidate.index);
  const textureAssetId = index === undefined ? undefined : textureAssetIds.get(index);
  if (!textureAssetId) {
    warnings.push({
      code: "gltf-material-texture-missing",
      message: `${path} のテクスチャを素材へ関連付けられませんでした`,
      fieldPath: `${path}.index`,
    });
    return undefined;
  }
  const transform = textureTransform(candidate);
  const transformSource = objectValue(
    objectValue(candidate.extensions)?.KHR_texture_transform,
  );
  return {
    textureAssetId,
    texCoord:
      nonNegativeIntegerValue(transformSource?.texCoord) ??
      nonNegativeIntegerValue(candidate.texCoord) ??
      0,
    ...(transform ? { transform } : {}),
  };
}

function normalTextureInfo(
  value: unknown,
  textureAssetIds: ReadonlyMap<number, string>,
  path: string,
  warnings: GltfDerivedAssetWarning[],
): NormalTextureInfoPatch | undefined {
  const base = textureInfo(value, textureAssetIds, path, warnings);
  const candidate = objectValue(value);
  return base
    ? { ...base, scale: finiteNumber(candidate?.scale, 1) }
    : undefined;
}

function occlusionTextureInfo(
  value: unknown,
  textureAssetIds: ReadonlyMap<number, string>,
  path: string,
  warnings: GltfDerivedAssetWarning[],
): OcclusionTextureInfoPatch | undefined {
  const base = textureInfo(value, textureAssetIds, path, warnings);
  const candidate = objectValue(value);
  return base
    ? { ...base, strength: unitNumber(candidate?.strength, 1) }
    : undefined;
}

function textureTransform(
  textureInfoValue: JsonObject,
): MaterialTextureTransformPatch | undefined {
  const extensions = objectValue(textureInfoValue.extensions);
  const transform = objectValue(extensions?.KHR_texture_transform);
  if (!transform) return undefined;
  const offset = numberTuple(transform.offset, 2, [0, 0]);
  const scale = numberTuple(transform.scale, 2, [1, 1]);
  return {
    offset,
    rotation: finiteNumber(transform.rotation, 0),
    scale,
  };
}

function textureSettings(
  json: GltfJson,
  texture: JsonObject,
  defaults: TextureImportSettingsPatch | undefined,
): TextureImportSettings {
  const samplerIndex = integerValue(texture.sampler);
  const sampler =
    samplerIndex === undefined ? undefined : json.samplers?.[samplerIndex];
  return normalizeTextureImportSettings({
    ...defaults,
    // glTFのsamplerはモデル側の指定なので、取り込みの既定より優先する。
    sampler: {
      wrapS: wrapMode(sampler?.wrapS),
      wrapT: wrapMode(sampler?.wrapT),
      magFilter: magFilter(sampler?.magFilter),
      minFilter: minFilter(sampler?.minFilter),
    },
  });
}

function wrapMode(value: unknown): TextureSamplerSettings["wrapS"] {
  if (value === 33071) return "clamp-to-edge";
  if (value === 33648) return "mirrored-repeat";
  return "repeat";
}

function magFilter(value: unknown): TextureSamplerSettings["magFilter"] {
  return value === 9728 ? "nearest" : "linear";
}

function minFilter(value: unknown): TextureSamplerSettings["minFilter"] {
  switch (value) {
    case 9728:
      return "nearest";
    case 9729:
      return "linear";
    case 9984:
      return "nearest-mipmap-nearest";
    case 9985:
      return "linear-mipmap-nearest";
    case 9986:
      return "nearest-mipmap-linear";
    default:
      return "linear-mipmap-linear";
  }
}

function textureSourcePath(image: EmbeddedImage): string {
  return `assets/imported/textures/${image.hash.slice(0, 16)}/embedded.${image.extension === "jpeg" ? "jpg" : image.extension}`;
}

function detectImageFormat(
  bytes: Uint8Array,
  requestedMediaType?: string,
):
  | {
      mediaType: TextureImportMetadata["mimeType"];
      extension: TextureImportMetadata["sourceFormat"];
    }
  | undefined {
  if (hasBytes(bytes, [0x89, 0x50, 0x4e, 0x47])) {
    return { mediaType: "image/png", extension: "png" };
  }
  if (hasBytes(bytes, [0xff, 0xd8, 0xff])) {
    return { mediaType: "image/jpeg", extension: "jpeg" };
  }
  if (
    asciiAt(bytes, 0, "RIFF") &&
    asciiAt(bytes, 8, "WEBP")
  ) {
    return { mediaType: "image/webp", extension: "webp" };
  }
  if (
    hasBytes(bytes, [
      0xab, 0x4b, 0x54, 0x58, 0x20, 0x32, 0x30, 0xbb, 0x0d, 0x0a, 0x1a,
      0x0a,
    ])
  ) {
    return { mediaType: "image/ktx2", extension: "ktx2" };
  }
  if (requestedMediaType === "image/png") {
    return { mediaType: "image/png", extension: "png" };
  }
  if (requestedMediaType === "image/jpeg") {
    return { mediaType: "image/jpeg", extension: "jpeg" };
  }
  if (requestedMediaType === "image/webp") {
    return { mediaType: "image/webp", extension: "webp" };
  }
  if (requestedMediaType === "image/ktx2") {
    return { mediaType: "image/ktx2", extension: "ktx2" };
  }
  return undefined;
}

export function readImageDimensions(
  bytes: Uint8Array,
  format: TextureImportMetadata["sourceFormat"],
): { dimensions: { width: number; height: number } } | undefined {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (format === "jpeg" && bytes[0] === 0xff && bytes[1] === 0xd8) {
    let offset = 2;
    while (offset + 4 <= bytes.length) {
      if (bytes[offset++] !== 0xff) return undefined;
      while (bytes[offset] === 0xff) offset++;
      const marker = bytes[offset++];
      if (marker === 0xda || marker === 0xd9) break;
      if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue;
      if (offset + 2 > bytes.length) break;
      const length = view.getUint16(offset, false);
      if (length < 2 || offset + length > bytes.length) break;
      if ([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf].includes(marker) && length >= 8) {
        return { dimensions: { width: view.getUint16(offset + 5, false), height: view.getUint16(offset + 3, false) } };
      }
      offset += length;
    }
  }
  if (format === "webp" && bytes.length >= 30 && asciiAt(bytes, 0, "RIFF") && asciiAt(bytes, 8, "WEBP")) {
    if (asciiAt(bytes, 12, "VP8X")) {
      const uint24 = (offset: number) => bytes[offset] | (bytes[offset + 1] << 8) | (bytes[offset + 2] << 16);
      return { dimensions: { width: uint24(24) + 1, height: uint24(27) + 1 } };
    }
    if (asciiAt(bytes, 12, "VP8 ") && bytes[23] === 0x9d && bytes[24] === 0x01 && bytes[25] === 0x2a) {
      return { dimensions: { width: view.getUint16(26, true) & 0x3fff, height: view.getUint16(28, true) & 0x3fff } };
    }
    if (asciiAt(bytes, 12, "VP8L") && bytes[20] === 0x2f) {
      const bits = view.getUint32(21, true);
      return { dimensions: { width: (bits & 0x3fff) + 1, height: ((bits >>> 14) & 0x3fff) + 1 } };
    }
  }
  if (format === "png" && bytes.byteLength >= 24) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    return {
      dimensions: {
        width: view.getUint32(16, false),
        height: view.getUint32(20, false),
      },
    };
  }
  if (format === "ktx2" && bytes.byteLength >= 28) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    return {
      dimensions: {
        width: view.getUint32(20, true),
        height: view.getUint32(24, true),
      },
    };
  }
  return undefined;
}

function readGlbBinaryChunk(bytes: Uint8Array): Uint8Array | undefined {
  if (bytes.byteLength < 20) return undefined;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const declaredLength = view.getUint32(8, true);
  let offset = 12;
  while (offset + 8 <= declaredLength && offset + 8 <= bytes.byteLength) {
    const length = view.getUint32(offset, true);
    const type = view.getUint32(offset + 4, true);
    const start = offset + 8;
    const end = start + length;
    if (end > declaredLength || end > bytes.byteLength) return undefined;
    if (type === 0x004e4942) return bytes.slice(start, end);
    offset = end;
  }
  return undefined;
}

async function decodeDataUri(uri: string): Promise<Uint8Array> {
  const response = await fetch(uri);
  if (!response.ok) throw new Error("data URIをデコードできませんでした");
  return new Uint8Array(await response.arrayBuffer());
}

function dataUriMediaType(uri: string): string | undefined {
  const match = /^data:([^;,]+)/i.exec(uri);
  return match?.[1]?.toLowerCase();
}

function alphaMode(value: unknown): MaterialAlphaMode {
  return value === "MASK" || value === "BLEND" ? value : "OPAQUE";
}

function colorTuple<const Length extends 3 | 4>(
  value: unknown,
  length: Length,
  fallback: Length extends 3 ? [number, number, number] : [number, number, number, number],
): Length extends 3 ? [number, number, number] : [number, number, number, number] {
  if (
    Array.isArray(value) &&
    value.length === length &&
    value.every((entry) => typeof entry === "number" && Number.isFinite(entry))
  ) {
    return value.map((entry) => Math.max(0, Math.min(1, Number(entry)))) as never;
  }
  return [...fallback] as never;
}

function numberTuple(
  value: unknown,
  length: 2,
  fallback: [number, number],
): [number, number] {
  return Array.isArray(value) &&
    value.length === length &&
    value.every((entry) => typeof entry === "number" && Number.isFinite(entry))
    ? [Number(value[0]), Number(value[1])]
    : [...fallback];
}

function finiteNumber(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function nonNegativeNumber(value: unknown, fallback: number): number {
  const number = finiteNumber(value, fallback);
  return number >= 0 ? number : fallback;
}

function unitNumber(value: unknown, fallback: number): number {
  return Math.max(0, Math.min(1, finiteNumber(value, fallback)));
}

function integerValue(value: unknown): number | undefined {
  return Number.isInteger(value) ? Number(value) : undefined;
}

function nonNegativeIntegerValue(value: unknown): number | undefined {
  const number = integerValue(value);
  return number !== undefined && number >= 0 ? number : undefined;
}

function objectValue(value: unknown): JsonObject | undefined {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as JsonObject)
    : undefined;
}

function stringValue(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

function cleanName(value: string | undefined, fallback: string): string {
  return value?.trim() || fallback;
}

function hasBytes(bytes: Uint8Array, expected: readonly number[]): boolean {
  return expected.every((value, index) => bytes[index] === value);
}

function asciiAt(bytes: Uint8Array, offset: number, expected: string): boolean {
  return [...expected].every(
    (character, index) => bytes[offset + index] === character.charCodeAt(0),
  );
}
