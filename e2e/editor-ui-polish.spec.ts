import { expect, test, type Page } from "@playwright/test";

async function openVisualProject(page: Page, kind: "world" | "item", name: string) {
  await page.goto("/e2e.html?scenario=ready");
  await page.getByRole("button", { name: /新規プロジェクト/ }).click();
  await page.getByRole("button", { name: kind === "world" ? /ワールドをビジュアルで作る/ : /アイテムをビジュアルで作る/ }).click();
  if (kind === "world") await page.getByRole("radio", { name: /空のワールド|Blank/ }).click();
  await page.getByLabel("プロジェクト名").fill(name);
  await page.getByRole("button", { name: "作成して開く" }).click();
  await expect(page.getByRole("tree", { name: "シーンのEntity階層" })).toBeVisible();
}

async function openCreateMenu(page: Page) {
  const fileMenu = page.locator(".editor-header-actions > summary");
  if (await fileMenu.isVisible()) await fileMenu.click();
  await page.getByRole("banner").getByRole("button", { name: "素材を追加", exact: true }).click();
  const menu = page.getByRole("menu", { name: "素材を追加", exact: true });
  await menu.getByRole("button", { name: "Entityを作成", exact: true }).click();
  return menu;
}

test("The project library opens MCP from shared app settings and returns to the same library", async ({ page }) => {
  await page.goto("/e2e.html?scenario=ready");
  const openSettings = page.getByRole("button", { name: "設定", exact: true });
  await openSettings.click();
  const settings = page.getByRole("dialog", { name: "XRift Studio", exact: true });
  await settings.getByRole("button", { name: "MCP接続を開く", exact: true }).click();
  await expect(settings).toBeHidden();
  const mcp = page.getByRole("dialog", { name: "MCP接続", exact: true });
  await expect(mcp).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(mcp).toBeHidden();
  await expect(page.getByRole("heading", { name: "プロジェクト", exact: true })).toBeVisible();
  await expect(openSettings).toBeFocused();
});

for (const width of [1280, 1600]) {
  test(`Header actions align and the utility gear opens Scene settings (${width}px)`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: 900 });
    await openVisualProject(page, "world", `ui-dock-${width}`);
    const header = page.getByRole("banner");
    const buttons = ["元に戻す", "やり直す", "素材を追加"].map(name => header.getByRole("button", { name, exact: true }));
    const bounds = await Promise.all(buttons.map(button => button.boundingBox()));
    for (const box of bounds) {
      expect(box).not.toBeNull();
      expect(box!.height).toBe(32);
      expect(box!.y).toBe(bounds[0]!.y);
    }
    expect(bounds[0]!.width).toBe(32);
    expect(bounds[1]!.width).toBe(32);
    const hierarchy = page.getByRole("complementary", { name: "Hierarchy" });
    await expect(hierarchy.getByRole("button", { name: /^(操作|追加)$/ })).toHaveCount(0);

    const dock = page.getByRole("contentinfo", { name: "エディターのステータスバー" });
    await expect(dock.getByRole("navigation", { name: "エディターのヘルプと設定" })).toBeVisible();
    await expect(dock.getByRole("status")).toBeVisible();
    const workspace = await page.locator(".editor-workspace").boundingBox();
    const footer = await dock.boundingBox();
    expect(workspace).not.toBeNull();
    expect(footer).not.toBeNull();
    expect(workspace!.y + workspace!.height).toBeLessThanOrEqual(footer!.y + 1);
    expect(footer!.y + footer!.height).toBeLessThanOrEqual(900);

    await expect(dock.getByRole("button", { name: "MCP接続", exact: true })).toHaveCount(0);
    const ai = dock.getByRole("button", { name: "ChatGPTを開く", exact: true });
    await expect(ai).toHaveText("");
    await expect(dock.getByRole("button", { name: "設定", exact: true })).toHaveCount(0);
    const rail = dock.getByRole("navigation", { name: "エディターのヘルプと設定" });
    await expect(rail.getByRole("button")).toHaveCount(3);
    await expect(rail.getByRole("button", { name: "ライトベイクを開く", exact: true })).toHaveAttribute("aria-pressed", "false");
    const tree = page.getByRole("tree", { name: "シーンのEntity階層" });
    await tree.getByText("Plane", { exact: true }).click();
    const sceneSettings = dock.getByRole("button", { name: "シーン設定を開く", exact: true });
    await expect(sceneSettings.locator("svg.lucide-settings")).toBeVisible();
    await expect(sceneSettings).toHaveAttribute("aria-pressed", "false");
    await sceneSettings.click();
    await expect(dock.getByRole("button", { name: "シーン設定を閉じる", exact: true })).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByRole("spinbutton", { name: "視野角", exact: true })).toBeVisible();
    await expect(page.getByRole("dialog", { name: "XRift Studio", exact: true })).toHaveCount(0);
    await expect(tree.getByRole("treeitem", { selected: true })).toContainText("Plane");
    await page.screenshot({ path: testInfo.outputPath("scene-settings-gear.png") });
    await dock.getByRole("button", { name: "シーン設定を閉じる", exact: true }).click();
    await expect(sceneSettings).toHaveAttribute("aria-pressed", "false");
    await expect(page.getByRole("spinbutton", { name: "位置 X", exact: true })).toBeVisible();
    await expect(tree.getByRole("treeitem", { selected: true })).toContainText("Plane");
    await expect(page.locator('section[aria-labelledby="scene-view-heading"] canvas').first()).toBeVisible();
  });
}

