import { expect, test, type Page } from "@playwright/test";
import type { XriftMcpEditorResponse } from "../src/lib/tauri";

/*
 * Play runs the official player in both kinds of project: a World from its
 * SpawnPoint, an Item on the sample field the editor lays around it. These
 * drive that player the way an author does - keys, a click, G - and read where
 * things ended up from a Script in the Scene, because the player and the field
 * belong to Play and are in no document.
 */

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

// Reports the player's feet and the Item's own position to the Script Console,
// one line each time either moves half a metre. Coarse on purpose: the console
// keeps a limited number of lines, and a walk must not push the Item's last
// position out of it.
const PROBE_SCRIPT = `import { defineScript } from "xrift:script";
import { Vector3 } from "three";

// Play's camera is the player's eyes, which the official player carries
// 1.44 m above its feet.
const EYE_HEIGHT = 1.44;
const line = (x, y, z) => [x, y, z].map((value) => (Math.round(value * 2) / 2).toFixed(1)).join(" ");

export default defineScript({
  name: "Item play probe",
  start(ctx) {
    const scratch = new Vector3();
    let player = "";
    let item = "";
    return {
      update() {
        const eyes = ctx.camera.position;
        const nextPlayer = line(eyes.x, eyes.y - EYE_HEIGHT, eyes.z);
        if (nextPlayer !== player) {
          player = nextPlayer;
          ctx.log("PLAYER " + player);
        }
        ctx.object3d.getWorldPosition(scratch);
        const nextItem = line(scratch.x, scratch.y, scratch.z);
        if (nextItem !== item) {
          item = nextItem;
          ctx.log("ITEM " + item);
        }
      },
    };
  },
});
`;

type Position = { x: number; y: number; z: number };

/** The last position the probe reported for the player or the Item. */
async function reported(page: Page, subject: "PLAYER" | "ITEM"): Promise<Position | null> {
  const context = (await call(page, "get_editor_context")).result!;
  const runtime = context.scriptRuntime as { logs: Array<{ values: string[] }> };
  // The console keeps each logged value as it would be written in source, so
  // the line arrives inside quotes.
  const pattern = new RegExp(`${subject} (-?[\\d.]+) (-?[\\d.]+) (-?[\\d.]+)`);
  const last = runtime.logs
    .map((entry) => pattern.exec(entry.values.join(" ")))
    .filter((match) => match !== null)
    .at(-1);
  if (!last) return null;
  return { x: Number(last[1]), y: Number(last[2]), z: Number(last[3]) };
}

async function openProject(page: Page, name: string, kind: "world" | "item") {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/e2e.html?scenario=ready");
  await expect(page.getByRole("button", { name: /新規プロジェクト/ })).toBeVisible();
  const templateId = kind === "item" ? "basic-item" : "blank";
  expect((await call(page, "create_project", { name, kind, templateId })).ok).toBe(true);
}

