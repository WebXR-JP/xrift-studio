import { SUNSET_WINDOW_RECIPE_MODELS } from "./sunset-window-recipe-models";
import {
  SUNSET_WINDOW_CROWS_MATERIAL_ASSET_ID,
  SUNSET_WINDOW_FLICKER_LAMP_MATERIAL_ASSET_ID,
  SUNSET_WINDOW_SUN_SHAFT_LIGHT_MATERIAL_ASSET_ID,
  SUNSET_WINDOW_SUN_SHAFT_MATERIAL_ASSET_ID,
} from "./sunset-window-shader-catalog";
import type { SceneRecipe, SceneRecipeCategory, SceneRecipePart } from "./scene-recipe-catalog";
import type { Vec3 } from "./scene-document";

/**
 * The things of the XRift world 「終わらない夕方の窓辺」 as 3D sets: the small
 * wooden hut with its window, its armchair and round table, and the scenery
 * the window looks out on -- a street lamp, a bus stop, a railway track, power
 * pylons, collapsed buildings and the far buildings of a sunken town.
 *
 * All of them share one shelf group, so the whole scenery can be browsed
 * together, while the category still says what each one is for. A set places
 * its model standing on the ground: what stood in the sea keeps the part that
 * was under water (a foundation, a root, a lowest floor), which goes below the
 * ground and is never lifted out of it. The hut and the two collapsed
 * buildings carry a Collider, because an avatar stands inside them. The street
 * lamp brings the light its lens gives, and the hut one light inside its
 * window: the world lights that room with light baked into it, which a plain
 * model does not carry, and without it the room lands pitch dark.
 */

const GROUP = "終わらない夕方の窓辺";
const SHARED_TAGS = [GROUP, "夕方", "廃墟", "沈んだ街", "sunset", "ruins"];

const NOTE_FURNITURE =
  "見た目だけの家具です。当たり判定は付いていません。座れるようにするには、Seatを追加してください。原点は床に触れる面の真ん中で、正面は+Zです。";
const NOTE_FAR =
  "遠くに置くための単純な形です。数百m離して置き、Fogでかすませると街の影になります。地面より6m以上下まで延びているので、水面や起伏のある地面に置いても足もとが浮きません。当たり判定は付いていません。";

type SunsetWindowLight = { name?: string; position: Vec3; color: string; intensity: number; distance: number };
/** A second model the set places beside its own, by the key of that model. */
type Companion = { key: string; name: string; position: Vec3 };

function round3(value: number): number {
  return Math.round(value * 1000) / 1000;
}

function modelOf(key: string) {
  const modelId = `sunsetWindow${key
    .split("-")
    .map((word) => word[0]!.toUpperCase() + word.slice(1))
    .join("")}`;
  const model = SUNSET_WINDOW_RECIPE_MODELS.find((entry) => entry.modelId === modelId);
  if (!model?.bounds) throw new Error(`Unknown sunset window model: ${modelId}`);
  return { modelId, bounds: model.bounds };
}

/**
 * A card camera for a tall thing, from where a person would stand: the
 * shelf's usual camera sits above its subject, which leaves a lamp post or a
 * building a thin line seen from the top. Only what stands above the ground
 * counts; the buried part is not in the picture. Far enough back that a wide
 * building keeps both its ends in the card.
 */
function uprightPreview(key: string, lift = 0): NonNullable<SceneRecipe["preview"]> {
  const { bounds } = modelOf(key);
  const height = bounds.max[1] + lift - Math.max(bounds.min[1] + lift, 0);
  const width = Math.max(bounds.max[0] - bounds.min[0], bounds.max[2] - bounds.min[2]);
  const distance = Math.max(height * 1.6, width * 1.6);
  const eye = Math.max(1.5, height * 0.65);
  return {
    cameraPosition: [round3(distance * 0.566), round3(eye), round3(distance * 0.824)],
    lookAtY: round3(height * 0.5),
  };
}

/**
 * A card camera for a small piece of furniture: the shelf's usual camera
 * keeps over two metres away, which leaves a side table a dark dot.
 */
