import { XRiftStudioMeshColliders } from "../mesh-colliders.js";
import { XriftPlacedItemBoundary } from "../placed-item-boundary.js";
import { installPositionalAudioCleanup } from "../positional-audio-cleanup.js";
import {
  ScenePostprocessing,
  type XriftScenePostEffectOrderId,
  type XriftScenePostprocessingSettings,
} from "../scene/postprocessing.js";
import { resolveXriftRuntimePhysicsMode, type XriftRuntimePhysicsSetting } from "../physics-mode.js";
import { XriftModelInstancing } from "../script/model-instancing.js";
import {
  applyLightRuntimeState,
  createXriftLightRuntimeBridge,
  XRIFT_LIGHT_RUNTIME_USER_DATA_KEY,
  XriftShadowMapSettings,
  type XriftLightRuntimeBridge,
  type XriftShadowMapType,
} from "../script/light.js";
import { XRIFT_SCENE_SKYBOX_USER_DATA_KEY } from "../scene-constants.js";
import {
  applyXriftTextRuntimeOverrides,
  createXriftTextRuntimeBridge,
  XRIFT_TEXT_RUNTIME_USER_DATA_KEY,
  type XriftTextRuntimeBridge,
} from "../script/text-runtime.js";
import {
  applyXriftImageRuntimeOverrides,
  createXriftImageRuntimeBridge,
  XRIFT_IMAGE_RUNTIME_USER_DATA_KEY,
  type XriftImageRuntimeBridge,
} from "../script/image-runtime.js";
import { XriftTextPanelObject, type XriftTextPanelConfig } from "../text-panel.js";
import { XriftImageQuadObject, type XriftImageQuadConfig } from "../image-quad.js";
import { XriftScriptHost, XriftScriptRoot } from "../script/host.js";
import {
  isCompiledScript,
  type ScriptAssetRuntimeDescriptor,
  type ScriptRenderProps,
} from "../script/api.js";
const EMPTY_INSTANCING_ENTITIES: readonly string[] = [];
import {
  cloneElement,
  Fragment,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type ComponentType,
  type ReactElement,
  type ReactNode,
} from "react";
import {
  createPortal,
  useFrame,
  useThree,
  type ThreeElements,
} from "@react-three/fiber";
import {
  EntryLogBoard as UnplacedEntryLogBoard,
  Grabbable as UnplacedGrabbable,
  Item,
  LiveVideoPlayer as UnplacedLiveVideoPlayer,
  Mirror,
  Portal,
  ScreenShareDisplay as UnplacedScreenShareDisplay,
  Seat as UnplacedSeat,
  TagBoard as UnplacedTagBoard,
  TextInput as UnplacedTextInput,
  Video180Sphere,
  VideoPlayer as UnplacedVideoPlayer,
  VideoScreen as UnplacedVideoScreen,
  useSpawnPointContext,
  type EntryLogBoardProps,
  type GrabbableProps,
  type ItemProps,
  type MirrorProps,
  type InteractableProps,
  type PortalProps,
  type ScreenShareDisplayProps,
  type SeatProps,
  type TagBoardProps,
  type TextInputProps,
  type Video180SphereProps,
  type VideoPlayerProps,
  type VideoScreenProps,
} from "@xrift/world-components";
import { XriftInteractable as UnplacedInteractable } from "../script/interactable.js";
import { withXriftPlacement } from "../script/placement.js";
import { XriftPlacement } from "../script/placement-host.js";
import {
  CuboidCollider,
  Physics,
  RigidBody,
} from "@react-three/rapier";
import {
  AmbientLight,
  BackSide,
  BoxGeometry,
  Color,
  EquirectangularReflectionMapping,
  AnimationMixer,
  Euler,
  Fog,
  Group,
  Light,
  LoopOnce,
  LoopRepeat,
  Matrix4,
  Mesh,
  PerspectiveCamera,
  Object3D,
  Quaternion,
  SRGBColorSpace,
  ShaderMaterial,
  SphereGeometry,
  Texture,
  Vector3,
} from "three";

import type {
  XriftRuntimeComponent,
  XriftRuntimeEntity,
  XriftRuntimeManifest,
} from "../schema.js";
import {
  disposeXriftLoadResult,
  XriftThreeLoader,
  type XriftLoadResult,
} from "../three/index.js";
import {
  advanceMaterialTimeUniforms,
  advanceObjectTimeUniforms,
} from "../shader-time.js";
import {
  configureClassicShaderSkyMaterial,
  createClassicShaderMaterial,
} from "../classic-shader-runtime.js";
import {
  applySkyShaderDrivenUniforms,
  fitInfiniteSkyMeshScale,
  isRenderableClassicSkyShader,
  syncInfiniteSkyMeshPosition,
  XRIFT_INFINITE_SKY_RADIUS,
} from "../skybox-runtime.js";
import { updateMToonMaterials } from "../mtoon-runtime.js";
import {
  XriftScriptParticleEmitter,
  type XriftParticleConfig,
} from "../script/particle.js";
import { XriftAudioSource } from "../script/audio-source.js";
import {
  emitXriftGrabHold,
  emitXriftInteraction,
  XriftInteractionTriggerRuntime,
} from "../script/interaction-trigger-runtime.js";
import {
  resolveXriftGrabSources,
  type XriftGrabEventUsage,
  type XriftGrabSources,
} from "../script/interaction-trigger.js";
import {
  XriftRuntimeScope,
  XriftSceneRuntime,
  type XriftSceneRuntimeAsset,
} from "../script/scene-runtime.js";
import { XriftPlayerRuntime } from "../script/player-runtime-host.js";
import { XriftInstanceStateRuntime } from "../script/instance-state-runtime-host.js";
import { planInteractivityAnimationCues } from "../interactivity-adapter.js";
import {
  XRIFT_ANIMATION_RUNTIME_USER_DATA_KEY,
  createXriftAnimationRuntimeBridge,
  type XriftAnimationRuntimeBridge,
} from "../script/animation.js";
import { createXriftAnimationMixerController } from "../script/animation-mixer.js";

export type XriftRuntimePrimitiveProps = ThreeElements["primitive"];

/**
 * One Script Asset's module as the world's entry imported it: its default
 * export is the `defineScript(...)` result, and an optional named `Render`.
 */
export type XriftRuntimeScriptModule = {
  readonly default?: unknown;
  readonly Render?: unknown;
};

/** Script modules the world ships, keyed by Script Asset id. */
export type XriftRuntimeScriptModules = Readonly<
  Record<string, XriftRuntimeScriptModule>
>;

export type XriftRuntimeSceneProps = {
  manifest: string | URL | XriftRuntimeManifest;
  assetBaseUrl?: string;
  fallback?: ReactNode;
  onLoad?: (result: XriftLoadResult) => void;
  onError?: (error: Error) => void;
  /** "inherit" mounts Colliders in an outer Physics world, as XRift's player requires. */
  physics?: XriftRuntimePhysicsSetting;
  /**
   * Script modules, imported statically by the world's entry file.
   *
   * The manifest says which Entity runs which Script Asset; the code only ever
   * arrives through this prop, so nothing read from `runtime.json` is
   * evaluated. A Script Component whose module is absent does not run.
   */
  scripts?: XriftRuntimeScriptModules;
};

export function XriftWorld(props: XriftRuntimeSceneProps) {
  return <XriftRuntimeScene {...props} expectedKind="world" />;
}

export function XriftItem(props: XriftRuntimeSceneProps) {
  return <XriftRuntimeScene {...props} expectedKind="item" />;
}

function XriftRuntimeScene({
  manifest,
  assetBaseUrl,
  fallback = null,
  onLoad,
  onError,
  physics,
  scripts,
  expectedKind,
}: XriftRuntimeSceneProps & { expectedKind: "world" | "item" }) {
  installPositionalAudioCleanup();
  const renderer = useThree((state) => state.gl);
  // Read here, where nothing has portalled yet: this is the scene the world
  // was mounted in.
  const mountedScene = useThree((state) => state.scene);
  const loader = useMemo(
    () => new XriftThreeLoader({ assetBaseUrl, renderer, deferMirrorRendering: true }),
    [assetBaseUrl, renderer],
  );
  const [result, setResult] = useState<XriftLoadResult | null>(null);
  const onLoadRef = useRef(onLoad);
  onLoadRef.current = onLoad;
  const onErrorRef = useRef(onError);
  onErrorRef.current = onError;

  useEffect(() => {
    let active = true;
    let loaded: XriftLoadResult | null = null;
    setResult(null);
    void loader
      .load(manifest)
      .then((next) => {
        if (next.manifest.projectKind !== expectedKind) {
          disposeXriftLoadResult(next);
          throw new Error(
            `Runtime project kind is ${next.manifest.projectKind}; expected ${expectedKind}`,
          );
        }
        if (!active) {
          disposeXriftLoadResult(next);
          return;
        }
        loaded = next;
        setResult(next);
        onLoadRef.current?.(next);
      })
      .catch((reason: unknown) => {
        if (!active) return;
        onErrorRef.current?.(
          reason instanceof Error ? reason : new Error(String(reason)),
        );
      });
    return () => {
      active = false;
      if (loaded) disposeXriftLoadResult(loaded);
    };
  }, [expectedKind, loader, manifest]);

  const physicsMode = resolveXriftRuntimePhysicsMode(physics, expectedKind);
  const physicsEnabled = physicsMode !== "off";
  const dynamicBodies = useMemo(
    () => (physicsEnabled && result ? collectRuntimeDynamicBodyEntries(result) : []),
    [physicsEnabled, result],
  );
  // A wrapper holds its Entity's content in one group. It is made before any
  // adapter renders, so each one sees the structure the wrappers will mount.
  useMemo(() => {
    if (result) prepareRuntimeWrapperVisualRoots(result, scripts);
  }, [result, scripts]);
  if (!result) return fallback;
  // An Item is placed in somebody else's world, next to that world's own
  // content. The Scene settings it was authored under stay behind: fog, the
  // sky and its lighting, the ambient light, the camera, the shadow map, tone
  // mapping with the compositor, and the spawn point all belong to the world.
  // Mounting them rewrote that world for everyone in it and took its render
  // loop, and inside a world whose Item sits under an Entity the scene they
  // reached for was that Entity, which is not a Scene to read settings from.
  const ownsWorldSettings = expectedKind === "world";
  // Triggers and Scripts sit on their Entities through portals, where asking
  // the renderer for the scene returns that Entity. They start from this
  // object instead, which is how a graph reaches another Entity or the fog.
  // An Item starts from its own root, so it finds its own Entities and none
  // of the world it was placed in.
  const scopeRoot = ownsWorldSettings ? mountedScene : result.root;
  const scoped = (
    <XriftRuntimeScope root={scopeRoot}>
      <primitive object={result.root} />
      <XriftModelInstancing root={result.root} entityKey="xriftStudioEntityId" entityIds={result.manifest.scenes[result.manifest.entryScene]?.modelInstancingEntityIds ?? EMPTY_INSTANCING_ENTITIES} />
      {ownsWorldSettings ? <XriftShadowMapSettings type={runtimeShadowMapType(result.manifest.scenes[result.manifest.entryScene]?.settings)} /> : null}
      <XriftRuntimeOfficialComponentAdapters result={result} />
      <XriftRuntimeMeshVisibility result={result} />
      {ownsWorldSettings ? <XriftRuntimePostprocessing result={result} /> : null}
      <XriftRuntimeVegetationWind result={result} />
      <XriftRuntimeAnimations result={result} />
      <XriftRuntimeTimeUniforms result={result} />
      {ownsWorldSettings ? <XriftRuntimeSpawnPointAdapter result={result} /> : null}
      <XriftRuntimeParticleAdapters result={result} />
      <XriftRuntimeAudioAdapters result={result} />
      <XriftRuntimeLightTextImageBridges result={result} />
      <XriftRuntimeInteractionTriggers result={result} ownsWorldSettings={ownsWorldSettings} />
      <XriftRuntimeWrappersAndScripts result={result} modules={scripts} ownsWorldSettings={ownsWorldSettings} />
      {/* Mount after XriftSceneRuntime so unmount restores runtime overrides
          before restoring the host scene and disposing skyTexture. */}
      {ownsWorldSettings ? <XriftRuntimeSceneEnvironment result={result} /> : null}
    </XriftRuntimeScope>
  );
  // An Item set out twice in one world is this component twice, with the same
  // Entity and Component ids in both. Everything underneath asks here which
  // placement it is: the ids handed to the platform, the presses and grabs a
  // graph hears, and the room's state. A world is not placed and gets `null`.
  const content = <XriftPlacement>{scoped}</XriftPlacement>;
  if (!physicsEnabled) return content;
  const physicsContent = (
    <>
      {content}
      <XriftRuntimePhysicsBodies result={result} dynamicBodies={dynamicBodies} />
    </>
  );
  return physicsMode === "inherit" ? physicsContent : (
    <Physics gravity={runtimeGravity(result)} timeStep="vary">
      {physicsContent}
    </Physics>
  );
}

function runtimeShadowMapType(settings: unknown): XriftShadowMapType {
  const type = settings && typeof settings === "object" && "shadowMapType" in settings ? settings.shadowMapType : undefined;
  return type === "basic" || type === "pcfSoft" || type === "vsm" ? type : "pcf";
}

type RuntimeSceneEnvironmentSettings = {
  skybox: {
    enabled: boolean;
    iblEnabled: boolean;
    projection: "infinite" | "box" | "dome";
    imageAssetId?: string;
    materialAssetId?: string;
    topColor: string;
    bottomColor: string;
    offset: number;
    exponent: number;
    rotationDegrees: number;
    flipY: boolean;
    exposure: number;
    meshPosition: [number, number, number];
    meshRotationDegrees: [number, number, number];
    meshScale: [number, number, number];
    center: [number, number, number];
  };
  fog: { enabled: boolean; color: string; near: number; far: number };
  ambient: { enabled: boolean; color: string; intensity: number };
  camera: { near: number; far: number; fov: number };
};

