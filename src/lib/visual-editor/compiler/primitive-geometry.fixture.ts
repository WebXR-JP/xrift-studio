import primitiveGeometrySource from "../../../../packages/xrift-studio-runtime/src/primitive-geometry.tsx?raw";
import cylinderGeometrySource from "../../../../packages/xrift-studio-runtime/src/cylinder-geometry.ts?raw";
import { BUILTIN_PRIMITIVE_CREATION_IDS } from "../creation-catalog";
import { BUILTIN_ASSET_IDS, createPrototypeProject } from "../prototype-project";
import {
  addBuiltinPrimitiveEntity,
  getColliderAutoFitBounds,
  updateMeshCylinderSettings,
  type MeshComponent,
} from "../scene-document";
import { validateSceneDocument } from "../serialization";
import { isXriftRuntimeManifest, type XriftRuntimeManifest } from "../../../../packages/xrift-studio-runtime/src/schema";
import { compileVisualProject } from "./compile";

/** Primitive-only output cannot rely on a Model or Script to supply its renderer. */
export function runPrimitiveGeometryCompilerFixtureAssertions() {
  const prototype = createPrototypeProject("world", "primitive-geometry-only");
  const primitives = ["box", "sphere", "cylinder", "cone", "plane"] as const;
  let scene = { ...prototype.scene, rootEntityIds: [] as string[], entities: {} };
  const entityIds: Partial<Record<(typeof primitives)[number], string>> = {};
  for (const primitive of primitives) {
    const creationId = BUILTIN_PRIMITIVE_CREATION_IDS[primitive];
    const placed = addBuiltinPrimitiveEntity(scene, prototype.assets, creationId, BUILTIN_ASSET_IDS.material.blue);
    assert(placed, `Primitive placement failed for ${creationId}`);
    scene = placed.scene;
    entityIds[primitive] = placed.entityId;
  }
  const result = compileVisualProject({
    project: prototype.project,
    scenes: { [scene.sceneId]: scene },
    assets: prototype.assets,
    prefabs: prototype.prefabs,
  });
  assert(result.canStage, "The primitive-only World must compile");
  const source = result.overlayFiles.find((file) => file.relativePath === "src/World.tsx")?.content ?? "";
  for (const primitive of primitives) {
    assert(source.includes(`<XriftPrimitiveGeometry primitive="${primitive}" />`),
      `The World must use the shared renderer for ${primitive}`);
  }
  const geometryFiles = result.overlayFiles.filter((file) => file.relativePath === "src/xrift-studio/primitive-geometry.tsx");
  assert(geometryFiles.length === 1 && geometryFiles[0].content === primitiveGeometrySource,
    "Publication must ship the exact primitive renderer used by the editor, once");
  const cylinderHelperFiles = result.overlayFiles.filter((file) => file.relativePath === "src/xrift-studio/cylinder-geometry.ts");
  assert(cylinderHelperFiles.length === 1 && cylinderHelperFiles[0].content === cylinderGeometrySource,
    "Publication must ship the shared cylinder geometry helper once");
  assert(!/<(?:box|sphere|cylinder|cone|plane)Geometry\b/.test(source),
    "The compiler must not redefine primitive topology inside the generated World");

  // Cylinder-only geometry options (openEnded, radii, height, segments, theta)
  const boxId = entityIds.box!;
  const cylinderId = entityIds.cylinder!;
  const ignoredBoxScene = updateMeshCylinderSettings(scene, prototype.assets, boxId, { openEnded: true });
  assert(ignoredBoxScene === scene, "Cylinder geometry options must not apply to non-cylinder primitives");

  const customCylinder = {
    radiusTop: 0.25,
    radiusBottom: 0.75,
    height: 2,
    radialSegments: 16,
    heightSegments: 4,
    openEnded: true,
    thetaStart: Math.PI / 4,
    thetaLength: Math.PI,
  };
  const customScene = updateMeshCylinderSettings(scene, prototype.assets, cylinderId, customCylinder);
  const customMesh = customScene.entities[cylinderId]?.components.find(
    (component): component is MeshComponent => component.type === "mesh",
  );
  assert(customMesh?.cylinder?.openEnded === true, "Cylinder options must persist on the MeshComponent");
  assert(
    validateSceneDocument(customScene).length === 0,
    "Valid cylinder geometry options must pass scene validation",
  );
  const bounds = getColliderAutoFitBounds(customMesh, prototype.assets);
  assert(
    bounds !== null &&
      Math.abs(bounds.halfExtents[0] - 0.75) < 1e-6 &&
      Math.abs(bounds.halfExtents[1] - 1) < 1e-6 &&
      Math.abs(bounds.halfExtents[2] - 0.75) < 1e-6,
    "Cylinder collider auto-fit bounds must reflect custom radii and height",
  );

  const customCompiled = compileVisualProject({
    project: prototype.project,
    scenes: { [customScene.sceneId]: customScene },
    assets: prototype.assets,
    prefabs: prototype.prefabs,
  });
  assert(customCompiled.canStage, "World with custom cylinder options must compile");
  const customSource = customCompiled.overlayFiles.find((file) => file.relativePath === "src/World.tsx")?.content ?? "";
  assert(
    customSource.includes(`<XriftPrimitiveGeometry primitive="cylinder" cylinder={${JSON.stringify(customCylinder)}} />`),
    "Compiled World must pass custom cylinder options to XriftPrimitiveGeometry",
  );
  const customRuntime = compileVisualProject(
    {
      project: prototype.project,
      scenes: { [customScene.sceneId]: customScene },
      assets: prototype.assets,
      prefabs: prototype.prefabs,
    },
    { outputMode: "classic-runtime" },
  );
  assert(
    customRuntime.canStage && customRuntime.runtimeManifestFile,
    "Runtime manifest output with custom cylinder options must compile",
  );
  const parsedManifest: XriftRuntimeManifest = JSON.parse(
    customRuntime.runtimeManifestFile.content,
  );
  assert(
    isXriftRuntimeManifest(parsedManifest),
    "Runtime manifest with custom cylinder options must pass schema validation",
  );
  const manifestCylinder = parsedManifest.scenes[customScene.sceneId]?.entities[
    cylinderId
  ]?.components.find((component) => component.type === "mesh");
  assert(
    manifestCylinder?.type === "mesh" &&
      manifestCylinder.geometry.kind === "primitive" &&
      manifestCylinder.geometry.primitive === "cylinder" &&
      manifestCylinder.geometry.cylinder?.openEnded === true &&
      manifestCylinder.geometry.cylinder?.radialSegments === 16,
    "Runtime manifest must carry custom cylinder options for Play and Three runtime",
  );

  const resetScene = updateMeshCylinderSettings(customScene, prototype.assets, cylinderId, null);
  const resetMesh = resetScene.entities[cylinderId]?.components.find(
    (component): component is MeshComponent => component.type === "mesh",
  );
  assert(resetMesh?.cylinder === undefined, "Resetting cylinder options must remove the inert key");

  return result;
}

function assert(value: unknown, message: string): asserts value {
  if (!value) throw new Error(message);
}
