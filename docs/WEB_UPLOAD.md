# ブラウザからのワールド・アイテム公開

ブラウザ版には、ワールドとアイテムを XRift へ直接送信する経路がある。パソコン・iPad・スマートフォンから同じ操作で公開を試せる。利用手順は [利用者向けガイド](./guide/publishing.md) にまとめている。ワールドの実送信と XRift 上でのシーン描画は確認済みである。アイテムについては SDK の送信先を隔離した E2E とビルド済みシェルの描画を検証しており、実サービスへの送信・審査・利用は別途確認する。

## 実装の場所

- 経路の分岐: `src/lib/visual-editor/upload.ts`
- ブラウザ実装: `src/lib/visual-editor/web-upload.ts`
- 公開画面: `src/preview/WebUploadDialog.tsx`
- ブラウザのプロジェクトと素材: `src/lib/browser-project-storage.ts`
- ランタイムシェル: `public/xrift-runtime-shell/`

ブラウザ版は作品ごとのビルドを行わず、事前ビルド済みのシェル、`xrift-runtime.json`、素材を組み合わせて公開する。共有シェルは Module Federation で `./World` と `./Item` を公開し、`XriftWorld` と `XriftItem` でマニフェストを描画する。描画・素材・シェーダーには編集画面および Play と同じランタイムアダプターを使う。ワールドの物理処理は `inherit`、アイテムは既存のアイテムアダプターと同じ既定値を使う。Skybox、IBL、Fog、Ambient Light、Shadow Map、Post Processing、カメラ、SpawnPoint のようにワールド全体へ効くシーン設定は `XriftWorld` だけが適用し、`XriftItem` は置き先のワールドの設定を変えない。送信には `@xrift/sdk` の `client.worlds.upload()` または `client.items.upload()` を使い、アイテムにはワールド専用の physics、camera、items を送らない。Tauri や公式 CLI は実行しない。スクリプトは作品ごとにビルドせず、ブラウザ上で JavaScript に変換したモジュールとして同梱する（[スクリプト](#スクリプト)）。

Interaction Trigger と Script は各 Entity の下へ `createPortal` で取り付け、操作の起点を `XriftRuntimeScope` で渡す。ワールドでは Scene 全体が起点になり、ほかの Entity や Fog などのシーン設定を操作できる。Graph で Skybox の画像を切り替える場合は、Graph が指定した画像をワールドに同梱し、切り替え先として `XriftSceneRuntime` に渡す。アイテムではアイテムの根が起点になり、置き先のワールドの Entity やシーン設定は変えない。取り付け方のルールは [実装ガイド](./AGENT_IMPLEMENTATION.md) の「Component・Graph・公開物」にまとめている。

ランタイムや `@xrift/world-components` を変更したときはシェルを再生成する。本番ビルドの実行条件は `AGENT.md` に従う。

```bash
node scripts/build-world-runtime-shell.mjs --out public/xrift-runtime-shell
node scripts/check-world-runtime-shell.mjs
```

`check-world-runtime-shell.mjs` は、シェルの契約とファイル構成に加えて、シェルのすべての JS ファイルが XRift のコード検査（`@xrift/code-security`）を通ることを確かめる。

## スクリプト

ブラウザにはバンドラーがないため、デスクトップ版がビルド時に行う二つの処理を公開時に行う。TypeScript を Play と同じ変換器で JavaScript にする処理と、ライブラリのインポートを同梱したモジュールへ向ける処理である。生成物には静的インポートだけを含め、`eval`、`Function`、動的インポートは使わない（[ビジュアルエディター設計 4.8](./VISUAL_EDITOR_ARCHITECTURE.md#48-scripting-script-asset--script-component)）。公開ワールドは直下のファイルしか配信しないため、どのファイルもワールドの直下に置く。

| ファイル | 用意する側 | 内容 |
| --- | --- | --- |
| `xrift-world-scripts.js` | シェル（空の一覧）、公開時に置き換え | スクリプト Asset の ID ごとのモジュール一覧。シェルの `./World` と `./Item` が静的にインポートする。 |
| `xrift-script-<hash>.js` | 公開時に生成 | スクリプト 1 件分のモジュール。許可されたインポート指定子だけを、次のライブラリ用モジュールへ書き換える。 |
| `xrift-script-lib-<名前>-<hash>.js` | 公開時に生成 | ライブラリ 1 件分の名前付きエクスポート。名前の一覧は、Play がスクリプトへ渡しているものと同じである。 |
| `xrift-script-env-<名前>.js` | シェル | ライブラリの名前空間。`three` や `react` などは、XRift のプレイヤーと共有しているインスタンスを Module Federation の `importShared` で受け取る。 |

- 実行には Play と同じ `XriftScriptHost` を使う。`xrift-runtime.json` のスクリプト Component が持つのは、スクリプト Asset の ID、プロパティ、明示参照、参照するテクスチャの読み込み設定だけで、コード本文は持たない。
- シェルが受け渡すライブラリは、シェルの生成時に `src/lib/visual-editor/scripting/specifiers.ts` の許可リストから決め、`shell-manifest.json` の `scriptModules` に記録する。シェルにないライブラリを使うスクリプトは、公開前に理由を示して止める。
- 子 Entity を包むスクリプト（`renderMode: "wrap"`）にも対応する。テンプレートの Vehicle と Seat がこれに当たる。Runtime JSON から組み立てた Entity は Three.js のオブジェクトなので、ランタイム（`packages/xrift-studio-runtime/src/react-three-fiber/index.tsx`）は包む対象の Entity ごとに、その Entity 自身の子オブジェクトを `official-wrapper-visual:<Entity ID>` のグループへまとめる。包むスクリプトの `Render` には、このグループと子孫 Entity の React 要素を `children` として渡し、Entity のグループへポータルで描画する。これで子 Entity は Play と同じく、親の公式 Component の React コンテキスト（運転席が使う `VehicleSlotContext` など）と Three.js の座標変換の両方を受け取る。この対応に合わせてランタイム契約を `2026-12-07-browser-script-wrappers-v1` に上げたため、古いシェルは公開前に拒否する。
- 送信前に、生成したモジュール（スクリプト、ライブラリ用モジュール、`xrift-world-scripts.js`）を、公式 CLI の `xrift check` と同じ `@xrift/code-security` で検査する（`src/lib/visual-editor/web-script-security.ts`）。拒否される書き方（`critical`）は `script-code-check-rejected` で公開を止め、確認が必要な書き方（`warnings`）は `script-code-check-review` の注意として示す。構文を解析できないモジュールは `script-code-check-failed` で止める。公開画面の「公開前のチェック」でも同じ生成と検査を行い（`src/lib/visual-editor/web-script-review.ts`）、問題を該当するスクリプト Asset と一緒に一覧にする。
- 検査ではスクリプトのモジュールを利用者のコードとして扱う。公式の検査はファイル名で扱いを決めるため、`xrift-script-*.js` を同梱ライブラリとみなして緩く判定する。デスクトップ版はスクリプトを `__federation_expose_World-*.js` に含め、利用者のコードとして検査を受けるので、ブラウザ版も同じ基準に合わせる。ワールドが宣言した `allowedCodeRules` は反映するが、`no-eval` のように XRift が許可しない規則は宣言しても止める。
- XRift Studio が生成するライブラリ用モジュールと一覧では、`_` や `$` で始まる変数名を使わない。公式の検査は、`_` や `$` で始まる長い変数名を難読化（`no-obfuscation`）とみなすためである。生成物全体がこの検査を通ることは `web-script-security.fixture.ts` で確かめている。
- 型検査は行わない。デスクトップ版はステージングのビルドで型エラーを見つけて公開を止めるが、ブラウザ版は Play と同じく型を確かめずに変換する。

## 制約と未確認事項

| 項目 | 確認内容 |
| --- | --- |
| CORS | [Issue #12](https://github.com/WebXR-JP/xrift-studio/issues/12) への開発元対応後、2026-09-24 に localhost のブラウザから SDK の署名付き URL を含む送信を完了した。GitHub Pages オリジンから API への OPTIONS も通る。GitHub Pages 上からの実送信は別途確認する。 |
| 素材 | ブラウザの素材は IndexedDB に保存する。公開時に `readBrowserFile` で必要なファイルを読み込み、送信したファイルが XRift 上でも読み込めるか確認する。 |
| スクリプト | 2026-12-07 に、回転スクリプト付きアイテムを SDK の送信先を隔離した E2E で送信し、公開された `./Item` でスクリプトが動くことを確認した。Vehicle と運転席の Seat を持つワールドも同じ方法で送信し、公開された `./World` で運転席が Vehicle の ID を受け取り、操縦入力で車体と座席が一緒に動くことを確かめた。`eval` を含むスクリプトは公開前のチェックで止まり、送信されないことも確認した。回転、UIKit Panel、Vehicle、Seat のスクリプトを持つワールドの生成物では、回転・UIKit の文字描画・運転席の登録を確かめ、公式 CLI 0.26.0 の `check` で 50 個の JS ファイルすべてが APPROVE となった。実サービスへの送信・審査・動作は未確認。 |
| アイテム | `./Item` を同梱し、SDK のアイテム用作成・署名付き URL 取得・ファイル送信・完了経路を使う。新規送信後の Item ID は制作データに保存し、再読み込み後も同じアイテムを更新する。2026-10-13 に GLSL 付きアイテムの生成物を公式 CLI 0.25.0 の `check item` で検査し、34 個の JS ファイルすべてが APPROVE となった。実サービスへの送信・審査・利用は未確認。 |
| シェルの再利用 | Module Federation のリモート名を複数ワールドで共用できるか、公開先での確認が必要。シェルが読む `xrift-runtime.json` はアップロード先ワールドの直下に置く。 |
| 公開結果 | SDK の `upload()` は送信結果の ID を返すが、後続の審査状態までは返さないため、送信完了を「再生可能」とは表示しない。2026-09-24 の実機試験では権限宣言、Federation の直接参照ファイル、Vite が返した HTML の混入を順に修正した。v8 は XRift 側で審査通過・使用中となり、`xrift-runtime.json`、モデル、テクスチャ、DRACO / KTX2 の応答とシーン描画を確認した。その後の Collider 修正は別途再送と衝突確認が必要。URL を推測せず、結果不明の送信は即座に繰り返さない。 |
| 送信保留 | 外部送信の前に IndexedDB の `settings` へ作品ごとの保留状態を保存し、作成された公開先 ID も記録する（認証情報は含めない）。送信結果が不明なまま終わった場合は画面を閉じたり再読み込みしたりしても保留を維持し、XRift 側で確認してから解除する。401 / 403 でも、公開先作成後やファイル送信開始後の失敗では再送を許可しない。送信と公開結果の保存が完了した場合、または送信前に確定して拒否された場合のみ保留を解除する。 |

シェルの生成・取得、JSON とファイルの組み立て、進捗・失敗表示、API へのファイル送信、XRift 側でのシーン描画は確認済みである。シェルのファイルは送信前に HTML 応答を拒否し、マニフェストの SHA-256 バージョンと照合する。

## 認証

XRift の [設定画面](https://app.xrift.net/settings) で、ワールド用の `write:worlds` またはアイテム用の `write:items` 権限付き API キーを発行し、公開画面で入力する。XRift Studio はキーをプロジェクト、IndexedDB、`localStorage`、ログへ保存しない。公開画面には作品の種別に合った権限名を表示し、401 / 403 のエラー時も同じ権限を案内する。

対応ブラウザでは、送信完了画面でユーザーが「APIキーをブラウザに保存」を押したときにパスワード管理機能へ保存を依頼する。保存 API はユーザーがブラウザの確認を承諾する前に完了する場合があるため、その直後にキー選択は呼び出さない。ブラウザ側で保存を終えてから、ユーザーが「保存済みキーを確認」を押して読み戻し、今回送信に使ったキーと一致した場合だけ「保存済み」と表示する。確認の取り消し、読み取り失敗、別のキーの選択時にはキーを保持し、確認または「保存をもう一度依頼」をやり直せるようにする。

ブラウザは初回から無操作で資格情報を渡すとは限らないため、次回の公開時は「保存済みキーを選ぶ」からも読み込めるようにしている。保存はサイトのオリジン単位で行われ、端末間同期はブラウザの設定に従う。

キーは公開画面を開いている間だけメモリ上に保持し、閉じると破棄する。ブラウザの資格情報 API に対応していない場合は、手入力またはブラウザの自動入力を使う。トークンの接頭辞だけで有効性やスコープを判定せず、サーバーから返る 401 / 403 をそのまま伝える。

[Public API v1 の資料](https://docs.xrift.net/public-api/v1) は API キーの認証方法を説明しているが、確認時点のスコープ表には読み取り権限しか載っていない。ここでの公開は Public API v1 の一覧取得ではなく、SDK 0.2.0 の `client.worlds.upload()` と `client.items.upload()` を使うため、資料の表だけで公開権限の有無を判断しない。設定画面でアイテム用の権限を発行できない場合は、実サービスの対応状況を確認する。

## 再開時の判断

CORS と素材の読み取り経路を確認したうえで、実際の API キーを使う試験は既存作品と分離したテスト作品で行う。直接送信が成立しない場合は、プロジェクトを書き出してデスクトップ版から公開する。認証情報を扱う中継サーバーは採用していないため、将来追加する場合は認証と運用の設計を別途行う。

表示の調査では、ブラウザの開発者ツールの Network タブで `xrift-runtime.json` の取得先を確認する。シェルは `import.meta.url` を基準に、作品自身の保存先からマニフェストを読み込む。
