import { expect, test, type Page } from "@playwright/test";
import type { XriftMcpEditorResponse } from "../src/lib/tauri";
import fs from "node:fs";

/**
 * The scenery of 「終わらない夕方の窓辺」: 18 3D sets whose models are Draco
 * shapes wearing the world's own materials, several glTF materials a model,
 * with WebP pictures that tile. Every place that reads a bundled recipe GLB
 * has to decode them: the shelf's cards (which load the file straight from
 * public/), the import that copies it into the project, and the Scene View.
 * The same picture is in several of the files, and a project keeps one copy.
 */

test.use({ deviceScaleFactor: 1 });
test.setTimeout(300_000);

/**
 * [set, where it is placed]. The hut stands behind the blank project's own
 * floor and box, the things of the street in a row in front of them.
 */
const SETS: Array<[string, number[]]> = [
  ["hut", [0, 0, -9]],
  ["armchair", [-9, 0, 7]],
  ["side-table", [-7, 0, 7]],
  ["wood-window", [-4.5, 0, 7]],
  ["street-lamp", [-1.5, 0, 7]],
  ["bus-stop", [1, 0, 7]],
  ["bench", [3.5, 0, 7]],
  ["rail-track", [7.5, 0, 7]],
  ["ruin-large", [-22, 0, -16]],
  ["ruin-small", [20, 0, -14]],
  ["pylon", [-55, 0, -70]],
  ["pylon-broken", [45, 0, -60]],
  ["power-lines", [0, 0, -170]],
  ["far-housing", [-120, 0, -330]],
  ["far-tower", [-55, 0, -330]],
  ["far-chimney", [0, 0, -330]],
  ["far-water-tower", [50, 0, -330]],
  ["far-billboard", [110, 0, -330]],
];

async function call(page: Page, tool: string, args: Record<string, unknown> = {}, fresh = false): Promise<XriftMcpEditorResponse> {
  return page.evaluate(async ({ tool, args, fresh }) => {
    const path = "/src/release-e2e/mock-tauri.ts";
    const { callReleaseE2EMcp: invoke } = await import(/* @vite-ignore */ path);
    const context = fresh ? (await invoke("get_editor_context")).result! : {};
    return invoke(tool, { ...(fresh ? { projectId: context.projectId, sceneId: context.sceneId, expectedRevision: context.revision } : {}), ...args });
  }, { tool, args, fresh });
}

type Capture = { image: { data: string; mimeType: string } };

async function capture(page: Page, position: number[], target: number[]): Promise<Buffer> {
  const moved = await call(page, "set_scene_view_camera", { position, target }, true);
  expect(moved.ok, JSON.stringify(moved.error)).toBe(true);
  const response = await call(page, "capture_scene_view", { showEditorHelpers: false }, true);
  expect(response.ok, JSON.stringify(response.error)).toBe(true);
  return Buffer.from((response.result as unknown as Capture).image.data, "base64");
}

/**
 * How many pixels differ from the picture's top-left pixel (the sky): a view
 * the models do not reach is all sky. And how many of them are clearly coloured.
 */
async function drawnPixels(page: Page, picture: Buffer): Promise<{ drawn: number; colourful: number; pixels: number }> {
  return page.evaluate(async (data) => {
    const image = new Image();
    image.src = `data:image/png;base64,${data}`;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = image.width;
    canvas.height = image.height;
    const context = canvas.getContext("2d")!;
    context.drawImage(image, 0, 0);
    const x = context.getImageData(0, 0, canvas.width, canvas.height).data;
    let drawn = 0;
    let colourful = 0;
    for (let i = 0; i < x.length; i += 4) {
      if (Math.abs(x[i]! - x[0]!) + Math.abs(x[i + 1]! - x[1]!) + Math.abs(x[i + 2]! - x[2]!) > 30) drawn++;
      if (Math.max(x[i]!, x[i + 1]!, x[i + 2]!) - Math.min(x[i]!, x[i + 1]!, x[i + 2]!) > 40) colourful++;
    }
    return { drawn, colourful, pixels: x.length / 4 };
  }, picture.toString("base64"));
}

