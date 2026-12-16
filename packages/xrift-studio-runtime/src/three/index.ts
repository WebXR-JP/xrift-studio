import {
  AdditiveBlending,
  AmbientLight,
  AnimationClip,
  BackSide,
  BoxGeometry,
  BufferGeometry,
  ClampToEdgeWrapping,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DirectionalLight,
  DoubleSide,
  EquirectangularReflectionMapping,
  Float32BufferAttribute,
  Group,
  HemisphereLight,
  Light,
  LoadingManager,
  Material,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  MirroredRepeatWrapping,
  MultiplyBlending,
  NoColorSpace,
  NormalBlending,
  Object3D,
  PlaneGeometry,
  PointLight,
  RectAreaLight,
  RepeatWrapping,
  SphereGeometry,
  SpotLight,
  ShaderMaterial,
  SRGBColorSpace,
  SubtractiveBlending,
  Texture,
  TextureLoader,
  WebGLRenderer,
} from "three";
import { createXriftExtrudeGeometry } from "../extrude-geometry.js";
import {
  resolveXriftCylinderGeometryArgs,
  type XriftCylinderGeometryOptions,
} from "../cylinder-geometry.js";
import {
  GLTFLoader,
  type GLTF,
} from "three/examples/jsm/loaders/GLTFLoader.js";
import { DRACOLoader } from "three/examples/jsm/loaders/DRACOLoader.js";
import { OBJLoader } from "three/examples/jsm/loaders/OBJLoader.js";
import { KTX2Loader } from "three/examples/jsm/loaders/KTX2Loader.js";
import { EXRLoader } from "three/examples/jsm/loaders/EXRLoader.js";
import { RGBELoader } from "three/examples/jsm/loaders/RGBELoader.js";
import { clone as cloneSkeleton } from "three/examples/jsm/utils/SkeletonUtils.js";
import { Reflector } from "three/examples/jsm/objects/Reflector.js";
import { VRMLoaderPlugin, type VRM } from "@pixiv/three-vrm";
import * as threeVrm from "@pixiv/three-vrm";
import {
  DEFAULT_TEXT_BACKGROUND,
  XriftTextPanelObject,
  type XriftTextPanelConfig,
} from "../text-panel.js";
import {
  XriftImageQuadObject,
  type XriftImageQuadConfig,
} from "../image-quad.js";

import { stampObjectTimeUniforms } from "../shader-time.js";
import {
  applyClassicShaderMeshState,
  createClassicShaderMaterial,
} from "../classic-shader-runtime.js";
import { XriftClassicShaderDataTextureLoader } from "../classic-shader-data-texture.js";
import {
  resolveClassicShaderVariant,
  type XriftClassicShader,
} from "../classic-shader-contract.js";
import { installMirrorReflectionInterval } from "../mirror-reflection.js";
import { applyOpenBrushMaterialProperties } from "../open-brush/material-properties.js";
import { createMToonMaterial, attachMToonOutlines, removeNativeMToonOutlines, type MToonSurfaceProperties } from "../mtoon-runtime.js";
import { bindVrmSpringBones, prepareVrmSpringBones, type VrmSpringBoneRuntime } from "../vrm-spring-bone.js";
import { registerGltfInstanceAttributes } from "../gltf-instance-attributes.js";
export { updateMToonMaterials } from "../mtoon-runtime.js";
import {
  getKhrInteractivityOnStartAnimationCues,
  type InteractivityAnimationCue,
} from "../interactivity-adapter.js";

import {
  isXriftRuntimeManifest,
  type XriftRuntimeAsset,
  type XriftRuntimeComponent,
  type XriftRuntimeDiagnostic,
  type XriftRuntimeEntity,
  type XriftRuntimeManifest,
} from "../schema.js";

export type XriftLoadResult = {
  root: Group;
  /** Resolved base used for relative runtime asset URLs. */
  assetBaseUrl: URL;
  animations: AnimationClip[];
  animationClipsByEntity: Map<string, AnimationClip[]>;
  interactionAnimationCuesByEntity: Map<string, InteractivityAnimationCue[]>;
  /** VRM spring bones bound to each drawn avatar; advance them after the clips. */
  springBones: VrmSpringBoneRuntime[];
  entities: Map<string, Object3D>;
  /** Spawn-point marker objects keyed by their component id. */
  spawnPoints: Map<string, Object3D>;
  /** Decoded Texture and environment assets keyed by their manifest id. */
  textures: Map<string, Texture>;
  diagnostics: XriftRuntimeDiagnostic[];
  manifest: XriftRuntimeManifest;
};

export type XriftThreeLoaderOptions = {
  assetBaseUrl?: string;
  manager?: LoadingManager;
  renderer?: WebGLRenderer;
  /** The R3F adapter mounts the official Mirror on this scene node. */
  deferMirrorRendering?: boolean;
  ktx2TranscoderPath?: string;
  dracoDecoderPath?: string;
};

const DEFAULT_KTX2_TRANSCODER_PATH =
  "https://cdn.jsdelivr.net/gh/pmndrs/drei-assets@master/basis/";
const DEFAULT_DRACO_DECODER_PATH =
  "https://www.gstatic.com/draco/versioned/decoders/1.5.7/";

/** Builds, once per variant, the Custom Shader Material a named mesh wears. */
type ClassicShaderMaterialFactory = (meshName: string) => ShaderMaterial;

type LoadedModel = {
  root: Object3D;
  animations: AnimationClip[];
  interactionAnimationCues: InteractivityAnimationCue[];
  sourceMaterials: ReadonlyMap<number, Material>;
};

export class XriftThreeLoader {
  readonly assetBaseUrl?: string;
  readonly manager: LoadingManager;
  readonly renderer?: WebGLRenderer;
  private readonly options: XriftThreeLoaderOptions;

  constructor(options: XriftThreeLoaderOptions = {}) {
    this.options = options;
    this.assetBaseUrl = options.assetBaseUrl;
    this.manager = options.manager ?? new LoadingManager();
    this.renderer = options.renderer;
  }

  async load(input: string | URL | XriftRuntimeManifest): Promise<XriftLoadResult> {
    if (typeof input !== "string" && !(input instanceof URL)) {
      return this.parse(input);
    }
    const manifestUrl = resolveUrl(String(input));
    const response = await fetch(manifestUrl);
    if (!response.ok) {
      throw new Error(
        `xrift-studio runtime manifest could not be loaded (${response.status})`,
      );
    }
    const manifest: unknown = await response.json();
    return this.parse(manifest, manifestUrl);
  }

