import type { BuiltinRecipeModelDefinition } from "./builtin-recipe-models";

/**
 * The things of the XRift world 「終わらない夕方の窓辺」, one model a thing: the
 * small wooden hut with its window, the armchair and the round table inside
 * it, and what the window looks out on -- a street lamp, a bus stop and its
 * bench, a railway track, power pylons and their lines, two collapsed
 * buildings, and the far buildings that stand on the horizon.
 *
 * Each was built by the world's own code, the same functions that build the
 * world, and keeps the world's materials as they are: one glTF material for
 * each of the world's, wearing the world's tiling pictures (colour and normal
 * map) with its tint, roughness and metalness. The world's own colour grade,
 * haze, baked room light and waterline are not in them, so a model looks the
 * same here, in Blender or in any viewer, and needs no shader of its own.
 * Shapes are Draco, pictures WebP; the lamp's lens glows with
 * KHR_materials_emissive_strength.
 *
 * The origin is where the thing meets the ground, and the front faces +Z.
 * What stood in the sea keeps the part that was under water: the hut's
 * foundation, the lamp's root, the buildings' lowest floor go below the
 * origin and are buried when the model stands on the ground. The window alone
 * has its origin at the middle of its opening; its recipe lifts it so it lands
 * standing on the ground.
 *
 * The list below is written by the world's `tools/distribute/run.mjs studio`.
 */
const PROVENANCE =
  "Project-original procedural meshes from the XRift world 終わらない夕方の窓辺 (its builders and tools/distribute), with that world's AI-generated tiling textures. See THIRD_PARTY_ASSETS.md.";

