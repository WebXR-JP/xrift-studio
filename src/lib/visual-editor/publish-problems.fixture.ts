import {
  ASSET_MANIFEST_SCHEMA_VERSION,
  normalizeMaterialProperties,
  type AssetManifest,
  type PrefabAsset,
} from "./asset-manifest";
import { compileVisualProject } from "./compiler";
import type {
  CompilerDiagnostic,
  VisualCompileResult,
  VisualCompilerDocuments,
} from "./compiler/types";
import { createXriftComponent, XRIFT_COMPONENT_SCHEMA_IDS } from "./component-registry";
import { PREFAB_DOCUMENT_SCHEMA_VERSION, type PrefabDocument } from "./prefab-document";
import { VISUAL_PROJECT_SCHEMA_VERSION } from "./project-document";
import { VisualCompilationError } from "./publish";
import { describeCompilerDiagnostics } from "./publish-problem-locations";
import {
  formatPublishProblemPlaces,
  formatPublishProblemReport,
  readPublishProblems,
  sortPublishProblems,
  type PublishProblem,
} from "./publish-problems";
import {
  SCENE_DOCUMENT_SCHEMA_VERSION,
  createBoxColliderComponent,
  createRigidBodyComponent,
  createTransformComponent,
  type MeshComponent,
  type SceneDocument,
  type SceneEntity,
  type XRiftComponent,
} from "./scene-document";

