import {
  ASSET_MANIFEST_SCHEMA_VERSION,
  normalizeTextureImportSettings,
  type AssetManifest,
} from "./asset-manifest";
import { safeIdSegment } from "./document-id";
import { expandGltfAssets, readImageDimensions, type GltfJson } from "./gltf-derived-assets";
import { assetManifestCodec } from "./serialization";

/**
 * Derived Asset ids are built from the Model's Asset id, which ends in the
 * source hash that makes it unique. A private copy of this sanitizer used to
 * strip everything after the last dot, so two Models whose file names carried a
 * dot — `chair.v2.glb` and `chair.v3.glb` — both collapsed to `model-chair` and
 * their derived Textures collided on one id.
 */
function assertModelAssetIdSegmentsStayUnique(): void {
  const first = safeIdSegment("model-chair.v2-9f13c0a8b2d1");
  const second = safeIdSegment("model-chair.v3-4b7e51d9c063");
  assert(
    first === "model-chair.v2-9f13c0a8b2d1",
    `Model Asset id segment was shortened: ${first}`,
  );
  assert(
    first !== second,
    "Two Models differing only after a dot produced the same id segment",
  );
}

/** Filesystem-free assertions for embedded glTF Material/Texture expansion. */
export async function runGltfDerivedAssetFixtureAssertions(): Promise<void> {
  assertModelAssetIdSegmentsStayUnique();
  await assertExtensionImagesReachTheirMaterials();
  const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 4, 0, 0, 0xff, 0xc2, 0, 8, 8, 4, 0, 8, 0, 1]);
  const size = readImageDimensions(jpeg, "jpeg")?.dimensions;
  assert(size?.width === 2048 && size.height === 1024, "Embedded progressive JPEG dimensions were lost");
  assert(!readImageDimensions(jpeg.slice(0, 14), "jpeg"), "Truncated JPEG must not expose invalid dimensions");
  const image = pngFixture();
  const json: GltfJson = {
    asset: { version: "2.0" },
    buffers: [{ byteLength: image.byteLength }],
    bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: image.byteLength }],
    images: [{ name: "Avocado Base Color", mimeType: "image/png", bufferView: 0 }],
    samplers: [{ wrapS: 33071, wrapT: 33648, magFilter: 9728, minFilter: 9984 }],
    textures: [{ name: "Avocado Albedo", source: 0, sampler: 0 }],
    materials: [
      {
        name: "Avocado Skin",
        pbrMetallicRoughness: {
          baseColorFactor: [0.2, 0.6, 0.1, 0.75],
          metallicFactor: 0.15,
          roughnessFactor: 0.8,
          baseColorTexture: {
            index: 0,
            texCoord: 1,
            extensions: {
              KHR_texture_transform: {
                offset: [0.25, 0.5],
                scale: [0.5, 0.5],
              },
            },
          },
        },
        alphaMode: "BLEND",
        doubleSided: true,
      },
    ],
  };
  const expanded = await expandGltfAssets({
    json,
    modelBytes: glbBinaryFixture(image),
    sourceFormat: "glb",
    modelAssetId: "model-avocado-sourcehash",
    modelSourceHash: "a".repeat(64),
    materialSlots: [
      { slot: "material-0", name: "Avocado Skin", sourceMaterialIndex: 0 },
    ],
    materialFolderId: "folder-avocado-materials",
    textureFolderId: "folder-avocado-textures",
    hashBytes: fixtureHash,
  });

  assert(expanded.warnings.length === 0, "Valid embedded image emitted a warning");
  assert(expanded.textureAssets.length === 1, "Embedded image was not expanded");
  assert(expanded.materialAssets.length === 1, "glTF Material was not expanded");
  assert(expanded.writes.length === 1, "Extracted image write was not deduplicated");
  const texture = expanded.textureAssets[0];
  const material = expanded.materialAssets[0];
  assert(texture.importSettings.compression.format === "source" && texture.importSettings.resize.mode === "original",
    "Embedded model textures must keep their original format and size by default");
  assert(expanded.writes[0].bytes.every((value, index) => value === image[index]) && expanded.writes[0].bytes.length === image.length,
    "Extracting a model texture must preserve the source image bytes");
  assert(texture.folderId === "folder-avocado-textures", "Texture folder was lost");
  assert(texture.importSettings.sampler.wrapS === "clamp-to-edge", "wrapS was lost");
  assert(texture.importSettings.sampler.wrapT === "mirrored-repeat", "wrapT was lost");
  assert(texture.importSettings.sampler.magFilter === "nearest", "magFilter was lost");
  assert(
    material.properties.pbrMetallicRoughness.baseColorTexture?.textureAssetId ===
      texture.id,
    "Material does not reference its expanded Texture",
  );
  assert(material.properties.alphaMode === "BLEND", "Alpha mode was lost");
  assert(material.properties.doubleSided, "doubleSided was lost");
  assert(
    expanded.materialSlots[0].defaultMaterialAssetId === material.id,
    "Model slot was not bound to its expanded Material",
  );

  const protectedMaterial = {
    ...material,
    properties: {
      ...material.properties,
      pbrMetallicRoughness: {
        ...material.properties.pbrMetallicRoughness,
        roughnessFactor: 0.23,
      },
    },
    importedFromModel: {
      ...material.importedFromModel!,
      isUserOverridden: true,
    },
  };
  const manifest: AssetManifest = {
    schemaVersion: ASSET_MANIFEST_SCHEMA_VERSION,
    folders: {
      "folder-avocado-materials": {
        id: "folder-avocado-materials",
        name: "Materials",
        parentId: null,
        order: 0,
      },
      "folder-avocado-textures": {
        id: "folder-avocado-textures",
        name: "Textures",
        parentId: null,
        order: 1,
      },
    },
    assets: {
      [protectedMaterial.id]: protectedMaterial,
      [texture.id]: texture,
    },
  };
  assert(
    assetManifestCodec.parse(assetManifestCodec.serialize(manifest)).ok,
    "Expanded Asset provenance did not survive Manifest serialization",
  );
  const reimported = await expandGltfAssets({
    json: {
      ...json,
      materials: [
        {
          ...json.materials![0],
          pbrMetallicRoughness: { roughnessFactor: 1 },
        },
      ],
    },
    modelBytes: glbBinaryFixture(image),
    sourceFormat: "glb",
    modelAssetId: "model-avocado-sourcehash",
    modelSourceHash: "b".repeat(64),
    materialSlots: expanded.materialSlots,
    manifest,
    materialFolderId: "folder-avocado-materials",
    textureFolderId: "folder-avocado-textures",
    hashBytes: fixtureHash,
  });
  assert(
    reimported.materialAssets[0].id === material.id,
    "Reimport changed the derived Material ID",
  );
  assert(
    reimported.materialAssets[0].properties.pbrMetallicRoughness
      .roughnessFactor === 0.23,
    "Reimport overwrote a user-edited Material",
  );
  const optimizedTexture = {
    ...texture,
    importSettings: normalizeTextureImportSettings(),
    importedFromModel: { ...texture.importedFromModel!, isUserOverridden: true },
    optimizedFrom: {
      source: texture.source,
      sourceHash: texture.sourceHash,
      importMetadata: texture.importMetadata,
      importSettings: normalizeTextureImportSettings({ resize: { mode: "max-size", maxSize: 1024 }, compression: { format: "ktx2" } }),
      appliedAt: "2026-08-31T00:00:00Z",
    },
  };
  for (const protectedSettings of [true, false]) {
    const result = await expandGltfAssets({
      json, modelBytes: glbBinaryFixture(image), sourceFormat: "glb",
      modelAssetId: "model-avocado-sourcehash", modelSourceHash: "b".repeat(64),
      materialSlots: expanded.materialSlots, materialFolderId: "folder-avocado-materials", textureFolderId: "folder-avocado-textures", hashBytes: fixtureHash,
      textureImportSettings: { resize: { mode: "max-size", maxSize: 512 } },
      manifest: { ...manifest, assets: { ...manifest.assets, [texture.id]: { ...optimizedTexture, importedFromModel: { ...optimizedTexture.importedFromModel, isUserOverridden: protectedSettings } } } },
    });
    const settings = result.textureAssets[0].importSettings;
    assert(settings.resize.mode === "max-size" && settings.resize.maxSize === (protectedSettings ? 1024 : 512), "Reimport lost the protected recipe or ignored the import maximum");
    assert(settings.compression.format === "ktx2", "Reimport lost the applied compression format");
  }

  const openBrushJson: GltfJson = {
    asset: { version: "2.0" },
    images: [
      {
        uri: "https://www.tiltbrush.com/shaders/brushes/OilPaint-fixture/OilPaint-fixture-v10.0-MainTex.png",
      },
      {
        uri: "https://www.tiltbrush.com/shaders/brushes/OilPaint-fixture/OilPaint-fixture-v10.0-BumpMap.png",
      },
    ],
    textures: [{ source: 0 }, { source: 1 }],
    materials: [
      {
        name: "brush_OilPaint",
        pbrMetallicRoughness: {
          baseColorTexture: { index: 0 },
          roughnessFactor: 0.6,
        },
        normalTexture: { index: 1 },
        extensions: {
          GOOGLE_tilt_brush_material: { guid: "fixture-brush-guid" },
        },
      },
    ],
  };
  const openBrushExpanded = await expandGltfAssets({
    json: openBrushJson,
    modelBytes: new Uint8Array(),
    sourceFormat: "glb",
    modelAssetId: "model-openbrush-fixture",
    modelSourceHash: "c".repeat(64),
    materialSlots: [
      { slot: "material-0", name: "brush_OilPaint", sourceMaterialIndex: 0 },
    ],
    materialFolderId: "folder-openbrush-materials",
    textureFolderId: "folder-openbrush-textures",
    hashBytes: fixtureHash,
    openBrush: {
      renderer: "three-icosa",
      rendererVersion: "three-icosa@fixture",
      extensionNames: ["GOOGLE_tilt_brush_material"],
      brushNames: ["OilPaint"],
    },
  });
  const openBrushMaterial = openBrushExpanded.materialAssets[0];
  assert(
    openBrushExpanded.textureAssets.length === 2 &&
      openBrushExpanded.textureAssets.every(
        (asset) => asset.source.kind === "builtin",
      ),
    "OpenBrush brush maps were not exposed as Texture Assets",
  );
  assert(
    openBrushMaterial.properties.pbrMetallicRoughness.baseColorTexture
      ?.textureAssetId === openBrushExpanded.textureAssets[0].id &&
      openBrushMaterial.properties.normalTexture?.textureAssetId ===
        openBrushExpanded.textureAssets[1].id,
    "OpenBrush Material did not retain standard Texture Asset slots",
  );
  const openBrushShader =
    openBrushMaterial.shader?.kind === "openbrush"
      ? openBrushMaterial.shader
      : undefined;
  assert(
    openBrushShader?.textureBindings?.u_MainTex?.textureAssetId ===
      openBrushExpanded.textureAssets[0].id &&
      openBrushShader.textureBindings?.u_BumpMap?.textureAssetId ===
        openBrushExpanded.textureAssets[1].id,
    "OpenBrush sampler uniforms were not connected to Texture Assets",
  );

  const mixedBrush = await expandGltfAssets({
    json: {
      ...json,
      asset: { version: "2.0" },
      images: [json.images![0], openBrushJson.images![1]],
      textures: [{ source: 0 }, { source: 1 }],
      materials: [{ name: "OilPaint (Instance)", pbrMetallicRoughness: { baseColorTexture: { index: 0 } }, normalTexture: { index: 1 } }],
    },
    modelBytes: glbBinaryFixture(image), sourceFormat: "glb",
    modelAssetId: "model-mixed-brush", modelSourceHash: "d".repeat(64),
    materialSlots: [{ slot: "material-0", name: "OilPaint (Instance)", sourceMaterialIndex: 0 }],
    materialFolderId: "fixture-materials", textureFolderId: "fixture-textures", hashBytes: fixtureHash,
    openBrush: { renderer: "three-icosa", rendererVersion: "three-icosa@fixture", extensionNames: [], brushNames: ["OilPaint"] },
  });
  assert(mixedBrush.warnings.length === 0, "Mixed embedded and legacy brush images must import without discarding textures");
  assert(mixedBrush.textureAssets.length === 2 && mixedBrush.textureAssets[0].source.kind === "project" && mixedBrush.textureAssets[1].source.kind === "builtin", "Embedded brush images must remain project Texture Assets alongside builtin brush resources");
  assert(mixedBrush.writes.length === 1 && mixedBrush.writes[0].bytes.length === image.length && mixedBrush.writes[0].bytes.every((value, index) => value === image[index]), "Embedded Open Brush pixels must retain their original bytes");
  const mixedShader = mixedBrush.materialAssets[0].shader;
  assert(mixedShader?.kind === "openbrush" && mixedShader.brushName === "OilPaint" && mixedShader.textureBindings?.u_MainTex?.textureAssetId === mixedBrush.textureAssets[0].id && mixedShader.textureBindings?.u_BumpMap?.textureAssetId === mixedBrush.textureAssets[1].id, "Both brush sampler references must survive the import transaction");

  const allExtensionsJson: GltfJson = {
    asset: { version: "2.0" },
    materials: [
      {
        name: "All Extensions",
        pbrMetallicRoughness: { baseColorFactor: [1, 1, 1, 1] },
        extensions: {
          KHR_materials_anisotropy: {
            anisotropyStrength: 0.4,
            anisotropyRotation: 0.25,
          },
          KHR_materials_clearcoat: {
            clearcoatFactor: 0.8,
            clearcoatRoughnessFactor: 0.2,
          },
          KHR_materials_transmission: { transmissionFactor: 0.65 },
          KHR_materials_volume: {
            thicknessFactor: 0.4,
            attenuationDistance: 4,
            attenuationColor: [0.8, 0.9, 1],
          },
          KHR_materials_dispersion: { dispersion: 0.15 },
          KHR_materials_emissive_strength: { emissiveStrength: 2.5 },
          KHR_materials_ior: { ior: 1.45 },
          KHR_materials_iridescence: {
            iridescenceFactor: 0.7,
            iridescenceIor: 1.35,
          },
          KHR_materials_sheen: {
            sheenColorFactor: [0.3, 0.2, 0.1],
            sheenRoughnessFactor: 0.45,
          },
          KHR_materials_specular: {
            specularFactor: 0.85,
            specularColorFactor: [1.2, 0.9, 0.7],
          },
        },
      },
    ],
  };
  const allExtensionsExpanded = await expandGltfAssets({
    json: allExtensionsJson,
    modelBytes: new Uint8Array(),
    sourceFormat: "glb",
    modelAssetId: "model-all-extensions",
    modelSourceHash: "d".repeat(64),
    materialSlots: [
      { slot: "material-0", name: "All Extensions", sourceMaterialIndex: 0 },
    ],
    materialFolderId: "folder-all-extensions-materials",
    textureFolderId: "folder-all-extensions-textures",
    hashBytes: fixtureHash,
  });
  const allExtensionsMaterial = allExtensionsExpanded.materialAssets[0];
  const importedExtensions = allExtensionsMaterial.properties.extensions;
  assert(
    importedExtensions.KHR_materials_anisotropy?.anisotropyStrength === 0.4 &&
      importedExtensions.KHR_materials_clearcoat?.clearcoatFactor === 0.8 &&
      importedExtensions.KHR_materials_transmission?.transmissionFactor ===
        0.65 &&
      importedExtensions.KHR_materials_volume?.thicknessFactor === 0.4 &&
      importedExtensions.KHR_materials_volume?.attenuationDistance === 4 &&
      importedExtensions.KHR_materials_dispersion?.dispersion === 0.15 &&
      importedExtensions.KHR_materials_emissive_strength?.emissiveStrength ===
        2.5 &&
      importedExtensions.KHR_materials_ior?.ior === 1.45 &&
      importedExtensions.KHR_materials_iridescence?.iridescenceFactor === 0.7 &&
      importedExtensions.KHR_materials_sheen?.sheenRoughnessFactor === 0.45 &&
      importedExtensions.KHR_materials_specular?.specularFactor === 0.85,
    "glTF import dropped one or more KHR material extensions (B2)",
  );
  assert(
    importedExtensions.KHR_materials_specular?.specularColorFactor?.[0] === 1.2,
    "glTF import clamped specularColorFactor HDR value",
  );
  assert(
    allExtensionsExpanded.warnings.length === 0,
    "Valid all-extension material emitted a warning",
  );

  const missingDependencyJson: GltfJson = {
    asset: { version: "2.0" },
    materials: [
      {
        name: "Volume without Transmission",
        pbrMetallicRoughness: { baseColorFactor: [1, 1, 1, 1] },
        extensions: {
          KHR_materials_volume: { thicknessFactor: 0.4 },
        },
      },
    ],
  };
  const missingDependencyExpanded = await expandGltfAssets({
    json: missingDependencyJson,
    modelBytes: new Uint8Array(),
    sourceFormat: "glb",
    modelAssetId: "model-missing-dependency",
    modelSourceHash: "e".repeat(64),
    materialSlots: [
      {
        slot: "material-0",
        name: "Volume without Transmission",
        sourceMaterialIndex: 0,
      },
    ],
    materialFolderId: "folder-missing-dependency-materials",
    textureFolderId: "folder-missing-dependency-textures",
    hashBytes: fixtureHash,
  });
  assert(
    missingDependencyExpanded.materialAssets[0].properties.extensions
      .KHR_materials_volume === undefined,
    "Volume without Transmission was not dropped on glTF import",
  );
  assert(
    missingDependencyExpanded.warnings.some(
      (warning) =>
        warning.code === "gltf-material-extension-dependency-unmet",
    ),
    "Volume without Transmission did not emit a dependency warning",
  );
}

