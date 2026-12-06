import {
  ASSET_MANIFEST_SCHEMA_VERSION,
  normalizeMaterialProperties,
  type AssetManifest,
  type PrefabAsset,
} from "./asset-manifest";
import { compileVisualProject } from "./compiler";
import type { CompilerDiagnostic, VisualCompilerDocuments } from "./compiler/types";
import { createXriftComponent, XRIFT_COMPONENT_SCHEMA_IDS } from "./component-registry";
import { PREFAB_DOCUMENT_SCHEMA_VERSION, type PrefabDocument } from "./prefab-document";
import { VISUAL_PROJECT_SCHEMA_VERSION } from "./project-document";
import { VisualCompilationError } from "./publish";
import { describeCompilerDiagnostics } from "./publish-problem-locations";
import {
  formatPublishProblemPlaces,
  readPublishProblems,
  type PublishProblem,
} from "./publish-problems";
import {
  SCENE_DOCUMENT_SCHEMA_VERSION,
  createTransformComponent,
  type SceneDocument,
  type SceneEntity,
  type XRiftComponent,
} from "./scene-document";

function assert(condition: boolean, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

const MATERIAL_ID = "material_plain";
const PREFAB_ASSET_ID = "prefab_asset_bench";
const DELETED_GRAPH_ID = "graph_deleted";

/**
 * The publish dialog used to say only "there are 5 problems". These
 * assertions keep the three things that fixed it: each problem is counted
 * once on both publish paths, it names what the Hierarchy and Inspector show,
 * and the copied report carries what a reader needs to find it in the file.
 *
 * The project mirrors the report that started this: two Interaction Triggers
 * whose Node Graph was deleted (here one, nested under a parent), and a Seat
 * with nothing to sit on, once in the Scene and once inside a placed Prefab.
 */
export function runPublishProblemFixtureAssertions(): void {
  const documents = fixtureDocuments();
  const runtime = compileVisualProject(documents, {
    outputMode: "classic-runtime",
    generatedAt: "2026-12-06T00:00:00.000Z",
  });
  const classic = compileVisualProject(documents, {
    generatedAt: "2026-12-06T00:00:00.000Z",
  });
  assertEachProblemCountedOnce(runtime.diagnostics, "browser publish");
  assertEachProblemCountedOnce(classic.diagnostics, "desktop publish");
  assert(!runtime.canStage && !classic.canStage,
    "a world with a deleted Node Graph and an empty Seat must not publish");

  const error = new VisualCompilationError(runtime, documents, "browser");
  assert(error.name === "VisualCompilationError",
    "the dialog recognises the failure by name, so the name must survive");
  assert(error.message.includes("3件"), `the message must count each problem once: ${error.message}`);

  const blocking = error.problems.filter((problem) => problem.severity === "blocking");
  assert(blocking.length === 3, `expected 3 blocking problems, got ${blocking.length}`);
  assert(
    error.problems.slice(0, blocking.length).every((problem) => problem.severity === "blocking"),
    "blocking problems must be listed before notes",
  );

  const trigger = onlyProblem(error.problems, "interaction-trigger-asset-missing");
  assertPlaces(trigger, [
    "Entity: Tram / Bus",
    "Component: Interaction Trigger",
    "Asset: 見つかりません",
  ]);
  assert(trigger.message.includes("Inspector"),
    "the missing graph message must say where to fix it");

  const seats = error.problems.filter((problem) => problem.code === "xrift-wrapper-children-required");
  assert(seats.length === 2, `expected one Seat problem in the Scene and one in the Prefab, got ${seats.length}`);
  assert(seats.every((seat) => seat.message.includes("Mesh Renderer")),
    "the empty Seat message must say how to give it something to sit on");
  const sceneSeat = seats.find((seat) => seat.places.some((place) => place.id === "entity_bench"));
  assert(Boolean(sceneSeat), "the Scene Seat must point at its Entity");
  assertPlaces(sceneSeat!, ["Entity: Bench", "Component: Seat"]);
  const placedSeat = seats.find((seat) => seat !== sceneSeat);
  assert(Boolean(placedSeat), "the Seat inside the placed Prefab must be reported");
  assertPlaces(placedSeat!, ["Entity: Station / Bench", "Component: Seat"]);

  const report = error.detail;
  for (const line of [
    "XRift Studio 公開チェックの結果",
    "作品: Tram fixture（ワールド）",
    "公開方法: ブラウザ版",
    "変換できない問題: 3件",
    "   Entity: Tram / Bus (entity_bus)",
    "   Component: Interaction Trigger (component_trigger)",
    `   Asset: 見つかりません (${DELETED_GRAPH_ID})`,
    "   コード: interaction-trigger-asset-missing",
  ]) {
    assert(report.includes(line), `the copied report is missing "${line}":\n${report}`);
  }
  assert(report.indexOf("1. [変換できない問題]") >= 0,
    "the copied report must number problems and mark which ones stop the publish");

  const read = readPublishProblems(error);
  assert(read?.report === report && read.problems === error.problems,
    "the browser dialog must read the problem list the error carries");
  assert(readPublishProblems(new Error("network")) === null,
    "an unrelated failure must not be read as a problem list");
  const shaped = Object.assign(new Error("other"), { problems: [], detail: "" });
  assert(readPublishProblems(shaped) === null,
    "only the compilation error's own name may be read as a problem list");

  assertDescribedInOrder(runtime.diagnostics, documents);
}

function assertEachProblemCountedOnce(
  diagnostics: readonly CompilerDiagnostic[],
  label: string,
): void {
  const blocking = diagnostics.filter((diagnostic) => diagnostic.severity === "blocking");
  const triggerProblems = blocking.filter(
    (diagnostic) => diagnostic.componentId === "component_trigger",
  );
  assert(triggerProblems.length === 1,
    `${label}: the deleted Node Graph must be one problem, got ${triggerProblems.map((diagnostic) => diagnostic.code).join(", ")}`);
  assert(blocking.length === 3,
    `${label}: expected 3 blocking problems, got ${JSON.stringify(blocking.map((diagnostic) => diagnostic.code))}`);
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

function fixtureDocuments(): VisualCompilerDocuments {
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
        {
          id: "component_bus_mesh",
          type: "mesh",
          enabled: true,
          geometryAssetId: "builtin_box",
          geometry: { kind: "builtin-primitive", creationId: "primitive.box", primitive: "box" },
          materialBindings: [{ slot: "default", materialAssetId: MATERIAL_ID }],
          castShadow: true,
          receiveShadow: true,
        },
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
        createdAt: "2026-12-06T00:00:00.000Z",
        updatedAt: "2026-12-06T00:00:00.000Z",
      },
    },
    scenes: { scene_main: scene },
    assets,
    prefabs: { bench: prefab },
  } as VisualCompilerDocuments;
}
