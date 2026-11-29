import { HOUSE_RECIPE_MODELS } from "./house-recipe-models";
import type { SceneRecipe, SceneRecipeCategory, SceneRecipePart } from "./scene-recipe-catalog";
import type { Vec3 } from "./scene-document";

/**
 * The house of the XRift world 「私の住みたい家」 as 3D sets: the hut with its
 * door and windows, and everything in the room, each its own set so an author
 * can furnish a room of their own one thing at a time.
 *
 * All of them share one shelf group, so the whole house can be browsed
 * together, while the category still says what each one is for (家具, 火と灯り,
 * 建物). Nothing here has a Collider except the hut, which an avatar walks
 * into; the lamps bring the light their bulb gives.
 */

const GROUP = "私の住みたい家";
const SHARED_TAGS = [GROUP, "家", "部屋", "house", "room"];

const NOTE_FURNITURE =
  "見た目だけの家具です。当たり判定は付いていません。上に乗る・座るには、ColliderやSeatを追加してください。原点は床に触れる面の真ん中で、正面は+Zです。";
const NOTE_THING =
  "見た目だけの小物です。当たり判定や、持ち上げる機能は付いていません。原点は置いた面に触れる所の真ん中です。";
const NOTE_WALL =
  "壁に掛ける物です。置いたときは地面に立った形で出るので、壁の前へ動かしてください。モデルの原点は背面の真ん中、正面は+Zです。当たり判定は付いていません。";

type HouseLight = { position: Vec3; color: string; intensity: number; distance: number };

function round3(value: number): number {
  return Math.round(value * 1000) / 1000;
}

function modelOf(key: string) {
  const modelId = `house${key
    .split("-")
    .map((word) => word[0]!.toUpperCase() + word.slice(1))
    .join("")}`;
  const model = HOUSE_RECIPE_MODELS.find((entry) => entry.modelId === modelId);
  if (!model?.bounds) throw new Error(`Unknown house model: ${modelId}`);
  return { modelId, bounds: model.bounds };
}

/**
 * A card camera for a tall thing, from where a person would stand: the
 * shelf's usual camera sits above its subject, which leaves a bookshelf or a
 * window a thin line seen from the top.
 */
function uprightPreview(key: string): NonNullable<SceneRecipe["preview"]> {
  const { bounds } = modelOf(key);
  const height = bounds.max[1] - bounds.min[1];
  const width = Math.max(bounds.max[0] - bounds.min[0], bounds.max[2] - bounds.min[2]);
  const distance = Math.max(height * 1.5, width * 1.25);
  const eye = Math.max(1.5, height * 0.65);
  return {
    cameraPosition: [round3(distance * 0.566), round3(eye), round3(distance * 0.824)],
    lookAtY: round3(height * 0.5),
  };
}

