import { expect, test } from "@playwright/test";

test("the editor and built World switch Mirror reflections by screen size", async ({ page }) => {
  await page.goto("/e2e.html?scenario=ready");
  const fixture = await page.evaluate(async () => {
    const load = (path: string) => import(/* @vite-ignore */ path);
    const { createPrototypeProject } = await load("/src/lib/visual-editor/prototype-project.ts");
    const { createEmptyEntity } = await load("/src/lib/visual-editor/editor-session.ts");
    const { createXriftComponent } = await load("/src/lib/visual-editor/component-registry.ts");
    const { compileVisualProject } = await load("/src/lib/visual-editor/compiler/compile.ts");
    const bundle = createPrototypeProject("world", "Mirror");
    const added = createEmptyEntity({ ...bundle.scene, entities: {}, rootEntityIds: [] }, null, "Mirror");
    const mirror = createXriftComponent("xrift.mirror", { properties: { position: [0, 0, 0], size: [4, 2] } });
    added.scene.entities[added.entityId].components.push(mirror);
    const output = compileVisualProject({
      ...bundle, scenes: { [added.scene.sceneId]: added.scene },
    }, { outputMode: "classic-runtime" });
    if (!output.canStage || !output.runtimeManifestFile) throw new Error(JSON.stringify(output.diagnostics));
    return { mirror, manifest: output.runtimeManifestFile.content };
  });
  await page.route("**/xrift-runtime-shell/xrift-runtime.json", route =>
    route.fulfill({ body: fixture.manifest, contentType: "application/json" }));
  for (const mode of ["editor", "published"] as const) {
    const visibility = await page.evaluate(async ({ mode, mirror }) => {
      const load = (path: string) => import(/* @vite-ignore */ path);
      const m = await load("/e2e/vrm-mtoon-render.fixture.ts");
      const { OfficialXriftComponentRenderer } = await load("/src/components/visual-editor/OfficialXriftComponentRenderer.tsx");
      const T = m.THREE;
      m.extend(T);
      const renderer = new T.WebGLRenderer();
      const scene = new T.Scene();
      const camera = new T.PerspectiveCamera(50, 1, 0.1, 300);
      const root = m.createRoot(renderer.domElement);
      await root.configure({ gl: renderer, scene, camera, frameloop: "never",
        size: { width: 256, height: 256, top: 0, left: 0 } });
      const element = m.React.createElement;
      const content = mode === "editor"
        ? element(OfficialXriftComponentRenderer, { component: mirror })
        : element(m.Physics, { paused: true }, element(await m.loadBuiltShellWorld(location.origin + "/xrift-runtime-shell/remoteEntry.js")));
      const store = root.render(element(m.XRiftProvider, { baseUrl: location.origin + "/xrift-runtime-shell/" }, content));
      try {
        let reflector: (import("three").Object3D & { nestedFallback: import("three").Object3D }) | undefined;
        for (let attempt = 0; attempt < 200 && !reflector; attempt++) {
          scene.traverse((object: import("three").Object3D) => {
            if ("nestedFallback" in object && object.nestedFallback) reflector = object as NonNullable<typeof reflector>;
          });
          if (!reflector) await new Promise(resolve => setTimeout(resolve, 50));
        }
        if (!reflector) throw new Error("Official Mirror did not mount in " + mode);
        const mountedMirror = reflector;
        return [12, 120, 12].map(distance => {
          camera.position.z = distance;
          camera.updateMatrixWorld();
          store.getState().advance(performance.now(), false);
          return [mountedMirror.visible, mountedMirror.nestedFallback.visible];
        });
      } finally {
        root.unmount();
        renderer.dispose();
      }
    }, { mode, mirror: fixture.mirror });
    expect(visibility, mode).toEqual([[true, false], [false, true], [true, false]]);
  }
});