export const SUNSET_WINDOW_RECIPE_MODELS: readonly BuiltinRecipeModelDefinition[] = [
  {
    modelId: "sunsetWindowHut",
    assetId: "model-sunset-window-hut-2717f2d0603d",
    publicPath: "/visual-editor/sunset-window/v1/sunset-window-hut.glb",
    fileName: "sunset-window-hut.glb",
    sha256: "2717f2d0603d1ffdc5e7d9ebd059b3598b104bf89d78b73b7933fb49a852cfaf",
    byteLength: 801772,
    displayName: "窓のある小さな小屋",
    approxRadius: 2.5575,
    bounds: { min: [-2.2537689208984375, -1.3599998950958252, -2.2160000801086426], max: [2.2537689208984375, 3.755000114440918, 2.2160000801086426] },
    provenance: PROVENANCE,
  },
  {
    modelId: "sunsetWindowArmchair",
    assetId: "model-sunset-window-armchair-1b906f06e256",
    publicPath: "/visual-editor/sunset-window/v1/sunset-window-armchair.glb",
    fileName: "sunset-window-armchair.glb",
    sha256: "1b906f06e25670544623ed8b20cf4fc3a43e8c888f8a3c200a5d7888fefad7c6",
    byteLength: 310216,
    displayName: "木の肘掛け椅子",
    approxRadius: 0.439,
    bounds: { min: [-0.2630000114440918, 0, -0.33026185631752014], max: [0.2630000114440918, 0.8780539631843567, 0.26500001549720764] },
    provenance: PROVENANCE,
  },
  {
    modelId: "sunsetWindowSideTable",
    assetId: "model-sunset-window-side-table-3682462583b5",
    publicPath: "/visual-editor/sunset-window/v1/sunset-window-side-table.glb",
    fileName: "sunset-window-side-table.glb",
    sha256: "3682462583b5b9609e839882d874ac881ddcf7e265fd6c379ee36c15d4865cb4",
    byteLength: 153072,
    displayName: "小さな丸い机",
    approxRadius: 0.2495,
    bounds: { min: [-0.15000000596046448, 0, -0.15000000596046448], max: [0.15000000596046448, 0.49900001287460327, 0.15000000596046448] },
    provenance: PROVENANCE,
  },
  {
    modelId: "sunsetWindowWoodWindow",
    assetId: "model-sunset-window-wood-window-37e721ebaab8",
    publicPath: "/visual-editor/sunset-window/v1/sunset-window-wood-window.glb",
    fileName: "sunset-window-wood-window.glb",
    sha256: "37e721ebaab8be09cb0366856b41c2884c3316bc8c02b5bb0067d9aa7733629d",
    byteLength: 160020,
    displayName: "木の窓",
    approxRadius: 0.94,
    bounds: { min: [-0.9399999976158142, -0.6299999952316284, -0.15300004184246063], max: [0.9399999976158142, 0.6950000524520874, 0.18800003826618195] },
    provenance: PROVENANCE,
  },
  {
    modelId: "sunsetWindowStreetLamp",
    assetId: "model-sunset-window-street-lamp-34234a559c87",
    publicPath: "/visual-editor/sunset-window/v1/sunset-window-street-lamp.glb",
    fileName: "sunset-window-street-lamp.glb",
    sha256: "34234a559c8792a4cf998d8d2341cfaaea14c49cb354472cd429cd31e70d5eb8",
    byteLength: 252112,
    displayName: "道路の街灯",
    approxRadius: 3.1524,
    bounds: { min: [-0.17000000178813934, -0.20000000298023224, -0.17000000178813934], max: [0.17000000178813934, 6.104708194732666, 1.9198999404907227] },
    provenance: PROVENANCE,
  },
  {
    modelId: "sunsetWindowBusStop",
    assetId: "model-sunset-window-bus-stop-6b4fcc5f9773",
    publicPath: "/visual-editor/sunset-window/v1/sunset-window-bus-stop.glb",
    fileName: "sunset-window-bus-stop.glb",
    sha256: "6b4fcc5f9773ba416911d7c5e6fb9b42067a7ae2646f32c4c1aa645aa32f2ad6",
    byteLength: 353308,
    displayName: "バス停の標識",
    approxRadius: 1.365,
    bounds: { min: [-0.3100000023841858, -0.14000000059604645, -0.30000001192092896], max: [0.3100000023841858, 2.5899999141693115, 0.30000001192092896] },
    provenance: PROVENANCE,
  },
  {
    modelId: "sunsetWindowBench",
    assetId: "model-sunset-window-bench-6e92c53225dd",
    publicPath: "/visual-editor/sunset-window/v1/sunset-window-bench.glb",
    fileName: "sunset-window-bench.glb",
    sha256: "6e92c53225dd33622cc5863bf9e362f77443b27c7f4b06e901186824dd97b6cb",
    byteLength: 286904,
    displayName: "バス停のベンチ",
    approxRadius: 0.8,
    bounds: { min: [-0.7999999523162842, -0.12000000476837158, -0.2311384379863739], max: [0.7999999523162842, 0.85875004529953, 0.2311384379863739] },
    provenance: PROVENANCE,
  },
  {
    modelId: "sunsetWindowRailTrack",
    assetId: "model-sunset-window-rail-track-7f360b803f48",
    publicPath: "/visual-editor/sunset-window/v1/sunset-window-rail-track.glb",
    fileName: "sunset-window-rail-track.glb",
    sha256: "7f360b803f486b4cfc481b32ff8031a59e2a88819ac98e43879ccb4604b8a156",
    byteLength: 221944,
    displayName: "線路",
    approxRadius: 2.48,
    bounds: { min: [-1.0015372037887573, 0, -2.4800000190734863], max: [1.0015372037887573, 0.2929999828338623, 2.4800000190734863] },
    provenance: PROVENANCE,
  },
  {
    modelId: "sunsetWindowPylon",
    assetId: "model-sunset-window-pylon-8dea07b13af2",
    publicPath: "/visual-editor/sunset-window/v1/sunset-window-pylon.glb",
    fileName: "sunset-window-pylon.glb",
    sha256: "8dea07b13af2024e4ed8f1a73d49c71ba78272d76aee20bd245ad9a3c1ca0ef6",
    byteLength: 15944,
    displayName: "送電鉄塔",
    approxRadius: 26.0484,
    bounds: { min: [-8.220909118652344, -0.05676684156060219, -4.750980377197266], max: [8.220909118652344, 52.040000915527344, 4.750980377197266] },
    provenance: PROVENANCE,
  },
  {
    modelId: "sunsetWindowPylonBroken",
    assetId: "model-sunset-window-pylon-broken-7a31ca4dcb5f",
    publicPath: "/visual-editor/sunset-window/v1/sunset-window-pylon-broken.glb",
    fileName: "sunset-window-pylon-broken.glb",
    sha256: "7a31ca4dcb5f3b6647173c1dd2a2e85b4e1721dcee0398362423702704f3ed13",
    byteLength: 15208,
    displayName: "折れた送電鉄塔",
    approxRadius: 17.6756,
    bounds: { min: [-8.145792961120605, -4.64100980758667, -4.774553298950195], max: [27.205459594726562, 12.14700984954834, 4.774553298950195] },
    provenance: PROVENANCE,
  },
  {
    modelId: "sunsetWindowPowerLines",
    assetId: "model-sunset-window-power-lines-3bba81e9f61b",
    publicPath: "/visual-editor/sunset-window/v1/sunset-window-power-lines.glb",
    fileName: "sunset-window-power-lines.glb",
    sha256: "3bba81e9f61b78263cc6c71c384d2af6d7a5fb952ce3825b10b6622d0773ee62",
    byteLength: 8640,
    displayName: "送電線",
    approxRadius: 60.0211,
    bounds: { min: [2.368000030517578, 21.99799919128418, -60.02109146118164], max: [8.192909240722656, 51.63054656982422, 60.02109146118164] },
    provenance: PROVENANCE,
  },
  {
    modelId: "sunsetWindowRuinLarge",
    assetId: "model-sunset-window-ruin-large-297a9ed1e91a",
    publicPath: "/visual-editor/sunset-window/v1/sunset-window-ruin-large.glb",
    fileName: "sunset-window-ruin-large.glb",
    sha256: "297a9ed1e91a3f82e73baca74e3a4d7d85637eb4bbc2828294dc304c6fed5a0c",
    byteLength: 747176,
    displayName: "崩れたビル（4階建て）",
    approxRadius: 8.4478,
    bounds: { min: [-6.710000038146973, -1.9506797790527344, -5.641105651855469], max: [8.979778289794922, 14.944999694824219, 6.16000509262085] },
    provenance: PROVENANCE,
  },
  {
    modelId: "sunsetWindowRuinSmall",
    assetId: "model-sunset-window-ruin-small-e9aa0bd37033",
    publicPath: "/visual-editor/sunset-window/v1/sunset-window-ruin-small.glb",
    fileName: "sunset-window-ruin-small.glb",
    sha256: "e9aa0bd37033e2b83e7de48f3c4710b5955d13013ca5facd3f8e331e6b007b51",
    byteLength: 734280,
    displayName: "崩れたビル（2階建て）",
    approxRadius: 5.7292,
    bounds: { min: [-6.498461723327637, -1.7738093137741089, -5.23723840713501], max: [4.960000038146973, 8.545000076293945, 4.632026195526123] },
    provenance: PROVENANCE,
  },
  {
    modelId: "sunsetWindowFarHousing",
    assetId: "model-sunset-window-far-housing-a555a6abce35",
    publicPath: "/visual-editor/sunset-window/v1/sunset-window-far-housing.glb",
    fileName: "sunset-window-far-housing.glb",
    sha256: "a555a6abce35b2f0a7af28a8a8af203b792d109c3085d7b1fa276a1fd67dd984",
    byteLength: 74196,
    displayName: "遠くの団地",
    approxRadius: 17.05,
    bounds: { min: [-17, -6, -5.099999904632568], max: [17.100000381469727, 27.200000762939453, 5.099999904632568] },
    provenance: PROVENANCE,
  },
  {
    modelId: "sunsetWindowFarTower",
    assetId: "model-sunset-window-far-tower-02d8aa193bcd",
    publicPath: "/visual-editor/sunset-window/v1/sunset-window-far-tower.glb",
    fileName: "sunset-window-far-tower.glb",
    sha256: "02d8aa193bcd7a2848e775a3295a1d4f35e82f11816c69171ecf601a9401c488",
    byteLength: 73764,
    displayName: "遠くのビル",
    approxRadius: 21.6,
    bounds: { min: [-7.5, -6, -7.5], max: [7.5, 37.20000076293945, 7.5] },
    provenance: PROVENANCE,
  },
  {
    modelId: "sunsetWindowFarChimney",
    assetId: "model-sunset-window-far-chimney-829bef4635fe",
    publicPath: "/visual-editor/sunset-window/v1/sunset-window-far-chimney.glb",
    fileName: "sunset-window-far-chimney.glb",
    sha256: "829bef4635fe0d364b35bee2d9938ddc8cafab2005e860d6e0c171ee7d4c63cd",
    byteLength: 73720,
    displayName: "遠くの煙突",
    approxRadius: 27,
    bounds: { min: [-2.75, -6, -2.75], max: [2.75, 48, 2.75] },
    provenance: PROVENANCE,
  },
  {
    modelId: "sunsetWindowFarWaterTower",
    assetId: "model-sunset-window-far-water-tower-ccee40ea9f16",
    publicPath: "/visual-editor/sunset-window/v1/sunset-window-far-water-tower.glb",
    fileName: "sunset-window-far-water-tower.glb",
    sha256: "ccee40ea9f163df20e8a6ec1eacab40b36cb78ceb02f4ceec1e6153cdd00bddf",
    byteLength: 73696,
    displayName: "遠くの給水塔",
    approxRadius: 16.5,
    bounds: { min: [-3.5, -9, -3.5], max: [3.5, 24, 3.5] },
    provenance: PROVENANCE,
  },
  {
    modelId: "sunsetWindowFarBillboard",
    assetId: "model-sunset-window-far-billboard-d68286132e16",
    publicPath: "/visual-editor/sunset-window/v1/sunset-window-far-billboard.glb",
    fileName: "sunset-window-far-billboard.glb",
    sha256: "d68286132e161f166645ce08e7267727179f63b94d55ee25a12a2f1ddb99aa6d",
    byteLength: 75416,
    displayName: "遠くの屋上看板のビル",
    approxRadius: 17,
    bounds: { min: [-9.5, -6, -6.5], max: [9.5, 28, 6.5] },
    provenance: PROVENANCE,
  },
];