test("「終わらない夕方の窓辺」の3Dセットは、棚のカードとシーンの両方でモデルが描かれる", async ({ page }, info) => {
  const errors: string[] = [];
  const warnings: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
    if (message.type() === "warning") warnings.push(message.text());
  });
  await page.setViewportSize({ width: 1600, height: 1000 });
  await page.goto("/e2e.html?scenario=ready");
  await expect(page.getByRole("button", { name: /新規プロジェクト/ })).toBeVisible({ timeout: 120_000 });
  expect((await call(page, "create_project", { name: "sunset-window-props-fixture", kind: "world", templateId: "blank" })).ok).toBe(true);
  await expect.poll(async () => (await call(page, "get_editor_context")).result?.saveStatus).toBe("saved");
  // The mocked desktop shell keeps no binary files. Keep what an import writes,
  // so the Scene View reads back the Models it has just imported.
  await page.evaluate(async () => {
    const path = "/src/lib/tauri.ts";
    const { tauri } = await import(/* @vite-ignore */ path);
    const files = new Map<string, string>();
    const commit = tauri.commitVisualAssetImport, readFile = tauri.readProjectFileDataUrl, readImage = tauri.readImageDataUrl;
    tauri.commitVisualAssetImport = async (projectPath: string, id: string, writes: { relativePath: string; dataUrl: string }[], ...rest: unknown[]) => {
      for (const write of writes) files.set(write.relativePath, write.dataUrl);
      return commit(projectPath, id, writes, ...rest);
    };
    tauri.readProjectFileDataUrl = async (projectPath: string, relativePath: string) =>
      files.get(relativePath) ?? readFile(projectPath, relativePath);
    tauri.readImageDataUrl = async (projectPath: string, relativePath: string) =>
      files.get(relativePath) ?? readImage(projectPath, relativePath);
  });

  // The shelf: one group holds the whole scenery, and every card loads its model.
  await page.getByRole("region", { name: "Assets" }).getByRole("button", { name: "アセットストア" }).click();
  await page.getByRole("button", { name: /^3Dセット/ }).click();
  const shelf = page.getByRole("region", { name: "3Dセット一覧" });
  await shelf.getByLabel("3Dセットのカテゴリ").selectOption("終わらない夕方の窓辺");
  await expect(shelf.getByRole("status")).toContainText("24 /");
  await shelf.getByRole("button", { name: "道路の街灯", exact: true }).click();
  const detail = page.getByRole("complementary", { name: "選択した3Dセットの詳細" });
  await expect(detail.getByRole("button", { name: /道路の街灯をシーンへ追加/ })).toBeVisible();
  await page.waitForTimeout(6000);
  fs.writeFileSync(info.outputPath("sunset-window-shelf.png"), await page.screenshot());
  await expect(page.getByText(/読み込めませんでした/)).toHaveCount(0);
  await page.keyboard.press("Escape");

  for (const [key, position] of SETS) {
    const response = await call(page, "apply_scene_recipe", { recipeId: `scene-recipe.sunset-window-${key}`, position }, true);
    expect(response.ok, `${key}: ${JSON.stringify(response.error)}`).toBe(true);
    await expect.poll(async () => (await call(page, "get_editor_context")).result?.saveStatus, { timeout: 60_000 }).toBe("saved");
  }
  const assets = (await call(page, "list_assets", {}, true)).result as unknown as { assets: { id: string; kind: string; name: string }[] };
  // One Model a set; the power lines place the pylon a second and third time, which adds no Model.
  const models = assets.assets.filter((asset) => asset.kind === "model" && asset.id.startsWith("model-sunset-window-"));
  expect(models.map((asset) => asset.id.replace(/^model-sunset-window-|-[0-9a-f]{12}$/g, "")).sort()).toEqual(SETS.map(([key]) => key).sort());
  // Eighteen models wear twelve pictures between them: boards, weathered wood,
  // peeling paint and concrete with their normal maps (concrete in two sizes),
  // the bus stop's sign and its timetable. The same picture arriving with
  // another model adds no Texture.
  const textures = assets.assets.filter((asset) => asset.kind === "texture");
  expect(textures.map((asset) => asset.name).sort(), JSON.stringify(textures.map((asset) => asset.name))).toHaveLength(12);
  for (const name of ["板の木目", "板の木目（凹凸）", "風化した板", "はがれた塗装", "バス停の標識", "バス停の時刻表"]) {
    expect(textures.filter((asset) => asset.name === name), name).toHaveLength(1);
  }
  expect(assets.assets.filter((asset) => asset.kind === "material").length).toBeGreaterThanOrEqual(40);

  // The Models decode their Draco shapes and WebP pictures after they land.
  // Wait until the hut and the street in front of it are drawn before judging any view.
  let near = { drawn: 0, pixels: 1 };
  for (let attempt = 0; attempt < 45 && near.drawn < near.pixels * 0.1; attempt++) {
    await page.waitForTimeout(2000);
    near = await drawnPixels(page, await capture(page, [0, 5, 20], [0, 1.5, -3]));
  }
  await info.attach("console", { body: JSON.stringify({ errors, warnings: [...new Set(warnings)].slice(0, 40) }, null, 2), contentType: "application/json" });

  // [name, camera, target, share of the view the models fill at least].
  const views: Array<[string, number[], number[], number]> = [
    ["sunset-window-near", [0, 5, 20], [0, 1.5, -3], 0.1],
    ["sunset-window-hut", [3.2, 2.0, -2.8], [-0.4, 1.5, -9], 0.2],
    ["sunset-window-street", [-2, 1.7, 12.5], [-1, 1.2, 7], 0.02],
    ["sunset-window-ruins", [0, 6, 14], [0, 5, -15], 0.08],
    ["sunset-window-pylons", [0, 30, 60], [0, 25, -100], 0.01],
    ["sunset-window-far", [0, 30, -150], [0, 15, -330], 0.03],
  ];
  for (const [name, position, target, share] of views) {
    const picture = await capture(page, position, target);
    fs.writeFileSync(info.outputPath(`${name}.png`), picture);
    const { drawn, pixels } = await drawnPixels(page, picture);
    expect(drawn, `${name}: the models should fill part of the view`).toBeGreaterThan(pixels * share);
  }
  // Inside the hut every pixel is the hut, so there is no sky to tell it from.
  // What shows there is its boards, lit by the light the set brings: warm wood,
  // which neither a missing light (black) nor missing pictures and tints
  // (a grey room) would give.
  const inside = await capture(page, [0.9, 1.75, -10.1], [-0.5, 1.5, -7.4]);
  fs.writeFileSync(info.outputPath("sunset-window-hut-inside.png"), inside);
  const room = await drawnPixels(page, inside);
  expect(room.colourful, "the hut's room should be lit warm wood").toBeGreaterThan(room.pixels * 0.3);

  // Play registers the Mesh Colliders of the hut and of the two collapsed
  // buildings (thin reinforcing bars and rubble among their triangles) with
  // the physics engine. None of them may be refused, and the world must mount.
  const played = await call(page, "set_play_mode", { mode: "play" }, true);
  expect(played.ok, JSON.stringify(played.error)).toBe(true);
  await expect(page.locator('section[aria-labelledby="scene-view-heading"] canvas').first()).toBeVisible();
  await page.waitForTimeout(8000);
  const stopped = await call(page, "set_play_mode", { mode: "edit" }, true);
  expect(stopped.ok, JSON.stringify(stopped.error)).toBe(true);
  await info.attach("console-after-play", { body: JSON.stringify({ errors, warnings: [...new Set(warnings)].slice(0, 60) }, null, 2), contentType: "application/json" });
  expect(errors.filter((message) => /draco|gltf|webp|texture|model|collider|rapier|unreachable/i.test(message))).toEqual([]);
});