  async parse(
    input: unknown,
    manifestUrl?: string | URL,
  ): Promise<XriftLoadResult> {
    if (!isXriftRuntimeManifest(input)) {
      throw new Error("Unsupported xrift-studio runtime manifest");
    }
    const manifest = input;
    const entryScene = manifest.scenes[manifest.entryScene];
    if (!entryScene) throw new Error("Runtime entry scene is missing");
    const diagnostics: XriftRuntimeDiagnostic[] = [];
    const assetBase = this.resolveAssetBase(manifestUrl);
    const ktx2TranscoderPath = this.resolveDecoderPath(
      "ktx2",
      manifest,
      assetBase,
    );
    const dracoDecoderPath = this.resolveDecoderPath(
      "draco",
      manifest,
      assetBase,
    );
    // The world serves its own copy of the Text font. Without an explicit
    // directory the catalog falls back to Studio's, which does not exist in a
    // published world, so the copied file is missed and troika drops to its
    // per-script fallback CDN — unreachable from a published world.
    const textFontDirectoryUrl = manifest.textFontDirectoryUrl
      ? new URL(manifest.textFontDirectoryUrl, assetBase).toString()
      : undefined;
    // An imported font is a file the world carries, so it resolves against the
    // same base as every other Asset rather than through the catalog.
    const fontUrlsByAssetId = new Map(
      Object.values(manifest.assets).flatMap((asset) =>
        asset.kind === "font"
          ? [[asset.id, new URL(asset.url, assetBase).toString()] as const]
          : [],
      ),
    );
    const assets = Object.values(manifest.assets);
    const modelAssets = assets.filter(
      (asset): asset is Extract<XriftRuntimeAsset, { kind: "model" }> =>
        asset.kind === "model",
    );
    const textureAssets = assets.filter(
      (
        asset,
      ): asset is Extract<XriftRuntimeAsset, { kind: "texture" | "skybox" }> =>
        asset.kind === "texture" || asset.kind === "skybox",
    );
    const shaderDataAssetIds = classicShaderDataTextureAssetIds(manifest);
    const shaderDataAssets = textureAssets.filter(
      (asset) =>
        asset.kind === "skybox" &&
        asset.sourceFormat === "exr" &&
        shaderDataAssetIds.has(asset.id),
    );
    const [modelEntries, textureEntries, shaderDataEntries] = await Promise.all([
      Promise.all(
        modelAssets.map(async (asset) => [
          asset.id,
          await this.loadModel(asset, assetBase, dracoDecoderPath),
        ] as const),
      ),
      Promise.all(
        textureAssets.map(async (asset) => [
          asset.id,
          await this.loadTexture(asset, assetBase, ktx2TranscoderPath),
        ] as const),
      ),
      Promise.all(
        shaderDataAssets.map(async (asset) => [
          asset.id,
          await new XriftClassicShaderDataTextureLoader(this.manager).loadAsync(
            new URL(asset.url, assetBase).toString(),
          ),
        ] as const),
      ),
    ]);
    const models = new Map(modelEntries);
    const textures = new Map(textureEntries);
    const { materials, classicShaders } = this.createMaterials(
      manifest,
      textures,
      // An EXR read as shader data keeps the precision its file stores, which
      // the environment copy of the same Asset does not.
      new Map<string, Texture>([...textureEntries, ...shaderDataEntries]),
      diagnostics,
    );
    const entities = new Map<string, Object3D>();
    const animations: AnimationClip[] = [];
    const animationClipsByEntity = new Map<string, AnimationClip[]>();
    const interactionAnimationCuesByEntity = new Map<string, InteractivityAnimationCue[]>();
    const springBones: VrmSpringBoneRuntime[] = [];
    const spawnPoints = new Map<string, Object3D>();

    for (const entity of Object.values(entryScene.entities)) {
      const group = new Group();
      group.name = entity.name;
      group.visible = entity.enabled;
      group.userData.xriftStudioEntityId = entity.id;
      group.position.fromArray(entity.transform.position);
      group.rotation.fromArray([...entity.transform.rotation, "XYZ"]);
      group.scale.fromArray(entity.transform.scale);
      entities.set(entity.id, group);
    }
    for (const entity of Object.values(entryScene.entities)) {
      const group = entities.get(entity.id);
      if (!group) continue;
      const parent = entity.parentId ? entities.get(entity.parentId) : undefined;
      (parent ?? null)?.add(group);
    }

    const root = new Group();
    root.name = entryScene.name;
    root.userData.xriftStudioSceneId = entryScene.id;
    for (const rootId of entryScene.rootEntityIds) {
      const entity = entities.get(rootId);
      if (entity) root.add(entity);
    }
    for (const entity of Object.values(entryScene.entities)) {
      const group = entities.get(entity.id);
      if (!group) continue;
      for (const component of entity.components) {
        // A Mesh Renderer that is switched off is still built while the
        // Entity's Mesh Collider reads its shape. It stays out of the drawing.
        const collisionOnly =
          !component.enabled &&
          component.type === "mesh" &&
          component.collisionOnly === true;
        if (!component.enabled && !collisionOnly) continue;
        const object = this.createComponentObject({
          component,
          entity,
          manifest,
          textFontDirectoryUrl,
          fontUrlsByAssetId,
          models,
          materials,
          classicShaders,
          textures,
          animations,
          animationClipsByEntity,
          interactionAnimationCuesByEntity,
          springBones,
          diagnostics,
        });
        if (object) {
          if (collisionOnly) {
            object.visible = false;
            object.userData.xriftCollisionOnlyMesh = true;
          }
          group.add(object);
          if (
            component.type === "spawn-point" ||
            isRuntimeSpawnPointComponent(component)
          ) {
            spawnPoints.set(component.id, object);
          }
        }
      }
      const billboardWrapper = group.children.find(
        (child) => child.userData.xriftRuntimeBillboardY === true,
      );
      if (billboardWrapper) {
        for (const child of [...group.children]) {
          if (child === billboardWrapper) continue;
          billboardWrapper.add(child);
        }
      }
    }
    attachMToonOutlines(root);
    return {
      root,
      assetBaseUrl: assetBase,
      animations,
      animationClipsByEntity,
      interactionAnimationCuesByEntity,
      springBones,
      entities,
      spawnPoints,
      textures,
      diagnostics,
      manifest,
    };
  }

  private resolveAssetBase(manifestUrl?: string | URL): URL {
    if (this.assetBaseUrl) return new URL(this.assetBaseUrl, browserBaseUrl());
    if (manifestUrl) return new URL(".", resolveUrl(String(manifestUrl)));
    return browserBaseUrl();
  }

  /**
   * Decoder directory for one compressed format.
   *
   * Caller options win, then the directory the manifest says the world ships
   * itself, and only then the public default. A published world cannot reach a
   * CDN, so a manifest that names its own files must never be overridden by
   * the default.
   */
  private resolveDecoderPath(
    kind: "ktx2" | "draco",
    manifest: XriftRuntimeManifest,
    assetBase: URL,
  ): string {
    const option =
      kind === "ktx2"
        ? this.options.ktx2TranscoderPath
        : this.options.dracoDecoderPath;
    if (option) return option;
    const declared =
      kind === "ktx2"
        ? manifest.decoders?.ktx2TranscoderPath
        : manifest.decoders?.dracoDecoderPath;
    if (declared) return new URL(declared, assetBase).toString();
    return kind === "ktx2"
      ? DEFAULT_KTX2_TRANSCODER_PATH
      : DEFAULT_DRACO_DECODER_PATH;
  }