const RUNTIME_SKYBOX_VERTEX_SHADER = `
varying vec3 vDirection;
uniform vec3 uCenter;
void main() {
  vec3 worldPosition = (modelMatrix * vec4(position, 1.0)).xyz;
  vec3 worldCenter = (modelMatrix * vec4(uCenter, 1.0)).xyz;
  vDirection = worldPosition - worldCenter;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const RUNTIME_SKYBOX_FRAGMENT_SHADER = `
uniform sampler2D uTexture;
uniform bool uHasTexture;
uniform vec3 uTopColor;
uniform vec3 uBottomColor;
uniform float uOffset;
uniform float uExponent;
uniform float uExposure;
uniform float uRotation;
varying vec3 vDirection;
void main() {
  vec3 direction = normalize(vDirection);
  vec3 color;
  if (uHasTexture) {
    vec2 uv = vec2(
      atan(direction.z, direction.x) * 0.15915494309189535 + 0.5,
      asin(clamp(direction.y, -1.0, 1.0)) * 0.3183098861837907 + 0.5
    );
    uv.x = fract(uv.x + uRotation * 0.15915494309189535);
    color = texture2D(uTexture, uv).rgb;
  } else {
    float t = clamp(direction.y * 0.5 + 0.5 + uOffset, 0.0, 1.0);
    t = pow(t, max(uExponent, 0.01));
    color = mix(uBottomColor, uTopColor, t);
  }
  gl_FragColor = vec4(color * uExposure, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

function XriftRuntimeSceneEnvironment({ result }: { result: XriftLoadResult }) {
  const { camera, scene } = useThree();
  const settings = useMemo(
    () => resolveRuntimeSceneEnvironmentSettings(result.manifest.scenes[result.manifest.entryScene]?.settings),
    [result],
  );
  const imageAsset = settings.skybox.imageAssetId
    ? result.manifest.assets[settings.skybox.imageAssetId]
    : undefined;
  const imageTexture = settings.skybox.imageAssetId
    ? result.textures.get(settings.skybox.imageAssetId) ?? null
    : null;
  const imageSourceFormat =
    imageAsset?.kind === "skybox" || imageAsset?.kind === "texture"
      ? imageAsset.sourceFormat
      : undefined;
  const imageAssetFlipY =
    imageAsset?.kind === "skybox" || imageAsset?.kind === "texture"
      ? imageAsset.flipY
      : false;
  const resolvedFlipY = imageAssetFlipY !== settings.skybox.flipY;
  // Clone before applying skybox colorSpace/flipY/mapping so a texture shared
  // with a mesh keeps its own import settings.
  const skyTexture = useMemo(() => {
    if (!imageTexture) return null;
    const cloned = imageTexture.clone();
    if (imageSourceFormat !== "hdr" && imageSourceFormat !== "exr") {
      cloned.colorSpace = SRGBColorSpace;
    }
    cloned.flipY = resolvedFlipY;
    cloned.mapping = EquirectangularReflectionMapping;
    cloned.needsUpdate = true;
    return cloned;
  }, [imageSourceFormat, imageTexture, resolvedFlipY]);
  const skyShaderAsset = settings.skybox.materialAssetId
    ? result.manifest.assets[settings.skybox.materialAssetId]
    : undefined;
  const skyShader =
    skyShaderAsset?.kind === "material" &&
    isRenderableClassicSkyShader(skyShaderAsset.shader)
      ? skyShaderAsset.shader
      : null;
  const hasOfficialSkybox = useMemo(() => {
    let found = false;
    result.root.traverse((object) => {
      if (found || object.userData.xriftRuntimeSkybox !== true) return;
      let current: Object3D | null = object;
      let visible = true;
      while (current) {
        if (!current.visible) {
          visible = false;
          break;
        }
        current = current.parent;
      }
      if (visible) found = true;
    });
    return found;
  }, [result]);
  // Match SceneViewport and compile.ts: a Sky Shader owns the visible sky
  // while the image path still drives IBL when enabled.
  const shaderDrawsSky =
    !hasOfficialSkybox && settings.skybox.enabled && skyShader !== null;
  const ambient = useMemo(() => {
    if (!settings.ambient.enabled) return null;
    const light = new AmbientLight(settings.ambient.color, settings.ambient.intensity);
    light.name = "xrift-scene-ambient";
    return light;
  }, [settings.ambient.color, settings.ambient.enabled, settings.ambient.intensity]);
  const skybox = useMemo(() => {
    if (hasOfficialSkybox) return null;
    if (!settings.skybox.enabled) return null;
    if (shaderDrawsSky && skyShader) {
      const geometry = createRuntimeSkyGeometry(settings.skybox.projection);
      const material = configureClassicShaderSkyMaterial(
        createClassicShaderMaterial(skyShader),
      );
      applySkyShaderDrivenUniforms(material, settings.skybox);
      const mesh = new Mesh(geometry, material);
      mesh.name = "xrift-scene-skybox";
      mesh.frustumCulled = false;
      mesh.renderOrder = -1;
      mesh.userData[XRIFT_SCENE_SKYBOX_USER_DATA_KEY] = true;
      if (settings.skybox.projection === "infinite") {
        mesh.scale.setScalar(XRIFT_INFINITE_SKY_RADIUS);
      } else {
        mesh.position.fromArray(settings.skybox.meshPosition);
        mesh.rotation.set(
          (settings.skybox.meshRotationDegrees[0] * Math.PI) / 180,
          (settings.skybox.meshRotationDegrees[1] * Math.PI) / 180,
          (settings.skybox.meshRotationDegrees[2] * Math.PI) / 180,
        );
        mesh.scale.fromArray(settings.skybox.meshScale);
      }
      return mesh;
    }
    if (settings.skybox.projection === "infinite" && skyTexture) return null;
    const geometry = createRuntimeSkyGeometry(settings.skybox.projection);
    const center =
      settings.skybox.projection === "infinite"
        ? ([0, 0, 0] as const)
        : settings.skybox.center;
    const material = new ShaderMaterial({
      side: BackSide,
      depthTest: false,
      depthWrite: false,
      vertexShader: RUNTIME_SKYBOX_VERTEX_SHADER,
      fragmentShader: RUNTIME_SKYBOX_FRAGMENT_SHADER,
      uniforms: {
        uTexture: { value: skyTexture },
        uHasTexture: { value: Boolean(skyTexture) },
        uTopColor: { value: new Color(settings.skybox.topColor) },
        uBottomColor: { value: new Color(settings.skybox.bottomColor) },
        uOffset: { value: settings.skybox.offset },
        uExponent: { value: settings.skybox.exponent },
        uExposure: { value: settings.skybox.exposure },
        uRotation: { value: (settings.skybox.rotationDegrees * Math.PI) / 180 },
        uCenter: { value: new Vector3(center[0], center[1], center[2]) },
      },
    });
    const mesh = new Mesh(geometry, material);
    mesh.name = "xrift-scene-skybox";
    mesh.frustumCulled = false;
    mesh.renderOrder = -1;
    mesh.userData[XRIFT_SCENE_SKYBOX_USER_DATA_KEY] = true;
    if (settings.skybox.projection === "infinite") {
      mesh.scale.setScalar(XRIFT_INFINITE_SKY_RADIUS);
    } else {
      mesh.position.fromArray(settings.skybox.meshPosition);
      mesh.rotation.set(
        (settings.skybox.meshRotationDegrees[0] * Math.PI) / 180,
        (settings.skybox.meshRotationDegrees[1] * Math.PI) / 180,
        (settings.skybox.meshRotationDegrees[2] * Math.PI) / 180,
      );
      mesh.scale.fromArray(settings.skybox.meshScale);
    }
    return mesh;
  }, [
    hasOfficialSkybox,
    shaderDrawsSky,
    skyShader,
    skyTexture,
    settings.skybox.bottomColor,
    settings.skybox.center,
    settings.skybox.enabled,
    settings.skybox.exponent,
    settings.skybox.exposure,
    settings.skybox.meshPosition,
    settings.skybox.meshRotationDegrees,
    settings.skybox.meshScale,
    settings.skybox.offset,
    settings.skybox.projection,
    settings.skybox.rotationDegrees,
    settings.skybox.topColor,
  ]);
  const cameraWorldPosition = useMemo(() => new Vector3(), []);
  const localSkyPosition = useMemo(() => new Vector3(), []);
  const parentSkyScale = useMemo(() => new Vector3(), []);

  useEffect(() => {
    const previousFog = scene.fog;
    const previousBackground = scene.background;
    const previousBackgroundIntensity = scene.backgroundIntensity;
    const previousBackgroundRotation = scene.backgroundRotation.clone();
    const previousEnvironment = scene.environment;
    const previousEnvironmentIntensity = scene.environmentIntensity;
    const previousEnvironmentRotation = scene.environmentRotation.clone();
    const typedCamera = camera as PerspectiveCamera;
    const previousCamera = {
      near: typedCamera.near,
      far: typedCamera.far,
      fov: typedCamera.fov,
    };
    const rotationRadians = (settings.skybox.rotationDegrees * Math.PI) / 180;
    if (settings.fog.enabled) {
      scene.fog = new Fog(settings.fog.color, settings.fog.near, settings.fog.far);
    } else {
      scene.fog = null;
    }
    if (camera instanceof PerspectiveCamera) {
      typedCamera.near = settings.camera.near;
      typedCamera.far = settings.camera.far;
      typedCamera.fov = settings.camera.fov;
      typedCamera.updateProjectionMatrix();
    }
    if (
      !hasOfficialSkybox &&
      settings.skybox.enabled &&
      !shaderDrawsSky &&
      settings.skybox.projection === "infinite" &&
      skyTexture
    ) {
      scene.background = skyTexture;
      scene.backgroundIntensity = settings.skybox.exposure;
      scene.backgroundRotation.set(0, rotationRadians, 0);
    }
    if (skyTexture && settings.skybox.iblEnabled) {
      scene.environment = skyTexture;
      scene.environmentIntensity = settings.skybox.exposure;
      scene.environmentRotation.set(0, rotationRadians, 0);
    } else {
      // Clear any host-provided default environment when Studio authored IBL
      // off or without a sky texture, matching Edit and Play.
      scene.environment = null;
    }
    return () => {
      scene.fog = previousFog;
      scene.background = previousBackground;
      scene.backgroundIntensity = previousBackgroundIntensity;
      scene.backgroundRotation.copy(previousBackgroundRotation);
      scene.environment = previousEnvironment;
      scene.environmentIntensity = previousEnvironmentIntensity;
      scene.environmentRotation.copy(previousEnvironmentRotation);
      if (camera instanceof PerspectiveCamera) {
        typedCamera.near = previousCamera.near;
        typedCamera.far = previousCamera.far;
        typedCamera.fov = previousCamera.fov;
        typedCamera.updateProjectionMatrix();
      }
    };
  }, [camera, hasOfficialSkybox, scene, settings, shaderDrawsSky, skyTexture]);

  useLayoutEffect(() => {
    if (!skybox || settings.skybox.projection !== "infinite") return;
    syncInfiniteSkyMeshPosition(
      skybox,
      camera,
      cameraWorldPosition,
      localSkyPosition,
    );
    fitInfiniteSkyMeshScale(
      skybox,
      camera,
      parentSkyScale,
      XRIFT_INFINITE_SKY_RADIUS,
    );
  }, [
    camera,
    cameraWorldPosition,
    localSkyPosition,
    parentSkyScale,
    settings.skybox.projection,
    skybox,
  ]);

  useFrame(({ clock }) => {
    if (!skybox) return;
    if (settings.skybox.projection === "infinite") {
      syncInfiniteSkyMeshPosition(
        skybox,
        camera,
        cameraWorldPosition,
        localSkyPosition,
      );
      fitInfiniteSkyMeshScale(
        skybox,
        camera,
        parentSkyScale,
        XRIFT_INFINITE_SKY_RADIUS,
      );
    }
    if (skybox.material instanceof ShaderMaterial) {
      advanceMaterialTimeUniforms(skybox.material, clock.getElapsedTime());
    }
  });

  // Declared after the scene effect so cleanup restores scene.background and
  // scene.environment before disposing the cloned texture.
  useEffect(() => () => skyTexture?.dispose(), [skyTexture]);

  useEffect(
    () => () => {
      skybox?.geometry.dispose();
      if (skybox?.material instanceof ShaderMaterial) skybox.material.dispose();
    },
    [skybox],
  );

  return (
    <>
      {ambient ? <primitive object={ambient} /> : null}
      {skybox ? <primitive object={skybox} /> : null}
    </>
  );
}

function resolveRuntimeSceneEnvironmentSettings(
  value: unknown,
): RuntimeSceneEnvironmentSettings {
  const settings = isRecord(value) ? value : {};
  const skybox = isRecord(settings.skybox) ? settings.skybox : {};
  const fog = isRecord(settings.fog) ? settings.fog : {};
  const ambient = isRecord(settings.ambient) ? settings.ambient : {};
  const camera = isRecord(settings.camera) ? settings.camera : {};
  const imageAssetId =
    typeof skybox.imageAssetId === "string" && skybox.imageAssetId.trim()
      ? skybox.imageAssetId
      : undefined;
  const materialAssetId =
    typeof skybox.materialAssetId === "string" && skybox.materialAssetId.trim()
      ? skybox.materialAssetId
      : undefined;
  const near = numberOr(camera.near, 0.1, 0.0001);
  const far = Math.max(numberOr(camera.far, 2000, 0.0001), near + 0.0001);
  const fogNear = numberOr(fog.near, 120, 0);
  const fogFar = Math.max(numberOr(fog.far, 600, 0), fogNear + 0.001);
  const resolvedSkyboxEnabled = skybox.enabled === true;
  return {
    skybox: {
      enabled: resolvedSkyboxEnabled,
      iblEnabled:
        typeof skybox.iblEnabled === "boolean"
          ? skybox.iblEnabled
          : Boolean(imageAssetId && resolvedSkyboxEnabled),
      projection:
        skybox.projection === "box" || skybox.projection === "dome"
          ? skybox.projection
          : "infinite",
      ...(imageAssetId ? { imageAssetId } : {}),
      ...(materialAssetId ? { materialAssetId } : {}),
      topColor: colorOr(skybox.topColor, "#87ceeb"),
      bottomColor: colorOr(skybox.bottomColor, "#ffffff"),
      offset: numberOr(skybox.offset, 0, -Infinity),
      exponent: numberOr(skybox.exponent, 1, 0.01),
      rotationDegrees: numberOr(skybox.rotationDegrees, 0, -Infinity),
      flipY: skybox.flipY === true,
      exposure: numberOr(skybox.exposure, 1, 0),
      meshPosition: vec3Or(skybox.meshPosition, [0, 0, 0]),
      meshRotationDegrees: vec3Or(skybox.meshRotationDegrees, [0, 0, 0]),
      meshScale: vec3Or(skybox.meshScale, [100, 100, 100], 0.001),
      center: vec3Or(skybox.center, [0, 0.01, 0]),
    },
    fog: {
      enabled: fog.enabled !== false,
      color: colorOr(fog.color, "#18181b"),
      near: Math.min(fogNear, fogFar - 0.001),
      far: fogFar,
    },
    ambient: {
      enabled: ambient.enabled !== false,
      color: colorOr(ambient.color, "#ffffff"),
      intensity: numberOr(ambient.intensity, 0.55, 0),
    },
    camera: { near: Math.min(near, far - 0.0001), far, fov: numberOr(camera.fov, 46, 1) },
  };
}

function createRuntimeSkyGeometry(
  projection: RuntimeSceneEnvironmentSettings["skybox"]["projection"],
) {
  if (projection === "box") {
    const geometry = new BoxGeometry(1, 1, 1);
    geometry.translate(0, 0.5, 0);
    return geometry;
  }
  if (projection === "dome") {
    const geometry = new SphereGeometry(0.5, 50, 50);
    const position = geometry.attributes.position;
    if (!position) return geometry;
    const radius = 0.5;
    const bottomLimit = 0.1;
    const curvatureRadiusSquared = 0.95 * 0.95;
    for (let index = 0; index < position.count; index += 1) {
      const x = position.getX(index) / radius;
      let y = position.getY(index) / radius;
      const z = position.getZ(index) / radius;
      if (y < 0) {
        y *= 0.3;
        if (x * x + z * z < curvatureRadiusSquared) y = -bottomLimit;
      }
      position.setY(index, (y + bottomLimit) * radius);
    }
    position.needsUpdate = true;
    geometry.computeVertexNormals();
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
    return geometry;
  }
  return new SphereGeometry(1, 32, 20);
}

type RuntimeOfficialComponentTargets = {
  skyboxes: Object3D[];
  billboards: Object3D[];
  mirrors: Object3D[];
  leaves: RuntimeOfficialLeafTarget[];
};

type RuntimeOfficialWrapperComponent = Extract<
  XriftRuntimeComponent,
  { type: "xrift-component" }
>;

type RuntimeOfficialLeafTarget = {
  key: string;
  target: Object3D;
  components: RuntimeOfficialWrapperComponent[];
};

/**
 * Which `Grabbable` each Interaction Trigger listens to, read off the manifest.
 *
 * The same resolution Studio's Play and the generated code use, fed with the
 * manifest's own Entities, so a graph that answered a pick-up while authoring
 * answers the same pick-up here.
 */
function resolveRuntimeGrabSources(result: XriftLoadResult): XriftGrabSources {
  const scene = result.manifest.scenes[result.manifest.entryScene];
  return resolveXriftGrabSources(
    Object.values(scene?.entities ?? {}).map((entity) => ({
      id: entity.id,
      parentId: entity.parentId,
      grabbable: entity.components.some(
        (component) =>
          component.type === "xrift-component" &&
          component.enabled &&
          component.schemaId === "xrift.grabbable" &&
          // The official prop: a Grabbable switched off cannot be picked up,
          // so it is not what carries the Entities underneath it.
          component.properties.enabled !== false,
      ),
      graphs: entity.components.flatMap((component) =>
        component.type === "interaction-trigger" && component.enabled
          ? [component.graph]
          : [],
      ),
    })),
  );
}

function isEntityEffectivelyEnabled(
  entityId: string,
  scene: NonNullable<XriftRuntimeManifest["scenes"][string]>,
): boolean {
  const visited = new Set<string>();
  let currentId: string | null = entityId;
  while (currentId) {
    if (visited.has(currentId)) return false;
    visited.add(currentId);
    const entity: XriftRuntimeEntity | undefined = scene.entities[currentId];
    if (!entity || !entity.enabled) return false;
    currentId = entity.parentId;
  }
  return true;
}

function isObjectEffectivelyVisible(object: Object3D): boolean {
  let current: Object3D | null = object;
  while (current) {
    if (!current.visible) return false;
    current = current.parent;
  }
  return true;
}

function collectRuntimeOfficialComponentTargets(
  result: XriftLoadResult,
): RuntimeOfficialComponentTargets {
  const targets: RuntimeOfficialComponentTargets = {
    skyboxes: [],
    billboards: [],
    mirrors: [],
    leaves: collectRuntimeOfficialLeafTargets(result),
  };
  result.root.traverse((object) => {
    if (!isObjectEffectivelyVisible(object)) return;
    if (object.userData.xriftRuntimeSkybox === true) targets.skyboxes.push(object);
    if (object.userData.xriftRuntimeBillboardY === true) targets.billboards.push(object);
    if (object.userData.xriftMirrorProps) targets.mirrors.push(object);
  });
  return targets;
}

function collectRuntimeOfficialLeafTargets(
  result: XriftLoadResult,
): RuntimeOfficialLeafTarget[] {
  const scene = result.manifest.scenes[result.manifest.entryScene];
  if (!scene) return [];
  return Object.values(scene.entities).flatMap((entity) => {
    if (!isEntityEffectivelyEnabled(entity.id, scene)) return [];
    const target = result.entities.get(entity.id);
    if (!target) return [];
    const components = entity.components.filter(
      (component): component is RuntimeOfficialWrapperComponent =>
        component.type === "xrift-component" &&
        component.enabled &&
        isRuntimeOfficialLeafSchema(component.schemaId),
    );
    return components.length > 0
      ? [{ key: entity.id, target, components }]
      : [];
  });
}

/**
 * What a wrapper holds: the Entity's own content and its child Entities, moved
 * into one group the wrapper can take in. The loader builds them as Three.js
 * objects under the Entity, where no React element could enclose them.
 */
function prepareRuntimeWrapperVisualRoots(
  result: XriftLoadResult,
  modules: XriftRuntimeScriptModules | undefined,
): void {
  const scene = result.manifest.scenes[result.manifest.entryScene];
  if (!scene) return;
  for (const entity of Object.values(scene.entities)) {
    const target = result.entities.get(entity.id);
    if (!target) continue;
    const wraps = entity.components.some((component) => component.enabled && (
      (component.type === "xrift-component" &&
        isRuntimeOfficialWrapperSchema(component.schemaId)) ||
      (component.type === "script" &&
        isWrappingScriptModule(modules?.[component.scriptAssetId]))
    ));
    if (wraps) runtimeWrapperVisualRoot(target, entity.id);
  }
}

/** A Script whose `renderMode` is `"wrap"`, such as Vehicle or Seat. */
function isWrappingScriptModule(
  module: XriftRuntimeScriptModules[string] | undefined,
): boolean {
  return Boolean(
    module && isCompiledScript(module.default) && module.default.renderMode === "wrap",
  );
}

function runtimeWrapperVisualRoot(target: Object3D, entityId: string): Object3D {
  const existing = target.userData.xriftRuntimeOfficialVisualRoot;
  if (existing instanceof Object3D) return existing;
  const visual = new Group();
  visual.name = `official-wrapper-visual:${entityId}`;
  for (const child of [...target.children]) visual.add(child);
  target.add(visual);
  target.userData.xriftRuntimeOfficialVisualRoot = visual;
  return visual;
}

function XriftRuntimeOfficialComponentAdapters({
  result,
}: {
  result: XriftLoadResult;
}) {
  const camera = useThree((state) => state.camera);
  const targets = useMemo(
    () => collectRuntimeOfficialComponentTargets(result),
    [result],
  );
  const cameraWorldPosition = useMemo(() => new Vector3(), []);
  const targetWorldPosition = useMemo(() => new Vector3(), []);
  const virtualCameraPosition = useMemo(() => new Vector3(), []);
  const cameraForward = useMemo(() => new Vector3(), []);
  const parentPosition = useMemo(() => new Vector3(), []);
  const parentScale = useMemo(() => new Vector3(), []);
  const parentQuaternion = useMemo(() => new Quaternion(), []);
  const parentEuler = useMemo(() => new Euler(), []);

  useFrame(() => {
    for (const skybox of targets.skyboxes) {
      syncInfiniteSkyMeshPosition(
        skybox,
        camera,
        cameraWorldPosition,
        targetWorldPosition,
      );
      fitInfiniteSkyMeshScale(skybox, camera, parentScale, 500, 500);
    }

    camera.updateWorldMatrix(true, false);
    cameraWorldPosition.setFromMatrixPosition(camera.matrixWorld);
    for (const billboard of targets.billboards) {
      billboard.getWorldPosition(targetWorldPosition);
      let referencePosition = cameraWorldPosition;
      const dx = cameraWorldPosition.x - targetWorldPosition.x;
      const dz = cameraWorldPosition.z - targetWorldPosition.z;
      if (dx * dx + dz * dz < 0.01) {
        camera.getWorldDirection(cameraForward);
        cameraForward.y = 0;
        if (cameraForward.lengthSq() < 0.01) continue;
        virtualCameraPosition
          .copy(cameraWorldPosition)
          .addScaledVector(cameraForward.normalize(), 1);
        referencePosition = virtualCameraPosition;
      }
      const worldRotationY = Math.atan2(
        referencePosition.x - targetWorldPosition.x,
        referencePosition.z - targetWorldPosition.z,
      );
      if (billboard.parent) {
        billboard.parent.updateWorldMatrix(true, false);
        billboard.parent.matrixWorld.decompose(
          parentPosition,
          parentQuaternion,
          parentScale,
        );
        parentEuler.setFromQuaternion(parentQuaternion, "YXZ");
        billboard.rotation.y = worldRotationY - parentEuler.y;
      } else {
        billboard.rotation.y = worldRotationY;
      }
    }

  });
  return (
    <>
      {targets.mirrors.map((anchor) => (
        <Fragment key={anchor.uuid}>
          {createPortal(<Mirror {...(anchor.userData.xriftMirrorProps as MirrorProps)} />, anchor)}
        </Fragment>
      ))}
      {targets.leaves.map((target) => (
        <Fragment key={`leaf:${target.key}`}>
          {createPortal(
            <XriftRuntimeOfficialLeaves components={target.components} />,
            target.target,
          )}
        </Fragment>
      ))}
    </>
  );
}

/*
 * The official Components XRift keys by an id, as one placement renders them.
 *
 * An Item placed twice is the same upload twice, with every authored id in
 * both. XRift keys a grab, a seat, a screen and a board's state by those ids,
 * so each one is given its placement's id in front, and a callback reports as
 * that placement. A world is not placed and is rendered as it was written.
 *
 * The compiler builds the same list for generated code from the Component
 * registry: every string field marked unique within the Scene.
 */
const Interactable = withXriftPlacement(UnplacedInteractable, "id");
const Grabbable = withXriftPlacement(UnplacedGrabbable, "id");
const Seat = withXriftPlacement(UnplacedSeat, "id");
const TextInput = withXriftPlacement(UnplacedTextInput, "id");
const VideoScreen = withXriftPlacement(UnplacedVideoScreen, "id");
const VideoPlayer = withXriftPlacement(UnplacedVideoPlayer, "id");
const LiveVideoPlayer = withXriftPlacement(UnplacedLiveVideoPlayer, "id");
const ScreenShareDisplay = withXriftPlacement(UnplacedScreenShareDisplay, "id");
const TagBoard = withXriftPlacement(UnplacedTagBoard, "instanceStateKey");
const EntryLogBoard = withXriftPlacement(UnplacedEntryLogBoard, "stateNamespace");

function XriftRuntimeOfficialWrappers({
  components,
  entityId,
  grabUsage,
  children,
}: {
  components: readonly RuntimeOfficialWrapperComponent[];
  /** Whose interaction this is, so a press reaches that Entity's graphs. */
  entityId: string;
  /** What the graphs listening to this Entity's Grabbable need from it. */
  grabUsage?: XriftGrabEventUsage;
  /** The Entity's content, with any Script that wraps it. */
  children: ReactNode;
}) {
  const [grabbableTransforms, setGrabbableTransforms] = useState<
    Record<string, GrabbableProps["transform"]>
  >(() =>
    Object.fromEntries(
      components
        .filter((component) => component.schemaId === "xrift.grabbable")
        .map((component) => [
          stringOr(component.properties.id, component.id),
          parseRuntimeGrabbableTransform(component.properties.transform),
        ]),
    ),
  );
  const [textValues, setTextValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      components
        .filter((component) => component.schemaId === "xrift.text-input")
        .map((component) => [
          stringOr(component.properties.id, component.id),
          stringOr(component.properties.value, ""),
        ]),
    ),
  );

  const content = components.reduceRight<ReactNode>(
    (children, component) => {
      const properties = component.properties;
      if (component.schemaId === "xrift.interactable") {
        const props: Omit<InteractableProps, "children" | "onInteract"> = {
          id: stringOr(properties.id, component.id),
          type: "button",
          interactionText:
            typeof properties.interactionText === "string"
              ? properties.interactionText
              : undefined,
          enabled: booleanOr(properties.enabled, true),
        };
        return (
          <Interactable
            {...props}
            // The press has to reach the Entity's own graphs. Without this the
            // published world had an Interactable that registered, highlighted
            // under the crosshair, and then did nothing - the same silence
            // Studio's Play had before it grew a host.
            onInteract={() => emitXriftInteraction(entityId)}
          >
            {children}
          </Interactable>
        );
      }
      if (component.schemaId === "xrift.grabbable") {
        const id = stringOr(properties.id, component.id);
        const props: Omit<GrabbableProps, "children" | "onMove"> = {
          id,
          transform:
            grabbableTransforms[id] ??
            parseRuntimeGrabbableTransform(properties.transform),
          sync: booleanOr(properties.sync, true),
          enabled: booleanOr(properties.enabled, true),
        };
        return (
          <Grabbable
            {...props}
            onMove={(next) =>
              setGrabbableTransforms((current) => ({
                ...current,
                [id]: {
                  ...(current[id] ??
                    parseRuntimeGrabbableTransform(properties.transform)),
                  ...next,
                },
              }))
            }
            // Only what a graph asked for. `onUseStart` / `onUseEnd` in
            // particular are a statement to the platform - it offers「使う」on
            // a held object when either is present - so they are passed only
            // when a graph actually answers them.
            {...(grabUsage?.hold
              ? {
                  onGrab: (event) => emitXriftGrabHold(entityId, "grab", event),
                  onRelease: (event) =>
                    emitXriftGrabHold(entityId, "release", event),
                }
              : {})}
            {...(grabUsage?.use
              ? {
                  onUseStart: () => emitXriftInteraction(entityId, "use-start"),
                  onUseEnd: () => emitXriftInteraction(entityId, "use-end"),
                }
              : {})}
          >
            {children}
          </Grabbable>
        );
      }
      if (component.schemaId === "xrift.seat") {
        const props = properties as unknown as Omit<SeatProps, "children">;
        return <Seat {...props}>{children}</Seat>;
      }
      if (component.schemaId === "xrift.text-input") {
        const id = stringOr(properties.id, component.id);
        const props: Omit<TextInputProps, "children" | "onSubmit"> = {
          id,
          placeholder:
            typeof properties.placeholder === "string"
              ? properties.placeholder
              : undefined,
          maxLength:
            typeof properties.maxLength === "number" &&
            Number.isFinite(properties.maxLength)
              ? properties.maxLength
              : undefined,
          value: textValues[id] ?? stringOr(properties.value, ""),
          interactionText:
            typeof properties.interactionText === "string"
              ? properties.interactionText
              : undefined,
          disabled: booleanOr(properties.disabled, false),
        };
        return (
          <TextInput
            {...props}
            onSubmit={(value) =>
              setTextValues((current) => ({ ...current, [id]: value }))
            }
          >
            {children}
          </TextInput>
        );
      }
      return children;
    },
    children,
  );
  return content;
}

function isRuntimeOfficialWrapperSchema(schemaId: string): boolean {
  return (
    schemaId === "xrift.interactable" ||
    schemaId === "xrift.grabbable" ||
    schemaId === "xrift.seat" ||
    schemaId === "xrift.text-input"
  );
}

function isRuntimeOfficialLeafSchema(schemaId: string): boolean {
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

function XriftRuntimeOfficialLeaves({
  components,
}: {
  components: readonly RuntimeOfficialWrapperComponent[];
}) {
  return (
    <>
      {components.map((component) => {
        const properties = component.properties;
        switch (component.schemaId) {
          case "xrift.item": {
            const itemProps = properties as unknown as ItemProps;
            return (
              <XriftPlacedItemBoundary
                key={`${component.id}:${String(itemProps.itemId)}`}
                itemId={String(itemProps.itemId)}
              >
                <Item {...itemProps} />
              </XriftPlacedItemBoundary>
            );
          };
          case "xrift.video-screen":
            return (
              <VideoScreen
                key={component.id}
                {...(properties as unknown as VideoScreenProps)}
              />
            );
          case "xrift.video-player":
            return (
              <VideoPlayer
                key={component.id}
                {...(properties as unknown as VideoPlayerProps)}
              />
            );
          case "xrift.live-video-player":
            return (
              <LiveVideoPlayer
                key={component.id}
                {...(properties as unknown as ComponentProps<typeof LiveVideoPlayer>)}
              />
            );
          case "xrift.video-180-sphere":
            return (
              <Video180Sphere
                key={component.id}
                {...(properties as unknown as Video180SphereProps)}
              />
            );
          case "xrift.screen-share-display":
            return (
              <ScreenShareDisplay
                key={component.id}
                {...(properties as unknown as ScreenShareDisplayProps)}
              />
            );
          case "xrift.tag-board":
            return (
              <TagBoard
                key={component.id}
                {...(properties as unknown as TagBoardProps)}
              />
            );
          case "xrift.entry-log-board":
            return (
              <EntryLogBoard
                key={component.id}
                {...(properties as unknown as EntryLogBoardProps)}
              />
            );
          case "xrift.portal": {
            const portalProps = properties as unknown as PortalProps;
            return "worldId" in portalProps &&
              typeof portalProps.worldId === "string" ? (
              <Portal
                key={component.id}
                {...portalProps}
                worldId={portalProps.worldId}
              />
            ) : (
              <Portal
                key={component.id}
                {...portalProps}
                instanceId={
                  (portalProps as { instanceId?: string }).instanceId ?? ""
                }
              />
            );
          }
          default:
            return null;
        }
      })}
    </>
  );
}

function parseRuntimeGrabbableTransform(
  value: unknown,
): GrabbableProps["transform"] {
  const transform = isRecord(value) ? value : {};
  const position = objectVec3(transform.position, { x: 0, y: 0, z: 0 });
  const rotation = objectVec3(transform.rotation, { x: 0, y: 0, z: 0 });
  const scale =
    typeof transform.scale === "number" && Number.isFinite(transform.scale)
      ? transform.scale
      : 1;
  return { position, rotation, scale };
}

function objectVec3(
  value: unknown,
  fallback: { x: number; y: number; z: number },
): { x: number; y: number; z: number } {
  const object = isRecord(value) ? value : {};
  return {
    x: typeof object.x === "number" && Number.isFinite(object.x) ? object.x : fallback.x,
    y: typeof object.y === "number" && Number.isFinite(object.y) ? object.y : fallback.y,
    z: typeof object.z === "number" && Number.isFinite(object.z) ? object.z : fallback.z,
  };
}

function colorOr(value: unknown, fallback: string): string {
  return typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value)
    ? value
    : fallback;
}

function stringOr(value: unknown, fallback: string): string {
  return typeof value === "string" ? value : fallback;
}

function booleanOr(value: unknown, fallback: boolean): boolean {
  return typeof value === "boolean" ? value : fallback;
}

/**
 * Runs the Scene's Interaction Trigger graphs.
 *
 * `runtime.json` used to be data with no behaviour: the compiler refused to
 * stage a Scene with a trigger, because the manifest could carry the graph but
 * nothing on this side read it, and publishing a world whose buttons silently
 * did nothing was worse than refusing. This is the other half - the graph runs
 * here exactly as it runs in Studio's Play, through the same component.
 *
 * The Scene and player bridges are mounted alongside, once, because a graph's
 * actions reach them by looking on the Three.js scene: without them a graph
 * that fades the screen or teleports the player would find nothing there.
 *
 * Each trigger is mounted on its Entity through a portal, so the object it
 * searches from comes from `XriftRuntimeScope` and not from the renderer.
 *
 * An Item carries no Scene bridge. Fog, the sky, exposure and the camera are
 * the world's, so a Scene action in an Item's graph finds nothing to write to
 * once the Item is placed, and the world it sits in keeps its own look. The
 * player and the room's shared state are not the world's settings, and an
 * Item's graph still reaches them.
 *
 * The Scene bridge is handed the sky images the graphs name, as the generated
 * world hands them over. Without them「Skyboxの画像を切り替える」asked for an
 * image the bridge had never heard of, and the sky stayed as it was.
 */
function XriftRuntimeInteractionTriggers({
  result,
  ownsWorldSettings,
}: {
  result: XriftLoadResult;
  ownsWorldSettings: boolean;
}) {
  const scene = result.manifest.scenes[result.manifest.entryScene];
  const triggers = useMemo(() => {
    if (!scene) return [];
    const grabSources = resolveRuntimeGrabSources(result);
    return Object.values(scene.entities).flatMap((entity) => {
      if (!isEntityEffectivelyEnabled(entity.id, scene)) return [];
      const target = result.entities.get(entity.id);
      if (!target) return [];
      const grabEntityId = grabSources.sourceByEntity.get(entity.id);
      return entity.components.flatMap((component, order) => {
        if (component.type !== "interaction-trigger" || !component.enabled) {
          return [];
        }
        return [
          <Fragment key={`${entity.id}:${component.id}`}>{createPortal(
            <XriftInteractionTriggerRuntime
              key={`${entity.id}:${component.id}`}
              entityId={entity.id}
              {...(grabEntityId ? { grabEntityId } : {})}
              graph={component.graph}
              componentId={component.id}
              order={order}
            />,
            target,
          )}</Fragment>,
        ];
      });
    });
  }, [result, scene]);
  const skyAssets = useMemo(() => runtimeTriggerSkyAssets(result), [result]);
  if (triggers.length === 0) return null;
  return (
    <>
      {ownsWorldSettings ? <XriftSceneRuntime assets={skyAssets} /> : null}
      <XriftPlayerRuntime />
      <XriftInstanceStateRuntime />
      {triggers}
    </>
  );
}

/**
 * Runs the Scene's Script Components through the host Studio's Play uses, and
 * mounts the official Components that wrap an Entity's content.
 *
 * The modules come from the world's entry, which imports each one statically;
 * the manifest contributes only which Entity runs which script, in what order
 * and with which values. Order follows the same walk as Play and the generated
 * world: Entity hierarchy first, then Component order inside an Entity.
 *
 * A wrapper, an official one such as Seat or a Script whose `renderMode` is
 * `"wrap"` such as Vehicle, holds the Entity's content and every child Entity.
 * Each is mounted inside its nearest wrapping ancestor, as Play and the
 * generated world nest them in JSX, so a Seat inside a Vehicle finds that
 * Vehicle through React context. Official wrappers enclose the Entity's
 * wrapping Scripts, as they do in Play.
 */
function XriftRuntimeWrappersAndScripts({
  result,
  modules,
  ownsWorldSettings,
}: {
  result: XriftLoadResult;
  modules: XriftRuntimeScriptModules | undefined;
  ownsWorldSettings: boolean;
}) {
  const scene = result.manifest.scenes[result.manifest.entryScene];
  const plan = useMemo(() => {
    const mounted: ReactNode[] = [];
    let scriptCount = 0;
    if (!scene) return { mounted, scriptCount };
    const urls = runtimeScriptAssetUrls(result);
    const grabSources = resolveRuntimeGrabSources(result);
    const resolveEntity = (entityId: string) => result.entities.get(entityId) ?? null;
    const visited = new Set<string>();
    const visit = (entityId: string, scope: ReactNode[], active: boolean) => {
      const entity = scene.entities[entityId];
      if (!entity || visited.has(entityId)) return;
      visited.add(entityId);
      const target = result.entities.get(entity.id);
      // A disabled Entity runs no Script, with its subtree, as the generated
      // world leaves it out of its JSX. Official wrappers keep mounting on the
      // hidden Entity the loader still builds, as they did before Scripts
      // could wrap.
      const enabled = active && entity.enabled;
      const official = target
        ? entity.components.filter(
          (component): component is RuntimeOfficialWrapperComponent =>
            component.type === "xrift-component" &&
            component.enabled &&
            isRuntimeOfficialWrapperSchema(component.schemaId),
        )
        : [];
      const wrapping: ReactElement[] = [];
      const appended: ReactElement[] = [];
      if (enabled && target && modules) {
        for (const component of entity.components) {
          if (component.type !== "script" || !component.enabled) continue;
          const module = modules[component.scriptAssetId];
          if (!module || !isCompiledScript(module.default)) continue;
          const render = typeof module.Render === "function"
            ? (module.Render as ComponentType<ScriptRenderProps>)
            : undefined;
          // Only the Assets this Component declares, as Play and the generated
          // world hand them out.
          const descriptors = new Map<string, ScriptAssetRuntimeDescriptor>();
          for (const assetId of component.assetReferences) {
            const url = urls.get(assetId);
            if (!url) continue;
            const textureDefaults = component.assetTextureDefaults?.[assetId];
            descriptors.set(assetId, textureDefaults ? { url, textureDefaults } : { url });
          }
          const host = (
            <XriftScriptHost
              key={`${entity.id}:${component.id}`}
              script={module.default}
              {...(render ? { render } : {})}
              properties={component.properties}
              entityId={entity.id}
              entityName={entity.name}
              componentId={component.id}
              order={scriptCount}
              assetReferences={[...component.assetReferences].sort()}
              entityReferences={[...component.entityReferences].sort()}
              resolveAsset={(assetId) => descriptors.get(assetId) ?? null}
              resolveAssetUrl={(assetId) => descriptors.get(assetId)?.url ?? null}
              resolveEntity={resolveEntity}
            />
          );
          scriptCount += 1;
          (module.default.renderMode === "wrap" ? wrapping : appended).push(host);
        }
      }
      let inner = scope;
      if (target && (official.length > 0 || wrapping.length > 0)) {
        const visual = runtimeWrapperVisualRoot(target, entity.id);
        const held: ReactNode[] = [];
        inner = held;
        scope.push(
          <Fragment key={`wrap:${entity.id}`}>{createPortal(
            <XriftRuntimeEntityWrapper
              entityId={entity.id}
              official={official}
              grabUsage={grabSources.usageBySource.get(entity.id)}
              scripts={wrapping}
            >
              <primitive object={visual} />
              {held}
            </XriftRuntimeEntityWrapper>,
            target,
          )}</Fragment>,
        );
      }
      if (target) {
        for (const host of appended) {
          inner.push(<Fragment key={host.key}>{createPortal(host, target)}</Fragment>);
        }
      }
      for (const childId of entity.children) visit(childId, inner, enabled);
    };
    for (const rootId of scene.rootEntityIds) visit(rootId, mounted, true);
    return { mounted, scriptCount };
  }, [modules, result, scene]);
  // The generated world marks its root the same way, so a script that looks
  // for its own world instance finds this one and never a neighbour's.
  useLayoutEffect(() => {
    if (plan.scriptCount === 0) return;
    const previous = result.root.userData.xriftScriptScope;
    result.root.userData.xriftScriptScope = true;
    return () => {
      result.root.userData.xriftScriptScope = previous;
    };
  }, [plan.scriptCount, result]);
  if (plan.mounted.length === 0) return null;
  if (plan.scriptCount === 0) return <>{plan.mounted}</>;
  // A Script can switch the Scene's look through the same bridge a graph
  // uses; the trigger adapter already mounts it when the Scene has one. An
  // Item mounts none, for the reason its graphs get none.
  const mountsSceneRuntime = ownsWorldSettings && !mountsInteractionTriggers(result);
  return (
    <XriftScriptRoot assetBaseUrl={result.assetBaseUrl.toString()}>
      {mountsSceneRuntime ? <XriftSceneRuntime /> : null}
      {plan.mounted}
    </XriftScriptRoot>
  );
}

/**
 * One Entity's wrappers around what it holds: its official wrappers outside,
 * then its wrapping Scripts in Component order, the first outermost.
 */
function XriftRuntimeEntityWrapper({
  entityId,
  official,
  grabUsage,
  scripts,
  children,
}: {
  entityId: string;
  official: readonly RuntimeOfficialWrapperComponent[];
  /** What the graphs listening to this Entity's Grabbable need from it. */
  grabUsage?: XriftGrabEventUsage;
  scripts: readonly ReactElement[];
  children: ReactNode;
}) {
  const wrapped = scripts.reduceRight<ReactNode>(
    (content, host) => cloneElement(host, undefined, content),
    children,
  );
  return official.length > 0 ? (
    <XriftRuntimeOfficialWrappers
      components={official}
      entityId={entityId}
      grabUsage={grabUsage}
    >
      {wrapped}
    </XriftRuntimeOfficialWrappers>
  ) : wrapped;
}

/**
 * Whether `XriftRuntimeInteractionTriggers` mounts anything, and with it the
 * Scene runtime. The same filter as that adapter: an enabled trigger on an
 * Entity the loader built.
 */
function mountsInteractionTriggers(result: XriftLoadResult): boolean {
  const scene = result.manifest.scenes[result.manifest.entryScene];
  return Boolean(scene && Object.values(scene.entities).some((entity) =>
    result.entities.has(entity.id) &&
    entity.components.some((component) =>
      component.type === "interaction-trigger" && component.enabled)));
}

/**
 * The sky images this Scene's graphs can switch to, ready for the Scene bridge.
 *
 * Only what an enabled trigger names in `assetReferences`, which is what the
 * compiler derives from the graph and what the generated world hands over.
 * `flipY` is the Asset's own import setting, as the manifest carries it: the
 * Scene's flip belongs to the authored sky and not to a swapped-in one.
 */
function runtimeTriggerSkyAssets(
  result: XriftLoadResult,
): Readonly<Record<string, XriftSceneRuntimeAsset>> {
  const assets: Record<string, XriftSceneRuntimeAsset> = {};
  const scene = result.manifest.scenes[result.manifest.entryScene];
  if (!scene) return assets;
  for (const entity of Object.values(scene.entities)) {
    for (const component of entity.components) {
      if (component.type !== "interaction-trigger" || !component.enabled) continue;
      for (const assetId of component.assetReferences ?? []) {
        const asset = result.manifest.assets[assetId];
        if (!asset || (asset.kind !== "texture" && asset.kind !== "skybox")) continue;
        assets[assetId] = {
          url: new URL(asset.url, result.assetBaseUrl).toString(),
          ...(asset.sourceFormat ? { sourceFormat: asset.sourceFormat } : {}),
          flipY: asset.flipY,
          name: asset.name,
        };
      }
    }
  }
  return assets;
}

/** Each published Asset's absolute URL, resolved like every other Asset. */
function runtimeScriptAssetUrls(
  result: XriftLoadResult,
): ReadonlyMap<string, string> {
  const urls = new Map<string, string>();
  for (const asset of Object.values(result.manifest.assets)) {
    if (!("url" in asset) || typeof asset.url !== "string") continue;
    urls.set(asset.id, new URL(asset.url, result.assetBaseUrl).toString());
  }
  return urls;
}

function resolveRuntimeParticleAppearance(
  result: XriftLoadResult,
  properties: Record<string, unknown>,
): { color: Color | string; opacity: number; map: Texture | null } {
  const renderer = isRecord(properties.renderer) ? properties.renderer : {};
  const textureAssetId =
    typeof renderer.textureAssetId === "string" && renderer.textureAssetId.trim()
      ? renderer.textureAssetId
      : undefined;
  const map = textureAssetId ? result.textures.get(textureAssetId) ?? null : null;
  const materialAssetId =
    typeof renderer.materialAssetId === "string" && renderer.materialAssetId.trim()
      ? renderer.materialAssetId
      : undefined;
  const materialAsset = materialAssetId
    ? result.manifest.assets[materialAssetId]
    : undefined;
  if (materialAsset?.kind === "material") {
    const props = materialAsset.properties;
    const pbr = isRecord(props.pbrMetallicRoughness)
      ? props.pbrMetallicRoughness
      : undefined;
    const factor = pbr?.baseColorFactor;
    if (
      Array.isArray(factor) &&
      factor.length >= 3 &&
      factor.slice(0, 3).every((v) => typeof v === "number" && Number.isFinite(v))
    ) {
      const color = new Color().setRGB(
        factor[0] as number,
        factor[1] as number,
        factor[2] as number,
        SRGBColorSpace,
      );
      const opacity =
        typeof factor[3] === "number" && Number.isFinite(factor[3])
          ? factor[3]
          : typeof props.opacity === "number" && Number.isFinite(props.opacity)
            ? props.opacity
            : 1;
      return { color, opacity, map };
    }
    const color = typeof props.color === "string" ? props.color : "#ffffff";
    const opacity =
      typeof props.opacity === "number" && Number.isFinite(props.opacity)
        ? props.opacity
        : 1;
    return { color, opacity, map };
  }
  return { color: "#ffffff", opacity: 1, map };
}

function XriftRuntimeParticleAdapters({ result }: { result: XriftLoadResult }) {
  const portals = useMemo(() => {
    const scene = result.manifest.scenes[result.manifest.entryScene];
    if (!scene) return [];
    return Object.values(scene.entities).flatMap((entity) => {
      if (!isEntityEffectivelyEnabled(entity.id, scene)) return [];
      const target = result.entities.get(entity.id);
      if (!target) return [];
      return entity.components.flatMap((component) => {
        if (component.type !== "particle-emitter" || !component.enabled) {
          return [];
        }
        const asset = result.manifest.assets[component.particleAssetId];
        if (!asset || asset.kind !== "particle") return [];
        const config = parseRuntimeParticleConfig(asset.properties);
        if (!config) return [];
        const appearance = resolveRuntimeParticleAppearance(result, asset.properties);
        return [
          <Fragment key={`${entity.id}:${component.id}`}>{createPortal(
            <XriftScriptParticleEmitter
              key={`${entity.id}:${component.id}`}
              componentId={component.id}
              config={config}
              color={appearance.color}
              opacity={appearance.opacity}
              map={appearance.map}
            />,
            target,
          )}</Fragment>,
        ];
      });
    });
  }, [result]);
  return <>{portals}</>;
}

/**
 * Attaches runtime override bridges onto Light, Text, and Image objects loaded
 * by `XriftThreeLoader`, so Node Graphs and Scripts can read and update them in
 * browser-published worlds and items the same way they do in Play and Classic.
 */
function XriftRuntimeLightTextImageBridges({ result }: { result: XriftLoadResult }) {
  const invalidate = useThree((state) => state.invalidate);
  const entries = useMemo(() => {
    const scene = result.manifest.scenes[result.manifest.entryScene];
    const lightComponents = new Map<
      string,
      Extract<XriftRuntimeComponent, { type: "light" }>
    >();
    if (scene) {
      for (const entity of Object.values(scene.entities)) {
        for (const component of entity.components) {
          if (component.type === "light") {
            lightComponents.set(component.id, component);
          }
        }
      }
    }
    const lights: Array<{
      light: Light;
      bridge: XriftLightRuntimeBridge;
      baked: boolean;
      appliedRevision: number;
    }> = [];
    const texts: Array<{
      panel: XriftTextPanelObject;
      bridge: XriftTextRuntimeBridge;
      baseConfig: XriftTextPanelConfig;
      backgroundTexture: Texture | null;
      appliedRevision: number;
    }> = [];
    const images: Array<{
      quad: XriftImageQuadObject;
      bridge: XriftImageRuntimeBridge;
      baseConfig: XriftImageQuadConfig;
      texture: Texture | null;
      appliedRevision: number;
    }> = [];

    result.root.traverse((object) => {
      const componentId = object.userData.xriftStudioComponentId;
      if (typeof componentId !== "string" || !componentId) return;
      if (object instanceof Light) {
        const component = lightComponents.get(componentId);
        if (!component) return;
        const baked = Boolean(
          (component as { bakeMode?: unknown }).bakeMode === "baked" ||
            (component as { baked?: unknown }).baked === true ||
            (component as { lightBakeMode?: unknown }).lightBakeMode === "baked",
        );
        if (baked) object.visible = false;
        const bridge = createXriftLightRuntimeBridge({
          componentId,
          lightType: component.lightType,
          enabled: component.enabled,
          color: component.color,
          intensity: component.intensity,
          ...(component.lightType === "point" || component.lightType === "spot"
            ? { distance: component.distance ?? 0 }
            : {}),
        });
        lights.push({ light: object, bridge, baked, appliedRevision: bridge.read().revision });
        return;
      }
      if (object instanceof XriftTextPanelObject) {
        const baseConfig = object.userData.xriftRuntimeTextConfig as
          | XriftTextPanelConfig
          | undefined;
        if (!baseConfig) return;
        const backgroundTexture =
          (object.userData.xriftRuntimeTextBackgroundTexture as Texture | null | undefined) ??
          null;
        const bridge = createXriftTextRuntimeBridge(componentId);
        texts.push({
          panel: object,
          bridge,
          baseConfig,
          backgroundTexture,
          appliedRevision: bridge.read().revision,
        });
        return;
      }
      if (object instanceof XriftImageQuadObject) {
        const baseConfig = object.userData.xriftRuntimeImageConfig as
          | XriftImageQuadConfig
          | undefined;
        if (!baseConfig) return;
        const texture =
          (object.userData.xriftRuntimeImageTexture as Texture | null | undefined) ??
          null;
        const bridge = createXriftImageRuntimeBridge(componentId);
        images.push({
          quad: object,
          bridge,
          baseConfig,
          texture,
          appliedRevision: bridge.read().revision,
        });
      }
    });
    return { lights, texts, images };
  }, [result]);

  useLayoutEffect(() => {
    for (const entry of entries.lights) {
      (entry.light.userData as Record<string, unknown>)[
        XRIFT_LIGHT_RUNTIME_USER_DATA_KEY
      ] = entry.bridge;
    }
    for (const entry of entries.texts) {
      (entry.panel.userData as Record<string, unknown>)[
        XRIFT_TEXT_RUNTIME_USER_DATA_KEY
      ] = entry.bridge;
    }
    for (const entry of entries.images) {
      (entry.quad.userData as Record<string, unknown>)[
        XRIFT_IMAGE_RUNTIME_USER_DATA_KEY
      ] = entry.bridge;
    }
    return () => {
      for (const entry of entries.lights) {
        const holder = entry.light.userData as Record<string, unknown>;
        if (holder[XRIFT_LIGHT_RUNTIME_USER_DATA_KEY] === entry.bridge) {
          delete holder[XRIFT_LIGHT_RUNTIME_USER_DATA_KEY];
        }
      }
      for (const entry of entries.texts) {
        const holder = entry.panel.userData as Record<string, unknown>;
        if (holder[XRIFT_TEXT_RUNTIME_USER_DATA_KEY] === entry.bridge) {
          delete holder[XRIFT_TEXT_RUNTIME_USER_DATA_KEY];
        }
      }
      for (const entry of entries.images) {
        const holder = entry.quad.userData as Record<string, unknown>;
        if (holder[XRIFT_IMAGE_RUNTIME_USER_DATA_KEY] === entry.bridge) {
          delete holder[XRIFT_IMAGE_RUNTIME_USER_DATA_KEY];
        }
      }
    };
  }, [entries]);

  useFrame(() => {
    let changed = false;
    for (const entry of entries.lights) {
      const state = entry.bridge.read();
      if (entry.appliedRevision === state.revision) continue;
      entry.appliedRevision = state.revision;
      applyLightRuntimeState(entry.light, state, entry.baked);
      changed = true;
    }
    for (const entry of entries.texts) {
      const state = entry.bridge.read();
      if (entry.appliedRevision === state.revision) continue;
      entry.appliedRevision = state.revision;
      entry.panel.update(
        applyXriftTextRuntimeOverrides(entry.baseConfig, state.overrides),
        entry.backgroundTexture,
      );
      entry.panel.visible = state.enabled ?? true;
      changed = true;
    }
    for (const entry of entries.images) {
      const state = entry.bridge.read();
      if (entry.appliedRevision === state.revision) continue;
      entry.appliedRevision = state.revision;
      entry.quad.update(
        applyXriftImageRuntimeOverrides(entry.baseConfig, state.overrides),
        entry.texture,
        false,
      );
      entry.quad.visible = state.enabled ?? true;
      changed = true;
    }
    if (changed) invalidate();
  });

  return null;
}

function XriftRuntimeAudioAdapters({ result }: { result: XriftLoadResult }) {
  const portals = useMemo(() => {
    const scene = result.manifest.scenes[result.manifest.entryScene];
    if (!scene) return [];
    return Object.values(scene.entities).flatMap((entity) => {
      if (!isEntityEffectivelyEnabled(entity.id, scene)) return [];
      const target = result.entities.get(entity.id);
      if (!target) return [];
      return entity.components.flatMap((component) => {
        if (component.type !== "audio-source") return [];
        const asset = component.audioAssetId
          ? result.manifest.assets[component.audioAssetId]
          : undefined;
        if (!asset || asset.kind !== "audio") return [];
        return [
          <Fragment key={`${entity.id}:${component.id}`}>{createPortal(
            <XriftAudioSource
              key={`${entity.id}:${component.id}`}
              componentId={component.id}
              audioAssetId={asset.id}
              assetUrl={new URL(asset.url, result.assetBaseUrl).toString()}
              sourceStatus="available"
              enabled={component.enabled}
              volume={numberOr(component.volume, 1, 0)}
              loop={component.loop}
              autoplay={component.autoplay}
              spatial={component.spatial}
              refDistance={numberOr(component.refDistance, 1, 0)}
              rolloffFactor={numberOr(component.rolloffFactor, 1, 0)}
              maxDistance={numberOr(component.maxDistance, 10000, 0)}
            />,
            target,
          )}</Fragment>,
        ];
      });
    });
  }, [result]);
  return <>{portals}</>;
}

function parseRuntimeParticleConfig(
  value: Record<string, unknown>,
): XriftParticleConfig | null {
  const range = (
    candidate: unknown,
    fallback: [number, number],
    minValue = -Infinity,
    sort = false,
  ) => {
    if (!isRecord(candidate)) return { min: fallback[0], max: fallback[1] };
    const first = numberOr(candidate.min, fallback[0], minValue);
    const second = numberOr(candidate.max, fallback[1], minValue);
    return sort && first > second
      ? { min: second, max: first }
      : { min: first, max: second };
  };
  const vec3 = (candidate: unknown, fallback: [number, number, number]) =>
    vec3Or(candidate, fallback);
  const color4 = (candidate: unknown, fallback: [number, number, number, number]) =>
    Array.isArray(candidate) &&
    candidate.length === 4 &&
    candidate.every(
      (entry) => typeof entry === "number" && Number.isFinite(entry),
    )
      ? [
          candidate[0] as number,
          candidate[1] as number,
          candidate[2] as number,
          candidate[3] as number,
        ] as [number, number, number, number]
      : fallback;
  const emission = isRecord(value.emission) ? value.emission : {};
  const shape = isRecord(value.shape) ? value.shape : { type: "point" };
  const renderer = isRecord(value.renderer) ? value.renderer : {};
  const shapeType = shape.type;
  const resolvedShape: XriftParticleConfig["shape"] =
    shapeType === "sphere"
      ? { type: "sphere", radius: numberOr(shape.radius, 0.5, 0) }
      : shapeType === "cone"
        ? {
            type: "cone",
            radius: numberOr(shape.radius, 0.18, 0),
            angle: numberOr(shape.angle, 24, 0),
          }
        : shapeType === "box"
          ? { type: "box", size: vec3(shape.size, [1, 1, 1]) }
          : { type: "point" };
  const bursts = Array.isArray(emission.bursts)
    ? emission.bursts.flatMap((burst) => {
        if (!isRecord(burst)) return [];
        return [
          {
            time: numberOr(burst.time, 0, 0),
            count: numberOr(burst.count, 0, 0),
            cycles: numberOr(burst.cycles, 1, 0),
            interval: numberOr(burst.interval, 0, 0),
          },
        ];
      })
    : [];
  return {
    maxParticles: Math.max(
      1,
      Math.min(10_000, Math.floor(numberOr(value.maxParticles, 1000, 0))),
    ),
    duration: Math.max(0.01, numberOr(value.duration, 5, 0)),
    looping: value.looping !== false,
    prewarm: value.prewarm === true,
    simulationSpace: value.simulationSpace === "world" ? "world" : "local",
    startDelay: range(value.startDelay, [0, 0], 0, true),
    startLifetime: range(value.startLifetime, [1, 2], 0, true),
    startSpeed: range(value.startSpeed, [0.8, 1.6]),
    startSize: range(value.startSize, [0.08, 0.16], 0, true),
    startRotation: range(value.startRotation, [0, Math.PI * 2], -Infinity, true),
    gravity: vec3(value.gravity, [0, -0.35, 0]),
    emission: {
      rateOverTime: Math.max(0, numberOr(emission.rateOverTime, 28, 0)),
      bursts,
    },
    shape: resolvedShape,
    colorOverLifetime: {
      start: color4(
        isRecord(value.colorOverLifetime)
          ? value.colorOverLifetime.start
          : undefined,
        [1, 0.82, 0.35, 1],
      ),
      end: color4(
        isRecord(value.colorOverLifetime)
          ? value.colorOverLifetime.end
          : undefined,
        [1, 0.18, 0.04, 0],
      ),
    },
    sizeOverLifetime: range(value.sizeOverLifetime, [1, 0.15], 0),
    velocityOverLifetime: {
      linear: vec3(
        isRecord(value.velocityOverLifetime)
          ? value.velocityOverLifetime.linear
          : undefined,
        [0, 0, 0],
      ),
      orbital: vec3(
        isRecord(value.velocityOverLifetime)
          ? value.velocityOverLifetime.orbital
          : undefined,
        [0, 0, 0],
      ),
    },
    renderer: {
      mode:
        renderer.mode === "stretched-billboard"
          ? "stretched-billboard"
          : "billboard",
      blending: renderer.blending === "normal" ? "normal" : "additive",
      sortMode:
        renderer.sortMode === "none" ||
        renderer.sortMode === "youngest" ||
        renderer.sortMode === "oldest"
          ? renderer.sortMode
          : "distance",
      castShadow: renderer.castShadow === true,
      receiveShadow: renderer.receiveShadow === true,
    },
  };
}

function XriftRuntimeSpawnPointAdapter({ result }: { result: XriftLoadResult }) {
  const { setSpawnPoint } = useSpawnPointContext();
  const published = useRef(false);
  const spawnPointRef = useRef<{
    position: [number, number, number];
    yaw: number;
  } | null>(null);

  useLayoutEffect(() => {
    published.current = false;
    const marker = result.spawnPoints.values().next().value as
      | Object3D
      | undefined;
    if (!marker) {
      spawnPointRef.current = null;
      return;
    }
    // Resolve after `<primitive object={result.root} />` has mounted so any
    // enclosing `<group position scale>` transform is included.
    result.root.parent?.updateWorldMatrix(true, false);
    result.root.updateMatrixWorld(true);
    const position = new Vector3();
    const quaternion = new Quaternion();
    marker.getWorldPosition(position);
    marker.getWorldQuaternion(quaternion);
    const yaw = new Euler().setFromQuaternion(quaternion, "YXZ").y;
    spawnPointRef.current = {
      position: [position.x, position.y, position.z],
      yaw: ((yaw * 180) / Math.PI + 360) % 360,
    };
  }, [result]);

  useFrame(() => {
    if (!spawnPointRef.current || published.current) return;
    setSpawnPoint(spawnPointRef.current);
    published.current = true;
  });
  return null;
}

type RuntimeColliderEntry = {
  id: string;
  position: [number, number, number];
  rotation: [number, number, number];
  scale: [number, number, number];
  boxes: Array<{
    center: [number, number, number];
    halfExtents: [number, number, number];
    rotation: [number, number, number];
    sensor: boolean;
    friction: number;
    restitution: number;
  }>;
  mesh: Object3D | null;
  meshType: "hull" | "trimesh";
  meshSensor: boolean;
  meshFriction: number;
  meshRestitution: number;
};

type RuntimeDynamicBodyEntry = RuntimeColliderEntry & {
  bodyType: "fixed" | "dynamic" | "kinematicPosition" | "kinematicVelocity";
  autoColliders: "none" | "ball" | "cuboid" | "hull" | "trimesh";
  sensor: boolean;
  friction: number;
  restitution: number;
  gravityScale: number;
  linearDamping: number;
  angularDamping: number;
  canSleep: boolean;
  ccd: boolean;
  lockTranslations: boolean;
  lockRotations: boolean;
  source: Object3D;
  visual: Object3D;
};

function XriftRuntimePhysicsBodies({
  result,
  dynamicBodies,
}: {
  result: XriftLoadResult;
  dynamicBodies: readonly RuntimeDynamicBodyEntry[];
}) {
  const entries = useMemo(() => collectRuntimeColliderEntries(result), [result]);
  useEffect(
    () => () => {
      for (const entry of dynamicBodies) {
        disposeRuntimePhysicsClone(entry.mesh);
        entry.visual.removeFromParent();
      }
    },
    [dynamicBodies],
  );
  return (
    <>
      {entries.map((entry) => (
        <RigidBody
          key={entry.id}
          type="fixed"
          colliders={false}
          userData={{ xriftRigidBodyBoundary: true }}
          position={entry.position}
          rotation={entry.rotation}
          sensor={entry.mesh ? entry.meshSensor : false}
          friction={entry.mesh ? entry.meshFriction : undefined}
          restitution={entry.mesh ? entry.meshRestitution : undefined}
        >
          {entry.mesh ? (
            <group scale={entry.scale}>
              <XRiftStudioMeshColliders type={entry.meshType} sensor={entry.meshSensor} friction={entry.meshFriction} restitution={entry.meshRestitution}>
                <primitive object={entry.mesh} />
              </XRiftStudioMeshColliders>
            </group>
          ) : null}
          {entry.boxes.map((box, index) => (
            <CuboidCollider
              key={`${entry.id}:box:${index}`}
              args={box.halfExtents}
              position={box.center}
              rotation={box.rotation}
              sensor={box.sensor}
              friction={box.friction}
              restitution={box.restitution}
            />
          ))}
        </RigidBody>
      ))}
      {dynamicBodies.map((entry) => (
        <XriftRuntimeDynamicBody key={`dynamic:${entry.id}`} entry={entry} />
      ))}
    </>
  );
}

function XriftRuntimeDynamicBody({
  entry,
}: {
  entry: RuntimeDynamicBodyEntry;
}) {
  // Keep the source visible until the replacement body has actually committed.
  // Hiding it while collecting render data is a render-time side effect: if
  // Rapier/React throws before this component mounts, XRift is left with a
  // successfully loaded GLB whose source object is permanently invisible.
  useLayoutEffect(() => {
    const sourceVisible = entry.source.visible;
    const visualVisible = entry.visual.visible;
    entry.visual.visible = sourceVisible;
    entry.source.visible = false;
    return () => {
      entry.source.visible = sourceVisible;
      entry.visual.visible = visualVisible;
    };
  }, [entry]);

  const hasExplicitCollider = entry.mesh !== null || entry.boxes.length > 0;
  const autoCollider =
    hasExplicitCollider || entry.autoColliders === "none"
      ? false
      : entry.autoColliders === "trimesh"
        ? "hull"
        : entry.autoColliders;
  return (
    <RigidBody
      type={entry.bodyType}
      colliders={false}
      userData={{ xriftRigidBodyBoundary: true }}
      position={entry.position}
      rotation={entry.rotation}
      sensor={entry.sensor}
      friction={entry.friction}
      restitution={entry.restitution}
      gravityScale={entry.gravityScale}
      linearDamping={entry.linearDamping}
      angularDamping={entry.angularDamping}
      canSleep={entry.canSleep}
      ccd={entry.ccd}
      lockTranslations={entry.lockTranslations}
      lockRotations={entry.lockRotations}
    >
      {autoCollider ? <XRiftStudioMeshColliders type={autoCollider}><primitive object={entry.visual} /></XRiftStudioMeshColliders> : <primitive object={entry.visual} />}
      {entry.mesh ? (
        <group scale={entry.scale}>
          <XRiftStudioMeshColliders type={entry.meshType} sensor={entry.meshSensor} friction={entry.meshFriction} restitution={entry.meshRestitution}>
            <primitive object={entry.mesh} />
          </XRiftStudioMeshColliders>
        </group>
      ) : null}
      {entry.boxes.map((box, index) => (
        <CuboidCollider
          key={`${entry.id}:dynamic-box:${index}`}
            args={box.halfExtents}
            position={box.center}
            rotation={box.rotation}
          sensor={box.sensor}
          friction={box.friction}
          restitution={box.restitution}
        />
      ))}
    </RigidBody>
  );
}

function collectRuntimeDynamicBodyEntries(
  result: XriftLoadResult,
): RuntimeDynamicBodyEntry[] {
  const scene = result.manifest.scenes[result.manifest.entryScene];
  if (!scene) return [];
  result.root.updateMatrixWorld(true);
  const entries: RuntimeDynamicBodyEntry[] = [];
  for (const entity of Object.values(scene.entities)) {
    if (!entity.enabled) continue;
    const source = result.entities.get(entity.id);
    if (!source || source.parent !== result.root) continue;
    if (hasDescendantRigidBody(entity.id, scene)) continue;
    const rigidBody = entity.components.find(
      (component): component is Extract<XriftRuntimeComponent, { type: "rigid-body" }> =>
        component.type === "rigid-body" && component.enabled,
    );
    const colliders = entity.components.filter(
      (component): component is Extract<XriftRuntimeComponent, { type: "collider" }> =>
        component.type === "collider" && component.enabled,
    );
    const legacyDynamicCollider = colliders.find(
      (component) => component.bodyType !== undefined && component.bodyType !== "fixed",
    );
    const bodyType = rigidBody?.bodyType ?? legacyDynamicCollider?.bodyType;
    if (
      bodyType !== "fixed" &&
      bodyType !== "dynamic" &&
      bodyType !== "kinematicPosition" &&
      bodyType !== "kinematicVelocity"
    ) {
      continue;
    }
    if (bodyType === "fixed" && !rigidBody) continue;
    source.updateWorldMatrix(true, false);
    const position = new Vector3();
    const quaternion = new Quaternion();
    const scale = new Vector3();
    source.matrixWorld.decompose(position, quaternion, scale);
    const rotation = new Euler().setFromQuaternion(quaternion, "XYZ");
    const worldScale: [number, number, number] = [
      Math.abs(scale.x),
      Math.abs(scale.y),
      Math.abs(scale.z),
    ];
    const ownedColliders = collectRuntimeOwnedColliders(entity, scene, result);
    const ownerInverse = new Matrix4().copy(source.matrixWorld).invert();
    const boxes = ownedColliders.flatMap(({ entity: colliderEntity, component: collider }) => {
      if (collider.shape !== "box") return [];
      const center = vec3Or(collider.center, [0, 0, 0]);
      const halfExtents = vec3Or(collider.halfExtents, [0.5, 0.5, 0.5]);
      const colliderSource = result.entities.get(colliderEntity.id) ?? source;
      colliderSource.updateWorldMatrix(true, false);
      const relative = new Matrix4().multiplyMatrices(
        ownerInverse,
        colliderSource.matrixWorld,
      );
      const relativePosition = new Vector3();
      const relativeQuaternion = new Quaternion();
      const relativeScale = new Vector3();
      relative.decompose(relativePosition, relativeQuaternion, relativeScale);
      const localCenter = new Vector3(...center).applyMatrix4(relative);
      localCenter.multiply(new Vector3(...worldScale));
      const localRotation = new Euler().setFromQuaternion(relativeQuaternion, "XYZ");
      return [
        {
          center: [localCenter.x, localCenter.y, localCenter.z] as [number, number, number],
          halfExtents: [
            halfExtents[0] * Math.abs(relativeScale.x) * worldScale[0],
            halfExtents[1] * Math.abs(relativeScale.y) * worldScale[1],
            halfExtents[2] * Math.abs(relativeScale.z) * worldScale[2],
          ] as [number, number, number],
          rotation: [localRotation.x, localRotation.y, localRotation.z] as [
            number,
            number,
            number,
          ],
          sensor: collider.isTrigger === true,
          friction: numberOr(collider.friction, 0.8, 0),
          restitution: numberOr(collider.restitution, 0.1, 0),
        },
      ];
    });
    const meshColliders = ownedColliders.filter(
      ({ component }) => component.shape === "mesh",
    );
    const meshCollider = meshColliders[0]?.component;
    const meshParts = meshColliders.flatMap(({ entity: colliderEntity }) => {
      const colliderSource = result.entities.get(colliderEntity.id);
      if (!colliderSource || !containsMesh(colliderSource)) return [];
      colliderSource.updateWorldMatrix(true, false);
      const relative = new Matrix4().multiplyMatrices(
        ownerInverse,
        colliderSource.matrixWorld,
      );
      const clone = colliderSource.clone(true);
      const relativePosition = new Vector3();
      const relativeQuaternion = new Quaternion();
      const relativeScale = new Vector3();
      relative.decompose(relativePosition, relativeQuaternion, relativeScale);
      clone.position.copy(relativePosition);
      clone.quaternion.copy(relativeQuaternion);
      clone.scale.copy(relativeScale);
      prepareColliderClone(clone, true);
      return [clone];
    });
    const mesh = meshParts.length === 0 ? null : new Group();
    if (mesh) mesh.add(...meshParts);
    const visual = source.clone(true);
    // Auto Collider sweeps what the body draws. A shape kept only for a Mesh
    // Collider is not drawn, and that collider reads it from its own clone.
    removeCollisionOnlyMeshes(visual);
    visual.position.set(0, 0, 0);
    visual.quaternion.identity();
    visual.scale.copy(scale);
    entries.push({
      id: entity.id,
      position: [position.x, position.y, position.z],
      rotation: [rotation.x, rotation.y, rotation.z],
      scale: worldScale,
      boxes,
      mesh,
      meshType:
        bodyType === "fixed" &&
        meshColliders.some(({ component }) => component.meshMode !== "convex")
          ? "trimesh"
          : "hull",
      meshSensor: meshCollider?.isTrigger === true,
      meshFriction: numberOr(meshCollider?.friction, 0.8, 0),
      meshRestitution: numberOr(meshCollider?.restitution, 0.1, 0),
      bodyType,
      autoColliders: rigidBody?.autoColliders ?? "none",
      sensor: rigidBody?.isTrigger ?? meshCollider?.isTrigger === true,
      friction: numberOr(rigidBody?.friction ?? meshCollider?.friction, 0.8, 0),
      restitution: numberOr(rigidBody?.restitution ?? meshCollider?.restitution, 0.1, 0),
      gravityScale: numberOr(rigidBody?.gravityScale ?? legacyDynamicCollider?.gravityScale, 1, -Infinity),
      linearDamping: numberOr(rigidBody?.linearDamping ?? legacyDynamicCollider?.linearDamping, 0, 0),
      angularDamping: numberOr(rigidBody?.angularDamping ?? legacyDynamicCollider?.angularDamping, 0, 0),
      canSleep: booleanOr(rigidBody?.canSleep, legacyDynamicCollider?.canSleep ?? true),
      ccd: booleanOr(rigidBody?.ccd, legacyDynamicCollider?.ccd ?? false),
      lockTranslations: booleanOr(
        rigidBody?.lockTranslations,
        legacyDynamicCollider?.lockTranslations ?? false,
      ),
      lockRotations: booleanOr(
        rigidBody?.lockRotations,
        legacyDynamicCollider?.lockRotations ?? false,
      ),
      source,
      visual,
    });
  }
  return entries;
}

function collectRuntimeOwnedColliders(
  owner: XriftRuntimeEntity,
  scene: NonNullable<XriftRuntimeManifest["scenes"][string]>,
  result: XriftLoadResult,
): Array<{
  entity: XriftRuntimeEntity;
  component: Extract<XriftRuntimeComponent, { type: "collider" }>;
}> {
  return Object.values(scene.entities).flatMap((candidate) => {
    if (!candidate.enabled || !isDescendantEntity(candidate.id, owner.id, scene)) {
      return [];
    }
    if (candidate.id !== owner.id && hasBodyBoundaryBetween(candidate.id, owner.id, scene)) {
      return [];
    }
    const source = result.entities.get(candidate.id);
    if (!source) return [];
    return candidate.components.flatMap((component) => {
      if (
        component.type !== "collider" ||
        !component.enabled ||
        (candidate.id !== owner.id && !isFixedCollider(component))
      ) {
        return [];
      }
      return [{ entity: candidate, component }];
    });
  });
}

function hasBodyBoundaryBetween(
  entityId: string,
  ownerId: string,
  scene: NonNullable<XriftRuntimeManifest["scenes"][string]>,
): boolean {
  let current = scene.entities[entityId];
  while (current && current.id !== ownerId) {
    if (current.id !== entityId && hasEnabledBody(current)) return true;
    current = current.parentId ? scene.entities[current.parentId] : undefined;
  }
  return false;
}

function hasEnabledBody(entity: XriftRuntimeEntity): boolean {
  return (
    entity.components.some(
      (component) => component.type === "rigid-body" && component.enabled,
    ) ||
    entity.components.some(
      (component) =>
        component.type === "collider" &&
        component.enabled &&
        component.bodyType !== undefined &&
        component.bodyType !== "fixed",
    )
  );
}

function hasDescendantRigidBody(
  ownerId: string,
  scene: NonNullable<XriftRuntimeManifest["scenes"][string]>,
): boolean {
  return Object.values(scene.entities).some(
    (candidate) =>
      candidate.id !== ownerId &&
      isDescendantEntity(candidate.id, ownerId, scene) &&
      candidate.components.some(
        (component) => component.type === "rigid-body" && component.enabled,
      ),
  );
}

function isDescendantEntity(
  entityId: string,
  ancestorId: string,
  scene: NonNullable<XriftRuntimeManifest["scenes"][string]>,
): boolean {
  let current = scene.entities[entityId];
  while (current) {
    if (current.id === ancestorId) return true;
    current = current.parentId ? scene.entities[current.parentId] : undefined;
  }
  return false;
}

function disposeRuntimePhysicsClone(object: Object3D | null): void {
  if (!object) return;
  object.traverse((child) => {
    if (!(child instanceof Mesh)) return;
    const materials = Array.isArray(child.material)
      ? child.material
      : [child.material];
    for (const material of materials) material.dispose();
  });
}

function collectRuntimeColliderEntries(
  result: XriftLoadResult,
): RuntimeColliderEntry[] {
  const scene = result.manifest.scenes[result.manifest.entryScene];
  if (!scene) return [];
  result.root.updateMatrixWorld(true);
  const entries: RuntimeColliderEntry[] = [];
  for (const entity of Object.values(scene.entities)) {
    if (!entity.enabled) continue;
    const hasRigidBody = entity.components.some(
      (component) => component.type === "rigid-body" && component.enabled,
    );
    if (hasRigidBody) continue;
    if (findAncestorRigidBody(entity.id, scene)) continue;
    const colliders = entity.components.filter(
      (component): component is Extract<XriftRuntimeComponent, { type: "collider" }> =>
        component.type === "collider" && component.enabled && isFixedCollider(component),
    );
    if (colliders.length === 0) continue;
    const source = result.entities.get(entity.id);
    if (!source) continue;
    source.updateWorldMatrix(true, false);
    const position = new Vector3();
    const quaternion = new Quaternion();
    const scale = new Vector3();
    source.matrixWorld.decompose(position, quaternion, scale);
    const rotation = new Euler().setFromQuaternion(quaternion, "XYZ");
    const worldScale: [number, number, number] = [
      Math.abs(scale.x),
      Math.abs(scale.y),
      Math.abs(scale.z),
    ];
    const boxes = colliders.flatMap((collider) => {
      if (collider.shape !== "box") return [];
      const center = vec3Or(collider.center, [0, 0, 0]);
      const halfExtents = vec3Or(collider.halfExtents, [0.5, 0.5, 0.5]);
      return [
        {
          center: [
            center[0] * worldScale[0],
            center[1] * worldScale[1],
            center[2] * worldScale[2],
          ] as [number, number, number],
          halfExtents: [
            halfExtents[0] * worldScale[0],
            halfExtents[1] * worldScale[1],
            halfExtents[2] * worldScale[2],
          ] as [number, number, number],
          rotation: [0, 0, 0] as [number, number, number],
          sensor: collider.isTrigger === true,
          friction: numberOr(collider.friction, 0.8, 0),
          restitution: numberOr(collider.restitution, 0.1, 0),
        },
      ];
    });
    const meshCollider = colliders.find((collider) => collider.shape === "mesh");
    let meshSource: Object3D | null = null;
    if (meshCollider) {
      if (containsMesh(source)) {
        meshSource = source.clone(true);
      } else if (entity.modelNode) {
        // A shared-Model node draws nothing itself; its collider geometry
        // lives under the Model root's loaded object.
        meshSource = cloneModelNodeGeometry(result, entity.modelNode);
      }
    }
    const mesh = meshSource ? prepareColliderClone(meshSource) : null;
    entries.push({
      id: entity.id,
      position: [position.x, position.y, position.z],
      rotation: [rotation.x, rotation.y, rotation.z],
      scale: worldScale,
      boxes,
      mesh,
      meshType:
        meshCollider?.meshMode === "convex" ? "hull" : "trimesh",
      meshSensor: meshCollider?.isTrigger === true,
      meshFriction: numberOr(meshCollider?.friction, 0.8, 0),
      meshRestitution: numberOr(meshCollider?.restitution, 0.1, 0),
    });
  }
  return entries;
}

function isFixedCollider(
  component: Extract<XriftRuntimeComponent, { type: "collider" }>,
): boolean {
  return component.bodyType === undefined || component.bodyType === "fixed";
}

function findAncestorRigidBody(
  entityId: string,
  scene: NonNullable<XriftRuntimeManifest["scenes"][string]>,
): XriftRuntimeEntity | undefined {
  let current = scene.entities[entityId];
  while (current?.parentId) {
    current = scene.entities[current.parentId];
    if (
      current?.components.some(
        (component) => component.type === "rigid-body" && component.enabled,
      )
    ) {
      return current;
    }
  }
  return undefined;
}

function containsMesh(object: Object3D): boolean {
  let found = false;
  object.traverse((child) => {
    if (child instanceof Mesh) found = true;
  });
  return found;
}

/**
 * Collider geometry for a Mesh Collider on a shared-Model node: the node's
 * subtree cloned out of the Model root's loaded object, minus descendants
 * that are glTF nodes of their own — their colliders are their own
 * Entities' business. The proxy Entity's world transform places the result,
 * so the clone's own Transform is discarded by prepareColliderClone.
 */
function cloneModelNodeGeometry(
  result: XriftLoadResult,
  modelNode: {
    modelAssetId: string;
    modelEntityId: string;
    sourceNodeIndex: number;
  },
): Object3D | null {
  const modelRoot = result.entities.get(modelNode.modelEntityId);
  if (!modelRoot) return null;
  let node: Object3D | null = null;
  modelRoot.traverse((candidate) => {
    if (
      !node &&
      candidate.userData.xriftSourceNodeIndex === modelNode.sourceNodeIndex
    ) {
      node = candidate;
    }
  });
  if (!node) return null;
  const clone = (node as Object3D).clone(true);
  const strays: Object3D[] = [];
  clone.traverse((child) => {
    if (
      child !== clone &&
      typeof child.userData.xriftSourceNodeIndex === "number"
    ) {
      strays.push(child);
    }
  });
  for (const stray of strays) stray.removeFromParent();
  return containsMesh(clone) ? clone : null;
}

function prepareColliderClone(object: Object3D, preserveRootTransform = false): Object3D {
  if (!preserveRootTransform) {
    object.position.set(0, 0, 0);
    object.rotation.set(0, 0, 0);
    object.scale.set(1, 1, 1);
  }
  // A node the Model pose hides (visible: false) is out of the world's sight
  // and out of its physics: drop it before visibility is forced back on for
  // Rapier's sweep below. A Mesh Renderer this Entity keeps undrawn for its
  // own Mesh Collider is the exception: its shape is what was asked for.
  const hidden: Object3D[] = [];
  object.traverse((child) => {
    if (child === object || child.visible) return;
    if (isOwnCollisionOnlyMesh(object, child)) return;
    hidden.push(child);
  });
  for (const child of hidden) child.removeFromParent();
  object.traverse((child) => {
    child.visible = true;
    if (!(child instanceof Mesh)) return;
    const materials = Array.isArray(child.material)
      ? child.material.map((material) => material.clone())
      : child.material.clone();
    if (Array.isArray(materials)) {
      for (const material of materials) material.visible = false;
    } else {
      materials.visible = false;
    }
    child.material = materials;
  });
  return object;
}

/**
 * Whether `child` is a Mesh Renderer the Entity at `root` keeps, undrawn, for
 * its own Mesh Collider. One that belongs to an Entity further down is that
 * Entity's shape, and a sweep from above does not read it.
 */
function isOwnCollisionOnlyMesh(root: Object3D, child: Object3D): boolean {
  if (
    child.userData.xriftCollisionOnlyMesh !== true ||
    root.userData.xriftStudioEntityId === undefined
  ) {
    return false;
  }
  // Wrapper groups (Billboard, official wrappers) sit between an Entity and
  // its component objects, so the owner is the nearest Entity above.
  let owner = child.parent;
  while (
    owner &&
    owner !== root &&
    owner.userData.xriftStudioEntityId === undefined
  ) {
    owner = owner.parent;
  }
  return owner === root;
}

function removeCollisionOnlyMeshes(object: Object3D): void {
  const shapes: Object3D[] = [];
  object.traverse((child) => {
    if (child !== object && child.userData.xriftCollisionOnlyMesh === true) {
      shapes.push(child);
    }
  });
  for (const shape of shapes) shape.removeFromParent();
}

function runtimeGravity(result: XriftLoadResult): [number, number, number] {
  const settings = result.manifest.scenes[result.manifest.entryScene]?.settings;
  const physics = isRecord(settings?.physics) ? settings.physics : null;
  const gravity = numberOr(physics?.gravity, 9.81, 0);
  return [0, -gravity, 0];
}

function vec3Or(
  value: unknown,
  fallback: [number, number, number],
  minimum = Number.NEGATIVE_INFINITY,
): [number, number, number] {
  return Array.isArray(value) &&
    value.length === 3 &&
    value.every(
      (entry) =>
        typeof entry === "number" &&
        Number.isFinite(entry) &&
        entry >= minimum,
    )
    ? [value[0] as number, value[1] as number, value[2] as number]
    : fallback;
}

function resolveRuntimePostprocessingSettings(
  value: unknown,
): XriftScenePostprocessingSettings {
  const settings = isRecord(value) ? value : {};
  const postprocessing = isRecord(settings.postprocessing)
    ? settings.postprocessing
    : null;
  const bloom = isRecord(postprocessing?.bloom) ? postprocessing.bloom : null;
  const hdr = isRecord(postprocessing?.hdr) ? postprocessing.hdr : null;
  const ao = isRecord(postprocessing?.ao) ? postprocessing.ao : null;
  const grading = isRecord(postprocessing?.grading)
    ? postprocessing.grading
    : null;
  const order = Array.isArray(postprocessing?.order)
    ? postprocessing.order.filter(
        (entry): entry is XriftScenePostEffectOrderId =>
          entry === "bloom" || entry === "grading",
      )
    : undefined;
  const minDistance = numberOr(ao?.minDistance, 0.005, 0);
  return {
    enabled: postprocessing?.enabled === true,
    ...(order ? { order } : {}),
    hdr: {
      enabled: hdr?.enabled !== false,
      toneMapping: hdr?.toneMapping === "none" ? "none" : "aces",
    },
    bloom: {
      enabled: bloom?.enabled !== false,
      threshold: numberOr(bloom?.threshold, 8, 0),
      strength: numberOr(bloom?.strength, 0.12, 0),
      radius: numberOr(bloom?.radius, 0.18, 0),
    },
    ao: {
      enabled: ao?.enabled !== false,
      radius: numberOr(ao?.radius, 8, 0.1),
      minDistance,
      maxDistance: Math.max(numberOr(ao?.maxDistance, 0.1, 0.001), minDistance + 0.001),
    },
    grading: {
      enabled: grading?.enabled === true,
      contrast: numberOr(grading?.contrast, 1, 0),
      saturation: numberOr(grading?.saturation, 1, 0),
      temperature: Math.min(1, numberOr(grading?.temperature, 0, -1)),
      tint: Math.min(1, numberOr(grading?.tint, 0, -1)),
    },
    exposure: numberOr(postprocessing?.exposure, 0.85, 0),
  };
}

function XriftRuntimePostprocessing({ result }: { result: XriftLoadResult }) {
  const settings = useMemo(
    () =>
      resolveRuntimePostprocessingSettings(
        result.manifest.scenes[result.manifest.entryScene]?.settings,
      ),
    [result],
  );
  return <ScenePostprocessing settings={settings} />;
}

type RuntimeMeshVisibilityTarget = {
  object: Object3D;
  maxDistance: number;
  worldPosition: Vector3;
};

function collectRuntimeMeshVisibilityTargets(
  result: XriftLoadResult,
): RuntimeMeshVisibilityTarget[] {
  const scene = result.manifest.scenes[result.manifest.entryScene];
  if (!scene) return [];
  const targets: RuntimeMeshVisibilityTarget[] = [];
  for (const entity of Object.values(scene.entities)) {
    const entityRoot = result.entities.get(entity.id);
    if (!entityRoot) continue;
    for (const component of entity.components) {
      if (
        component.type !== "mesh" ||
        !component.enabled ||
        component.maxDistance === undefined ||
        !Number.isFinite(component.maxDistance)
      ) {
        continue;
      }
      // Search recursively because billboard-y and official/Script wrappers
      // reparent an Entity's meshes beneath an intermediate group.
      const matched: Object3D[] = [];
      entityRoot.traverse((candidate) => {
        if (
          matched.length === 0 &&
          candidate.userData.xriftStudioComponentId === component.id
        ) {
          matched.push(candidate);
        }
      });
      const object = matched[0];
      if (!object) continue;
      targets.push({
        object,
        maxDistance: component.maxDistance,
        worldPosition: new Vector3(),
      });
    }
  }
  return targets;
}

/** Applies Mesh maxDistance every frame so Editor/Play/Classic share one cutoff. */
function XriftRuntimeMeshVisibility({ result }: { result: XriftLoadResult }) {
  const targets = useMemo(
    () => collectRuntimeMeshVisibilityTargets(result),
    [result],
  );
  const cameraPosition = useMemo(() => new Vector3(), []);
  useFrame(({ camera }) => {
    camera.getWorldPosition(cameraPosition);
    for (const target of targets) {
      target.object.getWorldPosition(target.worldPosition);
      const visible =
        cameraPosition.distanceTo(target.worldPosition) <= target.maxDistance;
      if (target.object.visible !== visible) target.object.visible = visible;
    }
  });
  return null;
}

type RuntimeVegetationTarget = {
  object: Object3D;
  position: Vector3;
  rotation: Euler;
  phase: number;
  componentEnabled: boolean;
};

function collectRuntimeVegetationTargets(
  result: XriftLoadResult,
): RuntimeVegetationTarget[] {
  const scene = result.manifest.scenes[result.manifest.entryScene];
  if (!scene) return [];
  const targets: RuntimeVegetationTarget[] = [];
  const seen = new Set<Object3D>();
  for (const entity of Object.values(scene.entities)) {
    const root = result.entities.get(entity.id);
    if (!root) continue;
    const component = entity.components.find(
      (candidate) => candidate.type === "vegetation-wind",
    );
    if (!component || !component.enabled) continue;
    root.traverse((object) => {
      if (!(object instanceof Mesh) || seen.has(object)) return;
      seen.add(object);
      const position = object.position.clone();
      const rotation = object.rotation.clone();
      let phase = 0;
      for (const character of `${entity.id}:${object.uuid}`) {
        phase = (phase * 31 + character.charCodeAt(0)) % 628;
      }
      targets.push({
        object,
        position,
        rotation,
        phase: phase / 100,
        componentEnabled: component.enabled,
      });
    });
  }
  return targets;
}

function XriftRuntimeVegetationWind({ result }: { result: XriftLoadResult }) {
  const targets = useMemo(() => collectRuntimeVegetationTargets(result), [result]);
  const sceneSettings = result.manifest.scenes[result.manifest.entryScene]?.settings;
  const vegetation = isRecord(sceneSettings?.vegetation)
    ? sceneSettings.vegetation
    : null;
  const enabled = vegetation?.enabled !== false;
  const windStrength = numberOr(vegetation?.windStrength, 0.08, 0);
  const windSpeed = numberOr(vegetation?.windSpeed, 0.8, 0);
  const gustStrength = numberOr(vegetation?.gustStrength, 0.35, 0);

  useFrame((state) => {
    if (!enabled || targets.length === 0) return;
    const elapsed = state.clock.getElapsedTime();
    for (const target of targets) {
      if (!target.componentEnabled) continue;
      const wave =
        Math.sin(elapsed * windSpeed + target.phase) * 0.7 +
        Math.sin(elapsed * windSpeed * 0.37 + target.phase * 1.7) *
          gustStrength;
      target.object.position.copy(target.position);
      target.object.position.x += wave * windStrength * 0.03;
      target.object.position.y +=
        Math.cos(elapsed * windSpeed * 0.63 + target.phase) *
        windStrength *
        0.01;
      target.object.rotation.copy(target.rotation);
      target.object.rotation.z += wave * windStrength * 0.35;
      target.object.rotation.x += wave * windStrength * 0.16;
    }
  });
  return null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function numberOr(value: unknown, fallback: number, minimum: number): number {
  return typeof value === "number" && Number.isFinite(value) && value >= minimum
    ? value
    : fallback;
}

function XriftRuntimeTimeUniforms({ result }: { result: XriftLoadResult }) {
  useFrame((state, delta) => {
    updateMToonMaterials(result.root, delta);
    advanceObjectTimeUniforms(result.root, state.clock.getElapsedTime());
  });
  return null;
}

function XriftRuntimeAnimations({ result }: { result: XriftLoadResult }) {
  /**
   * One mixer per Entity, not one per clip.
   *
   * A behavior graph can pause, seek or switch the clip an Entity is playing,
   * and that only has a meaning when every clip on that Entity shares a mixer:
   * with one mixer per clip, "switch to clip 2" would leave clip 1 running on
   * its own timeline.
   */
  const entries = useMemo(() => {
    const scene = result.manifest.scenes[result.manifest.entryScene];
    if (!scene) return [];
    return Object.values(scene.entities).flatMap((entity) => {
      const target = result.entities.get(entity.id);
      const clips = result.animationClipsByEntity.get(entity.id) ?? [];
      if (!target || clips.length === 0) return [];
      /*
       * What plays, and how, comes only from the graph.
       *
       * v1 removed the Animation Component: one Component could name one clip,
       * and a Model whose motion is split across dozens of them had no way to
       * say "all of these". So loop and speed are per cue rather than per
       * Entity, and an Entity with clips gets a mixer whether or not anything
       * has started one yet — a graph can start a clip at any moment.
       */
      const cues = planInteractivityAnimationCues(
        result.interactionAnimationCuesByEntity.get(entity.id) ?? [],
      ).flatMap((plan) => {
        const clip = clips[plan.index];
        return clip ? [{ clip, ...plan }] : [];
      });
      return [
        {
          entityId: entity.id,
          target,
          clips,
          cues,
          mixer: new AnimationMixer(target),
          bridge: null as XriftAnimationRuntimeBridge | null,
        },
      ];
    });
  }, [result]);

  useEffect(() => {
    const cleanups: (() => void)[] = [];
    for (const entry of entries) {
      for (const cue of entry.cues) {
        const action = entry.mixer.clipAction(cue.clip);
        action.reset();
        action.clampWhenFinished = !cue.loop;
        action.setLoop(cue.loop ? LoopRepeat : LoopOnce, cue.loop ? Infinity : 1);
        action.timeScale = cue.speed;
        if (cue.startTime > 0) action.time = cue.startTime;
        // `flow/setDelay` becomes mixer-clock scheduling rather than a timer, so
        // the wait stays in step with the same clock that advances the clip.
        if (cue.delaySeconds > 0) {
          action.startAt(entry.mixer.time + cue.delaySeconds);
        }
        action.play();
      }
      // A bridge for every Entity that has clips. What it should play is not
      // known here — a graph can start any clip at any moment — so the bridge
      // carries no clip of its own and no owner id, and the cues above have
      // already started whatever begins with the world.
      const bridge = createXriftAnimationRuntimeBridge({
        componentId: "",
        clipNames: entry.clips.map((clip) => clip.name),
        clipIndex: 0,
        autoplay: false,
        speed: 1,
        loop: false,
      });
      const controller = createXriftAnimationMixerController({
        mixer: entry.mixer,
        clips: entry.clips,
        clipIndex: 0,
        loop: false,
        speed: 1,
      });
      const disconnect = bridge.connect(controller);
      const holder = entry.target.userData as Record<string, unknown>;
      holder[XRIFT_ANIMATION_RUNTIME_USER_DATA_KEY] = bridge;
      entry.bridge = bridge;
      cleanups.push(() => {
        disconnect();
        controller.dispose();
        delete holder[XRIFT_ANIMATION_RUNTIME_USER_DATA_KEY];
        entry.bridge = null;
      });
    }
    return () => {
      for (const cleanup of cleanups) cleanup();
      for (const entry of entries) {
        entry.mixer.stopAllAction();
        entry.mixer.uncacheRoot(entry.mixer.getRoot());
      }
    };
  }, [entries]);

  useFrame((_, delta) => {
    for (const entry of entries) {
      entry.mixer.update(Math.min(delta, 0.1));
      entry.bridge?.sample();
    }
    // After the clips, so the springs follow this frame's animated parents.
    for (const springBones of result.springBones) springBones.update(delta);
  });

  return null;
}
