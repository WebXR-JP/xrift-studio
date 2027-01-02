import {
  addAssetFolder,
  addDefaultMaterialAsset,
  updateMaterialAsset,
  type LightmapAsset,
  type MaterialAsset,
  type ModelAsset,
  type PrefabAsset,
  type ScriptAsset,
  type ShaderAsset,
  type TextureAsset,
} from "./asset-manifest";
import {
  canDuplicateAsset,
  createAssetClipboardItem,
  createDuplicatedAssetName,
  duplicateAssetIntoDocuments,
  getAssetDuplicateDisabledReason,
} from "./asset-duplication";
import { createPrefabDocument } from "./prefab-document";
import { createPrototypeProject } from "./prototype-project";
import { assetManifestCodec } from "./serialization";

export function runAssetDuplicationFixtureAssertions(): void {
  const project = createPrototypeProject("world", "asset-duplication");
  const folder = addAssetFolder(project.assets, {
    id: "folder-materials-custom",
    name: "Custom Materials",
    parentId: null,
  });
  assert(folder.added, "Could not create fixture folder");

  // 1. Naming rules
  assert(
    createDuplicatedAssetName("Wood", ["Wood"]) === "Wood コピー",
    "First copy should append コピー",
  );
  assert(
    createDuplicatedAssetName("Wood", ["Wood", "Wood コピー"]) === "Wood コピー 2",
    "Second copy should append コピー 2",
  );
  assert(
    createDuplicatedAssetName("Wood コピー", ["Wood", "Wood コピー"]) ===
      "Wood コピー 2",
    "Copying an existing copy should increment from the base name",
  );
  assert(
    createDuplicatedAssetName("Wood コピー 2", [
      "Wood",
      "Wood コピー",
      "Wood コピー 2",
    ]) === "Wood コピー 3",
    "Copying a numbered copy should increment to 3",
  );

  // 2. Material duplication: deep clone, strips importedFromModel & thumbnail,
  //    and color edits on the copy do not mutate the original.
  const addedMaterial = addDefaultMaterialAsset(folder.manifest, {
    id: "mat-base",
    name: "Wood",
    folderId: folder.folderId,
    properties: {
      pbrMetallicRoughness: {
        baseColorFactor: [0.8, 0.2, 0.2, 1],
        metallicFactor: 0.1,
        roughnessFactor: 0.5,
      },
    },
  });
  assert(addedMaterial.added, "Could not create base Material");

  const baseMaterial: MaterialAsset = {
    ...(addedMaterial.manifest.assets["mat-base"] as MaterialAsset),
    thumbnail: {
      status: "generated",
      derivedPath: "assets/.thumbnails/mat-base.png",
      sourceHash: "abc",
      rendererVersion: "1",
    },
    importedFromModel: {
      modelAssetId: "model-1",
      sourceMaterialIndex: 0,
      sourceMaterialName: "Wood",
      sourceSlotId: "slot-0",
      sourceHash: "a".repeat(64),
      isUserOverridden: false,
    },
  };
  const assetsWithMaterial = {
    ...addedMaterial.manifest,
    assets: {
      ...addedMaterial.manifest.assets,
      "mat-base": baseMaterial,
    },
  };

  const duplicatedMaterial = duplicateAssetIntoDocuments(
    { assets: assetsWithMaterial, prefabs: project.prefabs },
    baseMaterial,
    { assetId: "mat-copy-1" },
  );
  assert(duplicatedMaterial !== null, "Material duplication failed");
  assert(
    duplicatedMaterial.asset.name === "Wood コピー" &&
      duplicatedMaterial.asset.folderId === folder.folderId,
    "Duplicated Material did not preserve folder or copy name",
  );
  assert(
    duplicatedMaterial.asset.kind === "material" &&
      duplicatedMaterial.asset.importedFromModel === undefined &&
      duplicatedMaterial.asset.thumbnail === undefined,
    "Duplicated Material must clear importedFromModel and thumbnail",
  );

  const recoloredAssets = updateMaterialAsset(
    duplicatedMaterial.assets,
    duplicatedMaterial.assetId,
    {
      pbrMetallicRoughness: {
        baseColorFactor: [0.1, 0.6, 0.9, 1],
      },
    },
  );
  const originalAfterEdit = recoloredAssets.assets["mat-base"] as MaterialAsset;
  const copyAfterEdit = recoloredAssets.assets["mat-copy-1"] as MaterialAsset;
  assert(
    originalAfterEdit.properties.pbrMetallicRoughness.baseColorFactor[0] === 0.8 &&
      copyAfterEdit.properties.pbrMetallicRoughness.baseColorFactor[0] === 0.1,
    "Editing the duplicated Material color must not affect the source Material",
  );

  // 3. Clipboard snapshot stays immutable even if the source is edited later,
  //    and pastes into a different folder.
  const clipboardItem = createAssetClipboardItem(
    { assets: recoloredAssets, prefabs: project.prefabs },
    "mat-copy-1",
  );
  assert(clipboardItem !== null, "Clipboard capture failed for Material");
  const mutatedAfterCopy = updateMaterialAsset(recoloredAssets, "mat-copy-1", {
    pbrMetallicRoughness: {
      baseColorFactor: [0.95, 0.95, 0.1, 1],
    },
  });
  const pastedToRoot = duplicateAssetIntoDocuments(
    { assets: mutatedAfterCopy, prefabs: project.prefabs },
    clipboardItem.asset,
    { folderId: null, assetId: "mat-pasted" },
  );
  assert(pastedToRoot !== null, "Pasting Material to Assets root failed");
  const pastedMaterial = pastedToRoot.asset as MaterialAsset;
  assert(
    pastedMaterial.folderId === null &&
      pastedMaterial.properties.pbrMetallicRoughness.baseColorFactor[0] === 0.1,
    "Pasted Material should keep the copied snapshot color and target folder",
  );

  // 4. Prefab duplication clones both Asset entry and PrefabDocument.
  const rootEntityId = project.scene.rootEntityIds[0];
  assert(Boolean(rootEntityId), "Prototype scene must have a root Entity");
  const createdPrefab = createPrefabDocument(project.scene, pastedToRoot.assets, {
    prefabId: "prefab-origin",
    name: "Tree Prefab",
    sourceRootEntityIds: [rootEntityId!],
  });
  assert(createdPrefab !== null, "Could not create fixture Prefab");
  const prefabAsset: PrefabAsset = {
    id: "asset-prefab-origin",
    name: "Tree Prefab",
    kind: "template",
    status: "ready",
    templateType: "prefab",
    templatePath: "prefabs/prefab-origin.prefab.json",
    prefabPath: "prefabs/prefab-origin.prefab.json",
    source: { kind: "project", relativePath: "prefabs/prefab-origin.prefab.json" },
    folderId: null,
    order: 0,
  };
  const withPrefabDocs = {
    assets: {
      ...pastedToRoot.assets,
      assets: { ...pastedToRoot.assets.assets, [prefabAsset.id]: prefabAsset },
    },
    prefabs: {
      ...project.prefabs,
      "prefab-origin": createdPrefab.document,
    },
  };
  const duplicatedPrefab = duplicateAssetIntoDocuments(
    withPrefabDocs,
    prefabAsset,
    { assetId: "asset-prefab-copy", prefabId: "prefab-copy" },
  );
  assert(
    duplicatedPrefab !== null &&
      duplicatedPrefab.prefabId === "prefab-copy" &&
      duplicatedPrefab.prefabs["prefab-copy"]?.name === "Tree Prefab コピー" &&
      duplicatedPrefab.asset.kind === "template" &&
      duplicatedPrefab.asset.source.kind === "project" &&
      duplicatedPrefab.asset.source.relativePath ===
        "prefabs/prefab-copy.prefab.json",
    "Prefab duplication did not clone PrefabDocument and Asset paths",
  );

  // 5. Texture / Model / Script / Shader duplication
  const textureAsset: TextureAsset = {
    id: "tex-1",
    name: "Bark",
    kind: "texture",
    status: "ready",
    source: { kind: "project", relativePath: "assets/imported/bark.png" },
    importSettings: {
      colorSpace: "srgb",
      generateMipmaps: true,
      flipY: true,
      resize: { mode: "original" },
      sampler: {
        wrapS: "repeat",
        wrapT: "repeat",
        magFilter: "linear",
        minFilter: "linear-mipmap-linear",
      },
      compression: { format: "source", quality: 85 },
    },
    importedFromModel: {
      modelAssetId: "model-1",
      sourceImageIndex: 0,
      sourceTextureIndex: 0,
      sourceHash: "tex-hash",
      isUserOverridden: false,
    },
  };
  const dupTex = duplicateAssetIntoDocuments(
    { assets: duplicatedPrefab.assets, prefabs: duplicatedPrefab.prefabs },
    textureAsset,
    { assetId: "tex-copy" },
  );
  assert(
    dupTex !== null &&
      dupTex.asset.kind === "texture" &&
      dupTex.asset.importedFromModel === undefined &&
      dupTex.asset.source.kind === "project" &&
      dupTex.asset.source.relativePath === "assets/imported/bark.png",
    "Texture duplication should strip importedFromModel and retain source path",
  );

  const modelAsset: ModelAsset = {
    id: "model-1",
    name: "Chair",
    kind: "model",
    status: "ready",
    source: { kind: "project", relativePath: "assets/imported/chair.glb" },
    importSettings: {
      scale: 1,
      generateColliders: true,
      optimizeMeshes: false,
      importAnimations: true,
    },
    materialSlots: [{ slot: "slot-0", name: "Seat", sourceMaterialIndex: 0 }],
  };
  const dupModel = duplicateAssetIntoDocuments(
    { assets: dupTex.assets, prefabs: dupTex.prefabs },
    modelAsset,
    { assetId: "model-copy" },
  );
  assert(
    dupModel !== null &&
      dupModel.asset.kind === "model" &&
      dupModel.asset.name === "Chair コピー",
    "Model duplication failed",
  );

  const scriptAsset: ScriptAsset = {
    id: "script-1",
    name: "Rotator",
    kind: "script",
    status: "ready",
    contractVersion: "1.0.0",
    language: "ts",
    source: { kind: "project", relativePath: "scripts/rotator.ts" },
  };
  assert(
    duplicateAssetIntoDocuments(
      { assets: dupModel.assets, prefabs: dupModel.prefabs },
      scriptAsset,
    ) === null,
    "Script duplication without projectRelativePath must be rejected",
  );
  const dupScript = duplicateAssetIntoDocuments(
    { assets: dupModel.assets, prefabs: dupModel.prefabs },
    scriptAsset,
    {
      assetId: "script-copy",
      projectRelativePath: "scripts/rotator-2.ts",
    },
  );
  assert(
    dupScript !== null &&
      dupScript.asset.kind === "script" &&
      dupScript.asset.source.relativePath === "scripts/rotator-2.ts",
    "Script duplication did not bind the copied source file path",
  );

  const shaderAsset: ShaderAsset = {
    id: "shader-1",
    name: "Wave",
    kind: "shader",
    status: "ready",
    contractVersion: "1.0.0",
    language: "glsl",
    stage: "fragment",
    source: { kind: "project", relativePath: "shaders/wave.glsl" },
  };
  const dupShader = duplicateAssetIntoDocuments(
    { assets: dupScript.assets, prefabs: dupScript.prefabs },
    shaderAsset,
    {
      assetId: "shader-copy",
      projectRelativePath: "shaders/wave-2.glsl",
    },
  );
  assert(
    dupShader !== null &&
      dupShader.asset.kind === "shader" &&
      dupShader.asset.source.relativePath === "shaders/wave-2.glsl",
    "Shader duplication did not bind the copied GLSL file path",
  );

  // 6. Non-duplicatable assets (lightmap, primitive)
  const lightmapAsset: LightmapAsset = {
    id: "lightmap-1",
    name: "Baked Lightmap",
    kind: "lightmap",
    status: "ready",
    source: { kind: "project", relativePath: "assets/imported/lightmaps/lm.exr" },
    lightmap: {
      formatVersion: 1,
      size: 512,
      byteLength: 1024,
      dataPath: "assets/imported/lightmaps/lm.uv2",
      dataHash: "hash",
      dataByteLength: 256,
      sceneId: project.scene.sceneId,
      bakedAt: "2027-01-02T00:00:00Z",
      signature: "sig",
      entityIds: [],
      bakedLightComponentIds: [],
      settings: { quality: "draft", softness: 1, samples: 16, bounces: 1 },
      stats: {
        meshCount: 1,
        triangleCount: 2,
        texelCount: 100,
        texelsPerMeter: 10,
        durationMs: 50,
      },
    },
  };
  assert(
    !canDuplicateAsset(lightmapAsset) &&
      getAssetDuplicateDisabledReason(lightmapAsset) !== null,
    "Lightmap assets must not be duplicatable",
  );

  const primitiveAsset = Object.values(project.assets.assets).find(
    (asset) => asset.kind === "primitive",
  );
  if (primitiveAsset) {
    assert(
      !canDuplicateAsset(primitiveAsset),
      "Builtin primitive assets must not be duplicatable",
    );
  }

  // 7. Serialized manifest round-trip
  const parsed = assetManifestCodec.parse(
    assetManifestCodec.serialize(dupShader.assets),
  );
  assert(
    parsed.ok,
    `Duplicated assets must round-trip through AssetManifest serialization: ${parsed.ok ? "" : JSON.stringify(parsed)}`,
  );
}

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}
