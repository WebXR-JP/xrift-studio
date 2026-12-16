import {
  ASSET_MANIFEST_SCHEMA_VERSION,
  SCRIPT_ASSET_CONTRACT_VERSION,
  normalizeMaterialProperties,
  type AssetManifest,
} from "./asset-manifest";
import { compileVisualProject } from "./compiler";
import {
  INTERACTION_TRIGGER_MODEL_OVERLAY_PATH,
  INTERACTION_TRIGGER_OVERLAY_PATH,
  INTERACTIVITY_ENGINE_OVERLAY_PATH,
  INTERACTIVITY_GRAPH_OVERLAY_PATH,
  INTERACTIVITY_HOST_OVERLAY_PATH,
  INTERACTIVITY_VALUE_OVERLAY_PATH,
  ANIMATION_RUNTIME_OVERLAY_PATH,
  ANIMATION_MIXER_OVERLAY_PATH,
  INSTANCE_STATE_RUNTIME_HOST_OVERLAY_PATH,
  INSTANCE_STATE_RUNTIME_OVERLAY_PATH,
  PLACEMENT_HOST_OVERLAY_PATH,
  PLACEMENT_OVERLAY_PATH,
  PLAYER_RUNTIME_HOST_OVERLAY_PATH,
  PLAYER_RUNTIME_OVERLAY_PATH,
  SCENE_RUNTIME_OVERLAY_PATH,
  SCRIPT_AUDIO_SOURCE_OVERLAY_PATH,
  SCRIPT_LIGHT_OVERLAY_PATH,
  SCRIPT_PARTICLE_OVERLAY_PATH,
} from "./compiler/script-emit";
import {
  findGrabSourceEntityId,
  hasEnabledGrabbable,
  resolveSceneGrabSources,
} from "./interaction-trigger-grab";
import {
  collectInteractionTriggerTargets,
  describeInteractionTriggerAction,
  findInteractionTriggerTargetComponent,
  interactionTriggerTargetComponentKey,
  syncInteractionTriggerReferences,
} from "./interaction-trigger-targets";
import { xriftSharedActionStateId } from "../../../packages/xrift-studio-runtime/src/script/instance-state-runtime";
import {
  collectInteractivityRuntimeDiagnostics,
  collectXriftInteractionActions,
  collectXriftInteractionEventKinds,
  collectXriftInteractionIssues,
  getXriftGrabEventUsage,
  resolveXriftGrabSources,
  XRIFT_INTERACTION_EVENT_KINDS,
  XRIFT_INTERACTION_EVENT_OPERATIONS,
  getXriftInteractionScope,
  setInteractivityTriggerActionShared,
  XRIFT_INTERACTION_PROPERTIES,
  XRIFT_INTERACTION_SCOPE_LABELS,
  XRIFT_INTERACTION_SCOPE_NOTES,
  collectXriftInteractionPrograms,
  configureInteractivityTriggerAction,
  createDefaultKhrInteractivityExtension,
  cloneKhrInteractivityExtension,
  setInteractivityTriggerActionAsset,
  setInteractivityTriggerActionValue,
  validateKhrInteractivityExtension,
  XRIFT_INTERACTION_OPERATIONS,
  XRIFT_INTERACTION_PLAYER_ENTITY_ID,
  XRIFT_INTERACTION_SCENE_ENTITY_ID,
  XRIFT_INTERACTION_SELF_ENTITY_ID,
  getXriftInteractionProperties,
  getXriftInteractionProperty,
  type KhrInteractivityExtension,
  type KhrInteractivityGraph,
  type XriftInteractionEventKind,
} from "./interactivity-graph";
import {
  appendInteractivityOperation,
  connectInteractivityFlow,
  createInteractionTriggerGraphExtension,
} from "./interactivity-recipes";
import { VISUAL_PROJECT_SCHEMA_VERSION } from "./project-document";
import {
  SCENE_DOCUMENT_SCHEMA_VERSION,
  createScriptComponent,
  type SceneDocument,
  type SceneEntity,
  type XRiftComponent,
} from "./scene-document";
import {
  DEFAULT_SCRIPT_TEMPLATE_ID,
  createScriptTemplateSource,
} from "./scripting/script-templates";
import {
  createXriftComponent,
  XRIFT_COMPONENT_SCHEMA_IDS,
} from "./component-registry";

/**
 * Interaction Trigger contract, from the graph through to published output.
 *
 * The three surfaces that can drift apart are covered together on purpose: the
 * shared parse the runtime uses, the Editor's target list, and the emitted
 * world. A trigger that reads as configured in the Editor while the published
 * world drops it is the failure this suite exists to catch.
 */
export function runInteractionTriggerFixtureAssertions(): void {
  assertSeededGraphValidates();
  assertConfiguredActionIsParsed();
  assertUnfinishedActionIsReported();
  assertToggleRejectsNonBooleanProperty();
  assertWalkStopsAtUnsupportedOperation();
  assertSceneTargetsListWritableComponentsOnly();
  assertTargetRowsAreToldApartByKind();
  assertUnnamedComponentIsCompleteWhereNoneCanBeNamed();
  assertEntityReferencesFollowTheGraph();
  assertTextIsAWritableTarget();
  assertSceneTargetCoversTheSettingsPanel();
  assertAssetValuedActionRecordsItsDependency();
  assertPublishedWorldCarriesTheCompositorForAGraph();
  assertPlayerTeleportReachesThePublishedWorld();
  assertWiredValueKeepsItsAction();
  assertEveryActionSaysWhoSeesIt();
  assertSharedActionReachesTheRoom();
  assertPublishedWorldRunsTheTrigger();
  assertPublishedWorldRunsAGraphNobodyPresses();
  assertPublishedItemKeepsItsBehaviorToItself();
  assertPublishedWorldOmitsTheUnusedInteractionEmitter();
  assertRuntimeJsonOutputCarriesTheTrigger();
  assertGrabEntriesAreReadByEvent();
  assertGrabComesFromTheNearestGrabbable();
  assertPublishedWorldRunsAGraphOnGrab();
  assertPublishedWorldOffersUseOnlyWhenAGraphListens();
  assertPressOnAHeldObjectStaysAPress();
  assertGrabGraphWithoutAGrabbableIsReported();
  assertRuntimeJsonOutputPairsTheGrabbable();
}

const GRAPH_ASSET_ID = "asset_interactivity_trigger";
const GRAB_GRAPH_ASSET_ID = "asset_interactivity_grab";
const AUDIO_ASSET_ID = "asset_audio_click";
const SKYBOX_ASSET_ID = "asset_skybox_sunset";
const MATERIAL_ASSET_ID = "asset_material_plain";

function graphOf(extension: KhrInteractivityExtension): KhrInteractivityGraph {
  return extension.graphs[0] as KhrInteractivityGraph;
}

function assert(condition: boolean, message: string): void {
  if (!condition) throw new Error(`Interaction trigger fixture failed: ${message}`);
}

/** onInteract -> set the Audio Source's playback to "play". */
function buildPlaySoundGraph(): KhrInteractivityExtension {
  const extension = createInteractionTriggerGraphExtension();
  const graph = graphOf(extension);
  const action = appendInteractivityOperation(
    graph,
    XRIFT_INTERACTION_OPERATIONS.setProperty,
    { x: 400, y: 160 },
  );
  configureInteractivityTriggerAction(graph, action, {
    entityId: "entity_speaker",
    componentId: "component_audio",
    targetKind: "audio-source",
    property: "playback",
  });
  connectInteractivityFlow(graph, 0, "out", action);
  return extension;
}

function assertSeededGraphValidates(): void {
  const extension = createInteractionTriggerGraphExtension();
  const diagnostics = validateKhrInteractivityExtension(extension);
  assert(
    diagnostics.every((diagnostic) => diagnostic.severity !== "error"),
    "the seeded interaction graph does not pass KHR validation",
  );
  assert(
    graphOf(extension).declarations?.[0]?.extension ===
      "XRIFT_studio_interaction",
    "the seeded entry point does not declare its defining extension",
  );
  // An extension operation without a dedicated template would only be
  // preserved generically, which is what the palette entry prevents.
  assert(
    !diagnostics.some((diagnostic) =>
      diagnostic.message.includes("preserved generically"),
    ),
    "the interact entry point has no editor template",
  );
}

function assertConfiguredActionIsParsed(): void {
  const extension = buildPlaySoundGraph();
  assert(
    validateKhrInteractivityExtension(extension).every(
      (diagnostic) => diagnostic.severity !== "error",
    ),
    "a configured trigger graph does not validate",
  );
  const programs = collectXriftInteractionPrograms(extension);
  assert(programs.length === 1, "the interact entry point was not found");
  const action = programs[0]?.actions[0];
  assert(
    action?.entityId === "entity_speaker" &&
      action.componentId === "component_audio" &&
      action.target === "audio-source" &&
      action.property === "playback" &&
      action.mode === "set" &&
      action.value?.kind === "enum" &&
      action.value.value === "play",
    "the configured action was not parsed back from the graph",
  );
  assert(
    collectXriftInteractionIssues(extension).length === 0,
    "a fully configured action was reported as unfinished",
  );
  assert(
    collectInteractivityRuntimeDiagnostics(extension).length === 0,
    "a runnable trigger graph produced runtime warnings",
  );
}

function assertUnfinishedActionIsReported(): void {
  // A freshly placed action already points at the Entity the graph is attached
  // to, so it is complete before the author has chosen anything. That is what
  // lets one graph sit on many Entities.
  {
    const extension = createInteractionTriggerGraphExtension();
    const graph = graphOf(extension);
    const action = appendInteractivityOperation(
      graph,
      XRIFT_INTERACTION_OPERATIONS.setProperty,
      { x: 400, y: 160 },
    );
    connectInteractivityFlow(graph, 0, "out", action);
    const program = collectXriftInteractionPrograms(extension)[0];
    assert(
      program?.actions[0]?.entityId === XRIFT_INTERACTION_SELF_ENTITY_ID,
      "a new action did not default to the Entity the graph is attached to",
    );
    assert(
      collectInteractivityRuntimeDiagnostics(extension).length === 0,
      "a new action was reported as unfinished",
    );
  }

  const extension = createInteractionTriggerGraphExtension();
  const graph = graphOf(extension);
  const action = appendInteractivityOperation(
    graph,
    XRIFT_INTERACTION_OPERATIONS.setProperty,
    { x: 400, y: 160 },
  );
  connectInteractivityFlow(graph, 0, "out", action);
  // Clearing the Entity by hand is still an unfinished action.
  graph.nodes![action]!.configuration!.entity = { value: [""] };
  assert(
    collectXriftInteractionPrograms(extension)[0]?.actions.length === 0,
    "an action with no target was treated as runnable",
  );
  assert(
    collectXriftInteractionIssues(extension).some(
      (issue) => issue.reason === "incomplete-configuration",
    ),
    "an action with no target was not reported",
  );
  assert(
    collectInteractivityRuntimeDiagnostics(extension).length === 1,
    "the Editor diagnostics list does not mention the unfinished action",
  );
}

function assertToggleRejectsNonBooleanProperty(): void {
  const extension = createInteractionTriggerGraphExtension();
  const graph = graphOf(extension);
  const toggle = appendInteractivityOperation(
    graph,
    XRIFT_INTERACTION_OPERATIONS.toggleProperty,
    { x: 400, y: 160 },
  );
  connectInteractivityFlow(graph, 0, "out", toggle);
  const applied = configureInteractivityTriggerAction(graph, toggle, {
    entityId: "entity_speaker",
    componentId: "component_audio",
    targetKind: "audio-source",
    property: "volume",
  });
  assert(applied, "configuring a toggle target was rejected outright");
  assert(
    collectXriftInteractionIssues(extension).some(
      (issue) => issue.reason === "unsupported-toggle",
    ),
    "toggling a numeric property was not reported",
  );
  assert(
    collectXriftInteractionPrograms(extension)[0]?.actions.length === 0,
    "toggling a numeric property was treated as runnable",
  );
}

