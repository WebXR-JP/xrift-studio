import {
  cloneKhrInteractivityExtension,
  coerceInteractivityLiteralValue,
  collectInteractivityRuntimeDiagnostics,
  collectXriftInteractionEventKinds,
  createDefaultKhrInteractivityExtension,
  estimateInteractivityNodeHeight,
  fixedInteractivitySocketSignature,
  getInteractivityOperationTemplate,
  interactivityValueInputSockets,
  configureInteractivityTriggerAction,
  getXriftInteractionProperty,
  setInteractivityTriggerActionDuration,
  setInteractivityTriggerActionValue,
  writeInteractivityNodePosition,
  XRIFT_INTERACTION_OPERATIONS,
  XRIFT_INTERACTION_PLAYER_ENTITY_ID,
  XRIFT_INTERACTION_SELF_ENTITY_ID,
  type InteractivityLiteralSignature,
  type KhrInteractivityExtension,
  type KhrInteractivityGraph,
  type KhrInteractivityJsonValue,
  type KhrInteractivityNode,
  type XriftInteractionEventKind,
  type XriftInteractionPropertyDescriptor,
  type XriftInteractionTargetKind,
} from "./interactivity-graph";
import { tintToLinearRgb } from "./glow-material-catalog";

/**
 * Graph authoring primitives, shared by the node editor and the recipes below.
 *
 * These live beside the KHR contract rather than inside the editor component so
 * a recipe can be run and validated without mounting React, which is what lets
 * the fixture suite prove every recipe produces a graph the editor will save.
 */
export function ensureInteractivityTypes(
  graph: KhrInteractivityGraph,
): Record<string, number> {
  graph.types ??= [];
  const ensure = (signature: string) => {
    const current = graph.types!.findIndex((type) => type.signature === signature);
    if (current >= 0) return current;
    graph.types!.push({ signature });
    return graph.types!.length - 1;
  };
  return { float: ensure("float"), int: ensure("int"), bool: ensure("bool") };
}

/**
 * Index of one signature in `graph.types`, adding it when it is new.
 *
 * `ensureInteractivityTypes` seeds only the three every template needs, which
 * is deliberate — a graph should not carry a `float4` entry no node uses. A
 * socket retyped from the Inspector is the case where a fourth signature has to
 * appear, and it appears then rather than up front.
 */
export function ensureInteractivityTypeIndex(
  graph: KhrInteractivityGraph,
  signature: string,
): number {
  graph.types ??= [];
  const current = graph.types.findIndex((type) => type.signature === signature);
  if (current >= 0) return current;
  graph.types.push({ signature });
  return graph.types.length - 1;
}

export function ensureInteractivityDeclaration(
  graph: KhrInteractivityGraph,
  op: string,
): number {
  graph.declarations ??= [];
  const existing = graph.declarations.findIndex((candidate) => candidate.op === op);
  if (existing >= 0) return existing;
  // An operation KHR_interactivity does not define is only legal when its
  // declaration names the extension that does; the template carries that name
  // so a node placed from the palette validates like one written by hand.
  const extension = getInteractivityOperationTemplate(op)?.extension;
  graph.declarations.push(extension ? { op, extension } : { op });
  return graph.declarations.length - 1;
}

/** Appends one operation node and returns the index it landed on. */
export function appendInteractivityOperation(
  graph: KhrInteractivityGraph,
  op: string,
  position: { x: number; y: number },
): number {
  graph.nodes ??= [];
  const declaration = ensureInteractivityDeclaration(graph, op);
  const types = ensureInteractivityTypes(graph);
  const template = getInteractivityOperationTemplate(op);
  const node: KhrInteractivityNode = {
    declaration,
    ...(template?.createNode?.(types) ?? {}),
  };
  graph.nodes.push(writeInteractivityNodePosition(node, position));
  return graph.nodes.length - 1;
}

