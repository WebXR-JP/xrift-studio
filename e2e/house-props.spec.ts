import { expect, test, type Page } from "@playwright/test";
import type { XriftMcpEditorResponse } from "../src/lib/tauri";
import fs from "node:fs";

/**
 * The house of 「私の住みたい家」: 32 3D sets whose models are Draco shapes with
 * WebP pictures. Every place that reads a bundled recipe GLB has to decode
 * them: the shelf's cards (which load the file straight from public/), the
 * import that copies it into the project, and the Scene View.
 */

test.use({ deviceScaleFactor: 1 });
test.setTimeout(300_000);

const HOUSE = [
  "hut", "front-door", "stained-glass-rainbow", "stained-glass-apple",
  "bookshelf", "bed", "nightstand", "desk", "desk-chair", "desk-wall-shelf", "kitchen-counter", "kitchen-wall-shelf",
  "rug", "hat-rail", "wall-clock", "calendar", "pendant-lamp", "desk-lamp",
  "cassette-stove", "frying-pan", "toaster", "bread", "toast", "breakfast", "egg-basket", "mug", "apple-basket",
  "laptop", "smartphone", "power-station", "notebook", "pen-cup",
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

test("「私の住みたい家」の3Dセットは、棚のカードとシーンの両方でモデルが描かれる", async ({ page }, info) => {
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
  expect((await call(page, "create_project", { name: "house-props-fixture", kind: "world", templateId: "blank" })).ok).toBe(true);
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

  // The shelf: one group holds the whole house, and every card loads its model.
  await page.getByRole("region", { name: "Assets" }).getByRole("button", { name: "アセットストア" }).click();
  await page.getByRole("button", { name: /^3Dセット/ }).click();
  const shelf = page.getByRole("region", { name: "3Dセット一覧" });
  await shelf.getByLabel("3Dセットのカテゴリ").selectOption("私の住みたい家");
  await expect(shelf.getByRole("status")).toContainText("32 /");
  await shelf.getByRole("button", { name: "カセットコンロ", exact: true }).click();
  const detail = page.getByRole("complementary", { name: "選択した3Dセットの詳細" });
  await expect(detail.getByRole("button", { name: /カセットコンロをシーンへ追加/ })).toBeVisible();
  await page.waitForTimeout(6000);
  fs.writeFileSync(info.outputPath("house-shelf.png"), await page.screenshot());
  await expect(page.getByText(/読み込めませんでした/)).toHaveCount(0);
  await page.keyboard.press("Escape");

  // Every set lands with its one Model: the hut at the origin, the rest in rows in front of it.
  const placed: string[] = [];
  for (const [index, key] of HOUSE.entries()) {
    const position = key === "hut" ? [0, 0, 0] : [-5.5 + ((index - 1) % 6) * 2.2, 0, 5 + Math.floor((index - 1) / 6) * 2.4];
    const response = await call(page, "apply_scene_recipe", { recipeId: `scene-recipe.house-${key}`, position }, true);
    expect(response.ok, `${key}: ${JSON.stringify(response.error)}`).toBe(true);
    placed.push(key);
    await expect.poll(async () => (await call(page, "get_editor_context")).result?.saveStatus, { timeout: 60_000 }).toBe("saved");
  }
  const assets = (await call(page, "list_assets", {}, true)).result as unknown as { assets: { id: string; kind: string }[] };
  const models = assets.assets.filter((asset) => asset.kind === "model" && asset.id.startsWith("model-house-"));
  expect(models.map((asset) => asset.id.replace(/^model-house-|-[0-9a-f]{12}$/g, "")).sort()).toEqual([...placed].sort());

  // 32 Models decode their Draco shapes and WebP pictures after they land.
  // Wait until the whole street of them is drawn before judging any view.
  let wide = { drawn: 0, pixels: 1 };
  for (let attempt = 0; attempt < 45 && wide.drawn < wide.pixels * 0.02; attempt++) {
    await page.waitForTimeout(2000);
    wide = await drawnPixels(page, await capture(page, [0, 7, 26], [0, 0.6, 9]));
  }
  await info.attach("console", { body: JSON.stringify({ errors, warnings: [...new Set(warnings)].slice(0, 40) }, null, 2), contentType: "application/json" });

  // [name, camera, target, share of the view the models fill at least]. The
  // last rows hold the small things (food, a phone), so they are only checked
  // for being drawn at all.
  const views: Array<[string, number[], number[], number]> = [
    ["house-wide", [0, 7, 26], [0, 0.6, 9], 0.02],
    ["house-hut", [3.5, 2.2, 6.5], [-0.6, 1.3, 0], 0.02],
    ["house-row-1", [0, 2.2, 1.5], [0, 0.4, 5], 0.02],
    ["house-row-2", [0, 2.0, 3.8], [0, 0.4, 7.4], 0.02],
    ["house-row-3", [0, 1.8, 6.2], [0, 0.3, 9.8], 0.02],
    ["house-row-4", [0, 1.3, 9.8], [0, 0.15, 12.2], 0.005],
    ["house-row-5", [0, 1.3, 12.2], [0, 0.15, 14.6], 0.005],
    // The last row holds only the pen cup, at the row's left end: a small dark
    // thing in a dark Scene, so only being drawn at all is checked.
    ["house-row-6", [-5.5, 0.6, 16.2], [-5.5, 0.08, 17], 0.001],
  ];
  for (const [name, position, target, share] of views) {
    const picture = await capture(page, position, target);
    fs.writeFileSync(info.outputPath(`${name}.png`), picture);
    const { drawn, colourful, pixels } = await drawnPixels(page, picture);
    expect(drawn, `${name}: the models should fill part of the view`).toBeGreaterThan(pixels * share);
    // The pictures reach the Scene View: the hut's stained glass, moss and
    // wood are colour, which the bare factors (a white metal) never are.
    if (name === "house-hut") expect(colourful, `${name}: the models should wear their pictures`).toBeGreaterThan(pixels * 0.01);
  }
  expect(errors.filter((message) => /draco|gltf|webp|texture|model/i.test(message))).toEqual([]);
});
