import {
  createDefaultMaterialAsset,
  type MaterialAsset,
} from "./asset-manifest";
import type {
  ClassicR3fMaterialShader,
  ClassicR3fShaderUniform,
} from "./custom-shader-contract";

/**
 * The moving things of the XRift world 「終わらない夕方の窓辺」: the crows that
 * cross the evening sky, the window's sunlight shaft with the dust floating in
 * it, and the flickering street lamp.
 *
 * Each is an ordinary Classic R3F Custom Shader driven by nothing but its time
 * uniform, so it moves the same in the Scene View, in Play and in a published
 * world, with no Script. The shapes are bundled GLBs built by the world's own
 * code (`sunset-window-recipe-models.ts`); the shader reads their custom
 * vertex attributes, so these Materials belong on those models.
 *
 * The GLSL is the world's, ported to a model's own frame. The world faces -Z
 * with its room floor at 1.4 m; the distributed hut faces +Z with its floor at
 * 0.2 m, so a point of the world (x, y, z) is (-x, y - 1.2, -z) in the models.
 * A set placed at the hut's position lines up with the hut's window.
 */
export type SunsetWindowShaderParameter = {
  uniform: string;
  label: string;
  hint: string;
} & (
  | { kind: "number"; min: number; max: number; step: number }
  | { kind: "color" }
);

export type SunsetWindowShaderCatalogEntry = {
  id: string;
  label: string;
  description: string;
  notes: string;
  parameters: readonly SunsetWindowShaderParameter[];
  shader: ClassicR3fMaterialShader;
};

export const SUNSET_WINDOW_SHADER_CATALOG_REVISION = "xrift-studio-sunset-window-shaders@1";
export const SUNSET_WINDOW_SHADER_CATALOG_SOURCE_URL = "https://github.com/WebXR-JP/xrift-studio";
export const SUNSET_WINDOW_SHADER_CATALOG_AUTHOR = "XRift Studio contributors";
export const SUNSET_WINDOW_SHADER_PROVIDER_ID = "xrift-sunset-window-shaders";

/** The mesh names the variants pick: the GLBs are named this way. */
export const SUNSET_WINDOW_DUST_MESH_NAME = "ほこり";
export const SUNSET_WINDOW_HALO_MESH_NAME = "にじみ";

function number(uniform: string, label: string, hint: string, min: number, max: number, step: number): SunsetWindowShaderParameter {
  return { uniform, label, hint, kind: "number", min, max, step };
}
function color(uniform: string, label: string, hint: string): SunsetWindowShaderParameter {
  return { uniform, label, hint, kind: "color" };
}

// ---------------------------------------------------------------- crows