export function connectInteractivityFlow(
  graph: KhrInteractivityGraph,
  sourceIndex: number,
  socket: string,
  targetIndex: number,
): void {
  const source = graph.nodes?.[sourceIndex];
  if (!source) return;
  source.flows = { ...(source.flows ?? {}), [socket]: { node: targetIndex } };
}

/**
 * Writes a literal onto a value socket the node's operation declares.
 *
 * A socket the operation does not declare is left alone: inventing one here
 * would produce a node the runtime cannot resolve. A declared socket that
 * carries no literal yet is not that case — `pointer/set` and `variable/set`
 * both start empty, and refusing to write there was why the only way to send a
 * fixed number into them was to hand-edit the JSON. The socket is created with
 * the signature the operation fixes for it, or with the one the value itself
 * implies when the operation leaves the type to the author.
 */
export function setInteractivityLiteralValue(
  graph: KhrInteractivityGraph,
  nodeIndex: number,
  socket: string,
  value: KhrInteractivityJsonValue[],
): void {
  const node = graph.nodes?.[nodeIndex];
  if (!node) return;
  const current = node.values?.[socket];
  if (current) {
    node.values = { ...node.values, [socket]: { ...current, value } };
    return;
  }
  if (!interactivityValueInputSockets(graph, nodeIndex).includes(socket)) return;
  const signature =
    fixedInteractivitySocketSignature(graph, nodeIndex, socket) ??
    (typeof value[0] === "boolean"
      ? "bool"
      : value.length === 2
        ? "float2"
        : value.length === 3
          ? "float3"
          : value.length === 4
            ? "float4"
            : "float");
  node.values = {
    ...node.values,
    [socket]: { type: ensureInteractivityTypeIndex(graph, signature), value },
  };
}

/**
 * Retypes a value socket, keeping as much of the literal as the new type holds.
 *
 * The signature is what separates「3 を送る」from「(0, 1, 0) を送る」, so an
 * author who can only edit the numbers can never send a vector at all. Sockets
 * the operation fixes are refused here rather than in the caller, so the MCP
 * path and the Inspector cannot disagree about which ones are free.
 */
export function setInteractivityLiteralSignature(
  graph: KhrInteractivityGraph,
  nodeIndex: number,
  socket: string,
  signature: InteractivityLiteralSignature,
): boolean {
  const node = graph.nodes?.[nodeIndex];
  if (!node) return false;
  if (!interactivityValueInputSockets(graph, nodeIndex).includes(socket)) return false;
  if (fixedInteractivitySocketSignature(graph, nodeIndex, socket)) return false;
  const current = node.values?.[socket];
  // A socket fed by a wire takes its type from the node upstream; retyping it
  // would describe a value this node never reads.
  if (current?.node !== undefined) return false;
  node.values = {
    ...node.values,
    [socket]: {
      type: ensureInteractivityTypeIndex(graph, signature),
      value: coerceInteractivityLiteralValue(current?.value, signature),
    },
  };
  return true;
}

/**
 * What a new Interaction Trigger's graph starts from.
 *
 * `interact` is a press and needs an Interactable; `grab` is a pick-up and
 * needs a Grabbable. The caller chooses from what the Entity already is: an
 * Entity a player carries is not pressed, so seeding「押したら」on one hands the
 * author a graph that can never fire.
 */
export type InteractionTriggerGraphEntry = "interact" | "grab";

/**
 * A graph that starts from what a player does, not from `event/onStart`.
 *
 * The default Interactivity Asset is an animation-on-start example, which is
 * the wrong first node for a trigger: an author who adds an Interaction Trigger
 * has already said what starts it. Seeding the entry point means the first
 * thing they do in the editor is choose what the button - or the item in their
 * hand - changes.
 */
