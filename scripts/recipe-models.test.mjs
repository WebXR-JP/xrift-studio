/** Focused, dependency-free asset/catalog regression tests.
 * Run: node --experimental-strip-types --test scripts/recipe-models.test.mjs
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import vm from 'node:vm';
import { disposeCatalogModel } from '../src/components/visual-editor/dispose-catalog-model.ts';
import { FOLIAGE_MODELS } from './generate-foliage-models.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// Line endings are normalised: a Windows checkout has CRLF in its working tree,
// and the patterns below read these sources line by line.
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8').replace(/\r\n/g, '\n');
const manifest = JSON.parse(read('docs/asset-refresh/manifest.json'));
const catalog = read('src/lib/visual-editor/builtin-recipe-models.ts');
const sampleSource = read('src/lib/visual-editor/catalog-sample-models.ts');
const samples = vm.runInNewContext(sampleSource.match(/CATALOG_SAMPLE_MODELS[^=]*= (\[[\s\S]*?\n\]);/)[1]);
const sampleModelIds = new Set(samples.map((entry) => entry.modelId));
// The trees come from their own generator (scripts/generate-foliage-models.mjs)
// and are listed in a file of their own.
const foliageSource = read('src/lib/visual-editor/foliage-recipe-models.ts');
const foliage = vm.runInNewContext(
  foliageSource.match(/FOLIAGE_RECIPE_MODELS[^=]*= (\[[\s\S]*?\n\]);/)[1],
  { PROVENANCE: foliageSource.match(/const PROVENANCE =\s*"([^"]+)"/)[1] },
);
const foliageModelIds = new Set(foliage.map((entry) => entry.modelId));
// The house of 「私の住みたい家」 is built and baked by that world's own tools,
// and listed in a file of its own too.
const houseSource = read('src/lib/visual-editor/house-recipe-models.ts');
const house = vm.runInNewContext(
  houseSource.match(/HOUSE_RECIPE_MODELS[^=]*= (\[[\s\S]*?\n\]);/)[1],
  { PROVENANCE: houseSource.match(/const PROVENANCE =\s*"([^"]+)"/)[1] },
);
const houseModelIds = new Set(house.map((entry) => entry.modelId));
// The scenery of 「終わらない夕方の窓辺」 likewise: built by that world's own
// tools, which also write its list.
const sunsetWindowSource = read('src/lib/visual-editor/sunset-window-recipe-models.ts');
const sunsetWindow = vm.runInNewContext(
  sunsetWindowSource.match(/SUNSET_WINDOW_RECIPE_MODELS[^=]*= (\[[\s\S]*?\n\]);/)[1],
  { PROVENANCE: sunsetWindowSource.match(/const PROVENANCE =\s*"([^"]+)"/)[1] },
);
const sunsetWindowModelIds = new Set(sunsetWindow.map((entry) => entry.modelId));
const definitions = vm.runInNewContext(
  catalog.match(/BUILTIN_RECIPE_MODELS[^=]*= (\[[\s\S]*?\n\]);/)[1],
  { CATALOG_SAMPLE_MODELS: samples, FOLIAGE_RECIPE_MODELS: foliage, HOUSE_RECIPE_MODELS: house, SUNSET_WINDOW_RECIPE_MODELS: sunsetWindow },
);
// Catalog samples ride along in the catalog for material-showcase recipes; the
// pinned 32-file manifest only covers the recipe-owned models.
const recipeDefinitions = definitions.filter(
  (entry) =>
    !sampleModelIds.has(entry.modelId) &&
    !foliageModelIds.has(entry.modelId) &&
    !houseModelIds.has(entry.modelId) &&
    !sunsetWindowModelIds.has(entry.modelId),
);
const recipes = read('src/lib/visual-editor/scene-recipe-catalog.ts');

function recipe(name) {
  const literal = recipes.match(new RegExp(`const ${name}: SceneRecipe = (\\{[\\s\\S]*?\\n\\});`))[1];
  return vm.runInNewContext(`(${literal})`, { SCENE_RECIPE_IDS: { campfire: 'campfire', fountain: 'fountain', well: 'well' } });
}

test('all 32 actual GLBs match pinned metadata and content-derived asset IDs', () => {
  assert.equal(manifest.length, 32);
  assert.equal(recipeDefinitions.length, 32);
  assert.equal(new Set(recipeDefinitions.map((d) => d.modelId)).size, 32);
  for (const definition of recipeDefinitions) {
    const buffer = fs.readFileSync(path.join(root, 'public', definition.publicPath));
    const hash = createHash('sha256').update(buffer).digest('hex');
    assert.equal(hash, definition.sha256, definition.fileName);
    assert.equal(buffer.length, definition.byteLength, definition.fileName);
    const gltf = JSON.parse(buffer.subarray(20, 20 + buffer.readUInt32LE(12)).toString('utf8'));
    const positions = gltf.meshes.flatMap(mesh => mesh.primitives.map(primitive => gltf.accessors[primitive.attributes.POSITION]));
    for (const axis of [0, 1, 2]) {
      assert.equal(definition.bounds.min[axis], Math.min(...positions.map(accessor => accessor.min[axis])));
      assert.equal(definition.bounds.max[axis], Math.max(...positions.map(accessor => accessor.max[axis])));
    }
    assert.equal(definition.assetId, `model-${path.basename(definition.fileName, '.glb')}-${hash.slice(0, 12)}`);
    const item = manifest.find((d) => d.modelId === definition.modelId);
    assert.equal(item?.sha256, hash);
    assert.ok(buffer.length < 1_000_000, `${definition.fileName} exceeds 1 MB`);
  }
});

test('the tree GLBs match pinned metadata and content-derived asset IDs', () => {
  // What is inside each file is checked against its generator by
  // scripts/foliage-models.test.mjs. Here: the catalog names those same bytes.
  assert.deepEqual(Array.from(foliage, (d) => d.fileName), FOLIAGE_MODELS.map((model) => model.fileName));
  assert.equal(new Set(foliage.map((d) => d.modelId)).size, foliage.length);
  for (const definition of foliage) {
    const buffer = fs.readFileSync(path.join(root, 'public', definition.publicPath));
    const hash = createHash('sha256').update(buffer).digest('hex');
    assert.equal(hash, definition.sha256, definition.fileName);
    assert.equal(buffer.length, definition.byteLength, definition.fileName);
    assert.equal(definition.assetId, `model-${path.basename(definition.fileName, '.glb')}-${hash.slice(0, 12)}`);
    assert.ok(buffer.length < 1_000_000, `${definition.fileName} exceeds 1 MB`);
    const json = buffer.subarray(20, 20 + buffer.readUInt32LE(12)).toString('utf8');
    const gltf = JSON.parse(json);
    const positions = gltf.meshes.flatMap(mesh => mesh.primitives.map(primitive => gltf.accessors[primitive.attributes.POSITION]));
    let longest = 0;
    for (const axis of [0, 1, 2]) {
      const min = Math.min(...positions.map(accessor => accessor.min[axis]));
      const max = Math.max(...positions.map(accessor => accessor.max[axis]));
      assert.equal(definition.bounds.min[axis], min, `${definition.fileName} bounds`);
      assert.equal(definition.bounds.max[axis], max, `${definition.fileName} bounds`);
      longest = Math.max(longest, max - min);
    }
    assert.ok(Math.abs(definition.approxRadius - longest / 2) < 1e-3, `${definition.fileName} radius`);
    // Nothing in the file says on which machine it was made.
    assert.doesNotMatch(json, /[A-Za-z]:[\\/]|\/Users\/|\/home\//, definition.fileName);
  }
});

test('the house GLBs match pinned metadata, stay self-contained and say nothing about the machine', () => {
  assert.equal(house.length, 32);
  assert.equal(houseModelIds.size, house.length);
  const files = fs.readdirSync(path.join(root, 'public/visual-editor/house/v1')).filter((name) => name.endsWith('.glb'));
  assert.deepEqual([...files].sort(), Array.from(house, (d) => d.fileName).sort(), 'every bundled house GLB is listed, and nothing else');
  for (const definition of house) {
    assert.equal(definition.publicPath, `/visual-editor/house/v1/${definition.fileName}`);
    const buffer = fs.readFileSync(path.join(root, 'public', definition.publicPath));
    const hash = createHash('sha256').update(buffer).digest('hex');
    assert.equal(hash, definition.sha256, definition.fileName);
    assert.equal(buffer.length, definition.byteLength, definition.fileName);
    assert.equal(definition.assetId, `model-${path.basename(definition.fileName, '.glb')}-${hash.slice(0, 12)}`);
    assert.ok(buffer.length < 1_000_000, `${definition.fileName} exceeds 1 MB`);
    const json = buffer.subarray(20, 20 + buffer.readUInt32LE(12)).toString('utf8');
    const gltf = JSON.parse(json);
    // Ordinary PBR the editor, Play and published worlds all read: Draco shapes,
    // WebP pictures, glowing bulbs. No external file, no shader of its own.
    for (const extension of gltf.extensionsUsed ?? []) {
      assert.ok(['KHR_draco_mesh_compression', 'EXT_texture_webp', 'KHR_materials_emissive_strength'].includes(extension), `${definition.fileName} uses ${extension}`);
    }
    assert.ok(gltf.extensionsUsed.includes('KHR_draco_mesh_compression'), `${definition.fileName} is not Draco`);
    assert.ok((gltf.buffers ?? []).every((b) => b.uri === undefined), `${definition.fileName} refers to an outside file`);
    assert.ok((gltf.images ?? []).every((image) => image.bufferView !== undefined), `${definition.fileName} refers to an outside picture`);
    const positions = gltf.meshes.flatMap((mesh) => mesh.primitives.map((primitive) => gltf.accessors[primitive.attributes.POSITION]));
    let longest = 0;
    for (const axis of [0, 1, 2]) {
      const min = Math.min(...positions.map((accessor) => accessor.min[axis]));
      const max = Math.max(...positions.map((accessor) => accessor.max[axis]));
      assert.equal(definition.bounds.min[axis], min, `${definition.fileName} bounds`);
      assert.equal(definition.bounds.max[axis], max, `${definition.fileName} bounds`);
      longest = Math.max(longest, max - min);
    }
    assert.ok(Math.abs(definition.approxRadius - longest / 2) < 1e-3, `${definition.fileName} radius`);
    assert.doesNotMatch(json, /[A-Za-z]:[\\/]|\/Users\/|\/home\//, definition.fileName);
  }
});

test('every house model has exactly one 3D set, in one shelf group', () => {
  const source = read('src/lib/visual-editor/scene-recipe-house.ts');
  const keys = [...source.matchAll(/^  house\(\n    "([a-z-]+)",/gm)].map((match) => match[1]);
  const camel = (key) => `house${key.split('-').map((word) => word[0].toUpperCase() + word.slice(1)).join('')}`;
  assert.deepEqual(keys.map(camel).sort(), [...houseModelIds].sort());
  assert.match(source, /const GROUP = "私の住みたい家";/);
});

test('the 終わらない夕方の窓辺 GLBs match pinned metadata, stay self-contained and say nothing about the machine', () => {
  assert.equal(sunsetWindow.length, 21);
  assert.equal(sunsetWindowModelIds.size, sunsetWindow.length);
  const folder = 'public/visual-editor/sunset-window/v1';
  const files = fs.readdirSync(path.join(root, folder)).filter((name) => name.endsWith('.glb'));
  assert.deepEqual([...files].sort(), Array.from(sunsetWindow, (d) => d.fileName).sort(), 'every bundled GLB is listed, and nothing else');
  // A tiling picture several models wear is the very same bytes in each, so a
  // project that imports several of them keeps one Texture.
  const pictures = new Map();
  // The world's moving things are drawn by bundled shaders, which read custom
  // vertex attributes: plain shapes, no pictures, no Draco.
  const shaderAttributes = {
    'sunset-window-crows.glb': ['POSITION', 'NORMAL', '_WING', '_SPAN', '_CROW'],
    'sunset-window-sun-shaft.glb': ['POSITION', '_END', '_SEED', '_CORNER'],
    'sunset-window-lamp-halo.glb': ['POSITION', '_CORNER'],
  };
  for (const definition of sunsetWindow) {
    assert.equal(definition.publicPath, `/visual-editor/sunset-window/v1/${definition.fileName}`);
    const buffer = fs.readFileSync(path.join(root, 'public', definition.publicPath));
    const hash = createHash('sha256').update(buffer).digest('hex');
    assert.equal(hash, definition.sha256, definition.fileName);
    assert.equal(buffer.length, definition.byteLength, definition.fileName);
    assert.equal(definition.assetId, `model-${path.basename(definition.fileName, '.glb')}-${hash.slice(0, 12)}`);
    assert.ok(buffer.length < 1_000_000, `${definition.fileName} exceeds 1 MB`);
    const jsonLength = buffer.readUInt32LE(12);
    const json = buffer.subarray(20, 20 + jsonLength).toString('utf8');
    const gltf = JSON.parse(json);
    const shaderModel = shaderAttributes[definition.fileName];
    if (shaderModel) {
      assert.ok(!(gltf.extensionsUsed ?? []).some((extension) => extension !== 'KHR_materials_emissive_strength'), `${definition.fileName} keeps its attributes uncompressed`);
      assert.equal((gltf.images ?? []).length, 0, `${definition.fileName} has no pictures`);
      const semantics = new Set(gltf.meshes.flatMap((mesh) => mesh.primitives.flatMap((primitive) => Object.keys(primitive.attributes))));
      assert.deepEqual([...semantics].sort(), [...shaderModel].sort(), `${definition.fileName} carries what its shader reads`);
    }
    // Ordinary PBR the editor, Play and published worlds all read: Draco shapes,
    // WebP pictures, a glowing lamp. No external file, no shader of its own.
    for (const extension of shaderModel ? [] : gltf.extensionsUsed ?? []) {
      assert.ok(['KHR_draco_mesh_compression', 'EXT_texture_webp', 'KHR_materials_emissive_strength'].includes(extension), `${definition.fileName} uses ${extension}`);
    }
    assert.ok(shaderModel || gltf.extensionsUsed.includes('KHR_draco_mesh_compression'), `${definition.fileName} is not Draco`);
    assert.ok((gltf.buffers ?? []).every((b) => b.uri === undefined), `${definition.fileName} refers to an outside file`);
    assert.ok((gltf.images ?? []).every((image) => image.bufferView !== undefined), `${definition.fileName} refers to an outside picture`);
    // No vertex colours and no second UV set: the look is the materials alone,
    // and Studio's light bake is free to write its own UV2.
    for (const primitive of shaderModel ? [] : gltf.meshes.flatMap((mesh) => mesh.primitives)) {
      const draco = primitive.extensions?.KHR_draco_mesh_compression?.attributes ?? {};
      for (const semantic of [...Object.keys(primitive.attributes), ...Object.keys(draco)]) {
        assert.ok(['POSITION', 'NORMAL', 'TEXCOORD_0'].includes(semantic), `${definition.fileName} carries ${semantic}`);
      }
    }
    const positions = gltf.meshes.flatMap((mesh) => mesh.primitives.map((primitive) => gltf.accessors[primitive.attributes.POSITION]));
    let longest = 0;
    for (const axis of [0, 1, 2]) {
      const min = Math.min(...positions.map((accessor) => accessor.min[axis]));
      const max = Math.max(...positions.map((accessor) => accessor.max[axis]));
      assert.equal(definition.bounds.min[axis], min, `${definition.fileName} bounds`);
      assert.equal(definition.bounds.max[axis], max, `${definition.fileName} bounds`);
      longest = Math.max(longest, max - min);
    }
    assert.ok(Math.abs(definition.approxRadius - longest / 2) < 1e-3, `${definition.fileName} radius`);
    assert.doesNotMatch(json, /[A-Za-z]:[\\/]|\/Users\/|\/home\//, definition.fileName);
    const binary = buffer.subarray(20 + jsonLength + 8);
    for (const image of gltf.images ?? []) {
      const view = gltf.bufferViews[image.bufferView];
      const bytes = binary.subarray(view.byteOffset ?? 0, (view.byteOffset ?? 0) + view.byteLength);
      const digest = createHash('sha256').update(bytes).digest('hex');
      const known = pictures.get(image.name);
      // 「コンクリート」 comes in two sizes: the collapsed buildings keep the
      // world's own, small things a half-size one.
      if (known) assert.ok(known.has(digest) || known.size < 2, `${definition.fileName}: a third version of ${image.name}`);
      pictures.set(image.name, (known ?? new Set()).add(digest));
    }
  }
  for (const name of ['板の木目', '板の木目（凹凸）', '風化した板', '風化した板（凹凸）', 'はがれた塗装', 'はがれた塗装（凹凸）']) {
    assert.equal(pictures.get(name)?.size, 1, `${name} must be one picture in every model that wears it`);
  }
});

test('every 終わらない夕方の窓辺 model has its own 3D set, in one shelf group', () => {
  const source = read('src/lib/visual-editor/scene-recipe-sunset-window.ts');
  // A plain set names its model first; a moving set names the models its shader draws.
  const keys = [...new Set([
    ...[...source.matchAll(/^  sunsetWindow\(\n    "([a-z-]+)",/gm)].map((match) => match[1]),
    ...[...source.matchAll(/shaderModel\("([a-z-]+)",/g)].map((match) => match[1]),
  ])];
  const camel = (key) => `sunsetWindow${key.split('-').map((word) => word[0].toUpperCase() + word.slice(1)).join('')}`;
  assert.deepEqual(keys.map(camel).sort(), [...sunsetWindowModelIds].sort());
  assert.match(source, /const GROUP = "終わらない夕方の窓辺";/);
});

test('every literal recipe model reference exists in the updated catalog', () => {
  const ids = new Set(definitions.map((d) => d.modelId));
  for (const match of recipes.matchAll(/\bmodelId:\s*"([^"]+)"/g)) {
    assert.ok(ids.has(match[1]), `Unknown model ${match[1]}`);
  }
});

test('campfire uses its GLB with bounded flame, smoke and ember capacities', () => {
  const value = recipe('CAMPFIRE');
  assert.equal(value.parts.filter((p) => p.kind === 'model')[0].modelId, 'campfireBase');
  assert.equal(value.parts.filter((p) => p.kind === 'primitive').length, 0);
  const particles = value.parts.filter((p) => p.kind === 'particle');
  assert.equal(particles.reduce((sum, p) => sum + p.overrides.maxParticles, 0), 152);
  assert.ok(value.parts.filter((p) => p.kind === 'light').every((p) => !p.light.castShadow));
});

test('fountain replaces primitive ring and locates the 80-particle jet at its nozzle', () => {
  const value = recipe('FOUNTAIN');
  assert.equal(value.parts.length, 2);
  assert.equal(value.parts[0].modelId, 'fountain');
  assert.equal(value.parts[1].overrides.maxParticles, 80);
  assert.equal(value.parts[1].position[1], 1.05);
  assert.match(value.note, /静的なGLB/);
});

test('well uses a hollow stone basin alongside the existing stable roof model ID', () => {
  const value = recipe('WELL');
  assert.equal(value.parts.map((p) => p.modelId).join(','), 'wellBasin,wellFrame');
});

test('catalog disposal releases shared geometry, materials, textures and bitmaps once', () => {
  let geometryCalls = 0, materialCalls = 0, textureCalls = 0, bitmapCalls = 0;
  const geometry = { dispose: () => geometryCalls++ };
  const image = { close: () => bitmapCalls++ };
  const textureA = { isTexture: true, image, dispose: () => textureCalls++ };
  const textureB = { isTexture: true, image, dispose: () => textureCalls++ };
  const material = { map: textureA, normalMap: textureB, arbitraryValue: 1, dispose: () => materialCalls++ };
  const object = { traverse: (visit) => [{}, { geometry, material }, { geometry, material: [material] }].forEach(visit) };
  disposeCatalogModel(object);
  assert.equal(geometryCalls, 1);
  assert.equal(materialCalls, 1);
  assert.equal(textureCalls, 2);
  assert.equal(bitmapCalls, 1);
});

test('non-bitmap textures and objects without meshes can be disposed safely', () => {
  const material = { map: { isTexture: true, image: { width: 256 }, dispose() {} }, dispose() {} };
  assert.doesNotThrow(() => disposeCatalogModel({ traverse: (visit) => [{}, { material }].forEach(visit) }));
});

test('preview code waits for model loads and releases late-completing GLB loads', () => {
  const frame = read('src/components/visual-editor/CatalogPreviewFrame.tsx');
  const preview = read('src/components/visual-editor/SceneRecipeCatalogPreview.tsx');
  assert.match(frame, /assetLoads\.pending\.size > 0 \|\| assetLoads\.failed/);
  assert.match(preview, /if \(cancelled\) \{\s*disposeCatalogModel\(gltf\.scene\)/);
  assert.match(preview, /if \(loaded\) disposeCatalogModel\(loaded\)/);
  assert.match(preview, /\?v=\$\{definition\.sha256\.slice\(0, 12\)\}/);
});