const CROWS_VERTEX_SHADER = /* glsl */ `attribute float _wing;
attribute float _span;
attribute float _crow;
uniform float uTime;
uniform float uInterval;
uniform float uCount;
uniform float uHeight;
uniform float uDistance;
varying vec3 vWorld;

// A number from 0 to 1 for each seed, the same on every device.
float swHash(float n) {
  n = fract(n * 0.1031);
  n *= n + 33.33;
  n *= n + n;
  return fract(n);
}

float swEase(float x) {
  float t = clamp(x, 0.0, 1.0);
  return t * t * (3.0 - 2.0 * t);
}

void main() {
  const float RAD = 0.0174532925;
  // Each crow rests in the file where the flock passes; here it is flown from its own shape.
  vec3 v = position - vec3((_crow - 2.5) * 2.0, 11.0, 62.0);

  // One flock a period. A flock needs up to "longest" seconds to cross, so the period is never shorter.
  float longest = uDistance * 0.74 + 4.0;
  float period = max(uInterval, longest);
  float k = floor(uTime / period + 0.5);
  // The first flock crosses straight ahead three seconds in, so a card, the detail preview and a fresh Play show it.
  float first = 1.0 - step(0.5, abs(k));
  float seed = k * 17.0 + 3.0;

  // The world's flight: from beyond the window's left edge to beyond its right (or back), 6-13 degrees up, 40-85 m away.
  float side = mix(swHash(seed + 0.11) < 0.5 ? -1.0 : 1.0, 1.0, first);
  float dmin = uDistance * mix(mix(0.64, 1.36, swHash(seed + 0.23)), 0.88, first);
  float el = clamp(uHeight + mix(mix(-3.5, 3.5, swHash(seed + 0.37)), 0.0, first), 1.0, 80.0) * RAD;
  float h = 3.0 + dmin * tan(el);
  float az = mix(mix(-18.0, 18.0, swHash(seed + 0.41)), 0.0, first) * RAD;
  vec3 closest = vec3(sin(az) * dmin, h, -cos(az) * dmin);
  float yaw = az + mix(mix(-15.0, 15.0, swHash(seed + 0.53)), 0.0, first) * RAD;
  vec3 along = vec3(cos(yaw), 0.0, sin(yaw)) * side;
  float reach = dmin * 2.2460368;
  vec3 start = closest - along * reach;
  start.y = h + mix(mix(-3.0, 3.0, swHash(seed + 0.61)), 0.0, first);
  vec3 end = closest + along * reach;
  end.y = h + mix(mix(-3.0, 3.0, swHash(seed + 0.67)), 0.0, first);
  float speed = mix(mix(9.0, 12.0, swHash(seed + 0.73)), 10.5, first);
  // 1, 2, 2, 3, 3, 4, 5 or 6 crows, as in the world, scaled to the upper limit
  float pick = floor(swHash(seed + 0.79) * 8.0);
  float drawn = mix(pick < 0.5 ? 1.0 : pick < 2.5 ? 2.0 : pick < 4.5 ? 3.0 : pick - 1.0, 4.0, first);
  float most = clamp(floor(uCount + 0.5), 1.0, 6.0);
  drawn = clamp(floor(drawn * most / 6.0 + 0.5), 1.0, most);
  float spare = (period - longest) * 0.4;
  float centre = mix(k * period + (swHash(seed + 0.97) * 2.0 - 1.0) * spare, 3.0, first);
  float u = 0.5 + (uTime - centre) * speed / distance(start, end);
  if (_crow > drawn - 0.5 || u < 0.0 || u > 1.08) {
    vWorld = vec3(0.0);
    gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
    return;
  }

  // This crow's place in the flock, its sway and its own wing beat
  float cs = seed * 7.0 + _crow * 13.0 + 101.0;
  vec3 offset = _crow < 0.5 ? vec3(0.0) : vec3(mix(-4.0, 4.0, swHash(cs + 0.13)), mix(-1.5, 1.5, swHash(cs + 0.29)), mix(2.0, 7.0, swHash(cs + 0.31)) * _crow * 0.6);
  float phase = swHash(cs + 0.43) * 6.2831853;
  float freq = mix(3.0, 4.0, swHash(cs + 0.47));
  float cycle = mix(3.2, 5.5, swHash(cs + 0.59));
  float glide = mix(0.7, 1.6, swHash(cs + 0.71));
  float w = uTime + swHash(cs + 0.83) * 100.0;

  vec3 dir = normalize(end - start);
  vec3 across = normalize(cross(vec3(0.0, 1.0, 0.0), dir));
  vec3 p = mix(start, end, min(1.1, u));
  p += across * (offset.x + sin(w * 0.7) * 0.8);
  p.y += offset.y + sin(w * 0.9 + 1.3) * 0.5;
  p -= dir * offset.z;

  // Flaps, then glides for a moment; the change is smooth
  float beat = mod(w + phase, cycle);
  float gliding = min(swEase((beat - (cycle - glide)) / 0.25), swEase((cycle - beat) / 0.25));
  float flap = 0.12 + 0.62 * sin(6.2831853 * freq * w + phase);
  float angle = flap * (1.0 - gliding) + 0.05 * gliding;
  if (_wing != 0.0) {
    // The wing bends at the shoulder (x = 0.05), the tip more than the rest
    float r = abs(v.x) - 0.05;
    float a = angle * (1.0 + 0.7 * smoothstep(0.5, 1.0, _span));
    v.x = sign(v.x) * (0.05 + r * cos(a));
    v.y += r * sin(a);
  }
  v *= 1.15;
  float roll = sin(w * 0.7 + 0.4) * 0.18;
  v.xy = vec2(v.x * cos(roll) - v.y * sin(roll), v.x * sin(roll) + v.y * cos(roll));
  vec3 room = p + across * v.x + cross(dir, across) * v.y + dir * v.z;
  // The world's frame to this model's: the hut faces +Z, its floor 1.2 m lower
  vec4 world = modelMatrix * vec4(-room.x, room.y - 1.2, -room.z, 1.0);
  vWorld = world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

const CROWS_FRAGMENT_SHADER = /* glsl */ `uniform vec3 uHazeColor;
varying vec3 vWorld;

