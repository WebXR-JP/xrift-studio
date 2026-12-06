import { expect, test, type Page } from "@playwright/test";
import type { XriftMcpEditorResponse } from "../src/lib/tauri";
import fs from "node:fs";

/**
 * The moving things and the sounds of 「終わらない夕方の窓辺」: a flock of
 * crows, the light shaft from the window with the dust in it, a flickering
 * street lamp, the music and the sounds. The shapes are bundled GLBs that
 * bundled Classic R3F shaders move by the time alone, so the Scene View shows
 * them moving with no Script; the sounds are looping Audio Sources that Play
 * loads and plays. Three Particle templates bring the world's stars, its
 * shooting stars and the dust in the light.
 */

test.use({ deviceScaleFactor: 1 });
test.setTimeout(480_000);

const HUT = [0, 0, -9];
const LIGHT_HUT = [16, 0, -9];
const LAMP = [7, 0, 5];
/** A point in a hut's own frame (its window looks along +Z). */
const inHut = (x: number, y: number, z: number, hut = HUT) => [hut[0]! + x, hut[1]! + y, hut[2]! + z];

/** [set, where]. The moving sets line up with the hut when placed where it stands. */
const SETS: Array<[string, number[]]> = [
  ["hut", HUT],
  ["crows", HUT],
  ["sun-shaft", HUT],
  ["hut", LIGHT_HUT],
  ["sun-shaft-light", LIGHT_HUT],
  ["street-lamp-flicker", LAMP],
  ["bgm", HUT],
  ["ambience", HUT],
];

/** The evening sky of the world, roughly, for the views compared with it. */
const EVENING_SKY = { enabled: true, topColor: "#2c3b66", bottomColor: "#e7a57a", offset: 0, exponent: 0.55 };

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

async function settle(page: Page, settings: Record<string, unknown>): Promise<void> {
  const response = await call(page, "update_scene_settings", settings, true);
  expect(response.ok, JSON.stringify(response.error)).toBe(true);
  await expect.poll(async () => (await call(page, "get_editor_context")).result?.saveStatus, { timeout: 60_000 }).toBe("saved");
}

/**
 * Holds the Scene View's clock at `seconds` (the time the shaders read), where
 * it is with "now", or lets it run on with null. The shaders know nothing but
 * this time, so a held clock shows the same frame every time, and Particles
 * stand still while it is held.
 */
async function holdClock(page: Page, seconds: number | "now" | null): Promise<void> {
  await page.evaluate(async (seconds) => {
    const source = await (await fetch("/src/components/visual-editor/SceneViewport.tsx")).text();
    const url = source.match(/"(\/node_modules\/[^"]*\/deps\/@react-three_fiber\.js(?:\?v=[^"]+)?)"/)?.[1];
    if (!url) throw new Error("the Scene View's @react-three/fiber module was not found");
    const { _roots: roots } = await import(/* @vite-ignore */ url);
    const canvas = document.querySelector('section[aria-labelledby="scene-view-heading"] canvas');
    const clock = roots.get(canvas)?.store.getState().clock;
    if (!clock) throw new Error("the Scene View has no clock");
    if (seconds === null) {
      clock.oldTime = performance.now();
      clock.running = true;
      clock.autoStart = true;
    } else {
      if (seconds !== "now") clock.elapsedTime = seconds;
      clock.running = false;
      clock.autoStart = false;
    }
  }, seconds);
}

/**
 * Lets the Scene View camera look up. Its orbit keeps the camera above what it
 * looks at, so a view toward the sky from where people stand would be lifted
 * to the height of its target; these views are the world's, taken from below.
 */
async function lookFromBelow(page: Page): Promise<void> {
  await page.evaluate(async () => {
    const source = await (await fetch("/src/components/visual-editor/SceneViewport.tsx")).text();
    const url = source.match(/"(\/node_modules\/[^"]*\/deps\/@react-three_fiber\.js(?:\?v=[^"]+)?)"/)?.[1];
    if (!url) throw new Error("the Scene View's @react-three/fiber module was not found");
    const { _roots: roots } = await import(/* @vite-ignore */ url);
    const canvas = document.querySelector('section[aria-labelledby="scene-view-heading"] canvas');
    const controls = roots.get(canvas)?.store.getState().controls;
    if (!controls) throw new Error("the Scene View has no camera controls");
    controls.maxPolarAngle = Math.PI;
  });
}

/** How the first picture differs from the second: pixels clearly brighter, clearly darker. */
async function compare(page: Page, first: Buffer, second: Buffer): Promise<{ brighter: number; darker: number; pixels: number }> {
  return page.evaluate(async ([a, b]) => {
    const read = async (data: string) => {
      const image = new Image();
      image.src = `data:image/png;base64,${data}`;
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = image.width;
      canvas.height = image.height;
      const context = canvas.getContext("2d")!;
      context.drawImage(image, 0, 0);
      return context.getImageData(0, 0, canvas.width, canvas.height).data;
    };
    const x = await read(a);
    const y = await read(b);
    let brighter = 0;
    let darker = 0;
    for (let i = 0; i < x.length; i += 4) {
      const difference = x[i]! + x[i + 1]! + x[i + 2]! - (y[i]! + y[i + 1]! + y[i + 2]!);
      if (difference > 45) brighter++;
      if (difference < -45) darker++;
    }
    return { brighter, darker, pixels: x.length / 4 };
  }, [first.toString("base64"), second.toString("base64")] as const);
}

/** The share of the picture that differs from its top-left pixel (the background). */
async function drawnShare(page: Page, picture: Buffer): Promise<number> {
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
    for (let i = 0; i < x.length; i += 4) {
      if (Math.abs(x[i]! - x[0]!) + Math.abs(x[i + 1]! - x[1]!) + Math.abs(x[i + 2]! - x[2]!) > 30) drawn++;
    }
    return drawn / (x.length / 4);
  }, picture.toString("base64"));
}