/**
 * A WebP picture is not a core glTF image, so a texture names it inside
 * EXT_texture_webp and has no `source` of its own (or a PNG/JPEG fallback
 * there). Reading only `source` imported the picture but bound no Material to
 * it: the model drew in its bare factors, a white metal for an ORM picture.
 */
async function assertExtensionImagesReachTheirMaterials(): Promise<void> {
  const webp = webpFixture();
  const png = pngFixture();
  const binary = new Uint8Array(webp.byteLength + png.byteLength);
  binary.set(webp, 0);
  binary.set(png, webp.byteLength);
  const json: GltfJson = {
    asset: { version: "2.0" },
    extensionsUsed: ["EXT_texture_webp"],
    extensionsRequired: ["EXT_texture_webp"],
    buffers: [{ byteLength: binary.byteLength }],
    bufferViews: [
      { buffer: 0, byteOffset: 0, byteLength: webp.byteLength },
      { buffer: 0, byteOffset: webp.byteLength, byteLength: png.byteLength },
    ],
    images: [
      { name: "shelf-orm", mimeType: "image/webp", bufferView: 0 },
      { name: "fallback", mimeType: "image/png", bufferView: 1 },
    ],
    textures: [
      // WebP only: the picture is named by the extension alone.
      { name: "orm", extensions: { EXT_texture_webp: { source: 0 } } },
      // A PNG fallback in `source` keeps being what is imported.
      { name: "with fallback", source: 1, extensions: { EXT_texture_webp: { source: 0 } } },
    ],
    materials: [
      {
        name: "Baked",
        pbrMetallicRoughness: {
          metallicFactor: 1,
          roughnessFactor: 1,
          baseColorTexture: { index: 1 },
          metallicRoughnessTexture: { index: 0 },
        },
        occlusionTexture: { index: 0 },
      },
    ],
  };
  const expanded = await expandGltfAssets({
    json,
    modelBytes: glbBinaryFixture(binary),
    sourceFormat: "glb",
    modelAssetId: "model-baked-sourcehash",
    modelSourceHash: "b".repeat(64),
    materialSlots: [{ slot: "material-0", name: "Baked", sourceMaterialIndex: 0 }],
    materialFolderId: "folder-baked-materials",
    textureFolderId: "folder-baked-textures",
    hashBytes: fixtureHash,
  });
  assert(
    !expanded.warnings.some((warning) => warning.code === "gltf-texture-source-missing"),
    `A WebP-only texture was reported without a picture: ${JSON.stringify(expanded.warnings)}`,
  );
  const material = expanded.materialAssets[0];
  const orm = material?.properties.pbrMetallicRoughness.metallicRoughnessTexture?.textureAssetId;
  const ormAsset = expanded.textureAssets.find((texture) => texture.id === orm);
  assert(ormAsset?.importMetadata?.sourceFormat === "webp", "The metallic-roughness texture lost its WebP picture");
  assert(material?.properties.occlusionTexture?.textureAssetId === orm, "The occlusion texture lost its WebP picture");
  const base = expanded.textureAssets.find(
    (texture) => texture.id === material?.properties.pbrMetallicRoughness.baseColorTexture?.textureAssetId,
  );
  assert(base?.importMetadata?.sourceFormat === "png", "A texture with a PNG fallback must keep importing the PNG");
}

