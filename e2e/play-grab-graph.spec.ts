import { expect, test, type Page } from "@playwright/test";
import type { XriftMcpEditorResponse } from "../src/lib/tauri";

/*
 * A Node Graph that waits for a grab runs when Play's player picks the object
 * up.
 *
 * Nothing here emits the event by hand. The official player aims, G reaches
 * the official grab store, the official `Grabbable` calls back, and the graph
 * answers - the same path a published world takes. What the graph did is read
 * from a Script in the Scene, off the Material the player is looking at.
 */

/** The colour every recipe writes, as the Material reports it. */
const RECIPE_COLOR = "38bdf8";

async function call(
  page: Page,
  tool: string,
  args: Record<string, unknown> = {},
  fresh = false,
): Promise<XriftMcpEditorResponse> {
  return page.evaluate(async ({ tool, args, fresh }) => {
    const invoke = Reflect.get(window, "__XRIFT_RELEASE_E2E_CALL__");
    const context = fresh ? (await invoke("get_editor_context")).result : {};
    return invoke(tool, {
      ...(fresh
        ? {
            projectId: context.projectId,
            sceneId: context.sceneId,
            expectedRevision: context.revision,
          }
        : {}),
      ...args,
    });
  }, { tool, args, fresh });
}

async function write(
  page: Page,
  tool: string,
  args: Record<string, unknown> = {},
): Promise<Record<string, unknown>> {
  const response = await call(page, tool, args, true);
  expect(response.ok, `${tool}: ${JSON.stringify(response.error)}`).toBe(true);
  return response.result!;
}

// Reports where the player stands, and the base colour and emission of the
// first lit Mesh under the Entity, one line each time either changes.
const PROBE_SCRIPT = `import { defineScript } from "xrift:script";

// Play's camera is the player's eyes, which the official player carries
// 1.44 m above its feet.
const EYE_HEIGHT = 1.44;
const half = (value) => (Math.round(value * 2) / 2).toFixed(1);

export default defineScript({
  name: "Grab graph probe",
  start(ctx) {
    let player = "";
    let surface = "";
    return {
      update() {
        const eyes = ctx.camera.position;
        const nextPlayer = [eyes.x, eyes.y - EYE_HEIGHT, eyes.z].map(half).join(" ");
        if (nextPlayer !== player) {
          player = nextPlayer;
          ctx.log("PLAYER " + player);
        }
        let nextSurface = "";
        ctx.object3d.traverse((object) => {
          if (nextSurface || !object.isMesh) return;
          const material = Array.isArray(object.material) ? object.material[0] : object.material;
          if (!material?.color || !material.emissive) return;
          nextSurface = material.color.getHexString() + " " + material.emissive.getHexString();
        });
        if (nextSurface && nextSurface !== surface) {
          surface = nextSurface;
          ctx.log("SURFACE " + surface);
        }
      },
    };
  },
});
`;

/** The last line the probe logged under a label, without the label. */
async function reported(page: Page, subject: "PLAYER" | "SURFACE"): Promise<string | null> {
  const context = (await call(page, "get_editor_context")).result!;
  const runtime = context.scriptRuntime as { logs: Array<{ values: string[] }> };
  // The console keeps each logged value as it would be written in source, so
  // the line arrives inside quotes.
  const pattern = new RegExp(`${subject} ([-\\w. ]+)`);
  return (
    runtime.logs
      .map((entry) => pattern.exec(entry.values.join(" ")))
      .filter((match) => match !== null)
      .at(-1)?.[1] ?? null
  );
}

type Surface = { color: string; emissive: string };

async function surface(page: Page): Promise<Surface | null> {
  const line = await reported(page, "SURFACE");
  if (!line) return null;
  const [color, emissive] = line.split(" ");
  return color && emissive ? { color, emissive } : null;
}

async function openProject(page: Page, name: string, kind: "world" | "item") {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/e2e.html?scenario=ready");
  await expect(page.getByRole("button", { name: /新規プロジェクト/ })).toBeVisible();
  const templateId = kind === "item" ? "basic-item" : "blank";
  expect((await call(page, "create_project", { name, kind, templateId })).ok).toBe(true);
}

async function addProbe(page: Page, entityId: string) {
  const script = await write(page, "create_script_asset", {
    name: "Grab Graph Probe",
    source: PROBE_SCRIPT,
    language: "tsx",
  });
  expect(script.compileErrors).toEqual([]);
  await write(page, "add_component", {
    entityId,
    definitionId: "scripting.script",
    scriptAssetId: script.scriptAssetId,
  });
}

/** One of the「掴む」recipes, on an Entity a Grabbable already holds. */
async function applyGrabRecipe(page: Page, recipeId: string, entityId: string) {
  const recipe = await write(page, "apply_interactivity_recipe", { recipeId, entityId });
  // Nothing was missing: the Entity can be picked up as it is, so the graph is
  // complete the moment it is attached.
  expect(recipe.readyToRun).toBe(true);
}

/** Starts Play and waits until the player stands where it spawns. */
async function startPlay(page: Page, spawn: string) {
  await write(page, "set_play_mode", { mode: "play" });
  await expect.poll(() => reported(page, "PLAYER")).toBe(spawn);
  await expect.poll(() => surface(page)).not.toBeNull();
}