void main() {
  // An almost black shadow that hazes into the sky the farther it is
  float k = 1.0 - exp(-distance(vWorld, cameraPosition) / 1100.0);
  gl_FragColor = vec4(mix(vec3(0.012, 0.011, 0.013), uHazeColor, k * 0.92), 1.0);
  #include <colorspace_fragment>
}
`;

const CROWS_PARAMETERS: readonly SunsetWindowShaderParameter[] = [
  number("uInterval", "群れが来る間隔（秒）", "次の群れが空を横切るまでの、おおよその秒数です。ワールドでは 1 分半から 2 分に 1 回です。群れが遠いほど横切るのに時間がかかるので、それより短くはなりません。", 30, 600, 5),
  number("uCount", "1 回に飛ぶ数の上限", "群れの数は回ごとに 1〜6 羽で変わります。この数より多くは飛びません。", 1, 6, 1),
  number("uHeight", "飛ぶ高さ（見上げる角度）", "窓から見上げたときの、群れのおおよその角度（度）です。ワールドでは 6〜13 度です。", 2, 40, 0.5),
  number("uDistance", "群れまでの距離（m）", "いちばん近づいたときの、置いた場所からのおおよその距離です。ワールドでは 40〜85 m です。", 15, 200, 1),
  color("uHazeColor", "遠くのかすみの色", "遠くのカラスほど、この色に少しかすみます。空の地平線近くの色に合わせます。"),
];

// ---------------------------------------------------------------- the light shaft and its dust

const SHAFT_COMMON = /* glsl */ `// The world's window and sun, in the world's room frame (front -Z, floor at 1.4 m)
const vec3 SW_SUN = vec3(0.21642346, 0.01221700, -0.97622315);
const vec4 SW_RECT = vec4(-0.72, 0.72, 2.33, 3.27);
const float SW_ZWIN = -1.56;
const float SW_LENGTH = 3.1959906;

// Inside the sunlight that came through the window (soft at the edges)?
float swInBeam(vec3 p) {
  float t = (SW_ZWIN - p.z) / SW_SUN.z;
  vec3 q = p + SW_SUN * t;
  float edge = min(min(q.x - SW_RECT.x, SW_RECT.y - q.x), min(q.y - SW_RECT.z, SW_RECT.w - q.y));
  return smoothstep(0.0, 0.07, edge) * step(0.0, t);
}
`;

const SHAFT_VERTEX_SHADER = /* glsl */ `uniform float uTime;
uniform float uLength;
uniform float uMotes;
#ifdef SW_DUST
attribute vec4 _seed;
attribute vec3 _corner;
varying float vBright;
varying vec2 vUv;
#else
attribute float _end;
varying vec3 vRoom;
varying vec3 vEye;
#endif
${SHAFT_COMMON}
// This model's frame and the world's room frame are a half turn and 1.2 m apart
vec3 swRoomOf(vec3 p) {
  return vec3(-p.x, p.y + 1.2, -p.z);
}