/** Puts the probe on an Entity, whose position it then reports as the Item's. */
async function addProbe(page: Page, entityId: string) {
  const script = await write(page, "create_script_asset", {
    name: "Play Probe",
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

/** The starter Item: a one-metre cube at the origin, under a Grabbable. */
async function openStarterItem(page: Page, name: string) {
  await openProject(page, name, "item");
  // On the cube, under the Grabbable, so it moves when the Item is carried.
  await addProbe(page, "entity-item-object");
}

/** Starts an Item's Play and waits for the player to stand where the field puts it. */
async function startItemPlay(page: Page) {
  await write(page, "set_play_mode", { mode: "play" });
  // The cube is one metre across, so the player starts 2.5 m in front of it,
  // on the floor.
  await expect.poll(() => reported(page, "PLAYER")).toEqual({ x: 0, y: 0, z: 2.5 });
  await expect.poll(() => reported(page, "ITEM")).toEqual({ x: 0, y: 0, z: 0 });
  return page.getByLabel(/^Item Play Mode/).locator("canvas");
}

/** Holds a movement key until the probe reports what the test is waiting for. */
async function holdKeyUntil(page: Page, code: string, reached: () => Promise<boolean>) {
  await page.keyboard.down(code);
  try {
    await expect.poll(reached, { intervals: [100] }).toBe(true);
  } finally {
    await page.keyboard.up(code);
  }
}

test("Item Playではサンプルフィールドに立ち、アイテムを押すとテレポートできる", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await openStarterItem(page, "item-play-teleport");

  // 「押したらテレポートする」on the cube itself, sending the presser to a
  // spot on the field well away from where Play starts.
  const recipe = await write(page, "apply_interactivity_recipe", {
    recipeId: "interact-teleport",
    entityId: "entity-item-object",
  });
  expect(recipe.readyToRun).toBe(true);
  const graph = (recipe.extension as { graphs: Array<{ nodes: Array<{ configuration?: { property?: { value: string[] } } }> }> })
    .graphs[0]!;
  const teleportNode = graph.nodes.findIndex((node) => node.configuration?.property?.value[0] === "teleport");
  expect(teleportNode).toBeGreaterThanOrEqual(0);
  await write(page, "set_interactivity_value", {
    assetId: recipe.assetId,
    nodeIndex: teleportNode,
    socket: "value",
    signature: "float3",
    value: [6, 0, 4],
  });

  const playWindow = await startItemPlay(page);

  // What Play says while an Item runs: how to move, and that the floor under
  // the Item is the editor's.
  const view = page.getByLabel(/^Item Play Mode/);
  await expect(view.getByText("操作方法")).toBeVisible();
  await expect(view.getByText("サンプルフィールドはアップロードされません")).toBeVisible();

  // Play starts with the crosshair on the Item, so a press in the middle of
  // the view presses it.
  const bounds = (await playWindow.boundingBox())!;
  const centre = { x: bounds.width / 2, y: bounds.height / 2 };
  await expect
    .poll(
      async () => {
        await playWindow.click({ position: centre });
        return reported(page, "PLAYER");
      },
      { intervals: [1_000] },
    )
    .toEqual({ x: 6, y: 0, z: 4 });

  // The field is a floor to walk on there too: forward is -Z, and the player
  // stays at floor height rather than falling through.
  await holdKeyUntil(page, "KeyW", async () => ((await reported(page, "PLAYER"))?.z ?? 4) <= 3);
  const walked = (await reported(page, "PLAYER"))!;
  expect(walked.x).toBe(6);
  expect(walked.y).toBe(0);

  await page.evaluate(() => document.exitPointerLock());
  await write(page, "set_play_mode", { mode: "edit" });
  await expect(page.getByText("サンプルフィールドはアップロードされません")).toHaveCount(0);
  expect(errors).toEqual([]);
});

/**
 * Picks up what the crosshair is on, walks it to the right, and puts it down.
 *
 * The same steps in a World and in an Item, because the same player does them.
 */
async function grabCarryAndPutDown(page: Page, view: RegExp) {
  const playWindow = page.getByLabel(view).locator("canvas");
  const held = (await reported(page, "ITEM"))!;

  // Grabbing aims with the captured mouse, as it does in a published world.
  const bounds = (await playWindow.boundingBox())!;
  await playWindow.click({ position: { x: bounds.width / 2, y: bounds.height / 2 } });
  await expect.poll(() => page.evaluate(() => document.pointerLockElement !== null)).toBe(true);
  await expect(page.getByLabel(view).getByText(/^マウス固定中/)).toBeVisible();

  // The official player looks for something to grab once every few frames, so
  // give it a dozen before pressing G.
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
  await page.keyboard.press("g");

  // What is held stays in front of the eyes, so it follows a walk to the right
  // and keeps its height.
  await holdKeyUntil(page, "KeyD", async () => ((await reported(page, "ITEM"))?.x ?? 0) >= held.x + 1.5);
  // Let the last step settle before reading where both ended up.
  await page.waitForTimeout(500);
  const carried = (await reported(page, "ITEM"))!;
  const carrier = (await reported(page, "PLAYER"))!;
  expect(Math.abs(carried.x - carrier.x)).toBeLessThanOrEqual(0.5);
  expect(carried.y).toBe(held.y);

  // Put down, it stays where it was left while the player walks away.
  await page.keyboard.press("g");
  await holdKeyUntil(page, "KeyA", async () => ((await reported(page, "PLAYER"))?.x ?? carrier.x) <= carrier.x - 1.5);
  expect(await reported(page, "ITEM")).toEqual(carried);

  await page.evaluate(() => document.exitPointerLock());
}

test("Item PlayではGキーでアイテムを掴んで運び、置ける", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await openStarterItem(page, "item-play-grab");
  await startItemPlay(page);

  await grabCarryAndPutDown(page, /^Item Play Mode/);

  await write(page, "set_play_mode", { mode: "edit" });
  expect(errors).toEqual([]);
});

test("Item PlayではSeatに座り、Spaceで立ち上がれる", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await openStarterItem(page, "item-play-seat");

  // The Seat the Component store adds, on the cube itself.
  const seatSource = await page.evaluate(async () => {
    const url = "/src/lib/visual-editor/scripting/script-templates.ts";
    const { createScriptTemplateSource } = (await import(/* @vite-ignore */ url)) as typeof import("../src/lib/visual-editor/scripting/script-templates");
    return createScriptTemplateSource("seat", "Seat");
  });
  const seat = await write(page, "create_script_asset", {
    name: "Seat",
    source: seatSource,
    language: "tsx",
  });
  expect(seat.compileErrors).toEqual([]);
  await write(page, "add_component", {
    entityId: "entity-item-object",
    definitionId: "scripting.script",
    scriptAssetId: seat.scriptAssetId,
  });

  const playWindow = await startItemPlay(page);

  // Play starts with the crosshair on the cube, so a press in the middle of
  // the view sits down: the player leaves the spot 2.5 m in front of it.
  const bounds = (await playWindow.boundingBox())!;
  const centre = { x: bounds.width / 2, y: bounds.height / 2 };
  await expect
    .poll(
      async () => {
        await playWindow.click({ position: centre });
        return (await reported(page, "PLAYER"))?.z ?? 2.5;
      },
      { intervals: [1_000] },
    )
    .toBeLessThanOrEqual(0.5);
  const seated = (await reported(page, "PLAYER"))!;
  expect(seated.x).toBe(0);

  // Seated, the movement keys no longer walk the player away.
  await page.keyboard.down("KeyW");
  await page.waitForTimeout(500);
  await page.keyboard.up("KeyW");
  expect(await reported(page, "PLAYER")).toEqual(seated);

  // Space stands up, in front of the seat and back on the field's floor. The
  // key is held because the official player reads it once a frame.
  await holdKeyUntil(page, "Space", async () => ((await reported(page, "PLAYER"))?.z ?? seated.z) < seated.z);
  await expect.poll(async () => (await reported(page, "PLAYER"))?.y).toBe(0);

  await page.evaluate(() => document.exitPointerLock());
  await write(page, "set_play_mode", { mode: "edit" });
  expect(errors).toEqual([]);
});

