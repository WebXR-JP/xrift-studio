import { expect, test, type Page } from "@playwright/test";
import type { XriftMcpEditorResponse } from "../src/lib/tauri";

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

async function selectedEntityId(page: Page): Promise<string | null> {
  const context = (await call(page, "get_editor_context")).result!;
  return (context.selectedEntity as { id: string } | null)?.id ?? null;
}

async function scriptLogLines(page: Page): Promise<string[]> {
  const context = (await call(page, "get_editor_context")).result!;
  const runtime = context.scriptRuntime as { logs: Array<{ values: string[] }> };
  return runtime.logs.map((entry) => entry.values.join(" "));
}

/** Gives a press that should change nothing the time to change something. */
async function settle(page: Page) {
  await page.waitForTimeout(500);
}

// A button made the way an author makes one: a Script wrapping a mesh in the
// official Interactable. Each press leaves a line in the Script Console.
const BUTTON_SCRIPT = `import { defineScript } from "xrift:script";
import { Interactable } from "@xrift/world-components";

export default defineScript({ name: "Play click probe", start(ctx) { ctx.log("PLAY_START"); } });

export function Render({ ctx }) {
  return (
    <Interactable id={"play-click-probe-" + ctx.entity.id} interactionText="押す" onInteract={() => ctx.log("BUTTON_PRESSED")}>
      <mesh>
        <boxGeometry args={[0.6, 0.6, 0.2]} />
        <meshStandardMaterial color="#f97316" />
      </mesh>
    </Interactable>
  );
}
`;

test("World PlayでボタンをクリックしてもEntityの選択は変わらず、Hierarchyでは選択できる", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/e2e.html?scenario=ready");
  await expect(page.getByRole("button", { name: /新規プロジェクト/ })).toBeVisible();
  expect(
    (await call(page, "create_project", { name: "play-click-world", kind: "world", templateId: "blank" })).ok,
  ).toBe(true);

  // The blank world's SpawnPoint stands at (0, 0.05, 3) facing -Z, so a button
  // at eye height 1.5 m ahead sits under the crosshair as the player spawns.
  const buttonId = (await write(page, "create_empty_entity", { name: "押しボタン" })).entityId as string;
  await write(page, "update_transform", { entityId: buttonId, position: [0, 1.45, 1.5] });
  const script = await write(page, "create_script_asset", {
    name: "Play Click Probe",
    source: BUTTON_SCRIPT,
    language: "tsx",
  });
  expect(script.compileErrors).toEqual([]);
  await write(page, "add_component", {
    entityId: buttonId,
    definitionId: "scripting.script",
    scriptAssetId: script.scriptAssetId,
  });

  const hierarchy = page.getByRole("tree", { name: "シーンのEntity階層" });
  await hierarchy.getByRole("button", { name: /^SpawnPoint、/ }).click();
  await expect.poll(() => selectedEntityId(page)).toBe("starter-spawn");

  await write(page, "set_play_mode", { mode: "play" });
  await expect.poll(() => scriptLogLines(page)).toContainEqual(expect.stringContaining("PLAY_START"));
  const playWindow = page.getByLabel(/^World Play Mode/).locator("canvas");
  const bounds = (await playWindow.boundingBox())!;
  const centre = { x: bounds.width / 2, y: bounds.height / 2 };
  // The player appears once the Scene has loaded, so press until the button
  // answers. Every press before that must leave the selection alone as well.
  await expect
    .poll(
      async () => {
        await playWindow.click({ position: centre });
        return (await scriptLogLines(page)).filter((line) => line.includes("BUTTON_PRESSED")).length;
      },
      { intervals: [1_000] },
    )
    .toBeGreaterThan(0);
  await settle(page);

  expect(await selectedEntityId(page)).toBe("starter-spawn");
  const selectedRows = hierarchy.getByRole("treeitem", { selected: true });
  await expect(selectedRows).toHaveCount(1);
  await expect(selectedRows).toContainText("SpawnPoint");

  // The Hierarchy is where Play selects. The mouse is released first, as a
  // player does with Escape, so the click reaches the panel.
  await page.evaluate(() => document.exitPointerLock());
  await expect.poll(() => page.evaluate(() => document.pointerLockElement === null)).toBe(true);
  await hierarchy.getByRole("button", { name: /^押しボタン、/ }).click();
  await expect.poll(() => selectedEntityId(page)).toBe(buttonId);

  await write(page, "set_play_mode", { mode: "edit" });
  expect(errors).toEqual([]);
});

test("Item PlayでクリックしてもEntityの選択は変わらない", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/e2e.html?scenario=ready");
  await expect(page.getByRole("button", { name: /新規プロジェクト/ })).toBeVisible();
  expect(
    (await call(page, "create_project", { name: "play-click-item", kind: "item", templateId: "basic-item" })).ok,
  ).toBe(true);

  // A panel large enough to fill the middle of the view in Edit and in Play.
  const panelId = (await write(page, "create_primitive", { shape: "box", position: [0, 0.5, 1.2] }))
    .entityId as string;
  await write(page, "update_transform", { entityId: panelId, scale: [1.2, 1.2, 0.2] });
  await write(page, "set_scene_view_camera", { position: [0, 0.5, 3.5], target: [0, 0.5, 1.2] });

  const hierarchy = page.getByRole("tree", { name: "シーンのEntity階層" });
  const selectGrab = async () => {
    await hierarchy.getByRole("button", { name: /^Grab、/ }).click();
    await expect.poll(() => selectedEntityId(page)).toBe("entity-item-grab");
  };

  // In Edit, a click in the middle of the view selects the panel, so the same
  // click in Play lands on it too.
  await selectGrab();
  const sceneView = page.getByLabel("編集可能な3Dシーン", { exact: true }).locator("canvas");
  const editBounds = (await sceneView.boundingBox())!;
  await sceneView.click({ position: { x: editBounds.width / 2, y: editBounds.height / 2 } });
  await expect.poll(() => selectedEntityId(page)).toBe(panelId);

  await selectGrab();
  await write(page, "set_play_mode", { mode: "play" });
  const playWindow = page.getByLabel(/^Item Play Mode/).locator("canvas");
  const playBounds = (await playWindow.boundingBox())!;
  await playWindow.click({ position: { x: playBounds.width / 2, y: playBounds.height / 2 } });
  await settle(page);
  expect(await selectedEntityId(page)).toBe("entity-item-grab");

  await write(page, "set_play_mode", { mode: "edit" });
  expect(errors).toEqual([]);
});
