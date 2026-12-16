import { expect, test, type Page } from "@playwright/test";

// 送信処理は置き換え、APIキーや作品データを外部へ送らない。
async function openUploadOnPhone(page: Page, upload: string) {
  await page.setViewportSize({ width: 375, height: 667 });
  await page.route("**/src/lib/visual-editor/web-upload.ts*", (route) => {
    if (new URL(route.request().url()).searchParams.has("mobile-original")) return route.continue();
    return route.fulfill({
      contentType: "application/javascript",
      body: `export * from "/src/lib/visual-editor/web-upload.ts?mobile-original";
      export async function loadRuntimeShell() { return []; }
      export async function uploadVisualProjectFromWeb(options) {
        options.report({ stage: "uploading", label: "XRiftへワールドを送信しています", percent: 87, detail: "xrift-script-env-react.js" });
        ${upload}
      }`,
    });
  });
  await page.goto("/e2e.html?scenario=ready");
  await page.evaluate(async () => {
    const path = "/e2e/browser-api-key.fixture.tsx";
    const { React, createRoot, WebUploadDialog, createPrototypeProject, createBrowserProject } = await import(/* @vite-ignore */ path);
    const bundle = createPrototypeProject("world", "スマートフォン幅での公開");
    bundle.project.metadata.description = "公開画面の進捗と結果がスクロールせずに見えるかを確認します。";
    const projectPath = await createBrowserProject();
    const host = document.createElement("div");
    document.body.append(host);
    createRoot(host).render(React.createElement(WebUploadDialog, {
      bundle, projectPath, thumbnailRefreshKey: 0, thumbnailCaptureBusy: false,
      thumbnailCaptureError: null, onCaptureThumbnail() {}, onExport() {},
      onUploaded: async () => {}, onClose() {},
    }));
  });
  const dialog = page.getByRole("dialog", { name: "XRiftへ公開", exact: true });
  await dialog.getByLabel("XRift APIキー", { exact: true }).fill("fixture-key");
  await dialog.getByRole("button", { name: "ワールドをアップロード", exact: true }).click();
  return dialog;
}

test("狭い画面でも送信中の進捗と完了表示が画面内に見える", async ({ page }) => {
  const dialog = await openUploadOnPhone(page, `await new Promise((resolve) => { window.finishMobileUpload = resolve; });
        return { worldId: "fixture-world", versionNumber: 1 };`);
  await expect(dialog.getByRole("progressbar", { name: "公開の進捗" })).toBeInViewport();
  await expect(dialog.getByText("XRiftへワールドを送信しています")).toBeInViewport();
  await expect(dialog.getByText("xrift-script-env-react.js")).toBeInViewport();
  await page.waitForFunction(() => "finishMobileUpload" in window);
  await page.evaluate(() => (window as typeof window & { finishMobileUpload: () => void }).finishMobileUpload());
  await expect(dialog.getByText("XRiftへのファイル送信が完了しました")).toBeInViewport();
});

test("狭い画面でも送信後の注意が画面内に表示される", async ({ page }) => {
  const dialog = await openUploadOnPhone(page, `throw new Error("送信途中で接続が切れました");`);
  await expect(dialog.getByText("送信途中で接続が切れました")).toBeInViewport();
});
