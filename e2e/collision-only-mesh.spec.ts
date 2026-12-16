import { expect, test, type Page } from "@playwright/test";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import type { XriftMcpEditorResponse } from "../src/lib/tauri";
import type { LiveEntityReport, PublishedWallReport } from "./collision-only-mesh.fixture";

const NOTE = "Mesh Rendererがオフなので描画されませんが、形状はMesh Colliderの衝突判定に使われます。";
const NO_SHAPE = "Mesh Colliderの形状に使うMesh Rendererがありません";
/** The mesh node of the fixture Model, named in collision-only-mesh.fixture.tsx. */
const MODEL_NODE = "モデルの足場";

async function call(page: Page, tool: string, args: Record<string, unknown> = {}, fresh = false): Promise<XriftMcpEditorResponse> {
  return page.evaluate(async ({ tool, args, fresh }) => {
    const invoke = Reflect.get(window, "__XRIFT_RELEASE_E2E_CALL__");
    const context = fresh ? (await invoke("get_editor_context")).result : {};
    return invoke(tool, { ...(fresh ? { projectId: context.projectId, sceneId: context.sceneId, expectedRevision: context.revision } : {}), ...args });
  }, { tool, args, fresh });
}

async function write(page: Page, tool: string, args: Record<string, unknown> = {}): Promise<Record<string, unknown>> {
  const response = await call(page, tool, args, true);
  expect(response.ok, `${tool}: ${JSON.stringify(response.error)}`).toBe(true);
  return response.result!;
}

async function box(page: Page, name: string, position: [number, number, number], scale: [number, number, number]) {
  const entityId = (await write(page, "create_primitive", { shape: "box", position })).entityId as string;
  await write(page, "rename_entity", { entityId, name });
  await write(page, "update_transform", { entityId, scale });
  return entityId;
}

async function component(page: Page, entityId: string, type: string) {
  const result = (await call(page, "get_entity_components", { entityId })).result as { components: { id: string; type: string; enabled: boolean }[] };
  return result.components.find(candidate => candidate.type === type && candidate.enabled)!;
}

/** One report per mounted view: the Scene View while editing, the Play window while playing. */
async function views(page: Page, entityIds: string[]): Promise<Record<string, LiveEntityReport>[]> {
  return page.evaluate(async entityIds => {
    const url = "/e2e/collision-only-mesh.fixture.tsx";
    const fixture = await import(/* @vite-ignore */ url);
    return fixture.liveEntityReports(entityIds);
  }, entityIds);
}

