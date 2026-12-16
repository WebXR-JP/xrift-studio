import { expect, test, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import path from "node:path";

const SHELL_DIR = path.resolve("public/xrift-runtime-shell");
const CONTENT_TYPES: Record<string, string> = { ".js": "text/javascript", ".json": "application/json", ".wasm": "application/wasm" };
const FIXTURE_URL = "/e2e/world-studio-item.fixture.ts";

/**
 * Serves a world and an Item the way two uploads sit on XRift: the same built
 * shell at two addresses, each beside its own Runtime JSON.
 */
async function runWorldWithPlacedItem(page: Page, placed: "studio" | "broken") {
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("console", message => { if (message.type() === "error") errors.push(message.text()); });
  await page.goto("/e2e.html?scenario=ready");
  const manifests = await page.evaluate(async url => {
    const fixture = await import(/* @vite-ignore */ url);
    return { world: fixture.buildStarterRuntimeManifest("world") as string, item: fixture.buildStarterRuntimeManifest("item") as string };
  }, FIXTURE_URL);
  await page.route("**/xrift-runtime-shell/xrift-runtime.json", route => route.fulfill({ body: manifests.world, contentType: "application/json" }));
  await page.route("**/xrift-item-shell/**", async route => {
    const relative = decodeURIComponent(new URL(route.request().url()).pathname.split("/xrift-item-shell/")[1] ?? "");
    if (relative === "xrift-runtime.json") return route.fulfill({ body: manifests.item, contentType: "application/json" });
    try {
      const body = await readFile(path.join(SHELL_DIR, relative));
      return route.fulfill({ body, contentType: CONTENT_TYPES[path.extname(relative)] ?? "application/octet-stream" });
    } catch {
      return route.fulfill({ status: 404, body: "" });
    }
  });
  const result = await page.evaluate(async ([url, kind]) => {
    const fixture = await import(/* @vite-ignore */ url);
    return fixture.runWorldWithPlacedItem(`${location.origin}/xrift-item-shell/`, kind);
  }, [FIXTURE_URL, placed] as const);
  return { result, errors };
}

test("Studioで作ったItemを置いたworldが読み込めて、Itemはworldの設定を変えない", async ({ page }) => {
  const { result, errors } = await runWorldWithPlacedItem(page, "studio");
  // 「Cannot read properties of undefined (reading 'clone')」で world ごと落ちていた。
  expect(result.caught).toEqual([]);
  expect(errors).toEqual([]);
  expect(result.loads).toEqual(["12345678-1234-1234-1234-123456789abc"]);
  expect(result.missing).toEqual([]);
  expect(result.added).toContain("アイテム");
  // Fog・カメラ・環境光・空・トーンマッピング・影・描画ループはworldのもの。
  expect(result.added.filter((name: string) => name.startsWith("xrift-scene-"))).toEqual([]);
  expect(result.after).toEqual(result.before);
});

test("表示できないItemがあってもworldは表示され続ける", async ({ page }) => {
  const { result, errors } = await runWorldWithPlacedItem(page, "broken");
  expect(result.caught).toEqual([]);
  expect(result.missing).toEqual([]);
  expect(result.added).toEqual([]);
  expect(result.after).toEqual(result.before);
  expect(errors.some(message => message.includes("アイテム（12345678-1234-1234-1234-123456789abc）を表示できませんでした"))).toBe(true);
});
