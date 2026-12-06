import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";

const silence = readFileSync(new URL("./fixtures/otogura-silence.ogg", import.meta.url));

for (const kind of ["item", "world"] as const) {
  test(`built ${kind} shell runs a Node Graph when its Grabbable is held, used and put down`, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", error => errors.push(error.message));
    page.on("console", message => { if (message.type() === "error") errors.push(message.text()); });
    await page.goto("/e2e.html?scenario=ready");
    const manifest = await page.evaluate(async ({ kind, byteLength }) => {
      const url = "/e2e/runtime-shell-grab.fixture.ts";
      const fixture = await import(/* @vite-ignore */ url);
      return fixture.buildGrabRuntimeManifest(kind, byteLength) as string;
    }, { kind, byteLength: silence.byteLength });
    await page.route("**/xrift-runtime-shell/xrift-runtime.json", route => route.fulfill({ body: manifest, contentType: "application/json" }));
    await page.route("**/xrift-runtime-shell/*.ogg", route => route.fulfill({ body: silence, contentType: "audio/ogg" }));
    const result = await page.evaluate(async kind => {
      const url = "/e2e/runtime-shell-grab.fixture.ts";
      const fixture = await import(/* @vite-ignore */ url);
      return fixture.runGrabEventsInBuiltShell(kind);
    }, kind);

    // The graph listens for「使う」, so the published Grabbable offers it.
    expect(result.canUse).toBe(true);
    expect(result.before.emissive).toEqual([0, 0, 0]);
    expect(result.before.base).not.toEqual([1, 0, 0]);
    // The Audio Source does not start by itself, so only the graph starts it.
    expect(result.before.sound).toBe("pause");
    // Somebody else holding the object runs nothing on this screen.
    expect(result.whileOtherHolds).toEqual(result.before);
    expect(result.afterOtherReleases).toEqual(result.before);
    // The grab also starts the Entity's own Audio Source, which the graph never
    // names, and putting the object down stops it.
    expect(result.afterGrab).toEqual({ base: [1, 0, 0], emissive: [0, 0, 0], sound: "play" });
    expect(result.afterUseStart).toEqual({ base: [1, 0, 0], emissive: [0, 1, 0], sound: "play" });
    expect(result.afterUseEnd).toEqual({ base: [1, 0, 0], emissive: [0, 0, 0], sound: "play" });
    expect(result.afterRelease).toEqual({ base: [0, 0, 1], emissive: [0, 0, 0], sound: "stop" });
    expect(errors).toEqual([]);
  });
}
