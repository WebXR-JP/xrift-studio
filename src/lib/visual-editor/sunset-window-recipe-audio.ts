import type { BuiltinRecipeAudioDefinition } from "./builtin-recipe-audio";

/**
 * The sounds of the XRift world 「終わらない夕方の窓辺」: its two piano pieces,
 * the room tone of the hut, the sea breeze, a wind chime outside the window,
 * far gulls and a creaking pylon.
 *
 * The world plays them from code (a piece, a fade, a pause, the next piece; a
 * wind chime every few seconds). An Audio Source plays one file, so each is
 * the file that code would have played: the pieces in turn with the world's
 * fades and pauses, the takes spaced with the world's random timings. Every
 * file loops. They were made for the world with Stable Audio 3, and the
 * world's `tools/distribute/run.mjs sounds` writes them and this list from its
 * own files, so the list is never typed by hand. MP3 (LAME VBR), mixed down
 * to mono for the single takes.
 */
export const SUNSET_WINDOW_RECIPE_AUDIO: readonly BuiltinRecipeAudioDefinition[] = [
  {
    audioId: "sunsetWindowBgm",
    assetId: "audio-sunset-window-bgm-9fc697a0f1f0",
    publicPath: "/visual-editor/sunset-window/v1/audio/sunset-window-bgm.mp3",
    fileName: "sunset-window-bgm.mp3",
    sha256: "9fc697a0f1f0810a630934834094ee622b32d35641284553d5638a2c354cccbb",
    byteLength: 3547326,
    displayName: "夕方の窓辺のピアノ",
    durationSeconds: 192.26,
    description: "ピアノの2曲が、短い間をおいて交互に流れるループ",
    loopable: true,
  },
  {
    audioId: "sunsetWindowRoomTone",
    assetId: "audio-sunset-window-room-a16b1e896da0",
    publicPath: "/visual-editor/sunset-window/v1/audio/sunset-window-room.mp3",
    fileName: "sunset-window-room.mp3",
    sha256: "a16b1e896da0ca03aeb7265682abb9f43275bf6b329200842da1f0ec7c57f86c",
    byteLength: 348578,
    displayName: "小屋の中の静けさ",
    durationSeconds: 28.98,
    description: "小屋の中の、ごく小さな空気の音のループ",
    loopable: true,
  },
  {
    audioId: "sunsetWindowBreeze",
    assetId: "audio-sunset-window-breeze-192020eae325",
    publicPath: "/visual-editor/sunset-window/v1/audio/sunset-window-breeze.mp3",
    fileName: "sunset-window-breeze.mp3",
    sha256: "192020eae32550d1aa6d36fc6a577f5789f22d0d7ffa939c540236958943d3ee",
    byteLength: 348578,
    displayName: "海風",
    durationSeconds: 28.98,
    description: "外を吹く、やわらかな海風のループ",
    loopable: true,
  },
  {
    audioId: "sunsetWindowFurin",
    assetId: "audio-sunset-window-furin-30ecb5149415",
    publicPath: "/visual-editor/sunset-window/v1/audio/sunset-window-furin.mp3",
    fileName: "sunset-window-furin.mp3",
    sha256: "30ecb51494152594e969dc3cf9088c6694a195df3d90425111b8829b360c0921",
    byteLength: 572102,
    displayName: "風鈴",
    durationSeconds: 116.43,
    description: "6〜18秒おきに風鈴が鳴るループ",
    loopable: true,
  },
  {
    audioId: "sunsetWindowGulls",
    assetId: "audio-sunset-window-gulls-83f705d17b40",
    publicPath: "/visual-editor/sunset-window/v1/audio/sunset-window-gulls.mp3",
    fileName: "sunset-window-gulls.mp3",
    sha256: "83f705d17b40af051124e1de879bbafafbbe51e0b65a2f92f16adefe7c5eb71d",
    byteLength: 980348,
    displayName: "遠くのカモメ",
    durationSeconds: 233.03,
    description: "25〜60秒おきに遠くでカモメが鳴くループ",
    loopable: true,
  },
  {
    audioId: "sunsetWindowPylonCreak",
    assetId: "audio-sunset-window-pylon-4bc220cb69b6",
    publicPath: "/visual-editor/sunset-window/v1/audio/sunset-window-pylon.mp3",
    fileName: "sunset-window-pylon.mp3",
    sha256: "4bc220cb69b65e69bb7fc23df45ffb507effce5b168c6c7a1aca5f1516e4a0d8",
    byteLength: 712143,
    displayName: "鉄塔のきしみ",
    durationSeconds: 157.81,
    description: "12〜32秒おきに鉄塔がきしむループ",
    loopable: true,
  },
];