vec3 swEye() {
  return swRoomOf((inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz);
}

void main() {
#ifdef SW_DUST
  vUv = _corner.xy + 0.5;
  if (_corner.z > uMotes - 0.5) {
    vBright = 0.0;
    gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
    return;
  }
  // A point of the window carried along the sunlight, drifting slowly (back to the window at the far end)
  vec2 a = vec2(mix(SW_RECT.x, SW_RECT.y, _seed.x), mix(SW_RECT.z, SW_RECT.w, _seed.y));
  float s = fract(_seed.z + uTime * 0.004 * (0.5 + _seed.w)) * uLength;
  vec3 p = vec3(a, SW_ZWIN) - SW_SUN * s;
  p += vec3(sin(uTime * 0.21 + _seed.w * 40.0), sin(uTime * 0.17 + _seed.x * 30.0) * 0.6, sin(uTime * 0.13 + _seed.y * 20.0)) * 0.06;
  float tw = 0.5 + 0.5 * sin(uTime * (0.8 + _seed.w * 1.6) + _seed.z * 50.0);
  // Bright only when seen toward the sun (light scattered forward)
  float fwd = max(dot(normalize(p - swEye()), SW_SUN), 0.0);
  vBright = swInBeam(p) * tw * tw * (0.12 + 0.88 * pow(fwd, 5.0));
  vec4 view = modelViewMatrix * vec4(-p.x, p.y - 1.2, -p.z, 1.0);
  view.xy += _corner.xy * (0.0022 + 0.0016 * _seed.w);
  gl_Position = projectionMatrix * view;
#else
  // The far end of the box follows the length
  vec3 p = position + _end * vec3(-SW_SUN.x, SW_SUN.y, -SW_SUN.z) * (SW_LENGTH - uLength);
  vRoom = swRoomOf(p);
  vEye = swEye();
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
#endif
}
`;

const SHAFT_FRAGMENT_SHADER = /* glsl */ `uniform float uTime;
uniform float uLength;
uniform float uStrength;
uniform float uSteps;
uniform vec3 uColor;
uniform float uDust;
uniform vec3 uDustColor;
#ifdef SW_DUST
varying float vBright;
varying vec2 vUv;
#else
varying vec3 vRoom;
varying vec3 vEye;
${SHAFT_COMMON}
float h31(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.zyx + 31.32);
  return fract((p.x + p.y) * p.z);
}