test("New item keeps its grab origin when the child mesh is edited", async ({ page }) => {
  await openVisualProject(page, "item", "item-origin");
  const tree = page.getByRole("tree", { name: "シーンのEntity階層" });
  await expect(tree.getByRole("treeitem")).toHaveCount(2);
  await expect(tree.getByRole("treeitem", { selected: true })).toContainText("アイテム");
  const castShadow = page.getByRole("checkbox", { name: "影を落とす", exact: true });
  const receiveShadow = page.getByRole("checkbox", { name: "影を受ける", exact: true });
  await expect(castShadow).not.toBeChecked();
  await expect(receiveShadow).not.toBeChecked();
  await receiveShadow.check();
  await expect(castShadow).not.toBeChecked();
  await expect(receiveShadow).toBeChecked();
  for (const axis of ["X", "Y", "Z"]) {
    await expect(page.getByRole("spinbutton", { name: `位置 ${axis}`, exact: true })).toHaveValue("0");
  }
  const x = page.getByRole("spinbutton", { name: "位置 X", exact: true });
  await x.fill("0.25");
  await x.blur();
  await tree.getByText("Grab", { exact: true }).click();
  await expect(x).toHaveValue("0");
  await tree.getByRole("button", { name: "Grabを折りたたむ" }).click();
  await expect(tree.getByRole("treeitem")).toHaveCount(1);
  await tree.getByRole("button", { name: "Grabを展開" }).click();
  await tree.getByText("アイテム", { exact: true }).click();
  await expect(x).toHaveValue("0.25");
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await page.getByRole("button", { name: "Stop", exact: true }).click();
  await expect(tree.getByRole("treeitem")).toHaveCount(2);
});

test("Creation remains discoverable without a Hierarchy header action", async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 1000 });
  await openVisualProject(page, "world", "create-from-header");
  const tree = page.getByRole("tree", { name: "シーンのEntity階層" });
  const before = await tree.getByRole("treeitem").count();
  const menu = await openCreateMenu(page);
  await menu.getByRole("button", { name: /^Entity [0-9]+$/ }).click();
  await menu.getByRole("menuitem", { name: /空のEntity/ }).click();
  await expect(menu).toHaveCount(0);
  await expect(tree.getByRole("treeitem")).toHaveCount(before + 1);
  await expect(tree.getByRole("treeitem", { selected: true })).toContainText("Empty Entity");
  await page.getByRole("banner").getByRole("button", { name: "元に戻す", exact: true }).click();
  await expect(tree.getByRole("treeitem")).toHaveCount(before);
  await page.getByRole("banner").getByRole("button", { name: "やり直す", exact: true }).click();
  await expect(tree.getByRole("treeitem")).toHaveCount(before + 1);
});

test("Scale starts independent, including negative scale; linking remains opt-in", async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 1000 });
  await openVisualProject(page, "world", "independent-scale");
  await page.getByRole("tree", { name: "シーンのEntity階層" }).getByText("Plane", { exact: true }).click();
  const fields = ["X", "Y", "Z"].map(axis => page.getByRole("spinbutton", { name: `大きさ ${axis}`, exact: true }));
  const before = await Promise.all(fields.map(field => field.inputValue()));
  const link = page.getByRole("button", { name: "Scale比率を固定", exact: true });
  await expect(link).toHaveAttribute("aria-pressed", "false");
  await fields[0].fill("-2");
  await fields[0].blur();
  await expect(fields[0]).toHaveValue("-2");
  await expect(fields[1]).toHaveValue(before[1]);
  await expect(fields[2]).toHaveValue(before[2]);
  await link.click();
  await expect(page.getByRole("button", { name: "Scale比率の固定を解除", exact: true })).toHaveAttribute("aria-pressed", "true");
  await fields[0].fill("-4");
  await fields[0].blur();
  await expect(fields[1]).toHaveValue(String(Number(before[1]) * 2));
  await expect(fields[2]).toHaveValue(String(Number(before[2]) * 2));
});