export function createInteractionTriggerGraphExtension(
  entry: InteractionTriggerGraphEntry = "interact",
): KhrInteractivityExtension {
  const extension = cloneKhrInteractivityExtension(
    createDefaultKhrInteractivityExtension(),
  );
  const graph = extension.graphs[0] as KhrInteractivityGraph;
  graph.name = "Interaction Trigger";
  graph.types = [];
  graph.declarations = [];
  graph.nodes = [];
  appendInteractivityOperation(
    graph,
    entry === "grab"
      ? XRIFT_INTERACTION_OPERATIONS.onGrab
      : XRIFT_INTERACTION_OPERATIONS.onInteract,
    { x: 80, y: 160 },
  );
  return extension;
}

/**
 * Small working graphs for the things authors actually ask for.
 *
 * A palette of primitives answers "what can this do" but not "how do I change a
 * colour", which is the question people arrive with. Each recipe lands as a
 * connected chain with real values already filled in, so the next step is
 * editing a number rather than guessing which sockets belong together.
 */
export type InteractivityRecipe = {
  id: string;
  label: string;
  description: string;
  /** True when the recipe writes a material property and needs one to exist. */
  needsMaterial?: boolean;
  /** Offset, from the recipe's first node, of the node the author edits next. */
  focusOffset: number;
  build: (
    graph: KhrInteractivityGraph,
    origin: { x: number; y: number },
    materialIndex: number,
  ) => void;
};

/** Visible against both a light and a dark material, so a recipe shows its effect. */
export const INTERACTIVITY_RECIPE_COLOR = "#38bdf8";

function recipeColorValue(alpha: number | null): KhrInteractivityJsonValue[] {
  const [red, green, blue] = tintToLinearRgb(INTERACTIVITY_RECIPE_COLOR);
  return alpha === null ? [red, green, blue] : [red, green, blue, alpha];
}

/**
 * Points one action node at the Entity this graph is attached to.
 *
 * Every recipe writes through `xrift/setProperty` rather than `pointer/*`,
 * because that is the pair Play and the published world both run: the pointer
 * operations have no glTF Object Model resolution behind them, and a recipe
 * built on one lands as a tidy chain that does nothing. Returns the descriptor
 * so the caller can seed a value the property actually accepts.
 */
function configureSelfAction(
  graph: KhrInteractivityGraph,
  nodeIndex: number,
  targetKind: XriftInteractionTargetKind,
  property: string,
): XriftInteractionPropertyDescriptor | null {
  const ok = configureInteractivityTriggerAction(graph, nodeIndex, {
    entityId: XRIFT_INTERACTION_SELF_ENTITY_ID,
    componentId: "",
    targetKind,
    property,
  });
  return ok ? getXriftInteractionProperty(targetKind, property) ?? null : null;
}

/**
 * An entry point wired to one emissive write on the Entity itself.
 *
 * Returns both node indices so a recipe with a second chain can place it under
 * whichever card of the first is taller.
 */
function appendSelfEmissiveChain(
  graph: KhrInteractivityGraph,
  entryOperation: string,
  origin: { x: number; y: number },
  color: KhrInteractivityJsonValue[],
): { entry: number; action: number } {
  const entry = appendInteractivityOperation(graph, entryOperation, origin);
  const action = appendInteractivityOperation(
    graph,
    XRIFT_INTERACTION_OPERATIONS.setProperty,
    { x: origin.x + 320, y: origin.y },
  );
  const descriptor = configureSelfAction(graph, action, "material", "emissive");
  if (descriptor) {
    setInteractivityTriggerActionValue(graph, action, descriptor, color);
  }
  connectInteractivityFlow(graph, entry, "out", action);
  return { entry, action };
}

/** Air between the two chains of a paired recipe. */
const RECIPE_CHAIN_GAP = 40;

/**
 * Two entry points that undo each other: on while one holds, off after.
 *
 * Picking something up and putting it down, or pressing「使う」and letting go,
 * come in pairs, and the useful shape is nearly always "while". Building only
 * the first half would leave the item glowing for the rest of the session the
 * first time anybody touched it.
 */