test("オフにしたMesh Rendererは編集中だけ線で見え、PlayではMesh Colliderの形状としてだけ働く", async ({ page }, testInfo) => {
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/e2e.html?scenario=ready");
  await expect(page.getByRole("button", { name: /新規プロジェクト/ })).toBeVisible();
  // An empty world whose Assets hold a Model that went through the import of a GLB.
  const prepared = await page.evaluate(async () => {
    const url = "/e2e/collision-only-mesh.fixture.tsx";
    const fixture = await import(/* @vite-ignore */ url);
    return fixture.prepareImportedModelProject() as Promise<{ projectPath: string; modelAssetId: string }>;
  });
  const opened = await call(page, "open_project", { path: prepared.projectPath });
  expect(opened.ok, JSON.stringify(opened.error)).toBe(true);
  const hierarchy = page.getByRole("tree", { name: "シーンのEntity階層" });
  await expect(hierarchy).toBeVisible();

  // Three platforms above the floor. All of them stop being drawn; the first two keep a Mesh Collider.
  const wallId = await box(page, "見えない足場", [-2.5, 2, -2], [2, 0.2, 2]);
  await write(page, "set_mesh_collision", { entityId: wallId, action: "add" });
  // Placing an imported Model gives its mesh node an Entity with a Mesh Renderer and a Mesh Collider.
  const modelId = (await write(page, "place_asset", { assetId: prepared.modelAssetId, position: [0, 2, -2] })).entityId as string;
  const listed = (await call(page, "list_entities")).result as { entities: { id: string; name: string; parentId: string | null; components: { type: string; enabled: boolean; shape?: string }[] }[] };
  const node = listed.entities.find(entity => entity.parentId === modelId)!;
  expect(node.name).toBe(MODEL_NODE);
  expect(node.components.filter(part => part.enabled).map(part => part.type === "collider" ? `${part.shape} collider` : part.type)).toEqual(["transform", "mesh", "mesh collider"]);
  const ghostId = await box(page, "形状のない足場", [2.5, 2, -2], [2, 0.2, 2]);
  await write(page, "set_mesh_collision", { entityId: ghostId, action: "remove" });
  await write(page, "update_component", { entityId: ghostId, componentId: (await component(page, ghostId, "mesh")).id, patch: { enabled: false } });
  // A box dropped onto each platform shows what Play really collides with. CCD keeps the outcome independent of the
  // frame rate: Play advances physics by the whole frame time, so a box that falls during one slow frame would
  // otherwise jump past a thin platform, drawn or not.
  const probes: string[] = [];
  for (const x of [-2.5, 0, 2.5]) {
    const probeId = await box(page, `落とす箱 ${x}`, [x, 4, -2], [0.4, 0.4, 0.4]);
    await write(page, "update_component", { entityId: probeId, componentId: (await component(page, probeId, "collider")).id, patch: { bodyType: "dynamic", ccd: true } });
    probes.push(probeId);
  }

  // The author switches the drawing off in the Inspector, where the Mesh Collider sits beside it.
  const hide = async (name: string) => {
    await hierarchy.getByRole("button", { name: new RegExp(`^${name}、`) }).click();
    await page.getByRole("checkbox", { name: "Mesh Rendererを無効にする" }).click();
    await expect(page.getByRole("checkbox", { name: "Mesh Rendererを有効にする" })).toBeVisible();
    await expect(page.getByText(NOTE, { exact: true })).toBeVisible();
  };
  const lines = { kept: 1, wireframes: 1, surfaces: 0 };
  const nothing = { kept: 1, wireframes: 0, surfaces: 0, drawn: [] };

  // Selected: the shape is drawn as one set of lines, never as a surface. The platform without a Collider leaves nothing behind.
  await hide("見えない足場");
  await expect.poll(async () => (await views(page, [wallId, ghostId]))[0]).toMatchObject({
    [wallId]: lines,
    [ghostId]: { kept: 0, drawn: [] },
  });
  await testInfo.attach("invisible-wall-selected", { body: await page.screenshot(), contentType: "image/png" });
  // The same for the mesh of the imported Model, and the platform that is no longer selected draws nothing.
  await hide(MODEL_NODE);
  await expect.poll(async () => (await views(page, [wallId, node.id]))[0]).toMatchObject({ [node.id]: lines, [wallId]: nothing });
  await testInfo.attach("invisible-model-node-selected", { body: await page.screenshot(), contentType: "image/png" });

  const inspection = (await call(page, "inspect_colliders", { entityIds: [wallId, node.id] })).result as { inspection: { diagnostics: unknown[]; meshColliderCount: number } };
  expect(inspection.inspection).toMatchObject({ diagnostics: [], meshColliderCount: 2 });

  // Neither selected: nothing of them is drawn.
  await hierarchy.getByRole("button", { name: /^形状のない足場、/ }).click();
  await expect.poll(async () => (await views(page, [wallId, node.id]))[0]).toEqual({ [wallId]: nothing, [node.id]: nothing });

  // Collider編集 shows every Collider's shape, selected or not.
  const displayMode = page.getByLabel("シーン表示モード");
  if (!(await displayMode.isVisible())) await page.getByRole("button", { name: "表示と診断の設定" }).click();
  await displayMode.selectOption("colliders");
  await expect.poll(async () => (await views(page, [wallId, node.id]))[0]).toMatchObject({ [wallId]: lines, [node.id]: lines });
  await expect(page.getByText("Collider専用編集", { exact: true })).toBeVisible();
  await expect(page.getByText(NO_SHAPE)).toHaveCount(0);
  await testInfo.attach("invisible-wall-collider-mode", { body: await page.screenshot(), contentType: "image/png" });
  await displayMode.selectOption("scene");

  await write(page, "set_play_mode", { mode: "play" });
  // The boxes over the two kept shapes land on them; the third falls through to the floor. No view draws a platform.
  const landed = async () => {
    const reports = await views(page, [wallId, node.id, ghostId, ...probes]);
    const playing = reports.find(report => probes.every(probe => report[probe]?.drawn.length));
    if (!playing) return null;
    const height = (probe: string) => playing[probe]!.drawn[0]!;
    return {
      onWall: Math.abs(height(probes[0]!) - 2.3) < 0.05,
      onModel: Math.abs(height(probes[1]!) - 2.3) < 0.05,
      throughGhost: height(probes[2]!) < 1,
      platformsDrawn: reports.flatMap(report => [wallId, node.id, ghostId].flatMap(id => report[id]?.drawn ?? [])).length,
    };
  };
  const resting = { onWall: true, onModel: true, throughGhost: true, platformsDrawn: 0 };
  await expect.poll(landed, { timeout: 90_000 }).toEqual(resting);
  // Resting, not passing by.
  await page.waitForTimeout(1_000);
  expect(await landed()).toEqual(resting);
  await testInfo.attach("invisible-wall-play", { body: await page.screenshot(), contentType: "image/png" });

  await write(page, "set_play_mode", { mode: "edit" });
  expect(errors).toEqual([]);
});