function assertWalkStopsAtUnsupportedOperation(): void {
  const extension = createInteractionTriggerGraphExtension();
  const graph = graphOf(extension);
  const ignored = appendInteractivityOperation(graph, "flow/doN", {
    x: 300,
    y: 160,
  });
  const action = appendInteractivityOperation(
    graph,
    XRIFT_INTERACTION_OPERATIONS.setProperty,
    { x: 600, y: 160 },
  );
  configureInteractivityTriggerAction(graph, action, {
    entityId: "entity_speaker",
    componentId: "",
    targetKind: "entity",
    property: "enabled",
  });
  connectInteractivityFlow(graph, 0, "out", ignored);
  connectInteractivityFlow(graph, ignored, "out", action);
  assert(
    collectXriftInteractionPrograms(extension)[0]?.actions.length === 0,
    "the walk ran an action behind an unimplemented operation",
  );
}

function assertSceneTargetsListWritableComponentsOnly(): void {
  const targets = collectInteractionTriggerTargets(buildScene());
  const speaker = targets.find((target) => target.entityId === "entity_speaker");
  assert(Boolean(speaker), "the target Entity is missing from the list");
  assert(
    speaker!.components.some(
      (component) =>
        component.componentId === "" && component.targetKind === "entity",
    ),
    "the Entity itself is not offered as a target",
  );
  assert(
    speaker!.components.some(
      (component) => component.componentId === "component_audio",
    ),
    "the Audio Source is not offered as a target",
  );
  assert(
    speaker!.components.every(
      (component) => component.componentId !== "component_mesh",
    ),
    "a Component with no writable property was offered as a target",
  );
  const button = targets.find((target) => target.entityId === "entity_button");
  assert(
    button?.path === "Button",
    "the target path does not name the Entity",
  );
}

/**
 * Every row a picker offers can be chosen, and reads back as itself.
 *
 * The rows of「このグラフが付いたEntity」have no Component id to give, so seven
 * of its nine share an empty one. A picker that told rows apart by id took the
 * first of them for all seven: choosing「音源」wrote「表示」on the Entity, and a
 * recipe's Material node - written without an id - showed as the Entity's own
 * row with the wrong property under it. An item's graph points at its own
 * Entity by default, so that was the first thing anyone composing「掴んだら」met.
 */
function assertTargetRowsAreToldApartByKind(): void {
  const targets = collectInteractionTriggerTargets(buildScene());
  for (const target of targets) {
    const keys = target.components.map(interactionTriggerTargetComponentKey);
    assert(
      new Set(keys).size === keys.length,
      `two rows of ${target.name} cannot be told apart in a picker: ${keys.join()}`,
    );
    for (const component of target.components) {
      assert(
        findInteractionTriggerTargetComponent(
          targets,
          target.entityId,
          component.componentId,
          component.targetKind,
        ) === component,
        `${target.name} / ${component.label} reads back as another row`,
      );
    }
  }

  // What a recipe writes: the graph's own Entity, a kind, and no Component id.
  for (const targetKind of ["material", "transform"] as const) {
    const row = findInteractionTriggerTargetComponent(
      targets,
      XRIFT_INTERACTION_SELF_ENTITY_ID,
      "",
      targetKind,
    );
    assert(
      row?.targetKind === targetKind,
      `a ${targetKind} action written without a Component id shows as ${row?.label ?? "no row"}`,
    );
  }
  const described = describeInteractionTriggerAction(targets, {
    entityId: XRIFT_INTERACTION_SELF_ENTITY_ID,
    componentId: "",
    targetKind: "material",
    property: "emissive",
    mode: "set",
    value: [1, 1, 1],
  });
  const selfRows =
    targets.find((target) => target.entityId === XRIFT_INTERACTION_SELF_ENTITY_ID)
      ?.components ?? [];
  const materialLabel = selfRows.find((row) => row.targetKind === "material")?.label;
  const entityLabel = selfRows.find((row) => row.targetKind === "entity")?.label;
  assert(
    Boolean(materialLabel) &&
      described.includes(` / ${materialLabel} `) &&
      !described.includes(` / ${entityLabel} `),
    `a Material action on the graph's own Entity is described as: ${described}`,
  );

  // An id still has to agree where it singles a Component out: an Audio Source
  // action that names none of this Entity's is not one of its rows.
  assert(
    findInteractionTriggerTargetComponent(
      targets,
      "entity_speaker",
      "",
      "audio-source",
    ) === undefined,
    "an Audio Source action naming no Component was shown as a configured row",
  );
  assert(
    findInteractionTriggerTargetComponent(
      targets,
      "entity_speaker",
      "component_audio",
      "audio-source",
    )?.componentId === "component_audio",
    "the Audio Source row is no longer found by its id",
  );
  // Animation has had no Component since v1, so an id left by an older graph
  // does not make its row unfindable.
  assert(
    findInteractionTriggerTargetComponent(
      targets,
      XRIFT_INTERACTION_SELF_ENTITY_ID,
      "component-animation-removed",
      "animation",
    )?.targetKind === "animation",
    "an Animation action carrying a stale Component id lost its row",
  );
}

/**
 * An action is complete without a Component id where none can be named.
 *
 * The applier takes whichever Light or Audio Source the Entity has when an
 * action names none, and ignores the id for animation altogether. The parse
 * the Editor reads still asked for one, so a node that ran was listed as「この
 * ノードと、ここから先のflowは動きません」and left out of what a press or a grab
 * is said to do. On the graph's own Entity there is no id to give, which made
 * that warning one an author could not clear.
 */
function assertUnnamedComponentIsCompleteWhereNoneCanBeNamed(): void {
  const build = (
    entityId: string,
    targetKind: "audio-source" | "light" | "particle" | "animation",
    property: string,
  ): KhrInteractivityExtension => {
    const extension = createInteractionTriggerGraphExtension("grab");
    const graph = graphOf(extension);
    const action = appendInteractivityOperation(
      graph,
      XRIFT_INTERACTION_OPERATIONS.setProperty,
      { x: 400, y: 160 },
    );
    assert(
      configureInteractivityTriggerAction(graph, action, {
        entityId,
        componentId: "",
        targetKind,
        property,
      }),
      `the fixture could not write ${targetKind}.${property}`,
    );
    connectInteractivityFlow(graph, 0, "out", action);
    return extension;
  };
  const runs = (extension: KhrInteractivityExtension): boolean =>
    collectXriftInteractionIssues(extension).length === 0 &&
    collectInteractivityRuntimeDiagnostics(extension).length === 0 &&
    collectXriftInteractionPrograms(extension)[0]?.actions.length === 1 &&
    collectXriftInteractionActions(extension).length === 1;

  for (const [targetKind, property] of [
    ["audio-source", "playback"],
    ["light", "enabled"],
    ["particle", "emitting"],
    ["animation", "playing"],
  ] as const) {
    assert(
      runs(build(XRIFT_INTERACTION_SELF_ENTITY_ID, targetKind, property)),
      `${targetKind}.${property} on the graph's own Entity is reported as unfinished`,
    );
  }
  assert(
    runs(build("entity_speaker", "animation", "playing")),
    "an Animation action is reported as unfinished for naming no Component",
  );

  // A named Entity's Audio Source does have an id, and the picker supplies it:
  // leaving it out there is still an action nobody finished.
  const unnamed = build("entity_speaker", "audio-source", "playback");
  assert(
    collectXriftInteractionIssues(unnamed).some(
      (issue) => issue.reason === "incomplete-configuration",
    ) && collectXriftInteractionPrograms(unnamed)[0]?.actions.length === 0,
    "an Audio Source action on a named Entity was accepted without its Component",
  );
}

function assertEntityReferencesFollowTheGraph(): void {
  const documents = buildDocuments();
  const synced = syncInteractionTriggerReferences(
    documents.scenes.scene_main,
    documents.assets,
  );
  const trigger = synced.entities.entity_button?.components.find(
    (component) => component.type === "interaction-trigger",
  );
  assert(
    trigger?.type === "interaction-trigger" &&
      trigger.entityReferences.join(",") === "entity_sign,entity_speaker",
    "the trigger's entityReferences were not derived from its graph",
  );
}

/**
 * Text is offered as a target.
 *
 * The Component was in every Inspector list and in none of the trigger
 * pickers, so「文字を変える」was a feature the Editor advertised and the graph
 * could not reach. A picker that cannot name it is the same as not having it.
 */
function assertTextIsAWritableTarget(): void {
  const documents = buildDocuments();
  const targets = collectInteractionTriggerTargets(
    documents.scenes.scene_main,
    documents.assets,
  );
  const sign = targets.find((target) => target.entityId === "entity_sign");
  const text = sign?.components.find(
    (component) => component.targetKind === "text",
  );
  assert(Boolean(text), "the Text Component is not offered as a target");
  assert(
    text!.componentId === "component_sign_text",
    "the Text target does not name the Component it writes",
  );
  for (const name of ["text", "color", "fontSize", "fontWeight", "fontId"]) {
    assert(
      text!.properties.some((property) => property.name === name),
      `the Text target does not offer ${name}`,
    );
  }
  assert(
    text!.properties.find((property) => property.name === "text")?.kind ===
      "string",
    "the Text content is not offered as free text",
  );
}

/**
 * Every viewer-facing Scene setting is reachable from a graph.
 *
 * The complaint that produced this was「設定にあるのにグラフから触れない」, so
 * the test is the settings panel rather than a list someone remembered to
 * update. Editor-only rows — the gizmo, the grid, the editor background — are
 * deliberately absent: they are not part of what a viewer sees.
 */
function assertSceneTargetCoversTheSettingsPanel(): void {
  const scene = getXriftInteractionProperties("scene").map(
    (property) => property.name,
  );
  for (const name of [
    "postprocessing",
    "bloom",
    "ao",
    "grading",
    "exposure",
    "fog",
    "ambient",
    "skybox",
    "skyboxIbl",
    "skyboxImage",
    "cameraFov",
  ]) {
    assert(scene.includes(name), `the Scene target does not offer ${name}`);
  }
  const image = getXriftInteractionProperty("scene", "skyboxImage");
  assert(
    image?.kind === "asset" &&
      (image.assetKinds ?? []).includes("skybox") &&
      (image.assetKinds ?? []).includes("texture"),
    "the sky image is not offered as an Asset the author can pick",
  );
}

/**
 * An Asset a graph points at becomes a recorded dependency.
 *
 * Nothing in the Scene document mentions a sky a button switches to, so
 * without this the compiler has no reason to publish the image and the swap
 * would work in Play and do nothing in the world that shipped.
 */