function buildSelfEmissivePair(
  graph: KhrInteractivityGraph,
  origin: { x: number; y: number },
  startOperation: string,
  endOperation: string,
): void {
  const first = appendSelfEmissiveChain(
    graph,
    startOperation,
    origin,
    recipeColorValue(null),
  );
  const firstHeight = Math.max(
    estimateInteractivityNodeHeight(graph, first.entry),
    estimateInteractivityNodeHeight(graph, first.action),
  );
  appendSelfEmissiveChain(
    graph,
    endOperation,
    { x: origin.x, y: origin.y + firstHeight + RECIPE_CHAIN_GAP },
    [0, 0, 0],
  );
}

/**
 * The interaction recipes.
 *
 * Every one of these targets something Entity-scoped - the Entity itself, its
 * Transform, the player - because a recipe is built without a Scene in front of
 * it and cannot know which of an Entity's two Audio Sources the author meant.
 * `__xrift_self__` covers the Entity, so the same recipe works on every door
 * without being re-pointed.
 */
export const INTERACTIVITY_RECIPES: readonly InteractivityRecipe[] = [
  {
    id: "interact-teleport",
    label: "押したらテレポートする",
    description:
      "押した人を、指定した座標へ移動させます。既定はワールド原点で、押した人だけが動きます",
    focusOffset: 1,
    build: (graph, origin) => {
      const interact = appendInteractivityOperation(
        graph,
        XRIFT_INTERACTION_OPERATIONS.onInteract,
        origin,
      );
      const move = appendInteractivityOperation(
        graph,
        XRIFT_INTERACTION_OPERATIONS.setProperty,
        { x: origin.x + 320, y: origin.y },
      );
      configureInteractivityTriggerAction(graph, move, {
        entityId: XRIFT_INTERACTION_PLAYER_ENTITY_ID,
        componentId: "",
        targetKind: "player",
        property: "teleport",
      });
      connectInteractivityFlow(graph, interact, "out", move);
    },
  },
  {
    id: "interact-toggle-visibility",
    label: "押したら表示を切り替える",
    description:
      "押すたびに、このEntityの表示と非表示を入れ替えます。スイッチや隠し扉に",
    focusOffset: 1,
    build: (graph, origin) => {
      const interact = appendInteractivityOperation(
        graph,
        XRIFT_INTERACTION_OPERATIONS.onInteract,
        origin,
      );
      const toggle = appendInteractivityOperation(
        graph,
        XRIFT_INTERACTION_OPERATIONS.toggleProperty,
        { x: origin.x + 320, y: origin.y },
      );
      configureSelfAction(graph, toggle, "entity", "enabled");
      connectInteractivityFlow(graph, interact, "out", toggle);
    },
  },
  {
    id: "interact-move-self",
    label: "押したら動かす",
    description:
      "押したEntity自身を、2m上へ1秒かけて動かします。扉やリフトに",
    focusOffset: 1,
    build: (graph, origin) => {
      const interact = appendInteractivityOperation(
        graph,
        XRIFT_INTERACTION_OPERATIONS.onInteract,
        origin,
      );
      const move = appendInteractivityOperation(
        graph,
        XRIFT_INTERACTION_OPERATIONS.setProperty,
        { x: origin.x + 320, y: origin.y },
      );
      const descriptor = configureSelfAction(graph, move, "transform", "position");
      if (descriptor) {
        // Not [0, 0, 0]: a Transform action whose destination is the Entity's
        // own origin moves nothing, and a template that visibly does nothing
        // the first time it is pressed reads as broken rather than as a start.
        setInteractivityTriggerActionValue(graph, move, descriptor, [0, 2, 0]);
      }
      setInteractivityTriggerActionDuration(graph, move, 1);
      connectInteractivityFlow(graph, interact, "out", move);
    },
  },
  // The one-step recipe first: it is the smallest graph that answers "when it
  // is picked up, something happens". The two after it pair an entry point
  // with the one that undoes it.
  {
    id: "grab-set-color",
    label: "掴んだら色を変える",
    description: "掴まれたときに、このEntityの基本色を変えます",
    focusOffset: 1,
    build: (graph, origin) => {
      const grab = appendInteractivityOperation(
        graph,
        XRIFT_INTERACTION_OPERATIONS.onGrab,
        origin,
      );
      const set = appendInteractivityOperation(
        graph,
        XRIFT_INTERACTION_OPERATIONS.setProperty,
        { x: origin.x + 320, y: origin.y },
      );
      const descriptor = configureSelfAction(graph, set, "material", "baseColor");
      if (descriptor) {
        setInteractivityTriggerActionValue(graph, set, descriptor, recipeColorValue(null));
      }
      connectInteractivityFlow(graph, grab, "out", set);
    },
  },
  {
    id: "grab-glow-while-held",
    label: "掴んでいる間だけ光らせる",
    description:
      "掴むと発光し、離すと消えます。シーンのBloomを有効にすると、明るい部分がにじみます",
    focusOffset: 1,
    build: (graph, origin) =>
      buildSelfEmissivePair(
        graph,
        origin,
        XRIFT_INTERACTION_OPERATIONS.onGrab,
        XRIFT_INTERACTION_OPERATIONS.onRelease,
      ),
  },
  {
    id: "use-glow-while-pressed",
    label: "使っている間だけ光らせる",
    description:
      "掴んだまま「使う」を押している間だけ発光します。パソコンではクリックです",
    focusOffset: 1,
    build: (graph, origin) =>
      buildSelfEmissivePair(
        graph,
        origin,
        XRIFT_INTERACTION_OPERATIONS.onUseStart,
        XRIFT_INTERACTION_OPERATIONS.onUseEnd,
      ),
  },
  {
    id: "start-hide",
    label: "開始時に隠しておく",
    description:
      "開始と同時にこのEntityを消します。押したら現れる仕掛けの、片側になります",
    focusOffset: 1,
    build: (graph, origin) => {
      const start = appendInteractivityOperation(graph, "event/onStart", origin);
      const hide = appendInteractivityOperation(
        graph,
        XRIFT_INTERACTION_OPERATIONS.setProperty,
        { x: origin.x + 320, y: origin.y },
      );
      const descriptor = configureSelfAction(graph, hide, "entity", "enabled");
      if (descriptor) {
        setInteractivityTriggerActionValue(graph, hide, descriptor, [false]);
      }
      connectInteractivityFlow(graph, start, "out", hide);
    },
  },
  {
    id: "start-set-color",
    label: "開始時に色を変える",
    description: "開始と同時に、このEntityのマテリアルの基本色を変えます",
    focusOffset: 1,
    build: (graph, origin) => {
      const start = appendInteractivityOperation(graph, "event/onStart", origin);
      const set = appendInteractivityOperation(
        graph,
        XRIFT_INTERACTION_OPERATIONS.setProperty,
        { x: origin.x + 320, y: origin.y },
      );
      const descriptor = configureSelfAction(graph, set, "material", "baseColor");
      if (descriptor) {
        setInteractivityTriggerActionValue(graph, set, descriptor, recipeColorValue(null));
      }
      connectInteractivityFlow(graph, start, "out", set);
    },
  },
  {
    id: "start-fade-color",
    label: "開始時に色を変える",
    description: "開始から基本色を1秒かけて変えます。「Duration (s)」で速さを変えられます",
    focusOffset: 1,
    build: (graph, origin) => {
      const start = appendInteractivityOperation(graph, "event/onStart", origin);
      const set = appendInteractivityOperation(
        graph,
        XRIFT_INTERACTION_OPERATIONS.setProperty,
        { x: origin.x + 320, y: origin.y },
      );
      const descriptor = configureSelfAction(graph, set, "material", "baseColor");
      if (descriptor) {
        setInteractivityTriggerActionValue(graph, set, descriptor, recipeColorValue(null));
      }
      setInteractivityTriggerActionDuration(graph, set, 1);
      connectInteractivityFlow(graph, start, "out", set);
    },
  },
  {
    id: "start-emissive",
    label: "開始時に発光させる",
    description:
      "開始時に発光を強めます。シーンのBloomを有効にすると、明るい部分がにじみます。",
    focusOffset: 1,
    build: (graph, origin) => {
      const start = appendInteractivityOperation(graph, "event/onStart", origin);
      const set = appendInteractivityOperation(
        graph,
        XRIFT_INTERACTION_OPERATIONS.setProperty,
        { x: origin.x + 320, y: origin.y },
      );
      const descriptor = configureSelfAction(graph, set, "material", "emissive");
      if (descriptor) {
        setInteractivityTriggerActionValue(graph, set, descriptor, recipeColorValue(null));
      }
      connectInteractivityFlow(graph, start, "out", set);
    },
  },
  {
    id: "start-animation",
    label: "開始時にアニメーションを再生",
    description: "開始時にモデルの最初のアニメーションを再生します。",
    focusOffset: 1,
    build: (graph, origin) => {
      const start = appendInteractivityOperation(graph, "event/onStart", origin);
      const play = appendInteractivityOperation(graph, "animation/start", {
        x: origin.x + 320,
        y: origin.y,
      });
      connectInteractivityFlow(graph, start, "out", play);
    },
  },
  {
    id: "delayed-animation",
    label: "少し待ってから再生",
    description: "開始から1秒待ち、モデルの最初のアニメーションを再生します。",
    focusOffset: 1,
    build: (graph, origin) => {
      const start = appendInteractivityOperation(graph, "event/onStart", origin);
      const delay = appendInteractivityOperation(graph, "flow/setDelay", {
        x: origin.x + 300,
        y: origin.y,
      });
      const play = appendInteractivityOperation(graph, "animation/start", {
        x: origin.x + 620,
        y: origin.y,
      });
      connectInteractivityFlow(graph, start, "out", delay);
      connectInteractivityFlow(graph, delay, "done", play);
    },
  },
];

