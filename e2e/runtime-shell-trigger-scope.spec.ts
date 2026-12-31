import { expect, test, type Page } from "@playwright/test";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const SHELL_DIR = path.resolve("public/xrift-runtime-shell");
const CONTENT_TYPES: Record<string, string> = { ".js": "text/javascript", ".json": "application/json", ".wasm": "application/wasm" };
const FIXTURE_URL = "/e2e/runtime-shell-trigger-scope.fixture.ts";

type Published = { manifest: string; files: Record<string, string>; images: Record<string, string> };
type Generated = { sources: { relativePath: string; content: string }[]; entry: string };
/** The sky the held Entity's graph puts up: its name, its size, and flipped as it was imported. */
const SWAPPED_SKY = "Night sky (skybox) 8x4 flipped";

/**
 * Serves one upload: the built shell, beside its own Runtime JSON, the Script
 * modules the publish wrote for it, and the images it carries.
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
    const image = published.images[relative];
    if (image !== undefined) return route.fulfill({ body: Buffer.from(image, "base64"), contentType: "image/png" });
    if (address === "xrift-runtime-shell") return route.continue();
    try {
      const body = await readFile(path.join(SHELL_DIR, relative));
      return route.fulfill({ body, contentType: CONTENT_TYPES[path.extname(relative)] ?? "application/octet-stream" });
    } catch {
      return route.fulfill({ status: 404, body: "" });
    }
  });
}

/**
 * Writes what the desktop's publish generated where the dev server can serve
 * it, and says where the entry is.
 *
 * Under the test's own output folder, which the dev server does not watch.
 */
async function writeGenerated(directory: string, generated: Generated): Promise<string> {
  for (const source of generated.sources) {
    const target = path.join(directory, source.relativePath);
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, source.content);
  }
  return `/${path.relative(process.cwd(), path.join(directory, generated.entry)).replaceAll("\\", "/")}`;
}

function collectErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("console", message => { if (message.type() === "error") errors.push(message.text()); });
  return errors;
}

test("公開したworldのInteraction Triggerが、ほかのEntityとFogとSkyboxの画像を操作し、ほかのGraphとScriptへイベントを送れる", async ({ page }) => {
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
  }, [FIXTURE_URL, { heldEntityId: world.heldEntityId, otherEntityId: world.otherEntityId, awaitedSky: SWAPPED_SKY }] as const);

  // つかむ前は、worldに設定したFogと空のままで、ScriptにはworldのSceneが渡っている。
  expect(result.before).toMatchObject({
    otherEmissive: [0, 0, 0], heard: 0, scriptScene: "world-scene",
    fog: "336699 2-40", asked: { fog: null, cameraFov: null },
  });
  expect(result.before.held).not.toEqual([1, 0, 0]);
  expect(result.before.other).not.toEqual([0, 0, 1]);
  expect(result.before.sky).not.toBe(SWAPPED_SKY);
  expect(result.before.fov).not.toBe(33);
  // 自分の色だけでなく、床の色とFogも変わり、空はworldに含めた画像へ切り替わる。
  // イベントは床のGraphとScriptに届き、ScriptからもworldのSceneの設定（画角）を変えられる。
  expect(result.afterGrab).toEqual({
    held: [1, 0, 0], other: [0, 0, 1], otherEmissive: [0, 1, 0], heard: 1, scriptScene: "world-scene",
    fog: null, sky: SWAPPED_SKY, fov: 33, asked: { fog: false, cameraFov: 33 },
  });
  expect(errors).toEqual([]);
});

test("worldに置いたItemのInteraction TriggerとScriptは、Itemの中のEntityを操作でき、worldのFogや空や画角は変えない", async ({ page }) => {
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
  // worldのFog・空・画角・Sceneへの指示・同じ名前のイベントを待つworldのGraphは、つかむ前のまま。
  expect(result.afterGrab).toEqual({
    ...result.before,
    held: [1, 0, 0], other: [0, 0, 1], otherEmissive: [0, 1, 0], heard: 1,
  });
  expect(errors).toEqual([]);
});