function closePreview(key: string): NonNullable<SceneRecipe["preview"]> {
  const { bounds } = modelOf(key);
  const height = bounds.max[1];
  const width = Math.max(bounds.max[0] - bounds.min[0], bounds.max[2] - bounds.min[2]);
  const distance = Math.max(height, width) * 2.1;
  return {
    cameraPosition: [round3(distance * 0.566), round3(height * 1.15), round3(distance * 0.824)],
    lookAtY: round3(height * 0.5),
  };
}

function sunsetWindow(
  key: string,
  name: string,
  category: SceneRecipeCategory,
  description: string,
  note: string,
  options: {
    tags?: readonly string[];
    lights?: readonly SunsetWindowLight[];
    collider?: boolean;
    worldOnly?: boolean;
    /** The model's origin is at its middle (a window): lift it to stand on the ground. */
    hangs?: boolean;
    companions?: readonly Companion[];
    preview?: SceneRecipe["preview"];
  } = {},
): SceneRecipe {
  const { modelId, bounds } = modelOf(key);
  const lift = options.hangs ? round3(-bounds.min[1]) : 0;
  const lights = options.lights ?? [];
  const parts: SceneRecipePart[] = [
    {
      kind: "model",
      name,
      modelId,
      position: [0, lift, 0],
      rotation: [0, 0, 0],
      scale: [1, 1, 1],
      ...(options.collider ? { collider: "trimesh" as const } : {}),
    },
    ...(options.companions ?? []).map(
      (companion): SceneRecipePart => ({
        kind: "model",
        name: companion.name,
        modelId: modelOf(companion.key).modelId,
        position: companion.position,
        rotation: [0, 0, 0],
        scale: [1, 1, 1],
      }),
    ),
    ...lights.map(
      (light, index): SceneRecipePart => ({
        kind: "light",
        name: light.name ?? (lights.length > 1 ? `灯り ${index + 1}` : "灯り"),
        position: [light.position[0], round3(light.position[1] + lift), light.position[2]],
        light: {
          lightType: "point",
          color: light.color,
          intensity: light.intensity,
          distance: light.distance,
          decay: 2,
          castShadow: false,
        },
      }),
    ),
  ];
  return {
    id: `scene-recipe.sunset-window-${key}`,
    name,
    description,
    category,
    group: GROUP,
    tags: [...SHARED_TAGS, ...(options.tags ?? [])],
    projectKinds: options.worldOnly ? ["world"] : ["world", "item"],
    note,
    ...(options.preview ? { preview: options.preview } : {}),
    parts,
  };
}


// ------------------------------------------------------------------ 動くもの

/**
 * A model drawn by one of the world's shaders (sunset-window-shader-catalog.ts).
 * It casts no shadow: the shader draws it away from the file's shape (a
 * flock in the sky, a beam of light), and a shadow would come from there.
 */
function shaderModel(key: string, name: string, materialAssetId: string, slotNames?: readonly string[]): SceneRecipePart {
  return {
    kind: "model",
    name,
    modelId: modelOf(key).modelId,
    materialAssetId,
    ...(slotNames ? { materialSlotNames: slotNames } : { castShadow: false as const }),
    position: [0, 0, 0],
    rotation: [0, 0, 0],
    scale: [1, 1, 1],
  };
}

function movingSet(
  key: string,
  name: string,
  category: SceneRecipeCategory,
  description: string,
  note: string,
  parts: readonly SceneRecipePart[],
  options: { tags: readonly string[]; worldOnly?: boolean; preview?: SceneRecipe["preview"] },
): SceneRecipe {
  return {
    id: `scene-recipe.sunset-window-${key}`,
    name,
    description,
    category,
    group: GROUP,
    tags: [...SHARED_TAGS, ...options.tags],
    projectKinds: options.worldOnly ? ["world"] : ["world", "item"],
    note,
    ...(options.preview ? { preview: options.preview } : {}),
    parts,
  };
}

/** A sound of the world, placed where the world plays it (the hut's frame). */
function sound(name: string, audioId: string, position: Vec3, volume: number, spatial: boolean, refDistance?: number): SceneRecipePart {
  return {
    kind: "audio",
    name,
    position,
    audio: {
      audioId,
      autoplay: true,
      loop: true,
      volume,
      spatial,
      ...(spatial ? { refDistance: refDistance ?? 2.5, maxDistance: 400 } : {}),
    },
  };
}

const NOTE_WITH_HUT = "小屋と同じ位置に置くと、小屋に合います。";
const FLICKER_LENS = "道路の街灯 灯具の光";

