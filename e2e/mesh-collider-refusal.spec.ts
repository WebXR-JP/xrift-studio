import { expect, test, type Page } from "@playwright/test";
import type { MeshColliderRefusalReport, MeshColliderRefusalScenario } from "./mesh-collider-refusal.fixture";

async function register(page: Page, scenario: MeshColliderRefusalScenario) {
  const uncaught: string[] = [];
  const logged: string[] = [];
  page.on("pageerror", error => uncaught.push(error.message));
  page.on("console", message => { if (message.type() === "error") logged.push(message.text()); });
  await page.goto("/e2e/mesh-collider-refusal.html");
  const report = await page.evaluate(async scenario => {
    const url = "/e2e/mesh-collider-refusal.fixture.tsx";
    const fixture = await import(/* @vite-ignore */ url);
    return fixture.registerMeshColliders(scenario);
  }, scenario) as MeshColliderRefusalReport;
  return { report, uncaught, logged };
}

test("Rapierが拒否した形状だけを外し、ワールドとほかのColliderは残す", async ({ page }) => {
  const { report, uncaught, logged } = await register(page, "refused-hull");
  expect(report.engineRefusesNeedle, "同梱のRapierが線のように細いメッシュのConvex Hullを拒否する").toBe(true);

  expect(report.worldFailure, "ワールド全体の境界まで届かない").toBeNull();
  expect(report.worldMounted).toBe(true);
  expect(uncaught).toEqual([]);

  // 箱のConvex Hullと床のTrimeshは登録され、細いメッシュの代わりの形状は入らない。
  expect(report.shapes).toEqual(["hull", "trimesh"]);
  expect(report.floorIsSolid).toBe(true);
  expect(report.floor.at(-1)).toEqual({ status: "ready" });

  // 作者にはPlayの開始前に理由を示す。
  expect(report.prop.at(-1)).toEqual({
    status: "error",
    message: "Convex Hull（凸包）を作れないメッシュがあります。線のように細いメッシュにはBox Colliderを使ってください",
  });
  expect(logged.some(text => text.includes("Mesh Colliderを物理空間に登録できませんでした"))).toBe(true);
});

test("登録の途中で起きた想定外のエラーも、その形状だけにとどめる", async ({ page }) => {
  const { report, uncaught } = await register(page, "registration-error");
  expect(report.worldFailure, "ワールド全体の境界まで届かない").toBeNull();
  expect(report.worldMounted).toBe(true);
  expect(report.shapes).toEqual(["trimesh"]);
  expect(report.floorIsSolid).toBe(true);
  expect(report.floor.at(-1)).toEqual({ status: "ready" });
  expect(report.prop.at(-1)).toEqual({ status: "error", message: "Mesh Colliderを物理空間に登録できませんでした: refused at registration" });
  // React Three Fiberは境界で止めたエラーもページへ通知する。ワールドは外れない。
  expect(uncaught.filter(message => !message.includes("refused at registration"))).toEqual([]);
});

test("物理エンジンの停止は隠さず、ワールドの境界へ渡す", async ({ page }) => {
  const { report } = await register(page, "engine-trap");
  expect(report.worldFailure).toEqual({ name: "RuntimeError", message: "unreachable" });
  expect(report.worldMounted).toBe(false);
});