test("デスクトップ版の公開で生成したItemも、worldに置くとItemの中だけで動き、worldのFogや空や画角は変えない", async ({ page }, testInfo) => {
  const errors = collectErrors(page);
  await page.goto("/e2e.html?scenario=ready");
  const generated = await page.evaluate(async url => {
    const fixture = await import(/* @vite-ignore */ url);
    return {
      host: fixture.buildGeneratedTriggerScopeHostWorld() as Generated & { listenerEntityId: string },
      item: fixture.buildGeneratedTriggerScopeProject("item") as Generated & { heldEntityId: string; otherEntityId: string },
    };
  }, FIXTURE_URL);
  // 実行のたびに別の場所へ書く。前回の変換結果を開発サーバーが使い回さないようにする。
  const directory = testInfo.outputPath(`generated-${Date.now()}`);
  const worldModuleUrl = await writeGenerated(path.join(directory, "world"), generated.host);
  const itemModuleUrl = await writeGenerated(path.join(directory, "item"), generated.item);
  const result = await page.evaluate(async ([url, run]) => {
    const fixture = await import(/* @vite-ignore */ url);
    return fixture.runTriggerScopeInGeneratedCode(run);
  }, [FIXTURE_URL, {
    heldEntityId: generated.item.heldEntityId, otherEntityId: generated.item.otherEntityId,
    hostListenerEntityId: generated.host.listenerEntityId, worldModuleUrl, itemModuleUrl,
  }] as const);

  // ItemのScriptに渡るのはItemの根で、worldのSceneではない。worldは自分のSceneへの指示を受け取れる状態にある。
  expect(result.before).toMatchObject({
    otherEmissive: [0, 0, 0], heard: 0, scriptScene: "item-root",
    fog: "336699 2-40", asked: { fog: null, cameraFov: null }, hostListenerEmissive: [0, 0, 0],
  });
  expect(result.before.held).not.toEqual([1, 0, 0]);
  expect(result.before.other).not.toEqual([0, 0, 1]);
  // ブラウザ版で公開したItemと同じ結果になる。Itemの中では、となりのEntityの色が変わり、イベントもGraphとScriptに届く。
  // worldのFog・空・画角・Sceneへの指示・同じ名前のイベントを待つworldのGraphは、つかむ前のまま。
  expect(result.afterGrab).toEqual({
    ...result.before,
    held: [1, 0, 0], other: [0, 0, 1], otherEmissive: [0, 1, 0], heard: 1,
  });
  expect(errors).toEqual([]);
});

/** つかむ前後の、Item 1つ分の状態。 */
type PlacedCopy = { held: number[] | null; other: number[] | null; otherEmissive: number[] | null; heard: number };
type PlacedTwice = { grabIds: string[]; before: PlacedCopy[]; afterGrab: PlacedCopy[]; swaying: boolean[] };

/**
 * 1つ目だけをつかんだ結果を確かめる。
 *
 * となりのEntityの色は「同じ部屋の全員に反映する」にしてあるので、部屋で共有する状態も
 * 置いた場所ごとに分かれていなければ、2つ目の色まで変わる。
 */
function expectOnlyTheFirstPlacementMoved(result: PlacedTwice) {
  const [firstBefore, secondBefore] = result.before;
  expect(result.before).toHaveLength(2);
  for (const copy of result.before) {
    expect(copy).toMatchObject({ otherEmissive: [0, 0, 0], heard: 0 });
    expect(copy.held).not.toEqual([1, 0, 0]);
    expect(copy.other).not.toEqual([0, 0, 1]);
  }
  // 同じItemでも、プラットフォームへ渡すGrabbableのIDは置いた場所ごとに違う。
  expect.soft(result.grabIds[0]).not.toBe(result.grabIds[1]);
  // つかんだほうは、自分の色・となりの色・イベントを待つGraphとScriptが動く。
  expect.soft(result.afterGrab[0]).toEqual({ ...firstBefore, held: [1, 0, 0], other: [0, 0, 1], otherEmissive: [0, 1, 0], heard: 1 });
  // もう片方は、つかむ前のまま。
  expect(result.afterGrab[1]).toEqual(secondBefore);
  // となりのEntityに付けたWindは、置いた場所ごとに自分のItemの中の対象を見つけて揺らす。
  expect(result.swaying).toEqual([true, true]);
}