function assertAssetValuedActionRecordsItsDependency(): void {
  const documents = buildDocuments();
  const graphAsset = documents.assets.assets[GRAPH_ASSET_ID];
  if (graphAsset?.kind !== "interactivity") {
    throw new Error("the fixture's Interactivity Asset is missing");
  }
  const extension = cloneKhrInteractivityExtension(graphAsset.extension);
  const graph = graphOf(extension);
  const swap = appendInteractivityOperation(
    graph,
    XRIFT_INTERACTION_OPERATIONS.setProperty,
    { x: 1000, y: 160 },
  );
  assert(
    configureInteractivityTriggerAction(graph, swap, {
      entityId: XRIFT_INTERACTION_SCENE_ENTITY_ID,
      componentId: "",
      targetKind: "scene",
      property: "skyboxImage",
    }),
    "the sky image action could not be targeted",
  );
  assert(
    setInteractivityTriggerActionAsset(graph, swap, SKYBOX_ASSET_ID),
    "the sky image action could not be pointed at an Asset",
  );
  const parsed = collectXriftInteractionActions(extension).find(
    (action) => action.property === "skyboxImage",
  );
  assert(
    parsed?.value?.kind === "asset" && parsed.value.value === SKYBOX_ASSET_ID,
    "the Asset id was not read back from the action's configuration",
  );

  const swapped = {
    ...documents,
    assets: {
      ...documents.assets,
      assets: {
        ...documents.assets.assets,
        [GRAPH_ASSET_ID]: { ...graphAsset, extension },
      },
    },
  };
  const synced = syncInteractionTriggerReferences(
    swapped.scenes.scene_main,
    swapped.assets,
  );
  const trigger = synced.entities.entity_button?.components.find(
    (component) => component.type === "interaction-trigger",
  );
  assert(
    trigger?.type === "interaction-trigger" &&
      trigger.assetReferences.join(",") === SKYBOX_ASSET_ID,
    "the trigger's assetReferences were not derived from its graph",
  );
}

/**
 * A world whose Scene has post effects off still ships the compositor when a
 * graph can turn them on.
 *
 * Otherwise「画質を上げる」publishes, validates, and does nothing — which is
 * worse than refusing to publish it.
 */
/**
 * An action marked as the room's has to travel, and only where it can.
 *
 * The share flag rides in `configuration` beside the target, because 「みんなに
 * 見せる」is authoring intent rather than a quantity. It is refused on a
 * `viewer`-scoped property: synchronising the picture would decide for the
 * person on the slowest headset, and synchronising a teleport would move
 * somebody who pressed nothing.
 */
function assertSharedActionReachesTheRoom(): void {
  const documents = buildDocuments();
  const graphAsset = documents.assets.assets[GRAPH_ASSET_ID];
  if (graphAsset?.kind !== "interactivity") {
    throw new Error("the fixture's Interactivity Asset is missing");
  }
  const extension = cloneKhrInteractivityExtension(graphAsset.extension);
  const graph = graphOf(extension);

  const open = appendInteractivityOperation(
    graph,
    XRIFT_INTERACTION_OPERATIONS.setProperty,
    { x: 1000, y: 800 },
  );
  configureInteractivityTriggerAction(graph, open, {
    entityId: "entity_sign",
    componentId: "",
    targetKind: "transform",
    property: "position",
  });
  assert(
    setInteractivityTriggerActionShared(graph, open, true),
    "a world-scoped action refused to be shared",
  );

  // The picture belongs to whoever is looking at it, and always will.
  const fade = appendInteractivityOperation(
    graph,
    XRIFT_INTERACTION_OPERATIONS.setProperty,
    { x: 1000, y: 960 },
  );
  configureInteractivityTriggerAction(graph, fade, {
    entityId: XRIFT_INTERACTION_SCENE_ENTITY_ID,
    componentId: "",
    targetKind: "scene",
    property: "fade",
  });
  assert(
    !setInteractivityTriggerActionShared(graph, fade, true),
    "a viewer-scoped action was allowed to be shared",
  );

  const actions = collectXriftInteractionActions(extension);
  assert(
    actions.find((action) => action.nodeIndex === open)?.shared === true,
    "the shared flag did not survive the walk",
  );
  assert(
    actions.find((action) => action.nodeIndex === fade)?.shared !== true,
    "a Scene action came back shared",
  );

  // Two viewers must compute the same id, or the room never agrees. The id is
  // derived from what the action is, and the self sentinel has to be resolved
  // first or one id would mean several doors.
  const first = xriftSharedActionStateId({
    entityId: "entity_sign",
    componentId: null,
    targetKind: "transform",
    property: "position",
  });
  const second = xriftSharedActionStateId({
    entityId: "entity_sign",
    componentId: null,
    targetKind: "transform",
    property: "position",
  });
  assert(first === second, "the same action produced two different state ids");
  assert(
    first !==
      xriftSharedActionStateId({
        entityId: "entity_button",
        componentId: null,
        targetKind: "transform",
        property: "position",
      }),
    "two different Entities share one state id",
  );

  // And the published world has to carry the bridge, or the flag is a promise
  // nothing keeps.
  const result = compileVisualProject(
    {
      ...documents,
      assets: {
        ...documents.assets,
        assets: {
          ...documents.assets.assets,
          [GRAPH_ASSET_ID]: { ...graphAsset, extension },
        },
      },
    },
    { generatedAt: "2026-09-01T00:00:00.000Z" },
  );
  const world = result.overlayFiles.find(
    (file) => file.relativePath === "src/World.tsx",
  )?.content;
  assert(
    (world ?? "").includes("<XriftInstanceStateRuntime />"),
    "a world with a shared action does not mount the instance bridge",
  );
  for (const path of [
    INSTANCE_STATE_RUNTIME_OVERLAY_PATH,
    INSTANCE_STATE_RUNTIME_HOST_OVERLAY_PATH,
  ]) {
    assert(
      result.overlayFiles.some((file) => file.relativePath === path),
      `the published world is missing ${path}`,
    );
  }
  const host = result.overlayFiles.find(
    (file) => file.relativePath === INSTANCE_STATE_RUNTIME_HOST_OVERLAY_PATH,
  )?.content;
  assert(
    (host ?? "").includes("useInstanceStateContext"),
    "the emitted bridge does not go through XRift's own instance state",
  );
}

/**
 * Every action has to say who sees it.
 *
 * A trigger graph runs in the runtime of whoever pressed the button, so today
 * every action reaches one viewer. For the Scene and the player that is the
 * design; for a door, a colour or a clip it is a gap nothing on screen admitted
 * to. An author cannot discover it alone in the editor - it takes a second
 * person in the room - so the sentence the Editor shows carries it.
 */
function assertEveryActionSaysWhoSeesIt(): void {
  for (const descriptor of XRIFT_INTERACTION_PROPERTIES) {
    const scope = getXriftInteractionScope(descriptor.target);
    assert(
      scope === "viewer" || scope === "world",
      `${descriptor.target}.${descriptor.name} has no scope`,
    );
    // The Scene and the player belong to one viewer by design; anything else
    // is world content that simply is not synchronised yet. A new target that
    // silently lands in the wrong half is the failure this catches.
    const expected =
      descriptor.target === "scene" || descriptor.target === "player"
        ? "viewer"
        : "world";
    assert(
      scope === expected,
      `${descriptor.target}.${descriptor.name} claims the ${scope} scope, expected ${expected}`,
    );
  }
  assert(
    Boolean(XRIFT_INTERACTION_SCOPE_NOTES.viewer) &&
      Boolean(XRIFT_INTERACTION_SCOPE_NOTES.world),
    "a scope has no sentence to show the author",
  );

  // And the sentence the Editor renders has to carry it, or the registry knows
  // something the author never sees.
  const targets = collectInteractionTriggerTargets(buildScene());
  const described = describeInteractionTriggerAction(targets, {
    entityId: "entity_sign",
    componentId: "",
    targetKind: "transform",
    property: "position",
    mode: "set",
    value: [0, 1, 0],
  });
  assert(
    described.includes(XRIFT_INTERACTION_SCOPE_LABELS.world),
    `a world-scoped action did not say who sees it: ${described}`,
  );
}

/**
 * A value that comes from the graph must not erase the action that writes it.
 *
 * The static walk has no evaluator, so it used to drop any action whose value
 * socket was wired. The action was still perfectly well configured - it named
 * an Entity, a Component and a property - and the interpreter ran it, but the
 * Editor called the node unfinished and the compiler never learned the Entity
 * was a dependency. Recording it as `linked` says the one true thing the walk
 * knows: what the action writes to, and that only the interpreter can say with
 * what.
 */
function assertWiredValueKeepsItsAction(): void {
  const documents = buildDocuments();
  const graphAsset = documents.assets.assets[GRAPH_ASSET_ID];
  if (graphAsset?.kind !== "interactivity") {
    throw new Error("the fixture's Interactivity Asset is missing");
  }
  const extension = cloneKhrInteractivityExtension(graphAsset.extension);
  const graph = graphOf(extension);
  const move = appendInteractivityOperation(
    graph,
    XRIFT_INTERACTION_OPERATIONS.setProperty,
    { x: 1000, y: 640 },
  );
  assert(
    configureInteractivityTriggerAction(graph, move, {
      entityId: "entity_sign",
      componentId: "",
      targetKind: "transform",
      property: "position",
    }),
    "the transform action could not be targeted",
  );
  const literal = collectXriftInteractionActions(extension).find(
    (action) => action.nodeIndex === move,
  );
  assert(
    literal?.value?.kind === "vector3",
    "a literal transform action did not parse",
  );

  // Replace the literal with a wire, the way an author does when the value
  // should be computed.
  const source = appendInteractivityOperation(graph, "math/add", {
    x: 760,
    y: 640,
  });
  const node = graph.nodes?.[move];
  if (!node) throw new Error("the action node vanished");
  node.values = { ...(node.values ?? {}), value: { node: source, socket: "value" } };

  const wired = collectXriftInteractionActions(extension).find(
    (action) => action.nodeIndex === move,
  );
  assert(
    wired !== undefined,
    "an action whose value comes from the graph vanished from the walk",
  );
  assert(
    wired?.value?.kind === "linked" &&
      wired.entityId === "entity_sign" &&
      wired.property === "position",
    "a linked action lost the target it plainly names",
  );

  // And the Editor must stop calling a finished node unfinished.
  assert(
    !collectInteractivityRuntimeDiagnostics(extension).some((diagnostic) =>
      diagnostic.message.includes("まだ決まっていない"),
    ),
    "a wired value is still reported as an unconfigured action",
  );

  // The dependency it names has to survive into the Component, or the compiler
  // publishes a world whose trigger writes to an Entity it never emitted.
  const assets = {
    ...documents.assets,
    assets: {
      ...documents.assets.assets,
      [GRAPH_ASSET_ID]: { ...graphAsset, extension },
    },
  };
  const synced = syncInteractionTriggerReferences(
    documents.scenes.scene_main,
    assets,
  );
  const trigger = synced.entities.entity_button?.components.find(
    (component) => component.type === "interaction-trigger",
  );
  assert(
    trigger?.type === "interaction-trigger" &&
      trigger.entityReferences.includes("entity_sign"),
    "a linked action's Entity dependency was dropped",
  );
}

/**
 * A graph that moves the player has to move them after upload too.
 *
 * The player is reached through a bridge the host parks on the scene, so the
 * published world needs both the bridge module and the component that fills it
 * in - and it must not record the player stand-in as an Entity dependency,
 * because there is no such Entity for the compiler to emit.
 */