test("World PlayでもGキーでGrabbableを掴んで運び、置ける", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await openProject(page, "world-play-grab", "world");

  // The blank world's SpawnPoint stands at (0, 0.05, 3) facing -Z, so a small
  // box at eye height 1.5 m ahead sits under the crosshair as the player spawns.
  const boxId = (await write(page, "create_primitive", { shape: "box", position: [0, 1.45, 1.5] }))
    .entityId as string;
  await write(page, "update_transform", { entityId: boxId, scale: [0.4, 0.4, 0.4] });
  await write(page, "add_component", { entityId: boxId, definitionId: "xrift.grabbable" });
  // A Grabbable carries what is inside it, so the probe rides on a child.
  const probeId = (await write(page, "create_empty_entity", { name: "Probe", parentEntityId: boxId }))
    .entityId as string;
  await addProbe(page, probeId);

  await write(page, "set_play_mode", { mode: "play" });
  await expect.poll(() => reported(page, "PLAYER")).toEqual({ x: 0, y: 0, z: 3 });
  await expect.poll(() => reported(page, "ITEM")).toEqual({ x: 0, y: 1.5, z: 1.5 });
  // The same controls and the same note about the copy, without the line
  // about the sample field: a World plays on its own ground.
  const view = page.getByLabel(/^World Play Mode/);
  await expect(view.getByText("操作方法")).toBeVisible();
  await expect(view.getByText("サンプルフィールドはアップロードされません")).toHaveCount(0);

  await grabCarryAndPutDown(page, /^World Play Mode/);

  await write(page, "set_play_mode", { mode: "edit" });
  expect(errors).toEqual([]);
});