/**
 * The 30 bytes of a 1 x 1 extended WebP header (VP8X) with its alpha flag set:
 * enough to be read as one. The flag also keeps its fixtureHash apart from the
 * PNG's (without it both bytes sum to the same value).
 */
function webpFixture(): Uint8Array {
  const bytes = new Uint8Array(30);
  const view = new DataView(bytes.buffer);
  bytes.set([0x52, 0x49, 0x46, 0x46], 0);
  view.setUint32(4, 22, true);
  bytes.set([0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x58], 8);
  view.setUint32(16, 10, true);
  bytes[20] = 0x10;
  return bytes;
}

function pngFixture(): Uint8Array {
  const bytes = new Uint8Array(24);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const view = new DataView(bytes.buffer);
  view.setUint32(16, 1, false);
  view.setUint32(20, 1, false);
  return bytes;
}

function glbBinaryFixture(binary: Uint8Array): Uint8Array {
  const bytes = new Uint8Array(20 + binary.byteLength);
  const view = new DataView(bytes.buffer);
  view.setUint32(0, 0x46546c67, true);
  view.setUint32(4, 2, true);
  view.setUint32(8, bytes.byteLength, true);
  view.setUint32(12, binary.byteLength, true);
  view.setUint32(16, 0x004e4942, true);
  bytes.set(binary, 20);
  return bytes;
}

async function fixtureHash(bytes: Uint8Array): Promise<string> {
  const total = bytes.reduce((sum, byte) => (sum + byte) % 256, 0);
  return total.toString(16).padStart(64, "0");
}

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}