/**
 * Whether Play runs everything a recipe places.
 *
 * Derived by building the recipe into a scratch graph and asking the runtime
 * adapter, rather than recorded per recipe, so a recipe can never advertise
 * support the adapter does not have. Three of the shipped recipes write glTF
 * properties through `pointer/set`, which the adapter does not implement, and
 * the picker has to say so before an author spends a step on them.
 */
export function getInteractivityRecipeRuntimeSupport(
  recipe: InteractivityRecipe,
): "executed" | "ignored" {
  const extension = cloneKhrInteractivityExtension(
    createDefaultKhrInteractivityExtension(),
  );
  const graph = extension.graphs[0] as KhrInteractivityGraph;
  graph.nodes = [];
  graph.declarations = [];
  graph.types = [];
  recipe.build(graph, { x: 0, y: 0 }, 0);
  return collectInteractivityRuntimeDiagnostics(extension).length === 0
    ? "executed"
    : "ignored";
}

/**
 * The player events a recipe's graph starts from.
 *
 * Read from the graph the recipe builds rather than declared beside it, so a
 * recipe cannot say it waits for a grab while its entry node is a press. This
 * is what tells a caller which official Component the Entity needs:
 * `Interactable` for `interact`, `Grabbable` for the rest.
 */
export function getInteractivityRecipeEventKinds(
  recipe: InteractivityRecipe,
): XriftInteractionEventKind[] {
  const extension = cloneKhrInteractivityExtension(
    createDefaultKhrInteractivityExtension(),
  );
  const graph = extension.graphs[0] as KhrInteractivityGraph;
  graph.nodes = [];
  graph.declarations = [];
  graph.types = [];
  recipe.build(graph, { x: 0, y: 0 }, 0);
  return collectXriftInteractionEventKinds(extension);
}

