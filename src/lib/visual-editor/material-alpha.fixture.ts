import { Mesh, MeshStandardMaterial, NoColorSpace, Texture, TextureLoader } from "three";
import {
  materialAlphaRenderProps,
  materialBlendingConstant,
  materialIsTransparent,
  materialWritesDepth,
  normalizeMaterialProperties,
  MATERIAL_BLEND_MODES,
} from "./asset-manifest";
import {
  SCENE_DOCUMENT_SCHEMA_VERSION,
  createTransformComponent,
  updateMeshVisibilitySettings,
  type MeshComponent,
  type SceneDocument,
} from "./scene-document";
import {
  XRIFT_STUDIO_RUNTIME_FORMAT,
  XRIFT_STUDIO_RUNTIME_SCHEMA_VERSION,
  type XriftRuntimeManifest,
} from "../../../packages/xrift-studio-runtime/src/schema";
import {
  XriftThreeLoader,
  disposeXriftLoadResult,
} from "../../../packages/xrift-studio-runtime/src/three/index";

function assert(condition: boolean, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

function sceneWithMesh(): SceneDocument {
  const mesh: MeshComponent = {
    id: "mesh-component",
    type: "mesh",
    enabled: true,
    geometryAssetId: "builtin-primitive/box",
    materialBindings: [],
    castShadow: true,
    receiveShadow: true,
  };
  return {
    schemaVersion: SCENE_DOCUMENT_SCHEMA_VERSION,
    sceneId: "alpha-fixture-scene",
    name: "fixture",
    rootEntityIds: ["mesh-entity"],
    entities: {
      "mesh-entity": {
        id: "mesh-entity",
        name: "mesh-entity",
        parentId: null,
        children: [],
        enabled: true,
        components: [createTransformComponent("mesh-transform"), mesh],
      },
    },
  } as SceneDocument;
}

function meshOf(scene: SceneDocument): MeshComponent | undefined {
  return scene.entities["mesh-entity"]?.components.find(
    (component): component is MeshComponent => component.type === "mesh",
  );
}

/** Deterministic assertions for the Material alpha and blending contract. */
export async function runMaterialAlphaFixtureAssertions(): Promise<void> {
  // A new Material is opaque and blends normally, so nothing about the defaults
  // pushes a surface into the transparent pass it does not need.
  const base = normalizeMaterialProperties({});
  assert(base.blending === "normal", "A new Material does not blend normally");
  assert(base.depthWrite === "auto", "A new Material overrides depth write");
  assert(
    base.alphaToCoverage === false,
    "A new Material resolves cutouts through MSAA",
  );
  const opaque = materialAlphaRenderProps(base);
  assert(!opaque.transparent, "An opaque Material was sent to the blend pass");
  assert(opaque.depthWrite, "An opaque Material stopped writing depth");
  assert(opaque.alphaTest === 0, "An opaque Material clips fragments");

  // A blend mode other than normal only does anything in the transparent pass.
  // Drawn opaquely, an additive surface simply covers what is behind it, which
  // is the opposite of what the author asked for.
  for (const blending of MATERIAL_BLEND_MODES) {
    const properties = normalizeMaterialProperties({ blending });
    assert(
      properties.blending === blending,
      `Blend mode ${blending} did not survive normalization`,
    );
    assert(
      materialIsTransparent(properties) === (blending !== "normal"),
      `Blend mode ${blending} resolved to the wrong pass`,
    );
  }

  // MASK is the only mode that clips. A cutoff carried into BLEND would punch
  // holes the author never asked for.
  const masked = normalizeMaterialProperties({
    alphaMode: "MASK",
    alphaCutoff: 0.3,
  });
  assert(
    materialAlphaRenderProps(masked).alphaTest === 0.3,
    "A MASK Material did not clip at its cutoff",
  );
  const blended = normalizeMaterialProperties({
    alphaMode: "BLEND",
    alphaCutoff: 0.3,
  });
  assert(
    materialAlphaRenderProps(blended).alphaTest === 0,
    "A BLEND Material clipped at the MASK cutoff",
  );

  // Depth write: auto follows the alpha mode, and an explicit choice wins over
  // it — which is the whole reason the override exists.
  assert(
    materialWritesDepth({ alphaMode: "OPAQUE", depthWrite: "auto" }),
    "An opaque Material stopped writing depth on auto",
  );
  assert(
    !materialWritesDepth({ alphaMode: "BLEND", depthWrite: "auto" }),
    "A blended Material wrote depth on auto",
  );
  assert(
    materialWritesDepth({ alphaMode: "BLEND", depthWrite: "on" }),
    "An explicit depth write was ignored on a blended Material",
  );
  assert(
    !materialWritesDepth({ alphaMode: "OPAQUE", depthWrite: "off" }),
    "An explicit depth write was ignored on an opaque Material",
  );

  // The constant names are what both the editor lookup and the emitted world
  // are keyed on, so a rename here silently breaks one of them.
  assert(
    materialBlendingConstant("normal") === "NormalBlending" &&
      materialBlendingConstant("additive") === "AdditiveBlending" &&
      materialBlendingConstant("multiply") === "MultiplyBlending" &&
      materialBlendingConstant("subtractive") === "SubtractiveBlending",
    "A blend mode resolved to a three.js constant that does not exist",
  );

  // Draw order lives on the Mesh, not the Material: three carries it per
  // object, so two Entities sharing one Material can still need opposite order.
  // Zero is the renderer's own sorting, so it is stored as absent rather than
  // as a key that means nothing.
  const meshScene = sceneWithMesh();
  const ordered = updateMeshVisibilitySettings(
    meshScene,
    "mesh-entity",
    { renderOrder: 12 },
  );
  assert(
    meshOf(ordered)?.renderOrder === 12,
    "An authored draw order did not reach the Mesh",
  );
  const cleared = updateMeshVisibilitySettings(ordered, "mesh-entity", {
    renderOrder: null,
  });
  assert(
    meshOf(cleared)?.renderOrder === undefined,
    "Clearing the draw order left a value behind",
  );
  const zeroed = updateMeshVisibilitySettings(ordered, "mesh-entity", {
    renderOrder: 0,
  });
  assert(
    meshOf(zeroed)?.renderOrder === undefined,
    "Zero was stored as a draw order instead of meaning automatic",
  );
  const rejected = updateMeshVisibilitySettings(ordered, "mesh-entity", {
    renderOrder: 5000,
  });
  assert(
    meshOf(rejected)?.renderOrder === 12,
    "A draw order beyond the limit was accepted",
  );
  const fractional = updateMeshVisibilitySettings(ordered, "mesh-entity", {
    renderOrder: 1.5,
  });
  assert(
    meshOf(fractional)?.renderOrder === 12,
    "A fractional draw order was accepted",
  );

  // A Material saved before these fields existed still loads, and loads inert.
  const legacy = normalizeMaterialProperties({
    alphaMode: "BLEND",
  });
  assert(
    legacy.blending === "normal" && legacy.depthWrite === "auto",
    "A Material without the new fields did not fall back to inert values",
  );

  // Classic runtime (used by browser upload) must bind opacityTexture as
  // alphaMap and preserve the selected opacityChannel even after the authored
  // surface clone for primitives.
  const manifest: XriftRuntimeManifest = {
    format: XRIFT_STUDIO_RUNTIME_FORMAT,
    schemaVersion: XRIFT_STUDIO_RUNTIME_SCHEMA_VERSION,
    generator: "xrift-studio",
    compilerVersion: "0.1.0",
    projectId: "alpha-runtime-fixture",
    projectKind: "item",
    entryScene: "main",
    scenes: {
      main: {
        id: "main",
        name: "Main",
        rootEntityIds: ["cyl-mask", "cyl-blend"],
        entities: {
          "cyl-mask": {
            id: "cyl-mask",
            name: "Mask Cylinder",
            parentId: null,
            children: [],
            enabled: true,
            transform: { position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
            components: [
              {
                id: "mesh-mask",
                type: "mesh",
                enabled: true,
                geometry: { kind: "primitive", primitive: "cylinder" },
                materialBindings: [{ slot: "default", materialAssetId: "mat-mask" }],
                castShadow: true,
                receiveShadow: true,
              },
            ],
          },
          "cyl-blend": {
            id: "cyl-blend",
            name: "Blend Cylinder",
            parentId: null,
            children: [],
            enabled: true,
            transform: { position: [2, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
            components: [
              {
                id: "mesh-blend",
                type: "mesh",
                enabled: true,
                geometry: { kind: "primitive", primitive: "cylinder" },
                materialBindings: [{ slot: "default", materialAssetId: "mat-blend" }],
                castShadow: true,
                receiveShadow: true,
              },
            ],
          },
        },
      },
    },
    assets: {
      "tex-opacity": {
        id: "tex-opacity",
        kind: "texture",
        name: "swirl",
        url: "./assets/swirl.png",
        colorSpace: "linear",
        flipY: true,
        sampler: { wrapS: "repeat", wrapT: "repeat" },
      },
      "mat-mask": {
        id: "mat-mask",
        kind: "material",
        name: "Mask Green",
        properties: normalizeMaterialProperties({
          color: "#4d9e8a",
          alphaMode: "MASK",
          alphaCutoff: 0.5,
          opacityTexture: { textureAssetId: "tex-opacity", texCoord: 0 },
          opacityChannel: "r",
          doubleSided: true,
        }) as unknown as Record<string, unknown>,
      },
      "mat-blend": {
        id: "mat-blend",
        kind: "material",
        name: "Blend Green",
        properties: normalizeMaterialProperties({
          color: "#4d9e8a",
          alphaMode: "BLEND",
          opacityTexture: { textureAssetId: "tex-opacity", texCoord: 0 },
          opacityChannel: "a",
          doubleSided: true,
        }) as unknown as Record<string, unknown>,
      },
    },
  };
  const originalLoadAsync = TextureLoader.prototype.loadAsync;
  TextureLoader.prototype.loadAsync = async () => new Texture();
  const loaded = await new XriftThreeLoader({ assetBaseUrl: "https://fixture.invalid/" })
    .parse(manifest)
    .finally(() => {
      TextureLoader.prototype.loadAsync = originalLoadAsync;
    });
  try {
    const meshes: Mesh[] = [];
    loaded.root.traverse((object) => {
      if (object instanceof Mesh) meshes.push(object);
    });
    assert(meshes.length === 2, "Expected both cylinder meshes in loaded runtime scene");
    const maskMat = meshes[0]!.material as MeshStandardMaterial;
    const blendMat = meshes[1]!.material as MeshStandardMaterial;
    assert(
      maskMat instanceof MeshStandardMaterial &&
        maskMat.alphaMap !== null &&
        maskMat.alphaMap.colorSpace === NoColorSpace &&
        maskMat.alphaTest === 0.5 &&
        !maskMat.transparent &&
        maskMat.depthWrite === true,
      "Runtime MASK material must bind opacityTexture as linear alphaMap with alphaTest",
    );
    const maskShader = { fragmentShader: "#include <alphamap_fragment>" };
    maskMat.onBeforeCompile(maskShader as never, {} as never);
    assert(
      maskShader.fragmentShader.includes("texture2D( alphaMap, vAlphaMapUv ).r"),
      "Runtime MASK material must preserve opacityChannel after primitive surface clone",
    );
    assert(
      blendMat instanceof MeshStandardMaterial &&
        blendMat.alphaMap !== null &&
        blendMat.alphaMap.colorSpace === NoColorSpace &&
        blendMat.transparent === true &&
        blendMat.depthWrite === false,
      "Runtime BLEND material must bind opacityTexture as linear alphaMap with depthWrite disabled",
    );
    const blendShader = { fragmentShader: "#include <alphamap_fragment>" };
    blendMat.onBeforeCompile(blendShader as never, {} as never);
    assert(
      blendShader.fragmentShader.includes("texture2D( alphaMap, vAlphaMapUv ).a"),
      "Runtime BLEND material must preserve opacityChannel after primitive surface clone",
    );
  } finally {
    disposeXriftLoadResult(loaded);
  }
}