test("公開コードとランタイムシェルでも、オフにしたMesh RendererはMesh Colliderの形状としてだけ働く", async ({ page }, testInfo) => {
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("console", message => { if (message.type() === "error") errors.push(message.text()); });
  const metricsPath = process.env.XRIFT_E2E_FONT_METRICS_PATH;
  if (metricsPath) await page.route("https://public.xrift.net/fonts/msdf/NotoSansJP/metrics.json?v=3", route => route.fulfill({ contentType: "application/json", path: metricsPath }));
  await page.goto("/e2e/collision-only-mesh.html");

  // One unit box per column, a primitive or the mesh of an imported Model. `drawn` and
  // `modelDrawn` are the controls: the same two, drawn as usual, each with a Mesh Collider.
  const columns = { plain: -6, body: -4, dynamic: -2, model: 0, ghost: 2, drawn: 4, modelDrawn: 6 };
  const compiled = await page.evaluate(async columns => {
    const load = (file: string) => import(/* @vite-ignore */ file);
    const [{ createPrototypeProject }, d, actions, { normalizeMaterialProperties }, { compileVisualProject }, { instantiateSceneAsset }, fixture] = await Promise.all([
      load("/src/lib/visual-editor/prototype-project.ts"), load("/src/lib/visual-editor/scene-document.ts"),
      load("/src/lib/visual-editor/mesh-collision-actions.ts"), load("/src/lib/visual-editor/asset-manifest.ts"),
      load("/src/lib/visual-editor/compiler/compile.ts"), load("/src/lib/visual-editor/asset-placement.ts"),
      load("/e2e/collision-only-mesh.fixture.tsx"),
    ]);
    const bundle = createPrototypeProject("world", "Collision-only mesh");
    const material = structuredClone(Object.values(bundle.assets.assets).find((asset: any) => asset.kind === "material")) as any;
    Object.assign(material, { id: "material-collision-only", name: "Unlit blue", properties: normalizeMaterialProperties({ color: "#3b82f6", extensions: { KHR_materials_unlit: {} } }) });
    bundle.assets.assets[material.id] = material;
    // The Model goes through the import of a GLB, as an author's own file does.
    const imported = await fixture.importBoxModel(bundle.assets, [1, 1, 1], new Map());
    const assets = imported.assets;
    let scene = { ...bundle.scene, entities: {}, rootEntityIds: [] };
    const ids: Record<string, string> = {};
    for (const [name, x] of Object.entries(columns)) {
      if (name.startsWith("model")) {
        // Placing the Model gives its mesh node an Entity with a Mesh Renderer and a Mesh Collider.
        const placed = instantiateSceneAsset(scene, assets, bundle.prefabs, imported.modelAssetId, { position: [x, 0.5, 0] });
        if (!placed.placed) throw new Error(placed.reason);
        scene = placed.scene;
        ids[name] = (Object.values(scene.entities) as any[]).find(entity => entity.parentId === placed.entityId).id;
      } else {
        const placed = d.addBuiltinPrimitiveEntity(scene, assets, "builtin-primitive/box", material.id, [x, 0.5, 0]);
        scene = placed.scene; ids[name] = placed.entityId;
      }
    }
    const asPlaced = (scene.entities[ids.model!] as any).components.map((part: any) => part.type === "collider" ? `${part.shape} collider` : part.type);
    const edit = (name: string, change: (components: any[]) => any[]) => {
      const entity = scene.entities[ids[name]!] as any;
      scene = { ...scene, entities: { ...scene.entities, [entity.id]: { ...entity, name, components: change(entity.components) } } };
    };
    const withoutColliders = (components: any[]) => components.filter(candidate => candidate.type !== "collider");
    const meshOff = (components: any[]) => components.map(candidate => candidate.type === "mesh" ? { ...candidate, enabled: false } : candidate);
    // The Collider an Entity gets from the Inspector's 「固定Mesh Colliderにする」.
    for (const name of ["body", "dynamic", "drawn"]) scene = actions.setMeshCollision(scene, ids[name]!, "add");
    edit("plain", components => [...meshOff(withoutColliders(components)), d.createMeshColliderComponent("plain-collider", { meshMode: "trimesh", bodyType: "fixed" })]);
    edit("body", meshOff);
    edit("dynamic", components => meshOff(components).map(candidate =>
      candidate.type === "rigid-body" ? { ...candidate, bodyType: "dynamic" }
        : candidate.type === "collider" && candidate.shape === "mesh" ? { ...candidate, meshMode: "convex" } : candidate));
    edit("model", meshOff);
    edit("ghost", components => meshOff(withoutColliders(components)));
    edit("drawn", components => components);
    edit("modelDrawn", components => components);
    scene.settings.skybox.enabled = false;
    scene.settings.skybox.iblEnabled = false;
    scene.settings.postprocessing.enabled = false;
    scene.settings.postprocessing.hdr.enabled = false;
    scene.settings.postprocessing.exposure = 1;
    scene.settings.fog.enabled = false;
    const compile = (outputMode: string) => compileVisualProject({ project: bundle.project, scenes: { [scene.sceneId]: scene }, assets, prefabs: bundle.prefabs }, { outputMode });
    const jsx = compile("classic-jsx"), runtime = compile("classic-runtime");
    const blocking = [...jsx.diagnostics, ...runtime.diagnostics].filter((diagnostic: any) => diagnostic.severity === "blocking");
    if (!jsx.canStage || !runtime.canStage || !runtime.runtimeManifestFile) throw new Error(JSON.stringify(blocking));
    /** Where a publication puts its copy of the Model file. */
    const copied = (output: any) => {
      const copy = output.assetCopyPlan.find((entry: any) => entry.assetId === imported.modelAssetId);
      if (!copy?.supportedByCompiler) throw new Error("The Model is not part of the publication");
      return copy.targetRelativePath as string;
    };
    return {
      files: jsx.overlayFiles.map((file: any) => ({ relativePath: file.relativePath, content: file.content })),
      manifest: runtime.runtimeManifestFile.content as string,
      warnings: [...jsx.diagnostics, ...runtime.diagnostics].map((diagnostic: any) => diagnostic.code as string),
      model: { asPlaced, stored: imported.stored as string, jsx: copied(jsx), runtime: copied(runtime) },
    };
  }, columns);
  expect(compiled.model.asPlaced).toEqual(["transform", "mesh", "mesh collider"]);
  // Neither compiler finds a Mesh Collider without a shape, and the runtime leaves none of them out.
  expect(compiled.warnings.filter(code =>
    ["mesh-collider-without-local-mesh", "rigid-body-shape-missing", "runtime-component-metadata-only"].includes(code))).toEqual([]);

  const output = path.resolve("node_modules/.cache/xrift-studio/collision-only-mesh");
  const save = async (relativePath: string, content: string | Buffer) => {
    const target = path.resolve(output, relativePath);
    expect(path.relative(output, target).startsWith(".."), relativePath).toBe(false);
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, content);
  };
  for (const file of compiled.files) await save(file.relativePath, file.content);
  // Each publication names its copy of the Model its own way; both get the file the import stored.
  const model = Buffer.from(compiled.model.stored.slice(compiled.model.stored.indexOf(",") + 1), "base64");
  await save(compiled.model.jsx, model);
  await page.route(`**/xrift-runtime-shell/${path.basename(compiled.model.runtime)}`, route => route.fulfill({ body: model, contentType: "model/gltf-binary" }));
  await page.route("**/xrift-runtime-shell/xrift-runtime.json", route => route.fulfill({ body: compiled.manifest, contentType: "application/json" }));

  const reports: PublishedWallReport[] = [];
  for (const mode of ["jsx", "shell"] as const) {
    try {
      reports.push(await page.evaluate(async ({ mode, columns }) => {
        const url = "/e2e/collision-only-mesh.fixture.tsx";
        const fixture = await import(/* @vite-ignore */ url);
        return fixture.measurePublishedWalls(mode, columns, 6);
      }, { mode, columns }));
    } catch (error) { throw new Error(`${mode}: ${String(error)}\nBrowser errors: ${JSON.stringify(errors)}`); }
  }
  await testInfo.attach("published-invisible-walls", { body: JSON.stringify(reports, null, 2), contentType: "application/json" });
  for (const report of reports) {
    expect(report.error, report.mode).toBe(0);
    // Six shapes: the four kept from a Mesh Renderer that is off, and the two controls.
    expect(report.colliders, report.mode).toBe(6);
    for (const name of ["plain", "body", "dynamic", "model"] as const) {
      expect(report.columns[name], `${report.mode} ${name}`).toEqual({ solid: true, top: 1, pixels: 0 });
    }
    expect(report.columns.ghost, `${report.mode} ghost`).toEqual({ solid: false, top: null, pixels: 0 });
    for (const name of ["drawn", "modelDrawn"] as const) {
      expect(report.columns[name], `${report.mode} ${name}`).toMatchObject({ solid: true, top: 1 });
      expect(report.columns[name]!.pixels, `${report.mode} ${name}`).toBeGreaterThan(500);
    }
    // The four shapes are mounted, and none of them is drawn.
    expect(report.shapes.kept, report.mode).toBeGreaterThanOrEqual(4);
    expect(report.shapes.drawn, report.mode).toBe(0);
  }
  expect(errors).toEqual([]);
});