/**
 * The recipes the add panel offers.
 *
 * Only the ones Play and the published world actually run. The catalogue was
 * taken out of the panel once before for exactly this reason: most of it was
 * `pointer/*` shapes the runtime ignores, so it read as a head start and then
 * did nothing when the world ran. Deriving the list from the runtime rather
 * than curating it by hand means an operation that becomes runnable brings its
 * recipe back on its own, and one that stops being runnable takes its recipe
 * out before an author can pick it.
 */
export const RUNNABLE_INTERACTIVITY_RECIPES: readonly InteractivityRecipe[] =
  INTERACTIVITY_RECIPES.filter(
    (recipe) => getInteractivityRecipeRuntimeSupport(recipe) === "executed",
  );

/** How many clips one `flow/sequence` fans out to before a new column starts. */
const MODEL_ANIMATION_GROUP_SIZE = 8;

/** Column pitch, from the card width plus room for the wires between columns. */
const MODEL_ANIMATION_COLUMN_GAP = 260;

/** Vertical air between two stacked cards. */
const MODEL_ANIMATION_ROW_GAP = 24;

/**
 * One clip a generated graph should play.
 *
 * Carried as data rather than derived from a clip name because the two callers
 * want different things from the same builder: the Model Inspector's button
 * loops everything, while converting an Animation Component has to keep the
 * loop, speed and single pass that Component was set to.
 */