float vnoise(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h31(i), h31(i + vec3(1, 0, 0)), f.x), mix(h31(i + vec3(0, 1, 0)), h31(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(h31(i + vec3(0, 0, 1)), h31(i + vec3(1, 0, 1)), f.x), mix(h31(i + vec3(0, 1, 1)), h31(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}

// Where a ray o + d t is between lo and hi along one axis
vec2 swSlab(float o, float d, float lo, float hi) {
  if (abs(d) < 1e-5) return (o >= lo && o <= hi) ? vec2(-1e5, 1e5) : vec2(1e5, -1e5);
  float a = (lo - o) / d;
  float b = (hi - o) / d;
  return vec2(min(a, b), max(a, b));
}
#endif

void main() {
#ifdef SW_DUST
  float r = length(vUv - 0.5) * 2.0;
  float a = smoothstep(1.0, 0.0, r);
  gl_FragColor = vec4(uDustColor * a * vBright * 0.2 * uDust, 1.0);
#else
  // Light dust in the air: add up how much of the line of sight is inside the sunlight
  vec3 ro = vEye;
  vec3 rd = vRoom - ro;
  float total = length(rd);
  rd /= total;
  // The part of the line inside the beam: the window's rectangle carried along the sunlight, up to the far end
  vec3 q0 = ro + SW_SUN * ((SW_ZWIN - ro.z) / SW_SUN.z);
  vec3 qd = rd - SW_SUN * (rd.z / SW_SUN.z);
  vec2 sx = swSlab(q0.x, qd.x, SW_RECT.x, SW_RECT.y);
  vec2 sy = swSlab(q0.y, qd.y, SW_RECT.z, SW_RECT.w);
  vec2 sz = swSlab(ro.z, rd.z, SW_ZWIN, SW_ZWIN - SW_SUN.z * uLength);
  float tIn = max(max(sx.x, sy.x), max(sz.x, 0.0));
  float tOut = min(min(sx.y, sy.y), min(sz.y, total));
  if (tOut <= tIn) discard;
  float steps = clamp(floor(uSteps + 0.5), 1.0, 14.0);
  float dt = (tOut - tIn) / steps;
  float jitter = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
  float acc = 0.0;
  float tMid = 0.0;
  for (int i = 0; i < 14; i++) {
    if (float(i) >= steps) break;
    float t = tIn + (float(i) + jitter) * dt;
    float m = swInBeam(ro + rd * t) * dt;
    acc += m;
    tMid += t * m;
  }
  if (acc <= 0.0) discard;
  vec3 pm = ro + rd * (tMid / acc);
  acc *= 0.55 + 0.45 * vnoise(pm * 3.5 + vec3(0.0, uTime * 0.04, uTime * 0.015));
  // Brighter seen toward the sun, but never a white haze over the view through the window
  float phase = 0.12 + 0.88 * smoothstep(-0.2, 0.5, dot(rd, SW_SUN));
  gl_FragColor = vec4(uColor * acc * phase * 0.015 * uStrength, 1.0);
#endif
  #include <colorspace_fragment>
}
`;

function shaftParameters(): readonly SunsetWindowShaderParameter[] {
  return [
    number("uStrength", "光の筋の強さ", "1 でワールドと同じ明るさです。", 0, 4, 0.05),
    color("uColor", "光の筋の色", "夕日の金色です。"),
    number("uLength", "光の筋の長さ（m）", "窓から奥へ届く長さです。小屋では奥の壁まで約 3.2 m です。", 0.5, 20, 0.1),
    number("uSteps", "光の筋の細かさ", "光の筋を視線に沿ってなぞる回数（1〜14）です。少ないほど軽く、粗くなります。軽量版は 7 です。", 1, 14, 1),
    number("uDust", "ほこりの明るさ", "1 でワールドと同じです。夕日の方を向いたときに光ります。", 0, 4, 0.05),
    color("uDustColor", "ほこりの色", "光の中で光るほこりの色です。"),
    number("uMotes", "ほこりの数", "光の中を漂うほこりの数（0〜90）です。軽量版は 45 です。", 0, 90, 1),
  ];
}

function shaftUniforms(steps: number, motes: number): Record<string, ClassicR3fShaderUniform> {
  return {
    uTime: { kind: "number", value: 0 },
    uStrength: { kind: "number", value: 1 },
    uColor: { kind: "color", value: "#ffb576" },
    uLength: { kind: "number", value: 3.2 },
    uSteps: { kind: "number", value: steps },
    uDust: { kind: "number", value: 1 },
    uDustColor: { kind: "color", value: "#ffd4a2" },
    uMotes: { kind: "number", value: motes },
  };
}

function shaftShader(id: string, steps: number, motes: number): ClassicR3fMaterialShader {
  return {
    kind: "classic-r3f",
    sourceModulePath: `studio://sunset-window-shader/${id}`,
    vertexShader: SHAFT_VERTEX_SHADER,
    fragmentShader: SHAFT_FRAGMENT_SHADER,
    uniforms: shaftUniforms(steps, motes),
    variants: [
      // The beam box is drawn from its far side, so it shows from inside it too.
      { name: "beam", defines: {}, side: "back", transparent: true, depthWrite: false, blending: "additive", frustumCulled: false },
      {
        name: "dust",
        meshNameIncludes: SUNSET_WINDOW_DUST_MESH_NAME,
        defines: { SW_DUST: "1" },
        side: "double",
        transparent: true,
        depthWrite: false,
        blending: "additive",
        frustumCulled: false,
      },
    ],
    animatedTimeUniform: "uTime",
  };
}

// ---------------------------------------------------------------- the flickering lamp

const LAMP_VERTEX_SHADER = /* glsl */ `#ifdef SW_HALO
attribute vec2 _corner;
varying vec2 vUv;
#endif

void main() {
#ifdef SW_HALO
  // A square that always faces the camera, around the glow's centre
  vUv = _corner + 0.5;
  vec4 centre = modelViewMatrix * vec4(position - vec3(_corner * 0.85, 0.0), 1.0);
  vec2 scale = vec2(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz));
  gl_Position = projectionMatrix * (centre + vec4(_corner * 0.85 * scale, 0.0, 0.0));
#else
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
#endif
}
`;

const LAMP_FRAGMENT_SHADER = /* glsl */ `uniform float uTime;
uniform vec3 uColor;
uniform vec3 uGlowColor;
uniform float uGlow;
#ifdef SW_HALO
varying vec2 vUv;
#endif

void main() {
  // Lit most of the time; about every 9 seconds it stutters for a second and a half
  bool lit = sin(uTime * 0.7) > -0.85 || sin(uTime * 23.0) > 0.2;
  if (!lit) discard;
#ifdef SW_HALO
  float r = length(vUv - 0.5) * 2.0;
  float a = exp(-r * r * 14.0) * 0.6 + exp(-r * r * 3.2) * 0.25 + exp(-r * 6.0) * 0.15;
  gl_FragColor = vec4(uGlowColor * uGlow, a * (1.0 - smoothstep(0.85, 1.0, r)));
#else
  gl_FragColor = vec4(uColor, 1.0);
#endif
  #include <colorspace_fragment>
}
`;

export const SUNSET_WINDOW_SHADER_CATALOG: readonly SunsetWindowShaderCatalogEntry[] = [
  {
    id: "crows",
    label: "カラスの群れ",
    description:
      "夕方の空を、ときどきカラスが 1〜6 羽で横切ります。羽ばたいては少し滑空し、遠いほど空の色にかすみます。時間だけで動くので、スクリプトは要りません。",
    notes:
      "同梱のカラスの群れのモデル専用です。モデルの頂点に入っている、羽と鳥の番号を読みます。小屋と同じ位置に置くと、小屋の窓の前の空を横切ります。",
    parameters: CROWS_PARAMETERS,
    shader: {
      kind: "classic-r3f",
      sourceModulePath: "studio://sunset-window-shader/crows",
      vertexShader: CROWS_VERTEX_SHADER,
      fragmentShader: CROWS_FRAGMENT_SHADER,
      uniforms: {
        uTime: { kind: "number", value: 0 },
        uInterval: { kind: "number", value: 105 },
        uCount: { kind: "number", value: 6 },
        uHeight: { kind: "number", value: 9.5 },
        uDistance: { kind: "number", value: 62.5 },
        uHazeColor: { kind: "color", value: "#e8a37c" },
      },
      variants: [
        // The birds fly far from where they rest in the file, so they are never culled by those bounds.
        { name: "crows", defines: {}, side: "double", transparent: false, depthWrite: true, frustumCulled: false },
      ],
      animatedTimeUniform: "uTime",
    },
  },
  {
    id: "sun-shaft",
    label: "窓からの光の筋",
    description:
      "窓から差し込む夕日の光の筋と、その中を漂う小さなほこりです。光の筋は、視線が光の中を通る長さだけ明るくなります。",
    notes:
      "同梱の光の筋のモデル専用です。小屋と同じ位置に置くと、小屋の窓に合います。ほかの部屋に使うときは、窓に合わせて動かし、長さを奥の壁までにします。",
    parameters: shaftParameters(),
    shader: shaftShader("sun-shaft", 14, 90),
  },
  {
    id: "sun-shaft-light",
    label: "窓からの光の筋（軽量版）",
    description:
      "窓からの光の筋の軽量版です。光の筋をなぞる回数とほこりの数を半分にしてあり、スマートフォンでも重くなりにくくなっています。",
    notes:
      "同梱の光の筋のモデル専用です。見た目はふつうの版とほぼ同じで、光の筋が少し粗くなります。",
    parameters: shaftParameters(),
    shader: shaftShader("sun-shaft-light", 7, 45),
  },
  {
    id: "flicker-lamp",
    label: "点滅する街灯の灯り",
    description:
      "ふだんは灯っていて、9 秒ほどおきに 1 秒半ほど、ちらちらと点滅する灯りです。灯具の光と、そのまわりのにじみに使います。",
    notes:
      "同梱の道路の街灯の灯具と、街灯のにじみのモデルに使います。灯具の光が消えている間は、灯具の中が見えます。",
    parameters: [
      color("uColor", "灯りの色", "灯具の光の色です。"),
      color("uGlowColor", "にじみの色", "灯具のまわりににじむ光の色です。"),
      number("uGlow", "にじみの強さ", "0 でにじみが消えます。", 0, 3, 0.05),
    ],
    shader: {
      kind: "classic-r3f",
      sourceModulePath: "studio://sunset-window-shader/flicker-lamp",
      vertexShader: LAMP_VERTEX_SHADER,
      fragmentShader: LAMP_FRAGMENT_SHADER,
      uniforms: {
        uTime: { kind: "number", value: 0 },
        uColor: { kind: "color", value: "#ffdfb5" },
        uGlowColor: { kind: "color", value: "#ffcb95" },
        uGlow: { kind: "number", value: 0.5 },
      },
      variants: [
        { name: "lens", defines: {}, side: "front", transparent: false, depthWrite: true },
        {
          name: "halo",
          meshNameIncludes: SUNSET_WINDOW_HALO_MESH_NAME,
          defines: { SW_HALO: "1" },
          side: "double",
          transparent: true,
          depthWrite: false,
          blending: "additive",
        },
      ],
      animatedTimeUniform: "uTime",
    },
  },
];

/** The Material Asset id a recipe names to put one of these Materials on its model. */
export function sunsetWindowMaterialAssetId(entryId: string): string {
  return `sunset-window-shader-${entryId}-material`;
}

export const SUNSET_WINDOW_CROWS_MATERIAL_ASSET_ID = sunsetWindowMaterialAssetId("crows");
export const SUNSET_WINDOW_SUN_SHAFT_MATERIAL_ASSET_ID = sunsetWindowMaterialAssetId("sun-shaft");
export const SUNSET_WINDOW_SUN_SHAFT_LIGHT_MATERIAL_ASSET_ID = sunsetWindowMaterialAssetId("sun-shaft-light");
export const SUNSET_WINDOW_FLICKER_LAMP_MATERIAL_ASSET_ID = sunsetWindowMaterialAssetId("flicker-lamp");

function createSunsetWindowMaterialAsset(entry: SunsetWindowShaderCatalogEntry): MaterialAsset {
  const material = createDefaultMaterialAsset({
    id: sunsetWindowMaterialAssetId(entry.id),
    name: entry.label,
    folderId: null,
  });
  if (!material) throw new Error(`Sunset window Material could not be created: ${entry.id}`);
  return {
    ...material,
    // A deep copy: the Material in a project is the author's to edit.
    shader: structuredClone(entry.shader) as ClassicR3fMaterialShader,
    attribution: {
      providerId: SUNSET_WINDOW_SHADER_PROVIDER_ID,
      providerName: "XRift公式 終わらない夕方の窓辺",
      externalId: entry.id,
      assetUrl: SUNSET_WINDOW_SHADER_CATALOG_SOURCE_URL,
      licenseName: "MIT",
      licenseUrl: `${SUNSET_WINDOW_SHADER_CATALOG_SOURCE_URL}/blob/main/LICENSE`,
      authors: [SUNSET_WINDOW_SHADER_CATALOG_AUTHOR],
    },
    sourceHash: `${SUNSET_WINDOW_SHADER_CATALOG_REVISION}:${entry.id}`,
  };
}

/**
 * The Material with this Asset id, built on demand. Like the foliage
 * Material, a project gets it when a set that wears it is placed.
 */
export function getSunsetWindowMaterialAsset(assetId: string): MaterialAsset | undefined {
  const entry = SUNSET_WINDOW_SHADER_CATALOG.find(
    (candidate) => sunsetWindowMaterialAssetId(candidate.id) === assetId,
  );
  return entry ? createSunsetWindowMaterialAsset(entry) : undefined;
}