test.describe("スマホ表示のPlay", () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });

  /** Holds an on-screen movement button until the probe reports what the test waits for. */
  async function holdButtonUntil(page: Page, label: string, reached: () => Promise<boolean>) {
    const box = (await page.getByRole("button", { name: label, exact: true }).boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    try {
      await expect.poll(reached, { intervals: [100] }).toBe(true);
    } finally {
      await page.mouse.up();
    }
  }

  test("Item Playでは「掴む」ボタンでアイテムを掴んで運び、「離す」で置ける", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto("/e2e.html?scenario=ready");
    await expect(page.getByRole("button", { name: /新規プロジェクト/ })).toBeVisible();
    expect(
      (await call(page, "create_project", { name: "item-play-touch-grab", kind: "item", templateId: "basic-item" })).ok,
    ).toBe(true);
    await addProbe(page, "entity-item-object");
    // Play starts once. Its Scripts must already be running, which a phone
    // layout used to miss when the edit preview recompiled behind it.
    await startItemPlay(page);

    // Grabbing and interacting are separate buttons, stacked above jump. With
    // no mouse to capture, the crosshair still finds the Item it starts on.
    const actions = page.getByRole("group", { name: "アクション", exact: true });
    const grab = actions.getByRole("button", { name: "掴む", exact: true });
    await expect(actions.getByRole("button")).toHaveText(["掴む", "インタラクト", "ジャンプ"]);
    await expect(grab).toBeEnabled();
    const held = (await reported(page, "ITEM"))!;

    await grab.tap();
    await expect(actions.getByRole("button")).toHaveText(["離す", "使う", "ジャンプ"]);
    expect(await page.evaluate(() => document.pointerLockElement)).toBeNull();

    // What is held stays in front of the eyes while the player walks right.
    await holdButtonUntil(page, "右へ移動", async () => ((await reported(page, "ITEM"))?.x ?? 0) >= held.x + 1.5);
    await page.waitForTimeout(500);
    const carried = (await reported(page, "ITEM"))!;
    const carrier = (await reported(page, "PLAYER"))!;
    expect(Math.abs(carried.x - carrier.x)).toBeLessThanOrEqual(0.5);
    expect(carried.y).toBe(held.y);

    // Put down, it stays where it was left while the player walks away.
    await actions.getByRole("button", { name: "離す", exact: true }).tap();
    await expect(actions.getByRole("button")).toHaveText(["掴む", "インタラクト", "ジャンプ"]);
    await holdButtonUntil(page, "左へ移動", async () => ((await reported(page, "PLAYER"))?.x ?? carrier.x) <= carrier.x - 1.5);
    expect(await reported(page, "ITEM")).toEqual(carried);

    await write(page, "set_play_mode", { mode: "edit" });
    expect(errors).toEqual([]);
  });
});