export type ModelAnimationClipPlan = {
  /** Clip index in the Model, which is what `animation/start` addresses. */
  index: number;
  /** Clip name, shown on the card. Nothing reads it at runtime. */
  name: string;
  /** An unbounded play loops; see `durationSeconds` for the other case. */
  loop: boolean;
  speed: number;
  /**
   * Where a single pass ends, in clip-local seconds.
   *
   * Only read when `loop` is false. Left out, the play is unbounded and loops,
   * so a converted Component that was not looping would start looping.
   */
  durationSeconds?: number;
};

/**
 * A graph that plays every clip a Model carries, all at once and looping.
 *
 * The Animation Component played one clip, which is what a single「再生中」can
 * mean. A Model can carry sixty-four — gulls, insects, a boat's wake — meant to
 * run together, and picking one of them is not a choice anybody wants to make.
 * Generating the graph puts all of them on the canvas as ordinary nodes, so the
 * ones an author does not want are deleted rather than configured away.
 */
export function createModelAnimationGraphExtension(
  clipNames: readonly string[],
): KhrInteractivityExtension {
  return createModelAnimationClipGraphExtension(
    clipNames.map((name, index) => ({ index, name, loop: true, speed: 1 })),
  );
}

/**
 * The same graph, for callers that know what each clip should do.
 *
 * `event/onStart` has one flow output and a flow output reaches one node, so a
 * `flow/sequence` does the fan-out. They are grouped rather than hung off a
 * single sequence because a card with sixty-four sockets is taller than the
 * canvas and every edge in the graph would leave the same point.
 */
