import { catalogPublicAssetUrl } from "./catalog-public-url";
import { BUILTIN_RECIPE_AUDIO, getBuiltinRecipeAudio } from "./builtin-recipe-audio";
import { getBuiltinRecipeModel } from "./builtin-recipe-models";
import { getBuiltinPrimitiveCreation } from "./creation-catalog";
import { getMaterialShowcaseAsset } from "./material-showcase-catalog";
import { getFoliageMaterialAsset } from "./foliage-shader-catalog";
import { getSunsetWindowMaterialAsset } from "./sunset-window-shader-catalog";
import { BUILTIN_MATERIAL_ASSETS } from "./prototype-project";
import {
  collectXriftInteractionActions,
  collectXriftInteractionPrograms,
  getXriftInteractionProperty,
  validateKhrInteractivityExtension,
  XRIFT_INTERACTION_OPERATIONS,
  type KhrInteractivityGraph,
} from "./interactivity-graph";
import { getParticleAuthoringPreset } from "./particle-system";
import {
  createSceneRecipeBehaviourExtension,
  SCENE_RECIPES,
  getSceneRecipeShelf,
  getSceneRecipesForProjectKind,
  SCENE_RECIPE_CATEGORY_LABELS,
  type SceneRecipe,
  type SceneRecipePlacedPart,
} from "./scene-recipe-catalog";

