import { expect, test, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import path from "node:path";

const SHELL_DIR = path.resolve("public/xrift-runtime-shell");
const CONTENT_TYPES: Record<string, string> = { ".js": "text/javascript", ".json": "application/json", ".wasm": "application/wasm" };
const FIXTURE_URL = "/e2e/runtime-shell-trigger-scope.fixture.ts";

type Published = { manifest: string; files: Record<string, string> };

/**
 * Serves one upload: the built shell, beside its own Runtime JSON and the
 * Script modules the publish wrote for it.
 *
 * The world sits where the dev server already serves the shell. An Item is a
 * second upload, so the same shell is read from disk at another address.
 */
async function servePublished(page: Page, address: "xrift-runtime-shell" | "xrift-item-shell", published: Published) {
  await page.route(`**/${address}/**`, async route => {
    const relative = decodeURIComponent(new URL(route.request().url()).pathname.split(`/${address}/`)[1] ?? "");
    if (relative === "xrift-runtime.json") return route.fulfill({ body: published.manifest, contentType: "application/json" });
    const script = published.files[relative];
    if (script !== undefined) return route.fulfill({ body: script, contentType: "text/javascript" });
    if (address === "xrift-runtime-shell") return route.continue();
    try {
      const body = await readFile(path.join(SHELL_DIR, relative));
      return route.fulfill({ body, contentType: CONTENT_TYPES[path.extname(relative)] ?? "application/octet-stream" });
    } catch {
      return route.fulfill({ status: 404, body: "" });
    }
  });
}

function collectErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("console", message => { if (message.type() === "error") errors.push(message.text()); });
  return errors;
}

test("公開したworldのInteraction Triggerが、ほかのEntityとFogを操作し、ほかのGraphとScriptへイベントを送れる", async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto("/e2e.html?scenario=ready");
  const world = await page.evaluate(async url => {
    const fixture = await import(/* @vite-ignore */ url);
    return fixture.buildTriggerScopeProject("world") as Promise<Published & { heldEntityId: string; otherEntityId: string }>;
  }, FIXTURE_URL);
  await servePublished(page, "xrift-runtime-shell", world);
  const result = await page.evaluate(async ([url, run]) => {
    const fixture = await import(/* @vite-ignore */ url);
    return fixture.runTriggerScopeInBuiltShell(run);
  }, [FIXTURE_URL, { heldEntityId: world.heldEntityId, otherEntityId: world.otherEntityId }] as const);

  // つかむ前は、worldに設定したFogのままで、ScriptにはworldのSceneが渡っている。
  expect(result.before).toMatchObject({
    otherEmissive: [0, 0, 0], heard: 0, scriptScene: "world-scene",
    fog: "336699 2-40", asked: { fog: null, cameraFov: null },
  });
  expect(result.before.held).not.toEqual([1, 0, 0]);
  expect(result.before.other).not.toEqual([0, 0, 1]);
  expect(result.before.fov).not.toBe(33);
  // 自分の色だけでなく、床の色とFogも変わる。イベントは床のGraphとScriptに届き、
  // ScriptからもworldのSceneの設定（画角）を変えられる。
  expect(result.afterGrab).toEqual({
    held: [1, 0, 0], other: [0, 0, 1], otherEmissive: [0, 1, 0], heard: 1, scriptScene: "world-scene",
    fog: null, fov: 33, asked: { fog: false, cameraFov: 33 },
  });
  expect(errors).toEqual([]);
});

test("worldに置いたItemのInteraction TriggerとScriptは、Itemの中のEntityを操作でき、worldのFogや画角は変えない", async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto("/e2e.html?scenario=ready");
  const published = await page.evaluate(async url => {
    const fixture = await import(/* @vite-ignore */ url);
    return {
      host: await fixture.buildTriggerScopeHostWorld() as Published & { listenerEntityId: string },
      item: await fixture.buildTriggerScopeProject("item") as Published & { heldEntityId: string; otherEntityId: string },
    };
  }, FIXTURE_URL);
  await servePublished(page, "xrift-runtime-shell", published.host);
  await servePublished(page, "xrift-item-shell", published.item);
  const result = await page.evaluate(async ([url, run]) => {
    const fixture = await import(/* @vite-ignore */ url);
    return fixture.runTriggerScopeInBuiltShell({ ...run, itemShellBase: `${location.origin}/xrift-item-shell/` });
  }, [FIXTURE_URL, {
    heldEntityId: published.item.heldEntityId, otherEntityId: published.item.otherEntityId,
    hostListenerEntityId: published.host.listenerEntityId,
  }] as const);

  // ItemのScriptに渡るのはItemの根で、worldのSceneではない。
  expect(result.before).toMatchObject({
    otherEmissive: [0, 0, 0], heard: 0, scriptScene: "item-root",
    fog: "336699 2-40", asked: { fog: null, cameraFov: null }, hostListenerEmissive: [0, 0, 0],
  });
  expect(result.before.held).not.toEqual([1, 0, 0]);
  expect(result.before.other).not.toEqual([0, 0, 1]);
  // Itemの中では、となりのEntityの色が変わり、イベントもGraphとScriptに届く。
  // worldのFog・画角・Sceneへの指示・同じ名前のイベントを待つworldのGraphは、つかむ前のまま。
  expect(result.afterGrab).toEqual({
    ...result.before,
    held: [1, 0, 0], other: [0, 0, 1], otherEmissive: [0, 1, 0], heard: 1,
  });
  expect(errors).toEqual([]);
});