test("「終わらない夕方の窓辺」の動くものは時間だけで動き、音はPlayで鳴り、星と流れ星のテンプレートも置ける", async ({ page }, info) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  await page.setViewportSize({ width: 1600, height: 1000 });
  await page.goto("/e2e.html?scenario=ready");
  await expect(page.getByRole("button", { name: /新規プロジェクト/ })).toBeVisible({ timeout: 120_000 });
  expect((await call(page, "create_project", { name: "sunset-window-moving-fixture", kind: "world", templateId: "blank" })).ok).toBe(true);
  await expect.poll(async () => (await call(page, "get_editor_context")).result?.saveStatus).toBe("saved");
  // Full resolution all along: the automatic quality would lower it under load, and the stars with it.
  await page.getByLabel("シーン描画品質").selectOption("high");
  // The mocked desktop shell keeps no binary files. Keep what an import writes,
  // so the Scene View reads back its Models and Play its sounds.
  await page.evaluate(async () => {
    const path = "/src/lib/tauri.ts";
    const { tauri } = await import(/* @vite-ignore */ path);
    const files = new Map<string, string>();
    const commit = tauri.commitVisualAssetImport, readFile = tauri.readProjectFileDataUrl, readImage = tauri.readImageDataUrl, readAudio = tauri.readAudioDataUrl;
    tauri.commitVisualAssetImport = async (projectPath: string, id: string, writes: { relativePath: string; dataUrl: string }[], ...rest: unknown[]) => {
      for (const write of writes) files.set(write.relativePath, write.dataUrl);
      return commit(projectPath, id, writes, ...rest);
    };
    tauri.readProjectFileDataUrl = async (projectPath: string, relativePath: string) =>
      files.get(relativePath) ?? readFile(projectPath, relativePath);
    tauri.readImageDataUrl = async (projectPath: string, relativePath: string) =>
      files.get(relativePath) ?? readImage(projectPath, relativePath);
    tauri.readAudioDataUrl = async (projectPath: string, relativePath: string) =>
      files.get(relativePath) ?? readAudio(projectPath, relativePath);
    // A Particle template writes its picture on its own.
    const writeBinary = tauri.writeBinaryFile;
    tauri.writeBinaryFile = async (projectPath: string, relativePath: string, dataUrl: string, ...rest: unknown[]) => {
      files.set(relativePath, dataUrl);
      return writeBinary(projectPath, relativePath, dataUrl, ...rest);
    };
  });

  // The shelf: the moving things and the sounds sit with the scenery, and their cards load.
  await page.getByRole("region", { name: "Assets" }).getByRole("button", { name: "アセットストア" }).click();
  await page.getByRole("button", { name: /^3Dセット/ }).click();
  const shelf = page.getByRole("region", { name: "3Dセット一覧" });
  await shelf.getByLabel("3Dセットのカテゴリ").selectOption("終わらない夕方の窓辺");
  await expect(shelf.getByRole("status")).toContainText("24 /");
  for (const name of ["カラスの群れ", "窓からの光の筋", "窓からの光の筋（軽量版）", "点滅する街灯", "夕方の窓辺のBGM", "夕方の窓辺の環境音"]) {
    await expect(shelf.getByRole("button", { name, exact: true })).toBeVisible();
  }
  await shelf.getByRole("button", { name: "カラスの群れ", exact: true }).click();
  const detail = page.getByRole("complementary", { name: "選択した3Dセットの詳細" });
  await expect(detail.getByRole("button", { name: /カラスの群れをシーンへ追加/ })).toBeVisible();
  await page.waitForTimeout(6000);
  fs.writeFileSync(info.outputPath("moving-shelf.png"), await page.screenshot());
  await expect(page.getByText(/読み込めませんでした/)).toHaveCount(0);
  await page.keyboard.press("Escape");

  const placed = new Map<string, string>();
  for (const [key, position] of SETS) {
    const response = await call(page, "apply_scene_recipe", { recipeId: `scene-recipe.sunset-window-${key}`, position }, true);
    expect(response.ok, `${key}: ${JSON.stringify(response.error)}`).toBe(true);
    placed.set(key, String((response.result as { entityId?: string }).entityId));
    await expect.poll(async () => (await call(page, "get_editor_context")).result?.saveStatus, { timeout: 60_000 }).toBe("saved");
  }
  const assets = (await call(page, "list_assets", {}, true)).result as unknown as { assets: { id: string; kind: string; name: string }[] };
  // The shaft and its light version share one shape; the flickering lamp is the steady lamp's model and a halo.
  const models = assets.assets.filter((asset) => asset.kind === "model").map((asset) => asset.id.replace(/^model-sunset-window-|-[0-9a-f]{12}$/g, ""));
  expect(models.sort()).toEqual(["crows", "hut", "lamp-halo", "street-lamp", "sun-shaft"]);
  const materials = assets.assets.filter((asset) => asset.kind === "material").map((asset) => asset.id);
  for (const id of ["crows", "sun-shaft", "sun-shaft-light", "flicker-lamp"]) {
    expect(materials, id).toContain(`sunset-window-shader-${id}-material`);
  }
  const sounds = assets.assets.filter((asset) => asset.kind === "audio");
  expect(sounds.map((asset) => asset.name).sort()).toEqual(["小屋の中の静けさ", "夕方の窓辺のピアノ", "海風", "遠くのカモメ", "鉄塔のきしみ", "風鈴"].sort());

  // Wait until the hut is drawn (against the plain background, which the
  // picture's top-left pixel shows) before judging any view.
  await settle(page, { fog: { enabled: false } });
  let hut = 0;
  for (let attempt = 0; attempt < 45 && hut < 0.2; attempt++) {
    await page.waitForTimeout(2000);
    hut = await drawnShare(page, await capture(page, inHut(3.5, 2.2, 7.5), inHut(0, 1.8, 0)));
  }
  expect(hut, "the hut should be drawn").toBeGreaterThan(0.2);
  await settle(page, { skybox: EVENING_SKY, camera: { fov: 60 } });
  await lookFromBelow(page);

  // The crows. The first flock crosses straight ahead of the window three
  // seconds in; at forty seconds the sky is empty. Seen from outside, the
  // difference is the flock alone: dark birds against the evening sky.
  const flockAt = inHut(0, 10.5, 55);
  await holdClock(page, 3);
  const flock = await capture(page, inHut(0, 7, 32), flockAt);
  await holdClock(page, 40);
  const noFlock = await capture(page, inHut(0, 7, 32), flockAt);
  fs.writeFileSync(info.outputPath("moving-crows-outside.png"), flock);
  const crows = await compare(page, flock, noFlock);
  expect(crows.darker, "the flock should cross the sky three seconds in").toBeGreaterThan(60);
  expect(crows.brighter, "the crows are dark birds").toBeLessThan(crows.darker / 4 + 20);
  // The same flock from the left armchair, through the window (the world's view).
  await holdClock(page, 3);
  fs.writeFileSync(info.outputPath("moving-crows-seat.png"), await capture(page, inHut(0.43, 1.38, 0.1), inHut(-0.08, 1.32, 3.04)));

  // The light shaft, from the back of the room toward the window: the room
  // with it is brighter than the room without it, and so is the light version.
  await settle(page, { camera: { fov: 50 } });
  for (const [key, hutAt, name] of [["sun-shaft", HUT, "moving-shaft-window.png"], ["sun-shaft-light", LIGHT_HUT, "moving-shaft-light-window.png"]] as const) {
    const eye = inHut(-0.05, 1.18, -1.2, hutAt);
    const look = inHut(0, 1.42, 1.6, hutAt);
    const lit = await capture(page, eye, look);
    fs.writeFileSync(info.outputPath(name), lit);
    expect((await call(page, "set_entity_enabled", { entityId: placed.get(key), enabled: false }, true)).ok).toBe(true);
    await page.waitForTimeout(500);
    const unlit = await capture(page, eye, look);
    expect((await call(page, "set_entity_enabled", { entityId: placed.get(key), enabled: true }, true)).ok).toBe(true);
    const shaft = await compare(page, lit, unlit);
    expect(shaft.brighter, `${key}: the shaft should light the air of the room`).toBeGreaterThan(shaft.pixels * 0.02);
    expect(shaft.darker, `${key}: the shaft only adds light`).toBeLessThan(shaft.pixels * 0.002);
  }
  fs.writeFileSync(info.outputPath("moving-shaft-seat.png"), await capture(page, inHut(0.43, 1.38, 0.1), inHut(-0.08, 1.32, 3.04)));

  // The flickering lamp is lit two seconds in and dark at six and a half.
  const head = [LAMP[0]!, 5.75, LAMP[2]! + 1.64];
  const lampEye = [LAMP[0]! + 3.5, 4.4, LAMP[2]! + 6.5];
  await holdClock(page, 2);
  const lampOn = await capture(page, lampEye, head);
  await holdClock(page, 6.5);
  const lampOff = await capture(page, lampEye, head);
  fs.writeFileSync(info.outputPath("moving-lamp-on.png"), lampOn);
  fs.writeFileSync(info.outputPath("moving-lamp-off.png"), lampOff);
  const flicker = await compare(page, lampOn, lampOff);
  expect(flicker.brighter, "the lit lens and its halo").toBeGreaterThan(300);
  expect(flicker.darker, "only the lens and the halo flicker").toBeLessThan(50);
  await holdClock(page, null);

  // The Particle templates: stars, shooting stars and the dust in the light.
  // Placing one closes the store, so it is opened for each.
  const particleDetail = page.getByRole("complementary", { name: "選択したパーティクルの詳細" });
  for (const name of ["またたく星", "流れ星", "光の中を漂うほこり"]) {
    await page.getByRole("region", { name: "Assets" }).getByRole("button", { name: "アセットストア" }).click();
    // The store's official Particle shelf, not the Particle Assets already added.
    await page.getByRole("button", { name: /^Particle 公式/ }).click();
    await page.getByRole("textbox", { name: "パーティクルを検索" }).fill(name);
    await page.getByRole("region", { name: "パーティクルプリセット一覧" }).getByRole("button", { name: new RegExp(`^${name}`) }).click();
    await expect(page.getByRole("checkbox", { name: /追加後にシーンへ配置/ })).toBeChecked();
    await particleDetail.getByRole("button", { name: `${name}を追加`, exact: true }).click();
    await expect.poll(async () => {
      const list = (await call(page, "list_assets", {}, true)).result as unknown as { assets: { kind: string; name: string }[] };
      return list.assets.some((asset) => asset.kind === "particle" && asset.name.startsWith(name));
    }, { timeout: 60_000, message: name }).toBe(true);
    await expect.poll(async () => (await call(page, "get_editor_context")).result?.saveStatus, { timeout: 60_000 }).toBe("saved");
  }
  // The sky's emitters go 200 m above where people stand, as the guide says.
  const placedEntities = (await call(page, "list_entities", {}, true)).result as unknown as { entities: { id: string; name: string }[] };
  for (const name of ["またたく星", "流れ星"]) {
    const emitter = placedEntities.entities.find((entity) => entity.name.startsWith(name));
    expect(emitter, name).toBeTruthy();
    expect((await call(page, "update_transform", { entityId: emitter!.id, position: inHut(0, 200, 0) }, true)).ok, name).toBe(true);
    await expect.poll(async () => (await call(page, "get_editor_context")).result?.saveStatus, { timeout: 60_000 }).toBe("saved");
  }
  await settle(page, { camera: { fov: 75 } });
  await page.waitForTimeout(3000);
  const skyEye = inHut(0, 0.4, -8);
  // Held, so no star changes and no shooting star falls between the two pictures.
  await holdClock(page, "now");
  const stars = await capture(page, skyEye, inHut(20, 58.8, 30));
  fs.writeFileSync(info.outputPath("moving-stars.png"), stars);
  // The sky with the stars against the same sky without them: only lights added.
  const starEmitter = placedEntities.entities.find((entity) => entity.name.startsWith("またたく星"))!;
  expect((await call(page, "set_entity_enabled", { entityId: starEmitter.id, enabled: false }, true)).ok).toBe(true);
  await page.waitForTimeout(500);
  const noStars = await capture(page, skyEye, inHut(20, 58.8, 30));
  expect((await call(page, "set_entity_enabled", { entityId: starEmitter.id, enabled: true }, true)).ok).toBe(true);
  await holdClock(page, null);
  const starLight = await compare(page, stars, noStars);
  await info.attach("stars", { body: JSON.stringify(starLight), contentType: "application/json" });
  expect(starLight.brighter, "the stars should shine in the evening sky").toBeGreaterThan(30);
  expect(starLight.darker, "stars only add light").toBeLessThan(5);
  // Wait for a shooting star above the horizon, hold it there, and look at it.
  const meteor = await page.evaluate(async () => {
    const source = await (await fetch("/src/components/visual-editor/SceneViewport.tsx")).text();
    const url = source.match(/"(\/node_modules\/[^"]*\/deps\/@react-three_fiber\.js(?:\?v=[^"]+)?)"/)?.[1];
    const { _roots: roots } = await import(/* @vite-ignore */ url!);
    const state = roots.get(document.querySelector('section[aria-labelledby="scene-view-heading"] canvas')).store.getState();
    for (let attempt = 0; attempt < 1200; attempt++) {
      let found: number[] | null = null;
      state.scene.traverse((object: { isPoints?: boolean; material?: { size?: number }; geometry?: { attributes: Record<string, { count: number; getX(i: number): number; getY(i: number): number; getZ(i: number): number; getW(i: number): number }> }; localToWorld?: (v: unknown) => { x: number; y: number; z: number } }) => {
        if (found || !object.isPoints || !(Number(object.material?.size) > 10)) return;
        const position = object.geometry!.attributes.position!;
        const color = object.geometry!.attributes.color!;
        for (let index = 0; index < position.count; index++) {
          if (position.getY(index) < -9000 || color.getW(index) < 0.55) continue;
          const point = object.localToWorld!(new state.camera.position.constructor(position.getX(index), position.getY(index), position.getZ(index)));
          if (point.y > 60) {
            found = [point.x, point.y, point.z];
            return;
          }
        }
      });
      if (found) {
        state.clock.running = false;
        state.clock.autoStart = false;
        return found as number[];
      }
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    return null;
  });
  await info.attach("meteor", { body: JSON.stringify(meteor), contentType: "application/json" });
  if (meteor) fs.writeFileSync(info.outputPath("moving-meteor.png"), await capture(page, skyEye, meteor));
  await holdClock(page, null);
  expect(meteor, "a shooting star should fall within a minute").not.toBeNull();

  // Play loads the sounds and starts them: six looping Audio Sources.
  const played = await call(page, "set_play_mode", { mode: "play" }, true);
  expect(played.ok, JSON.stringify(played.error)).toBe(true);
  await page.waitForTimeout(8000);
  const audio = await page.evaluate(async () => {
    const source = await (await fetch("/src/components/visual-editor/SceneViewport.tsx")).text();
    const url = source.match(/"(\/node_modules\/[^"]*\/deps\/@react-three_fiber\.js(?:\?v=[^"]+)?)"/)?.[1];
    const { _roots: roots } = await import(/* @vite-ignore */ url!);
    const state = roots.get(document.querySelector('section[aria-labelledby="scene-view-heading"] canvas')).store.getState();
    const found: { positional: boolean; loaded: boolean; playing: boolean; loop: boolean; seconds: number }[] = [];
    // A PositionalAudio is an Audio with a panner.
    state.scene.traverse((object: { type: string; panner?: unknown; buffer?: { duration: number } | null; isPlaying?: boolean; loop?: boolean }) => {
      if (object.type === "Audio") {
        found.push({ positional: Boolean(object.panner), loaded: Boolean(object.buffer), playing: Boolean(object.isPlaying), loop: Boolean(object.loop), seconds: Math.round(object.buffer?.duration ?? 0) });
      }
    });
    return found;
  });
  await info.attach("audio-in-play", { body: JSON.stringify(audio, null, 2), contentType: "application/json" });
  expect(audio.filter((sound) => sound.loaded && sound.loop)).toHaveLength(6);
  // The music and the sea breeze sound the same everywhere; the rest come from where they are.
  expect(audio.filter((sound) => !sound.positional)).toHaveLength(2);
  const stopped = await call(page, "set_play_mode", { mode: "edit" }, true);
  expect(stopped.ok, JSON.stringify(stopped.error)).toBe(true);
  await info.attach("console", { body: JSON.stringify(errors, null, 2), contentType: "application/json" });
  expect(errors.filter((message) => /shader|glsl|program|webgl|audio|decode|mp3|particle|gltf|model/i.test(message))).toEqual([]);
});