function assert(condition: boolean, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

/**
 * Stands in for a placement, so the wiring can be checked without a project.
 *
 * `instantiateSceneRecipe` needs a project path, a fetch for every bundled GLB
 * and WAV, and the desktop shell's asset transaction. None of that is what
 * these assertions are about: a set's graph is right or wrong before any of it
 * touches disk, and this is the same map the real placement hands the builder.
 */
function placeParts(recipe: SceneRecipe): Map<string, SceneRecipePlacedPart> {
  const placed = new Map<string, SceneRecipePlacedPart>();
  recipe.parts.forEach((part, index) => {
    const entityId = `entity-${index}`;
    const componentIds: SceneRecipePlacedPart["componentIds"] = {};
    if (part.kind === "light") componentIds.light = `${entityId}-light`;
    if (part.kind === "text") componentIds.text = `${entityId}-text`;
    if (part.kind === "particle") componentIds.particle = `${entityId}-particle`;
    if (
      part.kind === "audio" ||
      ((part.kind === "primitive" || part.kind === "model") && part.audio)
    ) {
      componentIds["audio-source"] = `${entityId}-audio`;
    }
    placed.set(part.name, { entityId, componentIds });
  });
  return placed;
}

/** Deterministic assertions for the 3D set catalog and its wired behaviours. */
export function runSceneRecipeCatalogFixtureAssertions(): void {
  runHouseRecipeAssertions();
  runSunsetWindowRecipeAssertions();
  assert(catalogPublicAssetUrl("/visual-editor/test.png", "/") === "/visual-editor/test.png", "Catalog root URL");
  assert(catalogPublicAssetUrl("/visual-editor/test.png", "./") === "./visual-editor/test.png", "Catalog relative URL");
  assert(catalogPublicAssetUrl("/visual-editor/test.png", "/xrift-studio/") === "/xrift-studio/visual-editor/test.png", "Catalog subpath URL");

  for (const projectKind of ["world", "item"] as const) {
    const all = getSceneRecipesForProjectKind(projectKind);
    const shelves = ["models", "materials", "gimmicks"] as const;
    const distributed = shelves.flatMap((shelf) => getSceneRecipesForProjectKind(projectKind, shelf));
    assert(distributed.length === all.length && new Set(distributed.map((recipe) => recipe.id)).size === all.length,
      "Every recipe must be distributed once without changing project compatibility");
    for (const recipe of all) {
      const shelf = getSceneRecipeShelf(recipe);
      assert(recipe.category !== "material" || shelf === "materials", "glTF examples belong in special materials");
      assert(!recipe.behaviours?.length || recipe.category === "material" || shelf === "gimmicks", "Interactive recipes belong in gimmicks");
    }
  }

  assert(getSceneRecipesForProjectKind("world", "materials").length === 52, "Ship the 50 material comparison sets plus both MToon versions");
  assert(getSceneRecipesForProjectKind("item", "materials").length === 52, "Item projects retain both MToon versions and all existing material sets");
  for (const [key, legacy] of [["mtoon-0-outline", true], ["mtoon-outline", false]] as const) {
    const recipe = getSceneRecipesForProjectKind("world", "materials").find((entry) => entry.id === `scene-recipe.material-${key}`);
    assert(Boolean(recipe), `Missing MToon ${legacy ? "0.x" : "1.0"} comparison`);
    const surface = recipe?.parts.find((part) => part.kind === "model" && part.name === "効果ありの見本");
    const comparison = recipe?.parts.find((part) => part.kind === "model" && part.name === "比較用の見本");
    assert(surface?.kind === "model" && comparison?.kind === "model", "MToon comparison must expose both surfaces");
    const mtoon = getMaterialShowcaseAsset(surface.materialAssetId ?? "")?.properties.extensions.VRMC_materials_mtoon;
    const standard = getMaterialShowcaseAsset(comparison.materialAssetId ?? "");
    assert(mtoon?.specVersion === "1.0" && (mtoon.extras?.xriftVrm0CompatShade === true) === legacy,
      `MToon ${legacy ? "0.x" : "1.0"} comparison must retain its shader compatibility mode without changing the glTF version`);
    assert(mtoon.outlineWidthMode === "worldCoordinates" && mtoon.outlineWidthFactor > 0,
      "Both MToon comparisons must include a visible authored outline");
    assert(Boolean(standard) && standard?.properties.extensions.VRMC_materials_mtoon === undefined,
      "MToon comparison must retain a standard PBR surface");
    assert(surface.modelId === comparison.modelId && JSON.stringify(surface.scale) === JSON.stringify(comparison.scale),
      "MToon comparison must use the same geometry and scale for both surfaces");
  }
  assert(getSceneRecipesForProjectKind("world", "gimmicks").length === 51, "Ship custom vehicle alongside the 50 usable gimmicks");
  const worldGimmicks = getSceneRecipesForProjectKind("world", "gimmicks");
  const itemGimmicks = getSceneRecipesForProjectKind("item", "gimmicks");
  assert(JSON.stringify(itemGimmicks.map((recipe) => recipe.id)) === JSON.stringify(worldGimmicks.map((recipe) => recipe.id)),
    "Worlds and items must share the same gimmick catalog and order");
  assert(itemGimmicks.every((recipe) => recipe.projectKinds.includes("item")),
    "The placement guard must accept every gimmick shown in item projects");
  const ids = new Set<string>();
  for (const recipe of SCENE_RECIPES) {
    assert(!ids.has(recipe.id), `Duplicate scene recipe id: ${recipe.id}`);
    ids.add(recipe.id);
    assert(
      Boolean(SCENE_RECIPE_CATEGORY_LABELS[recipe.category]),
      `${recipe.id} uses an unlabelled category`,
    );
    assert(recipe.assembly === "vehicle" || recipe.parts.length > 0, `${recipe.id} has no parts`);

    // Two parts with one name would make a behaviour's target ambiguous, and
    // the placement resolves targets by name.
    const names = new Set<string>();
    for (const part of recipe.parts) {
      assert(
        !names.has(part.name),
        `${recipe.id} has two parts named ${part.name}`,
      );
      names.add(part.name);
      // The root Entity takes the set's own name. On a one-part scenery set
      // that repetition is harmless, but a set with graphs is one an author
      // navigates by name -- two identical rows one level apart is then a
      // Hierarchy where the part a behaviour writes to cannot be told from the
      // set that contains it.
      assert(
        !recipe.behaviours?.length || part.name !== recipe.name,
        `${recipe.id} has a part named after the set itself (${part.name})`,
      );
      if (part.kind === "primitive") {
        assert(
          Boolean(getBuiltinPrimitiveCreation(part.creationId)),
          `${recipe.id} references an unknown primitive ${part.creationId}`,
        );
        // `instantiateSceneRecipe` returns null when a part's Material cannot
        // be resolved, so a mistyped id is not a wrong colour -- it is a set
        // that silently refuses to place.
        assert(
          BUILTIN_MATERIAL_ASSETS.some(
            (material) => material.id === part.materialAssetId,
          ) || Boolean(getMaterialShowcaseAsset(part.materialAssetId)),
          `${recipe.id} references an unknown Material ${part.materialAssetId}`,
        );
      }
      if (part.kind === "model") {
        if (part.materialAssetId) assert(
          BUILTIN_MATERIAL_ASSETS.some(material => material.id === part.materialAssetId) || Boolean(getMaterialShowcaseAsset(part.materialAssetId)) ||
            // A tree wears the foliage Material, which arrives with the first tree.
            Boolean(getFoliageMaterialAsset(part.materialAssetId)) ||
            // The moving things of 終わらない夕方の窓辺 wear their own shaders.
            Boolean(getSunsetWindowMaterialAsset(part.materialAssetId)),
          `${recipe.id} overrides its model with an unknown Material`,
        );
        assert(
          Boolean(getBuiltinRecipeModel(part.modelId)),
          `${recipe.id} references an unknown model ${part.modelId}`,
        );
      }
      if (part.kind === "particle") {
        assert(
          Boolean(getParticleAuthoringPreset(part.presetId)),
          `${recipe.id} references an unknown particle preset ${part.presetId}`,
        );
      }
      if (part.kind === "text") {
        assert(
          part.text.trim().length > 0 && part.fontSize > 0,
          `${recipe.id} has an empty sign`,
        );
      }
      const audio =
        part.kind === "audio"
          ? part.audio
          : part.kind === "primitive" || part.kind === "model"
            ? part.audio
            : undefined;
      if (audio) {
        const definition = getBuiltinRecipeAudio(audio.audioId);
        assert(
          Boolean(definition),
          `${recipe.id} references an unknown sound ${audio.audioId}`,
        );
        // A one-shot looped is a click every time it wraps, and the sets that
        // loop exist to show that looping sounds right.
        assert(
          !audio.loop || Boolean(definition?.loopable),
          `${recipe.id} loops ${audio.audioId}, which is not seamless`,
        );
        assert(
          audio.volume > 0 && audio.volume <= 1,
          `${recipe.id} sets an out-of-range volume for ${audio.audioId}`,
        );
      }
    }

    // A part that lands hidden is only findable through the graph that shows
    // it. One with nothing writing its `enabled` is an Entity the author will
    // never see in Play and will not know to look for in the Hierarchy.
    for (const part of recipe.parts) {
      if (
        (part.kind !== "primitive" && part.kind !== "model") ||
        !part.startsDisabled
      ) {
        continue;
      }
      const revealed = (recipe.behaviours ?? []).some((behaviour) =>
        behaviour.actions.some(
          (action) =>
            action.target.scope === "part" &&
            action.target.part === part.name &&
            action.targetKind === "entity" &&
            action.property === "enabled",
        ),
      );
      assert(
        revealed,
        `${recipe.id} hides ${part.name} with nothing to show it again`,
      );
    }

    // Anything that teaches has to say what it teaches; anything with a graph
    // has to say what the graph does, because both are read before placing.
    if (recipe.category === "tutorial") {
      assert(
        Boolean(recipe.lesson?.steps.length),
        `${recipe.id} is a tutorial set with no steps`,
      );
    }
    for (const behaviour of recipe.behaviours ?? []) {
      assert(
        behaviour.summary.trim().length > 0,
        `${recipe.id} has a behaviour with no summary`,
      );
      const host = recipe.parts.find((part) => part.name === behaviour.host);
      assert(
        Boolean(host),
        `${recipe.id} wires a graph to a missing part ${behaviour.host}`,
      );
      // Without the official Interactable there is nothing to press, and the
      // compiler blocks the trigger rather than shipping a dead graph.
      assert(
        behaviour.start !== "interact" ||
          ((host?.kind === "primitive" || host?.kind === "model") &&
            Boolean(host.interactable)),
        `${recipe.id} presses ${behaviour.host}, which has no Interactable`,
      );
      assert(
        behaviour.actions[0]?.after !== "done",
        `${recipe.id}/${behaviour.graphName} starts on a "done" socket, which its entry point does not have`,
      );
      for (const action of behaviour.actions) {
        const descriptor = getXriftInteractionProperty(
          action.targetKind,
          action.property,
        );
        assert(
          Boolean(descriptor),
          `${recipe.id} writes an unknown property ${action.targetKind}.${action.property}`,
        );
        assert(
          action.mode !== "toggle" || descriptor?.kind === "bool",
          `${recipe.id} toggles ${action.property}, which is not a bool`,
        );
        if (action.target.scope === "part") {
          assert(
            names.has(action.target.part),
            `${recipe.id} writes to a missing part ${action.target.part}`,
          );
        }
      }

      // A press that moves something has to put it back. The sets sink a
      // button and slide a door, and a resting value that drifted from the
      // part's authored position leaves it visibly offset after the first
      // press -- which no test of the graph's shape would notice.
      const movedParts = new Map<string, readonly number[]>();
      for (const action of behaviour.actions) {
        if (
          action.target.scope !== "part" ||
          action.targetKind !== "transform" ||
          action.property !== "position" ||
          !Array.isArray(action.value)
        ) {
          continue;
        }
        movedParts.set(action.target.part, action.value);
      }
      for (const [partName, last] of movedParts) {
        const part = recipe.parts.find((candidate) => candidate.name === partName);
        const authored = part && "position" in part ? part.position : undefined;
        assert(
          Boolean(authored) &&
            authored!.every((value, index) => Math.abs(value - last[index]) < 1e-6),
          `${recipe.id}/${behaviour.graphName} leaves ${partName} at ${last.join(", ")} instead of its authored position`,
        );
      }

      const extension = createSceneRecipeBehaviourExtension(
        behaviour,
        placeParts(recipe),
      );
      assert(
        Boolean(extension),
        `${recipe.id} could not wire ${behaviour.graphName}`,
      );
      if (!extension) continue;

      // A graph the editor refuses to save is worse than no graph: the author
      // opens it, the save goes dead, and nothing says which node did it.
      const errors = validateKhrInteractivityExtension(extension).filter(
        (diagnostic) => diagnostic.severity === "error",
      );
      assert(
        errors.length === 0,
        `${recipe.id}/${behaviour.graphName} produced ${errors.length} errors: ${errors
          .map((diagnostic) => `${diagnostic.path} ${diagnostic.message}`)
          .join(" / ")}`,
      );

      // Every action has to be reachable and configured. An action the walk
      // cannot see is one the runtime will not run, and one with no target is
      // a node the Inspector shows as unfinished.
      const actions = collectXriftInteractionActions(extension);
      assert(
        actions.length === behaviour.actions.length,
        `${recipe.id}/${behaviour.graphName} wrote ${actions.length} actions for ${behaviour.actions.length} authored`,
      );
      for (const action of actions) {
        assert(
          action.entityId.trim().length > 0,
          `${recipe.id}/${behaviour.graphName} left an action with no target`,
        );
      }
      const graph = extension.graphs[0] as KhrInteractivityGraph;
      const entryOps = (graph.nodes ?? []).filter((node) => {
        const declaration = graph.declarations?.[node.declaration];
        return declaration?.op === XRIFT_INTERACTION_OPERATIONS.onInteract;
      });
      assert(
        entryOps.length === (behaviour.start === "interact" ? 1 : 0),
        `${recipe.id}/${behaviour.graphName} has the wrong entry point`,
      );
      if (behaviour.start === "interact") {
        // The press has to reach every action through the flow it wired,
        // including the ones behind a wait and behind a "done" socket.
        const programs = collectXriftInteractionPrograms(extension);
        assert(
          programs.length === 1 &&
            programs[0].actions.length === behaviour.actions.length,
          `${recipe.id}/${behaviour.graphName} does not run all of its actions from one press`,
        );
      }
    }
  }

  // The bundled sounds are addressed by content hash. Two entries claiming the
  // same id would have one silently import as the other.
  const audioIds = new Set(BUILTIN_RECIPE_AUDIO.map((entry) => entry.assetId));
  assert(
    audioIds.size === BUILTIN_RECIPE_AUDIO.length,
    "Two bundled sounds share an Asset id",
  );
  for (const entry of BUILTIN_RECIPE_AUDIO) {
    assert(
      entry.assetId === `audio-${entry.fileName.replace(/\.(wav|mp3|ogg)$/, "")}-${entry.sha256.slice(0, 12)}`,
      `${entry.audioId} has an id that does not match its file and hash`,
    );
    assert(
      entry.byteLength > 44 && entry.durationSeconds > 0,
      `${entry.audioId} has no audio in it`,
    );
  }
}

/**
 * The house of 「私の住みたい家」 is one shelf group of plain models. What an
 * author relies on when they furnish a room with it: every set lands standing
 * on the ground (things that hang are lifted by their own depth), only the hut
 * carries a Collider (so an avatar can walk in through its open door), and
 * the lamps bring the light their bulb gives.
 */
function runHouseRecipeAssertions(): void {
  const house = SCENE_RECIPES.filter((recipe) => recipe.id.startsWith("scene-recipe.house-"));
  assert(house.length === 32, `The house ships 32 sets, found ${house.length}`);
  for (const recipe of house) {
    assert(recipe.group === "私の住みたい家", `${recipe.id} must sit in the house's shelf group`);
    assert(getSceneRecipeShelf(recipe) === "models", `${recipe.id} belongs on the 3D set shelf`);
    const models = recipe.parts.filter((part) => part.kind === "model");
    assert(models.length === 1, `${recipe.id} places exactly one model`);
    const [model] = models;
    if (model?.kind !== "model") continue;
    const bounds = getBuiltinRecipeModel(model.modelId)?.bounds;
    assert(Boolean(bounds), `${recipe.id} references ${model.modelId}, which has no bounds`);
    assert(Math.abs(model.position[1] + (bounds?.min[1] ?? 0)) < 0.002 || (bounds?.min[1] ?? 0) >= 0,
      `${recipe.id} must land standing on the ground`);
    const hut = recipe.id === "scene-recipe.house-hut";
    assert((model.collider === "trimesh") === hut, `${recipe.id}: only the hut carries a Collider`);
    assert(!hut || (recipe.projectKinds.length === 1 && recipe.projectKinds[0] === "world"), "The hut is a building for worlds");
    const lights = recipe.parts.filter((part) => part.kind === "light");
    const lit = ["scene-recipe.house-hut", "scene-recipe.house-pendant-lamp", "scene-recipe.house-desk-lamp"].includes(recipe.id);
    assert(lit === (lights.length > 0), `${recipe.id}: lights belong to the lamps and the hut only`);
    assert(lights.every((part) => part.kind === "light" && !part.light.castShadow), `${recipe.id}: bulb lights cast no shadow`);
  }
}

/**
 * The scenery of 「終わらない夕方の窓辺」 is one shelf group of plain models.
 * What an author relies on when they dress a place with it: every set lands
 * with its model on the ground and nothing dug out of it (a foundation or a
 * lowest floor that stood under water stays below the ground), only what an
 * avatar stands inside carries a Collider, the town's big pieces are for
 * worlds, and a light comes only with the street lamp and with the hut, whose
 * room would land pitch dark without one.
 */
function runSunsetWindowRecipeAssertions(): void {
  const prefix = "scene-recipe.sunset-window-";
  // The moving things and the sounds are checked below; these are the plain models.
  const moving = ["crows", "sun-shaft", "sun-shaft-light", "street-lamp-flicker", "bgm", "ambience"];
  const sets = SCENE_RECIPES.filter((recipe) => recipe.id.startsWith(prefix) && !moving.includes(recipe.id.slice(prefix.length)));
  assert(sets.length === 18, `終わらない夕方の窓辺 ships 18 sets, found ${sets.length}`);
  const solid = ["hut", "ruin-large", "ruin-small"];
  const worldOnly = [...solid, "pylon", "pylon-broken", "power-lines", "far-housing", "far-tower", "far-chimney", "far-water-tower", "far-billboard"];
  for (const recipe of sets) {
    const key = recipe.id.slice(prefix.length);
    assert(recipe.group === "終わらない夕方の窓辺", `${recipe.id} must sit in its world's shelf group`);
    assert(getSceneRecipeShelf(recipe) === "models", `${recipe.id} belongs on the 3D set shelf`);
    const models = recipe.parts.filter((part) => part.kind === "model");
    // The power lines come with the two pylons they hang between; every other set is one model.
    assert(models.length === (key === "power-lines" ? 3 : 1), `${recipe.id} places ${models.length} models`);
    const [model] = models;
    if (model?.kind !== "model") continue;
    const bounds = getBuiltinRecipeModel(model.modelId)?.bounds;
    assert(Boolean(bounds), `${recipe.id} references ${model.modelId}, which has no bounds`);
    // Only the window, whose origin is the middle of its opening, is lifted.
    const lift = key === "wood-window" ? -(bounds?.min[1] ?? 0) : 0;
    assert(Math.abs(model.position[1] - lift) < 0.002, `${recipe.id} must land with its ground at the ground`);
    assert((model.collider === "trimesh") === solid.includes(key), `${recipe.id}: only the hut and the collapsed buildings carry a Collider`);
    assert((recipe.projectKinds.length === 1 && recipe.projectKinds[0] === "world") === worldOnly.includes(key), `${recipe.id}: wrong project kinds`);
    const lights = recipe.parts.filter((part) => part.kind === "light");
    assert((key === "street-lamp" || key === "hut" ? 1 : 0) === lights.length, `${recipe.id}: one light for the street lamp and one for the hut's room, none elsewhere`);
    assert(lights.every((part) => part.kind === "light" && !part.light.castShadow), `${recipe.id}: its light casts no shadow`);
  }
  runSunsetWindowMovingAssertions(prefix, moving);
}

/**
 * The moving things of 終わらない夕方の窓辺 wear the world's shaders, and
 * its sounds loop on their own: what a set relies on to move and sound
 * with no Script.
 */
function runSunsetWindowMovingAssertions(prefix: string, keys: readonly string[]): void {
  for (const key of keys) {
    const recipe = SCENE_RECIPES.find((candidate) => candidate.id === `${prefix}${key}`);
    assert(Boolean(recipe), `終わらない夕方の窓辺 ships the set ${key}`);
    if (!recipe) continue;
    assert(recipe.group === "終わらない夕方の窓辺", `${recipe.id} must sit in its world's shelf group`);
    assert(getSceneRecipeShelf(recipe) === "models", `${recipe.id} belongs on the 3D set shelf`);
    const models = recipe.parts.filter((part) => part.kind === "model");
    const sounds = recipe.parts.filter((part) => part.kind === "audio");
    for (const model of models) {
      if (model.kind !== "model") continue;
      const material = model.materialAssetId ? getSunsetWindowMaterialAsset(model.materialAssetId) : undefined;
      assert(material?.shader?.kind === "classic-r3f", `${recipe.id}: ${model.name} wears one of the world's shaders`);
      // A shader that moves a mesh away from its file must not cast the file's shadow;
      // the lamp keeps the GLB's steel and changes its lens alone.
      assert(model.castShadow === false || Boolean(model.materialSlotNames?.length), `${recipe.id}: ${model.name} casts no shadow from its file`);
    }
    if (key === "bgm" || key === "ambience") {
      assert(models.length === 0 && sounds.length === (key === "bgm" ? 1 : 5), `${recipe.id} places its sounds only`);
      for (const part of sounds) {
        if (part.kind !== "audio") continue;
        assert(part.audio.autoplay && part.audio.loop, `${recipe.id}: ${part.name} plays on its own and loops`);
        assert(getBuiltinRecipeAudio(part.audio.audioId)?.fileName.endsWith(".mp3") === true, `${recipe.id}: ${part.name} is one of the world's MP3s`);
      }
      assert(key !== "bgm" || sounds.every((part) => part.kind === "audio" && !part.audio.spatial), `${recipe.id}: the music is the same everywhere`);
    } else if (key === "street-lamp-flicker") {
      assert(models.length === 2, `${recipe.id} places the lamp and its halo`);
      const [lamp] = models;
      assert(lamp?.kind === "model" && lamp.modelId === "sunsetWindowStreetLamp" && lamp.materialSlotNames?.join() === "道路の街灯 灯具の光",
        `${recipe.id}: the steady lamp's model, with its lens alone flickering`);
      const lights = recipe.parts.filter((part) => part.kind === "light");
      assert(lights.length === 1 && lights.every((part) => part.kind === "light" && !part.light.castShadow), `${recipe.id}: one light, no shadow`);
    } else {
      assert(models.length === 1 && sounds.length === 0, `${recipe.id} places one model`);
    }
  }
}