export const SUNSET_WINDOW_RECIPES: readonly SceneRecipe[] = [
  // ------------------------------------------------------------------ 小屋と家具
  sunsetWindow(
    "hut",
    "窓のある小さな小屋",
    "structure",
    "内のり3.2m四方の木の小屋です。縦の羽目板と腰板の壁、板張りの床、屋根なりの天井に垂木と梁があり、木の窓が1つ開いています。外は風化した下見板と、錆びた波板の屋根です。",
    "扉はありません。中から始めるには、Spawn Pointを小屋の中に置いてください。床は原点から0.2m上にあります。Mesh Colliderを含むので、床と壁にそのまま当たります。窓の内側に、窓から差す夕方の光の代わりになるライトを1灯含みます。シーンの明かりで足りるときは消してください。コンクリートの土台は原点より1.4m下まで延びているので、水辺に置いて床を水面より高く上げても足もとが浮きません。",
    {
      tags: ["小屋", "建物", "部屋", "窓", "hut", "room"],
      collider: true,
      worldOnly: true,
      preview: uprightPreview("hut"),
      lights: [{ name: "窓からの光", position: [0, 1.7, 1.15], color: "#ffb074", intensity: 3, distance: 6 }],
    },
  ),
  sunsetWindow(
    "armchair",
    "木の肘掛け椅子",
    "furniture",
    "細い脚の木の肘掛け椅子です。座と背に、れんが色の布団が付いています。",
    NOTE_FURNITURE,
    { tags: ["椅子", "イス", "肘掛け", "chair"], preview: closePreview("armchair") },
  ),
  sunsetWindow(
    "side-table",
    "小さな丸い机",
    "furniture",
    "ろくろで挽いた1本脚の、小さな丸い机（直径30cm・高さ50cm）です。椅子の脇に置く大きさです。",
    "見た目だけの家具です。当たり判定は付いていません。原点は床に触れる面の真ん中です。",
    { tags: ["机", "テーブル", "サイドテーブル", "table"], preview: closePreview("side-table") },
  ),
  sunsetWindow(
    "wood-window",
    "木の窓",
    "structure",
    "幅1.5m・高さ1mの穴にはめる木の窓です。穴の内側の枠、窓台、ガラスの框、室内側の額縁と、外側の白い額縁と水切りが付いています。",
    "壁の穴にはめる窓です。置いたときは地面に立った形で出るので、壁の穴へ動かしてください。モデルの原点は穴の真ん中（壁の厚みの真ん中）で、外側が+Zです。厚み18cmほどの壁に合います。ガラスはほとんど透明です。当たり判定は付いていません。",
    {
      tags: ["窓", "窓枠", "ガラス", "window"],
      hangs: true,
      preview: uprightPreview("wood-window", round3(-modelOf("wood-window").bounds.min[1])),
    },
  ),
  // ------------------------------------------------------------------ 街
  sunsetWindow(
    "street-lamp",
    "道路の街灯",
    "light",
    "高さ6mの道路の街灯です。根巻きから立つ先細りの柱、点検口のふた、管理番号の札、道路の上へ曲がって延びる腕、灯具と光センサーまで作ってあります。灯具の下の板が光り、暖かい色のライトを1灯含みます。",
    "腕の延びる向きが+Zです。Bloomを有効にすると灯具の光がにじみます。根元は原点より20cm下まで延びています。当たり判定は付いていません。",
    {
      tags: ["街灯", "灯り", "照明", "道路", "lamp", "street light"],
      lights: [{ position: [0, 5.2, 1.66], color: "#ffbd75", intensity: 14, distance: 18 }],
      preview: uprightPreview("street-lamp"),
    },
  ),
  sunsetWindow(
    "bus-stop",
    "バス停の標識",
    "structure",
    "重りの台に立つバス停です。丸い標識と、色あせた時刻表が付いています。停留所の名前は架空の「なぎさ町二丁目」です。",
    "標識の表が+Zです。重りの台は原点より14cm下まで延びています。当たり判定は付いていません。",
    { tags: ["バス停", "標識", "時刻表", "道路", "bus stop"], preview: uprightPreview("bus-stop") },
  ),
  sunsetWindow(
    "bench",
    "バス停のベンチ",
    "furniture",
    "風化した板3枚の座と2枚の背に、錆びた鉄の脚を付けたベンチ（幅1.6m）です。",
    "見た目だけの家具です。当たり判定は付いていません。座れるようにするには、Seatを追加してください。脚は原点より12cm下まで延びていて、地面に埋まります。正面は+Zです。",
    { tags: ["ベンチ", "椅子", "bench"] },
  ),
  sunsetWindow(
    "rail-track",
    "線路",
    "structure",
    "狭軌（1067mm）の線路を、コンクリートの枕木8本ぶん（4.96m）に切った1区間です。レールの頭だけが磨かれ、腹と底は錆びています。",
    "線路は+Zの向きに延びます。4.96mずつずらして並べると、枕木の間隔のままつながります。原点は枕木の下の面の真ん中です。当たり判定は付いていません。",
    { tags: ["線路", "レール", "鉄道", "枕木", "rail", "track"] },
  ),
  // ------------------------------------------------------------------ 鉄塔と電線
  sunsetWindow(
    "pylon",
    "送電鉄塔",
    "structure",
    "高さ52mの送電鉄塔です。腕が左右に3段あり、先にがいしが下がっています。",
    "腕は±Xへ延び、電線は±Zの向きに張ります。電線は「送電線（鉄塔2基つき）」に入っています。部材が細いので、遠くでは線がちらつくことがあります。当たり判定は付いていません。",
    { tags: ["鉄塔", "送電", "電線", "pylon", "tower"], worldOnly: true, preview: { ...uprightPreview("pylon"), environment: true } },
  ),
  sunsetWindow(
    "pylon-broken",
    "折れた送電鉄塔",
    "structure",
    "途中で折れた送電鉄塔です。下の14mは傾いて残り、上は倒れて地面に横たわっています。",
    "倒れた上の部分は+Xへ27m延びます。根元は原点より1.5m下に沈んでいます。当たり判定は付いていません。",
    // From the stump's side, looking along the fallen top: it lies 27 m off
    // to +X, and the card looks at the origin, where the stump stands.
    { tags: ["鉄塔", "送電", "廃墟", "pylon", "tower"], worldOnly: true, preview: { cameraPosition: [-30, 10, 40], lookAtY: 5, environment: true } },
  ),
  sunsetWindow(
    "power-lines",
    "送電線（鉄塔2基つき）",
    "structure",
    "120m離れた送電鉄塔2基と、そのあいだにたるんで張った送電線です。線は片側の回線の電線3本と、架空地線1本です。",
    "鉄塔2基と送電線は別々のEntityです。線を延ばすには、送電線と鉄塔を複製してZへ120mずらしてください。反対側の回線にも張るには、送電線を複製してYの回転を180°にします。線は遠くで点線にならないよう、実物の2倍の太さにしてあります。当たり判定は付いていません。",
    {
      tags: ["電線", "送電線", "鉄塔", "power line", "wire"],
      worldOnly: true,
      companions: [
        { key: "pylon", name: "送電鉄塔 1", position: [0, 0, -60] },
        { key: "pylon", name: "送電鉄塔 2", position: [0, 0, 60] },
      ],
      // Seen from the side, where the sag of the lines between the two towers shows.
      preview: { cameraPosition: [165, 18, 0], lookAtY: 26, environment: true },
    },
  ),
  // ------------------------------------------------------------------ 崩れたビル
  sunsetWindow(
    "ruin-large",
    "崩れたビル（4階建て）",
    "structure",
    "片側が崩れ落ちた、鉄筋コンクリートの4階建て（幅13m）です。折れた床の縁から鉄筋が突き出し、割れずに残った窓ガラスがところどころにあります。屋上に錆びた給水タンク、足もとに崩れた塊があります。",
    "Mesh Colliderを含むので、1階を歩けます。階段はありません。もとは水に沈んだ建物で、柱と壁は原点より1m下から立っています。1階の窓は地面の高さから開いていて、出入り口になります。",
    { tags: ["ビル", "廃墟", "建物", "コンクリート", "building"], collider: true, worldOnly: true, preview: uprightPreview("ruin-large") },
  ),
  sunsetWindow(
    "ruin-small",
    "崩れたビル（2階建て）",
    "structure",
    "片側が崩れ落ちた、鉄筋コンクリートの2階建て（幅9.5m）です。折れた床の縁から鉄筋が突き出し、屋上に錆びた給水タンク、足もとに崩れた塊があります。",
    "Mesh Colliderを含むので、1階を歩けます。階段はありません。もとは水に沈んだ建物で、柱と壁は原点より1m下から立っています。1階の窓は地面の高さから開いていて、出入り口になります。",
    { tags: ["ビル", "廃墟", "建物", "コンクリート", "building"], collider: true, worldOnly: true, preview: uprightPreview("ruin-small") },
  ),
  // ------------------------------------------------------------------ 遠くの建物
  sunsetWindow(
    "far-housing",
    "遠くの団地",
    "structure",
    "水平線に置く団地の影（幅34m・高さ24m）です。屋上に階段室と水槽、崩れた角があります。",
    NOTE_FAR,
    { tags: ["遠景", "団地", "ビル", "建物", "skyline"], worldOnly: true, preview: uprightPreview("far-housing") },
  ),
  sunsetWindow(
    "far-tower",
    "遠くのビル",
    "structure",
    "水平線に置くビルの影（15m四方・高さ34m）です。屋上に階段室と水槽があります。",
    NOTE_FAR,
    { tags: ["遠景", "ビル", "建物", "skyline"], worldOnly: true, preview: uprightPreview("far-tower") },
  ),
  sunsetWindow(
    "far-chimney",
    "遠くの煙突",
    "structure",
    "水平線に置く煙突の影（高さ48m）です。先に鉄の輪が2本あります。",
    NOTE_FAR,
    { tags: ["遠景", "煙突", "工場", "skyline"], worldOnly: true, preview: uprightPreview("far-chimney") },
  ),
  sunsetWindow(
    "far-water-tower",
    "遠くの給水塔",
    "structure",
    "水平線に置く給水塔の影（高さ24m）です。1本の柱と4本の脚の上に、錆びた水槽がのっています。",
    NOTE_FAR,
    { tags: ["遠景", "給水塔", "水槽", "skyline"], worldOnly: true, preview: uprightPreview("far-water-tower") },
  ),
  sunsetWindow(
    "far-billboard",
    "遠くの屋上看板のビル",
    "structure",
    "水平線に置くビルの影（幅19m・高さ21m）です。屋上に、板の落ちた看板の骨組みが残っています。",
    NOTE_FAR,
    { tags: ["遠景", "ビル", "看板", "建物", "skyline"], worldOnly: true, preview: uprightPreview("far-billboard") },
  ),
  // ------------------------------------------------------------------ 動くもの
  movingSet(
    "crows",
    "カラスの群れ",
    "effect",
    "夕方の空を、ときどきカラスが1〜6羽で横切ります。羽ばたいては少し滑空し、遠いほど空の色にかすみます。1分半から2分に1回、窓の前の空を左から右へ、または右から左へ通ります。",
    `${NOTE_WITH_HUT}群れは小屋の窓の前、40〜85m先の空を通ります。時間だけで動くシェーダーなので、スクリプトは要りません。来る間隔、羽数の上限、高さ、距離、かすみの色はマテリアルで変えられます。群れは決まった間隔で来るので、置いてから最初の群れが通るまで2分ほどかかることがあります。`,
    [shaderModel("crows", "カラスの群れ", SUNSET_WINDOW_CROWS_MATERIAL_ASSET_ID)],
    {
      tags: ["カラス", "鳥", "空", "群れ", "crow", "bird"],
      worldOnly: true,
      preview: { cameraPosition: [0, 11, 115], lookAtY: 10.5, ground: false, background: "#d9875d" },
    },
  ),
  movingSet(
    "sun-shaft",
    "窓からの光の筋",
    "effect",
    "窓から差し込む夕日の光の筋と、その中を漂う小さなほこりです。光の中を通って見る長さだけ明るくなり、夕日の方を向くとほこりが光ります。",
    `${NOTE_WITH_HUT}小屋の窓から奥の壁まで届きます。ほかの部屋に使うときは窓に合わせて動かし、マテリアルの「光の筋の長さ」を奥の壁までにしてください。光の筋そのものは部屋を照らしません。`,
    [shaderModel("sun-shaft", "窓からの光の筋", SUNSET_WINDOW_SUN_SHAFT_MATERIAL_ASSET_ID)],
    {
      tags: ["光", "光の筋", "ほこり", "夕日", "light shaft", "dust"],
      preview: { cameraPosition: [-1.2, 1.7, -2.8], lookAtY: 1.4, ground: false },
    },
  ),
  movingSet(
    "sun-shaft-light",
    "窓からの光の筋（軽量版）",
    "effect",
    "窓からの光の筋の軽量版です。光の筋をなぞる回数とほこりの数を半分にしてあり、スマートフォンでも重くなりにくくなっています。",
    `${NOTE_WITH_HUT}見た目はふつうの版とほぼ同じで、光の筋が少し粗くなります。`,
    [shaderModel("sun-shaft", "窓からの光の筋", SUNSET_WINDOW_SUN_SHAFT_LIGHT_MATERIAL_ASSET_ID)],
    {
      tags: ["光", "光の筋", "ほこり", "夕日", "軽量版", "light shaft"],
      preview: { cameraPosition: [-1.2, 1.7, -2.8], lookAtY: 1.4, ground: false },
    },
  ),
  movingSet(
    "street-lamp-flicker",
    "点滅する街灯",
    "light",
    "道路の街灯と同じ形の、灯具が点滅する街灯です。ふだんは灯っていて、9秒ほどおきに1秒半ほど、ちらちらと点滅します。灯具のまわりに光のにじみが付きます。",
    "腕の延びる向きが+Zです。点滅するのは灯具の光とにじみで、下を照らすライトは点滅せず、ワールドと同じように、ふつうの街灯より暗く灯ったままです。当たり判定は付いていません。",
    [
      shaderModel("street-lamp", "点滅する街灯", SUNSET_WINDOW_FLICKER_LAMP_MATERIAL_ASSET_ID, [FLICKER_LENS]),
      shaderModel("lamp-halo", "街灯のにじみ", SUNSET_WINDOW_FLICKER_LAMP_MATERIAL_ASSET_ID),
      {
        kind: "light",
        name: "灯り",
        position: [0, 5.2, 1.66],
        light: { lightType: "point", color: "#ffbd75", intensity: 8.4, distance: 18, decay: 2, castShadow: false },
      },
    ],
    {
      tags: ["街灯", "灯り", "点滅", "道路", "lamp", "flicker"],
      preview: uprightPreview("street-lamp"),
    },
  ),
  // ------------------------------------------------------------------ 音
  movingSet(
    "bgm",
    "夕方の窓辺のBGM",
    "effect",
    "ワールドで流れるピアノの2曲です。1曲ずつ、少し間をおいて交互に流れます。どこにいても同じ大きさで聞こえます。",
    "置いたワールドを開くと流れ始めます。ワールドと同じく、曲の始まりと終わりはゆっくり大きく、小さくなります。音量はAudio Sourceで変えられます。",
    [sound("BGM", "sunsetWindowBgm", [0, 1.6, 0], 0.34, false)],
    { tags: ["BGM", "音楽", "ピアノ", "音", "music"], worldOnly: true },
  ),
  movingSet(
    "ambience",
    "夕方の窓辺の環境音",
    "effect",
    "ワールドの環境音です。小屋の中の静けさ、外を吹く海風、窓の外の風鈴、遠くのカモメ、鉄塔のきしみが鳴ります。",
    `${NOTE_WITH_HUT}風鈴は窓の外の左、カモメは前の海の上の高い所、鉄塔のきしみはワールドで傾いた鉄塔が立つ所（小屋から約130m先）で鳴り、近づくほど大きく聞こえます。鉄塔をほかの場所に置いたら、きしみもその近くへ動かしてください。海風はどこでも同じ大きさで聞こえます。`,
    [
      sound("小屋の中の静けさ", "sunsetWindowRoomTone", [0, 1.4, 0], 0.7, true, 1.6),
      sound("海風", "sunsetWindowBreeze", [0, 2.4, 3], 0.3, false),
      sound("風鈴", "sunsetWindowFurin", [1.7, 2.4, 2.1], 0.32, true),
      sound("遠くのカモメ", "sunsetWindowGulls", [0, 28, 60], 0.22, true),
      sound("鉄塔のきしみ", "sunsetWindowPylonCreak", [38, 16.8, 122], 0.38, true),
    ],
    { tags: ["環境音", "風鈴", "カモメ", "風", "音", "ambience"], worldOnly: true },
  ),
];