function assert(condition: boolean, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

const MATERIAL_ID = "material_plain";
const DELETED_MATERIAL_ID = "material_deleted";
const PREFAB_ASSET_ID = "prefab_asset_bench";
const DELETED_GRAPH_ID = "graph_deleted";
const GENERATED_AT = "2026-12-06T00:00:00.000Z";

/**
 * The publish dialog used to say only "there are 5 problems", and the world
 * behind it could not be published at all. The project mirrors that report:
 * an Interaction Trigger whose Node Graph was deleted, nested under a parent,
 * and a Seat with nothing to sit on, once in the Scene and once inside a
 * placed Prefab.
 *
 * Those parts do nothing in Play either, so they no longer stop the publish:
 * they are left out of what ships and reported as warnings, each counted once
 * on both publish paths and named the way the Hierarchy and Inspector name
 * it. A problem that does stop the publish, a deleted material, is still
 * reported with its place, and the copied report carries what a reader needs
 * to find it in the file.
 */
export function runPublishProblemFixtureAssertions(): void {
  const documents = fixtureDocuments();
  const runtime = compileVisualProject(documents, {
    outputMode: "classic-runtime",
    generatedAt: GENERATED_AT,
  });
  const classic = compilePublishProblemWorld();
  assertEachWarningCountedOnce(runtime.diagnostics, "browser publish");
  assertEachWarningCountedOnce(classic.diagnostics, "desktop publish");
  assert(runtime.canStage && classic.canStage,
    "a deleted Node Graph and an empty Seat must not stop the publish");
  assertDeadPartsLeftOut(runtime, classic);

  const problems = sortPublishProblems(
    describeCompilerDiagnostics(runtime.diagnostics, documents),
  );
  const trigger = onlyProblem(problems, "interaction-trigger-asset-missing");
  assertPlaces(trigger, [
    "Entity: Tram / Bus",
    "Component: Interaction Trigger",
    "Asset: 見つかりません",
  ]);
  assert(trigger.message.includes("Inspector") && trigger.message.includes("動きません"),
    "the missing graph warning must say what happens and where to fix it");

  const seats = problems.filter((problem) => problem.code === "xrift-wrapper-children-required");
  assert(seats.length === 2, `expected one Seat warning in the Scene and one in the Prefab, got ${seats.length}`);
  assert(seats.every((seat) => seat.message.includes("Mesh Renderer") && seat.message.includes("使えません")),
    "the empty Seat warning must say what happens and how to give it something to sit on");
  const sceneSeat = seats.find((seat) => seat.places.some((place) => place.id === "entity_bench"));
  assert(Boolean(sceneSeat), "the Scene Seat must point at its Entity");
  assertPlaces(sceneSeat!, ["Entity: Bench", "Component: Seat"]);
  const placedSeat = seats.find((seat) => seat !== sceneSeat);
  assert(Boolean(placedSeat), "the Seat inside the placed Prefab must be reported");
  assertPlaces(placedSeat!, ["Entity: Station / Bench", "Component: Seat"]);

  const warningReport = formatPublishProblemReport(problems, {
    projectTitle: documents.project.metadata.title,
    projectKind: "world",
    channel: "browser",
  });
  for (const line of ["変換できない問題: 0件 / 注意: 3件", "1. [注意]"]) {
    assert(warningReport.includes(line), `the warning report is missing "${line}":\n${warningReport}`);
  }

  assertBlockingProblemReported();
  assertDescribedInOrder(runtime.diagnostics, documents);
  assertColliderOnlySeatLeftOut();
}

/**
 * The fixture world as the desktop publish builds it. The CLI fixture runner
 * typechecks it under the publish template's options, so a left-out Seat that
 * still left its import behind fails there.
 */
export function compilePublishProblemWorld(): VisualCompileResult {
  return compileVisualProject(fixtureDocuments(), { generatedAt: GENERATED_AT });
}

function assertEachWarningCountedOnce(
  diagnostics: readonly CompilerDiagnostic[],
  label: string,
): void {
  const blocking = diagnostics.filter((diagnostic) => diagnostic.severity === "blocking");
  assert(blocking.length === 0,
    `${label}: nothing here may stop the publish, got ${JSON.stringify(blocking.map((diagnostic) => diagnostic.code))}`);
  const triggerProblems = diagnostics.filter(
    (diagnostic) => diagnostic.componentId === "component_trigger",
  );
  assert(triggerProblems.length === 1,
    `${label}: the deleted Node Graph must be one problem, got ${triggerProblems.map((diagnostic) => diagnostic.code).join(", ")}`);
  const seatProblems = diagnostics.filter(
    (diagnostic) => diagnostic.code === "xrift-wrapper-children-required",
  );
  assert(seatProblems.length === 2,
    `${label}: expected two empty Seats, got ${seatProblems.length}`);
}

/** What does nothing in Play must not ship as something that might. */
function assertDeadPartsLeftOut(
  runtime: VisualCompileResult,
  classic: VisualCompileResult,
): void {
  const world = classic.overlayFiles.find((file) => file.relativePath === "src/World.tsx")?.content ?? "";
  assert(world.length > 0, "the desktop publish must still write World.tsx");
  const imports = world.split("\n").filter((line) => line.startsWith("import")).join("\n");
  assert(!/\bSeat\b/.test(imports) && !world.includes("<Seat"),
    "an empty Seat must be left out of World.tsx, import included");
  assert(!world.includes("XriftInteractionTriggerRuntime"),
    "a trigger without its graph must be left out of World.tsx");
  const manifest = runtime.runtimeManifestFile?.content ?? "";
  assert(manifest.length > 0, "the browser publish must still write the runtime manifest");
  assert(!manifest.includes("component_trigger"),
    "a trigger without its graph must be left out of the runtime manifest");
  assert(runtimeSeats(runtime) === 0,
    "an empty Seat must be left out of the runtime manifest, as it is of World.tsx");
}

/** Seats the runtime manifest carries, for one Entity or the whole Scene. */
function runtimeSeats(result: VisualCompileResult, entityId?: string): number {
  const manifest = JSON.parse(result.runtimeManifestFile?.content ?? "{}") as {
    scenes?: Record<string, {
      entities?: Record<string, { components?: Array<{ schemaId?: string }> }>;
    }>;
  };
  return Object.values(manifest.scenes ?? {})
    .flatMap((scene) => Object.entries(scene.entities ?? {}))
    .filter(([id]) => entityId === undefined || id === entityId)
    .flatMap(([, entity]) => entity.components ?? [])
    .filter((component) => component.schemaId === XRIFT_COMPONENT_SCHEMA_IDS.seat)
    .length;
}

/** A deleted material still stops the publish, as one problem with its place. */
function assertBlockingProblemReported(): void {
  const documents = fixtureDocuments({ deletedMaterial: true });
  const runtime = compileVisualProject(documents, {
    outputMode: "classic-runtime",
    generatedAt: GENERATED_AT,
  });
  assert(!runtime.canStage, "a mesh whose material was deleted must not publish");

  const error = new VisualCompilationError(runtime, documents, "browser");
  assert(error.name === "VisualCompilationError",
    "the dialog recognises the failure by name, so the name must survive");
  assert(error.message.includes("1件"), `the message must count the problem once: ${error.message}`);
  assert(!error.problems.some((problem) => problem.code === "referenced-asset-missing"),
    "one deleted material must not also be reported as a missing Asset without a place");
  const blocking = error.problems.filter((problem) => problem.severity === "blocking");
  assert(blocking.length === 1, `expected 1 blocking problem, got ${blocking.length}`);
  assert(
    error.problems.slice(0, blocking.length).every((problem) => problem.severity === "blocking"),
    "blocking problems must be listed before warnings",
  );
  // The material check names only the Component; the list still says which
  // Entity holds it.
  const material = onlyProblem(error.problems, "material-asset-missing");
  assertPlaces(material, [
    "Entity: Tram / Bus",
    "Component: Mesh Renderer",
    "Asset: 見つかりません",
  ]);

  const report = error.detail;
  for (const line of [
    "XRift Studio 公開チェックの結果",
    "作品: Tram fixture（ワールド）",
    "公開方法: ブラウザ版",
    "変換できない問題: 1件 / 注意: 3件",
    "1. [変換できない問題] マテリアルが見つかりません",
    "   Entity: Tram / Bus (entity_bus)",
    `   Asset: 見つかりません (${DELETED_MATERIAL_ID})`,
    "   コード: material-asset-missing",
  ]) {
    assert(report.includes(line), `the copied report is missing "${line}":\n${report}`);
  }

  const read = readPublishProblems(error);
  assert(read?.report === report && read.problems === error.problems,
    "the browser dialog must read the problem list the error carries");
  assert(readPublishProblems(new Error("network")) === null,
    "an unrelated failure must not be read as a problem list");
  const shaped = Object.assign(new Error("other"), { problems: [], detail: "" });
  assert(readPublishProblems(shaped) === null,
    "only the compilation error's own name may be read as a problem list");
}

/** The review list pairs each diagnostic with its names by position. */
function assertDescribedInOrder(
  diagnostics: readonly CompilerDiagnostic[],
  documents: VisualCompilerDocuments,
): void {
  const described = describeCompilerDiagnostics(diagnostics, documents);
  assert(
    described.length === diagnostics.length &&
      described.every((problem, index) => problem.code === diagnostics[index]?.code),
    "describing diagnostics must keep their order so a caller can pair them",
  );
  const unknown = describeCompilerDiagnostics(
    [{ severity: "blocking", code: "fixture", message: "fixture", entityId: "entity_gone" }],
    documents,
  );
  assertPlaces(unknown[0]!, ["Entity: 見つかりません"]);
}

/**
 * Colliders are not something a player can point at. The Inspector warns
 * about a Seat whose Entity has only a Rigid Body and a Collider, so the
 * publish check must leave that Seat out with the same warning, while a Seat
 * beside a Mesh Renderer in the same kind of body still ships.
 */
function assertColliderOnlySeatLeftOut(): void {
  const documents = fixtureDocuments();
  const scene = documents.scenes.scene_main!;
  const body = (id: string, name: string, components: SceneEntity["components"]) =>
    entity(id, name, null, [], [
      createRigidBodyComponent(`${id}_body`),
      createBoxColliderComponent(`${id}_collider`),
      ...components,
    ]);
  scene.rootEntityIds.push("entity_rigid_seat", "entity_rigid_bench");
  scene.entities.entity_rigid_seat = body("entity_rigid_seat", "Rigid Seat", [
    seat("component_rigid_seat"),
  ]);
  scene.entities.entity_rigid_bench = body("entity_rigid_bench", "Rigid Bench", [
    boxMesh("component_rigid_bench_mesh", MATERIAL_ID),
    seat("component_rigid_bench_seat"),
  ]);

  const result = compileVisualProject(documents, { generatedAt: GENERATED_AT });
  assert(result.canStage, "a Seat with only colliders must not stop the publish");
  const warned = new Set(
    result.diagnostics
      .filter((diagnostic) => diagnostic.code === "xrift-wrapper-children-required")
      .map((diagnostic) => diagnostic.componentId),
  );
  assert(warned.has("component_rigid_seat"),
    "a Seat with only a Rigid Body and a Collider must be reported");
  assert(!warned.has("component_rigid_bench_seat"),
    "a Seat beside a Mesh Renderer must not be reported");
  const world = result.overlayFiles.find((file) => file.relativePath === "src/World.tsx")?.content ?? "";
  assert((world.match(/<Seat\b/g) ?? []).length === 1,
    "only the Seat with something to sit on may be written to World.tsx");

  const runtime = compileVisualProject(documents, {
    outputMode: "classic-runtime",
    generatedAt: GENERATED_AT,
  });
  assert(runtime.canStage, "the browser publish must not stop for a Seat with only colliders");
  assert(runtimeSeats(runtime, "entity_rigid_seat") === 0 && runtimeSeats(runtime, "entity_rigid_bench") === 1,
    "the runtime manifest must leave out the same Seat World.tsx does");
}

function onlyProblem(problems: readonly PublishProblem[], code: string): PublishProblem {
  const matches = problems.filter((problem) => problem.code === code);
  assert(matches.length === 1, `expected one ${code} problem, got ${matches.length}`);
  return matches[0]!;
}

function assertPlaces(problem: PublishProblem, expected: readonly string[]): void {
  const actual = formatPublishProblemPlaces(problem);
  assert(JSON.stringify(actual) === JSON.stringify(expected),
    `${problem.code}: expected places ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
}

function seat(componentId: string): XRiftComponent {
  const component = createXriftComponent(XRIFT_COMPONENT_SCHEMA_IDS.seat, { componentId });
  assert(Boolean(component), "the official Seat could not be created");
  return component!;
}

function boxMesh(id: string, materialAssetId: string): MeshComponent {
  return {
    id,
    type: "mesh",
    enabled: true,
    geometryAssetId: "builtin_box",
    geometry: { kind: "builtin-primitive", creationId: "primitive.box", primitive: "box" },
    materialBindings: [{ slot: "default", materialAssetId }],
    castShadow: true,
    receiveShadow: true,
  };
}

function entity(
  id: string,
  name: string,
  parentId: string | null,
  children: string[],
  components: SceneEntity["components"],
): SceneEntity {
  return {
    id,
    name,
    parentId,
    children,
    enabled: true,
    components: [createTransformComponent(`${id}_transform`), ...components],
  };
}

function fixtureDocuments(
  options: { deletedMaterial?: boolean } = {},
): VisualCompilerDocuments {
  const prefabAsset: PrefabAsset = {
    id: PREFAB_ASSET_ID,
    name: "Bench",
    kind: "template",
    status: "ready",
    source: { kind: "project", relativePath: "prefabs/bench.prefab.json" },
    templateType: "prefab",
    templatePath: "prefabs/bench.prefab.json",
    prefabPath: "prefabs/bench.prefab.json",
  };
  const assets: AssetManifest = {
    schemaVersion: ASSET_MANIFEST_SCHEMA_VERSION,
    assets: {
      [MATERIAL_ID]: {
        id: MATERIAL_ID,
        name: "Plain",
        kind: "material",
        status: "ready",
        source: { kind: "document" },
        properties: normalizeMaterialProperties({ color: "#cccccc" }),
      },
      [PREFAB_ASSET_ID]: prefabAsset,
    },
  } as AssetManifest;
  const prefab: PrefabDocument = {
    schemaVersion: PREFAB_DOCUMENT_SCHEMA_VERSION,
    prefabId: "bench",
    name: "Bench",
    source: { sceneId: "scene_main", rootEntityIds: ["bench_root"] },
    rootEntityIds: ["bench_root"],
    entities: {
      bench_root: entity("bench_root", "Bench", null, [], [seat("prefab_seat")]),
    },
  } as PrefabDocument;
  const scene: SceneDocument = {
    schemaVersion: SCENE_DOCUMENT_SCHEMA_VERSION,
    sceneId: "scene_main",
    name: "Main",
    rootEntityIds: ["entity_tram", "entity_bench", "entity_station"],
    entities: {
      entity_tram: entity("entity_tram", "Tram", null, ["entity_bus"], []),
      entity_bus: entity("entity_bus", "Bus", "entity_tram", [], [
        boxMesh("component_bus_mesh", options.deletedMaterial ? DELETED_MATERIAL_ID : MATERIAL_ID),
        {
          id: "component_trigger",
          type: "interaction-trigger",
          enabled: true,
          interactivityAssetId: DELETED_GRAPH_ID,
          entityReferences: [],
          assetReferences: [],
        },
      ]),
      entity_bench: entity("entity_bench", "Bench", null, [], [seat("component_seat")]),
      entity_station: entity("entity_station", "Station", null, [], [
        {
          id: "component_station_prefab",
          type: "prefab-instance",
          enabled: true,
          prefabAssetId: PREFAB_ASSET_ID,
          sourceEntityId: "bench_root",
        },
      ]),
    },
  } as SceneDocument;
  return {
    project: {
      schemaVersion: VISUAL_PROJECT_SCHEMA_VERSION,
      projectId: "project_publish_problems",
      projectKind: "world",
      entrySceneId: "scene_main",
      scenePaths: { scene_main: "scenes/main.scene.json" },
      assetManifestPath: "assets/manifest.json",
      metadata: {
        name: "Tram fixture",
        title: "Tram fixture",
        description: "Publish problem fixture",
        createdAt: GENERATED_AT,
        updatedAt: GENERATED_AT,
      },
    },
    scenes: { scene_main: scene },
    assets,
    prefabs: { bench: prefab },
  } as VisualCompilerDocuments;
}