  private async loadModel(
    asset: Extract<XriftRuntimeAsset, { kind: "model" }>,
    assetBase: URL,
    dracoDecoderPath: string,
  ): Promise<LoadedModel> {
    const url = new URL(asset.url, assetBase).toString();
    if (asset.sourceFormat === "obj") {
      const root = await new OBJLoader(this.manager).loadAsync(url);
      root.scale.multiplyScalar(asset.scale);
      return {
        root,
        animations: [],
        interactionAnimationCues: [],
        sourceMaterials: new Map(),
      };
    }
    // Custom per-instance attributes reach shaders as they do in the Editor.
    const loader = registerGltfInstanceAttributes(new GLTFLoader(this.manager));
    const isVrm = asset.sourceFormat === "vrm" || /\.vrm(?:[?#]|$)/i.test(asset.url);
    if (isVrm) {
      loader.register(parser => {
        const plugin = new VRMLoaderPlugin(parser);
        plugin.mtoonMaterialPlugin.v0CompatShade = Boolean(parser.json.extensions?.VRM);
        return plugin;
      });
    }
    const dracoLoader = new DRACOLoader(this.manager).setDecoderPath(
      dracoDecoderPath,
    );
    loader.setDRACOLoader(dracoLoader);
    if (asset.openBrush?.renderer === "three-icosa") {
      const { createOpenBrushMaterialExtension } = await import(
        "../open-brush/material-extension.js"
      );
      loader.register(
        (parser) =>
          createOpenBrushMaterialExtension(
            parser,
            asset.openBrush!.brushBaseUrl,
          ),
      );
    }
    let gltf: GLTF;
    try {
      gltf = await loader.loadAsync(url);
    } finally {
      dracoLoader.dispose();
    }
    const vrm = gltf.userData.vrm as VRM | undefined;
    if (vrm) {
      // three-vrm's declaration reexports this directory without an extension;
      // its runtime export works, while NodeNext does not resolve that type.
      const vrmUtils = (threeVrm as unknown as { VRMUtils: { rotateVRM0(value: VRM): void } }).VRMUtils;
      vrmUtils.rotateVRM0(vrm);
      vrm.materials?.forEach((material: Material) => (material as Material & { update?: (delta: number) => void }).update?.(0));
    }
    if (isVrm) {
      removeNativeMToonOutlines(gltf.scene);
      prepareVrmSpringBones(gltf.scene, gltf.userData.vrmSpringBoneManager);
    }
    tagSourceMaterialIndices(gltf);
    // Open Brush brushes arrive from three-icosa with their GLSL already
    // compiled, so nothing has recorded their `u_time` uniform yet. Stamping
    // the loaded tree here covers the Materials that later get cloned per slot,
    // because a three.js Material clone carries userData with it.
    stampObjectTimeUniforms(gltf.scene);
    gltf.scene.scale.multiplyScalar(asset.scale);
    return {
      root: gltf.scene,
      animations: gltf.animations,
      interactionAnimationCues:
        getKhrInteractivityOnStartAnimationCues(
          (
            gltf.parser as unknown as {
              json?: RuntimeGltfDocument;
            }
          ).json?.extensions?.KHR_interactivity,
        ),
      sourceMaterials: collectSourceMaterials(gltf.scene),
    };
  }

  private async loadTexture(
    asset: Extract<XriftRuntimeAsset, { kind: "texture" | "skybox" }>,
    assetBase: URL,
    ktx2TranscoderPath: string,
  ): Promise<Texture> {
    const url = new URL(asset.url, assetBase).toString();
    const texture =
      asset.kind === "texture" && asset.sourceFormat === "ktx2"
        ? await this.loadKtx2Texture(url, ktx2TranscoderPath)
        : asset.kind === "skybox" && asset.sourceFormat === "hdr"
          ? await new RGBELoader(this.manager).loadAsync(url)
          : asset.kind === "skybox" && asset.sourceFormat === "exr"
            ? await new EXRLoader(this.manager).loadAsync(url)
            : await new TextureLoader(this.manager).loadAsync(url);
    texture.flipY = asset.flipY;
    if (asset.kind === "texture") {
      if (asset.colorSpace === "srgb") texture.colorSpace = SRGBColorSpace;
      texture.wrapS = runtimeTextureWrapping(asset.sampler.wrapS);
      texture.wrapT = runtimeTextureWrapping(asset.sampler.wrapT);
    } else {
      texture.mapping = EquirectangularReflectionMapping;
    }
    return texture;
  }

  private async loadKtx2Texture(
    url: string,
    ktx2TranscoderPath: string,
  ): Promise<Texture> {
    if (!this.renderer) {
      throw new Error(
        "KTX2 texture loading requires XriftThreeLoaderOptions.renderer",
      );
    }
    const loader = new KTX2Loader(this.manager)
      .setTranscoderPath(ktx2TranscoderPath)
      .detectSupport(this.renderer);
    try {
      return await loader.loadAsync(url);
    } finally {
      loader.dispose();
    }
  }

  private createMaterials(
    manifest: XriftRuntimeManifest,
    textures: ReadonlyMap<string, Texture>,
    shaderTextures: ReadonlyMap<string, Texture>,
    diagnostics: XriftRuntimeDiagnostic[],
  ): {
    materials: Map<string, Material>;
    classicShaders: Map<string, ClassicShaderMaterialFactory>;
  } {
    const materials = new Map<string, Material>();
    const classicShaders = new Map<string, ClassicShaderMaterialFactory>();
    for (const asset of Object.values(manifest.assets)) {
      if (asset.kind !== "material") continue;
      if (asset.shader?.kind === "classic-r3f") {
        const factory = createRuntimeClassicShaderFactory(
          asset.shader,
          shaderTextures,
          diagnostics,
          asset.id,
          asset.name,
        );
        classicShaders.set(asset.id, factory);
        // A mesh without a name of its own, a primitive for one, wears the
        // fallback variant.
        materials.set(asset.id, factory(""));
        continue;
      }
      const properties = asset.properties;
      if (asRecord(asRecord(properties.extensions)?.VRMC_materials_mtoon) && asset.shader?.kind !== "openbrush") {
        const material = createRuntimeMToonMaterial(properties, textures, diagnostics, asset.id);
        material.name = asset.name;
        materials.set(asset.id, material);
        continue;
      }
      const pbr = asRecord(properties.pbrMetallicRoughness);
      const baseColor = asNumberArray(pbr?.baseColorFactor, 4) ?? [1, 1, 1, 1];
      const [red = 1, green = 1, blue = 1, alpha = 1] = baseColor;
      const alphaMode =
        properties.alphaMode === "MASK" || properties.alphaMode === "BLEND"
          ? properties.alphaMode
          : "OPAQUE";
      const blendMode =
        properties.blending === "additive" ||
        properties.blending === "multiply" ||
        properties.blending === "subtractive"
          ? properties.blending
          : "normal";
      const blending =
        blendMode === "additive"
          ? AdditiveBlending
          : blendMode === "multiply"
            ? MultiplyBlending
            : blendMode === "subtractive"
              ? SubtractiveBlending
              : NormalBlending;
      const transparent = alphaMode === "BLEND" || blendMode !== "normal";
      const depthWrite =
        properties.depthWrite === "on"
          ? true
          : properties.depthWrite === "off"
            ? false
            : !transparent;
      const extensions = asRecord(properties.extensions);
      const isUnlit = extensions?.KHR_materials_unlit !== undefined;
      const usesPhysical =
        !isUnlit &&
        extensions !== undefined &&
        [
          "KHR_materials_anisotropy",
          "KHR_materials_clearcoat",
          "KHR_materials_dispersion",
          "KHR_materials_ior",
          "KHR_materials_iridescence",
          "KHR_materials_sheen",
          "KHR_materials_specular",
          "KHR_materials_transmission",
          "KHR_materials_volume",
        ].some((name) => extensions[name] !== undefined);
      const commonParameters = {
        vertexColors: properties.vertexColors === true,
        color: new Color(red, green, blue),
        opacity: alphaMode === "OPAQUE" && blendMode === "normal" ? 1 : alpha,
        transparent,
        depthWrite,
        blending,
        alphaTest:
          alphaMode === "MASK" && typeof properties.alphaCutoff === "number"
            ? properties.alphaCutoff
            : 0,
        alphaToCoverage: properties.alphaToCoverage === true,
        ...(properties.doubleSided === true ? { side: DoubleSide } : {}),
      };
      const material = isUnlit
        ? new MeshBasicMaterial(commonParameters)
        : usesPhysical
          ? new MeshPhysicalMaterial({
              ...commonParameters,
              metalness: typeof pbr?.metallicFactor === "number" ? pbr.metallicFactor : 0,
              roughness: typeof pbr?.roughnessFactor === "number" ? pbr.roughnessFactor : 1,
            })
          : new MeshStandardMaterial({
              ...commonParameters,
              metalness: typeof pbr?.metallicFactor === "number" ? pbr.metallicFactor : 0,
              roughness: typeof pbr?.roughnessFactor === "number" ? pbr.roughnessFactor : 1,
            });
      if (properties.vertexColors === true) {
        material.onBeforeRender = function (
          this: Material,
          _renderer,
          _scene,
          _camera,
          geometry,
        ) {
          const enabled = geometry.hasAttribute("color");
          if (this.vertexColors !== enabled) {
            this.vertexColors = enabled;
            this.needsUpdate = true;
          }
        };
      }
      const baseColorTexture = asRecord(pbr?.baseColorTexture);
      const resolveTexture = (
        textureInfo: Record<string, unknown> | undefined,
        colorSpace: "srgb" | "linear" = "linear",
      ): Texture | null => {
        const textureId = textureInfo?.textureAssetId;
        if (typeof textureId !== "string" || !textureInfo) return null;
        const sourceTexture = textures.get(textureId);
        const resolved = sourceTexture
          ? configureMaterialTexture(sourceTexture, textureInfo)
          : null;
        if (resolved) {
          resolved.colorSpace = colorSpace === "srgb" ? SRGBColorSpace : NoColorSpace;
        } else {
          diagnostics.push({
            severity: "warning",
            code: "texture-not-loaded",
            message: `Material texture could not be loaded: ${textureId}`,
            assetId: asset.id,
          });
        }
        return resolved;
      };
      material.map = resolveTexture(baseColorTexture, "srgb");
      const opacityTexture = asRecord(properties.opacityTexture);
      const alphaMap = resolveTexture(opacityTexture, "linear");
      if (alphaMap) {
        material.alphaMap = alphaMap;
        const opacityChannel =
          properties.opacityChannel === "r" ||
          properties.opacityChannel === "g" ||
          properties.opacityChannel === "b" ||
          properties.opacityChannel === "a"
            ? properties.opacityChannel
            : "a";
        if (opacityChannel !== "g") {
          material.onBeforeCompile = (shader) => {
            shader.fragmentShader = shader.fragmentShader.replace(
              "#include <alphamap_fragment>",
              `#ifdef USE_ALPHAMAP\n diffuseColor.a *= texture2D( alphaMap, vAlphaMapUv ).${opacityChannel};\n#endif`,
            );
          };
          material.customProgramCacheKey = () => `xrift-opacity-${opacityChannel}`;
        }
      }
      if (material instanceof MeshBasicMaterial) {
        // Preserve the authored unlit shader model. It does not consume the
        // PBR light, normal or emissive inputs below, like the Editor/JSX path.
        material.name = asset.name;
        materials.set(asset.id, material);
        continue;
      }
      const metallicRoughnessTexture = asRecord(pbr?.metallicRoughnessTexture);
      const resolvedMetallicRoughness = resolveTexture(metallicRoughnessTexture, "linear");
      material.metalnessMap = resolvedMetallicRoughness;
      material.roughnessMap = resolvedMetallicRoughness;
      const normalTexture = asRecord(properties.normalTexture);
      material.normalMap = resolveTexture(normalTexture, "linear");
      if (typeof normalTexture?.scale === "number") {
        material.normalScale.set(normalTexture.scale, normalTexture.scale);
      }
      const occlusionTexture = asRecord(properties.occlusionTexture);
      material.aoMap = resolveTexture(occlusionTexture, "linear");
      if (typeof occlusionTexture?.strength === "number") {
        material.aoMapIntensity = occlusionTexture.strength;
      }
      material.emissiveMap = resolveTexture(asRecord(properties.emissiveTexture), "srgb");
      const emissive = asNumberArray(properties.emissiveFactor, 3);
      if (emissive) {
        const [red = 0, green = 0, blue = 0] = emissive;
        material.emissive = new Color(red, green, blue);
      }
      const emissiveStrength = asRecord(extensions?.KHR_materials_emissive_strength);
      if (typeof emissiveStrength?.emissiveStrength === "number") {
        material.emissiveIntensity = emissiveStrength.emissiveStrength;
      }
      if (material instanceof MeshPhysicalMaterial) {
        const anisotropy = asRecord(extensions?.KHR_materials_anisotropy);
        if (anisotropy) {
          if (typeof anisotropy.anisotropyStrength === "number") {
            material.anisotropy = anisotropy.anisotropyStrength;
          }
          if (typeof anisotropy.anisotropyRotation === "number") {
            material.anisotropyRotation = anisotropy.anisotropyRotation;
          }
          material.anisotropyMap = resolveTexture(asRecord(anisotropy.anisotropyTexture), "linear");
        }
        const clearcoat = asRecord(extensions?.KHR_materials_clearcoat);
        if (clearcoat) {
          if (typeof clearcoat.clearcoatFactor === "number") {
            material.clearcoat = clearcoat.clearcoatFactor;
          }
          if (typeof clearcoat.clearcoatRoughnessFactor === "number") {
            material.clearcoatRoughness = clearcoat.clearcoatRoughnessFactor;
          }
          material.clearcoatMap = resolveTexture(asRecord(clearcoat.clearcoatTexture), "linear");
          material.clearcoatRoughnessMap = resolveTexture(
            asRecord(clearcoat.clearcoatRoughnessTexture),
            "linear",
          );
          const clearcoatNormalTexture = asRecord(clearcoat.clearcoatNormalTexture);
          material.clearcoatNormalMap = resolveTexture(clearcoatNormalTexture, "linear");
          if (typeof clearcoatNormalTexture?.scale === "number") {
            material.clearcoatNormalScale.set(
              clearcoatNormalTexture.scale,
              clearcoatNormalTexture.scale,
            );
          }
        }
        const dispersion = asRecord(extensions?.KHR_materials_dispersion);
        if (dispersion && typeof dispersion.dispersion === "number") {
          material.dispersion = dispersion.dispersion;
        }
        const ior = asRecord(extensions?.KHR_materials_ior);
        if (ior && typeof ior.ior === "number") {
          material.ior = ior.ior === 0 ? 1000 : ior.ior;
        }
        const iridescence = asRecord(extensions?.KHR_materials_iridescence);
        if (iridescence) {
          if (typeof iridescence.iridescenceFactor === "number") {
            material.iridescence = iridescence.iridescenceFactor;
          }
          if (typeof iridescence.iridescenceIor === "number") {
            material.iridescenceIOR = iridescence.iridescenceIor;
          }
          const minThickness =
            typeof iridescence.iridescenceThicknessMinimum === "number"
              ? iridescence.iridescenceThicknessMinimum
              : 100;
          const maxThickness =
            typeof iridescence.iridescenceThicknessMaximum === "number"
              ? iridescence.iridescenceThicknessMaximum
              : 400;
          material.iridescenceThicknessRange = [minThickness, maxThickness];
          material.iridescenceMap = resolveTexture(
            asRecord(iridescence.iridescenceTexture),
            "linear",
          );
          material.iridescenceThicknessMap = resolveTexture(
            asRecord(iridescence.iridescenceThicknessTexture),
            "linear",
          );
        }
        const sheen = asRecord(extensions?.KHR_materials_sheen);
        if (sheen) {
          material.sheen = 1;
          const sheenColor = asNumberArray(sheen.sheenColorFactor, 3);
          if (sheenColor) {
            const [sr = 0, sg = 0, sb = 0] = sheenColor;
            material.sheenColor = new Color(sr, sg, sb);
          }
          if (typeof sheen.sheenRoughnessFactor === "number") {
            material.sheenRoughness = sheen.sheenRoughnessFactor;
          }
          material.sheenColorMap = resolveTexture(asRecord(sheen.sheenColorTexture), "srgb");
          material.sheenRoughnessMap = resolveTexture(
            asRecord(sheen.sheenRoughnessTexture),
            "linear",
          );
        }
        const specular = asRecord(extensions?.KHR_materials_specular);
        if (specular) {
          if (typeof specular.specularFactor === "number") {
            material.specularIntensity = specular.specularFactor;
          }
          const specularColor = asNumberArray(specular.specularColorFactor, 3);
          if (specularColor) {
            const [sr = 1, sg = 1, sb = 1] = specularColor;
            material.specularColor = new Color(sr, sg, sb);
          }
          material.specularIntensityMap = resolveTexture(
            asRecord(specular.specularTexture),
            "linear",
          );
          material.specularColorMap = resolveTexture(
            asRecord(specular.specularColorTexture),
            "srgb",
          );
        }
        const transmission = asRecord(extensions?.KHR_materials_transmission);
        if (transmission) {
          if (typeof transmission.transmissionFactor === "number") {
            material.transmission = transmission.transmissionFactor;
          }
          material.transmissionMap = resolveTexture(
            asRecord(transmission.transmissionTexture),
            "linear",
          );
        }
        const volume = asRecord(extensions?.KHR_materials_volume);
        if (volume) {
          if (typeof volume.thicknessFactor === "number") {
            material.thickness = volume.thicknessFactor;
          }
          const attenuationColor = asNumberArray(volume.attenuationColor, 3);
          if (attenuationColor) {
            const [ar = 1, ag = 1, ab = 1] = attenuationColor;
            material.attenuationColor = new Color(ar, ag, ab);
          }
          if (typeof volume.attenuationDistance === "number") {
            material.attenuationDistance = volume.attenuationDistance;
          }
          material.thicknessMap = resolveTexture(asRecord(volume.thicknessTexture), "linear");
        }
      }
      material.name = asset.name;
      materials.set(asset.id, material);
    }
    return { materials, classicShaders };
  }

  private createComponentObject(input: {
    component: XriftRuntimeComponent;
    entity: XriftRuntimeEntity;
    manifest: XriftRuntimeManifest;
    textFontDirectoryUrl: string | undefined;
    fontUrlsByAssetId: ReadonlyMap<string, string>;
    models: ReadonlyMap<string, LoadedModel>;
    materials: ReadonlyMap<string, Material>;
    classicShaders: ReadonlyMap<string, ClassicShaderMaterialFactory>;
    textures: ReadonlyMap<string, Texture>;
    animations: AnimationClip[];
    animationClipsByEntity: Map<string, AnimationClip[]>;
    interactionAnimationCuesByEntity: Map<string, InteractivityAnimationCue[]>;
    springBones: VrmSpringBoneRuntime[];
    diagnostics: XriftRuntimeDiagnostic[];
  }): Object3D | null {
    const { component } = input;
    if (component.type === "mesh") {
      if (component.geometry.kind === "primitive") {
        const material = component.geometry.primitive === "plane"
          ? runtimeDoubleSidedMToonMaterial(component, input)
          : runtimeAuthoredSurfaceMaterial(component, input);
        const mesh = new Mesh(
          createPrimitiveGeometry(component.geometry.primitive, component.geometry.cylinder),
          material ?? new MeshStandardMaterial({ color: 0xbfc7d5 }),
        );
        applyClassicShaderMeshState(mesh, material);
        mesh.castShadow = component.castShadow;
        mesh.receiveShadow = component.receiveShadow;
        mesh.userData.xriftStudioComponentId = component.id;
        if (component.renderOrder !== undefined) {
          mesh.renderOrder = component.renderOrder;
        }
        if (component.maxDistance !== undefined) {
          mesh.userData.xriftRuntimeMaxDistance = component.maxDistance;
        }
        return mesh;
      }
      if (component.geometry.kind === "extrude") {
        const material = runtimeAuthoredSurfaceMaterial(component, input);
        const mesh = new Mesh(
          createXriftExtrudeGeometry({ points: component.geometry.points, depth: component.geometry.depth }),
          material ?? new MeshStandardMaterial({ color: 0xbfc7d5 }),
        );
        applyClassicShaderMeshState(mesh, material);
        mesh.castShadow = component.castShadow;
        mesh.receiveShadow = component.receiveShadow;
        mesh.userData.xriftStudioComponentId = component.id;
        if (component.renderOrder !== undefined) {
          mesh.renderOrder = component.renderOrder;
        }
        if (component.maxDistance !== undefined) {
          mesh.userData.xriftRuntimeMaxDistance = component.maxDistance;
        }
        return mesh;
      }
      if (component.geometry.kind === "terrain") {
        const material = runtimeDoubleSidedMToonMaterial(component, input);
        const mesh = new Mesh(
          createTerrainGeometry(component.geometry),
          material ?? new MeshStandardMaterial({ color: 0x6b8e4e }),
        );
        applyClassicShaderMeshState(mesh, material);
        mesh.castShadow = component.castShadow;
        mesh.receiveShadow = component.receiveShadow;
        mesh.userData.xriftStudioComponentId = component.id;
        if (component.renderOrder !== undefined) {
          mesh.renderOrder = component.renderOrder;
        }
        if (component.maxDistance !== undefined) {
          mesh.userData.xriftRuntimeMaxDistance = component.maxDistance;
        }
        return mesh;
      }
      const loaded = input.models.get(component.geometry.assetId);
      if (!loaded) {
        input.diagnostics.push({
          severity: "error",
          code: "model-not-loaded",
          message: `Model could not be loaded: ${component.geometry.assetId}`,
          entityId: input.entity.id,
          componentId: component.id,
          assetId: component.geometry.assetId,
        });
        return null;
      }
      const instance = selectRuntimeSourceNode(
        cloneSkeleton(loaded.root),
        component.geometry.sourceNodeIndex,
      );
      applyModelMaterials(
        instance,
        loaded,
        component,
        input.manifest,
        input.materials,
        input.classicShaders,
        input.textures,
      );
      applyModelPose(instance, component);
      // Bound after the authored pose, which becomes the springs' rest.
      const springBones = bindVrmSpringBones(loaded.root, instance);
      if (springBones) input.springBones.push(springBones);
      instance.traverse((object) => {
        if (object instanceof Mesh) {
          object.castShadow = component.castShadow;
          object.receiveShadow = component.receiveShadow;
          if (component.renderOrder !== undefined) {
            object.renderOrder = component.renderOrder;
          }
        }
      });
      input.animations.push(...loaded.animations);
      if (loaded.animations.length > 0) {
        input.animationClipsByEntity.set(input.entity.id, [
          ...(input.animationClipsByEntity.get(input.entity.id) ?? []),
          ...loaded.animations,
        ]);
      }
      if (loaded.interactionAnimationCues.length > 0) {
        input.interactionAnimationCuesByEntity.set(
          input.entity.id,
          loaded.interactionAnimationCues,
        );
      }
      instance.userData.xriftStudioComponentId = component.id;
      if (component.maxDistance !== undefined) {
        instance.userData.xriftRuntimeMaxDistance = component.maxDistance;
      }
      return instance;
    }
    // Wind is consumed by the R3F frame adapter. It is an
    // Entity-scoped behavior component and does not create a standalone
    // Three.js object or diagnostic marker.
    if (component.type === "vegetation-wind") return null;
    if (component.type === "light") return createLight(component, input.textures);
    if (component.type === "text") {
      const background = component.background ?? DEFAULT_TEXT_BACKGROUND;
      const backgroundTexture =
        background.mode === "texture" && background.textureAssetId
          ? input.textures.get(background.textureAssetId) ?? null
          : null;
      if (background.mode === "texture" && !backgroundTexture) {
        input.diagnostics.push({
          severity: "warning",
          code: "text-background-texture-missing",
          message: `Text background texture could not be loaded: ${
            background.textureAssetId ?? "(unset)"
          }`,
          entityId: input.entity.id,
          componentId: component.id,
          ...(background.textureAssetId
            ? { assetId: background.textureAssetId }
            : {}),
        });
      }
      const panel = new XriftTextPanelObject();
      const fontAssetId = component.fontAssetId;
      const fontUrl = fontAssetId
        ? input.fontUrlsByAssetId.get(fontAssetId)
        : undefined;
      if (fontAssetId && !fontUrl) {
        input.diagnostics.push({
          severity: "warning",
          code: "text-font-asset-missing",
          message: `Text font asset could not be resolved: ${fontAssetId}`,
          entityId: input.entity.id,
          componentId: component.id,
          assetId: fontAssetId,
        });
      }
      panel.update(
        runtimeTextPanelConfig(component, input.textFontDirectoryUrl, fontUrl),
        backgroundTexture,
      );
      panel.userData.xriftStudioComponentId = component.id;
      return panel;
    }
    if (component.type === "image") {
      const textureAssetId = component.textureAssetId;
      const texture = textureAssetId
        ? input.textures.get(textureAssetId) ?? null
        : null;
      if (textureAssetId && !texture) {
        input.diagnostics.push({
          severity: "warning",
          code: "image-texture-missing",
          message: `Image texture could not be loaded: ${textureAssetId}`,
          entityId: input.entity.id,
          componentId: component.id,
          assetId: textureAssetId,
        });
      }
      const quad = new XriftImageQuadObject();
      // A picture the world cannot load is drawn as its tinted quad rather
      // than left invisible: the diagnostic above says why, and an empty wall
      // would hide that there was ever a picture there.
      quad.update(runtimeImageQuadConfig(component), texture, false);
      quad.userData.xriftStudioComponentId = component.id;
      return quad;
    }
    if (
      component.type === "xrift-component" &&
      component.schemaId !== "xrift.spawn-point"
    ) {
      if (
        isRuntimeOfficialWrapperComponent(component.schemaId) ||
        isRuntimeOfficialLeafComponent(component.schemaId)
      ) {
        return null;
      }
      if (component.schemaId === "xrift.skybox") {
        return createRuntimeSkyboxComponent(component);
      }
      if (component.schemaId === "xrift.mirror") {
        if (this.options.deferMirrorRendering) {
          const anchor = new Group();
          anchor.userData.xriftStudioComponentId = component.id;
          anchor.userData.xriftMirrorProps = component.properties;
          return anchor;
        }
        return createRuntimeMirrorComponent(component);
      }
      if (component.schemaId === "xrift.billboard-y") {
        return createRuntimeBillboardComponent(component);
      }
    }
    if (isRuntimeSpawnPointComponent(component)) {
      const marker = new Group();
      const properties = component.properties;
      const position = asNumberArray(properties.position, 3) ?? [0, 0, 0];
      const yaw =
        typeof properties.yaw === "number" && Number.isFinite(properties.yaw)
          ? properties.yaw
          : 0;
      marker.name = `spawn-point:${component.id}`;
      marker.position.fromArray(position);
      marker.rotation.y = (yaw * Math.PI) / 180;
      marker.userData.xriftStudioComponentId = component.id;
      marker.userData.xriftStudioComponent = component;
      marker.userData.xriftRuntimeSpawnPoint = true;
      return marker;
    }
    if (
      component.type === "spawn-point" ||
      component.type === "collider" ||
      component.type === "rigid-body"
    ) {
      const marker = new Group();
      marker.name = `${component.type}:${component.id}`;
      marker.userData.xriftStudioComponentId = component.id;
      marker.userData.xriftStudioComponent = component;
      return marker;
    }
    input.diagnostics.push({
      severity: "warning",
      code: "component-three-adapter-missing",
      message: `Three.js adapter is not implemented for ${component.type}`,
      entityId: input.entity.id,
      componentId: component.id,
    });
    return null;
  }
}

const RUNTIME_OFFICIAL_SKYBOX_VERTEX_SHADER = `
varying vec3 vWorldPosition;
void main() {
  vec4 worldPosition = modelMatrix * vec4(position, 1.0);
  vWorldPosition = worldPosition.xyz;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const RUNTIME_OFFICIAL_SKYBOX_FRAGMENT_SHADER = `
uniform vec3 topColor;
uniform vec3 bottomColor;
uniform float offset;
uniform float exponent;
varying vec3 vWorldPosition;
void main() {
  float h = normalize(vWorldPosition + offset).y;
  float t = max(pow(max(h, 0.0), max(exponent, 0.01)), 0.0);
  gl_FragColor = vec4(mix(bottomColor, topColor, t), 1.0);
}
`;

const RUNTIME_OFFICIAL_MIRROR_VERTEX_SHADER = `
varying vec3 vWorldNormal;
varying vec3 vWorldPosition;
void main() {
  vec4 worldPos = modelMatrix * vec4(position, 1.0);
  vWorldPosition = worldPos.xyz;
  vWorldNormal = normalize((modelMatrix * vec4(normal, 0.0)).xyz);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const RUNTIME_OFFICIAL_MIRROR_FRAGMENT_SHADER = `
uniform vec3 baseColor;
uniform vec3 edgeColor;
uniform float fresnelPower;
varying vec3 vWorldNormal;
varying vec3 vWorldPosition;
void main() {
  vec3 viewDir = normalize(cameraPosition - vWorldPosition);
  float fresnel = pow(1.0 - max(dot(viewDir, vWorldNormal), 0.0), fresnelPower);
  vec3 color = mix(baseColor, edgeColor, fresnel);
  gl_FragColor = vec4(color, 1.0);
}
`;

function createRuntimeSkyboxComponent(
  component: Extract<XriftRuntimeComponent, { type: "xrift-component" }>,
): Object3D {
  const properties = component.properties;
  const topColor = colorNumberOr(properties.topColor, 0x87ceeb);
  const bottomColor = colorNumberOr(properties.bottomColor, 0xffffff);
  const offset = runtimeNumberOr(properties.offset, 0, -1000);
  const exponent = runtimeNumberOr(properties.exponent, 1, 0.01);
  const material = new ShaderMaterial({
    vertexShader: RUNTIME_OFFICIAL_SKYBOX_VERTEX_SHADER,
    fragmentShader: RUNTIME_OFFICIAL_SKYBOX_FRAGMENT_SHADER,
    uniforms: {
      topColor: { value: new Color(topColor) },
      bottomColor: { value: new Color(bottomColor) },
      offset: { value: offset },
      exponent: { value: exponent },
    },
    side: BackSide,
    depthWrite: false,
  });
  const mesh = new Mesh(new SphereGeometry(500, 32, 15), material);
  mesh.name = `skybox:${component.id}`;
  mesh.frustumCulled = false;
  mesh.renderOrder = -1;
  mesh.userData.xriftStudioComponentId = component.id;
  mesh.userData.xriftRuntimeSkybox = true;
  return mesh;
}

function createRuntimeMirrorComponent(
  component: Extract<XriftRuntimeComponent, { type: "xrift-component" }>,
): Object3D {
  const properties = component.properties;
  const size = asNumberArray(properties.size, 2) ?? [8, 5];
  const color = colorNumberOr(properties.color, 0xcccccc);
  const textureResolution = Math.max(
    64,
    Math.min(2048, Math.round(runtimeNumberOr(properties.textureResolution, 512, 1))),
  );
  const maxSize = Math.max(size[0] ?? 1, size[1] ?? 1, 0.001);
  const textureWidth = Math.max(
    1,
    Math.round(((size[0] ?? 1) / maxSize) * textureResolution),
  );
  const textureHeight = Math.max(
    1,
    Math.round(((size[1] ?? 1) / maxSize) * textureResolution),
  );
  const reflector = new Reflector(new PlaneGeometry(size[0], size[1]), {
    clipBias: 0.003,
    textureWidth,
    textureHeight,
    color,
    multisample: 0,
  });
  reflector.name = `mirror-reflector:${component.id}`;
  reflector.userData.xriftStudioComponentId = component.id;
  reflector.userData.xriftRuntimeMirror = reflector;
  const fallback = new Mesh(
    new PlaneGeometry(size[0], size[1]),
    new ShaderMaterial({
      vertexShader: RUNTIME_OFFICIAL_MIRROR_VERTEX_SHADER,
      fragmentShader: RUNTIME_OFFICIAL_MIRROR_FRAGMENT_SHADER,
      uniforms: {
        baseColor: { value: new Color(color) },
        edgeColor: { value: new Color(0xffffff) },
        fresnelPower: { value: 3 },
      },
    }),
  );
  fallback.name = `mirror-fallback:${component.id}`;
  fallback.visible = false;
  fallback.userData.xriftRuntimeMirrorFallback = true;
  const group = new Group();
  group.name = `mirror:${component.id}`;
  group.add(reflector, fallback);
  group.userData.xriftStudioComponentId = component.id;
  group.userData.xriftRuntimeMirror = reflector;
  group.userData.xriftRuntimeMirrorFallback = fallback;
  group.userData.xriftRuntimeMirrorAdvanceFrame = installMirrorReflectionInterval(
    reflector,
    runtimeNumberOr(properties.reflectionInterval, 2, 1),
  );
  group.userData.xriftRuntimeMirrorLodDistance = runtimeNumberOr(
    properties.lodDistance,
    10,
    0,
  );
  applyRuntimeComponentTransform(group, properties);
  return group;
}

function createRuntimeBillboardComponent(
  component: Extract<XriftRuntimeComponent, { type: "xrift-component" }>,
): Object3D {
  const group = new Group();
  group.name = `billboard-y:${component.id}`;
  group.userData.xriftStudioComponentId = component.id;
  group.userData.xriftRuntimeBillboardY = true;
  applyRuntimeComponentTransform(group, component.properties);
  return group;
}

function applyRuntimeComponentTransform(
  object: Object3D,
  properties: Record<string, unknown>,
): void {
  const position = asNumberArray(properties.position, 3);
  const rotation = asNumberArray(properties.rotation, 3);
  if (position) object.position.fromArray(position);
  if (rotation) object.rotation.fromArray(rotation as [number, number, number]);
  if (typeof properties.scale === "number" && Number.isFinite(properties.scale)) {
    object.scale.setScalar(properties.scale);
  } else {
    const scale = asNumberArray(properties.scale, 3);
    if (scale) object.scale.fromArray(scale);
  }
}

function colorNumberOr(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function runtimeNumberOr(value: unknown, fallback: number, minimum: number): number {
  return typeof value === "number" && Number.isFinite(value) && value >= minimum
    ? value
    : fallback;
}

function isRuntimeSpawnPointComponent(
  component: XriftRuntimeComponent,
): component is Extract<XriftRuntimeComponent, { type: "xrift-component" }> {
  return component.type === "xrift-component" && component.schemaId === "xrift.spawn-point";
}

function isRuntimeOfficialWrapperComponent(schemaId: string): boolean {
  return (
    schemaId === "xrift.interactable" ||
    schemaId === "xrift.grabbable" ||
    schemaId === "xrift.seat" ||
    schemaId === "xrift.text-input"
  );
}

function isRuntimeOfficialLeafComponent(schemaId: string): boolean {
  return (
    schemaId === "xrift.video-screen" ||
    schemaId === "xrift.video-player" ||
    schemaId === "xrift.live-video-player" ||
    schemaId === "xrift.video-180-sphere" ||
    schemaId === "xrift.screen-share-display" ||
    schemaId === "xrift.tag-board" ||
    schemaId === "xrift.entry-log-board" ||
    schemaId === "xrift.portal" ||
    schemaId === "xrift.item"
  );
}

/** Texture Assets that a Custom Shader reads through a `texture` uniform. */
function classicShaderDataTextureAssetIds(
  manifest: XriftRuntimeManifest,
): Set<string> {
  const ids = new Set<string>();
  for (const asset of Object.values(manifest.assets)) {
    if (asset.kind !== "material" || asset.shader?.kind !== "classic-r3f") {
      continue;
    }
    for (const uniform of Object.values(asset.shader.uniforms)) {
      if (uniform.kind === "texture") ids.add(uniform.textureAssetId);
    }
  }
  return ids;
}

/**
 * One Custom Shader Material per variant, built by the function the editor and
 * the generated world use.
 *
 * Every mesh that resolves to the same variant shares one Material, as every
 * mesh shared the single Material this loader used to build.
 */
function createRuntimeClassicShaderFactory(
  shader: XriftClassicShader,
  textures: ReadonlyMap<string, Texture>,
  diagnostics: XriftRuntimeDiagnostic[],
  assetId: string,
  assetName: string,
): ClassicShaderMaterialFactory {
  const byVariant = new Map<number, ShaderMaterial>();
  return (meshName) => {
    const variant = resolveClassicShaderVariant(shader, meshName);
    const key = variant ? shader.variants.indexOf(variant) : -1;
    const existing = byVariant.get(key);
    if (existing) return existing;
    const material = createClassicShaderMaterial(shader, {
      meshName,
      textures,
      onDiagnostic: (diagnostic) =>
        diagnostics.push({
          severity: "warning",
          code:
            diagnostic.code === "texture-not-loaded"
              ? "custom-shader-texture-not-loaded"
              : "custom-shader-texture-unsupported",
          message: diagnostic.message,
          assetId,
        }),
    });
    material.name = assetName;
    byVariant.set(key, material);
    return material;
  };
}

function runtimeTextureWrapping(
  value: "repeat" | "clamp-to-edge" | "mirrored-repeat",
) {
  if (value === "repeat") return RepeatWrapping;
  if (value === "mirrored-repeat") return MirroredRepeatWrapping;
  return ClampToEdgeWrapping;
}

function createRuntimeMToonMaterial(
  properties: Record<string, unknown>,
  textures: ReadonlyMap<string, Texture>,
  diagnostics: XriftRuntimeDiagnostic[],
  assetId: string,
  doubleSided?: boolean,
): Material {
  const pbr = asRecord(properties.pbrMetallicRoughness);
  const mtoon = asRecord(asRecord(properties.extensions)?.VRMC_materials_mtoon);
  const resolveTexture = (value: unknown, colorSpace: "srgb" | "linear"): Texture | undefined => {
    const info = asRecord(value);
    const textureId = info?.textureAssetId;
    if (!info || typeof textureId !== "string") return undefined;
    const source = textures.get(textureId);
    if (!source) {
      diagnostics.push({ severity: "warning", code: "texture-not-loaded", message: `Material texture could not be loaded: ${textureId}`, assetId });
      return undefined;
    }
    const texture = configureMaterialTexture(source, info);
    texture.colorSpace = colorSpace === "srgb" ? SRGBColorSpace : NoColorSpace;
    return texture;
  };
  return createMToonMaterial(properties as unknown as MToonSurfaceProperties, {
    baseColorMap: resolveTexture(pbr?.baseColorTexture, "srgb"),
    opacityMap: resolveTexture(properties.opacityTexture, "linear"),
    normalMap: resolveTexture(properties.normalTexture, "linear"),
    emissiveMap: resolveTexture(properties.emissiveTexture, "srgb"),
    shadeMultiplyMap: resolveTexture(mtoon?.shadeMultiplyTexture, "srgb"),
    shadingShiftMap: resolveTexture(mtoon?.shadingShiftTexture, "linear"),
    matcapMap: resolveTexture(mtoon?.matcapTexture, "srgb"),
    rimMultiplyMap: resolveTexture(mtoon?.rimMultiplyTexture, "srgb"),
    outlineWidthMultiplyMap: resolveTexture(mtoon?.outlineWidthMultiplyTexture, "linear"),
    uvAnimationMaskMap: resolveTexture(mtoon?.uvAnimationMaskTexture, "linear"),
  }, doubleSided);
}

/** Plane and terrain keep the Editor's explicit double-sided surface. */
function runtimeDoubleSidedMToonMaterial(
  component: Extract<XriftRuntimeComponent, { type: "mesh" }>,
  input: {
    materials: ReadonlyMap<string, Material>;
    manifest: XriftRuntimeManifest;
    textures: ReadonlyMap<string, Texture>;
    diagnostics: XriftRuntimeDiagnostic[];
  },
): Material | undefined {
  const material = runtimeAuthoredSurfaceMaterial(component, input);
  const binding = component.materialBindings[0];
  const asset = binding ? input.manifest.assets[binding.materialAssetId] : undefined;
  if (asset?.kind !== "material" || !(material as Material & { isMToonMaterial?: boolean })?.isMToonMaterial || material?.side === DoubleSide) return material;
  const doubleSided = createRuntimeMToonMaterial(asset.properties, input.textures, input.diagnostics, asset.id, true);
  doubleSided.name = asset.name;
  return doubleSided;
}

/** Authored surfaces use the Inspector's display colour; imported Models use
 * the original linear glTF factors. Keep variants separate when one Asset is
 * assigned to both, as the Editor and generated JSX already do. */
function runtimeAuthoredSurfaceMaterial(
  component: Extract<XriftRuntimeComponent, { type: "mesh" }>,
  input: { materials: ReadonlyMap<string, Material>; manifest: XriftRuntimeManifest },
): Material | undefined {
  const source = materialForBinding(component, input.materials);
  const binding = component.materialBindings[0];
  const asset = binding ? input.manifest.assets[binding.materialAssetId] : undefined;
  if (asset?.kind !== "material" || typeof asset.properties.color !== "string" || !(source instanceof MeshBasicMaterial || source instanceof MeshStandardMaterial)) return source;
  const material = source.clone();
  material.color.set(asset.properties.color);
  material.onBeforeCompile = source.onBeforeCompile;
  material.customProgramCacheKey = source.customProgramCacheKey;
  material.onBeforeRender = source.onBeforeRender;
  return material;
}

function configureMaterialTexture(
  source: Texture,
  textureInfo: Record<string, unknown>,
): Texture {
  const texture = source.clone();
  const texCoord = textureInfo.texCoord;
  if (typeof texCoord === "number" && Number.isInteger(texCoord) && texCoord >= 0) {
    texture.channel = texCoord;
  }
  const transform = asRecord(textureInfo.transform);
  const offset = asNumberArray(transform?.offset, 2);
  const scale = asNumberArray(transform?.scale, 2);
  if (offset) texture.offset.set(offset[0] ?? 0, offset[1] ?? 0);
  if (scale) texture.repeat.set(scale[0] ?? 1, scale[1] ?? 1);
  if (typeof transform?.rotation === "number") {
    texture.rotation = transform.rotation;
  }
  texture.needsUpdate = true;
  return texture;
}

export async function loadXriftRuntime(
  manifest: string | URL | XriftRuntimeManifest,
  options?: XriftThreeLoaderOptions,
): Promise<XriftLoadResult> {
  return new XriftThreeLoader(options).load(manifest);
}

export function disposeXriftLoadResult(result: XriftLoadResult): void {
  for (const springBones of result.springBones) springBones.dispose();
  const geometries = new Set<BufferGeometry>();
  const materials = new Set<Material>();
  const textures = new Set<Texture>();
  const reflectors = new Set<Reflector>();
  const textPanels = new Set<XriftTextPanelObject>();
  const collectTexture = (value: unknown): void => {
    if (value instanceof Texture) textures.add(value);
    else if (Array.isArray(value)) value.forEach(collectTexture);
  };
  result.root.traverse((object) => {
    if (object instanceof Reflector) reflectors.add(object);
    // troika holds an SDF atlas and a derived material that the generic Mesh
    // pass below cannot reach, so the panel is released through its own hook.
    if (object instanceof XriftTextPanelObject) textPanels.add(object);
    if (!(object instanceof Mesh)) return;
    geometries.add(object.geometry);
    const entries = Array.isArray(object.material) ? object.material : [object.material];
    for (const material of entries) {
      materials.add(material);
      for (const value of Object.values(material)) {
        collectTexture(value);
      }
      if ((material as ShaderMaterial).isShaderMaterial) {
        for (const uniform of Object.values((material as ShaderMaterial).uniforms)) collectTexture(uniform.value);
      }
    }
  });
  for (const texture of result.textures.values()) textures.add(texture);
  for (const geometry of geometries) geometry.dispose();
  for (const material of materials) material.dispose();
  for (const texture of textures) texture.dispose();
  for (const reflector of reflectors) reflector.dispose();
  for (const panel of textPanels) panel.dispose();
}

function createPrimitiveGeometry(
  primitive: Extract<XriftRuntimeComponent, { type: "mesh" }>["geometry"] extends infer Geometry
    ? Geometry extends { kind: "primitive"; primitive: infer Primitive }
      ? Primitive
      : never
    : never,
  cylinder?: XriftCylinderGeometryOptions,
): BufferGeometry {
  if (primitive === "box") return new BoxGeometry();
  if (primitive === "sphere") return new SphereGeometry(0.5, 32, 20);
  if (primitive === "cylinder") {
    return new CylinderGeometry(...resolveXriftCylinderGeometryArgs(cylinder));
  }
  if (primitive === "cone") return new ConeGeometry(0.5, 1, 32);
  return new PlaneGeometry(1, 1);
}

function createTerrainGeometry(terrain: {
  width: number;
  depth: number;
  resolution: number;
  heights: readonly number[];
  holes?: readonly boolean[];
}): BufferGeometry {
  const resolution = Math.max(2, Math.floor(terrain.resolution));
  const positions = new Float32Array(resolution * resolution * 3);
  const indices: number[] = [];
  const xStep = terrain.width / (resolution - 1);
  const zStep = terrain.depth / (resolution - 1);
  for (let z = 0; z < resolution; z += 1) {
    for (let x = 0; x < resolution; x += 1) {
      const vertex = z * resolution + x;
      const offset = vertex * 3;
      positions[offset] = x * xStep - terrain.width / 2;
      positions[offset + 1] = terrain.heights[vertex] ?? 0;
      positions[offset + 2] = z * zStep - terrain.depth / 2;
    }
  }
  for (let z = 0; z < resolution - 1; z += 1) {
    for (let x = 0; x < resolution - 1; x += 1) {
      const cell = z * (resolution - 1) + x;
      if (terrain.holes?.[cell]) continue;
      const topLeft = z * resolution + x;
      const topRight = topLeft + 1;
      const bottomLeft = topLeft + resolution;
      const bottomRight = bottomLeft + 1;
      indices.push(topLeft, bottomLeft, topRight, topRight, bottomLeft, bottomRight);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function materialForBinding(
  component: Extract<XriftRuntimeComponent, { type: "mesh" }>,
  materials: ReadonlyMap<string, Material>,
): Material | undefined {
  const first = component.materialBindings[0];
  return first ? materials.get(first.materialAssetId) : undefined;
}

function applyModelMaterials(
  root: Object3D,
  loaded: LoadedModel,
  component: Extract<XriftRuntimeComponent, { type: "mesh" }>,
  manifest: XriftRuntimeManifest,
  materials: ReadonlyMap<string, Material>,
  classicShaders: ReadonlyMap<string, ClassicShaderMaterialFactory>,
  textures: ReadonlyMap<string, Texture>,
): void {
  const asset =
    component.geometry.kind === "model"
      ? manifest.assets[component.geometry.assetId]
      : undefined;
  if (!asset || asset.kind !== "model") return;
  const bindingBySlot = new Map(
    component.materialBindings.map((binding) => [
      `${binding.sourceNodeIndex ?? "global"}:${binding.slot}`,
      binding.materialAssetId,
    ]),
  );
  root.traverse((object) => {
    if (!(object instanceof Mesh)) return;
    const original = Array.isArray(object.material) ? object.material : [object.material];
    const next = original.map((material, index) => {
      const taggedIndex = material.userData.xriftSourceMaterialIndex;
      // The position within one Mesh's material array is not the glTF material
      // index. A global index must win before the legacy local-index fallback,
      // especially when the published GLB no longer carries replaced textures.
      const slot =
        (typeof taggedIndex === "number"
          ? asset.materialSlots.find((candidate) => candidate.sourceMaterialIndex === taggedIndex)
          : undefined) ??
        asset.materialSlots.find((candidate) => candidate.name === material.name) ??
        asset.materialSlots.find((candidate) => candidate.sourceMaterialIndex === index);
      const sourceNodeIndex = nearestSourceNodeIndex(object);
      const materialId = slot
        ? (sourceNodeIndex === undefined
            ? undefined
            : bindingBySlot.get(`${sourceNodeIndex}:${slot.slot}`)) ??
          bindingBySlot.get(`global:${slot.slot}`)
        : undefined;
      const materialAsset = materialId ? manifest.assets[materialId] : undefined;
      if (
        materialAsset?.kind === "material" &&
        materialAsset.shader?.kind === "openbrush"
      ) {
        const instance = (
          loaded.sourceMaterials
            .get(materialAsset.shader.sourceMaterialIndex)
            ?.clone() ?? material
        );
        const shaderTextures: Record<string, Texture> = {};
        for (const [uniformName, binding] of Object.entries(materialAsset.shader.textureBindings ?? {})) {
          const source = textures.get(binding.textureAssetId);
          if (!source) continue;
          const texture = source.clone();
          // Brush GLSL performs its own color conversion, as in the editor.
          texture.colorSpace = NoColorSpace;
          shaderTextures[uniformName] = texture;
        }
        const properties = materialAsset.properties;
        const pbr = asRecord(properties.pbrMetallicRoughness);
        const factor = asNumberArray(pbr?.baseColorFactor, 4) ?? [1, 1, 1, 1];
        applyOpenBrushMaterialProperties(instance, {
          pbrMetallicRoughness: {
            baseColorFactor: [factor[0]!, factor[1]!, factor[2]!, factor[3]!],
            roughnessFactor: typeof pbr?.roughnessFactor === "number" ? pbr.roughnessFactor : 1,
          },
          alphaMode: properties.alphaMode === "MASK" || properties.alphaMode === "BLEND" ? properties.alphaMode : "OPAQUE",
          alphaCutoff: typeof properties.alphaCutoff === "number" ? properties.alphaCutoff : 0.5,
        }, shaderTextures);
        return instance;
      }
      // A Custom Shader picks its variant from the mesh it is put on.
      const classicShader = materialId
        ? classicShaders.get(materialId)
        : undefined;
      if (classicShader) return classicShader(object.name);
      return (materialId ? materials.get(materialId) : undefined) ?? material;
    });
    object.material = Array.isArray(object.material) ? next : next[0] ?? object.material;
    for (const material of next) applyClassicShaderMeshState(object, material);
  });
}

function collectSourceMaterials(root: Object3D): Map<number, Material> {
  const materials = new Map<number, Material>();
  root.traverse((object) => {
    if (!(object instanceof Mesh)) return;
    const entries = Array.isArray(object.material)
      ? object.material
      : [object.material];
    for (const material of entries) {
      const sourceIndex = material.userData.xriftSourceMaterialIndex;
      if (
        typeof sourceIndex === "number" &&
        Number.isInteger(sourceIndex) &&
        sourceIndex >= 0 &&
        !materials.has(sourceIndex)
      ) {
        materials.set(sourceIndex, material);
      }
    }
  });
  return materials;
}

type RuntimeGltfDocument = {
  meshes?: Array<{ primitives?: Array<{ material?: unknown }> }>;
  extensions?: Record<string, unknown>;
};

function tagSourceMaterialIndices(gltf: GLTF): void {
  const parser = gltf.parser as unknown as {
    associations: Map<unknown, { materials?: number; meshes?: number; nodes?: number }>;
    json?: RuntimeGltfDocument;
  };
  gltf.scene.traverse((object) => {
    const sourceNodeIndex = parser.associations.get(object)?.nodes;
    if (typeof sourceNodeIndex === "number" && Number.isInteger(sourceNodeIndex)) {
      object.userData.xriftSourceNodeIndex = sourceNodeIndex;
    }
    if (!(object instanceof Mesh)) return;
    const materials = Array.isArray(object.material)
      ? object.material
      : [object.material];
    const meshIndex = parser.associations.get(object)?.meshes;
    const primitiveMaterialIndices =
      typeof meshIndex === "number" && Number.isInteger(meshIndex)
        ? parser.json?.meshes?.[meshIndex]?.primitives
            ?.map((primitive) => primitive.material)
            .filter(
              (index): index is number =>
                typeof index === "number" && Number.isInteger(index) && index >= 0,
            ) ?? []
        : [];
    materials.forEach((material, materialOrder) => {
      const sourceIndex =
        parser.associations.get(material)?.materials ??
        primitiveMaterialIndices[materialOrder] ??
        (materials.length === 1 ? primitiveMaterialIndices[0] : undefined);
      if (typeof sourceIndex === "number") {
        material.userData.xriftSourceMaterialIndex = sourceIndex;
      }
    });
  });
}

function selectRuntimeSourceNode(
  root: Object3D,
  sourceNodeIndex: number | undefined,
): Object3D {
  if (sourceNodeIndex === undefined) return root;
  let selected: Object3D | undefined;
  root.traverse((candidate) => {
    if (
      selected === undefined &&
      candidate.userData.xriftSourceNodeIndex === sourceNodeIndex
    ) {
      selected = candidate;
    }
  });
  if (!selected) {
    const missing = new Group();
    missing.userData.xriftMissingSourceNodeIndex = sourceNodeIndex;
    return missing;
  }
  for (const child of [...selected.children]) {
    if (typeof child.userData.xriftSourceNodeIndex === "number") {
      selected.remove(child);
    }
  }
  selected.removeFromParent();
  selected.position.set(0, 0, 0);
  selected.quaternion.identity();
  selected.scale.set(1, 1, 1);
  selected.updateMatrix();
  selected.updateMatrixWorld(true);
  return selected;
}

function applyModelPose(
  root: Object3D,
  component: Extract<XriftRuntimeComponent, { type: "mesh" }>,
): void {
  if (!component.modelPose) return;
  root.traverse((object) => {
    const sourceNodeIndex = object.userData.xriftSourceNodeIndex;
    const nodeTransform = typeof sourceNodeIndex === "number"
      ? component.modelPose?.nodes?.[String(sourceNodeIndex)]
      : undefined;
    if (nodeTransform) {
      object.position.x += nodeTransform.position[0];
      object.position.y += nodeTransform.position[1];
      object.position.z += nodeTransform.position[2];
      object.rotation.x += nodeTransform.rotation[0];
      object.rotation.y += nodeTransform.rotation[1];
      object.rotation.z += nodeTransform.rotation[2];
      object.scale.x *= nodeTransform.scale[0];
      object.scale.y *= nodeTransform.scale[1];
      object.scale.z *= nodeTransform.scale[2];
      // Hides the node's subtree, matching the Editor's eye toggle.
      if (nodeTransform.visible === false) object.visible = false;
    }
    const rotation = component.modelPose?.bones[object.name];
    if (rotation) {
      object.rotation.x += rotation[0];
      object.rotation.y += rotation[1];
      object.rotation.z += rotation[2];
    }
    if (!(object instanceof Mesh) || !object.morphTargetDictionary || !object.morphTargetInfluences) {
      return;
    }
    for (const [name, weight] of Object.entries(component.modelPose?.morphTargets ?? {})) {
      const index = object.morphTargetDictionary[name];
      if (index !== undefined) object.morphTargetInfluences[index] = weight;
    }
  });
  root.updateMatrixWorld(true);
}

function nearestSourceNodeIndex(object: Object3D): number | undefined {
  let current: Object3D | null = object;
  while (current) {
    const value = current.userData.xriftSourceNodeIndex;
    if (typeof value === "number" && Number.isInteger(value) && value >= 0) {
      return value;
    }
    current = current.parent;
  }
  return undefined;
}

/** Maps the manifest's Text component onto the shared panel configuration. */
function runtimeTextPanelConfig(
  component: Extract<XriftRuntimeComponent, { type: "text" }>,
  fontDirectoryUrl: string | undefined,
  fontUrl: string | undefined,
): XriftTextPanelConfig {
  return {
    ...(fontDirectoryUrl === undefined ? {} : { fontDirectoryUrl }),
    ...(fontUrl === undefined ? {} : { fontUrl }),
    text: component.text,
    color: component.color,
    fontSize: component.fontSize,
    ...(component.maxWidth === undefined ? {} : { maxWidth: component.maxWidth }),
    anchorX: component.anchorX,
    anchorY: component.anchorY,
    outlineWidth: component.outlineWidth,
    outlineColor: component.outlineColor,
    ...(component.fontId === undefined ? {} : { fontId: component.fontId }),
    ...(component.fontWeight === undefined
      ? {}
      : { fontWeight: component.fontWeight }),
    ...(component.textAlign === undefined
      ? {}
      : { textAlign: component.textAlign }),
    ...(component.lineHeight === undefined
      ? {}
      : { lineHeight: component.lineHeight }),
    ...(component.letterSpacing === undefined
      ? {}
      : { letterSpacing: component.letterSpacing }),
    ...(component.background === undefined
      ? {}
      : { background: component.background }),
  };
}

/** Maps the manifest's Image component onto the shared quad configuration. */
function runtimeImageQuadConfig(
  component: Extract<XriftRuntimeComponent, { type: "image" }>,
): XriftImageQuadConfig {
  return {
    width: component.width,
    ...(component.height === undefined ? {} : { height: component.height }),
    anchorX: component.anchorX,
    anchorY: component.anchorY,
    color: component.color,
    opacity: component.opacity,
    alphaMode: component.alphaMode,
    doubleSided: component.doubleSided,
    lit: component.lit,
  };
}

function createLight(
  component: Extract<XriftRuntimeComponent, { type: "light" }>,
  textures: ReadonlyMap<string, Texture>,
): Light {
  let light: Light;
  if (component.lightType === "ambient") {
    light = new AmbientLight(component.color, component.intensity);
  } else if (component.lightType === "hemisphere") {
    light = new HemisphereLight(
      component.color,
      component.groundColor ?? "#20242d",
      component.intensity,
    );
  } else if (component.lightType === "point") {
    const point = new PointLight(
      component.color,
      component.intensity,
      component.distance ?? 0,
      component.decay ?? 2,
    );
    point.castShadow = component.castShadow;
    light = point;
  } else if (component.lightType === "spot") {
    const spot = new SpotLight(
      component.color,
      component.intensity,
      component.distance ?? 0,
      component.angle ?? Math.PI / 3,
      component.penumbra ?? 0,
      component.decay ?? 2,
    );
    spot.castShadow = component.castShadow;
    spot.map = component.mapAssetId ? textures.get(component.mapAssetId) ?? null : null;
    light = spot;
  } else if (component.lightType === "rectArea") {
    light = new RectAreaLight(
      component.color,
      component.intensity,
      component.width ?? 1,
      component.height ?? 1,
    );
  } else {
    const directional = new DirectionalLight(component.color, component.intensity);
    directional.castShadow = component.castShadow;
    light = directional;
  }
  if (light instanceof DirectionalLight || light instanceof PointLight || light instanceof SpotLight) {
    light.shadow.intensity = component.shadowIntensity ?? 1;
    light.shadow.mapSize.set(component.shadowMapWidth ?? component.shadowMapSize ?? 256, component.shadowMapHeight ?? component.shadowMapSize ?? 256);
    light.shadow.radius = component.shadowStyle === "hard" ? 0 : (component.shadowRadius ?? 2);
    light.shadow.bias = component.shadowBias ?? -0.0002;
    light.shadow.normalBias = component.shadowNormalBias ?? 0.35;
    light.shadow.blurSamples = component.shadowBlurSamples ?? 8;
    light.shadow.autoUpdate = component.shadowAutoUpdate ?? true;
    light.shadow.needsUpdate = true;
    light.shadow.camera.near = component.shadowCameraNear ?? (light instanceof DirectionalLight ? 1 : 0.5);
    light.shadow.camera.far = component.shadowCameraFar ?? (light instanceof DirectionalLight ? 400 : 500);
    if (light instanceof DirectionalLight) {
      light.shadow.camera.left = component.shadowCameraLeft ?? -120;
      light.shadow.camera.right = component.shadowCameraRight ?? 120;
      light.shadow.camera.top = component.shadowCameraTop ?? 120;
      light.shadow.camera.bottom = component.shadowCameraBottom ?? -120;
    }
    if (light instanceof SpotLight) {
      light.shadow.focus = component.shadowFocus ?? 1;
      light.shadow.aspect = component.shadowAspect ?? 1;
    }
    light.shadow.camera.updateProjectionMatrix();
  }
  if (light instanceof DirectionalLight || light instanceof SpotLight) {
    light.target.position.fromArray(component.targetPosition ?? [0, 0, -1]);
    light.add(light.target);
  }
  light.userData.xriftStudioComponentId = component.id;
  return light;
}

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}

function asNumberArray(value: unknown, length: number): number[] | undefined {
  return Array.isArray(value) &&
    value.length === length &&
    value.every((entry) => typeof entry === "number" && Number.isFinite(entry))
    ? value
    : undefined;
}

function browserBaseUrl(): URL {
  if (typeof document !== "undefined") return new URL(document.baseURI);
  return new URL("http://localhost/");
}

function resolveUrl(value: string): URL {
  return new URL(value, browserBaseUrl());
}