function house(
  key: string,
  name: string,
  category: SceneRecipeCategory,
  description: string,
  note: string,
  options: {
    tags?: readonly string[];
    lights?: readonly HouseLight[];
    collider?: boolean;
    worldOnly?: boolean;
    preview?: SceneRecipe["preview"];
  } = {},
): SceneRecipe {
  const { modelId, bounds } = modelOf(key);
  // A thing that hangs (from a wall or the ceiling) has its origin above its
  // lowest point. Lift it so every set lands standing on the ground.
  const lift = round3(Math.max(0, -bounds.min[1]));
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
    ...lights.map(
      (light, index): SceneRecipePart => ({
        kind: "light",
        name: lights.length > 1 ? `灯り ${index + 1}` : "灯り",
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
    id: `scene-recipe.house-${key}`,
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

export const HOUSE_RECIPES: readonly SceneRecipe[] = [
  // ------------------------------------------------------------------ 建物
  house(
    "hut",
    "小屋（家の骨組み）",
    "structure",
    "漆喰の壁に亜鉛の板金の屋根をのせた、3.8×3mの小屋です。オークの床板と天井の梁、外へ開いた玄関の扉、虹とりんごの木のステンドグラスの窓が入っています。左に前の開いた物置が付いています。",
    "原点は部屋の床の真ん中（地面の高さ）です。Mesh Colliderを含むので、開いた扉から中へ入って歩けます。部屋の下の地面が床より高いと表示がちらつくので、地面の高さを合わせてください。扉の右の灯りと物置の電球に、ライトを2灯含みます。",
    {
      tags: ["小屋", "建物", "壁", "屋根", "ステンドグラス", "hut", "building"],
      collider: true,
      worldOnly: true,
      preview: uprightPreview("hut"),
      lights: [
        { position: [1.22, 1.82, 1.8], color: "#ffb46e", intensity: 2, distance: 5 },
        { position: [-3.175, 1.94, 0], color: "#ffc488", intensity: 1.5, distance: 4 },
      ],
    },
  ),
  house(
    "front-door",
    "玄関の扉（枠つき）",
    "structure",
    "木目の外開きの玄関の扉です。ダークブロンズの枠、敷居、サムターンの鍵、ドアクローザーまで付いています。",
    "閉まった形の扉です。開け閉めの機能は付いていません。原点は敷居の真ん中、外側が+Zです。開く扉にするには、ギミックの扉を参考にInteractivityを追加してください。",
    { tags: ["扉", "ドア", "玄関", "door"], preview: uprightPreview("front-door") },
  ),
  house(
    "stained-glass-rainbow",
    "ステンドグラスの窓（虹）",
    "structure",
    "虹のように渦を巻く、縦長のステンドグラスの窓（高さ約1.8m）です。鉄の枠と補強の丸棒、窓台が付いています。",
    "ガラスは半透明で、外の明るさを受けて少し光ります。壁の開口部に合わせて置いてください。モデルの原点は窓の真ん中、外側が+Zです。",
    { tags: ["窓", "ステンドグラス", "ガラス", "window", "stained glass"], preview: uprightPreview("stained-glass-rainbow") },
  ),
  house(
    "stained-glass-apple",
    "ステンドグラスの窓（りんごの木）",
    "structure",
    "りんごの木と太陽、小川を描いた、縦長のステンドグラスの窓（高さ約1.5m）です。鉄の枠と補強の丸棒、内と外の窓台が付いています。",
    "ガラスは半透明で、外の明るさを受けて少し光ります。壁の開口部に合わせて置いてください。モデルの原点は窓の真ん中、外側が+Zです。",
    { tags: ["窓", "ステンドグラス", "ガラス", "りんご", "window", "stained glass"], preview: uprightPreview("stained-glass-apple") },
  ),
  // ------------------------------------------------------------------ 家具
  house(
    "bookshelf",
    "本棚（本と小物つき）",
    "furniture",
    "高さ1.8mのオークの本棚です。架空の題名の本が50冊ほどと、多肉植物の小鉢、ポラロイド写真、雑誌のかごが並んでいます。",
    NOTE_FURNITURE,
    { tags: ["本棚", "本", "棚", "bookshelf", "books"], preview: uprightPreview("bookshelf") },
  ),
  house(
    "bed",
    "ベッド（羽毛布団とひざ掛け）",
    "furniture",
    "低いオークの枠のベッドです。白いシーツのマットレスに、ふっくらした羽毛布団と、からし色のニットのひざ掛けが掛かっています。",
    NOTE_FURNITURE,
    { tags: ["ベッド", "布団", "寝室", "bed"] },
  ),
  house(
    "nightstand",
    "ナイトテーブル",
    "furniture",
    "引き出しと開いた棚のある、低いオークのナイトテーブルです。上に多肉植物の小鉢、棚に本が2冊入っています。",
    NOTE_FURNITURE,
    { tags: ["ナイトテーブル", "サイドテーブル", "引き出し", "nightstand"] },
  ),
  house(
    "desk",
    "書き物机",
    "furniture",
    "幅1.1mの書き物机です。角の丸いオークの天板と、少し外へ開いた脚、右に引き出しがあります。",
    NOTE_FURNITURE,
    { tags: ["机", "デスク", "テーブル", "desk"] },
  ),
  house(
    "desk-chair",
    "木の椅子",
    "furniture",
    "背に縦の桟が3本ある、オークの木の椅子です。",
    NOTE_FURNITURE,
    { tags: ["椅子", "イス", "chair"] },
  ),
  house(
    "desk-wall-shelf",
    "壁の棚（農業の本と木箱）",
    "furniture",
    "壁に付ける小さなオークの棚です。鉄の受け金具に、表紙を見せた農業の本と木の小箱をのせています。",
    NOTE_WALL,
    { tags: ["棚", "壁", "本", "shelf"] },
  ),
  house(
    "kitchen-counter",
    "調理台（冷蔵庫と棚つき）",
    "furniture",
    "オークの天板の調理台です。小さな2ドアの冷蔵庫（買い物のメモと写真つき）と、鍋・玉ねぎのかご・水のボトルの入った開いた棚があります。",
    NOTE_FURNITURE,
    { tags: ["台所", "キッチン", "調理台", "冷蔵庫", "kitchen"] },
  ),
  house(
    "kitchen-wall-shelf",
    "台所の壁の棚（皿・マグ・瓶）",
    "furniture",
    "台所の壁の棚2段です。重ねた皿、どんぶり、マグ、コーヒー豆や小麦粉の瓶、表紙を見せた料理の本が並んでいます。",
    NOTE_WALL,
    { tags: ["台所", "キッチン", "棚", "食器", "kitchen"] },
  ),
  house(
    "rug",
    "裂き織りの敷物",
    "furniture",
    "裂き織りの敷物（1.5×1m）です。両端に房が付いています。",
    "床に敷く薄い敷物です。床と同じ高さに置くと表示がちらつくので、床から少し浮かせてください（モデルの厚みは6mmです）。原点は底の真ん中です。",
    { tags: ["敷物", "ラグ", "マット", "rug"] },
  ),
  house(
    "hat-rail",
    "帽子掛けと麦わら帽子",
    "furniture",
    "オークの横木に鉄のフックが3つ付いた掛け具と、赤いリボンの麦わら帽子です。",
    NOTE_WALL,
    { tags: ["帽子", "フック", "壁", "hat"] },
  ),
  house(
    "wall-clock",
    "壁の時計",
    "furniture",
    "木の縁の、丸い壁掛け時計です。",
    NOTE_WALL,
    { tags: ["時計", "壁", "clock"] },
  ),
  house(
    "calendar",
    "カレンダー",
    "furniture",
    "庭のテーブルの写真が付いた、壁掛けのカレンダーです。",
    NOTE_WALL,
    { tags: ["カレンダー", "壁", "calendar"] },
  ),
  // ------------------------------------------------------------------ 灯り
  house(
    "pendant-lamp",
    "天井の灯り",
    "light",
    "布の電線で下げた、ほうろうの傘の天井の灯りです。傘の中の電球が光り、暖かい色のライトを1灯含みます。",
    "天井から下げる灯りです。置いたときは地面に立った形で出るので、天井の下へ動かしてください。モデルの原点は電線の付け根の上の面です。Bloomを有効にすると電球の光がにじみます。",
    {
      tags: ["灯り", "照明", "ランプ", "電球", "lamp", "light"],
      lights: [{ position: [0, -0.46, 0], color: "#ffd2a0", intensity: 3, distance: 6 }],
    },
  ),
  house(
    "desk-lamp",
    "机の灯り",
    "light",
    "真鍮の台と腕に、緑のほうろうの傘を付けた机の灯りです。傘の中の電球が光り、ライトを1灯含みます。",
    "机の上に置く灯りです。Bloomを有効にすると電球の光がにじみます。当たり判定は付いていません。",
    {
      tags: ["灯り", "照明", "ランプ", "スタンド", "lamp", "light"],
      lights: [{ position: [0.008, 0.3, 0.098], color: "#ffcf96", intensity: 1.2, distance: 2.5 }],
    },
  ),
  // ------------------------------------------------------------------ 台所と朝ごはん
  house(
    "cassette-stove",
    "カセットコンロ",
    "furniture",
    "黒い塗装とステンレスの天板のカセットコンロです。つまみ、五徳、汁受け皿、ボンベのふた、注意のシールまで作り込んでいます。",
    NOTE_THING,
    { tags: ["コンロ", "ガスコンロ", "台所", "キッチン", "stove"] },
  ),
  house(
    "frying-pan",
    "フライパン（ベーコンと目玉焼き）",
    "furniture",
    "鉄のフライパンです。ベーコン3枚と目玉焼き2つが入っています。",
    NOTE_THING,
    { tags: ["フライパン", "料理", "朝ごはん", "ベーコン", "目玉焼き", "pan"] },
  ),
  house(
    "toaster",
    "トースター（食パン2枚）",
    "furniture",
    "クリーム色のポップアップトースターです。焼けた食パンが2枚のぞいています。",
    NOTE_THING,
    { tags: ["トースター", "パン", "台所", "toaster"] },
  ),
  house(
    "bread",
    "食パン（3枚ぶん）",
    "furniture",
    "3枚ぶんの食パンのかたまりです。切り口に細かな気泡があります。",
    NOTE_THING,
    { tags: ["パン", "食パン", "食べ物", "bread"] },
  ),
  house(
    "toast",
    "トースト",
    "furniture",
    "こんがり焼いたトーストの1枚です。",
    NOTE_THING,
    { tags: ["パン", "トースト", "食べ物", "toast"] },
  ),
  house(
    "breakfast",
    "朝ごはんの皿",
    "furniture",
    "白い皿に、バターをのせたトースト、目玉焼き、ベーコン2枚を盛った朝ごはんと、フォークです。",
    NOTE_THING,
    { tags: ["朝ごはん", "皿", "パン", "目玉焼き", "ベーコン", "食べ物", "breakfast"] },
  ),
  house(
    "egg-basket",
    "卵のかご",
    "furniture",
    "鉄のかごに入った、茶色い卵5つです。",
    NOTE_THING,
    { tags: ["卵", "かご", "台所", "egg"] },
  ),
  house(
    "mug",
    "コーヒーのマグ",
    "furniture",
    "紺色のマグカップです。中にコーヒーが入っています。",
    NOTE_THING,
    { tags: ["マグ", "カップ", "コーヒー", "mug"] },
  ),
  house(
    "apple-basket",
    "りんごのかご",
    "furniture",
    "籐のかごに入った、赤と黄色のりんごです。",
    NOTE_THING,
    { tags: ["りんご", "果物", "かご", "apple"] },
  ),
  // ------------------------------------------------------------------ 電化製品と机の上の物
  house(
    "laptop",
    "ノートパソコン",
    "furniture",
    "13インチのアルミのノートパソコンです。開いた画面にはワールドの編集画面が光って映り、キーには文字が入っています。",
    NOTE_THING,
    { tags: ["パソコン", "PC", "ノートパソコン", "laptop", "computer"] },
  ),
  house(
    "smartphone",
    "スマートフォン",
    "furniture",
    "角の丸いアルミの枠のスマートフォンです。画面を上にして置いた形です。",
    NOTE_THING,
    { tags: ["スマートフォン", "スマホ", "電話", "phone"] },
  ),
  house(
    "power-station",
    "ポータブル電源",
    "furniture",
    "生成りの箱型のポータブル電源です。残量の画面が光り、USBの口とコンセントが4口あります。",
    NOTE_THING,
    { tags: ["電源", "バッテリー", "power station"] },
  ),
  house(
    "notebook",
    "開いた帳面",
    "furniture",
    "手書きのメモと、ひよこの絵がある開いた帳面です。",
    NOTE_THING,
    { tags: ["ノート", "帳面", "メモ", "notebook"] },
  ),
  house(
    "pen-cup",
    "ペン立て",
    "furniture",
    "陶器のペン立てと、鉛筆・ペン4本です。",
    NOTE_THING,
    { tags: ["ペン", "鉛筆", "文房具", "pen"] },
  ),
];