function assertPlayerTeleportReachesThePublishedWorld(): void {
  const documents = buildDocuments();
  const graphAsset = documents.assets.assets[GRAPH_ASSET_ID];
  if (graphAsset?.kind !== "interactivity") {
    throw new Error("the fixture's Interactivity Asset is missing");
  }
  const extension = cloneKhrInteractivityExtension(graphAsset.extension);
  const graph = graphOf(extension);
  const move = appendInteractivityOperation(
    graph,
    XRIFT_INTERACTION_OPERATIONS.setProperty,
    { x: 1000, y: 480 },
  );
  assert(
    configureInteractivityTriggerAction(graph, move, {
      entityId: XRIFT_INTERACTION_PLAYER_ENTITY_ID,
      componentId: "",
      targetKind: "player",
      property: "teleport",
    }),
    "the teleport action could not be targeted at the player",
  );
  const parsed = collectXriftInteractionActions(extension).find(
    (action) => action.target === "player",
  );
  assert(
    parsed?.property === "teleport" && parsed.value?.kind === "vector3",
    "the teleport action did not parse as a vector3 write on the player",
  );

  const assets = {
    ...documents.assets,
    assets: {
      ...documents.assets.assets,
      [GRAPH_ASSET_ID]: { ...graphAsset, extension },
    },
  };
  const synced = syncInteractionTriggerReferences(
    documents.scenes.scene_main,
    assets,
  );
  for (const entity of Object.values(synced.entities)) {
    for (const component of entity.components) {
      if (component.type !== "interaction-trigger") continue;
      assert(
        !(component.entityReferences ?? []).includes(
          XRIFT_INTERACTION_PLAYER_ENTITY_ID,
        ),
        "the player stand-in was recorded as an Entity dependency",
      );
    }
  }

  const result = compileVisualProject(
    {
      ...documents,
      scenes: { ...documents.scenes, scene_main: synced },
      assets,
    },
    { generatedAt: "2026-09-01T00:00:00.000Z" },
  );
  const world = result.overlayFiles.find(
    (file) => file.relativePath === "src/World.tsx",
  )?.content;
  assert(Boolean(world), "World.tsx was not emitted");
  assert(
    world!.includes("<XriftPlayerRuntime />"),
    "the player bridge was left out of a world whose graph teleports",
  );
  for (const path of [
    PLAYER_RUNTIME_OVERLAY_PATH,
    PLAYER_RUNTIME_HOST_OVERLAY_PATH,
  ]) {
    assert(
      result.overlayFiles.some((file) => file.relativePath === path),
      `the published world is missing ${path}`,
    );
  }
  const host = result.overlayFiles.find(
    (file) => file.relativePath === PLAYER_RUNTIME_HOST_OVERLAY_PATH,
  )?.content;
  assert(
    (host ?? "").includes("useTeleportContext"),
    "the emitted player bridge does not go through the platform's teleport",
  );
}

function assertPublishedWorldCarriesTheCompositorForAGraph(): void {
  const documents = buildDocuments();
  const graphAsset = documents.assets.assets[GRAPH_ASSET_ID];
  if (graphAsset?.kind !== "interactivity") {
    throw new Error("the fixture's Interactivity Asset is missing");
  }
  const extension = cloneKhrInteractivityExtension(graphAsset.extension);
  const graph = graphOf(extension);
  const brighten = appendInteractivityOperation(
    graph,
    XRIFT_INTERACTION_OPERATIONS.toggleProperty,
    { x: 1000, y: 320 },
  );
  configureInteractivityTriggerAction(graph, brighten, {
    entityId: XRIFT_INTERACTION_SCENE_ENTITY_ID,
    componentId: "",
    targetKind: "scene",
    property: "postprocessing",
  });
  const result = compileVisualProject(
    {
      ...documents,
      assets: {
        ...documents.assets,
        assets: {
          ...documents.assets.assets,
          [GRAPH_ASSET_ID]: { ...graphAsset, extension },
        },
      },
    },
    { generatedAt: "2026-08-29T00:00:00.000Z" },
  );
  const world = result.overlayFiles.find(
    (file) => file.relativePath === "src/World.tsx",
  )?.content;
  assert(Boolean(world), "World.tsx was not emitted");
  assert(
    world!.includes("<ScenePostprocessing settings={"),
    "the compositor was left out of a world whose graph turns it on",
  );
  assert(
    result.overlayFiles.some(
      (file) =>
        file.relativePath === "src/xrift-studio/scene-postprocessing.tsx",
    ) &&
      result.overlayFiles.some(
        (file) => file.relativePath === "src/xrift-studio/scene-runtime.tsx",
      ),
    "the compositor shipped without the Scene bridge it reads",
  );
  const compositor = result.overlayFiles.find(
    (file) => file.relativePath === "src/xrift-studio/scene-postprocessing.tsx",
  )?.content;
  assert(
    compositor!.includes('from "./scene-runtime"'),
    "the staged compositor keeps a package path the flat world cannot resolve",
  );
}

/**
 * A timeline graph reaches the published world.
 *
 * The compiler decided whether to carry the trigger runtime by asking whether
 * the Asset had an `xrift/onInteract` entry. A graph whose entry is
 * `event/onStart` — an opening sequence, the thing the timeline is for — has
 * none, so it ran in Studio Play and was dropped from the world that shipped.
 */
function assertPublishedWorldRunsAGraphNobodyPresses(): void {
  const documents = buildDocuments();
  const graphAsset = documents.assets.assets[GRAPH_ASSET_ID];
  if (graphAsset?.kind !== "interactivity") {
    throw new Error("the fixture's Interactivity Asset is missing");
  }
  const extension = createDefaultKhrInteractivityExtension();
  const graph = graphOf(extension);
  graph.nodes = [];
  graph.declarations = [];
  const start = appendInteractivityOperation(graph, "event/onStart", { x: 0, y: 0 });
  const reveal = appendInteractivityOperation(
    graph,
    XRIFT_INTERACTION_OPERATIONS.setProperty,
    { x: 320, y: 0 },
  );
  configureInteractivityTriggerAction(graph, reveal, {
    entityId: "entity_sign",
    componentId: "",
    targetKind: "entity",
    property: "enabled",
  });
  connectInteractivityFlow(graph, start, "out", reveal);

  const result = compileVisualProject(
    {
      ...documents,
      assets: {
        ...documents.assets,
        assets: {
          ...documents.assets.assets,
          [GRAPH_ASSET_ID]: { ...graphAsset, extension },
        },
      },
    },
    { generatedAt: "2026-08-29T00:00:00.000Z" },
  );
  const world = result.overlayFiles.find(
    (file) => file.relativePath === "src/World.tsx",
  )?.content;
  assert(Boolean(world), "World.tsx was not emitted for a self-starting graph");
  assert(
    world!.includes("<XriftInteractionTriggerRuntime"),
    "a graph that starts itself was dropped from the published world",
  );
  assert(
    result.overlayFiles.some(
      (file) => file.relativePath === INTERACTIVITY_ENGINE_OVERLAY_PATH,
    ),
    "a self-starting graph shipped without the interpreter that runs it",
  );
  assert(
    !result.diagnostics.some(
      (diagnostic) => diagnostic.code === "interaction-trigger-without-event",
    ),
    "a graph with an onStart entry was reported as having no entry point",
  );
  // Nobody presses this one, so demanding an Interactable would be noise.
  assert(
    !result.diagnostics.some(
      (diagnostic) => diagnostic.code === "interaction-trigger-without-interactable",
    ),
    "a graph that starts itself was asked for an Interactable",
  );
}

/**
 * One Scene that asks for everything behavior can reach: a graph that swaps
 * the Scene's sky, moves the player and shares an action with the room, and a
 * Script beside it.
 *
 * Published as a World or as an Item, so the two can be told apart by what the
 * compiler does with the same request. Exported for the staged typecheck,
 * which builds the generated Item with the publish template's compiler
 * options.
 */
export function compileBehaviorProject(
  projectKind: "item" | "world",
  outputMode?: "classic-jsx" | "classic-runtime",
): ReturnType<typeof compileVisualProject> {
  const documents = buildDocuments();
  const graphAsset = documents.assets.assets[GRAPH_ASSET_ID];
  if (graphAsset?.kind !== "interactivity") {
    throw new Error("the fixture's Interactivity Asset is missing");
  }
  const extension = cloneKhrInteractivityExtension(graphAsset.extension);
  const graph = graphOf(extension);
  const swap = appendInteractivityOperation(
    graph,
    XRIFT_INTERACTION_OPERATIONS.setProperty,
    { x: 1000, y: 160 },
  );
  const move = appendInteractivityOperation(
    graph,
    XRIFT_INTERACTION_OPERATIONS.setProperty,
    { x: 1000, y: 480 },
  );
  const open = appendInteractivityOperation(
    graph,
    XRIFT_INTERACTION_OPERATIONS.setProperty,
    { x: 1000, y: 800 },
  );
  assert(
    configureInteractivityTriggerAction(graph, swap, {
      entityId: XRIFT_INTERACTION_SCENE_ENTITY_ID,
      componentId: "",
      targetKind: "scene",
      property: "skyboxImage",
    }) &&
      setInteractivityTriggerActionAsset(graph, swap, SKYBOX_ASSET_ID) &&
      configureInteractivityTriggerAction(graph, move, {
        entityId: XRIFT_INTERACTION_PLAYER_ENTITY_ID,
        componentId: "",
        targetKind: "player",
        property: "teleport",
      }) &&
      configureInteractivityTriggerAction(graph, open, {
        entityId: "entity_sign",
        componentId: "",
        targetKind: "transform",
        property: "position",
      }) &&
      setInteractivityTriggerActionShared(graph, open, true),
    "the behavior fixture's graph could not be written",
  );

  const scriptAssetId = "asset_script_behavior";
  const scriptSource = createScriptTemplateSource(
    DEFAULT_SCRIPT_TEMPLATE_ID,
    "Behavior Rotator",
  );
  const scriptComponent = createScriptComponent(
    "component_behavior_script",
    scriptAssetId,
  );
  if (!scriptSource || !scriptComponent) {
    throw new Error("the behavior fixture could not create its Script");
  }
  const assets: AssetManifest = {
    ...documents.assets,
    assets: {
      ...documents.assets.assets,
      [GRAPH_ASSET_ID]: { ...graphAsset, extension },
      [scriptAssetId]: {
        id: scriptAssetId,
        name: "Behavior Rotator",
        kind: "script",
        status: "ready",
        contractVersion: SCRIPT_ASSET_CONTRACT_VERSION,
        language: "ts",
        source: { kind: "project", relativePath: "scripts/behavior-rotator.ts" },
      },
    },
  };
  const scene = documents.scenes.scene_main;
  const speaker = scene.entities.entity_speaker;
  if (!speaker) throw new Error("the behavior fixture lost its Speaker");
  const authored: SceneDocument = {
    ...scene,
    entities: {
      ...scene.entities,
      entity_speaker: {
        ...speaker,
        components: [...speaker.components, scriptComponent],
      },
    },
  };
  return compileVisualProject(
    {
      ...documents,
      project: { ...documents.project, projectKind },
      // What the editor records on a trigger: the sky image its graph names.
      scenes: { scene_main: syncInteractionTriggerReferences(authored, assets) },
      assets,
      scriptSources: { [scriptAssetId]: scriptSource },
    },
    {
      generatedAt: "2026-12-12T00:00:00.000Z",
      ...(outputMode ? { outputMode } : {}),
    },
  );
}

/**
 * An Item's graphs and Scripts stay inside the Item.
 *
 * An Item is mounted in somebody else's world. While it started from the
 * renderer's scene, as a World does, that scene was the world's: the Item's
 * Scene bridge replaced the world's own, its graphs found the world's
 * Entities, and its events reached every graph there that used the same name.
 * The generated Item now starts from a root of its own and carries no Scene
 * bridge, which is what the Item published from the browser does.
 */