test("同じItemを2つ置いたworldで片方をつかんでも、もう片方のItemは動かない", async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto("/e2e.html?scenario=ready");
  const published = await page.evaluate(async url => {
    const fixture = await import(/* @vite-ignore */ url);
    return {
      host: await fixture.buildTriggerScopeHostWorld(2) as Published & { carrierEntityIds: string[] },
      item: await fixture.buildTriggerScopeProject("item", true) as Published & { heldEntityId: string; otherEntityId: string },
    };
  }, FIXTURE_URL);
  await servePublished(page, "xrift-runtime-shell", published.host);
  await servePublished(page, "xrift-item-shell", published.item);
  const result = await page.evaluate(async ([url, run]) => {
    const fixture = await import(/* @vite-ignore */ url);
    return fixture.runPlacedTwiceInBuiltShell({ ...run, itemShellBase: `${location.origin}/xrift-item-shell/` }) as Promise<PlacedTwice>;
  }, [FIXTURE_URL, {
    heldEntityId: published.item.heldEntityId, otherEntityId: published.item.otherEntityId,
    carrierEntityIds: published.host.carrierEntityIds,
  }] as const);

  expectOnlyTheFirstPlacementMoved(result);
  expect(errors).toEqual([]);
});

test("デスクトップ版の公開で生成したItemを2つ置いても、片方をつかんだときにもう片方は動かない", async ({ page }, testInfo) => {
  const errors = collectErrors(page);
  await page.goto("/e2e.html?scenario=ready");
  const generated = await page.evaluate(async url => {
    const fixture = await import(/* @vite-ignore */ url);
    return {
      host: fixture.buildGeneratedTriggerScopeHostWorld(2) as Generated & { carrierEntityIds: string[] },
      item: fixture.buildGeneratedTriggerScopeProject("item", true) as Generated & { heldEntityId: string; otherEntityId: string },
    };
  }, FIXTURE_URL);
  // 実行のたびに別の場所へ書く。前回の変換結果を開発サーバーが使い回さないようにする。
  const directory = testInfo.outputPath(`generated-${Date.now()}`);
  const worldModuleUrl = await writeGenerated(path.join(directory, "world"), generated.host);
  const itemModuleUrl = await writeGenerated(path.join(directory, "item"), generated.item);
  const result = await page.evaluate(async ([url, run]) => {
    const fixture = await import(/* @vite-ignore */ url);
    return fixture.runPlacedTwiceInGeneratedCode(run) as Promise<PlacedTwice>;
  }, [FIXTURE_URL, {
    heldEntityId: generated.item.heldEntityId, otherEntityId: generated.item.otherEntityId,
    carrierEntityIds: generated.host.carrierEntityIds, worldModuleUrl, itemModuleUrl,
  }] as const);

  expectOnlyTheFirstPlacementMoved(result);
  expect(errors).toEqual([]);
});

test("同じShaderを空と床に使っても空の太陽色を維持する", async ({ page }) => {
  await page.goto("/e2e.html?scenario=ready");
  const colors = await page.evaluate(async url =>
    (await import(/* @vite-ignore */ url)).sharedSkyUniforms(), FIXTURE_URL);
  expect(colors.sky).toEqual({ kind: "color", value: "#f13809" });
  expect(colors.mesh.kind).toBe("vector");
});

test("無効なEntityにだけTriggerがあってもシーン操作と未ベイクの照明を維持する", async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto("/e2e.html?scenario=ready");
  const world = await page.evaluate(async url =>
    (await import(/* @vite-ignore */ url)).buildDisabledTriggerWorld(), FIXTURE_URL);
  await servePublished(page, "xrift-runtime-shell", world);
  const result = await page.evaluate(async url =>
    (await import(/* @vite-ignore */ url)).inspectDisabledTriggerWorld(), FIXTURE_URL);
  expect(result).toEqual({ light: true, image: true, noIbl: true, fov: 33, pixel: [255, 0, 0, 255] });
  expect(errors).toEqual([]);
});