/**
 * Waits for the player to notice what the crosshair is on.
 *
 * The official player looks for something to grab once every few frames, and
 * forgets what it found whenever something is picked up or put down. G does
 * nothing until it has looked again, so give it a dozen frames first.
 */
async function findWhatToGrab(page: Page) {
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        let frames = 0;
        const tick = () => {
          frames += 1;
          if (frames >= 12) resolve();
          else requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      }),
  );
}

/**
 * Captures the mouse, with the crosshair on what Play starts facing.
 *
 * Grabbing aims with the captured mouse, as it does in a published world.
 */
async function aim(page: Page, view: RegExp) {
  const playWindow = page.getByLabel(view).locator("canvas");
  const bounds = (await playWindow.boundingBox())!;
  await playWindow.click({ position: { x: bounds.width / 2, y: bounds.height / 2 } });
  await expect.poll(() => page.evaluate(() => document.pointerLockElement !== null)).toBe(true);
  await expect(page.getByLabel(view).getByText(/^マウス固定中/)).toBeVisible();
  await findWhatToGrab(page);
}

async function stopPlay(page: Page) {
  await page.evaluate(() => document.exitPointerLock());
  await write(page, "set_play_mode", { mode: "edit" });
}

test("Item PlayでGキーで掴むとOn Grabのグラフが動き、置くとOn Releaseが動く", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await openProject(page, "item-play-grab-graph", "item");

  // The starter Item keeps its Grabbable on the parent and the cube under it.
  // The graph goes on the cube, which is what it recolours.
  await addProbe(page, "entity-item-object");
  await applyGrabRecipe(page, "grab-glow-while-held", "entity-item-object");

  // The cube is one metre across, so the player starts 2.5 m in front of it.
  await startPlay(page, "0.0 0.0 2.5");
  const resting = (await surface(page))!;
  expect(resting.emissive).toBe("000000");

  await aim(page, /^Item Play Mode/);
  await page.keyboard.press("g");
  await expect.poll(() => surface(page)).toEqual({ color: resting.color, emissive: RECIPE_COLOR });

  // Put down, and the half of the graph that undoes it runs.
  await page.keyboard.press("g");
  await expect.poll(() => surface(page)).toEqual(resting);

  // Picked up again, it runs again: the graph is not spent after one grab.
  await findWhatToGrab(page);
  await page.keyboard.press("g");
  await expect.poll(() => surface(page)).toEqual({ color: resting.color, emissive: RECIPE_COLOR });
  await page.keyboard.press("g");
  await expect.poll(() => surface(page)).toEqual(resting);

  await stopPlay(page);
  expect(errors).toEqual([]);
});

test("Item Playで掴んだままクリックするとOn Use Startが動き、離すとOn Use Endが動く", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await openProject(page, "item-play-use-graph", "item");

  await addProbe(page, "entity-item-object");
  await applyGrabRecipe(page, "use-glow-while-pressed", "entity-item-object");

  await startPlay(page, "0.0 0.0 2.5");
  const resting = (await surface(page))!;

  await aim(page, /^Item Play Mode/);
  await page.keyboard.press("g");
  // Picking the Item up is not using it. This graph has no `On Grab`, so the
  // Item looks as it did.
  await page.waitForTimeout(500);
  expect(await surface(page)).toEqual(resting);

  //「使う」is the mouse button while something is held, for as long as it is
  // down.
  await page.mouse.down();
  await expect.poll(() => surface(page)).toEqual({ color: resting.color, emissive: RECIPE_COLOR });
  await page.mouse.up();
  await expect.poll(() => surface(page)).toEqual(resting);

  await page.keyboard.press("g");
  await stopPlay(page);
  expect(errors).toEqual([]);
});

test("World PlayでGrabbableを掴むと、同じEntityのOn Grabのグラフが動く", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await openProject(page, "world-play-grab-graph", "world");

  // The blank world's SpawnPoint stands at (0, 0.05, 3) facing -Z, so a small
  // box at eye height 1.5 m ahead sits under the crosshair as the player spawns.
  // Here the Grabbable and the graph share one Entity.
  const boxId = (await write(page, "create_primitive", { shape: "box", position: [0, 1.45, 1.5] }))
    .entityId as string;
  await write(page, "update_transform", { entityId: boxId, scale: [0.4, 0.4, 0.4] });
  await write(page, "add_component", { entityId: boxId, definitionId: "xrift.grabbable" });
  await addProbe(page, boxId);
  await applyGrabRecipe(page, "grab-set-color", boxId);

  await startPlay(page, "0.0 0.0 3.0");
  const resting = (await surface(page))!;
  expect(resting.color).not.toBe(RECIPE_COLOR);

  await aim(page, /^World Play Mode/);
  await page.keyboard.press("g");
  await expect.poll(() => surface(page)).toEqual({ color: RECIPE_COLOR, emissive: resting.emissive });

  // This recipe has no second half, so the colour stays after it is put down.
  await page.keyboard.press("g");
  await page.waitForTimeout(500);
  expect(await surface(page)).toEqual({ color: RECIPE_COLOR, emissive: resting.emissive });

  await stopPlay(page);
  expect(errors).toEqual([]);
});