function assertPublishedItemKeepsItsBehaviorToItself(): void {
  const worldResult = compileBehaviorProject("world");
  const world = worldResult.overlayFiles.find(
    (file) => file.relativePath === "src/World.tsx",
  )?.content;
  assert(
    worldResult.canStage && Boolean(world),
    `the World with behavior was not emitted: ${JSON.stringify(worldResult.diagnostics)}`,
  );
  // The request is real: a World given the same Scene mounts all of it, with
  // the sky image handed to its Scene bridge.
  for (const marker of [
    "<XRiftStudioSceneGraphRuntime />",
    "<XriftPlayerRuntime />",
    "<XriftInstanceStateRuntime />",
    "<XriftInteractionTriggerRuntime",
    "<XriftPublishedScriptRoot>",
    "userData={{ xriftScriptScope: true }}",
  ]) {
    assert(world!.includes(marker), `a World with behavior lost ${marker}`);
  }
  assert(
    !world!.includes("XriftRuntimeScopeRoot"),
    "a World was given a root of its own, away from the scene its bridge is on",
  );

  const itemResult = compileBehaviorProject("item");
  const item = itemResult.overlayFiles.find(
    (file) => file.relativePath === "src/Item.tsx",
  )?.content;
  assert(
    itemResult.canStage && Boolean(item),
    `the Item with behavior was not emitted: ${JSON.stringify(itemResult.diagnostics)}`,
  );
  assert(
    !item!.includes("XriftSceneRuntime") &&
      !item!.includes("XRiftStudioSceneGraphRuntime"),
    "an Item mounts a Scene bridge on the world it is placed in",
  );
  assert(
    item!.includes(
      'import { XriftRuntimeScopeRoot } from "./xrift-studio/scene-runtime";',
    ) &&
      itemResult.overlayFiles.some(
        (file) => file.relativePath === SCENE_RUNTIME_OVERLAY_PATH,
      ),
    "an Item with behavior does not import the root it starts from",
  );
  // Everything that looks for the root has to be under it: the graph, the
  // bridges a graph still reaches from an Item, and the Scripts.
  const opened = item!.indexOf("<XriftRuntimeScopeRoot>");
  const closed = item!.indexOf("</XriftRuntimeScopeRoot>");
  assert(opened >= 0 && closed > opened, "an Item's root does not wrap its content");
  for (const marker of [
    "<XriftPlayerRuntime />",
    "<XriftInstanceStateRuntime />",
    "<XriftInteractionTriggerRuntime",
    "<XriftPublishedScriptRoot>",
    "<XriftScriptHost",
  ]) {
    const at = item!.indexOf(marker);
    assert(
      at > opened && at < closed,
      `an Item's ${marker} is not under the Item's own root`,
    );
  }
  // The root is what a Script's `ctx.find` searches, so the mark a World
  // leaves for it has nothing to say here.
  assert(
    !item!.includes("xriftScriptScope"),
    "an Item still marks a search root outside the one it starts from",
  );
  // An Item placed twice is this code twice. Its button is rendered as one
  // placement's own, so a press reaches that placement's graph and no other;
  // the trigger runtime and the room's state ask the same module which
  // placement they are in. A World is not placed and keeps its button as it is.
  assert(
    item!.includes(
      'import { XriftInteractable as UnplacedInteractable } from "./xrift-studio/interactable";',
    ) &&
      item!.includes('import { withXriftPlacement } from "./xrift-studio/placement";') &&
      item!.includes(
        'const Interactable = withXriftPlacement(UnplacedInteractable, "id");',
      ) &&
      item!.includes('onInteract={() => emitXriftInteraction("entity_button")}'),
    "an Item's Interactable is not rendered as its own placement",
  );
  assert(
    itemResult.overlayFiles.some(
      (file) => file.relativePath === PLACEMENT_OVERLAY_PATH,
    ) &&
      worldResult.overlayFiles.some(
        (file) => file.relativePath === PLACEMENT_OVERLAY_PATH,
      ),
    "the module that tells placements apart does not ship with the trigger runtime",
  );
  // The Item's root says which placement it is, from outside the root its
  // graphs start from, so the trigger runtime and the room's state both hear it.
  const placed = item!.indexOf("<XriftPlacement>");
  assert(
    item!.includes(
      'import { XriftPlacement } from "./xrift-studio/placement-host";',
    ) &&
      placed >= 0 &&
      placed < opened &&
      item!.indexOf("</XriftPlacement>") > closed &&
      itemResult.overlayFiles.some(
        (file) => file.relativePath === PLACEMENT_HOST_OVERLAY_PATH,
      ),
    "an Item with behavior is not wrapped in the root that says which placement it is",
  );
  assert(
    world!.includes(
      'import { XriftInteractable as Interactable } from "./xrift-studio/interactable";',
    ) &&
      !world!.includes("withXriftPlacement") &&
      !world!.includes("XriftPlacement") &&
      !worldResult.overlayFiles.some(
        (file) => file.relativePath === PLACEMENT_HOST_OVERLAY_PATH,
      ),
    "a World's Interactable is rendered as a placement, which a World is not",
  );
  // The Item's graph still asks for the sky. Its own Play has a Scene to change,
  // so the review before publishing is where the author learns the placed Item
  // will not — from the browser, which publishes Runtime JSON, as from the
  // desktop. A World's graph is asking for its own sky and is told nothing.
  const sceneActionWarning = "interaction-trigger-scene-action-in-item";
  for (const [channel, result] of [
    ["desktop", itemResult],
    ["browser", compileBehaviorProject("item", "classic-runtime")],
  ] as const) {
    const warnings = result.diagnostics.filter(
      (diagnostic) => diagnostic.code === sceneActionWarning,
    );
    assert(
      warnings.length === 1 &&
        warnings[0].severity === "warning" &&
        warnings[0].entityId === "entity_button" &&
        warnings[0].assetId === GRAPH_ASSET_ID,
      `the ${channel} review does not say an Item's Scene action stops at publish: ${JSON.stringify(result.diagnostics)}`,
    );
  }
  for (const result of [
    worldResult,
    compileBehaviorProject("world", "classic-runtime"),
  ]) {
    assert(
      !result.diagnostics.some(
        (diagnostic) => diagnostic.code === sceneActionWarning,
      ),
      "a World is warned about changing its own Scene",
    );
  }
}