for (const kind of ["world", "item"] as const) {
  test(`${kind}: Fog and global wind start with project-specific defaults`, async ({ page }, testInfo) => {
    await openVisualProject(page, kind, `environment-${kind}`);
    await page.getByRole("button", { name: "シーン設定を開く", exact: true }).click();
    // A published Item leaves the world-wide settings behind, so its panel says
    // which ones are only for checking; a world's are the published ones.
    const settings = page.getByRole("complementary", { name: "Inspector", exact: true });
    await expect(settings.getByText("ワールドに置いたときは、そのワールドの設定が使われます。", { exact: false }))
      .toHaveCount(kind === "item" ? 1 : 0);
    await expect(settings.getByText("公開後も同じ設定を使います。", { exact: false }))
      .toHaveCount(kind === "world" ? 2 : 0);
    if (kind === "item") {
      await settings.getByText("ワールドに置いたときは", { exact: false }).scrollIntoViewIfNeeded();
      await page.screenshot({ path: testInfo.outputPath("item-scene-settings-note.png") });
    }
    for (const name of ["Fogを有効にする", "風を有効にする"]) {
      const toggle = page.getByRole("checkbox", { name, exact: true });
      await expect(toggle).toBeVisible();
      await expect(toggle).toBeChecked({ checked: kind === "world" });
      await toggle.setChecked(kind === "item");
      await expect(toggle).toBeChecked({ checked: kind === "item" });
    }
  });

  test(`${kind}: project display default and user choice survive ordinary edits`, async ({ page }) => {
    const frameErrors: string[] = [];
    page.on("pageerror", error => frameErrors.push(error.message));
    await page.setViewportSize({ width: 1600, height: 1000 });
    await openVisualProject(page, kind, `display-${kind}`);
    const mode = page.getByRole("combobox", { name: "シーン表示モード", exact: true });
    await expect(mode).toHaveValue(kind === "item" ? "unlit" : "scene");
    await mode.selectOption("wireframe");
    const menu = await openCreateMenu(page);
    await menu.getByRole("button", { name: /^Entity [0-9]+$/ }).click();
    await menu.getByRole("menuitem", { name: /空のEntity/ }).click();
    await expect(mode).toHaveValue("wireframe");
    await page.getByRole("banner").getByRole("button", { name: "元に戻す", exact: true }).click();
    await expect(mode).toHaveValue("wireframe");
    for (const style of ["colliders", "unlit", "scene", "unlit", "wireframe"]) {
      await mode.selectOption(style);
      await expect(mode).toHaveValue(style);
      await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
      await expect(page.getByRole("heading", { name: "ビジュアルエディターを表示できませんでした", exact: true })).toHaveCount(0);
    }
    expect(frameErrors).toEqual([]);
  });
}


test.describe("Touch entry points", () => {
  test.use({ hasTouch: true, viewport: { width: 1024, height: 768 } });

  test("Scene settings open from the touch gear and keep the selected Entity", async ({ page }, testInfo) => {
    await openVisualProject(page, "world", "touch-scene-settings");
    const dock = page.getByRole("contentinfo", { name: "エディターのステータスバー" });
    await expect(dock.getByRole("button", { name: "ChatGPTを開く", exact: true })).toHaveText("");
    await expect(dock.getByRole("button", { name: "MCP接続", exact: true })).toHaveCount(0);
    const tree = page.getByRole("tree", { name: "シーンのEntity階層" });
    await tree.getByText("Plane", { exact: true }).tap();
    const openSettings = dock.getByRole("button", { name: "シーン設定を開く", exact: true });
    await openSettings.tap();
    const settings = page.getByRole("complementary", { name: "Inspector", exact: true });
    await expect(settings.getByLabel("視野角", { exact: true })).toBeVisible();
    await expect(page.getByRole("dialog", { name: "XRift Studio", exact: true })).toHaveCount(0);
    const bounds = await settings.boundingBox();
    expect(bounds).not.toBeNull();
    expect(bounds!.y).toBeGreaterThanOrEqual(0);
    expect(bounds!.y + bounds!.height).toBeLessThanOrEqual(768);
    await page.screenshot({ path: testInfo.outputPath("touch-scene-settings-gear.png") });
    await dock.getByRole("button", { name: "シーン設定を閉じる", exact: true }).tap();
    await expect(settings.getByLabel("位置 X", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Hierarchy", exact: true }).tap();
    await expect(tree.getByRole("treeitem", { selected: true })).toContainText("Plane");
  });

  test("Selected rows retain editing without the old Hierarchy header action", async ({ page }) => {
    await openVisualProject(page, "world", "touch-row-actions");
    const tree = page.getByRole("tree", { name: "シーンのEntity階層" });
    const before = await tree.getByRole("treeitem").count();
    await tree.getByText("Plane", { exact: true }).tap();
    await tree.getByRole("button", { name: "Planeのメニュー", exact: true }).tap();
    const menu = page.getByRole("menu", { name: "Hierarchyの編集", exact: true });
    await expect(menu).toBeVisible();
    await menu.getByRole("menuitem", { name: "複製", exact: true }).tap();
    await expect(tree.getByRole("treeitem")).toHaveCount(before + 1);
    const create = await openCreateMenu(page);
    await create.getByRole("button", { name: /^Entity [0-9]+$/ }).tap();
    await create.getByRole("menuitem", { name: /空のEntity/ }).tap();
    await expect(create).toHaveCount(0);
    await expect(page.locator(".editor-header-actions")).not.toHaveAttribute("open", "");
    await expect(tree.getByRole("treeitem")).toHaveCount(before + 2);
  });
});