export function createModelAnimationClipGraphExtension(
  plans: readonly ModelAnimationClipPlan[],
): KhrInteractivityExtension {
  const extension = cloneKhrInteractivityExtension(
    createDefaultKhrInteractivityExtension(),
  );
  const graph = extension.graphs[0] as KhrInteractivityGraph;
  graph.name = "Animation";
  graph.nodes = [];
  graph.declarations = [];
  graph.types = [];
  const start = appendInteractivityOperation(graph, "event/onStart", { x: 0, y: 0 });
  if (plans.length === 0) return extension;

  const groups: ModelAnimationClipPlan[][] = [];
  for (let index = 0; index < plans.length; index += MODEL_ANIMATION_GROUP_SIZE) {
    groups.push([...plans.slice(index, index + MODEL_ANIMATION_GROUP_SIZE)]);
  }

  // With one group the root sequence would forward a single output, so the
  // clips hang straight off `event/onStart` instead.
  const root =
    groups.length > 1
      ? appendInteractivityOperation(graph, "flow/sequence", {
          x: MODEL_ANIMATION_COLUMN_GAP,
          y: 0,
        })
      : null;
  if (root !== null) {
    connectInteractivityFlow(graph, start, "out", root);
    annotateInteractivityNode(graph, root, "全部まとめて同時に開始します");
  }

  // Each group gets its own column, rather than every clip going into one that
  // ends up thirteen thousand pixels tall: sixty-four clips then read as eight
  // columns of eight, which fits on a screen at a zoom where the names are
  // still legible.
  const firstGroupColumn = MODEL_ANIMATION_COLUMN_GAP * (root === null ? 1 : 2);

  groups.forEach((members, groupIndex) => {
    const column = firstGroupColumn + groupIndex * MODEL_ANIMATION_COLUMN_GAP;
    const groupTop = 0;
    const fan =
      members.length > 1
        ? appendInteractivityOperation(graph, "flow/sequence", {
            x: column,
            y: groupTop,
          })
        : null;
    if (fan !== null) {
      if (root === null) connectInteractivityFlow(graph, start, "out", fan);
      else connectInteractivityFlow(graph, root, String(groupIndex), fan);
      // The card reads「Sequence」, which is what the operation is: it runs its
      // outputs in socket order. What it is not is a queue — every clip here
      // starts in the same instant, because starting an animation returns
      // immediately. Said on the card, because "in order" is exactly what an
      // author fears when a graph plays sixty-four clips.
      annotateInteractivityNode(graph, fan, "全部まとめて同時に開始します");
    }

    // Wired before anything is placed: a card is as tall as the sockets it
    // actually uses, and the sequence only knows how many outputs it has once
    // its clips are connected. Measuring it first put the first clip inside it.
    const plays = members.map((plan, indexInGroup) => {
      const play = appendInteractivityOperation(graph, "animation/start", {
        x: column,
        y: groupTop,
      });
      const node = graph.nodes![play]!;
      const types = ensureInteractivityTypes(graph);
      // `endTime` is only written for a clip that should stop. An unbounded
      // play runs until something stops it, which the mixer surfaces as a
      // loop, and that is what an idle, a flag or a flock wants.
      const bounded =
        !plan.loop &&
        typeof plan.durationSeconds === "number" &&
        Number.isFinite(plan.durationSeconds) &&
        plan.durationSeconds > 0;
      node.values = {
        ...(node.values ?? {}),
        animation: { type: types.int, value: [plan.index] },
        startTime: { type: types.float, value: [0] },
        ...(bounded
          ? { endTime: { type: types.float, value: [plan.durationSeconds!] } }
          : {}),
        speed: { type: types.float, value: [plan.speed] },
      };
      node.extras = {
        ...(node.extras ?? {}),
        xriftStudio: {
          ...(isPlainRecord(node.extras?.xriftStudio) ? node.extras.xriftStudio : {}),
          // The runtime reads the index; a column of identical cards is
          // unreadable, so the card reads the name from here.
          clipName: plan.name,
        },
      };
      if (fan === null) {
        if (root === null) connectInteractivityFlow(graph, start, "out", play);
        else connectInteractivityFlow(graph, root, String(groupIndex), play);
      } else {
        connectInteractivityFlow(graph, fan, String(indexInGroup), play);
      }
      return play;
    });

    let cursorY = groupTop;
    if (fan !== null) {
      cursorY +=
        estimateInteractivityNodeHeight(graph, fan) + MODEL_ANIMATION_ROW_GAP;
    }
    for (const play of plays) {
      graph.nodes![play] = writeInteractivityNodePosition(graph.nodes![play]!, {
        x: column,
        y: cursorY,
      });
      cursorY +=
        estimateInteractivityNodeHeight(graph, play) + MODEL_ANIMATION_ROW_GAP;
    }
  });
  return extension;
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Writes the one-line note a card shows under its title. */
function annotateInteractivityNode(
  graph: KhrInteractivityGraph,
  nodeIndex: number,
  note: string,
): void {
  const node = graph.nodes?.[nodeIndex];
  if (!node) return;
  node.extras = {
    ...(node.extras ?? {}),
    xriftStudio: {
      ...(isPlainRecord(node.extras?.xriftStudio) ? node.extras.xriftStudio : {}),
      note,
    },
  };
}