function assertPublishedWorldRunsTheTrigger(): void {
  const result = compileVisualProject(buildDocuments(), {
    generatedAt: "2026-08-29T00:00:00.000Z",
  });
  const world = result.overlayFiles.find(
    (file) => file.relativePath === "src/World.tsx",
  )?.content;
  assert(Boolean(world), "World.tsx was not emitted");
  assert(
    world!.includes(
      'import { XriftInteractionTriggerRuntime } from "./xrift-studio/interaction-trigger-runtime";',
    ),
    "the published world does not import the Interaction Trigger runtime",
  );
  assert(
    world!.includes(
      'import { emitXriftInteraction } from "./xrift-studio/interaction-trigger-runtime";',
    ),
    "the published world does not import the interaction emitter it wires",
  );
  assert(
    world!.includes('onInteract={() => emitXriftInteraction("entity_button")}'),
    "the official Interactable was not wired to the trigger",
  );
  assert(
    world!.includes("<XriftInteractionTriggerRuntime"),
    "the trigger runtime was not placed on the Entity",
  );
  assert(
    world!.includes("xrift/onInteract"),
    "the canonical graph was not published with the world",
  );
  // Exposure and the screen fade have no Entity to hang from, so the Scene-wide
  // runtime has to be mounted by the world itself.
  assert(
    world!.includes("<XriftSceneRuntime />"),
    "the published world does not mount the Scene-wide graph runtime",
  );
  // The Entity the graph re-shows is authored disabled; dropping it would make
  // the published trigger a no-op while Play still worked.
  assert(
    world!.includes('name="Hidden Sign"') && world!.includes("visible={false}"),
    "a disabled trigger target was dropped from the published world",
  );
  for (const path of [
    INTERACTION_TRIGGER_MODEL_OVERLAY_PATH,
    INTERACTION_TRIGGER_OVERLAY_PATH,
    INTERACTIVITY_ENGINE_OVERLAY_PATH,
    INTERACTIVITY_GRAPH_OVERLAY_PATH,
    INTERACTIVITY_HOST_OVERLAY_PATH,
    INTERACTIVITY_VALUE_OVERLAY_PATH,
    ANIMATION_RUNTIME_OVERLAY_PATH,
    ANIMATION_MIXER_OVERLAY_PATH,
    SCENE_RUNTIME_OVERLAY_PATH,
  ]) {
    assert(
      result.overlayFiles.some((file) => file.relativePath === path),
      `the published world is missing ${path}`,
    );
  }
  // The interpreter is what runs the graph, so it ships with the trigger: a
  // published world that only carried the trigger component would wait for an
  // engine that is not there.
  const engineOverlay = result.overlayFiles.find(
    (file) => file.relativePath === INTERACTIVITY_ENGINE_OVERLAY_PATH,
  )?.content;
  assert(
    !/from\s+["']\.{1,2}\/(?:interactivity\/)?[a-z-]+\.js["']/.test(
      engineOverlay ?? "",
    ),
    "the emitted interpreter still imports runtime-package specifiers",
  );
  assert(
    (engineOverlay ?? "").includes('from "./interactivity-graph"'),
    "the emitted interpreter does not import its graph reader as an overlay",
  );
  const runtimeOverlay = result.overlayFiles.find(
    (file) => file.relativePath === INTERACTION_TRIGGER_OVERLAY_PATH,
  )?.content;
  // The runtime package resolves siblings as `./x.js`; the staged project has
  // no such files, so an unrewritten specifier would fail its build.
  assert(
    !/from\s+["']\.\/[a-z-]+\.js["']/.test(runtimeOverlay ?? ""),
    "the emitted trigger runtime still imports runtime-package specifiers",
  );
  assert(
    (runtimeOverlay ?? "").includes('from "./audio-source-runtime"') &&
      (runtimeOverlay ?? "").includes('from "./light-runtime"') &&
      (runtimeOverlay ?? "").includes('from "./particle-runtime"') &&
      (runtimeOverlay ?? "").includes('from "./interaction-trigger"'),
    "the emitted trigger runtime does not import its staged siblings",
  );
  // The trigger runtime writes through every bridge it imports, so each of
  // those modules has to be staged even when the Scene uses none of them yet.
  // Without them the published world fails `tsc` on a missing module.
  for (const path of [
    SCRIPT_AUDIO_SOURCE_OVERLAY_PATH,
    SCRIPT_LIGHT_OVERLAY_PATH,
    SCRIPT_PARTICLE_OVERLAY_PATH,
  ]) {
    assert(
      result.overlayFiles.some((file) => file.relativePath === path),
      `the published world is missing the bridge module ${path}`,
    );
  }
  assert(
    !result.diagnostics.some(
      (diagnostic) => diagnostic.severity === "blocking",
    ),
    "publishing a trigger produced a blocking diagnostic",
  );
}

/**
 * A Trigger without an Interactable publishes no unused import.
 *
 * `emitXriftInteraction` only reaches the generated JSX through an official
 * Interactable's `onInteract`. An Entity without one renders no call, so
 * importing the emitter anyway left the staged project failing its own `tsc`
 * on TS6133 — a world that compiled in Studio and could not be built.
 */
function assertPublishedWorldOmitsTheUnusedInteractionEmitter(): void {
  const documents = buildDocuments();
  const scene = documents.scenes.scene_main;
  if (!scene) throw new Error("the fixture's Scene is missing");
  const button = scene.entities.entity_button;
  if (!button) throw new Error("the fixture's Entity is missing");
  const result = compileVisualProject(
    {
      ...documents,
      scenes: {
        ...documents.scenes,
        scene_main: {
          ...scene,
          entities: {
            ...scene.entities,
            entity_button: {
              ...button,
              components: button.components.filter(
                (component) => component.type !== "xrift-component",
              ),
            },
          },
        },
      },
    },
    { generatedAt: "2026-08-29T00:00:00.000Z" },
  );
  const world = result.overlayFiles.find(
    (file) => file.relativePath === "src/World.tsx",
  )?.content;
  assert(Boolean(world), "World.tsx was not emitted without an Interactable");
  assert(
    world!.includes("<XriftInteractionTriggerRuntime"),
    "the trigger was dropped when its Entity had no Interactable",
  );
  assert(
    !world!.includes("emitXriftInteraction"),
    "the published world imports an interaction emitter it never calls",
  );
}

/**
 * Runtime JSON has to carry the graph, not refuse it.
 *
 * This assertion used to prove the opposite: a trigger blocked staging, because
 * the manifest could carry the graph and nothing on the runtime side read it.
 * Now that `XriftRuntimeInteractionTriggers` runs it, the same assertion is
 * what proves the graph travels - inlined, with its Entity and Asset references
 * intact, so a published world's button answers a press the way Play does.
 */
function assertRuntimeJsonOutputCarriesTheTrigger(): void {
  const result = compileVisualProject(buildDocuments(), {
    generatedAt: "2026-08-29T00:00:00.000Z",
    outputMode: "classic-runtime",
  });
  assert(
    result.canStage,
    `Runtime JSON refused a trigger it can now run: ${result.diagnostics
      .filter((diagnostic) => diagnostic.severity === "blocking")
      .map((diagnostic) => diagnostic.code)
      .join(" / ")}`,
  );
  const manifest = result.runtimeManifestFile?.content;
  assert(Boolean(manifest), "Runtime JSON output emitted no manifest");
  const parsed = JSON.parse(manifest!) as {
    scenes: Record<
      string,
      {
        entities: Record<
          string,
          { components: Array<{ type: string; graph?: unknown }> }
        >;
      }
    >;
  };
  const triggers = Object.values(parsed.scenes).flatMap((scene) =>
    Object.values(scene.entities).flatMap((entity) =>
      entity.components.filter(
        (component) => component.type === "interaction-trigger",
      ),
    ),
  );
  assert(
    triggers.length > 0,
    "the Runtime JSON manifest carries no Interaction Trigger",
  );
  assert(
    triggers.every(
      (trigger) =>
        typeof trigger.graph === "object" &&
        trigger.graph !== null &&
        Array.isArray((trigger.graph as { graphs?: unknown }).graphs),
    ),
    "a Runtime JSON trigger carries no graph for the interpreter to walk",
  );
}

/**
 * One chain per player event, each playing the speaker's sound.
 *
 * The item version of the button graph: the same action, started by whatever
 * the player does to the object in their hand.
 */
function buildPlayerEventGraph(
  kinds: readonly XriftInteractionEventKind[],
): KhrInteractivityExtension {
  const extension = createInteractionTriggerGraphExtension();
  const graph = graphOf(extension);
  graph.nodes = [];
  graph.declarations = [];
  kinds.forEach((kind, index) => {
    const entry = appendInteractivityOperation(
      graph,
      XRIFT_INTERACTION_EVENT_OPERATIONS[kind],
      { x: 80, y: 160 + index * 220 },
    );
    const action = appendInteractivityOperation(
      graph,
      XRIFT_INTERACTION_OPERATIONS.setProperty,
      { x: 400, y: 160 + index * 220 },
    );
    configureInteractivityTriggerAction(graph, action, {
      entityId: "entity_speaker",
      componentId: "component_audio",
      targetKind: "audio-source",
      property: "playback",
    });
    connectInteractivityFlow(graph, entry, "out", action);
  });
  return extension;
}

function grabbableComponent(
  properties: Record<string, boolean> = {},
  enabled = true,
): XRiftComponent {
  const component = createXriftComponent(XRIFT_COMPONENT_SCHEMA_IDS.grabbable, {
    componentId: "component_grabbable",
    enabled,
    properties,
  });
  assert(Boolean(component), "the official Grabbable could not be created");
  return component!;
}

function boxMesh(id: string): SceneEntity["components"][number] {
  return {
    id,
    type: "mesh",
    enabled: true,
    geometryAssetId: "builtin_box",
    geometry: {
      kind: "builtin-primitive",
      creationId: "primitive.box",
      primitive: "box",
    },
    materialBindings: [{ slot: "default", materialAssetId: MATERIAL_ASSET_ID }],
    castShadow: true,
    receiveShadow: true,
  };
}

/**
 * Studio's own item, added to the fixture world: a `Grabbable` parent with the
 * visible Entity underneath, and the graph on the visible Entity.
 *
 * `grabbable: null` leaves the parent as a plain group, and `itemComponents`
 * adds to the visible Entity - an `Interactable`, for an item with a button.
 */
function buildHeldItemDocuments(
  extension: KhrInteractivityExtension,
  options: {
    grabbable?: XRiftComponent | null;
    itemComponents?: SceneEntity["components"];
  } = {},
) {
  const documents = buildDocuments();
  const scene = documents.scenes.scene_main;
  const graphAsset = documents.assets.assets[GRAPH_ASSET_ID];
  if (graphAsset?.kind !== "interactivity") {
    throw new Error("the fixture's Interactivity Asset is missing");
  }
  const grabbable =
    options.grabbable === undefined ? grabbableComponent() : options.grabbable;
  const grab: SceneEntity = {
    id: "entity_grab",
    name: "Grab",
    parentId: null,
    children: ["entity_item"],
    enabled: true,
    components: [
      {
        id: "component_grab_transform",
        type: "transform",
        enabled: true,
        position: [0, 1, 2],
        rotation: [0, 0, 0],
        scale: [1, 1, 1],
      },
      ...(grabbable ? [grabbable] : []),
    ],
  };
  const item: SceneEntity = {
    id: "entity_item",
    name: "アイテム",
    parentId: "entity_grab",
    children: [],
    enabled: true,
    components: [
      {
        id: "component_item_transform",
        type: "transform",
        enabled: true,
        position: [0, 0, 0],
        rotation: [0, 0, 0],
        scale: [1, 1, 1],
      },
      ...(options.itemComponents ?? []),
      {
        id: "component_item_trigger",
        type: "interaction-trigger",
        enabled: true,
        interactivityAssetId: GRAB_GRAPH_ASSET_ID,
        entityReferences: ["entity_speaker"],
        assetReferences: [],
      },
      boxMesh("component_item_mesh"),
    ],
  };
  return {
    ...documents,
    assets: {
      ...documents.assets,
      assets: {
        ...documents.assets.assets,
        [GRAB_GRAPH_ASSET_ID]: {
          ...graphAsset,
          id: GRAB_GRAPH_ASSET_ID,
          name: "Item grab",
          extension,
        },
      },
    },
    scenes: {
      ...documents.scenes,
      scene_main: {
        ...scene,
        rootEntityIds: [...scene.rootEntityIds, "entity_grab"],
        entities: {
          ...scene.entities,
          entity_grab: grab,
          entity_item: item,
        },
      },
    },
  };
}

function compileWorld(documents: ReturnType<typeof buildDocuments>) {
  const result = compileVisualProject(documents, {
    generatedAt: "2026-08-29T00:00:00.000Z",
  });
  const world = result.overlayFiles.find(
    (file) => file.relativePath === "src/World.tsx",
  )?.content;
  assert(Boolean(world), "World.tsx was not emitted");
  return { result, world: world! };
}

const EMIT_INTERACTION_IMPORT =
  'import { emitXriftInteraction } from "./xrift-studio/interaction-trigger-runtime";';
const EMIT_GRAB_HOLD_IMPORT =
  'import { emitXriftGrabHold } from "./xrift-studio/interaction-trigger-runtime";';

/**
 * A graph says which of the player's actions it waits for, entry by entry.
 *
 * Everything downstream reads this: the Inspector's「掴んだときの動き」, which
 * official Component the Entity is asked for, and which callbacks the published
 * `Grabbable` is given.
 */
function assertGrabEntriesAreReadByEvent(): void {
  const seeded = createInteractionTriggerGraphExtension("grab");
  assert(
    validateKhrInteractivityExtension(seeded).every(
      (diagnostic) =>
        diagnostic.severity !== "error" &&
        !diagnostic.message.includes("preserved generically"),
    ),
    "the graph seeded for a held object does not validate with its own template",
  );
  assert(
    collectXriftInteractionEventKinds(seeded).join() === "grab",
    "the graph seeded for a held object does not start from a grab",
  );

  for (const kind of XRIFT_INTERACTION_EVENT_KINDS) {
    const extension = buildPlayerEventGraph([kind]);
    assert(
      validateKhrInteractivityExtension(extension).every(
        (diagnostic) => diagnostic.severity !== "error",
      ),
      `a graph that starts from "${kind}" does not validate`,
    );
    const programs = collectXriftInteractionPrograms(extension);
    const program = programs[0];
    assert(
      programs.length === 1 &&
        program?.event === kind &&
        program.actions.length === 1 &&
        program.actions[0]?.property === "playback",
      `the "${kind}" entry was not read back with the action it starts`,
    );
    assert(
      collectInteractivityRuntimeDiagnostics(extension).length === 0,
      `a runnable "${kind}" graph produced runtime warnings`,
    );
  }

  // Declaration order, not the order the author happened to place the nodes.
  const everything = buildPlayerEventGraph([
    "use-end",
    "release",
    "interact",
    "grab",
    "use-start",
  ]);
  assert(
    collectXriftInteractionEventKinds(everything).join() ===
      XRIFT_INTERACTION_EVENT_KINDS.join(),
    "the events a graph listens for are not reported in a stable order",
  );

  const usage = (kinds: readonly XriftInteractionEventKind[]) => {
    const result = getXriftGrabEventUsage(buildPlayerEventGraph(kinds));
    return `${result.hold ? "hold" : "-"}/${result.use ? "use" : "-"}`;
  };
  assert(usage(["interact"]) === "-/-", "a press was read as a grab");
  assert(usage(["grab"]) === "hold/-", "a grab did not ask for the hold callbacks");
  assert(
    usage(["release"]) === "hold/-",
    "a release did not ask for the hold callbacks",
  );
  // The platform offers「使う」only when a use callback is passed, so a graph
  // that only answers a pick-up must not be read as wanting it.
  assert(
    usage(["use-start"]) === "-/use" && usage(["use-end"]) === "-/use",
    "a use entry did not ask for the use callbacks alone",
  );
  assert(
    usage(["grab", "use-start"]) === "hold/use",
    "a graph with both kinds of entry lost one of them",
  );
}

/**
 * The object a player holds is the nearest `Grabbable` at or above the Entity.
 *
 * Studio's own item puts the `Grabbable` on a parent, so a rule that looked
 * only at the Entity itself would leave「掴んだら色を変える」with nothing to
 * listen to on the default item.
 */
function assertGrabComesFromTheNearestGrabbable(): void {
  const grabGraph = buildPlayerEventGraph(["grab"]);
  const useGraph = buildPlayerEventGraph(["use-start", "use-end"]);
  const pressGraph = buildPlayerEventGraph(["interact"]);

  const sources = resolveXriftGrabSources([
    { id: "outer", parentId: null, grabbable: true, graphs: [] },
    { id: "inner", parentId: "outer", grabbable: true, graphs: [] },
    { id: "leaf", parentId: "inner", grabbable: false, graphs: [grabGraph] },
    { id: "outer-leaf", parentId: "outer", grabbable: false, graphs: [useGraph] },
    { id: "self", parentId: null, grabbable: true, graphs: [grabGraph, useGraph] },
    { id: "loose", parentId: null, grabbable: false, graphs: [grabGraph] },
    { id: "button", parentId: "outer", grabbable: false, graphs: [pressGraph] },
  ]);
  assert(
    sources.sourceByEntity.get("leaf") === "inner",
    "a grab graph was not paired with the nearest Grabbable above it",
  );
  assert(
    sources.sourceByEntity.get("outer-leaf") === "outer",
    "a graph under one Grabbable was paired with another",
  );
  assert(
    sources.sourceByEntity.get("self") === "self",
    "a graph on the Grabbable's own Entity was not paired with it",
  );
  assert(
    !sources.sourceByEntity.has("loose"),
    "a grab graph with nothing to hold was paired with a Grabbable",
  );
  // A button on a held object is pressed. Pairing it would write a link nobody
  // reads into every published trigger that sits on an item.
  assert(
    !sources.sourceByEntity.has("button"),
    "a graph that only waits for a press was paired with a Grabbable",
  );
  const describe = (id: string) => {
    const usage = sources.usageBySource.get(id);
    return usage ? `${usage.hold ? "hold" : "-"}/${usage.use ? "use" : "-"}` : "none";
  };
  assert(
    describe("inner") === "hold/-" &&
      describe("outer") === "-/use" &&
      describe("self") === "hold/use",
    `each Grabbable was not asked for exactly what its graphs listen to: ${[
      "inner",
      "outer",
      "self",
    ]
      .map((id) => `${id}=${describe(id)}`)
      .join(" ")}`,
  );

  // A parent cycle is a malformed document, and it must not hang a world.
  const cyclic = resolveXriftGrabSources([
    { id: "a", parentId: "b", grabbable: false, graphs: [grabGraph] },
    { id: "b", parentId: "a", grabbable: false, graphs: [] },
  ]);
  assert(cyclic.sourceByEntity.size === 0, "a parent cycle produced a grab source");

  // The Editor reads the same answer from a Scene document.
  const documents = buildHeldItemDocuments(grabGraph);
  const scene = documents.scenes.scene_main;
  assert(
    findGrabSourceEntityId(scene, "entity_item") === "entity_grab" &&
      findGrabSourceEntityId(scene, "entity_grab") === "entity_grab" &&
      findGrabSourceEntityId(scene, "entity_button") === null,
    "the Editor did not find the Grabbable that holds an Entity",
  );
  const sceneSources = resolveSceneGrabSources(scene, documents.assets);
  assert(
    sceneSources.sourceByEntity.get("entity_item") === "entity_grab" &&
      sceneSources.sourceByEntity.size === 1 &&
      sceneSources.usageBySource.get("entity_grab")?.hold === true &&
      sceneSources.usageBySource.get("entity_grab")?.use === false,
    "a Scene's grab graph was not paired with its Grabbable parent",
  );

  // Switched off either way, the official Component reports nothing, so it is
  // not something an Entity can be held by.
  for (const [label, grabbable] of [
    ["a Grabbable Component that is switched off", grabbableComponent({}, false)],
    ["a Grabbable whose enabled prop is off", grabbableComponent({ enabled: false })],
  ] as const) {
    const off = buildHeldItemDocuments(grabGraph, { grabbable });
    const offScene = off.scenes.scene_main;
    assert(
      !hasEnabledGrabbable(offScene.entities.entity_grab) &&
        findGrabSourceEntityId(offScene, "entity_item") === null &&
        resolveSceneGrabSources(offScene, off.assets).sourceByEntity.size === 0,
      `${label} was still treated as a way to hold the Entity`,
    );
  }
}

/**
 * 「掴んだら」on Studio's own item reaches the published world.
 *
 * The `Grabbable` is on the parent and the graph on the visible Entity, which
 * is the shape every new item starts with. The published `Grabbable` has to
 * report the grab, and the trigger has to know which Entity to listen to.
 */
function assertPublishedWorldRunsAGraphOnGrab(): void {
  const { result, world } = compileWorld(
    buildHeldItemDocuments(buildPlayerEventGraph(["grab"])),
  );
  assert(
    world.includes(
      'onGrab={(event) => emitXriftGrabHold("entity_grab", "grab", event)}',
    ) &&
      world.includes(
        'onRelease={(event) => emitXriftGrabHold("entity_grab", "release", event)}',
      ),
    "the official Grabbable was not wired to the graph that waits for a grab",
  );
  assert(
    world.includes(EMIT_GRAB_HOLD_IMPORT),
    "the published world does not import the grab emitter it wires",
  );
  // The managed transform is what moves the object when `sync` is off; the
  // graph's callbacks are added beside it, not instead of it.
  assert(
    world.includes("onMove={(next) => setTransform"),
    "wiring a graph replaced the Grabbable's own transform callback",
  );
  assert(
    world.includes(
      '<XriftInteractionTriggerRuntime entityId="entity_item" grabEntityId="entity_grab" componentId="component_item_trigger" ',
    ),
    "the trigger on the visible Entity was not told which Grabbable holds it",
  );
  assert(
    world.includes("xrift/onGrab"),
    "the grab graph was not published with the world",
  );
  // Passing a use callback makes the platform offer「使う」. A graph that only
  // answers a pick-up must not switch that on.
  assert(
    !world.includes("onUseStart=") && !world.includes("onUseEnd="),
    "a graph that only waits for a grab switched「使う」on for the object",
  );
  // The button elsewhere in this world still needs its own emitter, and the
  // item must not have borrowed the press callback.
  assert(
    world.includes('onInteract={() => emitXriftInteraction("entity_button")}') &&
      !world.includes('emitXriftInteraction("entity_grab"') &&
      !world.includes('emitXriftInteraction("entity_item"'),
    "a grab graph was wired as a press",
  );
  for (const code of [
    "interaction-trigger-without-interactable",
    "interaction-trigger-without-grabbable",
    "interaction-trigger-without-event",
  ]) {
    assert(
      !result.diagnostics.some((diagnostic) => diagnostic.code === code),
      `a working grab graph was reported as ${code}`,
    );
  }
  assert(
    !result.diagnostics.some((diagnostic) => diagnostic.severity === "blocking"),
    "publishing a grab graph produced a blocking diagnostic",
  );

  // On the Grabbable's own Entity the trigger listens to itself, which is the
  // runtime's default and needs nothing written.
  const own = buildHeldItemDocuments(buildPlayerEventGraph(["grab"]));
  const ownScene = own.scenes.scene_main;
  const ownGrab = ownScene.entities.entity_grab;
  const ownItem = ownScene.entities.entity_item;
  if (!ownGrab || !ownItem) throw new Error("the fixture's item is missing");
  const trigger = ownItem.components.find(
    (component) => component.type === "interaction-trigger",
  );
  if (!trigger) throw new Error("the fixture's item has no trigger");
  const { world: ownWorld } = compileWorld({
    ...own,
    scenes: {
      ...own.scenes,
      scene_main: {
        ...ownScene,
        entities: {
          ...ownScene.entities,
          entity_grab: {
            ...ownGrab,
            components: [...ownGrab.components, trigger],
          },
          entity_item: {
            ...ownItem,
            components: ownItem.components.filter(
              (component) => component.type !== "interaction-trigger",
            ),
          },
        },
      },
    },
  });
  assert(
    ownWorld.includes(
      '<XriftInteractionTriggerRuntime entityId="entity_grab" componentId="component_item_trigger" ',
    ) && !ownWorld.includes("grabEntityId="),
    "a trigger on the Grabbable's own Entity was given a redundant grab source",
  );
  assert(
    ownWorld.includes(
      'onGrab={(event) => emitXriftGrabHold("entity_grab", "grab", event)}',
    ),
    "a graph on the Grabbable's own Entity was not wired to it",
  );
}

/**
 * 「使う」is offered exactly when a graph listens for it.
 *
 * `onUseStart` and `onUseEnd` reach only the holder's screen, so they go
 * straight to the graph; `onGrab` and `onRelease` reach everyone and go through
 * the holder-only emitter. A world that wires one kind imports only that
 * emitter, because an unused import fails the published world's `tsc`.
 */
function assertPublishedWorldOffersUseOnlyWhenAGraphListens(): void {
  const documents = buildHeldItemDocuments(
    buildPlayerEventGraph(["use-start", "use-end"]),
  );
  // No button in this world, so nothing else imports the press emitter.
  const scene = documents.scenes.scene_main;
  const entities = Object.fromEntries(
    Object.entries(scene.entities).filter(([id]) => id !== "entity_button"),
  );
  const { world } = compileWorld({
    ...documents,
    scenes: {
      ...documents.scenes,
      scene_main: {
        ...scene,
        rootEntityIds: scene.rootEntityIds.filter((id) => id !== "entity_button"),
        entities,
      },
    },
  });
  assert(
    world.includes(
      'onUseStart={() => emitXriftInteraction("entity_grab", "use-start")}',
    ) &&
      world.includes(
        'onUseEnd={() => emitXriftInteraction("entity_grab", "use-end")}',
      ),
    "the official Grabbable was not wired to the graph that waits for「使う」",
  );
  assert(
    world.includes(EMIT_INTERACTION_IMPORT),
    "the published world does not import the emitter its use callbacks call",
  );
  assert(
    !world.includes("onGrab=") &&
      !world.includes("onRelease=") &&
      !world.includes("emitXriftGrabHold"),
    "a graph that only waits for「使う」imported or wired the hold callbacks",
  );
  assert(
    world.includes('grabEntityId="entity_grab"'),
    "the use graph was not told which Grabbable holds its Entity",
  );

  const { world: both } = compileWorld(
    buildHeldItemDocuments(
      buildPlayerEventGraph(["grab", "release", "use-start", "use-end"]),
    ),
  );
  for (const expected of [
    'onGrab={(event) => emitXriftGrabHold("entity_grab", "grab", event)}',
    'onRelease={(event) => emitXriftGrabHold("entity_grab", "release", event)}',
    'onUseStart={() => emitXriftInteraction("entity_grab", "use-start")}',
    'onUseEnd={() => emitXriftInteraction("entity_grab", "use-end")}',
    EMIT_INTERACTION_IMPORT,
    EMIT_GRAB_HOLD_IMPORT,
  ]) {
    assert(
      both.includes(expected),
      `a graph that waits for every grab event is missing ${expected}`,
    );
  }
}

/**
 * A button on a held object is still a button.
 *
 * Its graph waits for a press, so the `Grabbable` above it is given nothing and
 * the generated trigger is exactly what it was before grab events existed.
 */
function assertPressOnAHeldObjectStaysAPress(): void {
  const { result, world } = compileWorld(
    buildHeldItemDocuments(buildPlayerEventGraph(["interact"]), {
      itemComponents: [
        (() => {
          const component = createXriftComponent(
            XRIFT_COMPONENT_SCHEMA_IDS.interactable,
            {
              componentId: "component_item_interactable",
              properties: { id: "item-button", interactionText: "押す" },
            },
          );
          assert(Boolean(component), "the official Interactable could not be created");
          return component!;
        })(),
      ],
    }),
  );
  assert(
    world.includes('onInteract={() => emitXriftInteraction("entity_item")}'),
    "a press graph on a held object was not wired to its Interactable",
  );
  assert(
    !world.includes("grabEntityId=") &&
      !world.includes("emitXriftGrabHold") &&
      !/\bon(?:Grab|Release|UseStart|UseEnd)=/.test(world),
    "a graph that only waits for a press changed how its Grabbable is published",
  );
  assert(
    !result.diagnostics.some(
      (diagnostic) =>
        diagnostic.code === "interaction-trigger-without-grabbable" ||
        diagnostic.code === "interaction-trigger-without-interactable",
    ),
    "a pressable button on a held object was reported as unreachable",
  );
}

/**
 * A grab graph nobody can pick up is said so, and is not asked to be pressed.
 *
 * Telling its author to add an `Interactable` would send them to the one
 * Component that cannot start it.
 */
function assertGrabGraphWithoutAGrabbableIsReported(): void {
  const { result, world } = compileWorld(
    buildHeldItemDocuments(buildPlayerEventGraph(["grab"]), { grabbable: null }),
  );
  const warning = result.diagnostics.find(
    (diagnostic) => diagnostic.code === "interaction-trigger-without-grabbable",
  );
  assert(
    warning?.severity === "warning" &&
      warning.entityId === "entity_item" &&
      warning.componentId === "component_item_trigger",
    "a grab graph with no Grabbable at or above it was not reported on its trigger",
  );
  assert(
    !result.diagnostics.some(
      (diagnostic) =>
        diagnostic.code === "interaction-trigger-without-interactable" &&
        diagnostic.entityId === "entity_item",
    ),
    "a grab graph was asked for an Interactable",
  );
  // The graph still ships: adding the Grabbable later must be all it takes.
  assert(
    world.includes(
      '<XriftInteractionTriggerRuntime entityId="entity_item" componentId="component_item_trigger" ',
    ) &&
      !world.includes("grabEntityId=") &&
      !world.includes("emitXriftGrabHold"),
    "a grab graph with nothing to hold was dropped or wired to nothing",
  );

  // A Grabbable that is switched off reports no grab either.
  const { result: off } = compileWorld(
    buildHeldItemDocuments(buildPlayerEventGraph(["grab"]), {
      grabbable: grabbableComponent({ enabled: false }),
    }),
  );
  assert(
    off.diagnostics.some(
      (diagnostic) => diagnostic.code === "interaction-trigger-without-grabbable",
    ),
    "a grab graph under a switched-off Grabbable was not reported",
  );
}

/**
 * `runtime.json` carries what its runtime pairs up when it loads.
 *
 * The Runtime JSON path has no generated props: the runtime reads the manifest
 * and hands the `Grabbable` its callbacks itself, with the same resolution the
 * compiler used. This proves the manifest still holds the three things that
 * resolution reads - the parent link, the enabled `Grabbable`, and the graph.
 */
function assertRuntimeJsonOutputPairsTheGrabbable(): void {
  const result = compileVisualProject(
    buildHeldItemDocuments(buildPlayerEventGraph(["grab", "use-start"])),
    {
      generatedAt: "2026-08-29T00:00:00.000Z",
      outputMode: "classic-runtime",
    },
  );
  assert(
    result.canStage,
    `Runtime JSON refused a grab graph: ${result.diagnostics
      .filter((diagnostic) => diagnostic.severity === "blocking")
      .map((diagnostic) => diagnostic.code)
      .join(" / ")}`,
  );
  const manifest = result.runtimeManifestFile?.content;
  assert(Boolean(manifest), "Runtime JSON output emitted no manifest");
  const parsed = JSON.parse(manifest!) as {
    entryScene: string;
    scenes: Record<
      string,
      {
        entities: Record<
          string,
          {
            id: string;
            parentId: string | null;
            components: Array<{
              type: string;
              enabled?: boolean;
              schemaId?: string;
              properties?: Record<string, unknown>;
              graph?: unknown;
            }>;
          }
        >;
      }
    >;
  };
  const entities = Object.values(parsed.scenes[parsed.entryScene]?.entities ?? {});
  // The same reduction `resolveRuntimeGrabSources` applies in the runtime.
  const sources = resolveXriftGrabSources(
    entities.map((entity) => ({
      id: entity.id,
      parentId: entity.parentId,
      grabbable: entity.components.some(
        (component) =>
          component.type === "xrift-component" &&
          component.enabled === true &&
          component.schemaId === "xrift.grabbable" &&
          component.properties?.enabled !== false,
      ),
      graphs: entity.components.flatMap((component) =>
        component.type === "interaction-trigger" && component.enabled === true
          ? [component.graph]
          : [],
      ),
    })),
  );
  assert(
    sources.sourceByEntity.get("entity_item") === "entity_grab",
    "the Runtime JSON manifest does not let the runtime find the Grabbable that holds the graph's Entity",
  );
  const usage = sources.usageBySource.get("entity_grab");
  assert(
    usage?.hold === true && usage.use === true,
    "the Runtime JSON manifest lost which grab events its graph listens for",
  );
}

function interactableComponent(): XRiftComponent {
  const component = createXriftComponent(
    XRIFT_COMPONENT_SCHEMA_IDS.interactable,
    {
      componentId: "component_interactable",
      properties: { id: "button", interactionText: "押す" },
    },
  );
  assert(Boolean(component), "the official Interactable could not be created");
  return component!;
}

function buildScene(): SceneDocument {
  return {
    schemaVersion: SCENE_DOCUMENT_SCHEMA_VERSION,
    sceneId: "scene_main",
    name: "Main",
    rootEntityIds: ["entity_button", "entity_speaker", "entity_sign"],
    entities: {
      entity_button: {
        id: "entity_button",
        name: "Button",
        parentId: null,
        children: [],
        enabled: true,
        components: [
          {
            id: "component_button_transform",
            type: "transform",
            enabled: true,
            position: [0, 1, 0],
            rotation: [0, 0, 0],
            scale: [1, 1, 1],
          },
          interactableComponent(),
          {
            id: "component_trigger",
            type: "interaction-trigger",
            enabled: true,
            interactivityAssetId: GRAPH_ASSET_ID,
            entityReferences: ["entity_speaker"],
            assetReferences: [],
          },
          {
            id: "component_button_mesh",
            type: "mesh",
            enabled: true,
            geometryAssetId: "builtin_box",
            geometry: {
              kind: "builtin-primitive",
              creationId: "primitive.box",
              primitive: "box",
            },
            materialBindings: [
              { slot: "default", materialAssetId: MATERIAL_ASSET_ID },
            ],
            castShadow: true,
            receiveShadow: true,
          },
        ],
      },
      entity_speaker: {
        id: "entity_speaker",
        name: "Speaker",
        parentId: null,
        children: [],
        enabled: true,
        components: [
          {
            id: "component_speaker_transform",
            type: "transform",
            enabled: true,
            position: [2, 0, 0],
            rotation: [0, 0, 0],
            scale: [1, 1, 1],
          },
          {
            id: "component_audio",
            type: "audio-source",
            enabled: true,
            audioAssetId: AUDIO_ASSET_ID,
            volume: 1,
            loop: false,
            autoplay: false,
            spatial: true,
            refDistance: 1,
            rolloffFactor: 1,
            maxDistance: 10000,
          },
          {
            id: "component_mesh",
            type: "mesh",
            enabled: true,
            geometryAssetId: "builtin_box",
            geometry: {
              kind: "builtin-primitive",
              creationId: "primitive.box",
              primitive: "box",
            },
            materialBindings: [
              { slot: "default", materialAssetId: MATERIAL_ASSET_ID },
            ],
            castShadow: true,
            receiveShadow: true,
          },
        ],
      },
      entity_sign: {
        id: "entity_sign",
        name: "Hidden Sign",
        parentId: null,
        children: [],
        enabled: false,
        components: [
          {
            id: "component_sign_transform",
            type: "transform",
            enabled: true,
            position: [0, 2, 0],
            rotation: [0, 0, 0],
            scale: [1, 1, 1],
          },
          {
            id: "component_sign_text",
            type: "text",
            enabled: true,
            text: "CLOSED",
            color: "#ffffff",
            fontSize: 0.2,
            anchorX: "center",
            anchorY: "middle",
            outlineWidth: 0,
            outlineColor: "#000000",
          },
        ],
      },
    },
  };
}

/** The published fixture graph plays a sound and reveals a hidden Entity. */
function buildPublishGraph(): KhrInteractivityExtension {
  const extension = cloneKhrInteractivityExtension(buildPlaySoundGraph());
  const graph = graphOf(extension);
  const reveal = appendInteractivityOperation(
    graph,
    XRIFT_INTERACTION_OPERATIONS.setProperty,
    { x: 700, y: 160 },
  );
  configureInteractivityTriggerAction(graph, reveal, {
    entityId: "entity_sign",
    componentId: "",
    targetKind: "entity",
    property: "enabled",
  });
  const descriptor = getXriftInteractionProperty("entity", "enabled");
  if (descriptor) {
    setInteractivityTriggerActionValue(graph, reveal, descriptor, [true]);
  }
  connectInteractivityFlow(graph, 1, "out", reveal);
  return extension;
}

function buildDocuments() {
  const assets: AssetManifest = {
    schemaVersion: ASSET_MANIFEST_SCHEMA_VERSION,
    assets: {
      [GRAPH_ASSET_ID]: {
        id: GRAPH_ASSET_ID,
        name: "Button trigger",
        kind: "interactivity",
        status: "ready",
        source: { kind: "document" },
        thumbnail: { status: "missing" },
        extensionName: "KHR_interactivity",
        specStatus: "release-candidate-2026-07-16",
        extension: buildPublishGraph(),
      },
      [MATERIAL_ASSET_ID]: {
        id: MATERIAL_ASSET_ID,
        name: "Plain",
        kind: "material",
        status: "ready",
        source: { kind: "document" },
        thumbnail: { status: "missing" },
        properties: normalizeMaterialProperties({
          color: "#cccccc",
          metalness: 0,
          roughness: 1,
        }),
      },
      [SKYBOX_ASSET_ID]: {
        id: SKYBOX_ASSET_ID,
        name: "Sunset",
        kind: "skybox",
        status: "ready",
        source: { kind: "project", relativePath: "assets/skybox/sunset.hdr" },
        thumbnail: { status: "missing" },
        projection: "equirectangular",
        sourceFormat: "hdr",
      },
      [AUDIO_ASSET_ID]: {
        id: AUDIO_ASSET_ID,
        name: "Click",
        kind: "audio",
        status: "ready",
        source: { kind: "project", relativePath: "assets/audio/click.mp3" },
        thumbnail: { status: "missing" },
        importMetadata: {
          sourceFormat: "mp3",
          mimeType: "audio/mpeg",
          byteLength: 1024,
        },
      },
    },
  };
  return {
    project: {
      schemaVersion: VISUAL_PROJECT_SCHEMA_VERSION,
      projectId: "project_interaction_trigger",
      projectKind: "world" as const,
      entrySceneId: "scene_main",
      scenePaths: { scene_main: "scenes/main.scene.json" },
      assetManifestPath: "assets/manifest.json",
      metadata: {
        name: "Fixture",
        title: "Fixture",
        description: "Interaction trigger fixture",
        createdAt: "2026-08-29T00:00:00.000Z",
        updatedAt: "2026-08-29T00:00:00.000Z",
      },
    },
    scenes: { scene_main: buildScene() },
    assets,
    prefabs: {},
  };
}

/** Kept for the default extension's shape, so a graph change here is loud. */
export const INTERACTION_TRIGGER_FIXTURE_DEFAULT_GRAPH_NAME =
  createDefaultKhrInteractivityExtension().graphs[0]?.name ?? "";
